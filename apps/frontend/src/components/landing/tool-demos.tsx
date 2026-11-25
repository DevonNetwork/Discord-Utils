'use client';

import { useMemo, useState } from 'react';
import { decodeSnowflake, SnowflakeIdSchema, type DecodedSnowflake } from '@discord-utils/shared';
import {
  buildDiscordTimestampFormats,
  formatRelativeTimestamp,
  toLocalDateTimeInputValue,
  type DiscordTimestampStyle,
} from '@/lib/timestamp-utils';
import {
  CHIP_ACTIVE,
  CHIP_CLASS,
  CHIP_IDLE,
  CONTROL_CLASS,
  ChatMessage,
  CopyButton,
  TimestampPill,
  useNow,
} from '@/components/landing/discord-chat';

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeStyle: 'medium' });

const SNOWFLAKE_EXAMPLES = [
  { label: 'Sample user', id: '175928847299117063' },
  { label: 'Dune quest', id: '1554267506372255815' },
  { label: 'Nintendo quest', id: '1550194203613462641' },
] as const;

const BIT_SEGMENTS = [
  { key: 'timestamp', label: 'Timestamp', bits: 42, start: 0, color: '#5865f2' },
  { key: 'worker', label: 'Worker', bits: 5, start: 42, color: '#32f3e9' },
  { key: 'process', label: 'Process', bits: 5, start: 47, color: '#b36bff' },
  { key: 'increment', label: 'Increment', bits: 12, start: 52, color: '#ff7ad9' },
] as const;

function decodeOrNull(value: string): DecodedSnowflake | null {
  return SnowflakeIdSchema.safeParse(value).success ? decodeSnowflake(value) : null;
}

export function SnowflakeDemo() {
  const [value, setValue] = useState<string>(SNOWFLAKE_EXAMPLES[0].id);
  const now = useNow();
  const decoded = useMemo(() => decodeOrNull(value), [value]);
  const showError = value.trim().length > 0 && !decoded;

  return (
    <div className="rounded-2xl bg-[#0d0e12] p-5 sm:p-6">
      <label htmlFor="landing-snowflake" className="text-xs font-medium text-white/50">
        Discord ID
      </label>
      <input
        id="landing-snowflake"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => setValue(event.target.value.replace(/[^\d]/g, ''))}
        placeholder="Paste a user, server, channel or message ID"
        aria-invalid={showError}
        aria-describedby="landing-snowflake-hint"
        className={`${CONTROL_CLASS} mt-2 font-mono`}
      />

      <div className="mt-3 flex flex-wrap gap-2">
        {SNOWFLAKE_EXAMPLES.map((example) => (
          <button
            key={example.id}
            type="button"
            onClick={() => setValue(example.id)}
            className={`${CHIP_CLASS} ${value === example.id ? CHIP_ACTIVE : CHIP_IDLE}`}
          >
            {example.label}
          </button>
        ))}
      </div>

      <p id="landing-snowflake-hint" className="mt-2 min-h-5 text-xs text-[#f27474]" role="status">
        {showError ? 'A Discord ID is a number with 17 to 20 digits.' : ''}
      </p>

      <div className="mt-1">
        <div>
          <div
            aria-hidden="true"
            className="flex h-5 overflow-hidden rounded font-mono text-[8px] leading-5"
          >
            {BIT_SEGMENTS.map((segment) => (
              <div
                key={segment.key}
                className="min-w-0 truncate px-1 text-center text-black/70 transition-opacity"
                style={{
                  flexGrow: segment.bits,
                  flexBasis: 0,
                  backgroundColor: segment.color,
                  opacity: decoded ? 1 : 0.25,
                }}
              >
                {decoded ? decoded.binary.slice(segment.start, segment.start + segment.bits) : ''}
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/45">
            {BIT_SEGMENTS.map((segment) => (
              <span key={segment.key} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-sm"
                  style={{ backgroundColor: segment.color }}
                />
                {segment.label} · {segment.bits}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6">
        <ChatMessage now={now}>
          {decoded ? (
            <div className="space-y-1 text-[15px] leading-relaxed text-[#dbdee1]">
              <p>
                That ID was created{' '}
                {now ? (
                  <TimestampPill ms={decoded.timestampMs}>
                    {DATE_FORMAT.format(decoded.timestampMs)}
                  </TimestampPill>
                ) : (
                  '…'
                )}
                .
              </p>
              <p>
                It is{' '}
                <span className="font-medium text-white">
                  {now
                    ? formatRelativeTimestamp(decoded.timestampMs, now).replace(' ago', ' old')
                    : '…'}
                </span>
                , made by worker {decoded.workerId}, process {decoded.processId}, increment{' '}
                {decoded.increment}.
              </p>
            </div>
          ) : (
            <p className="text-[15px] text-white/50">Paste a Discord ID and I will decode it.</p>
          )}
        </ChatMessage>
      </div>
    </div>
  );
}

const STYLE_ORDER: readonly DiscordTimestampStyle[] = ['R', 'f', 'F', 'D', 'd', 't', 'T'];
const DEFAULT_LEAD_MS = 2 * 3_600_000;

export function TimestampDemo() {
  const now = useNow();
  const [pickedValue, setPickedValue] = useState<string | null>(null);
  const [style, setStyle] = useState<DiscordTimestampStyle>('R');

  const inputValue =
    pickedValue ?? (now ? toLocalDateTimeInputValue(new Date(now + DEFAULT_LEAD_MS)) : '');

  const date = useMemo(() => {
    const parsed = new Date(inputValue);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }, [inputValue]);

  const formats = useMemo(
    () => (date && now ? buildDiscordTimestampFormats(date, new Date(now)) : []),
    [date, now],
  );
  const selected = formats.find((format) => format.style === style);

  return (
    <div className="rounded-2xl bg-[#0d0e12] p-5 sm:p-6">
      <ChatMessage now={now}>
        <p className="text-[15px] leading-relaxed text-[#dbdee1]">
          Game night starts{' '}
          <TimestampPill ms={date ? date.getTime() : null}>
            {selected?.preview ?? '…'}
          </TimestampPill>
          . See you there!
        </p>
      </ChatMessage>
      <p className="mt-3 text-xs text-white/40">
        Everyone in the server sees this in their own time zone.
      </p>

      <label htmlFor="landing-timestamp" className="mt-6 block text-xs font-medium text-white/50">
        Pick a date and time
      </label>
      <input
        id="landing-timestamp"
        type="datetime-local"
        value={inputValue}
        onChange={(event) => setPickedValue(event.target.value)}
        className={`${CONTROL_CLASS} mt-2 [color-scheme:dark]`}
      />

      <fieldset className="mt-4">
        <legend className="text-xs font-medium text-white/50">Style</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {STYLE_ORDER.map((option) => {
            const label = formats.find((format) => format.style === option)?.label ?? option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={style === option}
                onClick={() => setStyle(option)}
                className={`${CHIP_CLASS} ${style === option ? CHIP_ACTIVE : CHIP_IDLE}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5 flex items-center justify-between gap-3 rounded-md bg-[#19191d] px-3.5 py-2.5">
        <code className="truncate font-mono text-sm text-[#aab1ff]">
          {selected?.tag ?? '<t:…>'}
        </code>
        {selected ? <CopyButton value={selected.tag} label="Copy timestamp code" /> : null}
      </div>
    </div>
  );
}
