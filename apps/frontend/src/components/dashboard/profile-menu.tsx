'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AddAccountGlyph,
  CheckGlyph,
  ChevronsVerticalGlyph,
  CloseCrossGlyph,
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
  const {
    user,
    logout,
    isLoggingOut,
    logoutError,
    clearLogoutError,
    connectedAccounts,
    activeConnectedAccount,
    isMutatingAccount,
    openAddAccountModal,
    switchConnectedAccount,
    clearActiveConnectedAccount,
    disconnectAccount,
  } = useDashboardAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [switcherExpanded, setSwitcherExpanded] = useState(false);
  const [accountActionError, setAccountActionError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const logoutButtonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const switcher = useMemo(
    () => buildAccountSwitcherModel(user, connectedAccounts, activeConnectedAccount),
    [user, connectedAccounts, activeConnectedAccount],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setSwitcherExpanded(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        setSwitcherExpanded(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (!isOpen) {
      clearLogoutError();
      setAccountActionError(null);
    } else {
      setSwitcherExpanded(false);
    }
    setIsOpen((current) => !current);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        clearLogoutError();
        setAccountActionError(null);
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
    setSwitcherExpanded(false);
    setAccountActionError(null);
    openAddAccountModal();
  };

  const handleSwitchAccountClick = () => {
    setAccountActionError(null);
    setSwitcherExpanded((current) => !current);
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
      setSwitcherExpanded(false);
    } catch {
      setAccountActionError('Could not switch back to your main account right now. Try again.');
    }
  };

  const handleSelectConnectedAccount = async (accountId: string) => {
    setAccountActionError(null);
    try {
      await switchConnectedAccount(accountId);
      setIsOpen(false);
      setSwitcherExpanded(false);
    } catch {
      setAccountActionError('Could not switch account right now. Try again.');
    }
  };

  const handleRemoveConnectedAccount = async (accountId: string) => {
    setAccountActionError(null);
    try {
      await disconnectAccount(accountId);
    } catch {
      setAccountActionError('Could not remove that account. Try again.');
    }
  };

  const collapsedSummaryTitle =
    switcher.isUsingDifferentTokenAccount && activeConnectedAccount
      ? `Signed in: ${user.displayName} (@${user.username}) · Using token: ${activeConnectedAccount.displayName} (@${activeConnectedAccount.username})`
      : switcher.isUsingMainAsActiveToken
        ? `Signed in: ${user.displayName} (@${user.username}) · Live token active`
        : `${user.displayName} (@${user.username})`;

  const popoverPositionClass = collapsed
    ? 'bottom-0 left-full ml-3 w-[340px] origin-bottom-left'
    : 'bottom-full left-0 right-0 mb-2 min-w-[304px] origin-bottom';

  return (
    <div ref={containerRef} className="relative">
      {isOpen ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Account menu"
          className={`du-popover-in absolute z-50 rounded-xl border border-white/[0.1] bg-[#191a22] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.62)] ${popoverPositionClass}`}
        >
          <div className="mb-1 border-b border-white/[0.07] px-2 py-2">
            {switcher.isUsingDifferentTokenAccount && activeConnectedAccount ? (
              <div className="grid grid-cols-2 divide-x divide-white/[0.08]">
                <div
                  title={`Signed in: ${user.displayName} (@${user.username})`}
                  className="flex min-w-0 items-center gap-2 pr-2.5"
                >
                  <UserAvatar user={user} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[9.5px] font-medium uppercase tracking-[0.06em] text-[#8f899d]">
                      Main
                    </p>
                    <p className="truncate text-[12px] font-medium leading-tight text-white">
                      {user.displayName}
                    </p>
                    <p className="truncate font-mono text-[10px] leading-tight text-[#867e8e]">
                      @{user.username}
                    </p>
                  </div>
                </div>

                <div
                  title={`Active token: ${activeConnectedAccount.displayName} (@${activeConnectedAccount.username})`}
                  className="flex min-w-0 items-center gap-2 pl-2.5"
                >
                  <span className="relative shrink-0">
                    <UserAvatar user={activeConnectedAccount} size={28} />
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-[#23a55a] ring-[1.5px] ring-[#191a22]"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[9.5px] font-medium uppercase tracking-[0.06em] text-[#4ade80]">
                      Active token
                    </p>
                    <p className="truncate text-[12px] font-medium leading-tight text-[#f0eef6]">
                      {activeConnectedAccount.displayName}
                    </p>
                    <p className="truncate font-mono text-[10px] leading-tight text-[#867e8e]">
                      @{activeConnectedAccount.username}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 px-0.5">
                <span className="relative shrink-0">
                  <UserAvatar user={user} size={32} />
                  {switcher.isUsingMainAsActiveToken ? (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-[#23a55a] ring-2 ring-[#191a22]"
                    />
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[13px] font-medium leading-tight text-white">
                      {user.displayName}
                    </p>
                    <span className="shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.04em] text-[#c7c2d6]">
                      Main
                    </span>
                    {switcher.isUsingMainAsActiveToken ? (
                      <span className="shrink-0 rounded bg-[#23a55a]/18 px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.04em] text-[#4ade80]">
                        Live
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[11px] leading-tight text-[#867e8e]">
                    @{user.username} · Website session
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-0.5 py-0.5">
            <button
              type="button"
              role="menuitem"
              aria-expanded={switcherExpanded}
              onClick={handleSwitchAccountClick}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#e4dde8] transition-colors duration-150 hover:bg-white/[0.06] hover:text-white active:scale-[0.99]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <SwitchAccountGlyph className="h-[17px] w-[17px] shrink-0 text-[#9c96aa]" />
                <span className="truncate">Switch account</span>
              </span>
              <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-[#b8b3c6] tabular-nums">
                {switcher.totalSwitchableCount}
              </span>
            </button>

            {switcherExpanded ? (
              <div className="mx-1 my-1 space-y-1 rounded-lg border border-white/[0.07] bg-[#13141b] p-1.5">
                <p className="px-2 pt-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#6d687a]">
                  Signed-in account
                </p>

                <div
                  className={`flex items-center gap-1.5 rounded-md pr-1 transition-colors ${
                    switcher.isMainSelected ? 'bg-[#5865f2]/18' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isMutatingAccount}
                    onClick={() => void handleSelectMainAccount()}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-1.5 text-left disabled:opacity-60"
                  >
                    <UserAvatar user={user} size={24} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-medium leading-tight text-white">
                          {user.displayName}
                        </span>
                        <span className="shrink-0 rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] text-[#c7c2d6]">
                          Main
                        </span>
                        {switcher.mainConnectedAccount ? (
                          <span className="shrink-0 rounded bg-[#23a55a]/18 px-1 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] text-[#4ade80]">
                            Token
                          </span>
                        ) : null}
                      </span>
                      <span className="block truncate font-mono text-[10.5px] leading-tight text-[#867e8e]">
                        @{user.username}
                        {switcher.mainConnectedAccount ? '' : ' · No token'}
                      </span>
                    </span>
                    {switcher.isMainSelected ? (
                      <CheckGlyph className="h-3.5 w-3.5 shrink-0 text-[#949cf7]" />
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
                      aria-label={`Remove saved token for ${user.displayName}`}
                      title="Remove saved token"
                      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[#7f7a8c] transition-colors hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
                    >
                      <CloseCrossGlyph className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>

                {switcher.otherConnectedAccounts.length > 0 ? (
                  <>
                    <div className="my-1 border-t border-white/[0.06]" />
                    <p className="px-2 pt-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#6d687a]">
                      Token accounts
                    </p>

                    {switcher.otherConnectedAccounts.map((account) => {
                      const isActive = activeConnectedAccount?.id === account.id;
                      return (
                        <div
                          key={account.id}
                          className={`flex items-center gap-1.5 rounded-md pr-1 transition-colors ${
                            isActive ? 'bg-[#5865f2]/18' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isMutatingAccount}
                            onClick={() => void handleSelectConnectedAccount(account.id)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-1.5 text-left disabled:opacity-60"
                          >
                            <UserAvatar user={account} size={24} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate text-[12px] font-medium leading-tight text-white">
                                  {account.displayName}
                                </span>
                                <span className="shrink-0 rounded bg-[#23a55a]/16 px-1 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] text-[#4ade80]">
                                  Token
                                </span>
                              </span>
                              <span className="block truncate font-mono text-[10.5px] leading-tight text-[#867e8e]">
                                @{account.username}
                              </span>
                            </span>
                            {isActive ? (
                              <CheckGlyph className="h-3.5 w-3.5 shrink-0 text-[#949cf7]" />
                            ) : null}
                          </button>

                          <button
                            type="button"
                            disabled={isMutatingAccount}
                            onClick={() => void handleRemoveConnectedAccount(account.id)}
                            aria-label={`Remove ${account.displayName}`}
                            title="Remove account"
                            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[#7f7a8c] transition-colors hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
                          >
                            <CloseCrossGlyph className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </>
                ) : (
                  <p className="px-2 py-1 text-[11px] leading-snug text-[#787384]">
                    Add another account by token below to switch between accounts.
                  </p>
                )}
              </div>
            ) : null}

            <button
              type="button"
              role="menuitem"
              onClick={handleOpenAddAccount}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#e4dde8] transition-colors duration-150 hover:bg-[#5865f2]/18 hover:text-white active:scale-[0.99]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <AddAccountGlyph className="h-[17px] w-[17px] shrink-0 text-[#949cf7]" />
                <span className="truncate">Add account</span>
              </span>
              <span className="shrink-0 rounded-md bg-[#5865f2]/20 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-[#c4c9ff]">
                Token
              </span>
            </button>
          </div>

          <div className="my-1 border-t border-white/[0.07]" />

          <button
            ref={logoutButtonRef}
            type="button"
            role="menuitem"
            disabled={isLoggingOut}
            onClick={() => void logout()}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#e4dde8] transition-colors duration-150 hover:bg-rose-500/12 hover:text-rose-200 active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
          >
            <LogOutGlyph className="h-[17px] w-[17px] shrink-0 text-rose-300/85" />
            <span className="truncate">{isLoggingOut ? 'Logging out...' : 'Log out'}</span>
          </button>

          {accountActionError || logoutError ? (
            <p
              role="alert"
              className="mt-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11.5px] leading-snug text-rose-200"
            >
              {accountActionError ?? logoutError}
            </p>
          ) : null}
        </div>
      ) : null}

      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-label={collapsed ? `${collapsedSummaryTitle} account menu` : 'Open account menu'}
        title={collapsed ? collapsedSummaryTitle : undefined}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
        className={`group flex w-full cursor-pointer items-center overflow-hidden rounded-xl border text-left transition-colors duration-150 active:scale-[0.985] ${
          isOpen
            ? 'border-white/[0.14] bg-[#21222c]'
            : 'border-white/[0.07] bg-[#1a1b22] hover:border-white/[0.12] hover:bg-[#20212a]'
        } ${
          !collapsed && switcher.isUsingDifferentTokenAccount && activeConnectedAccount
            ? 'gap-2 px-2 py-2'
            : 'py-2 pl-[5px] pr-2'
        }`}
      >
        {!collapsed && switcher.isUsingDifferentTokenAccount && activeConnectedAccount ? (
          <>
            <span
              title={`Main: ${user.displayName} (@${user.username})`}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <UserAvatar user={user} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-[9px] font-medium uppercase tracking-[0.06em] text-[#8f899d]">
                  Main
                </span>
                <span className="block truncate text-[12px] font-medium leading-tight text-white">
                  {user.displayName}
                </span>
                <span className="block truncate font-mono text-[10px] leading-tight text-[#867e8e]">
                  @{user.username}
                </span>
              </span>
            </span>

            <span aria-hidden="true" className="h-9 w-px shrink-0 bg-white/[0.08]" />

            <span
              title={`Using token: ${activeConnectedAccount.displayName} (@${activeConnectedAccount.username})`}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <span className="relative shrink-0">
                <UserAvatar user={activeConnectedAccount} size={28} />
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-[#23a55a] ring-[1.5px] ring-[#1a1b22]"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-[9px] font-medium uppercase tracking-[0.06em] text-[#4ade80]">
                  Using
                </span>
                <span className="block truncate text-[12px] font-medium leading-tight text-[#f0eef6]">
                  {activeConnectedAccount.displayName}
                </span>
                <span className="block truncate font-mono text-[10px] leading-tight text-[#867e8e]">
                  @{activeConnectedAccount.username}
                </span>
              </span>
            </span>

            <ChevronsVerticalGlyph
              className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                isOpen ? 'text-white' : 'text-[#736e7e] group-hover:text-[#c7c2d2]'
              }`}
            />
          </>
        ) : (
          <>
            <span className="relative shrink-0">
              <UserAvatar user={user} size={36} />
              {collapsed && switcher.isUsingDifferentTokenAccount && activeConnectedAccount ? (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -bottom-1 rounded-full bg-[#121318] p-[1.5px] ring-1 ring-[#23a55a]/70"
                >
                  <UserAvatar user={activeConnectedAccount} size={16} />
                </span>
              ) : switcher.isUsingMainAsActiveToken ? (
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-[#23a55a] ring-2 ring-[#1a1b22]"
                />
              ) : null}
            </span>

            <span
              className={`grid min-w-0 flex-1 items-center transition-[grid-template-columns,opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                collapsed
                  ? 'pointer-events-none -translate-x-1.5 grid-cols-[0fr] opacity-0'
                  : 'translate-x-0 grid-cols-[1fr] opacity-100 delay-[35ms]'
              }`}
            >
              <span className="flex min-w-0 items-center justify-between gap-2 overflow-hidden pl-2.5">
                <span className="min-w-0 flex-1 text-left">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[13.5px] font-medium leading-tight text-white">
                      {user.displayName}
                    </span>
                    <span className="shrink-0 rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.04em] text-[#b8b3c6]">
                      Main
                    </span>
                    {switcher.isUsingMainAsActiveToken ? (
                      <span className="shrink-0 rounded bg-[#23a55a]/16 px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.04em] text-[#4ade80]">
                        Live
                      </span>
                    ) : connectedAccounts.length > 0 ? (
                      <span className="shrink-0 rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9.5px] text-[#8f899d] tabular-nums">
                        {connectedAccounts.length} saved
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[11px] leading-tight text-[#867e8e]">
                    @{user.username}
                  </span>
                </span>
                <ChevronsVerticalGlyph
                  className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                    isOpen ? 'text-white' : 'text-[#736e7e] group-hover:text-[#c7c2d2]'
                  }`}
                />
              </span>
            </span>
          </>
        )}
      </button>
    </div>
  );
}
