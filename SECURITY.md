# Security Policy

## Scope and Responsible Use

Discord-Utils is built strictly for personal and educational purposes.

- **Allowed personal-account tooling:** Features that accept a user-supplied Discord account token to inspect or interact with the user's own account data (such as fetching and completing their available Discord Quests) are permitted for personal/educational use. Any stored user token must be encrypted at rest (AES-256-GCM), transmitted only over authenticated backend endpoints, and never logged, persisted in browser storage (`localStorage`, `sessionStorage`, IndexedDB, cookies), or committed to version control. When Local Mode is active, the owner-authenticated `POST /api/v1/accounts/:id/local-token` endpoint returns the decrypted token with `Cache-Control: no-store` strictly into transient browser JavaScript memory so Discord requests originate from the user's own IP, and the frontend clears it immediately on logout, account removal, or switching to Server Mode.
- **User-supplied bot tokens:** Each signed-in user can save one bot token for Basic user lookups. It is encrypted at rest (AES-256-GCM), used only for its owner's requests, never logged or returned to the browser, and deleted when the owner removes it.
- **Disallowed abuse:** Spam/raid tools, credential harvesting from other users, scraping other users' private data, or bypassing Discord API rate limits remain out of scope and are not allowed.
- **Minimal OAuth2 scopes:** Official Discord OAuth2 or Bot API features must request only the permissions they actually need.

## Supported Versions

While the project is in `0.x` development, fixes are applied to `main`.

| Version               | Supported |
| --------------------- | --------- |
| `main` (`0.x`)        | Yes       |
| Older commits / forks | No        |

## Reporting a Vulnerability

Please do not open a public GitHub issue or pull request for security vulnerabilities.

Instead, report issues privately through one of these options:

1. **GitHub Security Advisories (preferred):** Open a private report under **Security > Advisories > Report a vulnerability** in `DevonNetwork/Discord-Utils`.
2. **Maintainer contact:** Reach out directly to the repository maintainers on GitHub with `[SECURITY] Discord-Utils` in the subject.

### Helpful Details to Include

- A short summary of the issue and its impact
- The affected workspace (`apps/frontend`, `apps/backend`, `packages/shared`, or CI)
- Steps to reproduce or a minimal proof of concept
- Any suggested fix (optional)

### Response Targets

- Initial response: within 72 hours
- Triage and severity review: within 7 days
- Fix and disclosure: coordinated with the reporter once a patch is verified

## Security Controls in This Repo

### Backend (`apps/backend`)

- **HTTP headers:** `@fastify/helmet` sets standard security headers and CSP rules.
- **CORS:** `@fastify/cors` restricts origins to the `CORS_ORIGINS` allowlist.
- **Rate limiting:** Global `@nestjs/throttler` guard limits repeated requests.
- **Request limits:** Fastify enforces a 1 MiB body limit and a 30-second request timeout.
- **Validation:** Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`) rejects unknown fields, and Zod validates all env variables at startup.
- **Error responses:** `AllExceptionsFilter` returns a consistent error format without leaking stack traces.
- **Swagger docs:** Disabled in production by default unless `SWAGGER_ENABLED=true` is explicitly set.

### Frontend (`apps/frontend`)

- **Response headers:** Sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and disables `X-Powered-By`.
- **Response validation:** API calls validate returned JSON against `@discord-utils/shared` Zod schemas.
- **Env variables:** Only non-sensitive public values may use the `NEXT_PUBLIC_` prefix.

### Dependencies and Secrets

- `.env`, `.env.local`, and `.env.*.local` are gitignored at the root and per workspace. Only `.env.example` templates are tracked.
- `pnpm-lock.yaml` is committed and CI installs with `--frozen-lockfile`.
- Run `pnpm audit` periodically when updating packages.
