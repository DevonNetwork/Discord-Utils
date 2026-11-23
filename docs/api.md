# 🔌 API reference

All routes are served by the backend under `/api/v1`. With the default config the base URL is `http://localhost:4000/api/v1`. Swagger UI at `http://localhost:4000/api/docs` is the live version of this page (it's off in production).

## Endpoints

| Method   | Path                     | Auth    | Description                                                     |
| -------- | ------------------------ | ------- | --------------------------------------------------------------- |
| `GET`    | `/health`                | none    | Service status, version, environment and uptime                 |
| `GET`    | `/snowflake/:id`         | none    | Decode a Discord Snowflake ID                                   |
| `GET`    | `/auth/discord`          | none    | Start Discord sign-in                                           |
| `GET`    | `/auth/discord/callback` | none    | Finish sign-in, set the session cookie, redirect                |
| `GET`    | `/auth/me`               | session | Current user and session summary                                |
| `POST`   | `/auth/logout`           | session | End the current session                                         |
| `GET`    | `/accounts`              | session | List connected Discord token accounts (metadata only)           |
| `POST`   | `/accounts`              | session | Verify a user-supplied Discord token and connect the account    |
| `POST`   | `/accounts/:id/activate` | session | Switch the active connected Discord account                     |
| `DELETE` | `/accounts/:id`          | session | Remove a connected Discord account and its encrypted token      |
| `GET`    | `/quests`                | session | Fetch live Discord quests for the active (or specified) account |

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

## Errors

Every error uses the same envelope, defined as `ApiErrorSchema` in `packages/shared`. Stack traces and internals are never included.

## Rate limiting

A global throttle applies to all routes. The defaults are set by `THROTTLE_TTL_MS` and `THROTTLE_LIMIT` (100 requests per minute). Individual routes can override this with `@Throttle()`.
