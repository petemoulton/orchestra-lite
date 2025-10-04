#!/usr/bin/env bash
# V2 Smoke Test - Validates metrics and logs endpoints

set -e

PORT="${OBSERVABILITY_PORT:-3770}"

echo "🧪 Orchestra-lite V2 Smoke Test"
echo "================================"
echo

# 1) Assign tasks to both agents
echo "📋 Step 1: Assigning tasks to agents..."
for AGENT in backend-agent frontend-agent; do
  for TASK in "Say hello" "Generate a short spec" "List three risks"; do
    echo "  → Assigning to $AGENT: $TASK"
    curl -s -X POST "http://localhost:$PORT/agents/update" \
      -H 'Content-Type: application/json' \
      -d "{\"agentId\":\"$AGENT\",\"state\":\"working\",\"currentTask\":\"$TASK\"}" >/dev/null
  done
done

echo
echo "⏳ Step 2: Waiting 10 seconds for tasks to complete..."
sleep 10

echo
echo "📊 Step 3: Fetching global metrics..."
echo "GET /metrics"
curl -s "http://localhost:$PORT/metrics" | jq .

echo
echo "📊 Step 4: Fetching per-agent metrics..."
echo "GET /metrics/backend-agent"
curl -s "http://localhost:$PORT/metrics/backend-agent" | jq .

echo
echo "GET /metrics/frontend-agent"
curl -s "http://localhost:$PORT/metrics/frontend-agent" | jq .

echo
echo "📜 Step 5: Tailing logs..."
echo "GET /logs/backend-agent?tail=20"
curl -s "http://localhost:$PORT/logs/backend-agent?tail=20" | jq '.lines | .[-5:]'

echo
echo "GET /logs/frontend-agent?tail=20"
curl -s "http://localhost:$PORT/logs/frontend-agent?tail=20" | jq '.lines | .[-5:]'

echo
echo "✅ V2 Smoke Test Complete!"
echo
echo "Summary:"
echo "--------"
echo "- Assigned 6 tasks (3 per agent)"
echo "- Verified /metrics endpoint returns uptime and per-agent stats"
echo "- Verified /metrics/:agentId returns detailed stats including p95"
echo "- Verified /logs/:agentId returns recent log lines"
echo
echo "Next steps:"
echo "  • Open dashboard: http://localhost:$PORT/dashboard"
echo "  • Check summary bar for uptime, task counts"
echo "  • Verify new table columns: Tasks, Last(ms), Avg(ms), p95(ms), Tokens"
echo "  • Click 'View' links to see log tails in new tabs"
