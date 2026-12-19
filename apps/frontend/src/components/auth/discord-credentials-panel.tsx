'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import Image from 'next/image';
import { AlertCircle, Check, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  isTerminalBrowserLoginStatus,
  StartBrowserLoginRequestSchema,
  type AddConnectedAccountResponse,
  type BrowserLoginChallengeKind,
  type BrowserLoginInputAction,
  type BrowserLoginSessionResponse,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import {
  ApiClientError,
  cancelAccountBrowserLoginSession,
  fetchAccountBrowserLoginSession,
  sendAccountBrowserLoginInput,
  startAccountBrowserLogin,
} from '@/lib/api-client';
import {
  mapClientPointToViewport,
  mapKeyboardEventToBrowserAction,
} from '@/lib/browser-login-input';

const CHALLENGE_POLL_INTERVAL_MS = 650;
const COMPLETION_CLOSE_DELAY_MS = 450;
const DRAG_THRESHOLD_PX = 10;

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

interface ClickPulse {
  id: number;
  xPercent: number;
  yPercent: number;
}

interface DiscordCredentialsPanelProps {
  onConnected: (result: AddConnectedAccountResponse) => void;
  onSwitchToQr: () => void;
  onCancel: () => void;
  onBusyChange?: (busy: boolean) => void;
  onChallengeExpandedChange?: (expanded: boolean) => void;
}

export function DiscordCredentialsPanel({
  onConnected,
  onSwitchToQr,
  onCancel,
  onBusyChange,
  onChallengeExpandedChange,
}: DiscordCredentialsPanelProps) {
  const { t } = useT(['dashboard', 'common']);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [session, setSession] = useState<BrowserLoginSessionResponse | null>(null);
  const [sendingInput, setSendingInput] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [quickCodeInput, setQuickCodeInput] = useState('');
  const [clickPulse, setClickPulse] = useState<ClickPulse | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const emailId = useId();
  const passwordId = useId();
  const quickCodeId = useId();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const startAbortRef = useRef<AbortController | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const activeTerminalRef = useRef(true);
  const completedRef = useRef(false);
  const completionTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const pendingInputCountRef = useRef(0);
  const inputQueueRef = useRef<Promise<void>>(Promise.resolve());
  const updateSeqRef = useRef(0);
  const pointerDownRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    viewportX: number;
    viewportY: number;
    isDrag: boolean;
  } | null>(null);

  const onConnectedRef = useRef(onConnected);
  const onBusyChangeRef = useRef(onBusyChange);
  const onChallengeExpandedRef = useRef(onChallengeExpandedChange);

  useEffect(() => {
    onConnectedRef.current = onConnected;
    onBusyChangeRef.current = onBusyChange;
    onChallengeExpandedRef.current = onChallengeExpandedChange;
  }, [onConnected, onBusyChange, onChallengeExpandedChange]);

  const isBusy = submitting || session?.status === 'saving';
  const isChallengeView = session?.status === 'challenge';

  useEffect(() => {
    onBusyChangeRef.current?.(isBusy);
    return () => {
      onBusyChangeRef.current?.(false);
    };
  }, [isBusy]);

  useEffect(() => {
    onChallengeExpandedRef.current?.(isChallengeView);
    return () => {
      onChallengeExpandedRef.current?.(false);
    };
  }, [isChallengeView]);

  const cancelActiveBackendSession = useCallback((keepalive = false) => {
    const currentId = activeSessionIdRef.current;
    if (currentId && !activeTerminalRef.current) {
      activeTerminalRef.current = true;
      activeSessionIdRef.current = null;
      void cancelAccountBrowserLoginSession(currentId, { keepalive }).catch(() => {
        // Best-effort cleanup on unmount, reset, or page unload.
      });
    }
  }, []);

  useEffect(() => {
    const handlePageHide = () => {
      cancelActiveBackendSession(true);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      startAbortRef.current?.abort();
      if (completionTimerRef.current !== null) {
        window.clearTimeout(completionTimerRef.current);
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      cancelActiveBackendSession(true);
    };
  }, [cancelActiveBackendSession]);

  const applySessionUpdate = useCallback(
    (next: BrowserLoginSessionResponse, expectedMinSeq?: number) => {
      if (expectedMinSeq !== undefined && expectedMinSeq < updateSeqRef.current) {
        return;
      }
      updateSeqRef.current += 1;
      activeSessionIdRef.current = next.sessionId;
      activeTerminalRef.current = isTerminalBrowserLoginStatus(next.status);
      setSession((current) => ({
        ...next,
        // Preserve the last frame during challenge polls if a transient capture returns null.
        frameDataUrl:
          next.status === 'challenge'
            ? (next.frameDataUrl ?? current?.frameDataUrl ?? null)
            : next.frameDataUrl,
      }));
      setNowMs(Date.now());

      if (next.status === 'completed' && next.accountResult && !completedRef.current) {
        completedRef.current = true;
        setPasswordInput('');
        const accountResult = next.accountResult;
        completionTimerRef.current = window.setTimeout(() => {
          onConnectedRef.current(accountResult);
        }, COMPLETION_CLOSE_DELAY_MS);
      }
    },
    [],
  );

  const activeSessionId = session?.sessionId ?? null;
  const activeSessionStatus = session?.status ?? null;

  // Poll live status & JPEG frame while a Discord challenge or saving step is active.
  useEffect(() => {
    if (
      !activeSessionId ||
      !activeSessionStatus ||
      isTerminalBrowserLoginStatus(activeSessionStatus)
    ) {
      return;
    }

    const sessionId = activeSessionId;
    const includeFrame = activeSessionStatus === 'challenge';
    const controller = new AbortController();
    let timer: number | null = null;
    let stopped = false;

    const scheduleNext = () => {
      if (stopped || controller.signal.aborted) {
        return;
      }
      timer = window.setTimeout(() => {
        void pollOnce();
      }, CHALLENGE_POLL_INTERVAL_MS);
    };

    const pollOnce = async () => {
      if (pendingInputCountRef.current > 0) {
        scheduleNext();
        return;
      }

      const seqBeforePoll = updateSeqRef.current;
      try {
        const next = await fetchAccountBrowserLoginSession(sessionId, {
          includeFrame,
          signal: controller.signal,
        });
        if (stopped || controller.signal.aborted) {
          return;
        }
        // Skip overwriting if a click/input update arrived while this poll was in flight.
        if (pendingInputCountRef.current === 0) {
          applySessionUpdate(next, seqBeforePoll);
        }
        if (!isTerminalBrowserLoginStatus(next.status)) {
          scheduleNext();
        }
      } catch (caught: unknown) {
        if (stopped || controller.signal.aborted) {
          return;
        }
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return;
        }
        activeTerminalRef.current = true;
        const message =
          caught instanceof ApiClientError
            ? caught.message
            : t('credentialsPanel.lostConnectionError');
        setSession((current) =>
          current
            ? {
                ...current,
                status: 'failed',
                challengeKind: null,
                expiresAt: null,
                errorCode: 'navigation_failed',
                errorMessage: message,
                frameDataUrl: null,
              }
            : null,
        );
      }
    };

    scheduleNext();

    return () => {
      stopped = true;
      controller.abort();
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [activeSessionId, activeSessionStatus, applySessionUpdate, t]);

  // Countdown tick while challenge is active.
  useEffect(() => {
    if (!session?.expiresAt || session.status !== 'challenge') {
      return;
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [session?.expiresAt, session?.status]);

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = StartBrowserLoginRequestSchema.safeParse({
      email: emailInput,
      password: passwordInput,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t('credentialsPanel.invalidCredentials'));
      return;
    }

    cancelActiveBackendSession(false);
    startAbortRef.current?.abort();

    const controller = new AbortController();
    startAbortRef.current = controller;
    completedRef.current = false;
    setSubmitting(true);
    setQuickCodeInput('');

    // Clear password from React state immediately once submitted to the request payload.
    const credentials = parsed.data;
    setPasswordInput('');

    try {
      const result = await startAccountBrowserLogin(credentials, controller.signal);
      if (controller.signal.aborted) {
        return;
      }

      if (result.status === 'failed' && result.errorCode === 'credentials_rejected') {
        activeSessionIdRef.current = null;
        activeTerminalRef.current = true;
        setSession(null);
        setFormError(result.errorMessage ?? t('credentialsPanel.invalidCredentials'));
        return;
      }

      applySessionUpdate(result);
    } catch (caught: unknown) {
      if (controller.signal.aborted) {
        return;
      }
      if (caught instanceof DOMException && caught.name === 'AbortError') {
        return;
      }
      const message =
        caught instanceof ApiClientError ? caught.message : t('credentialsPanel.startupError');
      setFormError(message);
    } finally {
      if (startAbortRef.current === controller) {
        startAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setSubmitting(false);
      }
    }
  }

  function handleResetToForm(): void {
    startAbortRef.current?.abort();
    cancelActiveBackendSession(false);
    setSubmitting(false);
    setSession(null);
    setFormError(null);
    setInputError(null);
    setQuickCodeInput('');
    setPasswordInput('');
  }

  const dispatchViewportAction = useCallback(
    (action: BrowserLoginInputAction): Promise<void> => {
      const currentSessionId = activeSessionIdRef.current;
      if (!currentSessionId || activeTerminalRef.current) {
        return Promise.resolve();
      }

      pendingInputCountRef.current += 1;
      setSendingInput(true);
      setInputError(null);

      const run = async () => {
        try {
          if (activeSessionIdRef.current !== currentSessionId || activeTerminalRef.current) {
            return;
          }
          const next = await sendAccountBrowserLoginInput(currentSessionId, action);
          if (activeSessionIdRef.current === currentSessionId) {
            applySessionUpdate(next);
          }
        } catch (caught: unknown) {
          if (activeSessionIdRef.current === currentSessionId) {
            const message =
              caught instanceof ApiClientError
                ? caught.message
                : t('credentialsPanel.lostConnectionError');
            setInputError(message);
          }
        } finally {
          pendingInputCountRef.current = Math.max(0, pendingInputCountRef.current - 1);
          if (pendingInputCountRef.current === 0) {
            setSendingInput(false);
          }
        }
      };

      const nextPromise = inputQueueRef.current.then(run, run);
      inputQueueRef.current = nextPromise.catch(() => {});
      return nextPromise;
    },
    [applySessionUpdate, t],
  );

  function showPulseAt(clientX: number, clientY: number): void {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const xPercent = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    const yPercent = Math.min(100, Math.max(0, ((clientY - rect.top) / rect.height) * 100));
    setClickPulse({ id: Date.now(), xPercent, yPercent });
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setClickPulse(null);
    }, 320);
  }

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (!session || session.status !== 'challenge' || event.button !== 0) {
      return;
    }
    event.preventDefault();
    viewportRef.current?.focus();
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported for synthetic events.
      }
    }

    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    const mapped = mapClientPointToViewport(event.clientX, event.clientY, rect, session.viewport);
    if (!mapped) {
      return;
    }

    pointerDownRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      viewportX: mapped.x,
      viewportY: mapped.y,
      isDrag: false,
    };
  }

  function handleViewportPointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const downState = pointerDownRef.current;
    if (!downState || downState.pointerId !== event.pointerId) {
      return;
    }

    if (!downState.isDrag) {
      const distance = Math.hypot(
        event.clientX - downState.clientX,
        event.clientY - downState.clientY,
      );
      if (distance >= DRAG_THRESHOLD_PX) {
        downState.isDrag = true;
      }
    }
  }

  function handleViewportPointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    const downState = pointerDownRef.current;
    if (!downState || downState.pointerId !== event.pointerId) {
      return;
    }
    pointerDownRef.current = null;

    if (
      typeof event.currentTarget.hasPointerCapture === 'function' &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore release errors on detached pointers.
      }
    }

    if (!session || session.status !== 'challenge') {
      return;
    }

    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    const mapped = mapClientPointToViewport(event.clientX, event.clientY, rect, session.viewport);
    if (!mapped) {
      return;
    }

    showPulseAt(event.clientX, event.clientY);

    if (downState.isDrag) {
      void dispatchViewportAction({
        type: 'drag',
        fromX: downState.viewportX,
        fromY: downState.viewportY,
        toX: mapped.x,
        toY: mapped.y,
        button: 'left',
      });
      return;
    }

    void dispatchViewportAction({
      type: 'click',
      x: mapped.x,
      y: mapped.y,
      button: 'left',
      clickCount: 1,
    });
  }

  function handleViewportWheel(event: ReactWheelEvent<HTMLDivElement>): void {
    if (!session || session.status !== 'challenge') {
      return;
    }
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    const mapped = mapClientPointToViewport(event.clientX, event.clientY, rect, session.viewport);
    if (!mapped) {
      return;
    }

    const deltaX = Math.max(-2000, Math.min(2000, Math.round(event.deltaX)));
    const deltaY = Math.max(-2000, Math.min(2000, Math.round(event.deltaY)));
    void dispatchViewportAction({
      type: 'wheel',
      x: mapped.x,
      y: mapped.y,
      deltaX,
      deltaY,
    });
  }

  function handleViewportKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (!session || session.status !== 'challenge') {
      return;
    }
    const action = mapKeyboardEventToBrowserAction(event);
    if (!action) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void dispatchViewportAction(action);
  }

  async function handleQuickCodeSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = quickCodeInput.trim();
    if (!trimmed) {
      return;
    }
    setQuickCodeInput('');
    await dispatchViewportAction({ type: 'type', text: trimmed });
    await dispatchViewportAction({ type: 'key', key: 'Enter' });
  }

  function getChallengeHeadline(kind: BrowserLoginChallengeKind | null): string {
    switch (kind) {
      case 'captcha':
        return t('credentialsPanel.challengeCaptchaTitle');
      case 'mfa':
        return t('credentialsPanel.challengeMfaTitle');
      case 'email_verification':
        return t('credentialsPanel.challengeEmailTitle');
      default:
        return t('credentialsPanel.challengeDefaultTitle');
    }
  }

  function getChallengeHint(kind: BrowserLoginChallengeKind | null): string {
    switch (kind) {
      case 'captcha':
        return t('credentialsPanel.challengeCaptchaHint');
      case 'mfa':
        return t('credentialsPanel.challengeMfaHint');
      case 'email_verification':
        return t('credentialsPanel.challengeEmailHint');
      default:
        return t('credentialsPanel.challengeDefaultHint');
    }
  }

  // Submitting / connecting state
  if (submitting && !session) {
    return (
      <div aria-live="polite">
        <div className="flex flex-col items-center px-6 pb-6 text-center">
          <div className="flex w-full flex-col items-center rounded-xl bg-[#111218] px-5 py-9">
            <Loader2 className="h-7 w-7 animate-spin text-[#949cf7]" aria-hidden="true" />
            <p className="mt-3.5 text-[14.5px] font-medium text-white">
              {t('credentialsPanel.signingInTitle')}
            </p>
            <p className="mt-1 max-w-[320px] text-[12.5px] leading-relaxed text-[#80848e]">
              {t('credentialsPanel.signingInHint')}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end bg-[#14151b] px-6 py-3.5">
          <button
            type="button"
            onClick={handleResetToForm}
            className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98]"
          >
            {t('actions.cancel', { ns: 'common' })}
          </button>
        </div>
      </div>
    );
  }

  // Interactive Discord challenge state (CAPTCHA, 2FA, Email verification)
  if (session && session.status === 'challenge') {
    const expiresAtMs = session.expiresAt ? Date.parse(session.expiresAt) : Number.NaN;
    const remainingMs = Number.isFinite(expiresAtMs) ? Math.max(0, expiresAtMs - nowMs) : null;

    return (
      <div aria-live="polite">
        <div className="space-y-3 px-6 pb-5">
          <div className="flex items-start justify-between gap-3 rounded-xl bg-[#111218] px-4 py-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-white">
                {getChallengeHeadline(session.challengeKind)}
              </p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[#b5bac1]">
                {session.errorMessage ?? getChallengeHint(session.challengeKind)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {remainingMs !== null ? (
                <span className="font-mono text-[11.5px] text-[#949ba4]">
                  {formatCountdown(remainingMs)}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  const id = activeSessionIdRef.current;
                  if (id) {
                    void fetchAccountBrowserLoginSession(id, { includeFrame: true })
                      .then(applySessionUpdate)
                      .catch(() => {});
                  }
                }}
                aria-label={t('credentialsPanel.refreshView')}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white/[0.06] text-[#dbdee1] transition-colors hover:bg-white/[0.1] hover:text-white active:scale-95"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${sendingInput ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div className="flex justify-center">
            <div
              ref={viewportRef}
              tabIndex={0}
              role="application"
              aria-label={t('credentialsPanel.viewportAria')}
              onPointerDown={handleViewportPointerDown}
              onPointerMove={handleViewportPointerMove}
              onPointerUp={handleViewportPointerUp}
              onPointerCancel={() => {
                pointerDownRef.current = null;
              }}
              onWheel={handleViewportWheel}
              onKeyDown={handleViewportKeyDown}
              className="relative cursor-pointer overflow-hidden rounded-xl bg-[#111218] outline-none select-none focus-visible:ring-1 focus-visible:ring-[#b39aff]"
              style={{
                aspectRatio: `${session.viewport.width} / ${session.viewport.height}`,
                width: `min(100%, calc(min(62vh, 580px) * ${session.viewport.width} / ${session.viewport.height}))`,
                touchAction: 'none',
              }}
            >
              {session.frameDataUrl ? (
                <Image
                  src={session.frameDataUrl}
                  alt={t('credentialsPanel.viewportAlt')}
                  width={session.viewport.width}
                  height={session.viewport.height}
                  unoptimized
                  draggable={false}
                  className="pointer-events-none block h-full w-full"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 text-[#80848e]">
                  <Loader2 className="h-6 w-6 animate-spin text-[#949cf7]" aria-hidden="true" />
                  <span className="text-[12px]">{t('credentialsPanel.loadingView')}</span>
                </div>
              )}

              {clickPulse ? (
                <span
                  key={clickPulse.id}
                  aria-hidden="true"
                  style={{
                    left: `${clickPulse.xPercent}%`,
                    top: `${clickPulse.yPercent}%`,
                  }}
                  className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#5865f2]/45 ring-2 ring-[#949cf7]"
                />
              ) : null}
            </div>
          </div>

          {inputError ? (
            <p role="alert" className="text-center text-[12px] leading-snug text-[#fa777c]">
              {inputError}
            </p>
          ) : null}

          {session.challengeKind === 'mfa' ? (
            <form
              onSubmit={(event) => void handleQuickCodeSubmit(event)}
              className="flex items-center gap-2"
            >
              <label htmlFor={quickCodeId} className="sr-only">
                {t('credentialsPanel.mfaCodeLabel')}
              </label>
              <input
                id={quickCodeId}
                dir="ltr"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={quickCodeInput}
                onChange={(event) => setQuickCodeInput(event.target.value)}
                placeholder={t('credentialsPanel.mfaCodePlaceholder')}
                className="h-9 flex-1 rounded-lg bg-[#111218] px-3 font-mono text-[13px] text-[#f2f3f5] placeholder-[#6d717c] outline-none transition-colors focus:bg-[#1b1c23]"
              />
              <button
                type="submit"
                disabled={quickCodeInput.trim().length === 0 || sendingInput}
                className="du-btn du-btn-primary h-9 px-3.5 text-[13px]"
              >
                {t('credentialsPanel.sendCode')}
              </button>
            </form>
          ) : (
            <p className="text-center text-[11.5px] leading-relaxed text-[#80848e]">
              {t('credentialsPanel.interactHint')}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2.5 bg-[#14151b] px-6 py-3.5">
          <button
            type="button"
            onClick={handleResetToForm}
            className="h-9 cursor-pointer rounded-lg px-3.5 text-[13px] font-medium text-[#b5bac1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98]"
          >
            {t('credentialsPanel.startOver')}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98]"
          >
            {t('actions.cancel', { ns: 'common' })}
          </button>
        </div>
      </div>
    );
  }

  // Saving & encrypting captured token state
  if (session && session.status === 'saving') {
    return (
      <div className="flex flex-col items-center px-6 pb-6 text-center" aria-live="polite">
        <div className="flex w-full flex-col items-center rounded-xl bg-[#111218] px-5 py-8">
          <Loader2 className="h-7 w-7 animate-spin text-[#949cf7]" aria-hidden="true" />
          <p className="mt-3.5 text-[14.5px] font-medium text-white">
            {t('credentialsPanel.encryptingTitle')}
          </p>
          <p className="mt-1 text-[12.5px] text-[#80848e]">
            {t('credentialsPanel.encryptingHint')}
          </p>
        </div>
      </div>
    );
  }

  // Completed state
  if (session && session.status === 'completed') {
    return (
      <div className="flex flex-col items-center px-6 pb-6 text-center" aria-live="polite">
        <div className="flex w-full flex-col items-center rounded-xl bg-[#22ff73]/[0.07] px-5 py-7">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#22ff73]/15 text-[#22ff73]">
            <Check className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-[15px] font-semibold text-white">
            {t('qrPanel.accountConnected')}
          </p>
          <p className="mt-1 text-[12.5px] text-[#b5bac1]">
            {session.accountResult
              ? t('qrPanel.switchedActive', { name: session.accountResult.account.displayName })
              : t('qrPanel.accountLinked')}
          </p>
        </div>
      </div>
    );
  }

  // Terminal failure / expired / cancelled state
  if (session && isTerminalBrowserLoginStatus(session.status)) {
    const isExpiredOrCancelled = session.status === 'expired' || session.status === 'cancelled';

    return (
      <div aria-live="polite">
        <div className="space-y-4 px-6 pb-6">
          <div
            role="alert"
            className={`flex items-start gap-3 rounded-xl p-4 text-start ${
              isExpiredOrCancelled ? 'bg-[#111218]' : 'bg-[#f23f43]/10'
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
                  ? t('credentialsPanel.expiredTitle')
                  : session.status === 'cancelled'
                    ? t('credentialsPanel.cancelledTitle')
                    : t('credentialsPanel.failedTitle')}
              </p>
              <p
                className={`text-[12.5px] leading-relaxed ${
                  isExpiredOrCancelled ? 'text-[#b5bac1]' : 'text-[#f6b8bb]'
                }`}
              >
                {session.errorMessage ?? t('credentialsPanel.failedFallback')}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleResetToForm}
              className="du-btn du-btn-primary px-4 text-[13.5px]"
            >
              {t('actions.tryAgain', { ns: 'common' })}
            </button>
            <button
              type="button"
              onClick={onSwitchToQr}
              className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98]"
            >
              {t('credentialsPanel.useQrInstead')}
            </button>
          </div>
        </div>
        <div className="flex items-center justify-end bg-[#14151b] px-6 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98]"
          >
            {t('actions.cancel', { ns: 'common' })}
          </button>
        </div>
      </div>
    );
  }

  // Default: Email & Password credentials form
  return (
    <form onSubmit={(event) => void handleFormSubmit(event)}>
      <div className="space-y-4 px-6 pb-5">
        <div className="space-y-2">
          <label
            htmlFor={emailId}
            className="block text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#b5bac1]"
          >
            {t('credentialsPanel.emailLabel')} <span className="text-[#f23f43]">*</span>
          </label>
          <input
            id={emailId}
            dir="ltr"
            type="text"
            inputMode="email"
            value={emailInput}
            onChange={(event) => {
              setEmailInput(event.target.value);
              if (formError) {
                setFormError(null);
              }
            }}
            autoFocus
            autoComplete="username"
            spellCheck={false}
            disabled={submitting}
            placeholder={t('credentialsPanel.emailPlaceholder')}
            className="h-11 w-full rounded-lg bg-[#111218] px-3.5 text-[14px] text-[#f2f3f5] placeholder-[#6d717c] outline-none transition-colors focus:bg-[#1b1c23] focus-visible:outline-none disabled:opacity-60"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={passwordId}
              className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#b5bac1]"
            >
              {t('credentialsPanel.passwordLabel')} <span className="text-[#f23f43]">*</span>
            </label>
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              className="cursor-pointer text-[12px] font-medium text-[#949cf7] transition-colors hover:text-white hover:underline"
            >
              {showPassword ? t('addAccountModal.hide') : t('addAccountModal.show')}
            </button>
          </div>

          <input
            id={passwordId}
            dir="ltr"
            type={showPassword ? 'text' : 'password'}
            value={passwordInput}
            onChange={(event) => {
              setPasswordInput(event.target.value);
              if (formError) {
                setFormError(null);
              }
            }}
            autoComplete="current-password"
            spellCheck={false}
            disabled={submitting}
            placeholder={t('credentialsPanel.passwordPlaceholder')}
            className="h-11 w-full rounded-lg bg-[#111218] px-3.5 text-[14px] text-[#f2f3f5] placeholder-[#6d717c] outline-none transition-colors focus:bg-[#1b1c23] focus-visible:outline-none disabled:opacity-60"
          />
        </div>

        {formError ? (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-[#f23f43]/10 p-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#fa777c]" aria-hidden="true" />
            <p className="text-[12.5px] leading-snug text-[#f6b8bb]">{formError}</p>
          </div>
        ) : null}

        <div className="flex items-start gap-2.5 rounded-xl bg-[#111218] px-3.5 py-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#949cf7]" aria-hidden="true" />
          <p className="text-[12px] leading-relaxed text-[#949ba4]">
            {t('credentialsPanel.privacyNote')}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2.5 bg-[#14151b] px-6 py-3.5">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98] disabled:opacity-50"
        >
          {t('actions.cancel', { ns: 'common' })}
        </button>
        <button
          type="submit"
          disabled={submitting || emailInput.trim().length === 0 || passwordInput.length === 0}
          className="du-btn du-btn-primary px-4 text-[13.5px]"
        >
          {t('credentialsPanel.submit')}
        </button>
      </div>
    </form>
  );
}
