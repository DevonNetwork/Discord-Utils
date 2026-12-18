'use client';

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  EyeOff,
  Gamepad2,
  Headphones,
  MoreHorizontal,
  Radio,
  Smile,
  Trophy,
  Tv,
} from 'lucide-react';
import {
  buildCustomRpcTimestamps,
  type ConnectedAccount,
  type CustomRpcActivityType,
  type CustomRpcStatus,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { UserAvatar } from '@/components/dashboard/user-avatar';
import { useNow } from '@/components/landing/discord-chat';
import { formatRpcDuration, resolveRpcImageUrl, type CustomRpcDraft } from '@/lib/custom-rpc-draft';

const EASE = [0.22, 1, 0.36, 1] as const;
const POPOUT_BG = '#18191c';

export const ACTIVITY_TYPE_ICONS: Readonly<Record<CustomRpcActivityType, typeof Gamepad2>> = {
  0: Gamepad2,
  1: Radio,
  2: Headphones,
  3: Tv,
  5: Trophy,
};

const STATUS_COLORS: Readonly<Record<CustomRpcStatus, string>> = {
  online: '#23a55a',
  idle: '#f0b232',
  dnd: '#f23f43',
  invisible: '#80848e',
};

export function StatusGlyph({
  status,
  size = 12,
  cutout = '#111214',
}: {
  status: CustomRpcStatus;
  size?: number;
  cutout?: string;
}) {
  const color = STATUS_COLORS[status];
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      {status === 'online' ? <circle cx="6" cy="6" r="6" fill={color} /> : null}
      {status === 'idle' ? (
        <path fill={color} d="M6 0a6 6 0 1 0 6 6 4.5 4.5 0 0 1-6-6Z" transform="rotate(-20 6 6)" />
      ) : null}
      {status === 'dnd' ? (
        <>
          <circle cx="6" cy="6" r="6" fill={color} />
          <rect x="2.5" y="4.75" width="7" height="2.5" rx="1.25" fill={cutout} />
        </>
      ) : null}
      {status === 'invisible' ? (
        <>
          <circle cx="6" cy="6" r="6" fill={color} />
          <circle cx="6" cy="6" r="3" fill={cutout} />
        </>
      ) : null}
    </svg>
  );
}

function bannerStyle(account: ConnectedAccount | null): {
  backgroundColor: string;
  backgroundImage?: string;
} {
  if (account?.banner) {
    const extension = account.banner.startsWith('a_') ? 'gif' : 'png';
    return {
      backgroundColor: '#1e1f22',
      backgroundImage: `url(https://cdn.discordapp.com/banners/${account.discordId}/${account.banner}.${extension}?size=600)`,
    };
  }
  if (account?.accentColor !== null && account?.accentColor !== undefined) {
    return { backgroundColor: `#${account.accentColor.toString(16).padStart(6, '0')}` };
  }
  return { backgroundColor: '#5865f2' };
}

function useImage(url: string | null) {
  const [failed, setFailed] = useState<string | null>(null);
  return {
    src: url !== null && url !== failed ? url : null,
    onError: () => setFailed(url),
  };
}

