'use client';

import { useMemo, useState } from 'react';
import { LANGUAGE_METADATA } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { CheckGlyph, CopyGlyph } from '@/components/icons/nav-icons';
import {
  buildDiscordTimestampFormats,
  toLocalDateTimeInputValue,
  type DiscordTimestampStyle,
} from '@/lib/timestamp-utils';

const QUICK_OFFSETS = [
  { key: 'now', offsetMs: 0 },
  { key: 'oneHour', offsetMs: 3_600_000 },
  { key: 'oneDay', offsetMs: 86_400_000 },
  { key: 'oneWeek', offsetMs: 604_800_000 },
] as const;

export function TimestampBuilder() {
  const { t } = useT(['dashboard', 'common']);
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const [referenceMs, setReferenceMs] = useState<number>(() => Date.now());
  const [inputValue, setInputValue] = useState<string>(() =>
    toLocalDateTimeInputValue(new Date(Date.now())),
  );
  const [copiedStyle, setCopiedStyle] = useState<DiscordTimestampStyle | null>(null);

  const parsedDate = useMemo(() => {
    const candidate = new Date(inputValue);
    return Number.isNaN(candidate.getTime()) ? null : candidate;
  }, [inputValue]);

  const formats = useMemo(() => {
    if (!parsedDate) {
      return [];
    }
    return buildDiscordTimestampFormats(parsedDate, new Date(referenceMs), undefined, intlLocale);
  }, [intlLocale, parsedDate, referenceMs]);

  const handleApplyOffset = (offsetMs: number) => {
    const currentMs = new Date().getTime();
    setReferenceMs(currentMs);
    setInputValue(toLocalDateTimeInputValue(new Date(currentMs + offsetMs)));
  };

  async function copyTag(style: DiscordTimestampStyle, tag: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(tag);
      setCopiedStyle(style);
      setTimeout(() => setCopiedStyle((current) => (current === style ? null : current)), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
          {t('timestamps.heading')}
        </h1>
        <p className="text-sm text-[#867e8e]">{t('timestamps.subtitle')}</p>
      </header>

      <section className="rounded-xl bg-[#121318] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="timestamp-datetime-input" className="text-sm font-medium text-white">
            {t('timestamps.inputLabel')}
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_OFFSETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => handleApplyOffset(preset.offsetMs)}
                className="du-btn du-btn-neutral h-7 px-2.5 font-mono text-xs text-[#c8c3d4]"
              >
                {t(`timestamps.offsets.${preset.key}`)}
              </button>
            ))}
          </div>
        </div>

        <input
          id="timestamp-datetime-input"
          dir="ltr"
          type="datetime-local"
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          className="mt-3 h-11 w-full max-w-sm rounded-lg bg-[#19191d] px-4 font-mono text-sm text-white outline-none transition-colors [color-scheme:dark] focus:bg-[#1e1e23]"
        />

        {!parsedDate ? (
          <p role="alert" className="mt-2.5 text-xs text-rose-300">
            {t('timestamps.invalidError')}
          </p>
        ) : null}
      </section>

      {formats.length > 0 ? (
        <section
          aria-label={t('timestamps.tableAria')}
          className="overflow-hidden rounded-xl bg-[#121318]"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-start">
              <thead>
                <tr className="text-[11px] font-medium uppercase tracking-[0.07em] text-[#787384]">
                  <th scope="col" className="px-5 py-3 text-start">
                    {t('timestamps.columns.style')}
                  </th>
                  <th scope="col" className="px-5 py-3 text-start">
                    {t('timestamps.columns.preview')}
                  </th>
                  <th scope="col" className="px-5 py-3 text-start">
                    {t('timestamps.columns.syntax')}
                  </th>
                  <th scope="col" className="px-5 py-3 text-end">
                    {t('timestamps.columns.action')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {formats.map((format) => {
                  const isCopied = copiedStyle === format.style;

                  return (
                    <tr key={format.style} className="transition-colors hover:bg-white/[0.025]">
                      <td className="px-5 py-3.5 text-[#c8c3d4]">
                        {t(`timestamps.styles.${format.style}`)}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-white">{format.preview}</td>
                      <td className="px-5 py-3.5">
                        <code
                          dir="ltr"
                          className="inline-block rounded-md bg-[#171820] px-2 py-1 font-mono text-xs text-[#cbb8ff]"
                        >
                          {format.tag}
                        </code>
                      </td>
                      <td className="px-5 py-3.5 text-end">
                        <button
                          type="button"
                          onClick={() => void copyTag(format.style, format.tag)}
                          className="du-btn du-btn-neutral h-8 gap-1.5 px-2.5 font-mono text-xs text-[#d6d2e0]"
                        >
                          {isCopied ? (
                            <>
                              <CheckGlyph className="h-3.5 w-3.5 text-[#22ff73]" />
                              <span>{t('actions.copied', { ns: 'common' })}</span>
                            </>
                          ) : (
                            <>
                              <CopyGlyph className="h-3.5 w-3.5" />
                              <span>{t('actions.copy', { ns: 'common' })}</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
