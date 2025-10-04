#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$(dirname "$0")"

# Load environment
if [ -f .env ]; then
  set -a; source .env; set +a
fi
export NODE_ENV=${NODE_ENV:-production}
export OBSERVABILITY_PORT=${OBSERVABILITY_PORT:-3770}

# PID hygiene - prevent double-start
if [ -f logs/orchestrator.pid ] && ps -p "$(cat logs/orchestrator.pid)" >/dev/null 2>&1; then
  echo "Already running (PID $(cat logs/orchestrator.pid))"
  exit 1
fi
rm -f logs/orchestrator.pid

# Ensure logs exist
mkdir -p logs
touch logs/orchestrator.{out,err}.log

# Port conflict check
if lsof -nP -iTCP:${OBSERVABILITY_PORT} -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port ${OBSERVABILITY_PORT} in use by:"
  lsof -nP -iTCP:${OBSERVABILITY_PORT} -sTCP:LISTEN
  exit 1
fi

# Build
npm run build >/dev/null 2>&1 || exit 1

# Start daemon
( exec node dist/index.js >> logs/orchestrator.out.log 2>> logs/orchestrator.err.log & echo $! > logs/orchestrator.pid )

# Health gate - wait up to 10s
for i in {1..10}; do
  if curl -sS --max-time 2 localhost:${OBSERVABILITY_PORT}/healthz >/dev/null 2>&1; then
    echo "Started Orchestra-lite (PID $(cat logs/orchestrator.pid))"
    exit 0
  fi
  sleep 1
done

echo "Health check failed after 10s"
exit 1
