import type { AuthUser, ConnectedAccount } from '@discord-utils/shared';

export interface AccountSwitcherModel {
  /** The connected token account belonging to the signed-in website user, if linked. */
  mainConnectedAccount: ConnectedAccount | null;
  /** Connected token accounts belonging to Discord accounts other than the signed-in website user. */
  otherConnectedAccounts: readonly ConnectedAccount[];
  /** True when the signed-in website account is the currently selected account (either with its own token or with no active token). */
  isMainSelected: boolean;
  /** True when the active token account matches the signed-in website account. */
  isUsingMainAsActiveToken: boolean;
  /** True when an alt/different Discord account token is currently active. */
  isUsingDifferentTokenAccount: boolean;
  /** Total distinct accounts available in the switcher (always includes the main website account). */
  totalSwitchableCount: number;
}

export function buildAccountSwitcherModel(
  user: Pick<AuthUser, 'discordId'>,
  connectedAccounts: readonly ConnectedAccount[],
  activeConnectedAccount: ConnectedAccount | null,
): AccountSwitcherModel {
  const mainConnectedAccount =
    connectedAccounts.find((account) => account.discordId === user.discordId) ?? null;

  const otherConnectedAccounts = connectedAccounts.filter(
    (account) => account.discordId !== user.discordId,
  );

  const isUsingMainAsActiveToken = Boolean(
    activeConnectedAccount && activeConnectedAccount.discordId === user.discordId,
  );

  const isUsingDifferentTokenAccount = Boolean(
    activeConnectedAccount && activeConnectedAccount.discordId !== user.discordId,
  );

  const isMainSelected = activeConnectedAccount === null || isUsingMainAsActiveToken;

  return {
    mainConnectedAccount,
    otherConnectedAccounts,
    isMainSelected,
    isUsingMainAsActiveToken,
    isUsingDifferentTokenAccount,
    totalSwitchableCount: 1 + otherConnectedAccounts.length,
  };
}
