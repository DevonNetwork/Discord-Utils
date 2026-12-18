'use client';

import { useId, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Minus, Plus, X } from 'lucide-react';

const EASE = [0.22, 1, 0.36, 1] as const;
const SHAKE = { x: [0, -5, 5, -3, 3, 0] };
const REST = { x: 0 };

function CountRing({ length, limit }: { length: number; limit: number }) {
  const ratio = Math.min(1, length / limit);
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const tone = ratio >= 1 ? '#f27474' : ratio >= 0.85 ? '#f0b232' : '#b39aff';
  return (
    <span className="inline-flex items-center gap-1.5" aria-hidden="true">
      <AnimatePresence initial={false}>
        {ratio >= 0.85 ? (
          <motion.span
            initial={{ opacity: 0, x: 4 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 4 }}
            transition={{ duration: 0.18 }}
            className="font-mono text-[11px] tabular-nums"
            style={{ color: tone }}
          >
            {limit - length}
          </motion.span>
        ) : null}
      </AnimatePresence>
      <svg width="16" height="16" viewBox="0 0 16 16" className="-rotate-90">
        <circle
          cx="8"
          cy="8"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="2"
        />
        <circle
          cx="8"
          cy="8"
          r={radius}
          fill="none"
          stroke={tone}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          opacity={length === 0 ? 0 : 1}
          className="transition-[stroke-dashoffset,stroke,opacity] duration-200 ease-out"
        />
      </svg>
    </span>
  );
}

function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: ReactNode }) {
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {error ? (
        <motion.p
          key="error"
          id={id}
          role="alert"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2, ease: EASE }}
          className="mt-1.5 text-[12px] leading-snug text-[#f27474]"
        >
          {error}
        </motion.p>
      ) : hint ? (
        <motion.p
          key="hint"
          id={id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="mt-1.5 text-[12px] leading-snug text-[#80848e]"
        >
          {hint}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

const SHELL_CLASS = 'relative flex items-center rounded-md';
const SHELL_TONE = 'h-10 bg-[#19191d]';
const SHELL_TONE_COMPACT = 'h-9 bg-[#0f1013]';

export function RpcField({
  label,
  value,
  onChange,
  limit,
  placeholder,
  leading,
  mono = false,
  ltr = false,
  compact = false,
  inputMode,
  error,
  hint,
  clearLabel,
  trailing,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  limit?: number;
  placeholder?: string;
  leading?: ReactNode;
  mono?: boolean;
  ltr?: boolean;
  compact?: boolean;
  inputMode?: 'numeric' | 'url' | 'text';
  error?: string;
  hint?: ReactNode;
  clearLabel?: string;
  trailing?: ReactNode;
}) {
  const id = useId();
  const messageId = useId();
  const reduce = useReducedMotion();
  const hasMessage = Boolean(error ?? hint);

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex min-h-4 items-center justify-between gap-3">
        <label htmlFor={id} className="text-[12.5px] font-medium text-[#b5bac1]">
          {label}
        </label>
        {limit && value.length >= limit * 0.6 ? (
          <CountRing length={value.length} limit={limit} />
        ) : null}
      </div>
      <motion.div
        animate={error && !reduce ? SHAKE : REST}
        transition={{ duration: 0.34, ease: 'easeOut' }}
        className={`${SHELL_CLASS} ${compact ? SHELL_TONE_COMPACT : SHELL_TONE}`}
      >
        {leading ? <span className="ms-2 flex shrink-0">{leading}</span> : null}
        <input
          id={id}
          value={value}
          maxLength={limit}
          placeholder={placeholder}
          inputMode={inputMode}
          dir={ltr ? 'ltr' : 'auto'}
          spellCheck={!ltr && !mono}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={hasMessage ? messageId : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={`h-full w-full min-w-0 bg-transparent text-white outline-none placeholder:font-sans placeholder:text-white/25 ${
            leading ? 'ps-2.5' : 'ps-3'
          } ${clearLabel || trailing ? 'pe-1' : 'pe-3'} ${
            mono ? 'font-mono text-[13px]' : 'text-sm'
          } ${ltr ? 'text-left' : ''}`}
        />
        <AnimatePresence initial={false}>
          {clearLabel && value ? (
            <motion.button
              type="button"
              aria-label={clearLabel}
              onClick={() => onChange('')}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.16 }}
              className="me-1 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#80848e] transition-colors hover:bg-white/[0.06] hover:text-[#f2f3f5]"
            >
              <X size={14} aria-hidden="true" />
            </motion.button>
          ) : null}
        </AnimatePresence>
        {trailing}
      </motion.div>
      <FieldMessage id={messageId} error={error} hint={hint} />
    </div>
  );
}

function clampCount(value: string, delta: number, max: number): string {
  const current = Number.parseInt(value, 10);
  const base = Number.isNaN(current) ? 0 : current;
  return String(Math.min(max, Math.max(1, base + delta)));
}

export function RpcStepper({
  label,
  value,
  onChange,
  placeholder,
  decreaseLabel,
  increaseLabel,
  max = 999_999,
  invalid = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  decreaseLabel: string;
  increaseLabel: string;
  max?: number;
  invalid?: boolean;
}) {
  const id = useId();
  const numeric = Number.parseInt(value, 10);
  const stepClass =
    'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#949ba4] transition-[background-color,color,transform] duration-150 hover:bg-white/[0.06] hover:text-white active:scale-90 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent';

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium text-[#b5bac1]">
        {label}
      </label>
      <div className={`${SHELL_CLASS} ${SHELL_TONE} px-0.5`}>
        <button
          type="button"
          aria-label={decreaseLabel}
          disabled={Number.isNaN(numeric) || numeric <= 1}
          onClick={() => onChange(clampCount(value, -1, max))}
          className={stepClass}
        >
          <Minus size={14} aria-hidden="true" />
        </button>
        <input
          id={id}
          value={value}
          placeholder={placeholder}
          inputMode="numeric"
          dir="ltr"
          autoComplete="off"
          aria-invalid={invalid ? true : undefined}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
          className="h-full w-full min-w-0 bg-transparent text-center font-mono text-[14px] text-white tabular-nums outline-none placeholder:text-white/25"
        />
        <button
          type="button"
          aria-label={increaseLabel}
          disabled={!Number.isNaN(numeric) && numeric >= max}
          onClick={() => onChange(clampCount(value, 1, max))}
          className={stepClass}
        >
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function PartyMeter({ size, max }: { size: string; max: string }) {
  const filled = Number.parseInt(size, 10);
  const total = Number.parseInt(max, 10);
  if (Number.isNaN(filled) || Number.isNaN(total) || total < 1 || total > 16) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-1" aria-hidden="true">
      {Array.from({ length: total }, (_, index) => {
        const on = index < filled;
        return (
          <motion.span
            key={index}
            layout
            initial={{ scale: 0 }}
            animate={{ scale: 1, backgroundColor: on ? '#23a55a' : 'rgba(255,255,255,0.08)' }}
            transition={{ type: 'spring', stiffness: 520, damping: 26, delay: index * 0.015 }}
            className="size-2.5 rounded-full"
          />
        );
      })}
    </div>
  );
}
