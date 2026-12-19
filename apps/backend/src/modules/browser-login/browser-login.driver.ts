import { Inject, Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DiscordAccountProfileSchema,
  sanitizeDiscordTokenInput,
  type BrowserLoginChallengeKind,
  type BrowserLoginInputAction,
  type BrowserLoginViewport,
  type DiscordAccountProfile,
} from '@discord-utils/shared';
import type { Browser, BrowserContext, CDPSession, Page, Request, Response } from 'playwright';
import { isDevLogMode } from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';

export const BROWSER_LOGIN_DRIVER = Symbol('BROWSER_LOGIN_DRIVER');

const DISCORD_LOGIN_URL = 'https://discord.com/login';
const DISCORD_API_ORIGIN = 'https://discord.com/api/';
const DISCORD_AUTH_PATH_PATTERN = /^\/api\/v\d+\/auth\/(login|mfa\/[^/?#]+|verify)(\?|$)/i;
const IDLE_BROWSER_CLOSE_MS = 15_000;
const JPEG_QUALITY = 72;

export type BrowserLoginAuthEvent =
  | { kind: 'token'; token: string }
  | { kind: 'captcha' }
  | { kind: 'mfa' }
  | { kind: 'email_verification'; message?: string }
  | { kind: 'credentials_rejected'; message: string }
  | { kind: 'rate_limited'; message: string };

export interface OpenBrowserLoginPageOptions {
  viewport: BrowserLoginViewport;
  locale?: string;
  onAuthEvent: (event: BrowserLoginAuthEvent) => void;
  onPageClosed: () => void;
}

export interface BrowserLoginPageHandle {
  gotoLogin(timeoutMs: number): Promise<void>;
  fillAndSubmitCredentials(email: string, password: string): Promise<void>;
  dispatchInput(action: BrowserLoginInputAction): Promise<void>;
  captureFrame(): Promise<string | null>;
  fetchCurrentUserProfile(token: string): Promise<DiscordAccountProfile | null>;
  inspectChallengeKind(): Promise<BrowserLoginChallengeKind | null>;
  close(): Promise<void>;
}

export interface BrowserLoginDriver {
  openLoginPage(options: OpenBrowserLoginPageOptions): Promise<BrowserLoginPageHandle>;
}

export class BrowserUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BrowserUnavailableError';
  }
}

interface DiscordNestedErrorEntry {
  code?: unknown;
  message?: unknown;
}

function collectDiscordErrorEntries(
  node: unknown,
  results: Array<{ code: string; message: string }> = [],
): Array<{ code: string; message: string }> {
  if (!node || typeof node !== 'object') {
    return results;
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      collectDiscordErrorEntries(item, results);
    }
    return results;
  }

  const record = node as Record<string, unknown>;
  if (Array.isArray(record._errors)) {
    for (const entry of record._errors) {
      if (entry && typeof entry === 'object') {
        const typed = entry as DiscordNestedErrorEntry;
        const code = typeof typed.code === 'string' ? typed.code : '';
        const message = typeof typed.message === 'string' ? typed.message : '';
        if (code || message) {
          results.push({ code, message });
        }
      }
    }
  }

  for (const [key, value] of Object.entries(record)) {
    if (key !== '_errors' && value && typeof value === 'object') {
      collectDiscordErrorEntries(value, results);
    }
  }

  return results;
}

/**
 * Classifies a JSON response from Discord's `/auth/login`, `/auth/mfa/*`, or
 * `/auth/verify` endpoints without ever returning or logging credentials.
 */
