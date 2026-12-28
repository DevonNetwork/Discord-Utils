'use client';

import { useId, type ReactNode } from 'react';
import {
  decodeSnowflake,
  LANGUAGE_METADATA,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
} from '@discord-utils/shared';
import { TriangleAlert } from 'lucide-react';
import { useT } from 'next-i18next/client';
import { useSwitchLanguage } from '@/components/i18n/localized-link';
import { LANGUAGE_FLAGS } from '@/components/icons/flag-icons';
import { useExecutionMode, writeExecutionMode } from '@/lib/execution-mode-storage';
import { clearAllCachedLocalTokens } from '@/lib/local-token-store';
import { cancelAllActiveQuestCompletions } from '@/lib/quest-completion-store';
import { useDashboardAuth } from './dashboard-auth-context';
import { QuestNotificationPanel } from './settings/quest-notification-panel';
import { SessionsPanel } from './settings/sessions-panel';
import { UserAvatar } from './user-avatar';
import { useIntroEnabled } from '@/lib/intro-preference';

export function SettingsWorkspace() {
  const { t } = useT('dashboard');

  return (
    <div className="w-full max-w-4xl space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
          {t('settings.heading')}
        </h1>
        <p className="text-sm text-[#867e8e]">{t('settings.subtitle')}</p>
      </header>

      <ProfilePanel />
      <PreferencesPanel />
      <QuestNotificationPanel />
      <SessionsPanel />
    </div>
  );
}

function ProfilePanel() {
  const { t } = useT('dashboard');
  const { user } = useDashboardAuth();
  const { currentLanguage } = useSwitchLanguage();
  const headingId = useId();
  const dateFormatter = new Intl.DateTimeFormat(LANGUAGE_METADATA[currentLanguage].intlLocale, {
    dateStyle: 'medium',
  });
  const accountCreated = new Date(decodeSnowflake(user.discordId).isoTimestamp);

  return (
    <section aria-labelledby={headingId} className="rounded-xl bg-[#121318] p-5">
      <h2 id={headingId} className="sr-only">
        {t('settings.profile.heading')}
      </h2>

      <div className="flex items-center gap-4">
        <UserAvatar user={user} size={56} />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold tracking-[-0.02em] text-white">
            {user.displayName}
          </p>
          <p dir="ltr" className="truncate font-mono text-[13px] text-[#867e8e] rtl:text-end">
            @{user.username}
          </p>
        </div>
      </div>

      <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-3">
        <ProfileFact label={t('settings.profile.discordId')}>
          <span dir="ltr" className="font-mono tabular-nums">
            {user.discordId}
          </span>
        </ProfileFact>
        <ProfileFact label={t('settings.profile.accountCreated')}>
          {dateFormatter.format(accountCreated)}
        </ProfileFact>
        <ProfileFact label={t('settings.profile.firstSignIn')}>
          {dateFormatter.format(new Date(user.firstLoginAt))}
        </ProfileFact>
      </dl>
    </section>
  );
}

function ProfileFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium tracking-[0.06em] text-[#757082] uppercase">
        {label}
      </dt>
      <dd className="mt-1 truncate text-sm text-[#e4e0ed]">{children}</dd>
    </div>
  );
}

function PreferencesPanel() {
  const { t } = useT('dashboard');
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="rounded-xl bg-[#121318]">
      <h2 id={headingId} className="px-5 pt-5 text-base font-medium tracking-[-0.01em] text-white">
        {t('settings.preferences.heading')}
      </h2>
      <div className="divide-y divide-white/[0.05] px-5 pb-1">
        <LanguageRow />
        <LocalModeRow />
        <IntroRow />
      </div>
    </section>
  );
}

interface SettingRowProps {
  labelId: string;
  descriptionId?: string;
  label: string;
  description?: string;
  control: ReactNode;
  children?: ReactNode;
}

function SettingRow({
  labelId,
  descriptionId,
  label,
  description,
  control,
  children,
}: SettingRowProps) {
  return (
    <div className="py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0 space-y-0.5">
          <p id={labelId} className="text-sm font-medium text-[#f2f3f5]">
            {label}
          </p>
          {description ? (
            <p id={descriptionId} className="text-[13px] leading-relaxed text-[#867e8e]">
              {description}
            </p>
          ) : null}
        </div>
        <div className="shrink-0">{control}</div>
      </div>
      {children}
    </div>
  );
}

