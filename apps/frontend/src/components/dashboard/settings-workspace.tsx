'use client';

import { Globe } from 'lucide-react';
import {
  buildDiscordAvatarPngUrl,
  decodeSnowflake,
  LANGUAGE_METADATA,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useSwitchLanguage } from '@/components/i18n/localized-link';
import { ArrowUpRightIcon } from '@/components/icons/ui-icons';
import { CheckGlyph, LogOutGlyph } from '@/components/icons/nav-icons';
import { useExecutionMode, writeExecutionMode } from '@/lib/execution-mode-storage';
import { clearAllCachedLocalTokens } from '@/lib/local-token-store';
import { cancelAllActiveQuestCompletions } from '@/lib/quest-completion-store';
import { formatUtcTimestamp } from '@/lib/timestamp-utils';
import { useDashboardAuth } from './dashboard-auth-context';
import { UserAvatar } from './user-avatar';

export function SettingsWorkspace() {
  const { t } = useT(['dashboard', 'common']);
  const { user, session, logout, isLoggingOut, logoutError, updatePreferredLanguageInState } =
    useDashboardAuth();
  const { currentLanguage, isSwitching, switchLanguage } = useSwitchLanguage();
  const executionMode = useExecutionMode();
  const isLocalMode = executionMode === 'local';
  const avatar4kUrl = buildDiscordAvatarPngUrl(user.discordId, user.avatar, user.avatarUrl);
  const decodedAccount = decodeSnowflake(user.discordId);
  const intlLocale = LANGUAGE_METADATA[currentLanguage].intlLocale;
  const activeLanguageMeta = LANGUAGE_METADATA[currentLanguage];

  function handleToggleLocalMode(): void {
    const nextMode = isLocalMode ? 'server' : 'local';
    writeExecutionMode(nextMode);
    if (nextMode === 'server') {
      cancelAllActiveQuestCompletions();
      clearAllCachedLocalTokens();
    }
  }

  function handleSelectLanguage(nextLanguage: AppLanguage): void {
    void switchLanguage(nextLanguage, {
      syncDatabase: true,
      onDatabaseSynced: updatePreferredLanguageInState,
    });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
          {t('settings.heading')}
        </h1>
        <p className="text-sm text-[#867e8e]">{t('settings.subtitle')}</p>
      </header>

      <section className="rounded-xl bg-[#121318] p-6">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <UserAvatar user={user} size={72} />
            <div className="space-y-1">
              <h2 className="text-lg font-medium text-white">{user.displayName}</h2>
              <p className="font-mono text-xs text-[#867e8e]">
                <span dir="ltr">@{user.username}</span>
              </p>
              <p className="font-mono text-[11px] text-[#757082]">
                {user.avatar ? t('settings.avatarMetaCustom') : t('settings.avatarMetaDefault')}
              </p>
            </div>
          </div>

          <a
            href={avatar4kUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="du-btn du-btn-neutral gap-1.5 px-3.5 text-xs"
          >
            <span>{t('settings.open4kPng')}</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5 text-[#867e8e] rtl:-scale-x-100" />
          </a>
        </div>

        <dl className="mt-6 grid gap-4 pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[#867e8e]">{t('settings.discordId')}</dt>
            <dd dir="ltr" className="mt-1 text-start font-mono text-sm text-white">
              {user.discordId}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#867e8e]">{t('settings.accountCreated')}</dt>
            <dd className="mt-1 text-sm text-white">
              {formatUtcTimestamp(decodedAccount.isoTimestamp, intlLocale)} UTC
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#867e8e]">{t('settings.firstSignIn')}</dt>
            <dd className="mt-1 text-sm text-white">
              {formatUtcTimestamp(user.firstLoginAt, intlLocale)} UTC
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#867e8e]">{t('settings.sessionExpires')}</dt>
            <dd className="mt-1 text-sm text-white">
              {formatUtcTimestamp(session.expiresAt, intlLocale)} UTC
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="language-settings-heading" className="rounded-xl bg-[#121318] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Globe className="size-4 text-[#949cf7]" aria-hidden="true" />
              <h2 id="language-settings-heading" className="text-base font-medium text-white">
                {t('settings.language.heading')}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#5865f2]/15 px-2 py-0.5 font-mono text-[11px] font-medium text-[#c5cbff]">
                {t('settings.language.activeBadge', {
                  name: activeLanguageMeta.nativeLabel,
                  dir: activeLanguageMeta.dir.toUpperCase(),
                })}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#867e8e]">
              {t('settings.language.description')}
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="language-settings-heading"
          className="mt-5 grid gap-3 sm:grid-cols-2"
        >
          {SUPPORTED_LANGUAGES.map((code) => {
            const meta = LANGUAGE_METADATA[code];
            const selected = code === currentLanguage;

            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isSwitching}
                onClick={() => handleSelectLanguage(code)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4 text-start transition-colors duration-150 active:scale-[0.99] disabled:cursor-wait disabled:opacity-65 ${
                  selected
                    ? 'border-[#5865f2]/60 bg-[#5865f2]/12 text-white'
                    : 'border-white/[0.07] bg-[#171820] text-[#dbdee1] hover:border-white/[0.15] hover:bg-[#1c1d27]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{meta.nativeLabel}</span>
                    <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] text-[#b5bac1]">
                      {meta.shortLabel} · {meta.dir.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs text-[#867e8e]">
                    {code === 'en'
                      ? t('settings.language.englishDescription')
                      : t('settings.language.arabicDescription')}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    selected
                      ? 'border-[#5865f2] bg-[#5865f2] text-white'
                      : 'border-white/20 bg-transparent text-transparent'
                  }`}
                >
                  <CheckGlyph className="size-3" />
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-[11.5px] text-[#757082]">
          {isSwitching ? t('settings.language.saving') : t('settings.language.savedHint')}
        </p>
      </section>

      <section aria-labelledby="local-mode-heading" className="rounded-xl bg-[#121318] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="local-mode-heading" className="text-base font-medium text-white">
                {t('settings.localMode.heading')}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[11px] font-medium ${
                  isLocalMode ? 'bg-[#14201a] text-[#9ff7be]' : 'bg-[#1a1b22] text-[#949ba4]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    isLocalMode ? 'bg-[#22ff73]' : 'bg-[#80848e]'
                  }`}
                />
                <span>
                  {isLocalMode
                    ? t('settings.localMode.enabledBadge')
                    : t('settings.localMode.offBadge')}
                </span>
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#867e8e]">
              {t('settings.localMode.description')}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isLocalMode}
            aria-labelledby="local-mode-heading"
            onClick={handleToggleLocalMode}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b39aff] active:scale-[0.98] ${
              isLocalMode ? 'bg-[#23a55a]' : 'bg-[#24262f]'
            }`}
          >
            <span className="sr-only">
              {isLocalMode ? t('settings.localMode.disableSr') : t('settings.localMode.enableSr')}
            </span>
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                isLocalMode
                  ? 'translate-x-5.5 rtl:-translate-x-5.5'
                  : 'translate-x-1 rtl:-translate-x-1'
              }`}
            />
          </button>
        </div>

        <dl className="mt-5 grid gap-4 pt-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#867e8e]">{t('settings.localMode.whereRequestsRun')}</dt>
            <dd className="mt-1 text-[#e4e0ed]">
              {isLocalMode
                ? t('settings.localMode.whereLocal')
                : t('settings.localMode.whereServer')}
            </dd>
          </div>
          <div>
            <dt className="text-[#867e8e]">{t('settings.localMode.howTokensHandled')}</dt>
            <dd className="mt-1 text-[#e4e0ed]">
              {isLocalMode
                ? t('settings.localMode.tokensLocal')
                : t('settings.localMode.tokensServer')}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl bg-[#121318] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-medium text-white">{t('settings.session.heading')}</h2>
            <p className="text-xs text-[#867e8e]">{t('settings.session.description')}</p>
          </div>

          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => void logout()}
            className="du-btn du-btn-danger gap-2 px-4"
          >
            <LogOutGlyph className="h-4 w-4 rtl:scale-x-[-1]" />
            <span>
              {isLoggingOut ? t('settings.session.loggingOut') : t('settings.session.logOut')}
            </span>
          </button>
        </div>

        {logoutError ? (
          <p role="alert" className="mt-3 text-xs text-rose-300">
            {logoutError}
          </p>
        ) : null}
      </section>
    </div>
  );
}
