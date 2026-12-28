import {
  AccountSessionsResponseSchema,
  AddConnectedAccountResponseSchema,
  ApiErrorSchema,
  AuthMeResponseSchema,
  CancelRemoteAuthResponseSchema,
  CompleteAchievementProxyResponseSchema,
  CustomRpcResponseSchema,
  ConnectedAccountsListResponseSchema,
  DISCORD_BROWSER_CONTEXT_HEADER,
  encodeDiscordBrowserClientContext,
  HealthResponseSchema,
  LiveQuestsResponseSchema,
  LocalAccountTokenResponseSchema,
  LogoutResponseSchema,
  MAX_SYNC_BADGE_QUEST_IDS,
  QuestCompletionResponseSchema,
  QuestWebhookSettingsSchema,
  QuestHeartbeatProxyResponseSchema,
  RemoteAuthSessionResponseSchema,
  RemoveConnectedAccountResponseSchema,
  RevokeSessionsResponseSchema,
  SaveBotTokenRequestSchema,
  SaveQuestWebhookRequestSchema,
  SaveSeenQuestsRequestSchema,
  SavedBotResponseSchema,
  SeenQuestsResponseSchema,
  SnowflakeIdSchema,
  SyncBadgesRequestSchema,
  UpdateLanguagePreferenceRequestSchema,
  UpdateLanguagePreferenceResponseSchema,
  UserBadgesResponseSchema,
  UserLookupResponseSchema,
  type AccountSessionsResponse,
  type AddConnectedAccountResponse,
  type AppLanguage,
  type AuthMeResponse,
  type CancelRemoteAuthResponse,
  type CompleteAchievementProxyRequest,
  type CompleteAchievementProxyResponse,
  type CustomRpcConfigInput,
  type CustomRpcResponse,
  type ConnectedAccountsListResponse,
  type DiscordAccountProfile,
  type HealthResponse,
  type LiveQuestsResponse,
  type LocalAccountTokenResponse,
  type LogoutResponse,
  type QuestCompletionResponse,
  type QuestHeartbeatProxyRequest,
  type QuestHeartbeatProxyResponse,
  type RemoteAuthSessionResponse,
  type RemoveConnectedAccountResponse,
  type RevokeSessionsResponse,
  type SavedBotResponse,
  type QuestMention,
  type QuestWebhookSettings,
  type SeenQuestsResponse,
  type SyncBadgesRequest,
  type UpdateLanguagePreferenceResponse,
  type UserBadgesResponse,
  type UserLookupResponse,
} from '@discord-utils/shared';
import { getLocalBrowserClientContext } from '@/lib/discord-local-client';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

export class ApiClientError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  return (configured && configured.length > 0 ? configured : DEFAULT_API_URL).replace(/\/+$/, '');
}

export function getDiscordLoginUrl(): string {
  return `${getApiBaseUrl()}/auth/discord`;
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const json: unknown = await response.json();
    const parsed = ApiErrorSchema.safeParse(json);
    if (parsed.success) {
      if (Array.isArray(parsed.data.message)) {
        return parsed.data.message[0] ?? fallback;
      }
      if (parsed.data.message.trim().length > 0) {
        return parsed.data.message;
      }
    }
  } catch {
    // Non-JSON error body; fall back to default message.
  }
  return fallback;
}

/**
 * Fetches and runtime-validates the NestJS backend health status.
 */
export async function fetchApiHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${getApiBaseUrl()}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      `API health check failed with status ${response.status}`,
      response.status,
    );
  }

  const json: unknown = await response.json();
  return HealthResponseSchema.parse(json);
}

export interface FetchCurrentUserOptions {
  signal?: AbortSignal;
  refresh?: boolean;
}

/**
 * Returns the currently signed-in user and active session, or null if not signed in (401).
 */
