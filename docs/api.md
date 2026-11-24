# 🔌 API reference

All routes are served by the backend under `/api/v1`. With the default config the base URL is `http://localhost:4000/api/v1`. Swagger UI at `http://localhost:4000/api/docs` is the live version of this page (it's off in production).

## Endpoints

| Method   | Path                        | Auth    | Description                                                     |
| -------- | --------------------------- | ------- | --------------------------------------------------------------- |
| `GET`    | `/health`                   | none    | Service status, version, environment and uptime                 |
| `GET`    | `/snowflake/:id`            | none    | Decode a Discord Snowflake ID                                   |
| `GET`    | `/auth/discord`             | none    | Start Discord sign-in                                           |
| `GET`    | `/auth/discord/callback`    | none    | Finish sign-in, set the session cookie, redirect                |
| `GET`    | `/auth/me`                  | session | Current user and session summary                                |
| `POST`   | `/auth/logout`              | session | End the current session                                         |
| `GET`    | `/accounts`                 | session | List connected Discord token accounts (metadata only)           |
| `POST`   | `/accounts`                 | session | Verify a user-supplied Discord token and connect the account    |
| `POST`   | `/accounts/deactivate`      | session | Clear the active token account and return to the main account   |
| `POST`   | `/accounts/:id/activate`    | session | Switch the active connected Discord account                     |
| `DELETE` | `/accounts/:id`             | session | Remove a connected Discord account and its encrypted token      |
| `GET`    | `/quests`                   | session | Fetch live Discord quests for the active (or specified) account |
| `POST`   | `/quests/:questId/complete` | session | Complete a live quest using the Questify completion flow        |

## Details

### `GET /snowflake/:id`

Splits a 64-bit Snowflake into its parts: creation timestamp, worker ID, process ID, increment, and the binary representation. Invalid IDs return `400`.

### `GET /auth/discord`

Sets a short-lived CSRF `state` cookie and redirects to Discord's consent screen.

### `GET /auth/discord/callback`

Checks the `state`, exchanges the authorization code, saves the user, encrypted tokens and a new session, sets the session cookie, then redirects to `FRONTEND_URL`.

### `GET /auth/me`

Reads the session cookie, bumps `lastActiveAt`, and returns the user plus a session summary. Returns `401` without a valid active session.

### `POST /auth/logout`

Marks the session `isActive: false` with `status: 'logged_out'`. The row is kept so there's a login history.

### `POST /quests/:questId/complete`

Enrolls the quest when needed, then mirrors the Equicord Questify completion flow using the connected account's encrypted token:

- `WATCH_VIDEO` / `WATCH_VIDEO_ON_MOBILE`: reports increasing playback timestamps to `/quests/{id}/video-progress` in randomized 6–8s steps until the task target is reached.
- `PLAY_ON_DESKTOP` / `PLAY_ON_XBOX` / `PLAY_ON_PLAYSTATION` / `PLAY_ACTIVITY`: sends `/quests/{id}/heartbeat` requests until Discord reports the target progress, then a terminal heartbeat.
- `ACHIEVEMENT_IN_ACTIVITY`: exchanges an application OAuth authorization code for an activity token and posts the target progress to `https://{applicationId}.discordsays.com/.proxy/acf/quest/progress`.

The optional `accountId` query parameter selects a connected account instead of the active one. The response is a `QuestCompletionResponse` with a `completed`, `already_completed`, `unsupported` or `failed` status. Tokens, authorization codes and proxy tickets are never logged or returned.

## Errors

Every error uses the same envelope, defined as `ApiErrorSchema` in `packages/shared`. Stack traces and internals are never included.

## Rate limiting

A global throttle applies to all routes. The defaults are set by `THROTTLE_TTL_MS` and `THROTTLE_LIMIT` (100 requests per minute). Individual routes can override this with `@Throttle()`.
