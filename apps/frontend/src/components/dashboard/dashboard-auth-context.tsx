'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type {
  AddConnectedAccountResponse,
  AppLanguage,
  AuthMeResponse,
  AuthSessionSummary,
  AuthUser,
  ConnectedAccount,
  DiscordAccountProfile,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { getSavedBrowserLanguage, writeStoredLanguage } from '@/i18n/language-storage';
import { localizePath } from '@/i18n/paths';
import {
  activateConnectedAccount,
  deactivateConnectedAccount,
  fetchConnectedAccounts,
  fetchCurrentUser,
  logoutCurrentSession,
  removeConnectedAccount,
  updateUserLanguagePreference,
} from '@/lib/api-client';
import { connectAccountWithBrowserVerification } from '@/lib/connect-account-token';
import { clearCompletedQuestsForAccount } from '@/lib/completed-quests-store';
import {
  clearAllCachedDiscordBadges,
  clearCachedDiscordBadgesForAccount,
} from '@/lib/discord-badges-store';
import { getClientExecutionModeSnapshot } from '@/lib/execution-mode-storage';
import { clearAllCachedLocalTokens, clearCachedLocalToken } from '@/lib/local-token-store';
import {
  cancelAllActiveQuestCompletions,
  cancelQuestCompletionsForAccount,
} from '@/lib/quest-completion-store';
import { clearCachedLiveQuests } from '@/lib/quests-storage';

const PROFILE_REFRESH_COOLDOWN_MS = 15_000;

export type DashboardAuthStatus =
  | { status: 'loading' }
  | { status: 'ready'; data: AuthMeResponse }
  | { status: 'error'; message: string };

interface DashboardAuthContextValue {
  user: AuthUser;
  session: AuthSessionSummary;
  isLoggingOut: boolean;
  logoutError: string | null;
  logout: () => Promise<void>;
  clearLogoutError: () => void;
  refreshProfile: () => Promise<void>;
  updatePreferredLanguageInState: (language: AppLanguage) => void;
  connectedAccounts: readonly ConnectedAccount[];
  activeConnectedAccount: ConnectedAccount | null;
  isLoadingAccounts: boolean;
  isMutatingAccount: boolean;
  addAccountModalOpen: boolean;
  openAddAccountModal: () => void;
  closeAddAccountModal: () => void;
  addAccountByToken: (token: string) => Promise<ConnectedAccount>;
  applyConnectedAccountResult: (result: AddConnectedAccountResponse) => void;
  switchConnectedAccount: (accountId: string) => Promise<void>;
  clearActiveConnectedAccount: () => Promise<void>;
  disconnectAccount: (accountId: string) => Promise<void>;
}

const DashboardAuthContext = createContext<DashboardAuthContextValue | null>(null);

