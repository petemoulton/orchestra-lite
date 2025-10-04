#!/bin/bash
# Agent spawner wrapper - single source for launching subagents
# Usage: spawn-agent.sh <path-to-subagent.js> spawn <agentId> <role>

set -e

cd "$(dirname "$0")"

# Load environment variables from .env
if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

# Ensure required vars are set
if [ -z "$ANTHROPIC_API_KEY" ]; then
  echo "ERROR: ANTHROPIC_API_KEY not set in .env"
  exit 1
fi

# Export defaults if not set
export OBSERVABILITY_URL="${OBSERVABILITY_URL:-http://localhost:3770}"
export OBSERVABILITY_PORT="${OBSERVABILITY_PORT:-3770}"
export SUBAGENT_MODEL="${SUBAGENT_MODEL:-claude-sonnet-4-5-20250929}"
export OUTPUT_MAX_CHARS="${OUTPUT_MAX_CHARS:-50000}"

# Run the agent
exec node "$@"
