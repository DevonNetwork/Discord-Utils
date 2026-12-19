# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN corepack enable && corepack prepare pnpm@11.5.1 --activate
WORKDIR /app

# ---------------------------------------------------------------------------
# Stage 1: Install dependencies and build all workspaces
# ---------------------------------------------------------------------------
FROM base AS builder

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/backend/package.json ./apps/backend/package.json
COPY apps/frontend/package.json ./apps/frontend/package.json

RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY apps ./apps

ARG NEXT_PUBLIC_API_URL=/api/v1
ARG BACKEND_INTERNAL_URL=http://127.0.0.1:4000

ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV BACKEND_INTERNAL_URL=${BACKEND_INTERNAL_URL}
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

RUN pnpm build

# Create isolated production bundle for the NestJS backend
RUN pnpm --filter @discord-utils/backend --prod deploy --legacy /app/deploy/backend

# ---------------------------------------------------------------------------
# Stage 2: Minimal production runtime (Backend + Frontend)
# ---------------------------------------------------------------------------
FROM base AS runner

# Native Alpine Chromium + fonts for ephemeral Playwright Discord login sessions
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    ttf-dejavu \
    font-noto-emoji \
  && if [ ! -x /usr/bin/chromium-browser ] && [ -x /usr/bin/chromium ]; then \
       ln -s /usr/bin/chromium /usr/bin/chromium-browser; \
     fi

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV BACKEND_HOST=127.0.0.1
ENV BACKEND_PORT=4000
ENV BROWSER_LOGIN_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Backend artifacts + production dependencies
COPY --from=builder --chown=node:node /app/deploy/backend /app/backend
COPY --from=builder --chown=node:node /app/apps/backend/dist /app/backend/dist

# Frontend Next.js standalone server + static assets
COPY --from=builder --chown=node:node /app/apps/frontend/.next/standalone /app/frontend
COPY --from=builder --chown=node:node /app/apps/frontend/.next/static /app/frontend/apps/frontend/.next/static
COPY --from=builder --chown=node:node /app/apps/frontend/public /app/frontend/apps/frontend/public

COPY --chown=node:node docker/start.sh /app/start.sh
RUN sed -i 's/\r$//' /app/start.sh && chmod +x /app/start.sh

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "const port = process.env.PORT || 3000; fetch('http://127.0.0.1:' + port + '/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["/app/start.sh"]
