#!/bin/sh
set -eu

BACKEND_HOST="${BACKEND_HOST:-127.0.0.1}"
BACKEND_PORT="${BACKEND_PORT:-4000}"
FRONTEND_PORT="${PORT:-3000}"

BACKEND_PID=""
FRONTEND_PID=""

shutdown() {
  trap - TERM INT
  if [ -n "$FRONTEND_PID" ] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill -TERM "$FRONTEND_PID" 2>/dev/null || true
  fi
  if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill -TERM "$BACKEND_PID" 2>/dev/null || true
  fi
  wait || true
}

trap shutdown TERM INT

# Start NestJS backend on internal port
HOST="$BACKEND_HOST" PORT="$BACKEND_PORT" node /app/backend/dist/main.js &
BACKEND_PID=$!

# Start Next.js standalone server on the public PORT
HOSTNAME="0.0.0.0" PORT="$FRONTEND_PORT" node /app/frontend/apps/frontend/server.js &
FRONTEND_PID=$!

# Supervise both processes; exit if either terminates unexpectedly
while kill -0 "$BACKEND_PID" 2>/dev/null && kill -0 "$FRONTEND_PID" 2>/dev/null; do
  sleep 2
done

shutdown
exit 1
