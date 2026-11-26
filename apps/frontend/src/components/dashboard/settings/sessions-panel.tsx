'use client';

import { useEffect, useId, useState } from 'react';
import {
  LANGUAGE_METADATA,
  type AccountSession,
  type SessionDeviceType,
} from '@discord-utils/shared';
import { Monitor, MonitorSmartphone, Smartphone, Tablet, type LucideIcon } from 'lucide-react';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import {
  ApiClientError,
  fetchAccountSessions,
  revokeAccountSession,
  revokeOtherAccountSessions,
} from '@/lib/api-client';
import { formatRelativeTimestamp } from '@/lib/timestamp-utils';
import { useDashboardAuth } from '../dashboard-auth-context';
import {
  formatSessionDeviceName,
  isSessionActiveNow,
  sortSessionsForDisplay,
} from './session-format';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; sessions: AccountSession[]; loadedAtMs: number };

interface Notice {
  tone: 'success' | 'error';
  text: string;
}

const DEVICE_ICONS: Record<SessionDeviceType, LucideIcon> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
  unknown: MonitorSmartphone,
};

export function SessionsPanel() {
  const { t } = useT('dashboard');
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const { logout, isLoggingOut, logoutError } = useDashboardAuth();
  const headingId = useId();

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmingOthers, setConfirmingOthers] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAccountSessions(controller.signal)
      .then((data) => {
        setState({
          status: 'ready',
          sessions: sortSessionsForDisplay(data.sessions),
          loadedAtMs: Date.now(),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: 'error' });
        }
      });
    return () => controller.abort();
  }, [reloadKey]);

  function reload(): void {
    setState({ status: 'loading' });
    setReloadKey((key) => key + 1);
  }

  function removeSessions(predicate: (session: AccountSession) => boolean): void {
    setState((current) =>
      current.status === 'ready'
        ? { ...current, sessions: current.sessions.filter((session) => !predicate(session)) }
        : current,
    );
  }

  async function handleRevoke(sessionId: string): Promise<void> {
    setPendingId(sessionId);
    setNotice(null);
    try {
      await revokeAccountSession(sessionId);
      removeSessions((session) => session.sessionId === sessionId);
      setNotice({ tone: 'success', text: t('settings.sessions.revokedOne') });
    } catch (caught: unknown) {
      if (caught instanceof ApiClientError && caught.status === 404) {
        removeSessions((session) => session.sessionId === sessionId);
      } else {
        setNotice({ tone: 'error', text: t('settings.sessions.revokeFailed') });
      }
    } finally {
      setPendingId(null);
    }
  }

  async function handleRevokeOthers(): Promise<void> {
    setPendingId('others');
    setNotice(null);
    try {
      await revokeOtherAccountSessions();
      removeSessions((session) => !session.isCurrent);
      setConfirmingOthers(false);
      setNotice({ tone: 'success', text: t('settings.sessions.revokedOthers') });
    } catch {
      setNotice({ tone: 'error', text: t('settings.sessions.revokeFailed') });
    } finally {
      setPendingId(null);
    }
  }

  const otherCount =
    state.status === 'ready' ? state.sessions.filter((session) => !session.isCurrent).length : 0;
  const visibleNotice: Notice | null = logoutError ? { tone: 'error', text: logoutError } : notice;

  return (
    <section aria-labelledby={headingId} className="rounded-xl bg-[#121318]">
      <div className="flex flex-col gap-4 px-5 pt-5 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 id={headingId} className="text-base font-medium tracking-[-0.01em] text-white">
            {t('settings.sessions.heading')}
          </h2>
          <p className="max-w-xl text-[13px] leading-relaxed text-[#867e8e]">
            {t('settings.sessions.description')}
          </p>
        </div>

        {otherCount > 0 && !confirmingOthers ? (
          <button
            type="button"
            onClick={() => setConfirmingOthers(true)}
            className="du-btn du-btn-neutral h-8 shrink-0 self-start px-3 text-[13px]"
          >
            {t('settings.sessions.signOutOthers')}
          </button>
        ) : null}
      </div>

      {confirmingOthers ? (
        <div className="mx-5 mb-4 flex flex-col gap-3 rounded-lg bg-[#f23f43]/[0.08] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-[#f2f3f5]">{t('settings.sessions.confirmOthers')}</p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setConfirmingOthers(false)}
              disabled={pendingId === 'others'}
              className="du-btn du-btn-neutral h-8 px-3 text-[13px]"
            >
              {t('settings.sessions.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleRevokeOthers()}
              disabled={pendingId === 'others'}
              className="du-btn du-btn-danger h-8 px-3 text-[13px]"
            >
              {pendingId === 'others'
                ? t('settings.sessions.signingOut')
                : t('settings.sessions.confirm')}
            </button>
          </div>
        </div>
      ) : null}

      <p
        role="status"
        aria-live="polite"
        className={`px-5 pb-3 text-[13px] empty:hidden ${
          visibleNotice?.tone === 'error' ? 'text-[#f27474]' : 'text-[#46d984]'
        }`}
      >
        {visibleNotice?.text}
      </p>

      {state.status === 'loading' ? (
        <SessionsSkeleton label={t('settings.sessions.loading')} />
      ) : null}

      {state.status === 'error' ? (
        <div className="flex flex-col items-start gap-3 px-5 pb-5">
          <p className="text-[13px] text-[#f27474]">{t('settings.sessions.loadFailed')}</p>
          <button
            type="button"
            onClick={reload}
            className="du-btn du-btn-neutral h-8 px-3 text-[13px]"
          >
            {t('settings.sessions.retry')}
          </button>
        </div>
      ) : null}

      {state.status === 'ready' ? (
        <>
          <ul
            aria-label={t('settings.sessions.listLabel')}
            className="divide-y divide-white/[0.05] px-5"
          >
            {state.sessions.map((session) => (
              <SessionRow
                key={session.sessionId}
                session={session}
                nowMs={state.loadedAtMs}
                intlLocale={intlLocale}
                isPending={pendingId === session.sessionId || (session.isCurrent && isLoggingOut)}
                isDisabled={pendingId !== null || isLoggingOut}
                onRevoke={() =>
                  session.isCurrent ? void logout() : void handleRevoke(session.sessionId)
                }
              />
            ))}
          </ul>
          {otherCount === 0 ? (
            <p className="px-5 pt-1 pb-5 text-[13px] text-[#867e8e]">
              {t('settings.sessions.onlyThisDevice')}
            </p>
          ) : (
            <div className="h-2" aria-hidden="true" />
          )}
        </>
      ) : null}
    </section>
  );
}