function LanguageRow() {
  const { t } = useT('dashboard');
  const { updatePreferredLanguageInState } = useDashboardAuth();
  const { currentLanguage, isSwitching, switchLanguage } = useSwitchLanguage();
  const labelId = useId();
  const descriptionId = useId();

  function handleSelect(nextLanguage: AppLanguage): void {
    if (nextLanguage === currentLanguage) {
      return;
    }
    void switchLanguage(nextLanguage, {
      syncDatabase: true,
      onDatabaseSynced: updatePreferredLanguageInState,
    });
  }

  return (
    <SettingRow
      labelId={labelId}
      descriptionId={descriptionId}
      label={t('settings.language.heading')}
      description={isSwitching ? t('settings.language.saving') : t('settings.language.description')}
      control={
        <div
          role="radiogroup"
          aria-labelledby={labelId}
          aria-describedby={descriptionId}
          aria-busy={isSwitching}
          className="inline-grid grid-flow-col gap-1 rounded-[10px] bg-[#0d0e12] p-1"
        >
          {SUPPORTED_LANGUAGES.map((code) => {
            const selected = code === currentLanguage;
            const meta = LANGUAGE_METADATA[code];
            const Flag = LANGUAGE_FLAGS[code];
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={selected}
                lang={code}
                dir={meta.dir}
                disabled={isSwitching}
                onClick={() => handleSelect(code)}
                className={`inline-flex h-8 min-w-[6.5rem] cursor-pointer items-center justify-center gap-2 rounded-md px-3 text-[13px] font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:cursor-wait ${
                  selected
                    ? 'bg-[#24252e] text-white'
                    : 'text-[#949ba4] hover:bg-white/[0.04] hover:text-[#f2f3f5]'
                }`}
              >
                <Flag
                  className={`h-3 w-[18px] shrink-0 rounded-[2px] shadow-[0_0_0_1px_rgba(255,255,255,0.12)] transition-opacity duration-150 ${
                    selected ? 'opacity-100' : 'opacity-70'
                  }`}
                />
                <span>{meta.nativeLabel}</span>
              </button>
            );
          })}
        </div>
      }
    />
  );
}

function IntroRow() {
  const { t } = useT('dashboard');
  const [enabled, setEnabled] = useIntroEnabled();
  const skip = !enabled;
  const labelId = useId();

  return (
    <SettingRow
      labelId={labelId}
      label={t('settings.intro.heading')}
      control={
        <button
          type="button"
          role="switch"
          aria-checked={skip}
          aria-labelledby={labelId}
          onClick={() => setEnabled(skip)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 active:scale-[0.97] ${
            skip ? 'bg-[#23a55a]' : 'bg-[#2b2d36]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.4)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              skip ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
            }`}
          />
        </button>
      }
    />
  );
}

function LocalModeRow() {
  const { t } = useT('dashboard');
  const executionMode = useExecutionMode();
  const isLocalMode = executionMode === 'local';
  const labelId = useId();
  const descriptionId = useId();

  function handleToggle(): void {
    const nextMode = isLocalMode ? 'server' : 'local';
    writeExecutionMode(nextMode);
    if (nextMode === 'server') {
      cancelAllActiveQuestCompletions();
      clearAllCachedLocalTokens();
    }
  }

  return (
    <SettingRow
      labelId={labelId}
      descriptionId={descriptionId}
      label={t('settings.localMode.heading')}
      description={t('settings.localMode.description')}
      control={
        <button
          type="button"
          role="switch"
          aria-checked={isLocalMode}
          aria-labelledby={labelId}
          aria-describedby={descriptionId}
          onClick={handleToggle}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 active:scale-[0.97] ${
            isLocalMode ? 'bg-[#23a55a]' : 'bg-[#2b2d36]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.4)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isLocalMode ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
            }`}
          />
        </button>
      }
    >
      <div
        role="status"
        aria-live="polite"
        className="mt-3 flex items-start gap-2.5 rounded-lg bg-[#f0b232]/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#f5e6c4]"
      >
        <TriangleAlert
          aria-hidden="true"
          size={16}
          strokeWidth={2}
          className="mt-[3px] shrink-0 text-[#f0b232]"
        />
        <span>
          {isLocalMode ? t('settings.localMode.statusLocal') : t('settings.localMode.statusServer')}
        </span>
      </div>
    </SettingRow>
  );
}
