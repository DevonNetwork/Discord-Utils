'use client';

import { useMemo, useState } from 'react';
import {
  decodeSnowflake,
  LANGUAGE_METADATA,
  SnowflakeIdSchema,
  type DecodedSnowflake,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { CheckGlyph, CopyGlyph } from '@/components/icons/nav-icons';
import { formatUtcTimestamp } from '@/lib/timestamp-utils';
import { useDashboardAuth } from './dashboard-auth-context';

const EXAMPLE_DISCORD_ID = '175928847299117063';

export function SnowflakeWorkspace() {
  const { t } = useT(['dashboard', 'common']);
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const { user } = useDashboardAuth();
  const [input, setInput] = useState(user.discordId);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const inspection = useMemo<{
    decoded: DecodedSnowflake | null;
    error: string | null;
  }>(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      return { decoded: null, error: null };
    }

    const parsed = SnowflakeIdSchema.safeParse(trimmed);
    if (!parsed.success) {
      return {
        decoded: null,
        error: t('snowflake.invalidError'),
      };
    }

    return { decoded: decodeSnowflake(parsed.data), error: null };
  }, [input, t]);

  async function copyValue(key: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  const decoded = inspection.decoded;
  const discordTag = decoded ? `<t:${Math.floor(decoded.timestampMs / 1000)}:F>` : '';
  const readableUtc = decoded ? `${formatUtcTimestamp(decoded.isoTimestamp, intlLocale)} UTC` : '';
  const copyLabel = t('actions.copy', { ns: 'common' });
  const copiedLabel = t('actions.copied', { ns: 'common' });

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
          {t('snowflake.heading')}
        </h1>
        <p className="text-sm text-[#867e8e]">{t('snowflake.subtitle')}</p>
      </header>

      <section className="rounded-xl bg-[#121318] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="workspace-snowflake-input" className="text-sm font-medium text-white">
            {t('snowflake.inputLabel')}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInput(user.discordId)}
              className="du-btn du-btn-neutral h-7 px-2.5 font-mono text-xs text-[#d6d2e0]"
            >
              {t('snowflake.useMyId')}
            </button>
            <button
              type="button"
              onClick={() => setInput(EXAMPLE_DISCORD_ID)}
              className="du-btn du-btn-neutral h-7 px-2.5 font-mono text-xs text-[#a59fb2]"
            >
              {t('snowflake.exampleId')}
            </button>
          </div>
        </div>

        <input
          id="workspace-snowflake-input"
          dir="ltr"
          type="text"
          inputMode="numeric"
          spellCheck={false}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={t('snowflake.placeholder')}
          className="mt-3 h-11 w-full rounded-lg bg-[#19191d] px-4 font-mono text-sm text-white placeholder-[#757082] outline-none transition-colors focus:bg-[#1e1e23]"
        />

        {inspection.error ? (
          <p role="alert" className="mt-2.5 text-xs text-rose-300">
            {inspection.error}
          </p>
        ) : null}
      </section>

      {decoded ? (
        <section aria-label={t('snowflake.decodedFieldsAria')} className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-3">
            <MetricTile label={t('snowflake.workerId')} value={String(decoded.workerId)} />
            <MetricTile label={t('snowflake.processId')} value={String(decoded.processId)} />
            <MetricTile label={t('snowflake.increment')} value={String(decoded.increment)} />
          </div>

          <div className="overflow-hidden rounded-xl bg-[#121318]">
            <div className="divide-y divide-white/[0.06]">
              <CopyableFieldRow
                label={t('snowflake.createdAtUtc')}
                value={readableUtc}
                copied={copiedKey === 'utc'}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
                onCopy={() => void copyValue('utc', readableUtc)}
              />
              <CopyableFieldRow
                label={t('snowflake.isoTimestamp')}
                value={decoded.isoTimestamp}
                mono
                copied={copiedKey === 'iso'}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
                onCopy={() => void copyValue('iso', decoded.isoTimestamp)}
              />
              <CopyableFieldRow
                label={t('snowflake.discordTag')}
                value={discordTag}
                mono
                copied={copiedKey === 'tag'}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
                onCopy={() => void copyValue('tag', discordTag)}
              />
              <CopyableFieldRow
                label={t('snowflake.unixMs')}
                value={String(decoded.timestampMs)}
                mono
                copied={copiedKey === 'unix'}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
                onCopy={() => void copyValue('unix', String(decoded.timestampMs))}
              />
              <CopyableFieldRow
                label={t('snowflake.binary64')}
                value={decoded.binary}
                mono
                copied={copiedKey === 'binary'}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
                onCopy={() => void copyValue('binary', decoded.binary)}
              />
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#121318] px-5 py-4">
      <p className="text-xs text-[#867e8e]">{label}</p>
      <p dir="ltr" className="mt-1.5 text-start font-mono text-xl font-medium text-white">
        {value}
      </p>
    </div>
  );
}

interface CopyableFieldRowProps {
  label: string;
  value: string;
  mono?: boolean;
  copied: boolean;
  copyLabel: string;
  copiedLabel: string;
  onCopy: () => void;
}

function CopyableFieldRow({
  label,
  value,
  mono = false,
  copied,
  copyLabel,
  copiedLabel,
  onCopy,
}: CopyableFieldRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <div className="min-w-0">
        <p className="text-xs text-[#867e8e]">{label}</p>
        <p
          dir={mono ? 'ltr' : undefined}
          title={value}
          className={`mt-0.5 truncate text-start text-sm text-white ${mono ? 'font-mono' : 'font-medium'}`}
        >
          {value}
        </p>
      </div>

      <button
        type="button"
        onClick={onCopy}
        className="du-btn du-btn-neutral h-8 shrink-0 gap-1.5 px-2.5 font-mono text-xs text-[#d6d2e0]"
      >
        {copied ? (
          <>
            <CheckGlyph className="h-3.5 w-3.5 text-[#22ff73]" />
            <span>{copiedLabel}</span>
          </>
        ) : (
          <>
            <CopyGlyph className="h-3.5 w-3.5" />
            <span>{copyLabel}</span>
          </>
        )}
      </button>
    </div>
  );
}
