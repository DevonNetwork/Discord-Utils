'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DocumentUpload, Gallery, Link21, Trash } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';
import { isMediaUrl } from '@/lib/discord-payloads';

interface ImageFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  trigger: (props: { open: boolean; toggle: () => void; hasImage: boolean }) => ReactNode;
  align?: 'start' | 'end';
}

export function ImageField({ label, value, onChange, trigger, align = 'start' }: ImageFieldProps) {
  const { t } = useT(['builders', 'common']);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'menu' | 'url'>('menu');
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const saveUrl = (next: string) => {
    const trimmed = next.trim();
    if (value.startsWith('blob:') && value !== trimmed) {
      URL.revokeObjectURL(value);
    }
    onChange(trimmed);
    setOpen(false);
    setMode('menu');
  };

  return (
    <div ref={ref} className="relative shrink-0">
      {trigger({
        open,
        hasImage: isMediaUrl(value),
        toggle: () => {
          setDraft(value);
          setMode('menu');
          setOpen((current) => !current);
        },
      })}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          if (value.startsWith('blob:')) URL.revokeObjectURL(value);
          onChange(URL.createObjectURL(file));
          setOpen(false);
          setMode('menu');
        }}
      />

      {open ? (
        <div
          className={`absolute top-full z-40 mt-2 w-64 rounded-[10px] bg-[#18181b] p-3 shadow-2xl ${
            align === 'end' ? 'end-0' : 'start-0'
          }`}
        >
          {mode === 'menu' ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(value);
                  setMode('url');
                }}
                className="flex h-10 items-center justify-center gap-2 rounded-md bg-[#202025] px-3 text-xs text-white/80 hover:bg-[#292930]"
              >
                <Link21 size={14} aria-hidden="true" />
                {t('fields.url')}
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-10 items-center justify-center gap-2 rounded-md bg-[#5865f2] px-3 text-xs font-medium text-white hover:bg-[#4752c4]"
              >
                <DocumentUpload size={14} aria-hidden="true" />
                {t('fields.upload')}
              </button>
              {value ? (
                <button
                  type="button"
                  onClick={() => {
                    if (value.startsWith('blob:')) URL.revokeObjectURL(value);
                    onChange('');
                    setOpen(false);
                  }}
                  className="col-span-2 flex h-9 items-center justify-center gap-2 rounded-md bg-[#f23f43]/10 px-3 text-xs text-[#f27474]"
                >
                  <Trash size={14} variant="Bulk" aria-hidden="true" />
                  {t('fields.removeLabel', { label: label.toLowerCase() })}
                </button>
              ) : (
                <p className="col-span-2 flex items-center justify-center gap-2 py-2 text-[11px] text-white/35">
                  <Gallery size={14} variant="Bulk" aria-hidden="true" />
                  {t('fields.pasteOrUpload')}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <input
                autoFocus
                dir="ltr"
                aria-label={label}
                value={draft}
                placeholder="https://…"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') saveUrl(draft);
                }}
                className="h-10 w-full rounded-md bg-[#111116] px-3 text-xs text-white placeholder:text-white/30"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMode('menu')}
                  className="rounded-md px-3 py-2 text-xs text-white/50 hover:text-white"
                >
                  {t('actions.back', { ns: 'common' })}
                </button>
                <button
                  type="button"
                  onClick={() => saveUrl(draft)}
                  className="rounded-md bg-[#5865f2] px-3 py-2 text-xs font-medium text-white"
                >
                  {t('actions.save', { ns: 'common' })}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
