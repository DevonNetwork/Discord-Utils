'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Moon, Sun } from 'lucide-react';
import {
  decodeSnowflake,
  DISCORD_EPOCH,
  LANGUAGE_METADATA,
  SnowflakeIdSchema,
  type DecodedSnowflake,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import {
  buildDiscordTimestampFormats,
  formatRelativeTimestamp,
  type DiscordTimestampStyle,
} from '@/lib/timestamp-utils';
import {
  CHIP_ACTIVE,
  CHIP_CLASS,
  CHIP_IDLE,
  CONTROL_CLASS,
  ChatMessage,
  TimestampPill,
  useNow,
} from '@/components/landing/discord-chat';

const SNOWFLAKE_EXAMPLES = [
  { key: 'sampleUser', id: '218779355461976064' },
  { key: 'duneQuest', id: '1554267506372255815' },
  { key: 'nintendoQuest', id: '1550194203613462641' },
] as const;

const BIT_SEGMENTS = [
  { key: 'timestamp', bits: 42, start: 0, color: '#5865f2' },
  { key: 'worker', bits: 5, start: 42, color: '#32f3e9' },
  { key: 'process', bits: 5, start: 47, color: '#b36bff' },
  { key: 'increment', bits: 12, start: 52, color: '#ff7ad9' },
] as const;

const EMPTY_BITS = '0'.repeat(64);

function decodeOrNull(value: string): DecodedSnowflake | null {
  return SnowflakeIdSchema.safeParse(value).success ? decodeSnowflake(value) : null;
}

function segmentColor(index: number): string {
  return (
    BIT_SEGMENTS.find((segment) => index >= segment.start && index < segment.start + segment.bits)
      ?.color ?? '#5865f2'
  );
}

function StatTile({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-[12px] bg-[#16171d] px-4 py-3 ring-1 ring-white/[0.05]">
      <p className="text-[11.5px] font-medium text-[#80848e]">{label}</p>
      <p
        className={`mt-1 truncate text-[15px] font-semibold text-[#f2f3f5] ${mono ? 'font-mono tabular-nums' : ''}`}
      >
        {value}
      </p>
    </div>
  );
}

export function SnowflakeDemo() {
  const { t } = useT('landing');
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const [value, setValue] = useState<string>(SNOWFLAKE_EXAMPLES[0].id);
  const now = useNow();
  const decoded = useMemo(() => decodeOrNull(value), [value]);
  const showError = value.trim().length > 0 && !decoded;
  const bits = decoded?.binary ?? EMPTY_BITS;
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(intlLocale, { dateStyle: 'long', timeStyle: 'medium' }),
    [intlLocale],
  );
  const yearFormat = useMemo(
    () => new Intl.DateTimeFormat(intlLocale, { year: 'numeric' }),
    [intlLocale],
  );

  const relativeAge =
    decoded && now ? formatRelativeTimestamp(decoded.timestampMs, now, intlLocale) : '…';
  const epochMs = Number(DISCORD_EPOCH);
  const span = now ? now - epochMs : 1;
  const position =
    decoded && now ? Math.min(100, Math.max(0, ((decoded.timestampMs - epochMs) / span) * 100)) : 0;
  const tickYears = useMemo(() => {
    if (!now) return [];
    const last = new Date(now).getUTCFullYear();
    return Array.from({ length: last - 2015 + 1 }, (_, index) => 2015 + index).filter(
      (year) => year % 2 === 1,
    );
  }, [now]);

  return (
    <div className="overflow-hidden rounded-[20px] bg-[#0f1014] ring-1 ring-white/[0.06]">
      <div className="grid gap-4 border-b border-white/[0.05] p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div>
          <label htmlFor="landing-snowflake" className="text-[12px] font-medium text-[#949ba4]">
            {t('tools.snowflakeDemo.label')}
          </label>
          <input
            id="landing-snowflake"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(event) => setValue(event.target.value.replace(/[^\d]/g, ''))}
            placeholder={t('tools.snowflakeDemo.placeholder')}
            aria-invalid={showError}
            aria-describedby="landing-snowflake-hint"
            className={`${CONTROL_CLASS} mt-2 h-12 font-mono text-[17px] tracking-[0.02em]`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {SNOWFLAKE_EXAMPLES.map((example) => (
            <button
              key={example.id}
              type="button"
              onClick={() => setValue(example.id)}
              className={`${CHIP_CLASS} h-9 ${value === example.id ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              {t(`tools.snowflakeDemo.examples.${example.key}`)}
            </button>
          ))}
        </div>
        <p
          id="landing-snowflake-hint"
          className="text-xs text-[#f27474] empty:hidden lg:col-span-2"
          role="status"
        >
          {showError ? t('tools.snowflakeDemo.error') : ''}
        </p>
      </div>

      <div className="space-y-3 p-5 sm:p-6" dir="ltr">
        <div
          aria-hidden="true"
          className="grid grid-cols-16 gap-[3px] sm:grid-cols-32 lg:grid-cols-64"
        >
          {Array.from(bits).map((bit, index) => {
            const color = segmentColor(index);
            const on = bit === '1';
            return (
              <span
                key={index}
                className="flex h-8 items-center justify-center rounded-[3px] font-mono text-[9px] transition-[background-color,opacity] duration-300 lg:h-9"
                style={{
                  backgroundColor: on ? color : `${color}1f`,
                  color: on ? 'rgba(0,0,0,0.6)' : `${color}99`,
                  opacity: decoded ? 1 : 0.35,
                  transitionDelay: `${index * 6}ms`,
                }}
              >
                {bit}
              </span>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:flex lg:gap-[3px]">
          {BIT_SEGMENTS.map((segment) => {
            const raw =
              decoded == null
                ? '—'
                : segment.key === 'timestamp'
                  ? String(decoded.timestampMs - epochMs)
                  : segment.key === 'worker'
                    ? String(decoded.workerId)
                    : segment.key === 'process'
                      ? String(decoded.processId)
                      : String(decoded.increment);
            return (
              <div
                key={segment.key}
                className="min-w-0 border-t-2 pt-2"
                style={{ flexGrow: segment.bits, flexBasis: 0, borderColor: segment.color }}
              >
                <p className="truncate text-[11.5px] font-medium" style={{ color: segment.color }}>
                  {t(`tools.snowflakeDemo.segments.${segment.key}`)}
                  <span className="text-[#80848e]"> · {segment.bits}</span>
                </p>
                <p className="truncate font-mono text-[12.5px] text-[#dbdee1] tabular-nums">
                  {raw}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-5 border-t border-white/[0.05] p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <ChatMessage
            now={now}
            name="Discord Utils"
            avatar="/discord-utils-icon.png"
            nameColor="#f2f3f5"
            badge="APP"
          >
            {decoded ? (
              <p className="text-[15px] leading-relaxed text-[#dbdee1]">
                {t('tools.snowflakeDemo.createdPrefix')}
                {now ? (
                  <TimestampPill ms={decoded.timestampMs}>
                    {dateFormat.format(decoded.timestampMs)}
                  </TimestampPill>
                ) : (
                  '…'
                )}
                {t('tools.snowflakeDemo.createdSuffix')}
              </p>
            ) : (
              <p className="text-[15px] text-white/50">{t('tools.snowflakeDemo.empty')}</p>
            )}
          </ChatMessage>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile
              label={t('tools.snowflakeDemo.stats.age')}
              value={decoded ? relativeAge : '—'}
            />
            <StatTile
              label={t('tools.snowflakeDemo.segments.worker')}
              value={decoded ? String(decoded.workerId) : '—'}
              mono
            />
            <StatTile
              label={t('tools.snowflakeDemo.segments.process')}
              value={decoded ? String(decoded.processId) : '—'}
              mono
            />
            <StatTile
              label={t('tools.snowflakeDemo.segments.increment')}
              value={decoded ? String(decoded.increment) : '—'}
              mono
            />
          </div>
        </div>

        <figure className="rounded-[14px] bg-[#16171d] p-5 ring-1 ring-white/[0.05]">
          <figcaption className="text-[13px] font-semibold text-[#f2f3f5]">
            {t('tools.snowflakeDemo.timelineHeading')}
          </figcaption>
          <div dir="ltr" className="relative mt-12 h-14">
            <div className="absolute inset-x-0 top-3 h-1.5 rounded-full bg-white/[0.06]" />
            <div
              className="absolute top-3 left-0 h-1.5 rounded-full bg-[linear-gradient(90deg,#5865f2,#b36bff)] transition-[width] duration-500"
              style={{ width: `${position}%` }}
            />
            {tickYears.map((year) => {
              const left = now ? ((Date.UTC(year, 0, 1) - epochMs) / (now - epochMs)) * 100 : 0;
              return (
                <span
                  key={year}
                  className="absolute top-7 -translate-x-1/2 font-mono text-[10.5px] text-[#80848e] tabular-nums"
                  style={{ left: `${left}%` }}
                >
                  {year}
                </span>
              );
            })}
            {decoded ? (
              <span
                className="absolute top-0 -translate-x-1/2 transition-[left] duration-500"
                style={{ left: `${position}%` }}
              >
                <span className="block size-[18px] rounded-full bg-white ring-4 ring-[#5865f2]/60" />
                <span
                  className={`absolute -top-9 rounded-[6px] bg-[#5865f2] px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-white ${
                    position > 70
                      ? 'right-0'
                      : position < 30
                        ? 'left-0'
                        : 'left-1/2 -translate-x-1/2'
                  }`}
                >
                  {yearFormat.format(decoded.timestampMs)}
                </span>
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex justify-between text-[11.5px] text-[#949ba4]">
            <span>{t('tools.snowflakeDemo.epoch')}</span>
            <span>{t('tools.snowflakeDemo.now')}</span>
          </div>
        </figure>
      </div>
    </div>
  );
}

const STYLE_ORDER: readonly DiscordTimestampStyle[] = ['R', 'f', 'F', 'D', 'd', 't', 'T'];
const DEFAULT_LEAD_MS = 2 * 3_600_000;
const WORLD_ZONES = [
  { key: 'losAngeles', zone: 'America/Los_Angeles' },
  { key: 'newYork', zone: 'America/New_York' },
  { key: 'london', zone: 'Europe/London' },
  { key: 'cairo', zone: 'Africa/Cairo' },
  { key: 'tokyo', zone: 'Asia/Tokyo' },
  { key: 'sydney', zone: 'Australia/Sydney' },
] as const;

function zoneHour(date: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  return hour + minute / 60;
}

function MiniCopy({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async (event) => {
        event.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1400);
        } catch {
          setCopied(false);
        }
      }}
      className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[#949ba4] transition-colors hover:bg-white/[0.08] hover:text-white"
    >
      {copied ? (
        <Check size={14} className="text-[#23a55a]" aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
    </button>
  );
}

export function TimestampDemo({
  authorName,
  authorAvatar,
}: {
  authorName?: string;
  authorAvatar?: string;
}) {
  const { t } = useT(['landing', 'dashboard']);
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const now = useNow();
  const [picked, setPicked] = useState<Date | null>(null);
  const [style, setStyle] = useState<DiscordTimestampStyle>('R');

  const date = useMemo(
    () => picked ?? (now ? new Date(Math.ceil((now + DEFAULT_LEAD_MS) / 60_000) * 60_000) : null),
    [now, picked],
  );

  const formats = useMemo(
    () =>
      date && now ? buildDiscordTimestampFormats(date, new Date(now), undefined, intlLocale) : [],
    [date, intlLocale, now],
  );
  const selected = formats.find((format) => format.style === style);
  const ordered = STYLE_ORDER.map((option) =>
    formats.find((format) => format.style === option),
  ).filter((format) => format !== undefined);

  return (
    <div className="grid overflow-hidden rounded-[20px] bg-[#0f1014] ring-1 ring-white/[0.06] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="space-y-5 p-5 sm:p-6 lg:border-e lg:border-white/[0.05]">
        <div className="rounded-[14px] bg-[#1a1a1e] p-4 ring-1 ring-white/[0.05]">
          <ChatMessage now={now} name={authorName} avatar={authorAvatar}>
            <p className="text-[15px] leading-relaxed text-[#dbdee1]">
              {t('tools.timestampDemo.messageBefore')}
              <TimestampPill ms={date ? date.getTime() : null}>
                {selected?.preview ?? '…'}
              </TimestampPill>
              {t('tools.timestampDemo.messageAfter')}
            </p>
          </ChatMessage>
        </div>

        <div>
          <label
            htmlFor="landing-timestamp"
            className="block text-[12px] font-medium text-[#949ba4]"
          >
            {t('tools.timestampDemo.pickLabel')}
          </label>
          <DateTimePicker
            id="landing-timestamp"
            value={date}
            onChange={setPicked}
            className="mt-2"
          />
        </div>

        <div
          role="radiogroup"
          aria-label={t('tools.timestampDemo.styleLabel')}
          className="space-y-1"
        >
          {ordered.map((format) => {
            const active = format.style === style;
            return (
              <div
                key={format.style}
                className={`flex items-center gap-3 rounded-[10px] px-3 py-2 transition-colors ${
                  active ? 'bg-[#5865f2]/12 ring-1 ring-[#5865f2]/40' : 'hover:bg-white/[0.03]'
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setStyle(format.style)}
                  className="grid min-w-0 flex-1 cursor-pointer grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 text-start max-sm:grid-cols-1 max-sm:gap-1"
                >
                  <span className={`text-[12.5px] ${active ? 'text-[#c9cdfb]' : 'text-[#949ba4]'}`}>
                    {t(`timestamps.styles.${format.style}`, { ns: 'dashboard' })}
                  </span>
                  <span className="min-w-0 truncate">
                    <span className="rounded-[4px] bg-white/[0.07] px-1.5 py-0.5 text-[13.5px] text-[#dbdee1]">
                      {format.preview}
                    </span>
                  </span>
                </button>
                <code dir="ltr" className="hidden font-mono text-[12px] text-[#aab1ff] sm:block">
                  {format.tag}
                </code>
                <MiniCopy value={format.tag} label={t('tools.timestampDemo.copyCode')} />
              </div>
            );
          })}
          {ordered.length === 0 ? <div className="h-72" aria-hidden="true" /> : null}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <h4 className="text-[13px] font-semibold text-[#f2f3f5]">
          {t('tools.timestampDemo.worldHeading')}
        </h4>
        <p className="mt-1 text-[12.5px] text-[#949ba4]">{t('tools.timestampDemo.timezoneHint')}</p>
        <ul className="mt-5 space-y-3.5">
          {WORLD_ZONES.map(({ key, zone }) => {
            const hour = date ? zoneHour(date, zone) : 12;
            const daytime = hour >= 7 && hour < 19;
            const time = date
              ? new Intl.DateTimeFormat(intlLocale, {
                  timeZone: zone,
                  weekday: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                }).format(date)
              : '—';
            return (
              <li key={key}>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[13.5px] text-[#dbdee1]">
                    {daytime ? (
                      <Sun size={14} className="text-[#f0b232]" aria-hidden="true" />
                    ) : (
                      <Moon size={14} className="text-[#949cf7]" aria-hidden="true" />
                    )}
                    {t(`tools.timestampDemo.cities.${key}`)}
                  </span>
                  <span className="font-mono text-[13px] text-[#f2f3f5] tabular-nums">{time}</span>
                </div>
                <div
                  dir="ltr"
                  aria-hidden="true"
                  className="relative mt-1.5 h-2 rounded-full bg-[linear-gradient(90deg,#1b1d3a_0%,#1b1d3a_22%,#3b4a8c_28%,#f0b232_50%,#3b4a8c_72%,#1b1d3a_78%,#1b1d3a_100%)]"
                >
                  <span
                    className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_rgba(0,0,0,0.45)] transition-[left] duration-500"
                    style={{ left: `${(hour / 24) * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <div dir="ltr" className="mt-2 flex justify-between font-mono text-[10.5px] text-[#80848e]">
          <span>00:00</span>
          <span>12:00</span>
          <span>24:00</span>
        </div>
      </div>
    </div>
  );
}
