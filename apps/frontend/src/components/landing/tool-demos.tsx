'use client';

import { useMemo, useState } from 'react';
import {
  decodeSnowflake,
  LANGUAGE_METADATA,
  SnowflakeIdSchema,
  type DecodedSnowflake,
} from '@discord-utils/shared';
import { Trans, useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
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

const SNOWFLAKE_EXAMPLES = [
  { key: 'sampleUser', id: '175928847299117063' },
  { key: 'duneQuest', id: '1554267506372255815' },
  { key: 'nintendoQuest', id: '1550194203613462641' },
] as const;

const BIT_SEGMENTS = [
  { key: 'timestamp', bits: 42, start: 0, color: '#5865f2' },
  { key: 'worker', bits: 5, start: 42, color: '#32f3e9' },
  { key: 'process', bits: 5, start: 47, color: '#b36bff' },
  { key: 'increment', bits: 12, start: 52, color: '#ff7ad9' },
] as const;

function decodeOrNull(value: string): DecodedSnowflake | null {
  return SnowflakeIdSchema.safeParse(value).success ? decodeSnowflake(value) : null;
}

export function SnowflakeDemo() {
  const { t } = useT('landing');
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const [value, setValue] = useState<string>(SNOWFLAKE_EXAMPLES[0].id);
  const now = useNow();
  const decoded = useMemo(() => decodeOrNull(value), [value]);
  const showError = value.trim().length > 0 && !decoded;
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(intlLocale, { dateStyle: 'long', timeStyle: 'medium' }),
    [intlLocale],
  );

  const relativeAge =
    decoded && now
      ? language === 'en'
        ? formatRelativeTimestamp(decoded.timestampMs, now, intlLocale).replace(' ago', ' old')
        : formatRelativeTimestamp(decoded.timestampMs, now, intlLocale)
      : '…';

  return (
    <div className="rounded-2xl bg-[#0d0e12] p-5 sm:p-6">
      <label htmlFor="landing-snowflake" className="text-xs font-medium text-white/50">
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
            {t(`tools.snowflakeDemo.examples.${example.key}`)}
          </button>
        ))}
      </div>

      <p id="landing-snowflake-hint" className="mt-2 min-h-5 text-xs text-[#f27474]" role="status">
        {showError ? t('tools.snowflakeDemo.error') : ''}
      </p>

      <div className="mt-1">
        <div>
          <div
            aria-hidden="true"
            dir="ltr"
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
                {t(`tools.snowflakeDemo.segments.${segment.key}`)} · {segment.bits}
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
              <p>
                <Trans
                  ns="landing"
                  i18nKey="tools.snowflakeDemo.ageLine"
                  values={{
                    age: relativeAge,
                    worker: decoded.workerId,
                    process: decoded.processId,
                    increment: decoded.increment,
                  }}
                  components={{ age: <span className="font-medium text-white" /> }}
                />
              </p>
            </div>
          ) : (
            <p className="text-[15px] text-white/50">{t('tools.snowflakeDemo.empty')}</p>
          )}
        </ChatMessage>
      </div>
    </div>
  );
}

const STYLE_ORDER: readonly DiscordTimestampStyle[] = ['R', 'f', 'F', 'D', 'd', 't', 'T'];
const DEFAULT_LEAD_MS = 2 * 3_600_000;

export function TimestampDemo() {
  const { t } = useT(['landing', 'dashboard']);
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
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
    () =>
      date && now ? buildDiscordTimestampFormats(date, new Date(now), undefined, intlLocale) : [],
    [date, intlLocale, now],
  );
  const selected = formats.find((format) => format.style === style);

  return (
    <div className="rounded-2xl bg-[#0d0e12] p-5 sm:p-6">
      <ChatMessage now={now}>
        <p className="text-[15px] leading-relaxed text-[#dbdee1]">
          {t('tools.timestampDemo.messageBefore')}
          <TimestampPill ms={date ? date.getTime() : null}>
            {selected?.preview ?? '…'}
          </TimestampPill>
          {t('tools.timestampDemo.messageAfter')}
        </p>
      </ChatMessage>
      <p className="mt-3 text-xs text-white/40">{t('tools.timestampDemo.timezoneHint')}</p>

      <label htmlFor="landing-timestamp" className="mt-6 block text-xs font-medium text-white/50">
        {t('tools.timestampDemo.pickLabel')}
      </label>
      <input
        id="landing-timestamp"
        dir="ltr"
        type="datetime-local"
        value={inputValue}
        onChange={(event) => setPickedValue(event.target.value)}
        className={`${CONTROL_CLASS} mt-2 [color-scheme:dark]`}
      />

      <fieldset className="mt-4">
        <legend className="text-xs font-medium text-white/50">
          {t('tools.timestampDemo.styleLabel')}
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {STYLE_ORDER.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={style === option}
              onClick={() => setStyle(option)}
              className={`${CHIP_CLASS} ${style === option ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              {t(`timestamps.styles.${option}`, { ns: 'dashboard' })}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-5 flex items-center justify-between gap-3 rounded-md bg-[#19191d] px-3.5 py-2.5">
        <code dir="ltr" className="truncate font-mono text-sm text-[#aab1ff]">
          {selected?.tag ?? '<t:…>'}
        </code>
        {selected ? (
          <CopyButton value={selected.tag} label={t('tools.timestampDemo.copyCode')} />
        ) : null}
      </div>
    </div>
  );
}