export function parseDiscordAuthResponsePayload(
  status: number,
  payload: unknown,
): BrowserLoginAuthEvent | null {
  if (status === 429) {
    return {
      kind: 'rate_limited',
      message: 'Discord rate-limited login attempts. Wait a moment and try again.',
    };
  }

  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const record = payload as Record<string, unknown>;

  if (typeof record.token === 'string') {
    const cleaned = sanitizeDiscordTokenInput(record.token);
    if (cleaned.length >= 20) {
      return { kind: 'token', token: cleaned };
    }
  }

  if (
    record.mfa === true ||
    record.sms === true ||
    record.totp === true ||
    typeof record.ticket === 'string'
  ) {
    return { kind: 'mfa' };
  }

  if (
    Array.isArray(record.captcha_key) ||
    typeof record.captcha_sitekey === 'string' ||
    typeof record.captcha_service === 'string'
  ) {
    return { kind: 'captcha' };
  }

  if (status === 400 || status === 401 || status === 403) {
    const entries = collectDiscordErrorEntries(record.errors);
    const hasEmailVerification = entries.some(
      (entry) =>
        entry.code === 'ACCOUNT_LOGIN_VERIFICATION_EMAIL' ||
        /new login location|check your e-?mail/i.test(entry.message),
    );
    if (hasEmailVerification) {
      return {
        kind: 'email_verification',
        message:
          entries.find((entry) => entry.message)?.message ??
          'Discord detected a new login location. Verify it in your email, then click Log In below.',
      };
    }

    const firstMessage =
      entries.find((entry) => entry.message.trim().length > 0)?.message ??
      (typeof record.message === 'string' && record.message.trim().length > 0
        ? record.message.trim()
        : null);

    if (firstMessage) {
      return {
        kind: 'credentials_rejected',
        message: firstMessage,
      };
    }
  }

  return null;
}

/**
 * Extracts a user-account Discord token from an outgoing authenticated Discord
 * API request header, ignoring OAuth Bearer or Bot tokens.
 */
export function extractUserTokenFromAuthHeader(rawHeader: string | undefined): string | null {
  if (!rawHeader) {
    return null;
  }

  const trimmed = rawHeader.trim();
  if (
    trimmed.length < 20 ||
    /^bearer\s+/i.test(trimmed) ||
    /^bot\s+/i.test(trimmed) ||
    trimmed.includes(' ')
  ) {
    return null;
  }

  const isMfaToken = trimmed.startsWith('mfa.') && trimmed.length >= 40;
  const segments = trimmed.split('.');
  const isStandardUserToken =
    segments.length === 3 && segments.every((segment) => segment.length >= 4);

  return isMfaToken || isStandardUserToken ? trimmed : null;
}

@Injectable()
export class PlaywrightBrowserLoginDriver implements BrowserLoginDriver, OnModuleDestroy {
  private readonly logger = new Logger(PlaywrightBrowserLoginDriver.name);
  private readonly executablePath?: string;
  private readonly isDevLogging: boolean;

