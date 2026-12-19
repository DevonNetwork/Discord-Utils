'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CircleCheck,
  Eraser,
  ImageIcon,
  CircleAlert,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import {
  buildDiscordGatewayActivity,
  type CustomRpcActivityType,
  type CustomRpcResponse,
  type CustomRpcStatus,
  type CustomRpcTimestampMode,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useDashboardAuth } from '@/components/dashboard/dashboard-auth-context';
import {
  FieldLabel,
  GHOST_BUTTON_CLASS,
  ICON_BUTTON_CLASS,
  Section,
  SegmentedControl,
} from '@/components/dashboard/commands/form-controls';
import { UserAvatar } from '@/components/dashboard/user-avatar';
import { CopyButton, useNow } from '@/components/landing/discord-chat';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import {
  ApiClientError,
  deleteCustomRpc,
  fetchCustomRpc,
  saveCustomRpc,
  startCustomRpc,
  stopCustomRpc,
} from '@/lib/api-client';
import {
  createEmptyRpcDraft,
  draftFromConfig,
  draftToInput,
  formatRpcDuration,
  isSameRpcDraft,
  resolveRpcImageUrl,
  RPC_LIMITS,
  RPC_PRESETS,
  validateRpcDraft,
  type CustomRpcDraft,
  type CustomRpcIssues,
  type RpcPresetId,
} from '@/lib/custom-rpc-draft';
import { PartyMeter, RpcField, RpcStepper } from './rpc-fields';
import { ACTIVITY_TYPE_ICONS, RpcProfilePreview, StatusGlyph } from './rpc-preview';

const EASE = [0.22, 1, 0.36, 1] as const;
const ACTIVITY_TYPES: readonly CustomRpcActivityType[] = [0, 1, 2, 3, 5];
const STATUSES: readonly CustomRpcStatus[] = ['online', 'idle', 'dnd', 'invisible'];
const TIMESTAMP_MODES: readonly CustomRpcTimestampMode[] = ['none', 'now', 'time', 'custom'];
const PRESET_IDS = Object.keys(RPC_PRESETS) as RpcPresetId[];
const CONNECTING_POLL_MS = 1500;
const LIVE_POLL_MS = 20_000;

type PendingAction = 'save' | 'start' | 'stop' | 'delete';
type RemoteState =
  | { accountId: string; status: 'ready'; data: CustomRpcResponse }
  | { accountId: string; status: 'error'; message: string };

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

