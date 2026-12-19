# 🔌 API reference

All routes are served by the backend under `/api/v1`. With the default config the base URL is `http://localhost:4000/api/v1`. Swagger UI at `http://localhost:4000/api/docs` is the live version of this page (it's off in production).

## Endpoints

| Method   | Path                                       | Auth    | Description                                                                        |
| -------- | ------------------------------------------ | ------- | ---------------------------------------------------------------------------------- |
| `GET`    | `/health`                                  | none    | Service status, version, environment and uptime                                    |
| `GET`    | `/snowflake/:id`                           | none    | Decode a Discord Snowflake ID                                                      |
| `GET`    | `/lookup/showcase`                         | public  | Basic lookup of `SHOWCASE_USER_ID` for the landing page                            |
| `GET`    | `/lookup/users/:id`                        | session | Advanced lookup: full profile read through a connected account                     |
| `GET`    | `/lookup/users/:id/basic`                  | session | Basic lookup: public user read with your saved bot token                           |
| `GET`    | `/lookup/bot-token`                        | session | Show the bot saved for Basic lookups (never the token)                             |
| `PUT`    | `/lookup/bot-token`                        | session | Check and save your bot token, encrypted                                           |
| `DELETE` | `/lookup/bot-token`                        | session | Delete your saved bot token                                                        |
| `GET`    | `/auth/discord`                            | none    | Start Discord sign-in                                                              |
| `GET`    | `/auth/discord/callback`                   | none    | Finish sign-in, set the session cookie, redirect                                   |
| `GET`    | `/auth/me`                                 | session | Current user and session summary                                                   |
| `PATCH`  | `/auth/language`                           | session | Save the signed-in user's preferred website language (`en` or `ar`)                |
| `POST`   | `/auth/logout`                             | session | End the current session                                                            |
| `GET`    | `/auth/sessions`                           | session | List open sessions with IP, device, and activity for the signed-in account         |
| `DELETE` | `/auth/sessions/:sessionId`                | session | Sign out one of your other sessions                                                |
| `POST`   | `/auth/sessions/revoke-others`             | session | Sign out every session except the current one                                      |
| `GET`    | `/accounts`                                | session | List connected Discord token accounts (metadata only)                              |
| `POST`   | `/accounts`                                | session | Save a connected Discord account (accepts browser-verified profile from user IP)   |
| `POST`   | `/accounts/login-session`                  | session | Start an ephemeral Playwright Discord email/password login session                 |
| `GET`    | `/accounts/login-session/:sessionId`       | session | Poll browser login status and optional live challenge frame (`?includeFrame=true`) |
| `POST`   | `/accounts/login-session/:sessionId/input` | session | Relay pointer/keyboard input into an active CAPTCHA/2FA challenge viewport         |
| `DELETE` | `/accounts/login-session/:sessionId`       | session | Cancel an active browser login session and close its Chromium context              |
| `POST`   | `/accounts/qr`                             | session | Start a Discord Remote Auth v2 QR session and return the QR URL                    |
| `GET`    | `/accounts/qr/:sessionId`                  | session | Poll status and scanned preview for an active QR session                           |
| `DELETE` | `/accounts/qr/:sessionId`                  | session | Cancel an active QR session and close its Discord WebSocket                        |
| `POST`   | `/accounts/deactivate`                     | session | Clear the active token account and return to the main account                      |
| `POST`   | `/accounts/:id/activate`                   | session | Switch the active connected Discord account                                        |
| `POST`   | `/accounts/:id/local-token`                | session | Issue decrypted token into browser memory for Local Mode (`no-store`)              |
| `DELETE` | `/accounts/:id`                            | session | Remove a connected Discord account and its encrypted token                         |
| `GET`    | `/quests`                                  | session | Fetch live Discord quests for the active (or specified) account (Server Mode)      |
| `POST`   | `/quests/:questId/complete`                | session | Complete a live quest using the Questify completion flow (Server Mode)             |
| `POST`   | `/quests/:questId/heartbeat`               | session | Relay a play-quest heartbeat with desktop Electron headers for Local Mode          |
| `POST`   | `/quests/:questId/achievement-proxy`       | session | Relay activity OAuth code to `discordsays.com` for Local Mode achievements         |
| `GET`    | `/badges`                                  | session | Badge catalog, unlocks, and quest-level progress for the active account            |
| `POST`   | `/badges/sync`                             | session | Sync completed quest IDs and award level badges for milestones                     |
| `GET`    | `/custom-rpc`                              | session | Get saved Custom RPC config and live Discord Gateway status                        |
| `PUT`    | `/custom-rpc`                              | session | Save/update Custom RPC config and push live presence if active                     |
| `POST`   | `/custom-rpc/start`                        | session | Connect to Discord Gateway and broadcast Custom RPC                                |
| `POST`   | `/custom-rpc/stop`                         | session | Clear Custom RPC presence and close Discord Gateway connection                     |
| `DELETE` | `/custom-rpc`                              | session | Stop Custom RPC and delete saved configuration                                     |

## Details

### `GET /snowflake/:id`

Splits a 64-bit Snowflake into its parts: creation timestamp, worker ID, process ID, increment, and the binary representation. Invalid IDs return `400`.

### `GET /lookup/showcase`

Public, no session. Returns the Basic lookup (same shape as `/lookup/users/:id`) of the account set in `SHOWCASE_USER_ID`, using `DISCORD_BOT_TOKEN` and the shared 60-second cache. Returns `503` without a bot token. Limited to 30 requests per minute.

### `GET /lookup/users/:id`

Advanced lookup. Accepts an optional `?accountId=`. Uses the signed-in owner's connected account to read the full profile, so it also returns every profile badge (Nitro, Server Boost, Quests and others) along with bio, pronouns, Nitro and boosting dates. Advanced also reads Discord's `GET /users/:id/badges` and returns the user's owned badges in `collection`, each with its tiers, current tier, milestone text and unlock dates; if that call fails, `collection` is empty and the profile still returns. When Discord refuses the profile to the connected account (`403`, no shared server or friendship), it falls back to the public user read with `DISCORD_BOT_TOKEN` and sets `privateProfile: true`. Discord often answers with `200` and a stripped profile instead; that is also flagged when the badge list is empty despite badge-bearing public flags, Nitro has no start date, or the `badges` field is missing, and public-flag badges are filled in; without `DISCORD_BOT_TOKEN` it returns `403` instead. It returns `404` when no account is connected. Results are cached in memory for 60 seconds. Tokens never appear in responses or logs. Limited to 20 requests per minute.

### `GET /lookup/users/:id/basic`

Basic lookup. Calls Discord's official `GET /users/:id` with the signed-in user's saved bot token and returns the public user plus badges decoded from `public_flags`, with an empty `collection`. `DISCORD_BOT_TOKEN` is never used here. Returns `404` when no bot token is saved and `409` when Discord no longer accepts it. Results are cached per owner for 60 seconds. Limited to 20 requests per minute.

### `GET | PUT | DELETE /lookup/bot-token`

Manages the one bot token each user can save for Basic lookups. `PUT` takes `{ "botToken": "..." }`, checks it against Discord's `GET /users/@me`, and stores it in `lookup_bot_tokens` encrypted with AES-256-GCM. Malformed, rejected or non-bot tokens return `400` and nothing is stored. All three return `{ "bot": { "id", "username", "avatarUrl", "savedAt" } | null }`. The token is never returned or logged. `PUT` is limited to 10 requests per minute.

### `GET /auth/discord`

Sets a short-lived CSRF `state` cookie and redirects to Discord's consent screen.

### `GET /auth/discord/callback`

Checks the `state`, exchanges the authorization code, saves the user, encrypted tokens and a new session, sets the session cookie, then redirects to `FRONTEND_URL`.

### `GET /auth/me`

Reads the session cookie, bumps `lastActiveAt`, automatically refreshes stale Discord profile metadata (including avatar and banner hashes) using the stored encrypted OAuth tokens (rotating via `refresh_token` if needed), and returns the user plus a session summary. Accepts an optional `?refresh=true` query flag to bypass the 5-minute sync TTL (with a short cooldown) when an avatar or banner asset fails to load. Returns `401` without a valid active session.

### `PATCH /auth/language`

Persists `{ language: 'en' | 'ar' }` on the authenticated user's `users.preferredLanguage` field in MongoDB and returns `{ preferredLanguage }`. Also returned on `GET /auth/me` so signed-in users keep their chosen language across sessions.

### `POST /auth/logout`

Marks the session `isActive: false` with `status: 'logged_out'`. The row is kept so there's a login history.

### `GET /auth/sessions` / `DELETE /auth/sessions/:sessionId` / `POST /auth/sessions/revoke-others`

Owner-scoped session management for the Settings page. All three return `Cache-Control: no-store, private`.

- `GET /auth/sessions`: returns `{ currentSessionId, sessions[] }` for every unexpired active session, most recently active first (max 50). Each entry has `ipAddress` (sign-in IP), `lastIpAddress`, the raw `userAgent`, a parsed `device` (`browser`, `browserVersion`, `os`, `deviceType`), `firstLoginAt`, `lastActiveAt`, `expiresAt`, and `isCurrent`.
- `DELETE /auth/sessions/:sessionId`: `sessionId` must be a UUID. Marks that session `isActive: false`, `status: 'revoked'` (the row is kept for history). Returns `400` for the current session (use `POST /auth/logout`) and `404` if the session is not yours or already ended.
- `POST /auth/sessions/revoke-others`: revokes every other active session and returns `{ revokedCount, revokedAt }`.

### `POST /accounts/login-session` / `GET /accounts/login-session/:sessionId` / `POST /accounts/login-session/:sessionId/input` / `DELETE /accounts/login-session/:sessionId`

Implements an ephemeral, isolated Playwright Chromium login flow on `https://discord.com/login` so users can sign in with their Discord email/phone and password without pasting an existing token:

- `POST /accounts/login-session`: launches an incognito Chromium context (no disk persistence), fills and submits the provided credentials without ever storing or logging them, and returns either `completed` (with `accountResult`), `failed` (`credentials_rejected` if Discord rejected the credentials), or `challenge` (with `challengeKind`: `captcha`, `mfa`, `email_verification`, or `unknown`, plus an initial JPEG `frameDataUrl`). Limited to 6 requests per minute.
- `GET /accounts/login-session/:sessionId`: owner-scoped poll returning live status (`starting`, `submitting`, `challenge`, `saving`, `completed`, `cancelled`, `expired`, `failed`) and an optional refreshed JPEG frame when `?includeFrame=true` is passed during a challenge.
- `POST /accounts/login-session/:sessionId/input`: owner-scoped relay dispatching validated mouse (`click`, `move`, `down`, `up`, `wheel`) or keyboard (`type`, allowlisted `key`) events into the active Discord challenge viewport so the user can solve CAPTCHAs or enter 2FA codes themselves.
- `DELETE /accounts/login-session/:sessionId`: immediately closes the ephemeral Chromium context and frees session memory. Idle sessions (`BROWSER_LOGIN_IDLE_ABORT_MS`) and expired sessions (`BROWSER_LOGIN_SESSION_TTL_MS`) are reaped automatically, and active sessions are capped by `BROWSER_LOGIN_MAX_CONCURRENT_SESSIONS`.

Once Discord issues a fresh session token, the backend fetches the profile inside that Chromium page, immediately destroys the browser context, and stores the token encrypted at rest with AES-256-GCM via `AccountsService`. Credentials and raw tokens are never logged (request bodies on `/accounts/login-session*` are excluded from `LoggingInterceptor` even in `LOG_MODE=dev`) or returned in responses. All four routes return `Cache-Control: no-store, no-cache, must-revalidate, private`.

### `POST /accounts/qr` / `GET /accounts/qr/:sessionId` / `DELETE /accounts/qr/:sessionId`

Implements Discord's Remote Auth v2 QR-code linking flow (`wss://remote-auth-gateway.discord.gg/?v=2`) directly on the backend with ephemeral RSA-2048 keys (no headless browser):

- `POST /accounts/qr`: opens an ephemeral WebSocket, completes the `hello` -> `init` -> `nonce_proof` -> `pending_remote_init` handshake, and returns `{ sessionId, status: 'ready', qrUrl: 'https://discord.com/ra/<fingerprint>', expiresAt }`.
- `GET /accounts/qr/:sessionId`: owner-scoped poll returning live progress (`ready`, `scanned` with decrypted avatar/username preview, `exchanging`, `completed` with `accountResult`, `cancelled`, `expired`, or `failed`). Once the user approves on Discord mobile, the backend exchanges the ticket at `/users/@me/remote-auth/login`, decrypts the token in memory, encrypts it at rest with AES-256-GCM via `AccountsService`, and wipes the ephemeral RSA key. Raw tokens are never logged or returned.
- `DELETE /accounts/qr/:sessionId`: closes the upstream WebSocket and releases session memory immediately. Idle sessions whose client stops polling are also reaped automatically (`REMOTE_AUTH_IDLE_ABORT_MS`).

### `POST /accounts/:id/local-token`

Owner-authenticated, rate-limited endpoint returning `{ account, token }` with `Cache-Control: no-store, no-cache, must-revalidate, private` and `Pragma: no-cache`. Used exclusively when **Local Mode** (the default) is active so the frontend can hold the token strictly in transient JavaScript memory and send Discord Quest requests directly from the user's browser IP.

### `POST /quests/:questId/heartbeat`

Owner-authenticated relay used by Local Mode for play quests (`PLAY_ON_DESKTOP`, `PLAY_ON_XBOX`, `PLAY_ON_PLAYSTATION`, `PLAY_ACTIVITY`). Discord's `/quests/{id}/heartbeat` endpoint requires an `Electron` desktop `User-Agent` header, which browsers cannot set via Fetch (`User-Agent` is a forbidden header name). While Local Mode fetches quests, enrolls, and resolves the game `executablePath` directly from the user's browser IP, each 30-second play heartbeat is relayed through this endpoint with desktop Electron headers and the browser's forwarded `locale`, `timezone`, and `clientSessionId` (so the backend skips `/applications/public` and avoids cross-account session correlation). Returns `{ userStatus }` so the browser updates quest progress in real time.

### `POST /quests/:questId/achievement-proxy`

Authenticated relay used by Local Mode for `ACHIEVEMENT_IN_ACTIVITY` quests after the browser itself obtains the application OAuth `authCode` and optional `proxyTicket` directly from Discord. Forwards only `{ applicationId, authCode, progress, proxyTicket }` to `https://{applicationId}.discordsays.com/.proxy/acf/*` without receiving or using the user's Discord account token.

### `POST /quests/:questId/complete`

Enrolls the quest when needed, then mirrors the Equicord Questify completion flow using the connected account's encrypted token:

- `WATCH_VIDEO` / `WATCH_VIDEO_ON_MOBILE`: reports increasing playback timestamps to `/quests/{id}/video-progress` in randomized 6–8s steps until the task target is reached.
- `PLAY_ON_DESKTOP` / `PLAY_ON_XBOX` / `PLAY_ON_PLAYSTATION` / `PLAY_ACTIVITY`: sends `/quests/{id}/heartbeat` requests until Discord reports the target progress, then a terminal heartbeat.
- `ACHIEVEMENT_IN_ACTIVITY`: exchanges an application OAuth authorization code for an activity token and posts the target progress to `https://{applicationId}.discordsays.com/.proxy/acf/quest/progress`.

The optional `accountId` query parameter selects a connected account instead of the active one. The response is a `QuestCompletionResponse` with a `completed`, `already_completed`, `unsupported` or `failed` status. On `completed` or `already_completed`, the quest ID is persisted and any earned level badges are unlocked in MongoDB. Tokens, authorization codes and proxy tickets are never logged or returned.

### `GET /badges` / `POST /badges/sync`

Owner-authenticated badge progress and live Discord profile badges for the active (or `?accountId=`) connected Discord account:

- `GET /badges`: returns the shared badge catalog, unlocked badge rows, completed-quest count, quest-level progress derived from MongoDB (`account_quest_completions` + `user_badge_unlocks`), and a live `discord` badge snapshot fetched from Discord's `/users/{id}/badges` (with `/users/{id}/profile` enrichment for Nitro tenure and Server Boost levels). Accepts `?includeDiscord=false` (used by Local Mode so the browser queries Discord directly from the user's own IP) and `?target=self` (queries the signed-in owner's own Discord ID using their connected token for the Overview profile header).
- `POST /badges/sync`: accepts `{ questIds: string[] }` (max 500), upserts those completed quest IDs for the account, unlocks level badges for milestones (`0 / 3 / 8 / 15 / 25 / 40` completed quests), and returns the same envelope as `GET /badges` plus any `newlyUnlocked` badge IDs from this call.

### `GET /custom-rpc` / `PUT /custom-rpc` / `POST /custom-rpc/start` / `POST /custom-rpc/stop` / `DELETE /custom-rpc`

Owner-authenticated Custom Rich Presence (mirroring Vencord's `customRPC` plugin) for the active (or `?accountId=`) connected Discord account:

- `GET /custom-rpc`: returns the saved configuration (`applicationId`, `type`, `appName`, `details`, `state`, `streamUrl`, `timestampMode`, `startTime`, `endTime`, `imageBig`, `imageBigTooltip`, `imageSmall`, `imageSmallTooltip`, `buttons`, `partySize`, `partyMax`, `status`) and the live Discord Gateway connection status (`disconnected` | `connecting` | `connected` | `error`).
- `PUT /custom-rpc`: validates and persists the Custom RPC configuration in MongoDB (`custom_rpc_configs`) and pushes an immediate `OP 3` Presence Update if the Gateway session is active.
- `POST /custom-rpc/start`: opens a Discord Gateway WebSocket (`wss://gateway.discord.gg/?v=9&encoding=json`), resolves any external `http(s)://` image URLs via `/applications/{id}/external-assets` when `applicationId` is set, and broadcasts the presence. Optionally accepts a config body to save and start in one call.
- `POST /custom-rpc/stop`: clears the Rich Presence (`activities: []`) and closes the Gateway WebSocket.
- `DELETE /custom-rpc`: stops any active Gateway session and deletes the saved configuration.

The dashboard's Custom RPC page (`/dashboard/rpc`) validates drafts in the browser with the same `CustomRpcConfigInputSchema`, saves and starts through these routes, and polls `GET /custom-rpc` while the session is `connecting` (every 1.5s) or `connected` (every 20s). It never contacts Discord itself.

## Errors

Every error uses the same envelope, defined as `ApiErrorSchema` in `packages/shared`. Stack traces and internals are never included.

## Rate limiting

A global throttle applies to all routes. The defaults are set by `THROTTLE_TTL_MS` and `THROTTLE_LIMIT` (100 requests per minute). Individual routes can override this with `@Throttle()`.