  private browser: Browser | null = null;
  private browserLaunchPromise: Promise<Browser> | null = null;
  private activeContextCount = 0;
  private idleShutdownTimer: NodeJS.Timeout | null = null;

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    this.executablePath = config?.get('BROWSER_LOGIN_EXECUTABLE_PATH', { infer: true });
    this.isDevLogging = isDevLogMode(config);
  }

  async onModuleDestroy(): Promise<void> {
    this.clearIdleShutdownTimer();
    const browser = this.browser;
    this.browser = null;
    this.browserLaunchPromise = null;
    if (browser) {
      await browser.close().catch(() => {});
    }
  }

  async openLoginPage(options: OpenBrowserLoginPageOptions): Promise<BrowserLoginPageHandle> {
    const browser = await this.acquireBrowser();
    this.clearIdleShutdownTimer();

    let context: BrowserContext;
    let page: Page;
    let cdpSession: CDPSession | null = null;
    try {
      context = await browser.newContext({
        viewport: {
          width: options.viewport.width,
          height: options.viewport.height,
        },
        deviceScaleFactor: 1,
        locale: options.locale ?? 'en-US',
        colorScheme: 'dark',
      });
      page = await context.newPage();
      await page.route('**/*', (route) => {
        if (route.request().resourceType() === 'media') {
          return route.abort();
        }
        return route.continue();
      });
      cdpSession = await context.newCDPSession(page).catch(() => null);
    } catch (error: unknown) {
      this.scheduleIdleShutdownIfEmpty();
      const detail = error instanceof Error ? error.message : String(error);
      if (this.isDevLogging) {
        this.logger.warn(`Failed to create Playwright login context: ${detail}`);
      }
      throw new BrowserUnavailableError(
        'Could not start the embedded login browser. Try again or use Scan QR Code.',
      );
    }

    this.activeContextCount += 1;
    let closed = false;
    let credentialsSubmitted = false;

    const handleResponse = async (response: Response) => {
      if (closed) {
        return;
      }

      const urlString = response.url();
      if (!urlString.startsWith(DISCORD_API_ORIGIN)) {
        return;
      }

      let pathname = '';
      try {
        pathname = new URL(urlString).pathname;
      } catch {
        return;
      }

      if (!DISCORD_AUTH_PATH_PATTERN.test(pathname)) {
        return;
      }

      let json: unknown = null;
      try {
        json = await response.json();
      } catch {
        json = null;
      }

      const event = parseDiscordAuthResponsePayload(response.status(), json);
      if (event) {
        options.onAuthEvent(event);
      }
    };

    const handleRequest = (request: Request) => {
      if (closed || !credentialsSubmitted) {
        return;
      }

      const urlString = request.url();
      if (!urlString.startsWith(DISCORD_API_ORIGIN)) {
        return;
      }

      const token = extractUserTokenFromAuthHeader(request.headers().authorization);
      if (token) {
        options.onAuthEvent({ kind: 'token', token });
      }
    };

    const handleClose = () => {
      if (!closed) {
        closed = true;
        this.releaseContextSlot();
        options.onPageClosed();
      }
    };

    const handleCrash = () => {
      if (!closed) {
        closed = true;
        this.releaseContextSlot();
        this.logger.warn('Playwright Discord login page crashed; closing context.');
        if (cdpSession) {
          void cdpSession.detach().catch(() => {});
          cdpSession = null;
        }
        void context.close().catch(() => {});
        options.onPageClosed();
      }
    };

    page.on('response', (response) => {
      void handleResponse(response);
    });
    page.on('request', handleRequest);
    page.on('close', handleClose);
    page.on('crash', handleCrash);

    return {
      gotoLogin: async (timeoutMs: number) => {
        await page.goto(DISCORD_LOGIN_URL, {
          waitUntil: 'domcontentloaded',
          timeout: timeoutMs,
        });
        await page.waitForSelector('input[name="email"]', {
          state: 'visible',
          timeout: timeoutMs,
        });
      },

      fillAndSubmitCredentials: async (email: string, password: string) => {
        const emailField = page.locator('input[name="email"]').first();
        const passwordField = page.locator('input[name="password"]').first();
        const submitButton = page.locator('button[type="submit"]').first();

        await emailField.waitFor({ state: 'visible', timeout: 10_000 });
        await passwordField.waitFor({ state: 'visible', timeout: 10_000 });

        await emailField.fill(email);
        await passwordField.fill(password);
        credentialsSubmitted = true;
        await submitButton.click();
      },

      dispatchInput: async (action: BrowserLoginInputAction) => {
        if (closed || page.isClosed()) {
          return;
        }

        switch (action.type) {
          case 'click':
            await page.mouse.move(action.x, action.y, { steps: 3 });
            await page.mouse.down({
              button: action.button ?? 'left',
              clickCount: action.clickCount ?? 1,
            });
            await sleepMs(45);
            await page.mouse.up({
              button: action.button ?? 'left',
              clickCount: action.clickCount ?? 1,
            });
            break;
          case 'move':
            await page.mouse.move(action.x, action.y);
            break;
          case 'down':
            await page.mouse.move(action.x, action.y);
            await page.mouse.down({ button: action.button ?? 'left' });
            break;
          case 'up':
            await page.mouse.move(action.x, action.y);
            await page.mouse.up({ button: action.button ?? 'left' });
            break;
          case 'drag':
            await page.mouse.move(action.fromX, action.fromY, { steps: 2 });
            await page.mouse.down({ button: action.button ?? 'left' });
            await sleepMs(35);
            await page.mouse.move(action.toX, action.toY, { steps: 12 });
            await sleepMs(35);
            await page.mouse.up({ button: action.button ?? 'left' });
            break;
          case 'wheel':
            await page.mouse.move(action.x, action.y);
            await page.mouse.wheel(action.deltaX, action.deltaY);
            break;
          case 'type':
            await page.keyboard.insertText(action.text);
            break;
          case 'key':
            await page.keyboard.press(action.key === 'Space' ? ' ' : action.key);
            break;
        }
      },

      captureFrame: async () => {
        if (closed || page.isClosed()) {
          return null;
        }
        if (cdpSession) {
          try {
            const result = await cdpSession.send('Page.captureScreenshot', {
              format: 'jpeg',
              quality: JPEG_QUALITY,
              fromSurface: true,
            });
            if (typeof result.data === 'string' && result.data.length > 0) {
              return `data:image/jpeg;base64,${result.data}`;
            }
          } catch {
            // Fall back to Playwright screenshot if CDP session detached.
          }
        }
        try {
          const buffer = await page.screenshot({
            type: 'jpeg',
            quality: JPEG_QUALITY,
            animations: 'allow',
            timeout: 5_000,
          });
          return `data:image/jpeg;base64,${buffer.toString('base64')}`;
        } catch {
          return null;
        }
      },

      fetchCurrentUserProfile: async (token: string) => {
        if (closed || page.isClosed()) {
          return null;
        }
        try {
          const rawProfile: unknown = await page.evaluate(async (authToken: string) => {
            const response = await fetch('https://discord.com/api/v9/users/@me', {
              method: 'GET',
              headers: {
                Authorization: authToken,
                Accept: 'application/json',
              },
            });
            if (!response.ok) {
              return null;
            }
            return (await response.json()) as unknown;
          }, token);

          const parsed = DiscordAccountProfileSchema.safeParse(rawProfile);
          return parsed.success ? parsed.data : null;
        } catch {
          return null;
        }
      },

      inspectChallengeKind: async () => {
        if (closed || page.isClosed()) {
          return null;
        }

        try {
          const hasCaptchaFrame = page
            .frames()
            .some((frame) => /(hcaptcha\.com|challenges\.cloudflare\.com)/i.test(frame.url()));
          if (hasCaptchaFrame) {
            return 'captcha';
          }

          const otpCount = await page
            .locator(
              'input[autocomplete="one-time-code"], input[placeholder*="6-digit"], input[aria-label*="Authentication"]',
            )
            .count();
          if (otpCount > 0) {
            return 'mfa';
          }

          const bodyText = await page
            .locator('body')
            .innerText({ timeout: 2_000 })
            .catch(() => '');
          if (/new login location|check your e-?mail/i.test(bodyText)) {
            return 'email_verification';
          }
          if (/two-?factor|authenticator|backup code|enter discord auth/i.test(bodyText)) {
            return 'mfa';
          }
          if (/are you human|captcha|verify you are human/i.test(bodyText)) {
            return 'captcha';
          }
          return null;
        } catch {
          return null;
        }
      },

      close: async () => {
        if (closed) {
          return;
        }
        closed = true;
        this.releaseContextSlot();
        if (cdpSession) {
          await cdpSession.detach().catch(() => {});
          cdpSession = null;
        }
        await context.close().catch(() => {});
      },
    };
  }

  private async acquireBrowser(): Promise<Browser> {
    if (this.browser?.isConnected()) {
      return this.browser;
    }

    if (this.browserLaunchPromise) {
      return this.browserLaunchPromise;
    }

    const launchPromise = (async () => {
      try {
        const playwright = await import('playwright');
        const launched = await playwright.chromium.launch({
          headless: true,
          executablePath: this.executablePath,
          args: [
            '--disable-blink-features=AutomationControlled',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-extensions',
            '--disable-background-networking',
            '--disable-component-update',
            '--disable-sync',
            '--mute-audio',
            '--no-first-run',
            '--no-default-browser-check',
            '--js-flags=--max-old-space-size=256',
          ],
        });

        launched.on('disconnected', () => {
          if (this.browser === launched) {
            this.browser = null;
          }
        });

        this.browser = launched;
        return launched;
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to launch Playwright Chromium: ${detail}`);
        throw new BrowserUnavailableError(
          'Embedded login browser is not ready on the backend. Run "pnpm --filter @discord-utils/backend exec playwright install chromium" or use Scan QR Code.',
        );
      } finally {
        this.browserLaunchPromise = null;
      }
    })();

    this.browserLaunchPromise = launchPromise;
    return launchPromise;
  }

  private releaseContextSlot(): void {
    this.activeContextCount = Math.max(0, this.activeContextCount - 1);
    this.scheduleIdleShutdownIfEmpty();
  }

  private clearIdleShutdownTimer(): void {
    if (this.idleShutdownTimer) {
      clearTimeout(this.idleShutdownTimer);
      this.idleShutdownTimer = null;
    }
  }

  private scheduleIdleShutdownIfEmpty(): void {
    this.clearIdleShutdownTimer();
    if (this.activeContextCount > 0 || !this.browser) {
      return;
    }

    this.idleShutdownTimer = setTimeout(() => {
      this.idleShutdownTimer = null;
      if (this.activeContextCount === 0 && this.browser) {
        const target = this.browser;
        this.browser = null;
        void target.close().catch(() => {});
      }
    }, IDLE_BROWSER_CLOSE_MS);
    this.idleShutdownTimer.unref();
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref();
  });
}
