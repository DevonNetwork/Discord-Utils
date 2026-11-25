'use client';

import { buildDiscordAvatarPngUrl, decodeSnowflake } from '@discord-utils/shared';
import { ArrowUpRightIcon } from '@/components/icons/ui-icons';
import { LogOutGlyph } from '@/components/icons/nav-icons';
import { useExecutionMode, writeExecutionMode } from '@/lib/execution-mode-storage';
import { clearAllCachedLocalTokens } from '@/lib/local-token-store';
import { cancelAllActiveQuestCompletions } from '@/lib/quest-completion-store';
import { formatUtcTimestamp } from '@/lib/timestamp-utils';
import { useDashboardAuth } from './dashboard-auth-context';
import { UserAvatar } from './user-avatar';

export function SettingsWorkspace() {
  const { user, session, logout, isLoggingOut, logoutError } = useDashboardAuth();
  const executionMode = useExecutionMode();
  const isLocalMode = executionMode === 'local';
  const avatar4kUrl = buildDiscordAvatarPngUrl(user.discordId, user.avatar, user.avatarUrl);
  const decodedAccount = decodeSnowflake(user.discordId);

  function handleToggleLocalMode(): void {
    const nextMode = isLocalMode ? 'server' : 'local';
    writeExecutionMode(nextMode);
    if (nextMode === 'server') {
      cancelAllActiveQuestCompletions();
      clearAllCachedLocalTokens();
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">Settings</h1>
        <p className="text-sm text-[#867e8e]">
          Manage your connected Discord profile, quest execution mode, and active workspace session.
        </p>
      </header>

      <section className="rounded-xl border border-white/[0.08] bg-[#121318] p-6">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <UserAvatar user={user} size={72} />
            <div className="space-y-1">
              <h2 className="text-lg font-medium text-white">{user.displayName}</h2>
              <p className="font-mono text-xs text-[#867e8e]">@{user.username}</p>
              <p className="font-mono text-[11px] text-[#757082]">
                4K PNG avatar ({user.avatar ? '4096 x 4096' : 'Default Discord PNG'})
              </p>
            </div>
          </div>

          <a
            href={avatar4kUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1a1b22] px-3.5 py-2 text-xs font-medium text-[#e4e0ed] transition-colors hover:border-white/25 hover:text-white active:scale-[0.98]"
          >
            <span>Open 4K PNG</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5 text-[#867e8e]" />
          </a>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-white/[0.07] pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[#867e8e]">Discord ID</dt>
            <dd className="mt-1 font-mono text-sm text-white">{user.discordId}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#867e8e]">Discord account created</dt>
            <dd className="mt-1 text-sm text-white">
              {formatUtcTimestamp(decodedAccount.isoTimestamp)} UTC
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#867e8e]">First sign-in</dt>
            <dd className="mt-1 text-sm text-white">{formatUtcTimestamp(user.firstLoginAt)} UTC</dd>
          </div>
          <div>
            <dt className="text-xs text-[#867e8e]">Session expires</dt>
            <dd className="mt-1 text-sm text-white">{formatUtcTimestamp(session.expiresAt)} UTC</dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="local-mode-heading"
        className="rounded-xl border border-white/[0.08] bg-[#121318] p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="local-mode-heading" className="text-base font-medium text-white">
                Local Mode
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                  isLocalMode
                    ? 'border-[#22ff73]/30 bg-[#14201a] text-[#9ff7be]'
                    : 'border-white/[0.1] bg-[#1a1b22] text-[#949ba4]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    isLocalMode ? 'bg-[#22ff73]' : 'bg-[#80848e]'
                  }`}
                />
                <span>{isLocalMode ? 'Enabled (Browser IP)' : 'Off (Server Mode)'}</span>
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#867e8e]">
              Enabled by default. Sends Discord token checks, quest lookups, enrollments, and video
              progress directly from your browser using your own IP address so region-specific
              quests appear. Only play-quest heartbeats use an Electron desktop-header relay (with
              your browser locale, timezone, and session ID) because browsers cannot set desktop
              User-Agent headers.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isLocalMode}
            aria-labelledby="local-mode-heading"
            onClick={handleToggleLocalMode}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b39aff] active:scale-[0.98] ${
              isLocalMode ? 'border-[#22ff73]/50 bg-[#23a55a]' : 'border-white/[0.14] bg-[#24262f]'
            }`}
          >
            <span className="sr-only">
              {isLocalMode ? 'Disable Local Mode' : 'Enable Local Mode'}
            </span>
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                isLocalMode ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <dl className="mt-5 grid gap-4 border-t border-white/[0.07] pt-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#867e8e]">Where Discord requests run</dt>
            <dd className="mt-1 text-[#e4e0ed]">
              {isLocalMode
                ? 'Directly from this browser tab using your own network IP'
                : 'Through the Discord-Utils backend server'}
            </dd>
          </div>
          <div>
            <dt className="text-[#867e8e]">How account tokens are handled</dt>
            <dd className="mt-1 text-[#e4e0ed]">
              {isLocalMode
                ? 'Encrypted at rest, held only in tab memory (never localStorage), and cleared on logout or mode switch'
                : 'Encrypted at rest on the backend and never sent to your browser'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-white/[0.08] bg-[#121318] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-medium text-white">Current session</h2>
            <p className="text-xs text-[#867e8e]">
              Signing out ends this browser session while keeping your Discord account untouched.
            </p>
          </div>

          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => void logout()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/15 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
          >
            <LogOutGlyph className="h-4 w-4" />
            <span>{isLoggingOut ? 'Logging out...' : 'Log out'}</span>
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