export async function fetchCurrentUser(
  signalOrOptions?: AbortSignal | FetchCurrentUserOptions,
): Promise<AuthMeResponse | null> {
  const options: FetchCurrentUserOptions =
    signalOrOptions && typeof (signalOrOptions as AbortSignal).aborted === 'boolean'
      ? { signal: signalOrOptions as AbortSignal }
      : ((signalOrOptions as FetchCurrentUserOptions | undefined) ?? {});

  const query = options.refresh ? '?refresh=true' : '';
  const response = await fetch(`${getApiBaseUrl()}/auth/me${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal: options.signal,
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to verify session (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return AuthMeResponseSchema.parse(json);
}

/**
 * Persists the user's preferred website language in MongoDB when signed in.
 * Returns null if the visitor is not authenticated (401).
 */
export async function updateUserLanguagePreference(
  language: AppLanguage,
  signal?: AbortSignal,
): Promise<UpdateLanguagePreferenceResponse | null> {
  const body = UpdateLanguagePreferenceRequestSchema.parse({ language });
  const response = await fetch(`${getApiBaseUrl()}/auth/language`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(body),
    signal,
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to save language preference (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return UpdateLanguagePreferenceResponseSchema.parse(json);
}

/**
 * Marks the active session as logged out on the backend and clears the session cookie.
 */
export async function logoutCurrentSession(signal?: AbortSignal): Promise<LogoutResponse> {
  const response = await fetch(`${getApiBaseUrl()}/auth/logout`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to sign out (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return LogoutResponseSchema.parse(json);
}

/**
 * Lists every open session on the signed-in account, flagging the one making the request.
 */
export async function fetchAccountSessions(signal?: AbortSignal): Promise<AccountSessionsResponse> {
  const response = await fetch(`${getApiBaseUrl()}/auth/sessions`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to load sessions (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return AccountSessionsResponseSchema.parse(json);
}

/**
 * Signs out one of the account's other sessions. The current session uses logoutCurrentSession.
 */
export async function revokeAccountSession(
  sessionId: string,
  signal?: AbortSignal,
): Promise<RevokeSessionsResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/auth/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
      signal,
    },
  );

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to sign out session (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return RevokeSessionsResponseSchema.parse(json);
}

/**
 * Signs out every session on the account except the one making the request.
 */
export async function revokeOtherAccountSessions(
  signal?: AbortSignal,
): Promise<RevokeSessionsResponse> {
  const response = await fetch(`${getApiBaseUrl()}/auth/sessions/revoke-others`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to sign out other sessions (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return RevokeSessionsResponseSchema.parse(json);
}

/**
 * Lists token-connected Discord accounts owned by the signed-in user.
 */
export async function fetchConnectedAccounts(
  signal?: AbortSignal,
): Promise<ConnectedAccountsListResponse> {
  const response = await fetch(`${getApiBaseUrl()}/accounts`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to load connected accounts (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return ConnectedAccountsListResponseSchema.parse(json);
}

export interface AddConnectedAccountOptions {
  signal?: AbortSignal;
  verifiedProfile?: DiscordAccountProfile;
}

/**
 * Verifies (or stores a browser-verified Local Mode profile for) a user-supplied
 * Discord account token on the backend and links the account.
 */
export async function addConnectedAccount(
  token: string,
  signalOrOptions?: AbortSignal | AddConnectedAccountOptions,
): Promise<AddConnectedAccountResponse> {
  const options: AddConnectedAccountOptions =
    signalOrOptions && typeof (signalOrOptions as AbortSignal).aborted === 'boolean'
      ? { signal: signalOrOptions as AbortSignal }
      : ((signalOrOptions as AddConnectedAccountOptions | undefined) ?? {});

  const body: { token: string; verifiedProfile?: DiscordAccountProfile } = { token };
  if (options.verifiedProfile) {
    body.verifiedProfile = options.verifiedProfile;
  }

  const browserContext = getLocalBrowserClientContext(token);
  const browserContextHeader = encodeDiscordBrowserClientContext({
    browser: browserContext.browser,
    browserVersion: browserContext.browserVersion,
    userAgent: browserContext.userAgent,
    os: browserContext.os,
    osVersion: browserContext.osVersion,
    locale: browserContext.locale,
    timezone: browserContext.timezone,
  });

  const response = await fetch(`${getApiBaseUrl()}/accounts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      [DISCORD_BROWSER_CONTEXT_HEADER]: browserContextHeader,
    },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to connect account (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return AddConnectedAccountResponseSchema.parse(json);
}

/**
 * Fetches the decrypted Discord token for a connected account into browser memory
 * strictly for Local Mode direct-to-Discord requests.
 */
export async function fetchLocalAccountToken(
  accountId: string,
  signal?: AbortSignal,
): Promise<LocalAccountTokenResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/accounts/${encodeURIComponent(accountId)}/local-token`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
      signal,
    },
  );

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to unlock account for Local Mode (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return LocalAccountTokenResponseSchema.parse(json);
}

/**
 * Starts a Discord Remote Auth v2 QR code session on the backend to link a Discord account.
 */
export async function startAccountQrSession(
  signal?: AbortSignal,
): Promise<RemoteAuthSessionResponse> {
  const response = await fetch(`${getApiBaseUrl()}/accounts/qr`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to start QR login session (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return RemoteAuthSessionResponseSchema.parse(json);
}

/**
 * Polls the current state of an active QR code account-linking session.
 */
export async function fetchAccountQrSession(
  sessionId: string,
  signal?: AbortSignal,
): Promise<RemoteAuthSessionResponse> {
  const response = await fetch(`${getApiBaseUrl()}/accounts/qr/${encodeURIComponent(sessionId)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to check QR login status (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return RemoteAuthSessionResponseSchema.parse(json);
}

/**
 * Cancels an active QR code account-linking session and closes its upstream gateway connection.
 */
export async function cancelAccountQrSession(
  sessionId: string,
  options: { signal?: AbortSignal; keepalive?: boolean } = {},
): Promise<CancelRemoteAuthResponse> {
  const response = await fetch(`${getApiBaseUrl()}/accounts/qr/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    keepalive: options.keepalive,
    signal: options.signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to cancel QR login session (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return CancelRemoteAuthResponseSchema.parse(json);
}

/**
 * Switches the active connected Discord account used for live quest queries.
 */
export async function activateConnectedAccount(
  accountId: string,
  signal?: AbortSignal,
): Promise<ConnectedAccountsListResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/accounts/${encodeURIComponent(accountId)}/activate`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
      signal,
    },
  );

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to switch account (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return ConnectedAccountsListResponseSchema.parse(json);
}

/**
 * Clears the active connected Discord token account so the workspace returns to the main account.
 */
export async function deactivateConnectedAccount(
  signal?: AbortSignal,
): Promise<ConnectedAccountsListResponse> {
  const response = await fetch(`${getApiBaseUrl()}/accounts/deactivate`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to switch to main account (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return ConnectedAccountsListResponseSchema.parse(json);
}

/**
 * Removes a connected Discord account and its encrypted token from the backend.
 */
export async function removeConnectedAccount(
  accountId: string,
  signal?: AbortSignal,
): Promise<RemoveConnectedAccountResponse> {
  const response = await fetch(`${getApiBaseUrl()}/accounts/${encodeURIComponent(accountId)}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to remove account (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return RemoveConnectedAccountResponseSchema.parse(json);
}

/**
 * Fetches available Discord quests for the active (or specified) connected account.
 */
export async function fetchLiveQuests(
  accountId?: string,
  signal?: AbortSignal,
): Promise<LiveQuestsResponse> {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const response = await fetch(`${getApiBaseUrl()}/quests${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to fetch quests (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return LiveQuestsResponseSchema.parse(json);
}

export async function fetchSeenQuests(
  accountId?: string,
  signal?: AbortSignal,
): Promise<SeenQuestsResponse> {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const response = await fetch(`${getApiBaseUrl()}/quests/seen${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to fetch seen quests (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return SeenQuestsResponseSchema.parse(json);
}

export async function saveSeenQuests(
  questIds: readonly string[],
  accountId?: string,
  signal?: AbortSignal,
): Promise<SeenQuestsResponse> {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const payload = SaveSeenQuestsRequestSchema.parse({ questIds });
  const response = await fetch(`${getApiBaseUrl()}/quests/seen${query}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to save seen quests (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return SeenQuestsResponseSchema.parse(json);
}

/**
 * Reads the quest notification webhook saved for the active connected account.
 * The webhook URL comes back masked; the secret is never returned.
 */
export async function fetchQuestWebhookSettings(
  accountId?: string,
  signal?: AbortSignal,
): Promise<QuestWebhookSettings> {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const response = await fetch(`${getApiBaseUrl()}/quests/notifications${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to fetch notification settings (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return QuestWebhookSettingsSchema.parse(json);
}

export async function saveQuestWebhook(
  webhookUrl: string | undefined,
  mention?: QuestMention,
  accountId?: string,
  signal?: AbortSignal,
): Promise<QuestWebhookSettings> {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const payload = SaveQuestWebhookRequestSchema.parse({ webhookUrl, mention });
  const response = await fetch(`${getApiBaseUrl()}/quests/notifications${query}`, {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to save the webhook (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return QuestWebhookSettingsSchema.parse(json);
}

export async function removeQuestWebhook(
  accountId?: string,
  signal?: AbortSignal,
): Promise<QuestWebhookSettings> {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const response = await fetch(`${getApiBaseUrl()}/quests/notifications${query}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to remove the webhook (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return QuestWebhookSettingsSchema.parse(json);
}

/**
 * Asks the backend to complete a live quest with the user's connected account.
 */
export async function completeQuest(
  questId: string,
  accountId?: string,
  signal?: AbortSignal,
): Promise<QuestCompletionResponse> {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const response = await fetch(
    `${getApiBaseUrl()}/quests/${encodeURIComponent(questId)}/complete${query}`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
      signal,
    },
  );

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to complete quest (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return QuestCompletionResponseSchema.parse(json);
}

/**
 * Relays a browser-obtained activity OAuth code and optional proxy ticket to the
 * discordsays.com activity proxy for ACHIEVEMENT_IN_ACTIVITY quests in Local Mode.
 */
export async function completeAchievementProxy(
  questId: string,
  payload: CompleteAchievementProxyRequest,
  signal?: AbortSignal,
): Promise<CompleteAchievementProxyResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/quests/${encodeURIComponent(questId)}/achievement-proxy`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload),
      signal,
    },
  );

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to complete achievement quest proxy step (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return CompleteAchievementProxyResponseSchema.parse(json);
}

/**
 * Relays a single play-quest heartbeat through the backend using desktop Electron
 * headers that browsers cannot set directly via Fetch.
 */
export async function sendQuestHeartbeatProxy(
  questId: string,
  payload: QuestHeartbeatProxyRequest,
  signal?: AbortSignal,
): Promise<QuestHeartbeatProxyResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/quests/${encodeURIComponent(questId)}/heartbeat`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload),
      signal,
    },
  );

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(
        response,
        `Failed to send quest heartbeat (status ${response.status})`,
      ),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return QuestHeartbeatProxyResponseSchema.parse(json);
}

export interface FetchUserBadgesOptions {
  accountId?: string;
  includeDiscord?: boolean;
  target?: 'account' | 'self';
  signal?: AbortSignal;
}

/**
 * Fetches badge catalog, unlocks, quest-level progress, and optionally live
 * Discord badges for a connected account.
 */
export async function fetchUserBadges(
  accountIdOrOptions?: string | FetchUserBadgesOptions,
  signal?: AbortSignal,
): Promise<UserBadgesResponse> {
  const options: FetchUserBadgesOptions =
    typeof accountIdOrOptions === 'string' || accountIdOrOptions === undefined
      ? { accountId: accountIdOrOptions, signal }
      : accountIdOrOptions;

  const params = new URLSearchParams();
  if (options.accountId) {
    params.set('accountId', options.accountId);
  }
  if (options.includeDiscord === false) {
    params.set('includeDiscord', 'false');
  }
  if (options.target === 'self') {
    params.set('target', 'self');
  }

  const query = params.size > 0 ? `?${params.toString()}` : '';
  const response = await fetch(`${getApiBaseUrl()}/badges${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    signal: options.signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to fetch badges (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return UserBadgesResponseSchema.parse(json);
}

/**
 * Syncs completed Discord quest IDs into MongoDB and awards level badges.
 */
export async function syncUserBadges(
  payload: SyncBadgesRequest,
  accountId?: string,
  signal?: AbortSignal,
): Promise<UserBadgesResponse> {
  const body = SyncBadgesRequestSchema.parse(payload);
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const response = await fetch(`${getApiBaseUrl()}/badges/sync${query}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Failed to sync badges (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return UserBadgesResponseSchema.parse(json);
}

/**
 * Filters local quest IDs to valid Discord Snowflakes and syncs them in
 * batches of MAX_SYNC_BADGE_QUEST_IDS (500). Falls back to fetching persisted
 * badge progress when no valid local IDs are present.
 */
export async function syncAllUserBadges(
  questIds: readonly string[],
  accountId?: string,
  signal?: AbortSignal,
): Promise<UserBadgesResponse> {
  const validIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of questIds) {
    const parsed = SnowflakeIdSchema.safeParse(rawId);
    if (parsed.success && !seen.has(parsed.data)) {
      seen.add(parsed.data);
      validIds.push(parsed.data);
    }
  }

  if (validIds.length === 0) {
    return fetchUserBadges({ accountId, includeDiscord: false, signal });
  }

  const newlyUnlocked = new Set<string>();
  let latest: UserBadgesResponse | null = null;

  for (let offset = 0; offset < validIds.length; offset += MAX_SYNC_BADGE_QUEST_IDS) {
    const chunk = validIds.slice(offset, offset + MAX_SYNC_BADGE_QUEST_IDS);
    latest = await syncUserBadges({ questIds: chunk }, accountId, signal);
    for (const badgeId of latest.newlyUnlocked) {
      newlyUnlocked.add(badgeId);
    }
  }

  if (!latest) {
    return fetchUserBadges({ accountId, includeDiscord: false, signal });
  }

  return {
    ...latest,
    newlyUnlocked: [...newlyUnlocked],
  };
}

async function requestUserLookup(url: string, init: RequestInit): Promise<UserLookupResponse> {
  const response = await fetch(url, { ...init, credentials: 'include', cache: 'no-store' });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Lookup failed (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return UserLookupResponseSchema.parse(json);
}

async function requestSavedBot(init: RequestInit): Promise<SavedBotResponse> {
  const response = await fetch(`${getApiBaseUrl()}/lookup/bot-token`, {
    ...init,
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Bot token request failed (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return SavedBotResponseSchema.parse(json);
}

export async function fetchSavedBot(signal?: AbortSignal): Promise<SavedBotResponse> {
  return requestSavedBot({ method: 'GET', headers: { Accept: 'application/json' }, signal });
}

export async function saveBotToken(
  botToken: string,
  signal?: AbortSignal,
): Promise<SavedBotResponse> {
  const body = SaveBotTokenRequestSchema.parse({ botToken });
  return requestSavedBot({
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

export async function deleteSavedBotToken(signal?: AbortSignal): Promise<SavedBotResponse> {
  return requestSavedBot({ method: 'DELETE', headers: { Accept: 'application/json' }, signal });
}

export async function lookupBasicDiscordUser(
  userId: string,
  signal?: AbortSignal,
): Promise<UserLookupResponse> {
  const parsedId = SnowflakeIdSchema.parse(userId);
  return requestUserLookup(`${getApiBaseUrl()}/lookup/users/${parsedId}/basic`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
}

export async function lookupAdvancedDiscordUser(
  userId: string,
  accountId?: string,
  signal?: AbortSignal,
): Promise<UserLookupResponse> {
  const parsedId = SnowflakeIdSchema.parse(userId);
  const query = accountId ? `?${new URLSearchParams({ accountId }).toString()}` : '';
  return requestUserLookup(`${getApiBaseUrl()}/lookup/users/${parsedId}${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
}

type CustomRpcAction = 'get' | 'save' | 'start' | 'stop' | 'delete';

const CUSTOM_RPC_ROUTES: Readonly<Record<CustomRpcAction, { method: string; path: string }>> = {
  get: { method: 'GET', path: '/custom-rpc' },
  save: { method: 'PUT', path: '/custom-rpc' },
  start: { method: 'POST', path: '/custom-rpc/start' },
  stop: { method: 'POST', path: '/custom-rpc/stop' },
  delete: { method: 'DELETE', path: '/custom-rpc' },
};

async function requestCustomRpc(
  action: CustomRpcAction,
  accountId: string | undefined,
  body: CustomRpcConfigInput | undefined,
  signal: AbortSignal | undefined,
): Promise<CustomRpcResponse> {
  const route = CUSTOM_RPC_ROUTES[action];
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${getApiBaseUrl()}${route.path}${query}`, {
    method: route.method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      await parseErrorMessage(response, `Custom RPC request failed (status ${response.status})`),
      response.status,
    );
  }

  const json: unknown = await response.json();
  return CustomRpcResponseSchema.parse(json);
}

/**
 * Reads the saved Custom RPC config and live Gateway status for a connected account.
 */
export function fetchCustomRpc(accountId?: string, signal?: AbortSignal) {
  return requestCustomRpc('get', accountId, undefined, signal);
}

/**
 * Saves the Custom RPC config and pushes it live when a Gateway session is running.
 */
export function saveCustomRpc(
  config: CustomRpcConfigInput,
  accountId?: string,
  signal?: AbortSignal,
) {
  return requestCustomRpc('save', accountId, config, signal);
}

/**
 * Saves the given config and starts broadcasting it over the Discord Gateway.
 */
export function startCustomRpc(
  config: CustomRpcConfigInput,
  accountId?: string,
  signal?: AbortSignal,
) {
  return requestCustomRpc('start', accountId, config, signal);
}

/**
 * Clears the presence and closes the Gateway session.
 */
export function stopCustomRpc(accountId?: string, signal?: AbortSignal) {
  return requestCustomRpc('stop', accountId, undefined, signal);
}

/**
 * Stops any live session and deletes the saved config.
 */
export function deleteCustomRpc(accountId?: string, signal?: AbortSignal) {
  return requestCustomRpc('delete', accountId, undefined, signal);
}
