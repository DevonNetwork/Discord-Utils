'use client';

import { useId, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export const INPUT_CLASS =
  'h-10 w-full min-w-0 rounded-md bg-[#19191d] px-3 text-sm text-white placeholder:text-white/25 transition-colors focus:bg-[#1e1e23]';
export const INSET_INPUT_CLASS =
  'h-9 w-full min-w-0 rounded-md bg-[#0f1013] px-3 text-sm text-white placeholder:text-white/25 transition-colors focus:bg-[#141519]';
export const ICON_BUTTON_CLASS =
  'flex size-8 cursor-pointer items-center justify-center rounded-md text-[#80848e] transition-colors hover:bg-white/[0.06] hover:text-[#f2f3f5] active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent';
export const GHOST_BUTTON_CLASS =
  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-[#949ba4] transition-colors hover:bg-white/[0.05] hover:text-[#f2f3f5] active:scale-[0.97]';

export function Section({
  title,
  hint,
  aside,
  children,
}: {
  title: string;
  hint?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-4 px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h3 id={headingId} className="text-sm font-semibold text-[#f2f3f5]">
            {title}
          </h3>
          {hint ? <p className="mt-0.5 text-[12.5px] text-[#80848e]">{hint}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function FieldLabel({
  htmlFor,
  id,
  label,
  count,
}: {
  htmlFor?: string;
  id?: string;
  label: string;
  count?: string;
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      {htmlFor ? (
        <label id={id} htmlFor={htmlFor} className="text-[12.5px] font-medium text-[#b5bac1]">
          {label}
        </label>
      ) : (
        <span id={id} className="text-[12.5px] font-medium text-[#b5bac1]">
          {label}
        </span>
      )}
      {count ? (
        <span className="text-[11px] text-white/30 tabular-nums" aria-hidden="true">
          {count}
        </span>
      ) : null}
    </div>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  limit,
  placeholder,
  inset = false,
  ltr = false,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  limit?: number;
  placeholder?: string;
  inset?: boolean;
  ltr?: boolean;
  inputMode?: 'numeric' | 'decimal';
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <FieldLabel
        htmlFor={id}
        label={label}
        count={limit ? `${value.length}/${limit}` : undefined}
      />
      <input
        id={id}
        value={value}
        maxLength={limit}
        placeholder={placeholder}
        inputMode={inputMode}
        dir={ltr ? 'ltr' : 'auto'}
        spellCheck={!ltr}
        onChange={(event) => onChange(event.target.value)}
        className={inset ? INSET_INPUT_CLASS : INPUT_CLASS}
      />
    </div>
  );
}

export function SelectInput<T extends string>({
  label,
  value,
  options,
  onChange,
  inset = false,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  inset?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id} label={label} />
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value as T)}
          className={`${inset ? INSET_INPUT_CLASS : INPUT_CLASS} cursor-pointer appearance-none pe-9`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-[#19191d]">
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[#80848e]"
        />
      </div>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  labelledBy,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  labelledBy: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 active:scale-[0.97] ${
        checked ? 'bg-[#23a55a]' : 'bg-[#2b2d36]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-3.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.4)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          checked
            ? 'translate-x-[18px] rtl:-translate-x-[18px]'
            : 'translate-x-[3px] rtl:-translate-x-[3px]'
        }`}
      />
    </button>
  );
}

export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p id={id} className="text-[13px] font-medium text-[#dbdee1]">
          {label}
        </p>
        {hint ? <p className="text-[12px] text-[#80848e]">{hint}</p> : null}
      </div>
      <Switch checked={checked} onChange={onChange} labelledBy={id} />
    </div>
  );
}

export function ChipGroup<T extends string | number>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
}) {
  const id = useId();
  return (
    <div>
      <FieldLabel id={id} label={label} />
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const pressed = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={pressed}
              onClick={() => onToggle(option.value)}
              className={`h-8 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] ${
                pressed
                  ? 'bg-[#5865f2]/20 text-[#c9cdff]'
                  : 'bg-[#19191d] text-[#949ba4] hover:bg-[#1e1e23] hover:text-[#f2f3f5]'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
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
