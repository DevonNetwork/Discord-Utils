'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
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

export function JsonPanel({
  value,
  label,
  collapsible = false,
}: {
  value: unknown;
  label: string;
  collapsible?: boolean;
}) {
  const { t } = useT('builders');
  const [open, setOpen] = useState(!collapsible);
  const bodyId = useId();
  const json = JSON.stringify(value, null, 2);
  const lineCount = json.split('\n').length;

  return (
    <div className="overflow-hidden rounded-xl bg-[#111116]">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
        {collapsible ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen((current) => !current)}
            className="-mx-1.5 flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-start transition-colors hover:bg-white/[0.04]"
          >
            <ChevronRight
              aria-hidden="true"
              size={15}
              className={`shrink-0 text-white/45 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none rtl:-scale-x-100 ${
                open ? 'rotate-90 rtl:-rotate-90' : ''
              }`}
            />
            <span dir="ltr" className="truncate font-mono text-xs text-white/60">
              {label}
            </span>
            <span className="shrink-0 text-[11px] text-white/35 tabular-nums">
              {t('jsonPanel.lines', { count: lineCount })}
            </span>
          </button>
        ) : (
          <span dir="ltr" className="font-mono text-xs text-white/45">
            {label}
          </span>
        )}
        <CopyButton value={json} label={t('chat.copyLabel', { label })} />
      </div>
      {open ? (
        <pre
          id={bodyId}
          dir="ltr"
          className="max-h-80 overflow-y-auto px-4 pb-4 text-left whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-[#aab1ff]"
        >
          <code>{json}</code>
        </pre>
      ) : null}
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-grid grid-flow-col gap-1 rounded-[10px] bg-[#0d0e12] p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`h-8 cursor-pointer rounded-md px-3.5 text-[13px] font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] ${
              selected
                ? 'bg-[#24252e] text-white'
                : 'text-[#949ba4] hover:bg-white/[0.04] hover:text-[#f2f3f5]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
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