function ArtworkTile({ draft }: { draft: CustomRpcDraft }) {
  const big = useImage(resolveRpcImageUrl(draft.imageBig, draft.applicationId));
  const small = useImage(resolveRpcImageUrl(draft.imageSmall, draft.applicationId));
  const Icon = ACTIVITY_TYPE_ICONS[draft.type];

  return (
    <div className="relative size-[60px] shrink-0">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={big.src ?? `icon-${draft.type}`}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.05 }}
          transition={{ duration: 0.3, ease: EASE }}
          className="absolute inset-0 overflow-hidden rounded-lg bg-[#2b2d31]"
          title={draft.imageBigTooltip || undefined}
        >
          {big.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={big.src}
              alt=""
              onError={big.onError}
              draggable={false}
              className="size-full object-cover"
            />
          ) : (
            <span className="flex size-full items-center justify-center text-[#b5bac1]">
              <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
            </span>
          )}
        </motion.div>
      </AnimatePresence>
      <AnimatePresence>
        {small.src ? (
          <motion.span
            key={small.src}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            title={draft.imageSmallTooltip || undefined}
            className="absolute -end-1 -bottom-1 size-5 overflow-hidden rounded-full bg-[#2b2d31] ring-2 ring-[#222326]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={small.src}
              alt=""
              onError={small.onError}
              draggable={false}
              className="size-full object-cover"
            />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function TimerLine({
  draft,
  anchorMs,
  variant,
}: {
  draft: CustomRpcDraft;
  anchorMs: number;
  variant: 'inline' | 'bar';
}) {
  const { t } = useT('rpc');
  const now = useNow();
  if (now === null || draft.timestampMode === 'none') {
    return null;
  }

  const stamps =
    draft.timestampMode === 'now'
      ? { start: anchorMs }
      : buildCustomRpcTimestamps(
          {
            timestampMode: draft.timestampMode,
            startTime: draft.startTime,
            endTime: draft.endTime,
          },
          now,
        );
  if (!stamps) {
    return null;
  }

  const { start, end } = stamps;
  const ranged = start !== undefined && end !== undefined && end > start;
  const barEligible = draft.type === 2 || draft.type === 3;
  if (variant === 'bar' && !(ranged && barEligible)) {
    return null;
  }
  if (variant === 'inline' && ranged && barEligible) {
    return null;
  }
  if (variant === 'bar' && start !== undefined && end !== undefined) {
    const total = end - start;
    const progress = Math.min(1, Math.max(0, (now - start) / total));
    return (
      <div className="mt-3 flex items-center gap-2" dir="ltr">
        <span className="font-mono text-[11px] text-[#b5bac1] tabular-nums">
          {formatRpcDuration(Math.min(total, Math.max(0, now - start)))}
        </span>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.14]">
          <div
            className="h-full origin-left rounded-full bg-[#f2f3f5] transition-transform duration-1000 ease-linear"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
        <span className="font-mono text-[11px] text-[#b5bac1] tabular-nums">
          {formatRpcDuration(total)}
        </span>
      </div>
    );
  }

  const Icon = ACTIVITY_TYPE_ICONS[draft.type];
  const label =
    end !== undefined
      ? t('preview.left', { time: formatRpcDuration(end - now) })
      : formatRpcDuration(now - (start ?? now));

  return (
    <p className="mt-0.5 flex items-center gap-1 text-[12px] leading-4 font-semibold text-[#23a55a]">
      <Icon size={12} strokeWidth={2.4} aria-hidden="true" />
      <span className="tabular-nums" dir="ltr">
        {label}
      </span>
    </p>
  );
}

function ActivityHeader({ type }: { type: CustomRpcActivityType }) {
  const { t } = useT('rpc');
  const reduce = useReducedMotion();
  return (
    <div className="relative h-4 min-w-0 flex-1 overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.p
          key={type}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
          transition={{ duration: 0.26, ease: EASE }}
          className="truncate text-[12px] leading-4 font-semibold text-[#b5bac1]"
        >
          {t(`preview.headers.${type}`)}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

function PopIn({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.26, ease: EASE }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function ActivityCard({ draft, anchorMs }: { draft: CustomRpcDraft; anchorMs: number }) {
  const { t } = useT('rpc');
  const name = draft.appName.trim() || t('preview.untitled');
  const party =
    draft.partySize.trim() && draft.partyMax.trim()
      ? t('preview.party', { size: draft.partySize.trim(), max: draft.partyMax.trim() })
      : '';
  const stateLine = [draft.state.trim(), party].filter(Boolean).join(' ');
  const buttons = draft.buttons.filter((button) => button.label.trim().length > 0);

  return (
    <div className="rounded-lg bg-[#222326] p-3">
      <div className="mb-2 flex items-center gap-2">
        <ActivityHeader type={draft.type} />
        <AnimatePresence>
          {draft.type === 1 ? (
            <motion.span
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              className="rounded-[4px] bg-[#f23f43] px-1.5 text-[10px] leading-4 font-bold tracking-[0.02em] text-white uppercase"
            >
              {t('preview.live')}
            </motion.span>
          ) : null}
        </AnimatePresence>
        <MoreHorizontal size={16} className="shrink-0 text-[#b5bac1]" aria-hidden="true" />
      </div>

      <div className="flex items-center gap-3">
        <ArtworkTile draft={draft} />
        <motion.div layout="position" className="min-w-0 flex-1">
          <p className="truncate text-[14px] leading-[18px] font-semibold text-[#f2f3f5]">{name}</p>
          <PopIn show={draft.details.trim().length > 0}>
            <p className="truncate text-[12px] leading-4 text-[#dbdee1]">{draft.details}</p>
          </PopIn>
          <PopIn show={stateLine.length > 0}>
            <p className="truncate text-[12px] leading-4 text-[#b5bac1]">{stateLine}</p>
          </PopIn>
          <TimerLine draft={draft} anchorMs={anchorMs} variant="inline" />
        </motion.div>
      </div>

      <TimerLine draft={draft} anchorMs={anchorMs} variant="bar" />

      <PopIn show={buttons.length > 0}>
        <div className="mt-3 space-y-1.5">
          {buttons.map((button, index) => (
            <motion.span
              key={index}
              layout
              className="flex h-8 w-full items-center justify-center truncate rounded-lg bg-[#3a3c42] px-3 text-[14px] font-medium text-[#f2f3f5]"
            >
              {button.label}
            </motion.span>
          ))}
        </div>
      </PopIn>
    </div>
  );
}

export function RpcProfilePreview({
  account,
  draft,
  anchorMs,
}: {
  account: ConnectedAccount | null;
  draft: CustomRpcDraft;
  anchorMs: number;
}) {
  const { t } = useT('rpc');
  const displayName = account?.displayName ?? t('preview.you');
  const username = account?.username ?? 'discord-utils';
  const invisible = draft.status === 'invisible';

  return (
    <div className="space-y-3">
      <div
        className="mx-auto w-full max-w-[300px] overflow-hidden rounded-lg shadow-[0_12px_32px_rgba(0,0,0,0.55),0_0_0_1px_rgba(255,255,255,0.06)]"
        style={{ backgroundColor: POPOUT_BG }}
      >
        <div className="relative">
          <div className="h-[105px] bg-cover bg-center" style={bannerStyle(account)} />
          <div className="absolute start-4 top-[61px]">
            <span
              className="relative block rounded-full p-[6px]"
              style={{ backgroundColor: POPOUT_BG }}
            >
              {account ? (
                <UserAvatar user={account} size={80} />
              ) : (
                <span className="block size-20 rounded-full bg-[#5865f2]" />
              )}
              <span
                className="absolute end-[6px] bottom-[6px] flex size-[26px] items-center justify-center rounded-full"
                style={{ backgroundColor: POPOUT_BG }}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={draft.status}
                    initial={{ scale: 0.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.3, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                    className="flex"
                  >
                    <StatusGlyph status={draft.status} size={16} cutout={POPOUT_BG} />
                  </motion.span>
                </AnimatePresence>
              </span>
            </span>
          </div>
        </div>

        <div className="px-4 pt-[52px] pb-4">
          <p className="truncate text-[20px] leading-6 font-bold text-[#f2f3f5]">{displayName}</p>
          <p className="truncate text-start text-[14px] leading-[18px] text-[#dbdee1]">
            <bdi>{username}</bdi>
          </p>

          <AnimatePresence initial={false}>
            {invisible ? null : (
              <motion.div
                key="activity"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3, ease: EASE }}
                className="overflow-hidden"
              >
                <div className="pt-3">
                  <ActivityCard draft={draft} anchorMs={anchorMs} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-3 flex h-10 items-center gap-2 rounded-lg bg-[#222326] px-3 text-[14px] text-[#6d6f78]">
            <span className="min-w-0 flex-1 truncate text-start">
              {t('preview.message')} <bdi>@{username}</bdi>
            </span>
            <Smile size={18} aria-hidden="true" className="shrink-0" />
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {invisible ? (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="mx-auto flex max-w-[300px] items-start gap-2 text-[12px] leading-snug text-[#949ba4]"
          >
            <EyeOff size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('preview.invisibleNote')}</span>
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
