'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { EmojiClickData, Theme } from 'emoji-picker-react';
import { EmojiHappy, Trash } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';
import { parseDiscordEmoji } from '@/lib/discord-emoji';

function EmojiPickerLoading() {
  const { t } = useT('builders');
  return (
    <div className="flex h-[280px] items-center justify-center rounded-md bg-[#111116] text-xs text-white/45">
      {t('fields.loadingEmojiPicker')}
    </div>
  );
}

const EmojiPicker = dynamic(() => import('emoji-picker-react'), {
  ssr: false,
  loading: () => <EmojiPickerLoading />,
});

interface EmojiFieldProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
}

export function EmojiField({ label, value, onChange }: EmojiFieldProps) {
  const { t } = useT('builders');
  const [open, setOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const parsed = value ? parseDiscordEmoji(value) : null;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex size-8 items-center justify-center rounded-md bg-[#111116] text-white/70 transition-colors hover:bg-[#1a1a20] hover:text-white"
      >
        {parsed?.kind === 'custom' && parsed.cdnUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Discord CDN emoji preview
          <img src={parsed.cdnUrl} alt="" className="size-5 object-contain" />
        ) : parsed?.kind === 'unicode' ? (
          <span className="text-base leading-none">{parsed.raw}</span>
        ) : (
          <EmojiHappy size={16} variant="Bulk" aria-hidden="true" />
        )}
      </button>

      {open ? (
        <div className="absolute top-full start-0 z-50 mt-2 w-[320px] max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-[#18181b] p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-white/70">{t('fields.emoji')}</p>
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-white/45 hover:bg-white/[0.06] hover:text-[#f27474]"
            >
              <Trash size={12} variant="Bulk" aria-hidden="true" />
              {t('fields.none')}
            </button>
          </div>

          <EmojiPicker
            theme={'dark' as Theme}
            width="100%"
            height={280}
            lazyLoadEmojis
            skinTonesDisabled
            previewConfig={{ showPreview: false }}
            onEmojiClick={(emoji: EmojiClickData) => {
              onChange(emoji.emoji);
              setOpen(false);
            }}
          />

          <div className="mt-2 space-y-1.5">
            <label className="block text-[10px] uppercase tracking-[0.06em] text-white/35">
              {t('fields.customEmoji')}
            </label>
            <div className="flex gap-2">
              <input
                dir="ltr"
                value={customDraft}
                onChange={(event) => setCustomDraft(event.target.value)}
                placeholder="<:name:123456789012345678>"
                className="h-9 min-w-0 flex-1 rounded-md bg-[#111116] px-2.5 font-mono text-[11px] text-white placeholder:text-white/25"
              />
              <button
                type="button"
                onClick={() => {
                  const next = customDraft.trim();
                  if (!parseDiscordEmoji(next)) return;
                  onChange(next);
                  setCustomDraft('');
                  setOpen(false);
                }}
                className="rounded-md bg-[#5865f2] px-3 text-xs font-medium text-white"
              >
                {t('fields.use')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function DiscordEmojiPreview({
  value,
  className = 'size-4',
}: {
  value: string;
  className?: string;
}) {
  const parsed = parseDiscordEmoji(value);
  if (!parsed) return null;
  if (parsed.kind === 'custom' && parsed.cdnUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Discord CDN emoji preview
      <img src={parsed.cdnUrl} alt={parsed.name ?? ''} className={`${className} object-contain`} />
    );
  }
  return (
    <span className={`${className} inline-flex items-center justify-center text-sm leading-none`}>
      {parsed.raw}
    </span>
  );
}
