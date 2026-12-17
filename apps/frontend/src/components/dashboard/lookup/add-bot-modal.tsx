'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink } from 'lucide-react';
import { useT } from 'next-i18next/client';
import type { SavedBot } from '@discord-utils/shared';
import { CloseCrossGlyph } from '@/components/icons/nav-icons';
import { ApiClientError, saveBotToken } from '@/lib/api-client';
import { checkBotToken } from '@/lib/bot-token';

const DEVELOPER_PORTAL_URL = 'https://discord.com/developers/applications';

export function AddBotModal({
  replacing,
  ownDiscordIds,
  onSaved,
  onClose,
}: {
  replacing: boolean;
  ownDiscordIds: readonly string[];
  onSaved: (bot: SavedBot | null) => void;
  onClose: () => void;
}) {
  const { t } = useT(['lookup', 'common']);
  const titleId = useId();
  const descriptionId = useId();
  const inputId = useId();
  const errorId = useId();
  const [value, setValue] = useState('');
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const check = checkBotToken(value, ownDiscordIds);
    if (check.status !== 'ok') {
      setError(t(`botToken.errors.${check.status}`));
      if (check.status === 'account') setValue('');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const { bot } = await saveBotToken(check.token);
      onSaved(bot);
      onClose();
    } catch (caught: unknown) {
      setError(caught instanceof ApiClientError ? caught.message : t('errors.offline'));
      setSubmitting(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={t('actions.closeModal', { ns: 'common' })}
        disabled={submitting}
        onClick={onClose}
        className="du-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-[2px]"
      />

      <div className="du-popover-in relative z-10 w-full max-w-[440px] overflow-hidden rounded-2xl bg-[#181920] shadow-[0_24px_64px_rgba(0,0,0,0.78)]">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          aria-label={t('actions.closeModal', { ns: 'common' })}
          className="absolute top-4 end-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#80848e] transition-colors hover:bg-white/[0.06] hover:text-[#dbdee1] active:scale-95 disabled:opacity-50"
        >
          <CloseCrossGlyph className="h-4 w-4" />
        </button>

        <div className="px-12 pt-6 pb-5 text-center">
          <h2
            id={titleId}
            className="text-[20px] font-semibold leading-tight tracking-[-0.02em] text-white"
          >
            {replacing ? t('botToken.replaceTitle') : t('botToken.addTitle')}
          </h2>
          <p id={descriptionId} className="mt-1.5 text-[13.5px] leading-snug text-[#b5bac1]">
            {t('botToken.description')}
          </p>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="space-y-4 px-6 pb-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={inputId}
                  className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#b5bac1]"
                >
                  {t('botToken.label')} <span className="text-[#f23f43]">*</span>
                </label>
                <button
                  type="button"
                  aria-pressed={visible}
                  aria-label={t('botToken.showAria')}
                  onClick={() => setVisible((current) => !current)}
                  className="cursor-pointer text-[12px] font-medium text-[#949cf7] transition-colors hover:text-white hover:underline"
                >
                  {visible ? t('botToken.hide') : t('botToken.show')}
                </button>
              </div>

              {/* Not type="password": browsers would offer to save the token. */}
              <input
                id={inputId}
                type="text"
                dir="ltr"
                value={value}
                autoFocus
                required
                disabled={submitting}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                data-1p-ignore
                data-lpignore="true"
                aria-invalid={error !== null}
                aria-describedby={error ? errorId : undefined}
                placeholder={t('botToken.placeholder')}
                onChange={(event) => {
                  setValue(event.target.value);
                  setError(null);
                }}
                className={`h-11 w-full rounded-lg px-3.5 text-[14px] text-[#f2f3f5] placeholder-[#80848e] outline-none transition-colors focus-visible:outline-none disabled:opacity-60 ${
                  visible ? 'font-mono text-[13px]' : value ? '[-webkit-text-security:disc]' : ''
                } ${
                  error
                    ? 'bg-[#f23f43]/10 focus:bg-[#f23f43]/15'
                    : 'bg-[#111218] focus:bg-[#1b1c23]'
                }`}
              />

              {error ? (
                <p id={errorId} role="alert" className="text-[12.5px] leading-snug text-[#fa777c]">
                  {error}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 text-[12px] leading-relaxed text-[#949ba4]">
              <p>{t('botToken.note')}</p>
              <a
                href={DEVELOPER_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#949cf7] hover:text-white hover:underline"
              >
                {t('botToken.portal')}
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 bg-[#14151b] px-6 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98] disabled:opacity-50"
            >
              {t('actions.cancel', { ns: 'common' })}
            </button>
            <button
              type="submit"
              disabled={submitting || !value.trim()}
              className="du-btn du-btn-primary px-4 text-[13.5px]"
            >
              {submitting ? t('botToken.checking') : t('botToken.save')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
