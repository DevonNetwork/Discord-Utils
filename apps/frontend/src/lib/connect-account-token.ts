import type {
  AddConnectedAccountResponse,
  DiscordAccountProfile,
  QuestExecutionMode,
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

/**
 * Verifies a pasted Discord account token using the same client identity that
 * will later be used to call Discord:
 * - Local Mode: verify in the browser with the browser identity and cache the
 *   token only in memory.
 * - Server Mode: skip the duplicate browser verify call and let the backend
 *   verify once with the forwarded X-DU-Browser-Context header so all
 *   subsequent backend Discord requests reuse the same browser fingerprint.
 */
export async function connectAccountWithBrowserVerification(
  token: string,
  mode: QuestExecutionMode,
  options: { signal?: AbortSignal; deps?: Partial<ConnectAccountTokenDeps> } = {},
): Promise<AddConnectedAccountResponse> {
  const deps: ConnectAccountTokenDeps = { ...DEFAULT_DEPS, ...options.deps };

  let verifiedProfile: DiscordAccountProfile | undefined;
  if (mode === 'local') {
    verifiedProfile = await deps.verifyLocally(token, options.signal);
  }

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