export function useDashboardSessionLoader() {
  const { t } = useT('dashboard');
  const language = useAppLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<DashboardAuthStatus>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);
  const lastRefreshAttemptRef = useRef(0);
  const hasSyncedInitialLanguageRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    void fetchCurrentUser(controller.signal)
      .then((result) => {
        if (result) {
          setState({ status: 'ready', data: result });
        } else {
          router.replace(localizePath('/login', language));
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setState({
          status: 'error',
          message: t('shell.backendUnreachable'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [language, reloadKey, router, t]);

  // Synchronize database preferredLanguage with browser preference on first load.
  useEffect(() => {
    if (state.status !== 'ready' || hasSyncedInitialLanguageRef.current) {
      return;
    }
    hasSyncedInitialLanguageRef.current = true;

    const dbLang = state.data.user.preferredLanguage;
    const browserLang = getSavedBrowserLanguage();

    if (dbLang && !browserLang && dbLang !== language) {
      writeStoredLanguage(dbLang);
      const search = window.location.search;
      const hash = window.location.hash;
      router.replace(localizePath(`${pathname || '/dashboard'}${search}${hash}`, dbLang));
      return;
    }

    if (!dbLang && browserLang) {
      void updateUserLanguagePreference(browserLang)
        .then((updated) => {
          if (!updated) {
            return;
          }
          setState((current) =>
            current.status === 'ready'
              ? {
                  status: 'ready',
                  data: {
                    ...current.data,
                    user: {
                      ...current.data.user,
                      preferredLanguage: updated.preferredLanguage,
                    },
                  },
                }
              : current,
          );
        })
        .catch(() => {
          // Ignore background sync failures.
        });
    }
  }, [language, pathname, router, state]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setReloadKey((current) => current + 1);
  }, []);

  const updatePreferredLanguageInState = useCallback((nextLanguage: AppLanguage) => {
    setState((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            data: {
              ...current.data,
              user: {
                ...current.data.user,
                preferredLanguage: nextLanguage,
              },
            },
          }
        : current,
    );
  }, []);

  const refreshProfile = useCallback(async () => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const now = Date.now();
    if (now - lastRefreshAttemptRef.current < PROFILE_REFRESH_COOLDOWN_MS) {
      return;
    }
    lastRefreshAttemptRef.current = now;

    const request = fetchCurrentUser({ refresh: true })
      .then((result) => {
        if (!result) {
          router.replace(localizePath('/login', language));
          return;
        }
        setState({ status: 'ready', data: result });
      })
      .catch(() => {
        // Keep the current session state if a background profile refresh fails.
      })
      .finally(() => {
        inFlightRefreshRef.current = null;
      });

    inFlightRefreshRef.current = request;
    return request;
  }, [language, router]);

  const logout = useCallback(async () => {
    setLogoutError(null);
    setIsLoggingOut(true);

    try {
      cancelAllActiveQuestCompletions();
      clearAllCachedLocalTokens();
      clearAllCachedDiscordBadges();
      await logoutCurrentSession();
      router.replace(localizePath('/login', language));
    } catch {
      setIsLoggingOut(false);
      setLogoutError(t('shell.logoutFailed'));
    }
  }, [language, router, t]);

  const clearLogoutError = useCallback(() => {
    setLogoutError(null);
  }, []);

  return {
    state,
    retry,
    refreshProfile,
    updatePreferredLanguageInState,
    logout,
    isLoggingOut,
    logoutError,
    clearLogoutError,
  };
}

interface DashboardAuthProviderProps {
  data: AuthMeResponse;
  isLoggingOut: boolean;
  logoutError: string | null;
  logout: () => Promise<void>;
  clearLogoutError: () => void;
  refreshProfile: () => Promise<void>;
  updatePreferredLanguageInState: (language: AppLanguage) => void;
  children: ReactNode;
}

export function DashboardAuthProvider({
  data,
  isLoggingOut,
  logoutError,
  logout,
  clearLogoutError,
  refreshProfile,
  updatePreferredLanguageInState,
  children,
}: DashboardAuthProviderProps) {
  const [connectedAccounts, setConnectedAccounts] = useState<ConnectedAccount[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);
  const [isMutatingAccount, setIsMutatingAccount] = useState(false);
  const [addAccountModalOpen, setAddAccountModalOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    void fetchConnectedAccounts(controller.signal)
      .then((result) => {
        setConnectedAccounts(result.accounts);
        setActiveAccountId(result.activeAccountId);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setConnectedAccounts([]);
        setActiveAccountId(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingAccounts(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [data.user.id]);

  const openAddAccountModal = useCallback(() => {
    setAddAccountModalOpen(true);
  }, []);

  const closeAddAccountModal = useCallback(() => {
    setAddAccountModalOpen(false);
  }, []);

  const knownProfilesRef = useRef<readonly DiscordAccountProfile[]>([]);

  const syncedConnectedAccounts = useMemo<readonly ConnectedAccount[]>(
    () =>
      connectedAccounts.map((account) =>
        account.discordId === data.user.discordId
          ? {
              ...account,
              username: data.user.username,
              globalName: data.user.globalName,
              displayName: data.user.displayName,
              avatar: data.user.avatar,
              avatarUrl: data.user.avatarUrl,
              banner: data.user.banner,
              accentColor: data.user.accentColor,
            }
          : account,
      ),
    [connectedAccounts, data.user],
  );

  useEffect(() => {
    const profiles: DiscordAccountProfile[] = [
      {
        id: data.user.discordId,
        username: data.user.username,
        global_name: data.user.globalName,
        avatar: data.user.avatar,
        banner: data.user.banner,
        accent_color: data.user.accentColor,
      },
      ...syncedConnectedAccounts
        .filter((account) => account.discordId !== data.user.discordId)
        .map((account) => ({
          id: account.discordId,
          username: account.username,
          global_name: account.globalName,
          avatar: account.avatar,
          banner: account.banner,
          accent_color: account.accentColor,
        })),
    ];
    knownProfilesRef.current = profiles;
  }, [data.user, syncedConnectedAccounts]);

  const addAccountByToken = useCallback(async (token: string): Promise<ConnectedAccount> => {
    setIsMutatingAccount(true);
    try {
      const mode = getClientExecutionModeSnapshot();
      const response = await connectAccountWithBrowserVerification(token, mode, {
        knownProfiles: knownProfilesRef.current,
      });

      setConnectedAccounts(response.accounts);
      setActiveAccountId(response.activeAccountId);
      return response.account;
    } finally {
      setIsMutatingAccount(false);
    }
  }, []);

  const applyConnectedAccountResult = useCallback((result: AddConnectedAccountResponse) => {
    setConnectedAccounts(result.accounts);
    setActiveAccountId(result.activeAccountId);
  }, []);

  const switchConnectedAccount = useCallback(async (accountId: string): Promise<void> => {
    setIsMutatingAccount(true);
    try {
      const response = await activateConnectedAccount(accountId);
      setConnectedAccounts(response.accounts);
      setActiveAccountId(response.activeAccountId);
    } finally {
      setIsMutatingAccount(false);
    }
  }, []);

  const clearActiveConnectedAccount = useCallback(async (): Promise<void> => {
    setIsMutatingAccount(true);
    try {
      const response = await deactivateConnectedAccount();
      setConnectedAccounts(response.accounts);
      setActiveAccountId(response.activeAccountId);
    } finally {
      setIsMutatingAccount(false);
    }
  }, []);

  const disconnectAccount = useCallback(async (accountId: string): Promise<void> => {
    setIsMutatingAccount(true);
    try {
      cancelQuestCompletionsForAccount(accountId);
      clearCachedLocalToken(accountId);
      clearCachedDiscordBadgesForAccount(accountId);
      const response = await removeConnectedAccount(accountId);
      clearCachedLiveQuests(accountId);
      clearCompletedQuestsForAccount(accountId);
      setConnectedAccounts(response.accounts);
      setActiveAccountId(response.activeAccountId);
    } finally {
      setIsMutatingAccount(false);
    }
  }, []);

  const activeConnectedAccount = useMemo<ConnectedAccount | null>(() => {
    if (syncedConnectedAccounts.length === 0 || !activeAccountId) {
      return null;
    }
    return syncedConnectedAccounts.find((account) => account.id === activeAccountId) ?? null;
  }, [syncedConnectedAccounts, activeAccountId]);

  const value = useMemo<DashboardAuthContextValue>(
    () => ({
      user: data.user,
      session: data.session,
      isLoggingOut,
      logoutError,
      logout,
      clearLogoutError,
      refreshProfile,
      updatePreferredLanguageInState,
      connectedAccounts: syncedConnectedAccounts,
      activeConnectedAccount,
      isLoadingAccounts,
      isMutatingAccount,
      addAccountModalOpen,
      openAddAccountModal,
      closeAddAccountModal,
      addAccountByToken,
      applyConnectedAccountResult,
      switchConnectedAccount,
      clearActiveConnectedAccount,
      disconnectAccount,
    }),
    [
      data.user,
      data.session,
      isLoggingOut,
      logoutError,
      logout,
      clearLogoutError,
      refreshProfile,
      updatePreferredLanguageInState,
      syncedConnectedAccounts,
      activeConnectedAccount,
      isLoadingAccounts,
      isMutatingAccount,
      addAccountModalOpen,
      openAddAccountModal,
      closeAddAccountModal,
      addAccountByToken,
      applyConnectedAccountResult,
      switchConnectedAccount,
      clearActiveConnectedAccount,
      disconnectAccount,
    ],
  );

  return <DashboardAuthContext.Provider value={value}>{children}</DashboardAuthContext.Provider>;
}

export function useOptionalDashboardAuth(): DashboardAuthContextValue | null {
  return useContext(DashboardAuthContext);
}

export function useDashboardAuth(): DashboardAuthContextValue {
  const context = useContext(DashboardAuthContext);
  if (!context) {
    throw new Error('useDashboardAuth must be used inside DashboardAuthProvider.');
  }
  return context;
}
