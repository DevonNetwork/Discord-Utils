import {
  extractDiscordUserIdFromToken,
  type AddConnectedAccountResponse,
  type DiscordAccountProfile,
  type QuestExecutionMode,
} from '@discord-utils/shared';
import { addConnectedAccount, type AddConnectedAccountOptions } from '@/lib/api-client';
import { verifyTokenLocally } from '@/lib/discord-local-client';
import { setCachedLocalToken } from '@/lib/local-token-store';

export interface ConnectAccountTokenDeps {
  verifyLocally: (token: string, signal?: AbortSignal) => Promise<DiscordAccountProfile>;
  saveAccount: (
    token: string,
    options?: AddConnectedAccountOptions,
  ) => Promise<AddConnectedAccountResponse>;
  cacheLocalToken: typeof setCachedLocalToken;
}

const DEFAULT_DEPS: ConnectAccountTokenDeps = {
  verifyLocally: verifyTokenLocally,
  saveAccount: addConnectedAccount,
  cacheLocalToken: setCachedLocalToken,
};

function findMatchingKnownProfile(
  token: string,
  knownProfiles?: readonly DiscordAccountProfile[],
): DiscordAccountProfile | undefined {
  if (!knownProfiles || knownProfiles.length === 0) {
    return undefined;
  }

  const embeddedUserId = extractDiscordUserIdFromToken(token);
  if (!embeddedUserId) {
    return undefined;
  }

  return knownProfiles.find((profile) => profile.id === embeddedUserId);
}

/**
 * Verifies a pasted Discord account token directly from the user's browser
 * using the user's own IP (in both Local Mode and Server Mode) before asking
 * the backend to encrypt and persist the account.
 *
 * When the token's embedded Snowflake ID matches an already-known profile
 * (such as the signed-in OAuth user or an existing connected account), that
 * profile is reused directly so no eager `GET /users/@me` probe is sent to
 * Discord on paste.
 *
 * Browser verification errors (including network errors and timeouts) are
 * always surfaced to the user rather than falling back to backend verification
 * from the server IP.
 */
export async function connectAccountWithBrowserVerification(
  token: string,
  mode: QuestExecutionMode,
  options: {
    signal?: AbortSignal;
    knownProfiles?: readonly DiscordAccountProfile[];
    deps?: Partial<ConnectAccountTokenDeps>;
  } = {},
): Promise<AddConnectedAccountResponse> {
  const deps: ConnectAccountTokenDeps = { ...DEFAULT_DEPS, ...options.deps };

  const verifiedProfile =
    findMatchingKnownProfile(token, options.knownProfiles) ??
    (await deps.verifyLocally(token, options.signal));

  const response = await deps.saveAccount(token, {
    signal: options.signal,
    verifiedProfile,
  });

  if (mode === 'local') {
    deps.cacheLocalToken(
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

  return response;
}
