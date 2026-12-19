'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { LANGUAGE_METADATA } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import {
  addDays,
  addMonths,
  buildMonthGrid,
  isSameDay,
  resolvePreset,
  withDay,
  withTime,
  type DatePresetKey,
} from '@/lib/calendar';
import { placePopover } from '@/lib/popover-position';

const PRESETS: readonly DatePresetKey[] = ['inOneHour', 'tonight', 'tomorrowNoon', 'nextWeek'];

function TimeField({
  label,
  value,
  max,
  onCommit,
}: {
  label: string;
  value: number;
  max: number;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value).padStart(2, '0');

  function commit(raw: string) {
    setDraft(null);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) onCommit(parsed);
  }

  return (
    <input
      aria-label={label}
      inputMode="numeric"
      dir="ltr"
      value={shown}
      maxLength={2}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
      onBlur={(event) => commit(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          const step = event.key === 'ArrowUp' ? 1 : -1;
          onCommit((value + step + max + 1) % (max + 1));
          setDraft(null);
        } else if (event.key === 'Enter') {
          commit(event.currentTarget.value);
        }
      }}
      className="h-10 w-12 rounded-[8px] bg-[#1e1f26] text-center font-mono text-[15px] text-white tabular-nums outline-none ring-1 ring-white/[0.06] transition-shadow focus:ring-[#5865f2]"
    />
  );
}

