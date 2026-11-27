'use client';

import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import Image from 'next/image';
import { Copy, TickCircle } from 'iconsax-reactjs';
import { LANGUAGE_METADATA } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';

const clockListeners = new Set<() => void>();
let clockTimer: number | null = null;
let clockSnapshot = 0;

function getClientClockSnapshot(): number {
  if (clockSnapshot === 0) {
    clockSnapshot = Math.floor(Date.now() / 1000) * 1000;
  }
  return clockSnapshot;
}

function subscribeToClock(onTick: () => void): () => void {
  clockListeners.add(onTick);
  if (clockTimer === null) {
    clockSnapshot = Math.floor(Date.now() / 1000) * 1000;
    clockTimer = window.setInterval(() => {
      clockSnapshot = Math.floor(Date.now() / 1000) * 1000;
      clockListeners.forEach((listener) => listener());
    }, 1000);
  }
  return () => {
    clockListeners.delete(onTick);
    if (clockListeners.size === 0 && clockTimer !== null) {
      window.clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

export function useNow(): number | null {
  return useSyncExternalStore(subscribeToClock, getClientClockSnapshot, () => null);
}

export const CLOCK_FORMAT = new Intl.DateTimeFormat('en-US', { timeStyle: 'short' });

export const CONTROL_CLASS =
  'h-11 w-full rounded-md bg-[#19191d] px-3.5 text-[15px] text-white placeholder:text-white/30 focus:bg-[#1e1e23]';
export const TEXTAREA_CLASS =
  'w-full resize-none rounded-md bg-[#19191d] px-3.5 py-3 text-sm leading-relaxed text-white placeholder:text-white/30 focus:bg-[#1e1e23]';
export const LABEL_CLASS = 'block text-xs font-medium text-white/50';
export const CHIP_CLASS = 'rounded-md px-2.5 py-1 text-xs transition-colors';
export const CHIP_ACTIVE = 'bg-[#5865f2]/20 text-[#aab1ff]';
export const CHIP_IDLE = 'bg-[#19191d] text-white/60 hover:bg-[#222228] hover:text-white';

export const DEFAULT_AUTHOR = { name: 'Mommy Meer', avatar: '/avatars/image.png' } as const;

export function formatTooltip(ms: number, locale: string = 'en-US'): string {
  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const clockFmt = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
  return `${dateFmt.format(ms)} ${clockFmt.format(ms)}`;
}

export function DiscordTooltip({ ms, children }: { ms: number | null; children: ReactNode }) {
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;

  if (ms === null) return <>{children}</>;

  return (
    <span className="group/tip relative inline-block">
      <span tabIndex={0} className="cursor-default rounded-sm">
        {children}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-max max-w-[16rem] -translate-x-1/2 translate-y-1 rounded-lg bg-[#111214] px-3 py-2 text-center text-sm font-semibold leading-snug text-[#dbdee1] opacity-0 shadow-[0_8px_16px_rgba(0,0,0,0.35)] transition-[opacity,translate] duration-100 group-focus-within/tip:translate-y-0 group-focus-within/tip:opacity-100 group-hover/tip:translate-y-0 group-hover/tip:opacity-100"
      >
        {formatTooltip(ms, intlLocale)}
        <span
          aria-hidden="true"
          className="absolute top-full left-1/2 -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-[#111214]"
        />
      </span>
    </span>
  );
}

export function TimestampPill({ ms, children }: { ms: number | null; children: ReactNode }) {
  return (
    <DiscordTooltip ms={ms}>
      <span className="rounded-[3px] bg-white/[0.08] px-1 py-0.5 text-white transition-colors group-hover/tip:bg-white/[0.14]">
        {children}
      </span>
    </DiscordTooltip>
  );
}

function isUsableImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:image/')) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function ChatAvatar({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const usableSrc = isUsableImageSrc(src);

  if (failed || !usableSrc) {
    return (
      <div
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#5865f2] text-sm font-semibold text-white"
      >
        {initials || '?'}
      </div>
    );
  }

  return (
    <Image
      src={src.trim()}
      alt=""
      width={40}
      height={40}
      unoptimized={/^https?:\/\//.test(src.trim())}
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-full object-cover"
    />
  );
}

interface ChatMessageProps {
  now: number | null;
  children: ReactNode;
  name?: string;
  avatar?: string;
  nameColor?: string;
  badge?: string;
}

export function ChatMessage({
  now,
  children,
  name = DEFAULT_AUTHOR.name,
  avatar = DEFAULT_AUTHOR.avatar,
  nameColor = '#f6c48f',
  badge,
}: ChatMessageProps) {
  const { t } = useT('builders');
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const clockFormat = useMemo(
    () => new Intl.DateTimeFormat(intlLocale, { timeStyle: 'short' }),
    [intlLocale],
  );
  const resolvedBadge = badge === 'APP' ? t('chat.appBadge') : badge;

  return (
    <div className="flex gap-3">
      <ChatAvatar key={avatar} src={avatar} name={name} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm">
          <span className="truncate font-medium" style={{ color: nameColor }}>
            {name}
          </span>
          {resolvedBadge ? (
            <span className="rounded-[3px] bg-[#5865f2] px-1 text-[10px] font-semibold leading-4 text-white">
              {resolvedBadge}
            </span>
          ) : null}
          <span className="ms-0.5 shrink-0 text-xs text-white/40">
            <DiscordTooltip ms={now}>
              {t('chat.todayAt', { time: now ? clockFormat.format(now) : '—' })}
            </DiscordTooltip>
          </span>
        </p>
        <div dir="auto" className="mt-1 [unicode-bidi:plaintext]">
          {children}
        </div>
      </div>
    </div>
  );
}

export function ChatFrame({
  channel,
  children,
  className = '',
}: {
  channel: string;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useT('builders');

  return (
    <div className={`flex flex-col overflow-hidden rounded-xl bg-[#1a1a1e] ${className}`}>
      <div className="flex h-12 shrink-0 items-center gap-2 bg-[#1a1a1e] px-4 shadow-[0_1px_0_rgba(0,0,0,0.4)]">
        <span aria-hidden="true" className="text-xl leading-none text-white/40">
          #
        </span>
        <span className="text-[15px] font-semibold text-white">{channel}</span>
      </div>
      <div className="flex-1 space-y-5 px-4 py-5">{children}</div>
      <div className="px-4 pb-4">
        <div className="flex h-11 items-center rounded-lg bg-[#222327] px-4 text-sm text-white/35">
          {t('chat.messageChannel', { channel })}
        </div>
      </div>
    </div>
  );
}

export function CopyButton({
  value,
  label,
  text,
}: {
  value: string;
  label: string;
  text?: string;
}) {
  const { t } = useT('common');
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      className="du-btn du-btn-neutral h-8 px-3 text-xs"
    >
      {copied ? (
        <TickCircle size={14} variant="Bold" color="#23a55a" aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
      <span>{copied ? t('actions.copied') : (text ?? t('actions.copy'))}</span>
    </button>
  );
}
