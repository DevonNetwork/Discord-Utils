'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { buildDiscordBannerUrl, formatDiscordAccentColor } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import {
  AddAccountGlyph,
  CheckGlyph,
  ChevronLeftGlyph,
  ChevronRightGlyph,
  ChevronsVerticalGlyph,
  CloseCrossGlyph,
  CopyGlyph,
  LogOutGlyph,
  SwitchAccountGlyph,
} from '@/components/icons/nav-icons';
import { buildAccountSwitcherModel } from './account-switcher-model';
import { useDashboardAuth } from './dashboard-auth-context';
import { UserAvatar } from './user-avatar';

interface ProfileMenuProps {
  collapsed?: boolean;
}

export function ProfileMenu({ collapsed = false }: ProfileMenuProps) {
  const { t } = useT('dashboard');
  const {
    user,
    logout,
    isLoggingOut,
    logoutError,
    clearLogoutError,
    refreshProfile,
    connectedAccounts,
    activeConnectedAccount,
    isMutatingAccount,
    openAddAccountModal,
    switchConnectedAccount,
    clearActiveConnectedAccount,
    disconnectAccount,
  } = useDashboardAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [menuView, setMenuView] = useState<'profile' | 'accounts'>('profile');
  const [accountActionError, setAccountActionError] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState(false);
  const [failedBannerUrl, setFailedBannerUrl] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const logoutButtonRef = useRef<HTMLButtonElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuId = useId();

  const switcher = useMemo(
    () => buildAccountSwitcherModel(user, connectedAccounts, activeConnectedAccount),
    [user, connectedAccounts, activeConnectedAccount],
  );

  const displayedAccount = activeConnectedAccount ?? user;
  const hasLiveToken = activeConnectedAccount !== null;
  const bannerUrl = buildDiscordBannerUrl(displayedAccount.discordId, displayedAccount.banner);
  const showBannerImage = Boolean(bannerUrl && failedBannerUrl !== bannerUrl);
  const accentHex = formatDiscordAccentColor(displayedAccount.accentColor);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setMenuView('profile');
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (menuView === 'accounts') {
          setMenuView('profile');
          return;
        }
        setIsOpen(false);
        setMenuView('profile');
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, menuView]);

  const handleToggle = () => {
    if (!isOpen) {
      clearLogoutError();
      setAccountActionError(null);
      setMenuView('profile');
    } else {
      setMenuView('profile');
    }
    setIsOpen((current) => !current);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        clearLogoutError();
        setAccountActionError(null);
        setMenuView('profile');
        setIsOpen(true);
        requestAnimationFrame(() => {
          logoutButtonRef.current?.focus();
        });
      } else {
        logoutButtonRef.current?.focus();
      }
    }
  };

  const handleOpenAddAccount = () => {
    setIsOpen(false);
    setMenuView('profile');
    setAccountActionError(null);
    openAddAccountModal();
  };

  const handleCopyUserId = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(displayedAccount.discordId);
      setCopiedUserId(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedUserId(false);
      }, 1800);
    } catch {
      setAccountActionError(t('profileMenu.errors.copyUserId'));
    }
  };

  const handleSelectMainAccount = async () => {
    setAccountActionError(null);
    try {
      if (switcher.mainConnectedAccount) {
        if (activeConnectedAccount?.id !== switcher.mainConnectedAccount.id) {
          await switchConnectedAccount(switcher.mainConnectedAccount.id);
        }
      } else if (activeConnectedAccount) {
        await clearActiveConnectedAccount();
      }
      setIsOpen(false);
      setMenuView('profile');
    } catch {
      setAccountActionError(t('profileMenu.errors.switchMain'));
    }
  };

  const handleSelectConnectedAccount = async (accountId: string) => {
    setAccountActionError(null);
    try {
      await switchConnectedAccount(accountId);
      setIsOpen(false);
      setMenuView('profile');
    } catch {
      setAccountActionError(t('profileMenu.errors.switchAccount'));
    }
  };

  const handleRemoveConnectedAccount = async (accountId: string) => {
    setAccountActionError(null);
    try {
      await disconnectAccount(accountId);
    } catch {
      setAccountActionError(t('profileMenu.errors.removeAccount'));
    }
  };

  const summaryTitle = switcher.isUsingDifferentTokenAccount
    ? `${displayedAccount.displayName} (@${displayedAccount.username}) · ${t('profileMenu.signedInAs', { username: user.username })}`
    : `${displayedAccount.displayName} (@${displayedAccount.username})`;

  const popoverPositionClass = collapsed
    ? 'bottom-0 start-full ms-3 w-[300px] origin-bottom-left rtl:origin-bottom-right'
    : 'bottom-full inset-x-0 mb-2 min-w-[292px] origin-bottom';

  return (
    <div ref={containerRef} className="relative">
      {isOpen ? (
        <div
          id={menuId}
          role="menu"
          aria-label={t('profileMenu.accountMenu')}
          className={`du-popover-in absolute z-50 overflow-hidden rounded-2xl bg-[#181920] shadow-[0_20px_56px_rgba(0,0,0,0.72)] ${popoverPositionClass}`}
        >
          {menuView === 'profile' ? (
            <div>
              <div
                className="relative h-[68px] w-full overflow-hidden"
                style={{
                  background: accentHex
                    ? accentHex
                    : 'linear-gradient(135deg, #2d3142 0%, #232533 60%, #1b1d28 100%)',
                }}
              >
                {showBannerImage && bannerUrl ? (
                  <Image
                    src={bannerUrl}
                    alt=""
                    fill
                    unoptimized
                    onError={() => {
                      setFailedBannerUrl(bannerUrl);
                      if (displayedAccount.discordId === user.discordId) {
                        void refreshProfile();
                      }
                    }}
                    className="object-cover"
                  />
                ) : null}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 to-transparent"
                />
              </div>

              <div className="px-4 pb-3.5">
                <div className="-mt-8 flex items-end justify-between">
                  <span className="relative inline-flex rounded-full bg-[#181920] ring-[4px] ring-[#181920]">
                    <UserAvatar user={displayedAccount} size={60} />
                    <span
                      aria-hidden="true"
                      title={
                        hasLiveToken
                          ? t('profileMenu.tokenActive')
                          : t('profileMenu.websiteSession')
                      }
                      className={`absolute end-0 bottom-0 h-4 w-4 rounded-full ring-[3px] ring-[#181920] ${
                        hasLiveToken ? 'bg-[#23a55a]' : 'bg-[#80848e]'
                      }`}
                    />
                  </span>
                </div>

                <div className="mt-2.5 min-w-0">
                  <p className="truncate text-[17px] font-semibold leading-snug tracking-[-0.015em] text-white">
                    {displayedAccount.displayName}
                  </p>
                  <p
                    dir="ltr"
                    className="truncate text-start text-[13px] leading-snug text-[#b5bac1]"
                  >
                    @{displayedAccount.username}
                  </p>
                  {switcher.isUsingDifferentTokenAccount ? (
                    <p className="mt-1 truncate text-[11.5px] leading-snug text-[#80848e]">
                      {t('profileMenu.signedInOnWebAs', { username: user.username })}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2 px-3 pb-3">
                <div className="space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountActionError(null);
                      setMenuView('accounts');
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-start text-[13.5px] font-medium text-[#dbdee1] transition-colors duration-150 hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <SwitchAccountGlyph className="h-[18px] w-[18px] shrink-0 text-[#b5bac1]" />
                      <span className="truncate">{t('profileMenu.switchAccounts')}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[#80848e]">
                      {switcher.totalSwitchableCount > 1 ? (
                        <span className="text-[12px] tabular-nums">
                          {switcher.totalSwitchableCount}
                        </span>
                      ) : null}
                      <ChevronRightGlyph className="h-4 w-4 rtl:rotate-180" />
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleCopyUserId()}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-start text-[13.5px] font-medium text-[#dbdee1] transition-colors duration-150 hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {copiedUserId ? (
                        <CheckGlyph className="h-[18px] w-[18px] shrink-0 text-[#23a55a]" />
                      ) : (
                        <CopyGlyph className="h-[18px] w-[18px] shrink-0 text-[#b5bac1]" />
                      )}
                      <span className="truncate">
                        {copiedUserId ? t('profileMenu.copiedUserId') : t('profileMenu.copyUserId')}
                      </span>
                    </span>
                  </button>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenAddAccount}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-start text-[13.5px] font-medium text-[#dbdee1] transition-colors duration-150 hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
                  >
                    <AddAccountGlyph className="h-[18px] w-[18px] shrink-0 text-[#b5bac1]" />
                    <span className="truncate">{t('profileMenu.addAccount')}</span>
                  </button>

                  <button
                    ref={logoutButtonRef}
                    type="button"
                    role="menuitem"
                    disabled={isLoggingOut}
                    onClick={() => void logout()}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-start text-[13.5px] font-medium text-[#f23f43] transition-colors duration-150 hover:bg-[#f23f43]/10 active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
                  >
                    <LogOutGlyph className="h-[18px] w-[18px] shrink-0 rtl:scale-x-[-1]" />
                    <span className="truncate">
                      {isLoggingOut ? t('profileMenu.loggingOut') : t('profileMenu.logOut')}
                    </span>
                  </button>
                </div>

                {accountActionError || logoutError ? (
                  <p
                    role="alert"
                    className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11.5px] leading-snug text-rose-200"
                  >
                    {accountActionError ?? logoutError}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-1.5 px-2.5 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setAccountActionError(null);
                    setMenuView('profile');
                  }}
                  aria-label={t('profileMenu.backToProfile')}
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#b5bac1] transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <ChevronLeftGlyph className="h-4 w-4 rtl:rotate-180" />
                </button>
                <p className="text-[14px] font-semibold text-white">
                  {t('profileMenu.switchAccounts')}
                </p>
              </div>

              <div className="max-h-[260px] space-y-1 overflow-y-auto p-2">
                <div
                  className={`group/row flex items-center gap-1.5 rounded-lg pe-1.5 transition-colors ${
                    switcher.isMainSelected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isMutatingAccount}
                    onClick={() => void handleSelectMainAccount()}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-2 py-2 text-start disabled:opacity-60"
                  >
                    <span className="relative inline-flex shrink-0">
                      <UserAvatar user={user} size={32} />
                      <span
                        aria-hidden="true"
                        className={`absolute end-0 bottom-0 h-2.5 w-2.5 rounded-full ring-2 ring-[#181920] ${
                          switcher.mainConnectedAccount ? 'bg-[#23a55a]' : 'bg-[#80848e]'
                        }`}
                      />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium leading-tight text-white">
                        {user.displayName}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] leading-tight text-[#949ba4]">
                        <span dir="ltr">@{user.username}</span>
                        {switcher.mainConnectedAccount ? '' : t('profileMenu.webSessionSuffix')}
                      </span>
                    </span>

                    {switcher.isMainSelected ? (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5865f2] text-white">
                        <CheckGlyph className="h-3 w-3" />
                      </span>
                    ) : null}
                  </button>

                  {switcher.mainConnectedAccount ? (
                    <button
                      type="button"
                      disabled={isMutatingAccount}
                      onClick={() => {
                        if (switcher.mainConnectedAccount) {
                          void handleRemoveConnectedAccount(switcher.mainConnectedAccount.id);
                        }
                      }}
                      aria-label={t('profileMenu.removeSavedTokenAria', { name: user.displayName })}
                      title={t('profileMenu.removeSavedToken')}
                      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#80848e] opacity-70 transition-colors hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100 group-hover/row:opacity-100 disabled:opacity-50"
                    >
                      <CloseCrossGlyph className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>

                {switcher.otherConnectedAccounts.map((account) => {
                  const isActive = activeConnectedAccount?.id === account.id;
                  return (
                    <div
                      key={account.id}
                      className={`group/row flex items-center gap-1.5 rounded-lg pe-1.5 transition-colors ${
                        isActive ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isMutatingAccount}
                        onClick={() => void handleSelectConnectedAccount(account.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-2 py-2 text-start disabled:opacity-60"
                      >
                        <span className="relative inline-flex shrink-0">
                          <UserAvatar user={account} size={32} />
                          <span
                            aria-hidden="true"
                            className="absolute end-0 bottom-0 h-2.5 w-2.5 rounded-full bg-[#23a55a] ring-2 ring-[#181920]"
                          />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium leading-tight text-white">
                            {account.displayName}
                          </span>
                          <span
                            dir="ltr"
                            className="mt-0.5 block truncate text-start text-[11.5px] leading-tight text-[#949ba4]"
                          >
                            @{account.username}
                          </span>
                        </span>

                        {isActive ? (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5865f2] text-white">
                            <CheckGlyph className="h-3 w-3" />
                          </span>
                        ) : null}
                      </button>

                      <button
                        type="button"
                        disabled={isMutatingAccount}
                        onClick={() => void handleRemoveConnectedAccount(account.id)}
                        aria-label={t('profileMenu.removeAccountAria', {
                          name: account.displayName,
                        })}
                        title={t('profileMenu.removeAccount')}
                        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#80848e] opacity-70 transition-colors hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100 group-hover/row:opacity-100 disabled:opacity-50"
                      >
                        <CloseCrossGlyph className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {accountActionError ? (
                <p
                  role="alert"
                  className="mx-2 mb-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11.5px] leading-snug text-rose-200"
                >
                  {accountActionError}
                </p>
              ) : null}

              <div className="p-2">
                <button
                  type="button"
                  onClick={handleOpenAddAccount}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
                >
                  <AddAccountGlyph className="h-[17px] w-[17px] shrink-0 text-[#b5bac1]" />
                  <span>{t('profileMenu.addAccount')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-label={
          collapsed
            ? t('profileMenu.collapsedAccountMenu', { summary: summaryTitle })
            : t('profileMenu.openAccountMenu')
        }
        title={summaryTitle}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
        className={`group flex w-full cursor-pointer items-center overflow-hidden rounded-xl text-start transition-colors duration-150 active:scale-[0.985] ${
          isOpen ? 'bg-[#22232c]' : 'bg-[#1a1b22] hover:bg-[#20212a]'
        } py-1.5 ps-1.5 pe-2`}
      >
        <span className="relative inline-flex shrink-0">
          <UserAvatar user={displayedAccount} size={34} />
          <span
            aria-hidden="true"
            className={`absolute end-0 bottom-0 h-2.5 w-2.5 rounded-full ring-2 transition-colors duration-150 ${
              isOpen ? 'ring-[#22232c]' : 'ring-[#1a1b22] group-hover:ring-[#20212a]'
            } ${hasLiveToken ? 'bg-[#23a55a]' : 'bg-[#80848e]'}`}
          />
        </span>

        <span
          className={`grid min-w-0 flex-1 items-center transition-[grid-template-columns,opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            collapsed
              ? 'pointer-events-none -translate-x-1.5 grid-cols-[0fr] opacity-0 rtl:translate-x-1.5'
              : 'translate-x-0 grid-cols-[1fr] opacity-100 delay-[35ms]'
          }`}
        >
          <span className="flex min-w-0 items-center justify-between gap-2 overflow-hidden ps-2.5">
            <span className="min-w-0 flex-1 text-start">
              <span className="block truncate text-[13.5px] font-semibold leading-tight text-white">
                {displayedAccount.displayName}
              </span>
              <span
                dir="ltr"
                className="mt-0.5 block truncate text-start text-[11.5px] leading-tight text-[#949ba4]"
              >
                @{displayedAccount.username}
              </span>
            </span>
            <ChevronsVerticalGlyph
              className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                isOpen ? 'text-white' : 'text-[#80848e] group-hover:text-[#dbdee1]'
              }`}
            />
          </span>
        </span>
      </button>
    </div>
  );
}