export function DateTimePicker({
  id,
  value,
  onChange,
  className = '',
}: {
  id?: string;
  value: Date | null;
  onChange: (next: Date) => void;
  className?: string;
}) {
  const { t } = useT('common');
  const language = useAppLanguage();
  const locale = LANGUAGE_METADATA[language].intlLocale;
  const popoverId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const base = value ?? new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });
  const [focusedDay, setFocusedDay] = useState<Date | null>(null);

  const weekStart = language === 'ar' ? 6 : 0;
  const hour12 = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12 ?? false,
    [locale],
  );
  const days = useMemo(
    () => buildMonthGrid(view.year, view.month, weekStart),
    [view.month, view.year, weekStart],
  );
  const weekdayLabels = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    return days.slice(0, 7).map((day) => format.format(day));
  }, [days, locale]);
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(view.year, view.month, 1),
  );
  const triggerLabel = value
    ? new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(value)
    : t('datePicker.placeholder');
  const today = new Date();
  const current = value ?? today;
  const hours = current.getHours();
  const isPm = hours >= 12;

  // Shown in the browser's top layer so no parent can clip it or paint over it.
  useLayoutEffect(() => {
    const popover = popoverRef.current;
    const trigger = triggerRef.current;
    if (!open || !popover || !trigger) return;
    if (typeof popover.showPopover === 'function') {
      popover.showPopover();
    }

    function place() {
      if (!popover || !trigger) return;
      const { left, top } = placePopover({
        trigger: trigger.getBoundingClientRect(),
        width: popover.offsetWidth,
        height: popover.offsetHeight,
        viewportWidth: document.documentElement.clientWidth,
        viewportHeight: window.innerHeight,
        alignEnd: getComputedStyle(trigger).direction === 'rtl',
      });
      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;
    }

    place();
    window.addEventListener('scroll', place, { capture: true, passive: true });
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || !focusedDay) return;
    const key = `${focusedDay.getFullYear()}-${focusedDay.getMonth()}-${focusedDay.getDate()}`;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${key}"]`)?.focus();
  }, [focusedDay, open]);

  function toggle() {
    if (!open) {
      const base = value ?? new Date();
      setView({ year: base.getFullYear(), month: base.getMonth() });
      setFocusedDay(null);
    }
    setOpen((state) => !state);
  }

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function shiftMonth(delta: number) {
    setView((state) => addMonths(state.year, state.month, delta));
  }

  function pickDay(day: Date) {
    onChange(withDay(current, day));
    if (day.getMonth() !== view.month) setView({ year: day.getFullYear(), month: day.getMonth() });
  }

  function setHour(next: number) {
    const base = hour12 ? (next % 12) + (isPm ? 12 : 0) : next;
    onChange(withTime(current, base, current.getMinutes()));
  }

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = {
      ArrowLeft: language === 'ar' ? 1 : -1,
      ArrowRight: language === 'ar' ? -1 : 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const step = steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const origin = focusedDay ?? current;
    const next = addDays(origin, step);
    setFocusedDay(next);
    if (next.getMonth() !== view.month || next.getFullYear() !== view.year) {
      setView({ year: next.getFullYear(), month: next.getMonth() });
    }
  }

  return (
    <div
      ref={rootRef}
      className={`relative ${className}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={toggle}
        className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] bg-[#19191d] px-3.5 text-start text-[14px] text-white ring-1 ring-white/[0.06] transition-[background-color,box-shadow] hover:bg-[#1e1f26] aria-expanded:ring-[#5865f2]/60"
      >
        <CalendarDays size={16} aria-hidden="true" className="shrink-0 text-[#949ba4]" />
        <span className="min-w-0 flex-1 truncate">{triggerLabel}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-[#80848e] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div
          ref={popoverRef}
          id={popoverId}
          popover="manual"
          role="dialog"
          data-lenis-prevent
          aria-label={t('datePicker.dialogLabel')}
          className="du-popover-in fixed inset-auto max-h-[calc(100dvh-1rem)] w-[19.5rem] overflow-y-auto overscroll-contain rounded-[14px] text-white bg-[#16171d] p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/[0.08]"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label={t('datePicker.previousMonth')}
              className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[#b5bac1] transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <ChevronLeft size={16} aria-hidden="true" className="rtl:-scale-x-100" />
            </button>
            <p aria-live="polite" className="text-[14px] font-semibold text-white">
              {monthLabel}
            </p>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label={t('datePicker.nextMonth')}
              className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[#b5bac1] transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <ChevronRight size={16} aria-hidden="true" className="rtl:-scale-x-100" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-medium text-[#80848e]">
            {weekdayLabels.map((label, index) => (
              <span key={index} className="py-1.5">
                {label}
              </span>
            ))}
          </div>
          <div
            ref={gridRef}
            role="grid"
            onKeyDown={onGridKeyDown}
            className="grid grid-cols-7 gap-0.5"
          >
            {days.map((day) => {
              const inMonth = day.getMonth() === view.month;
              const selected = value ? isSameDay(day, value) : false;
              const isToday = isSameDay(day, today);
              const focusTarget = focusedDay ? isSameDay(day, focusedDay) : selected;
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  role="gridcell"
                  data-day={`${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`}
                  tabIndex={focusTarget ? 0 : -1}
                  aria-selected={selected}
                  aria-label={day.toLocaleDateString(locale, { dateStyle: 'full' })}
                  onClick={() => pickDay(day)}
                  onFocus={() => setFocusedDay(day)}
                  className={`relative flex h-9 cursor-pointer items-center justify-center rounded-[8px] text-[13px] tabular-nums transition-colors ${
                    selected
                      ? 'bg-[#5865f2] font-semibold text-white'
                      : inMonth
                        ? 'text-[#dbdee1] hover:bg-white/[0.07]'
                        : 'text-[#4e5058] hover:bg-white/[0.04]'
                  }`}
                >
                  {day.getDate()}
                  {isToday && !selected ? (
                    <span className="absolute bottom-1 size-1 rounded-full bg-[#5865f2]" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
            <span className="text-[12.5px] font-medium text-[#949ba4]">{t('datePicker.time')}</span>
            <div dir="ltr" className="flex items-center gap-1.5">
              <TimeField
                label={t('datePicker.hour')}
                value={hour12 ? hours % 12 || 12 : hours}
                max={hour12 ? 12 : 23}
                onCommit={setHour}
              />
              <span className="font-mono text-[#80848e]">:</span>
              <TimeField
                label={t('datePicker.minute')}
                value={current.getMinutes()}
                max={59}
                onCommit={(next) => onChange(withTime(current, hours, next))}
              />
              {hour12 ? (
                <div className="ms-1 flex rounded-[8px] bg-[#1e1f26] p-0.5 ring-1 ring-white/[0.06]">
                  {(['am', 'pm'] as const).map((period) => {
                    const active = (period === 'pm') === isPm;
                    return (
                      <button
                        key={period}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          if (active) return;
                          onChange(withTime(current, (hours + 12) % 24, current.getMinutes()));
                        }}
                        className={`h-8 cursor-pointer rounded-[6px] px-2 text-[12px] font-semibold transition-colors ${
                          active ? 'bg-[#5865f2] text-white' : 'text-[#949ba4] hover:text-white'
                        }`}
                      >
                        {t(`datePicker.${period}`)}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  const next = resolvePreset(preset, new Date());
                  onChange(next);
                  setView({ year: next.getFullYear(), month: next.getMonth() });
                }}
                className="h-7 cursor-pointer rounded-[6px] bg-white/[0.05] px-2.5 text-[12px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.1] hover:text-white"
              >
                {t(`datePicker.presets.${preset}`)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={close}
            className="du-btn du-btn-primary mt-3 h-9 w-full text-[13px]"
          >
            {t('datePicker.done')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