interface SessionRowProps {
  session: AccountSession;
  nowMs: number;
  intlLocale: string;
  isPending: boolean;
  isDisabled: boolean;
  onRevoke: () => void;
}

function SessionRow({
  session,
  nowMs,
  intlLocale,
  isPending,
  isDisabled,
  onRevoke,
}: SessionRowProps) {
  const { t } = useT('dashboard');
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const Icon = DEVICE_ICONS[session.device.deviceType];
  const dateFormatter = new Intl.DateTimeFormat(intlLocale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const deviceName = formatSessionDeviceName(session.device, {
    deviceOn: (browser, os) => t('settings.sessions.deviceOn', { browser, os }),
    unknownDevice: t('settings.sessions.unknownDevice'),
  });
  const displayIp = session.lastIpAddress ?? session.ipAddress;
  const activity = isSessionActiveNow(session.lastActiveAt, nowMs)
    ? t('settings.sessions.activeNow')
    : t('settings.sessions.lastActive', {
        time: formatRelativeTimestamp(Date.parse(session.lastActiveAt), nowMs, intlLocale),
      });

  let actionLabel: string;
  if (session.isCurrent) {
    actionLabel = isPending ? t('settings.sessions.loggingOut') : t('settings.sessions.logOut');
  } else {
    actionLabel = isPending ? t('settings.sessions.signingOut') : t('settings.sessions.signOut');
  }

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 gap-3.5">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#1b1c22] text-[#b5bac1]"
        >
          <Icon size={18} strokeWidth={1.75} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="min-w-0 truncate text-sm font-medium text-[#f2f3f5]">{deviceName}</p>
            {session.isCurrent ? (
              <span className="inline-flex h-[18px] items-center rounded-[4px] bg-[#5865f2] px-1.5 text-[10.5px] font-semibold tracking-[0.02em] text-white uppercase">
                {t('settings.sessions.thisDevice')}
              </span>
            ) : null}
          </div>

          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[#949ba4]">
            {displayIp ? (
              <span dir="ltr" className="font-mono text-[12.5px] text-[#b5bac1] tabular-nums">
                {displayIp}
              </span>
            ) : (
              <span>{t('settings.sessions.ipNotRecorded')}</span>
            )}
            <span aria-hidden="true" className="text-[#4e5058]">
              ·
            </span>
            <span>{activity}</span>
          </p>

          {expanded ? (
            <dl
              id={detailsId}
              className="mt-3 grid gap-x-6 gap-y-2.5 rounded-lg bg-[#0d0e12] p-3.5 text-[12.5px] sm:grid-cols-2"
            >
              <DetailItem label={t('settings.sessions.signedInAt')}>
                {dateFormatter.format(new Date(session.firstLoginAt))}
              </DetailItem>
              <DetailItem label={t('settings.sessions.expires')}>
                {dateFormatter.format(new Date(session.expiresAt))}
              </DetailItem>
              <DetailItem label={t('settings.sessions.firstIp')} mono>
                {session.ipAddress ?? t('settings.sessions.ipNotRecorded')}
              </DetailItem>
              <DetailItem label={t('settings.sessions.lastIp')} mono>
                {session.lastIpAddress ?? t('settings.sessions.ipNotRecorded')}
              </DetailItem>
              {session.userAgent ? (
                <DetailItem label={t('settings.sessions.userAgent')} mono wide>
                  {session.userAgent}
                </DetailItem>
              ) : null}
            </dl>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 ps-[3.375rem] sm:ps-0">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((current) => !current)}
          className="h-8 cursor-pointer rounded-md px-2.5 text-[13px] font-medium text-[#949ba4] transition-colors duration-150 hover:bg-white/[0.05] hover:text-[#f2f3f5] active:scale-[0.97]"
        >
          {expanded ? t('settings.sessions.hideDetails') : t('settings.sessions.details')}
        </button>
        <button
          type="button"
          onClick={onRevoke}
          disabled={isDisabled}
          className="du-btn du-btn-danger h-8 min-w-[6rem] px-3 text-[13px]"
        >
          {actionLabel}
        </button>
      </div>
    </li>
  );
}

interface DetailItemProps {
  label: string;
  mono?: boolean;
  wide?: boolean;
  children: string;
}

function DetailItem({ label, mono = false, wide = false, children }: DetailItemProps) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-[#80848e]">{label}</dt>
      <dd
        dir={mono ? 'ltr' : undefined}
        className={`mt-0.5 text-[#dbdee1] ${mono ? 'font-mono break-all text-start' : ''}`}
      >
        {children}
      </dd>
    </div>
  );
}

function SessionsSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="px-5 pb-5">
      {[0, 1].map((row) => (
        <div key={row} className="flex items-center gap-3.5 py-4">
          <div className="size-10 rounded-lg bg-white/[0.05]" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-44 rounded bg-white/[0.07]" />
            <div className="h-3 w-32 rounded bg-white/[0.04]" />
          </div>
        </div>
      ))}
    </div>
  );
}
