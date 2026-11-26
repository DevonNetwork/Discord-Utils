'use client';

import type { ReactNode } from 'react';
import { Danger, TickCircle } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';
import type { ValidationIssue } from '@/lib/discord-payloads';
import { CopyButton, LABEL_CLASS } from '@/components/landing/discord-chat';

export const BOT_AUTHOR = { name: 'Discord Utils', avatar: '/discord-utils-icon.png' } as const;

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={LABEL_CLASS}>
          {label}
        </label>
        {hint ? <span className="text-[11px] tabular-nums text-white/30">{hint}</span> : null}
      </div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

export function ValidationStatus({ issues }: { issues: readonly ValidationIssue[] }) {
  const { t } = useT('builders');

  if (issues.length === 0) {
    return (
      <p role="status" className="flex items-center gap-2 text-xs font-medium text-[#46d984]">
        <TickCircle size={16} variant="Bold" color="#23a55a" aria-hidden="true" />
        {t('validation.validReady')}
      </p>
    );
  }

  return (
    <div role="status" className="space-y-1.5">
      {issues.map((issue) => (
        <p
          key={`${issue.path}-${issue.message}`}
          className="flex items-start gap-2 text-xs text-[#f27474]"
        >
          <Danger
            size={14}
            variant="Bold"
            color="#f23f43"
            className="mt-px shrink-0"
            aria-hidden="true"
          />
          <span>
            <code dir="ltr" className="font-mono text-[#f8a5a7]">
              {issue.path}
            </code>{' '}
            {issue.message}
          </span>
        </p>
      ))}
    </div>
  );
}

export function JsonPanel({ value, label }: { value: unknown; label: string }) {
  const { t } = useT('builders');
  const json = JSON.stringify(value, null, 2);

  return (
    <div className="overflow-hidden rounded-xl bg-[#111116]">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
        <span dir="ltr" className="font-mono text-xs text-white/45">
          {label}
        </span>
        <CopyButton value={json} label={t('chat.copyLabel', { label })} />
      </div>
      <pre
        dir="ltr"
        className="max-h-64 overflow-y-auto px-4 pb-4 text-left whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-[#aab1ff]"
      >
        <code>{json}</code>
      </pre>
    </div>
  );
}

export function ToggleChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
        pressed
          ? 'bg-[#5865f2]/20 text-[#aab1ff]'
          : 'bg-[#19191d] text-white/60 hover:bg-[#222228] hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}