function FieldError({ message }: { message: string | undefined }) {
  return (
    <AnimatePresence initial={false}>
      {message ? (
        <motion.p
          role="alert"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className="mt-1.5 text-[12px] text-[#f27474]"
        >
          {message}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

const ORB_TONES: Record<'off' | 'connecting' | 'live' | 'error', string> = {
  off: '#6c7079',
  connecting: '#949cf7',
  live: '#2fe37a',
  error: '#f27474',
};

function BroadcastOrb({ state }: { state: 'off' | 'connecting' | 'live' | 'error' }) {
  const reduce = useReducedMotion();
  const tone = ORB_TONES[state];
  const active = state === 'live' || state === 'connecting';

  return (
    <span
      aria-hidden="true"
      className="relative flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-500"
      style={{ backgroundColor: `${tone}1f` }}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="relative">
        {[1, 2].map((ring) => {
          const radius = 4 + ring * 3.5;
          return (
            <g key={ring}>
              {[-1, 1].map((side) => (
                <motion.path
                  key={side}
                  d={
                    side === 1
                      ? `M ${12 + radius * 0.55} ${12 - radius * 0.7} A ${radius} ${radius} 0 0 1 ${12 + radius * 0.55} ${12 + radius * 0.7}`
                      : `M ${12 - radius * 0.55} ${12 - radius * 0.7} A ${radius} ${radius} 0 0 0 ${12 - radius * 0.55} ${12 + radius * 0.7}`
                  }
                  stroke={tone}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  initial={false}
                  animate={{
                    opacity: active ? [0.15, 0.9, 0.15] : state === 'error' ? 0.18 : 0.32,
                  }}
                  transition={
                    active && !reduce
                      ? {
                          duration: state === 'connecting' ? 1 : 1.8,
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: ring * 0.18,
                        }
                      : { duration: 0.4 }
                  }
                />
              ))}
            </g>
          );
        })}
        <motion.circle
          cx="12"
          cy="12"
          r="2.6"
          fill={tone}
          initial={false}
          animate={
            state === 'live' && !reduce
              ? { scale: [1, 1.18, 1] }
              : state === 'error' && !reduce
                ? { scale: [1, 0.82, 1] }
                : { scale: 1 }
          }
          transition={
            state === 'live'
              ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
              : state === 'error'
                ? { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.3 }
          }
          style={{ transformOrigin: 'center' }}
        />
      </svg>
    </span>
  );
}

function LiveClock({ since }: { since: string | null }) {
  const now = useNow();
  if (!since || now === null) {
    return null;
  }
  const started = Date.parse(since);
  if (Number.isNaN(started)) {
    return null;
  }
  return (
    <span dir="ltr" className="font-mono tabular-nums">
      {formatRpcDuration(now - started)}
    </span>
  );
}

function ActivityTypePicker({
  value,
  onChange,
}: {
  value: CustomRpcActivityType;
  onChange: (type: CustomRpcActivityType) => void;
}) {
  const { t } = useT('rpc');
  const labelId = useId();
  const reduce = useReducedMotion();
  return (
    <div>
      <FieldLabel id={labelId} label={t('activity.type')} />
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="grid grid-cols-5 gap-1 rounded-xl bg-[#0d0e12] p-1"
      >
        {ACTIVITY_TYPES.map((type) => {
          const Icon = ACTIVITY_TYPE_ICONS[type];
          const selected = type === value;
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(type)}
              className={`relative flex h-[60px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg text-[12px] font-medium transition-colors duration-150 active:scale-[0.97] ${
                selected ? 'text-white' : 'text-[#949ba4] hover:text-[#f2f3f5]'
              }`}
            >
              {selected ? (
                <motion.span
                  layoutId="rpc-type-thumb"
                  transition={reduce ? { duration: 0 } : { duration: 0.32, ease: EASE }}
                  className="absolute inset-0 rounded-lg bg-[#24252e]"
                />
              ) : null}
              <motion.span
                className="relative"
                animate={selected && !reduce ? { y: [0, -3, 0], rotate: [0, -8, 0] } : {}}
                transition={{ duration: 0.4, ease: EASE }}
              >
                <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
              </motion.span>
              <span className="relative truncate px-1">{t(`types.${type}`)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function imageSourceHint(
  value: string,
  resolved: string | null,
  applicationId: string,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!resolved) {
    return /^\d{17,20}$/.test(applicationId.trim()) ? null : 'keyNeedsApp';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return 'source.url';
  }
  return trimmed.startsWith('mp:') ? 'source.proxy' : 'source.asset';
}

function ImageField({
  label,
  tooltipLabel,
  value,
  tooltip,
  applicationId,
  issue,
  round = false,
  onChange,
  onTooltipChange,
}: {
  label: string;
  tooltipLabel: string;
  value: string;
  tooltip: string;
  applicationId: string;
  issue: string | undefined;
  round?: boolean;
  onChange: (value: string) => void;
  onTooltipChange: (value: string) => void;
}) {
  const { t } = useT('rpc');
  const resolved = resolveRpcImageUrl(value, applicationId);
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = resolved !== null && resolved !== failed;
  const hintKey = imageSourceHint(value, resolved, applicationId);

  return (
    <div className="min-w-0 space-y-2.5">
      <RpcField
        label={label}
        value={value}
        limit={RPC_LIMITS.image}
        placeholder="https://… / mp:external/…"
        leading={
          <span
            className={`relative flex size-6 items-center justify-center overflow-hidden bg-white/[0.05] text-[#6d6f78] ${
              round ? 'rounded-full' : 'rounded-[5px]'
            }`}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {showImage ? (
                <motion.img
                  key={resolved}
                  src={resolved}
                  alt=""
                  draggable={false}
                  onError={() => setFailed(resolved)}
                  initial={{ opacity: 0, scale: 1.25 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="absolute inset-0 size-full object-cover"
                />
              ) : (
                <motion.span
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex"
                >
                  <ImageIcon size={13} strokeWidth={1.8} aria-hidden="true" />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        }
        mono
        ltr
        inputMode="url"
        clearLabel={t('fields.clear', { label })}
        error={issue}
        hint={hintKey ? t(`art.${hintKey}`) : undefined}
        onChange={onChange}
      />
      <RpcField
        label={tooltipLabel}
        value={tooltip}
        limit={RPC_LIMITS.tooltip}
        placeholder={t('art.tooltipPlaceholder')}
        compact
        onChange={onTooltipChange}
      />
    </div>
  );
}

function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const { t } = useT('rpc');
  const id = useId();
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id} label={label} />
      <div className="flex items-center gap-1.5">
        <DateTimePicker
          id={id}
          value={value === null ? null : new Date(value)}
          onChange={(next) => onChange(next.getTime())}
          className="min-w-0 flex-1"
        />
        {value !== null ? (
          <button
            type="button"
            aria-label={t('time.clear', { label })}
            onClick={() => onChange(null)}
            className={ICON_BUTTON_CLASS}
          >
            <Eraser size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="h-[640px] animate-pulse rounded-xl bg-[#121318] motion-reduce:animate-none" />
      <div className="h-[460px] animate-pulse rounded-2xl bg-[#121318] motion-reduce:animate-none" />
    </div>
  );
}

export function CustomRpcWorkspace() {
  const { t } = useT('rpc');
  const reduce = useReducedMotion();
  const issuesId = useId();
  const { activeConnectedAccount, connectedAccounts, isLoadingAccounts, openAddAccountModal } =
    useDashboardAuth();
  const accountId = activeConnectedAccount?.id ?? null;

  const [remote, setRemote] = useState<RemoteState | null>(null);
  const [draft, setDraft] = useState<CustomRpcDraft>(createEmptyRpcDraft);
  const [baseline, setBaseline] = useState<CustomRpcDraft>(createEmptyRpcDraft);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showIssues, setShowIssues] = useState(false);
  const [previewAnchor] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const [pollTick, setPollTick] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [buttonKeys, setButtonKeys] = useState<number[]>([]);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const consoleRef = useRef<HTMLElement>(null);
  const activeAccountRef = useRef<string | null>(accountId);
  const actionControllerRef = useRef<AbortController | null>(null);
  const nextButtonIdRef = useRef(0);

  useEffect(() => {
    activeAccountRef.current = accountId;
    actionControllerRef.current?.abort();
    actionControllerRef.current = null;
    queueMicrotask(() => {
      setConfirmDelete(false);
      setPending(null);
      setActionError(null);
    });
    return () => {
      actionControllerRef.current?.abort();
    };
  }, [accountId]);

  const current = remote && remote.accountId === accountId ? remote : null;
  const data = current?.status === 'ready' ? current.data : null;
  const runtime = data?.runtime ?? null;
  const runtimeState = runtime?.state ?? 'disconnected';

  const adopt = useCallback((response: CustomRpcResponse, forAccount: string) => {
    setRemote({ accountId: forAccount, status: 'ready', data: response });
    const next = response.config ? draftFromConfig(response.config) : createEmptyRpcDraft();
    setButtonKeys(next.buttons.map(() => ++nextButtonIdRef.current));
    setDraft(next);
    setBaseline(next);
  }, []);

  useEffect(() => {
    if (!accountId) {
      return;
    }
    const controller = new AbortController();
    fetchCustomRpc(accountId, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }
        adopt(response, accountId);
        setActionError(null);
        setShowIssues(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setRemote({
          accountId,
          status: 'error',
          message: errorMessage(error, t('errors.load')),
        });
      });
    return () => controller.abort();
  }, [accountId, adopt, reloadKey, t]);

  useEffect(() => {
    if (!accountId || pending !== null) {
      return;
    }
    if (runtimeState !== 'connecting' && runtimeState !== 'connected') {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        fetchCustomRpc(accountId, controller.signal)
          .then((response) => {
            if (controller.signal.aborted) {
              return;
            }
            setRemote((previous) =>
              previous && previous.accountId === accountId
                ? { accountId, status: 'ready', data: response }
                : previous,
            );
          })
          .catch(() => undefined)
          .finally(() => {
            if (!controller.signal.aborted) {
              setPollTick((tick) => tick + 1);
            }
          });
      },
      runtimeState === 'connecting' ? CONNECTING_POLL_MS : LIVE_POLL_MS,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [accountId, pending, pollTick, runtimeState, runtime?.lastUpdatedAt, runtime?.connectedAt]);

  const consoleMounted = current?.status === 'ready';
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const bar = consoleRef.current;
    if (!consoleMounted || !sentinel || !bar) {
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const offset = Number.parseFloat(window.getComputedStyle(bar).top) || 0;
      setStuck(sentinel.getBoundingClientRect().top < offset - 1);
    };
    const schedule = () => {
      if (frame === 0) {
        frame = window.requestAnimationFrame(measure);
      }
    };
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    };
  }, [consoleMounted]);

  useEffect(() => {
    if (!confirmDelete) {
      return;
    }
    const timer = window.setTimeout(() => setConfirmDelete(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  const validation = useMemo(() => validateRpcDraft(draft), [draft]);
  const issues: CustomRpcIssues = useMemo(() => {
    if (!showIssues) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(validation.issues).map(([path, message]) => {
        const key = path.replace(
          /^buttons\.\d+\.(label|url)$/,
          (_, field: string) => `button${field === 'url' ? 'Url' : 'Label'}`,
        );
        return [path, t(`issues.${key}`, { defaultValue: message })];
      }),
    );
  }, [showIssues, t, validation.issues]);
  const issueCount = Object.keys(validation.issues).length;
  const dirty = !isSameRpcDraft(draft, baseline);
  const hasSaved = data?.config != null;
  const live = runtimeState === 'connected';
  const connecting = runtimeState === 'connecting' || pending === 'start';
  const orbState = connecting
    ? 'connecting'
    : live
      ? 'live'
      : runtimeState === 'error'
        ? 'error'
        : 'off';

  const payloadJson = useMemo(() => {
    if (!validation.config) {
      return null;
    }
    return JSON.stringify(
      {
        op: 3,
        d: {
          since: 0,
          activities: [buildDiscordGatewayActivity(validation.config, { nowMs: previewAnchor })],
          status: validation.config.status,
          afk: false,
        },
      },
      null,
      2,
    );
  }, [previewAnchor, validation.config]);

  const update = (patch: Partial<CustomRpcDraft>) =>
    setDraft((currentDraft) => ({ ...currentDraft, ...patch }));

  async function run(action: PendingAction) {
    if (!accountId) {
      return;
    }
    if ((action === 'save' || action === 'start') && !validation.config) {
      setShowIssues(true);
      return;
    }
    actionControllerRef.current?.abort();
    const controller = new AbortController();
    actionControllerRef.current = controller;
    const targetAccountId = accountId;

    setPending(action);
    setActionError(null);
    try {
      const response =
        action === 'save'
          ? await saveCustomRpc(draftToInput(draft), targetAccountId, controller.signal)
          : action === 'start'
            ? await startCustomRpc(draftToInput(draft), targetAccountId, controller.signal)
            : action === 'stop'
              ? await stopCustomRpc(targetAccountId, controller.signal)
              : await deleteCustomRpc(targetAccountId, controller.signal);
      if (controller.signal.aborted || activeAccountRef.current !== targetAccountId) {
        return;
      }
      adopt(response, targetAccountId);
      setShowIssues(false);
    } catch (error) {
      if (controller.signal.aborted || activeAccountRef.current !== targetAccountId) {
        return;
      }
      setActionError(errorMessage(error, t(`errors.${action}`)));
    } finally {
      if (actionControllerRef.current === controller) {
        actionControllerRef.current = null;
      }
      if (!controller.signal.aborted && activeAccountRef.current === targetAccountId) {
        setPending(null);
      }
    }
  }

  function applyPreset(id: RpcPresetId) {
    const preset = RPC_PRESETS[id];
    setDraft((currentDraft) => ({
      ...currentDraft,
      type: preset.type,
      timestampMode: preset.timestampMode,
      appName: t(`presets.${id}.name`),
      details: t(`presets.${id}.details`),
      state: t(`presets.${id}.state`),
      partySize: preset.party ? '2' : '',
      partyMax: preset.party ? '4' : '',
    }));
  }

  if (!isLoadingAccounts && !activeConnectedAccount) {
    return (
      <section className="du-fade-in flex flex-col items-center rounded-xl bg-[#121318] px-6 py-14 text-center">
        <span className="relative mb-5 flex size-14 items-center justify-center">
          <span className="du-rpc-wave absolute inset-0 rounded-full bg-[#5865f2]/20" />
          <span className="relative flex size-11 items-center justify-center rounded-xl bg-[#5865f2]/18 text-[#c9cdff]">
            <Zap size={22} aria-hidden="true" />
          </span>
        </span>
        <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#f2f3f5]">
          {t('empty.heading')}
        </h2>
        <p className="mt-1.5 max-w-md text-[13.5px] text-[#949ba4]">
          {connectedAccounts.length > 0 ? t('empty.pickAccount') : t('empty.body')}
        </p>
        <button type="button" onClick={openAddAccountModal} className="du-btn du-btn-primary mt-6">
          <Plus size={16} aria-hidden="true" />
          {t('empty.addAccount')}
        </button>
      </section>
    );
  }

  if (isLoadingAccounts || !current) {
    return <EditorSkeleton />;
  }

  if (current.status === 'error') {
    return (
      <section className="flex flex-wrap items-center gap-4 rounded-xl bg-[#121318] px-5 py-4">
        <TriangleAlert size={18} className="text-[#f27474]" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[13.5px] text-[#f27474]">{current.message}</p>
        <button
          type="button"
          onClick={() => setReloadKey((value) => value + 1)}
          className="du-btn du-btn-neutral"
        >
          <RotateCcw size={15} aria-hidden="true" />
          {t('errors.retry')}
        </button>
      </section>
    );
  }

  const statusTitle =
    orbState === 'live'
      ? t('console.live')
      : orbState === 'connecting'
        ? t('console.connecting')
        : orbState === 'error'
          ? t('console.error')
          : t('console.off');

  return (
    <div className="space-y-5">
      <div ref={sentinelRef} aria-hidden="true" className="h-0" />
      <motion.section
        ref={consoleRef}
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE }}
        aria-live="polite"
        aria-label={t('console.region')}
        className={`sticky top-[calc(var(--du-sticky-top,0px)+12px)] z-10 overflow-hidden rounded-2xl transition-[background-color,box-shadow] duration-300 ${
          stuck
            ? 'bg-[#15161c]/85 shadow-[0_20px_44px_-16px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.05)] backdrop-blur-xl'
            : 'bg-[#121318]'
        }`}
      >
        <div
          className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-3 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-4 ${
            stuck ? 'py-2' : 'py-3.5'
          }`}
        >
          <motion.span
            animate={{ scale: stuck ? 0.86 : 1 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="flex shrink-0"
          >
            <BroadcastOrb state={orbState} />
          </motion.span>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.p
                  key={orbState}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className="truncate text-[14px] font-semibold text-[#f2f3f5]"
                >
                  {statusTitle}
                </motion.p>
              </AnimatePresence>
              {orbState === 'live' ? (
                <span className="text-[12.5px] font-medium text-[#7ee2a8]">
                  <LiveClock since={runtime?.connectedAt ?? null} />
                </span>
              ) : null}
            </div>
            <AnimatePresence initial={false}>
              {stuck ? null : (
                <motion.p
                  key="subtitle"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className="truncate overflow-hidden text-[12.5px] text-[#867e8e]"
                >
                  {orbState === 'live' ? (
                    t('console.liveHint')
                  ) : orbState === 'error' ? (
                    <span className="text-[#f27474]">
                      {runtime?.lastError ?? t('console.errorFallback')}
                    </span>
                  ) : orbState === 'connecting' ? (
                    t('console.connectingHint')
                  ) : hasSaved ? (
                    t('console.offSaved')
                  ) : (
                    t('console.offNew')
                  )}
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {activeConnectedAccount ? (
            <div className="hidden h-10 max-w-[19rem] min-w-0 items-center gap-2.5 rounded-xl bg-white/[0.035] ps-1.5 pe-3 md:flex">
              <span className="relative shrink-0">
                <UserAvatar user={activeConnectedAccount} size={26} />
                <span className="absolute -end-0.5 -bottom-0.5 flex size-3.5 items-center justify-center rounded-full bg-[#1a1b21]">
                  <StatusGlyph status={draft.status} size={9} cutout="#1a1b21" />
                </span>
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[11px] text-[#80848e]">
                  {t(`preview.headers.${draft.type}`)}
                </span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={draft.appName.trim() || 'untitled'}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: EASE }}
                    className="block truncate text-[13px] font-semibold text-[#f2f3f5]"
                  >
                    {draft.appName.trim() || t('preview.untitled')}
                  </motion.span>
                </AnimatePresence>
              </span>
            </div>
          ) : null}

          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            <AnimatePresence initial={false}>
              {dirty ? (
                <motion.span
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: 'auto' }}
                  exit={{ opacity: 0, width: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  title={t('console.unsaved')}
                  className="me-auto inline-flex h-6 items-center gap-1.5 overflow-hidden text-[12px] font-medium whitespace-nowrap text-[#f0b232] sm:me-0"
                >
                  <motion.span
                    initial={reduce ? false : { rotate: 0 }}
                    animate={reduce ? undefined : { rotate: [0, -14, 12, -8, 0] }}
                    transition={{ duration: 0.5, delay: 0.15 }}
                    className="flex shrink-0"
                  >
                    <CircleAlert size={14} strokeWidth={2.2} aria-hidden="true" />
                  </motion.span>
                  <span className={stuck ? 'sr-only' : ''}>{t('console.unsaved')}</span>
                </motion.span>
              ) : null}
            </AnimatePresence>

            {live || runtimeState === 'connecting' ? (
              <>
                <button
                  type="button"
                  onClick={() => void run('stop')}
                  disabled={pending !== null}
                  className="du-btn du-btn-danger"
                >
                  <Square size={12} fill="currentColor" aria-hidden="true" />
                  {pending === 'stop' ? t('console.stopping') : t('console.stop')}
                </button>
                <button
                  type="button"
                  onClick={() => void run('save')}
                  disabled={pending !== null || !dirty}
                  className="du-btn du-btn-primary"
                >
                  <Sparkles size={15} aria-hidden="true" />
                  {pending === 'save' ? t('console.pushing') : t('console.push')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void run('save')}
                  disabled={pending !== null || !dirty}
                  className="du-btn du-btn-neutral"
                >
                  {pending === 'save' ? t('console.saving') : t('console.save')}
                </button>
                <button
                  type="button"
                  onClick={() => void run('start')}
                  disabled={pending !== null}
                  className="du-btn du-btn-primary"
                >
                  <Zap size={15} fill="currentColor" aria-hidden="true" />
                  {pending === 'start' ? t('console.starting') : t('console.start')}
                </button>
              </>
            )}
          </div>
        </div>

        <AnimatePresence>
          {connecting ? (
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="du-rpc-track pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden"
            />
          ) : null}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {actionError || (showIssues && issueCount > 0) ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE }}
              className="overflow-hidden"
            >
              <div
                id={issuesId}
                role="alert"
                className="flex items-start gap-2 bg-[#f23f43]/[0.07] px-5 py-2.5 text-[12.5px] text-[#f27474]"
              >
                <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{actionError ?? t('console.fixIssues', { count: issueCount })}</span>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.section>

      <p className="flex items-start gap-2 px-1 text-[12.5px] leading-relaxed text-[#949ba4]">
        <TriangleAlert size={14} className="mt-0.5 shrink-0 text-[#f0b232]" aria-hidden="true" />
        <span>{t('warning')}</span>
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE, delay: 0.06 }}
          className="min-w-0 divide-y divide-white/[0.05] rounded-xl bg-[#121318]"
        >
          <Section
            title={t('activity.heading')}
            hint={t('activity.hint')}
            aside={
              <div className="flex flex-wrap gap-1">
                {PRESET_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyPreset(id)}
                    className="h-7 cursor-pointer rounded-full bg-white/[0.05] px-2.5 text-[12px] font-medium text-[#b5bac1] transition-[background-color,color,transform] duration-150 hover:bg-white/[0.09] hover:text-white active:scale-95"
                  >
                    {t(`presets.${id}.label`)}
                  </button>
                ))}
              </div>
            }
          >
            <ActivityTypePicker value={draft.type} onChange={(type) => update({ type })} />
            <RpcField
              label={t('activity.name')}
              value={draft.appName}
              limit={RPC_LIMITS.appName}
              placeholder={t('activity.namePlaceholder')}
              clearLabel={t('fields.clear', { label: t('activity.name') })}
              error={issues.appName}
              onChange={(appName) => update({ appName })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <RpcField
                label={t('activity.details')}
                value={draft.details}
                limit={RPC_LIMITS.details}
                placeholder={t('activity.detailsPlaceholder')}
                clearLabel={t('fields.clear', { label: t('activity.details') })}
                onChange={(details) => update({ details })}
              />
              <RpcField
                label={t('activity.state')}
                value={draft.state}
                limit={RPC_LIMITS.state}
                placeholder={t('activity.statePlaceholder')}
                clearLabel={t('fields.clear', { label: t('activity.state') })}
                onChange={(state) => update({ state })}
              />
            </div>
            <AnimatePresence initial={false}>
              {draft.type === 1 ? (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: EASE }}
                  className="overflow-hidden"
                >
                  <RpcField
                    label={t('activity.streamUrl')}
                    value={draft.streamUrl}
                    limit={RPC_LIMITS.buttonUrl}
                    placeholder="https://twitch.tv/…"
                    mono
                    ltr
                    inputMode="url"
                    error={issues.streamUrl}
                    onChange={(streamUrl) => update({ streamUrl })}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </Section>

          <Section title={t('art.heading')} hint={t('art.hint')}>
            <div className="grid gap-5 sm:grid-cols-2">
              <ImageField
                label={t('art.large')}
                tooltipLabel={t('art.largeTooltip')}
                value={draft.imageBig}
                tooltip={draft.imageBigTooltip}
                applicationId={draft.applicationId}
                issue={issues.imageBig}
                onChange={(imageBig) => update({ imageBig })}
                onTooltipChange={(imageBigTooltip) => update({ imageBigTooltip })}
              />
              <ImageField
                label={t('art.small')}
                tooltipLabel={t('art.smallTooltip')}
                value={draft.imageSmall}
                tooltip={draft.imageSmallTooltip}
                applicationId={draft.applicationId}
                issue={issues.imageSmall}
                round
                onChange={(imageSmall) => update({ imageSmall })}
                onTooltipChange={(imageSmallTooltip) => update({ imageSmallTooltip })}
              />
            </div>
            <RpcField
              label={t('art.applicationId')}
              value={draft.applicationId}
              placeholder="1234567890123456789"
              mono
              ltr
              inputMode="numeric"
              error={issues.applicationId}
              hint={t('art.applicationIdHint')}
              trailing={
                <AnimatePresence initial={false}>
                  {/^\d{17,20}$/.test(draft.applicationId) ? (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.4, rotate: -30 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.4 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                      className="me-3.5 flex shrink-0 text-[#23a55a]"
                    >
                      <CircleCheck size={16} aria-hidden="true" />
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              }
              onChange={(applicationId) =>
                update({ applicationId: applicationId.replace(/\D/g, '').slice(0, 20) })
              }
            />
          </Section>

          <Section title={t('time.heading')} hint={t(`time.hints.${draft.timestampMode}`)}>
            <SegmentedControl
              label={t('time.heading')}
              value={draft.timestampMode}
              onChange={(timestampMode) => update({ timestampMode })}
              options={TIMESTAMP_MODES.map((mode) => ({
                value: mode,
                label: t(`time.modes.${mode}`),
              }))}
            />
            <AnimatePresence initial={false}>
              {draft.timestampMode === 'custom' ? (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: EASE }}
                  className="overflow-hidden"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TimeField
                      label={t('time.start')}
                      value={draft.startTime}
                      onChange={(startTime) => update({ startTime })}
                    />
                    <TimeField
                      label={t('time.end')}
                      value={draft.endTime}
                      onChange={(endTime) => update({ endTime })}
                    />
                  </div>
                  <FieldError message={issues.endTime} />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </Section>

          <Section title={t('extras.heading')} hint={t('extras.hint')}>
            <div>
              <div className="grid grid-cols-2 gap-4">
                <RpcStepper
                  label={t('extras.partySize')}
                  value={draft.partySize}
                  placeholder="2"
                  decreaseLabel={t('extras.decrease', { label: t('extras.partySize') })}
                  increaseLabel={t('extras.increase', { label: t('extras.partySize') })}
                  invalid={Boolean(issues.partySize ?? issues.partyMax)}
                  onChange={(partySize) => update({ partySize })}
                />
                <RpcStepper
                  label={t('extras.partyMax')}
                  value={draft.partyMax}
                  placeholder="4"
                  decreaseLabel={t('extras.decrease', { label: t('extras.partyMax') })}
                  increaseLabel={t('extras.increase', { label: t('extras.partyMax') })}
                  invalid={Boolean(issues.partySize ?? issues.partyMax)}
                  onChange={(partyMax) => update({ partyMax })}
                />
              </div>
              <div className="mt-2.5">
                <PartyMeter size={draft.partySize} max={draft.partyMax} />
              </div>
              <FieldError message={issues.partySize ?? issues.partyMax} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-[#b5bac1]">
                  {t('extras.buttons', { count: draft.buttons.length, max: RPC_LIMITS.buttons })}
                </span>
                <button
                  type="button"
                  disabled={draft.buttons.length >= RPC_LIMITS.buttons}
                  onClick={() => {
                    const nextKey = ++nextButtonIdRef.current;
                    setButtonKeys((keys) => [...keys, nextKey]);
                    update({ buttons: [...draft.buttons, { label: '', url: '' }] });
                  }}
                  className={`${GHOST_BUTTON_CLASS} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <Plus size={14} aria-hidden="true" />
                  {t('extras.addButton')}
                </button>
              </div>
              <AnimatePresence initial={false}>
                {draft.buttons.map((button, index) => (
                  <motion.div
                    key={buttonKeys[index] ?? index}
                    layout
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.26, ease: EASE }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-xl bg-[#19191d]/70 p-3">
                      <div className="mb-2.5 flex items-center gap-2">
                        <span className="flex size-5 items-center justify-center rounded-md bg-white/[0.06] font-mono text-[11px] text-[#dbdee1]">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[#949ba4]">
                          {button.label.trim() || t('extras.buttonTitle', { index: index + 1 })}
                        </span>
                        <button
                          type="button"
                          aria-label={t('extras.removeButton', { index: index + 1 })}
                          onClick={() => {
                            setButtonKeys((keys) =>
                              keys.filter((_, itemIndex) => itemIndex !== index),
                            );
                            update({
                              buttons: draft.buttons.filter((_, itemIndex) => itemIndex !== index),
                            });
                          }}
                          className={`${ICON_BUTTON_CLASS} hover:bg-[#f23f43]/10 hover:text-[#f27474]`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                        <RpcField
                          label={t('extras.buttonLabel')}
                          value={button.label}
                          limit={RPC_LIMITS.buttonLabel}
                          compact
                          error={issues[`buttons.${index}.label`]}
                          onChange={(label) =>
                            update({
                              buttons: draft.buttons.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, label } : item,
                              ),
                            })
                          }
                        />
                        <RpcField
                          label={t('extras.buttonUrl')}
                          value={button.url}
                          limit={RPC_LIMITS.buttonUrl}
                          placeholder="https://…"
                          mono
                          ltr
                          compact
                          inputMode="url"
                          error={issues[`buttons.${index}.url`]}
                          onChange={(url) =>
                            update({
                              buttons: draft.buttons.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, url } : item,
                              ),
                            })
                          }
                        />
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </Section>

          <Section title={t('status.heading')} hint={t('status.hint')}>
            <div
              role="radiogroup"
              aria-label={t('status.heading')}
              className="grid grid-cols-2 gap-1.5"
            >
              {STATUSES.map((status) => {
                const selected = draft.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => update({ status })}
                    className={`relative flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] ${
                      selected
                        ? 'text-white'
                        : 'bg-[#19191d] text-[#949ba4] hover:bg-[#1e1e23] hover:text-[#f2f3f5]'
                    }`}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="rpc-status-thumb"
                        transition={reduce ? { duration: 0 } : { duration: 0.3, ease: EASE }}
                        className="absolute inset-0 rounded-lg bg-[#24252e]"
                      />
                    ) : null}
                    <span className="relative flex">
                      <StatusGlyph status={status} size={12} />
                    </span>
                    <span className="relative truncate">{t(`status.options.${status}`)}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={() => {
                setDraft(baseline);
                setShowIssues(false);
              }}
              disabled={!dirty || pending !== null}
              className={`${GHOST_BUTTON_CLASS} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <RotateCcw size={14} aria-hidden="true" />
              {t('footer.revert')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmDelete) {
                  setConfirmDelete(false);
                  void run('delete');
                } else {
                  setConfirmDelete(true);
                }
              }}
              disabled={!hasSaved || pending !== null}
              className={`${GHOST_BUTTON_CLASS} hover:bg-[#f23f43]/10 hover:text-[#f27474] disabled:cursor-not-allowed disabled:opacity-40 ${
                confirmDelete ? 'bg-[#f23f43]/12 text-[#f27474]' : ''
              }`}
            >
              <Trash2 size={14} aria-hidden="true" />
              {pending === 'delete'
                ? t('footer.deleting')
                : confirmDelete
                  ? t('footer.confirmDelete')
                  : t('footer.delete')}
            </button>
          </div>
        </motion.div>

        <motion.aside
          initial={reduce ? false : { opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.12 }}
          aria-label={t('preview.heading')}
          className="min-w-0 space-y-4 lg:sticky lg:top-[calc(var(--du-sticky-top,0px)+96px)]"
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[11px] font-medium tracking-[0.08em] text-[#867e8e] uppercase">
              {t('preview.heading')}
            </h2>
            <AnimatePresence mode="popLayout" initial={false}>
              {live ? (
                <motion.span
                  key="live"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#7ee2a8]"
                >
                  <span
                    className="du-rpc-dot size-1.5 rounded-full bg-[#22ff73]"
                    aria-hidden="true"
                  />
                  {t('preview.onAir')}
                </motion.span>
              ) : (
                <motion.span
                  key="note"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="text-[11.5px] text-[#80848e]"
                >
                  {t('preview.note')}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className="rounded-2xl bg-[#0d0e12] px-4 py-6 sm:px-6">
            <RpcProfilePreview
              account={activeConnectedAccount}
              draft={draft}
              anchorMs={
                live && runtime?.connectedAt ? Date.parse(runtime.connectedAt) : previewAnchor
              }
            />
          </div>
          <details className="group rounded-xl bg-[#121318]">
            <summary className="flex h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-[13px] font-medium text-[#b5bac1] transition-colors hover:text-white [&::-webkit-details-marker]:hidden">
              <span>{t('payload.heading')}</span>
              <span className="text-[11.5px] text-[#80848e] group-open:hidden">
                {t('payload.show')}
              </span>
            </summary>
            <div className="px-4 pb-4">
              {payloadJson ? (
                <div className="overflow-hidden rounded-lg bg-[#0f1013]">
                  <div className="flex items-center justify-between gap-3 px-4 py-2">
                    <span dir="ltr" className="font-mono text-xs text-white/50">
                      presence-update.json
                    </span>
                    <CopyButton value={payloadJson} label={t('payload.copy')} />
                  </div>
                  <pre
                    dir="ltr"
                    className="max-h-[22rem] overflow-auto px-4 pb-4 text-left font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap text-[#aab1ff]"
                  >
                    <code>{payloadJson}</code>
                  </pre>
                </div>
              ) : (
                <p className="rounded-lg bg-[#0f1013] px-4 py-3 text-[12.5px] text-[#949ba4]">
                  {t('payload.invalid')}
                </p>
              )}
            </div>
          </details>
        </motion.aside>
      </div>
    </div>
  );
}
