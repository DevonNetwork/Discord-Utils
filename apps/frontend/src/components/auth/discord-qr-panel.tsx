'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { AlertCircle, Check, Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import type {
  AddConnectedAccountResponse,
  RemoteAuthSessionResponse,
  RemoteAuthStatus,
} from '@discord-utils/shared';
import {
  ApiClientError,
  cancelAccountQrSession,
  fetchAccountQrSession,
  startAccountQrSession,
} from '@/lib/api-client';
import { QrCodeSvg } from './qr-code-svg';

const POLL_INTERVAL_MS = 1_500;
const COMPLETION_CLOSE_DELAY_MS = 450;

function isTerminalStatus(status: RemoteAuthStatus): boolean {
  return (
    status === 'completed' || status === 'cancelled' || status === 'expired' || status === 'failed'
  );
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

interface DiscordQrPanelProps {
  onConnected: (result: AddConnectedAccountResponse) => void;
  onSwitchToToken: () => void;
  onBusyChange?: (busy: boolean) => void;
}

export function DiscordQrPanel({
  onConnected,
  onSwitchToToken,
  onBusyChange,
}: DiscordQrPanelProps) {
  const [attemptKey, setAttemptKey] = useState(0);
  const [session, setSession] = useState<RemoteAuthSessionResponse | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeSessionIdRef = useRef<string | null>(null);
  const activeTerminalRef = useRef(false);
  const completedRef = useRef(false);
  const onConnectedRef = useRef(onConnected);
  const onBusyChangeRef = useRef(onBusyChange);

  useEffect(() => {
    onConnectedRef.current = onConnected;
    onBusyChangeRef.current = onBusyChange;
  }, [onConnected, onBusyChange]);

  useEffect(() => {
    const busy = session?.status === 'exchanging';
    onBusyChangeRef.current?.(busy);
    return () => {
      onBusyChangeRef.current?.(false);
    };
  }, [session?.status]);

  useEffect(() => {
    const controller = new AbortController();
    let pollTimer: number | null = null;
    let completionTimer: number | null = null;

    activeSessionIdRef.current = null;
    activeTerminalRef.current = false;
    completedRef.current = false;

    const cleanupActiveSession = () => {
      const currentId = activeSessionIdRef.current;
      if (currentId && !activeTerminalRef.current) {
        activeTerminalRef.current = true;
        activeSessionIdRef.current = null;
        void cancelAccountQrSession(currentId, { keepalive: true }).catch(() => {
          // Best-effort cancel on unmount or page unload.
        });
      }
    };

    const handlePageHide = () => {
      cleanupActiveSession();
    };
    window.addEventListener('pagehide', handlePageHide);

    const scheduleNextPoll = (sessionId: string) => {
      if (controller.signal.aborted) {
        return;
      }
      pollTimer = window.setTimeout(() => {
        void pollSession(sessionId);
      }, POLL_INTERVAL_MS);
    };

    const pollSession = async (sessionId: string) => {
      try {
        const next = await fetchAccountQrSession(sessionId, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        setSession(next);
        setNowMs(Date.now());

        if (isTerminalStatus(next.status)) {
          activeTerminalRef.current = true;
          if (next.status === 'completed' && next.accountResult && !completedRef.current) {
            completedRef.current = true;
            const accountResult = next.accountResult;
            completionTimer = window.setTimeout(() => {
              onConnectedRef.current(accountResult);
            }, COMPLETION_CLOSE_DELAY_MS);
          }
          return;
        }

        scheduleNextPoll(sessionId);
      } catch (caught: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return;
        }
        activeTerminalRef.current = true;
        const message =
          caught instanceof ApiClientError
            ? caught.message
            : 'Lost connection to the backend while waiting for QR login.';
        setSession({
          sessionId,
          status: 'failed',
          qrUrl: null,
          expiresAt: null,
          scannedUser: null,
          errorCode: 'gateway_unreachable',
          errorMessage: message,
          accountResult: null,
        });
      }
    };

    void startAccountQrSession(controller.signal)
      .then((initial) => {
        if (controller.signal.aborted) {
          if (!isTerminalStatus(initial.status)) {
            void cancelAccountQrSession(initial.sessionId, { keepalive: true }).catch(() => {
              // Best-effort cleanup if cancelled during startup.
            });
          }
          return;
        }
        activeSessionIdRef.current = initial.sessionId;
        activeTerminalRef.current = isTerminalStatus(initial.status);
        setSession(initial);
        setStartupError(null);
        setNowMs(Date.now());

        if (!isTerminalStatus(initial.status)) {
          scheduleNextPoll(initial.sessionId);
        }
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return;
        }
        const message =
          caught instanceof ApiClientError
            ? caught.message
            : 'Could not reach the backend to generate a Discord QR code. Try again.';
        setStartupError(message);
      });

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      controller.abort();
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
      }
      if (completionTimer !== null) {
        window.clearTimeout(completionTimer);
      }
      cleanupActiveSession();
    };
  }, [attemptKey]);

  useEffect(() => {
    if (!session?.expiresAt || (session.status !== 'ready' && session.status !== 'scanned')) {
      return;
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [session?.expiresAt, session?.status]);

  function handleRetry(): void {
    const currentId = activeSessionIdRef.current;
    if (currentId && !activeTerminalRef.current) {
      activeTerminalRef.current = true;
      activeSessionIdRef.current = null;
      void cancelAccountQrSession(currentId).catch(() => {
        // Best-effort cancel before refreshing.
      });
    }
    setCopied(false);
    setSession(null);
    setStartupError(null);
    setAttemptKey((current) => current + 1);
  }

  async function handleCopyLink(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      // Clipboard API unavailable in insecure context; user can still click Open in Discord.
    }
  }

  const expiresAtMs = session?.expiresAt ? Date.parse(session.expiresAt) : Number.NaN;
  const remainingMs = Number.isFinite(expiresAtMs) ? Math.max(0, expiresAtMs - nowMs) : null;

  if (startupError) {
    return (
      <div className="space-y-4 px-6 pb-6" aria-live="polite">
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#f23f43]/35 bg-[#f23f43]/10 p-4 text-left"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#fa777c]" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-[13.5px] font-medium text-white">Could not generate QR code</p>
            <p className="text-[12.5px] leading-relaxed text-[#f6b8bb]">{startupError}</p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#5865f2] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#4752c4] active:scale-[0.98]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Try again</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToToken}
            className="h-9 cursor-pointer rounded-lg border border-white/[0.1] px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98]"
          >
            Paste token instead
          </button>
        </div>
      </div>
    );
  }

  if (!session || session.status === 'connecting') {
    return (
      <div className="flex flex-col items-center px-6 pb-6 text-center" aria-live="polite">
        <div className="flex h-[204px] w-[204px] flex-col items-center justify-center gap-3 rounded-xl border border-white/[0.08] bg-[#111218]">
          <Loader2 className="h-6 w-6 animate-spin text-[#949cf7]" aria-hidden="true" />
          <span className="font-mono text-[11.5px] text-[#80848e]">Connecting to Discord...</span>
        </div>
        <p className="mt-4 text-[12.5px] text-[#80848e]">
          Setting up a secure Remote Auth session for your QR code.
        </p>
      </div>
    );
  }

  if (session.status === 'ready' && session.qrUrl) {
    const qrUrl = session.qrUrl;
    return (
      <div className="flex flex-col items-center px-6 pb-6 text-center" aria-live="polite">
        <QrCodeSvg value={qrUrl} sizePx={184} />

        <div className="mt-3.5 flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#22ff73]" aria-hidden="true" />
          <span className="font-mono text-[11.5px] text-[#b5bac1]">
            {remainingMs !== null ? `Expires in ${formatCountdown(remainingMs)}` : 'Ready to scan'}
          </span>
        </div>

        <p className="mt-2.5 max-w-[320px] text-[12.5px] leading-relaxed text-[#b5bac1]">
          Open Discord on your phone, scan this QR code, or tap the link below on mobile to approve
          login.
        </p>

        <div className="mt-4 flex w-full items-center justify-center gap-2">
          <a
            href={qrUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#5865f2] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4] active:scale-[0.98]"
          >
            <span>Open Discord link</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={() => void handleCopyLink(qrUrl)}
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#111218] px-3.5 text-[13px] font-medium text-[#dbdee1] transition-colors hover:border-white/25 hover:text-white active:scale-[0.98]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#22ff73]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy link</span>
              </>
            )}
          </button>
        </div>

        <p className="mt-3.5 text-[11.5px] leading-relaxed text-[#80848e]">
          Once confirmed, the backend verifies and encrypts your token at rest without exposing it
          to your browser.
        </p>
      </div>
    );
  }

  if (session.status === 'scanned') {
    const scannedUser = session.scannedUser;
    return (
      <div className="flex flex-col items-center px-6 pb-6 text-center" aria-live="polite">
        <div className="flex w-full flex-col items-center rounded-xl border border-[#5865f2]/35 bg-[#111218] px-5 py-6">
          {scannedUser ? (
            <Image
              src={scannedUser.avatarUrl}
              alt={`${scannedUser.username} Discord avatar`}
              width={64}
              height={64}
              unoptimized
              className="h-16 w-16 rounded-full object-cover ring-2 ring-[#5865f2]/60"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#272834] ring-2 ring-[#5865f2]/60">
              <Loader2 className="h-6 w-6 animate-spin text-[#949cf7]" aria-hidden="true" />
            </div>
          )}

          <p className="mt-3.5 text-[15px] font-semibold text-white">
            {scannedUser ? `Check your phone, @${scannedUser.username}` : 'QR code scanned'}
          </p>
          <p className="mt-1.5 max-w-[300px] text-[13px] leading-relaxed text-[#b5bac1]">
            Tap <span className="font-medium text-white">Yes, log me in</span> in your Discord
            mobile app to connect this account.
          </p>

          {remainingMs !== null ? (
            <p className="mt-3 font-mono text-[11.5px] text-[#80848e]">
              Waiting for approval ({formatCountdown(remainingMs)})
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleRetry}
          className="mt-4 cursor-pointer text-[12.5px] font-medium text-[#949cf7] transition-colors hover:text-white hover:underline"
        >
          Start over with a new QR code
        </button>
      </div>
    );
  }

  if (session.status === 'exchanging') {
    return (
      <div className="flex flex-col items-center px-6 pb-6 text-center" aria-live="polite">
        <div className="flex w-full flex-col items-center rounded-xl border border-white/[0.08] bg-[#111218] px-5 py-8">
          <Loader2 className="h-7 w-7 animate-spin text-[#949cf7]" aria-hidden="true" />
          <p className="mt-3.5 text-[14.5px] font-medium text-white">
            Connecting your Discord account...
          </p>
          <p className="mt-1 text-[12.5px] text-[#80848e]">
            Verifying profile and encrypting credentials on the backend.
          </p>
        </div>
      </div>
    );
  }

  if (session.status === 'completed') {
    return (
      <div className="flex flex-col items-center px-6 pb-6 text-center" aria-live="polite">
        <div className="flex w-full flex-col items-center rounded-xl border border-[#22ff73]/30 bg-[#22ff73]/[0.07] px-5 py-7">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#22ff73]/15 text-[#22ff73]">
            <Check className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-[15px] font-semibold text-white">Account connected</p>
          <p className="mt-1 text-[12.5px] text-[#b5bac1]">
            {session.accountResult
              ? `Switched active account to ${session.accountResult.account.displayName}.`
              : 'Your Discord account is now linked.'}
          </p>
        </div>
      </div>
    );
  }

  const isExpiredOrCancelled = session.status === 'expired' || session.status === 'cancelled';

  return (
    <div className="space-y-4 px-6 pb-6" aria-live="polite">
      <div
        role="alert"
        className={`flex items-start gap-3 rounded-xl border p-4 text-left ${
          isExpiredOrCancelled
            ? 'border-white/[0.1] bg-[#111218]'
            : 'border-[#f23f43]/35 bg-[#f23f43]/10'
        }`}
      >
        <AlertCircle
          className={`mt-0.5 h-4 w-4 shrink-0 ${
            isExpiredOrCancelled ? 'text-[#949cf7]' : 'text-[#fa777c]'
          }`}
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-[13.5px] font-medium text-white">
            {session.status === 'expired'
              ? 'QR code expired'
              : session.status === 'cancelled'
                ? 'Login cancelled'
                : 'QR login could not finish'}
          </p>
          <p
            className={`text-[12.5px] leading-relaxed ${
              isExpiredOrCancelled ? 'text-[#b5bac1]' : 'text-[#f6b8bb]'
            }`}
          >
            {session.errorMessage ?? 'Generate a new QR code to try again.'}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={handleRetry}
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#5865f2] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#4752c4] active:scale-[0.98]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Generate new QR code</span>
        </button>
        <button
          type="button"
          onClick={onSwitchToToken}
          className="h-9 cursor-pointer rounded-lg border border-white/[0.1] px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98]"
        >
          Paste token
        </button>
      </div>
    </div>
  );
}
