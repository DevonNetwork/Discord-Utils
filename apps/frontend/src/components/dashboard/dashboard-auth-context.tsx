'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import type {
  AddConnectedAccountResponse,
  AuthMeResponse,
  AuthSessionSummary,
  AuthUser,
  ConnectedAccount,
} from '@discord-utils/shared';
import {
  activateConnectedAccount,
  addConnectedAccount,
  deactivateConnectedAccount,
  fetchConnectedAccounts,
  fetchCurrentUser,
  logoutCurrentSession,
  removeConnectedAccount,
} from '@/lib/api-client';
import { verifyTokenLocally } from '@/lib/discord-local-client';
import { getClientExecutionModeSnapshot } from '@/lib/execution-mode-storage';
import {
  clearAllCachedLocalTokens,
  clearCachedLocalToken,
  setCachedLocalToken,
} from '@/lib/local-token-store';
import {
  cancelAllActiveQuestCompletions,
  cancelQuestCompletionsForAccount,
} from '@/lib/quest-completion-store';
import { clearCachedLiveQuests } from '@/lib/quests-storage';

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
  const router = useRouter();
  const [state, setState] = useState<DashboardAuthStatus>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    void fetchCurrentUser(controller.signal)
      .then((result) => {
        if (!result) {
          router.replace('/login');
          return;
        }
        setState({ status: 'ready', data: result });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setState({
          status: 'error',
          message:
            'Could not connect to the backend service to verify your session. Make sure the API server is running and try again.',
        });
      });

    return () => {
      controller.abort();
    };
  }, [reloadKey, router]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setReloadKey((current) => current + 1);
  }, []);

  const logout = useCallback(async () => {
    setLogoutError(null);
    setIsLoggingOut(true);

    try {
      cancelAllActiveQuestCompletions();
      clearAllCachedLocalTokens();
      await logoutCurrentSession();
      router.replace('/login');
    } catch {
      setIsLoggingOut(false);
      setLogoutError('Could not complete sign out. Please try again.');
    }
  }, [router]);

  const clearLogoutError = useCallback(() => {
    setLogoutError(null);
  }, []);

  return {
    state,
    retry,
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
  children: ReactNode;
}

export function DashboardAuthProvider({
  data,
  isLoggingOut,
  logoutError,
  logout,
  clearLogoutError,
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

  const addAccountByToken = useCallback(async (token: string): Promise<ConnectedAccount> => {
    setIsMutatingAccount(true);
    try {
      const mode = getClientExecutionModeSnapshot();
      const response =
        mode === 'local'
          ? await addConnectedAccount(token, {
              verifiedProfile: await verifyTokenLocally(token),
            })
          : await addConnectedAccount(token);

      if (mode === 'local') {
        setCachedLocalToken(
          {
            id: response.account.id,
            discordId: response.account.discordId,
            username: response.account.username,
            globalName: response.account.globalName,
            displayName: response.account.displayName,
            avatar: response.account.avatar,
            avatarUrl: response.account.avatarUrl,
          },
          token,
        );
      }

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
      const response = await removeConnectedAccount(accountId);
      clearCachedLiveQuests(accountId);
      setConnectedAccounts(response.accounts);
      setActiveAccountId(response.activeAccountId);
    } finally {
      setIsMutatingAccount(false);
    }
  }, []);

  const activeConnectedAccount = useMemo<ConnectedAccount | null>(() => {
    if (connectedAccounts.length === 0 || !activeAccountId) {
      return null;
    }
    return connectedAccounts.find((account) => account.id === activeAccountId) ?? null;
  }, [connectedAccounts, activeAccountId]);

  const value = useMemo<DashboardAuthContextValue>(
    () => ({
      user: data.user,
      session: data.session,
      isLoggingOut,
      logoutError,
      logout,
      clearLogoutError,
      connectedAccounts,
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
      connectedAccounts,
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

export function useDashboardAuth(): DashboardAuthContextValue {
  const context = useContext(DashboardAuthContext);
  if (!context) {
    throw new Error('useDashboardAuth must be used inside DashboardAuthProvider.');
  }
  return context;
}
