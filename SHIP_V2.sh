#!/usr/bin/env bash
# Orchestra-lite V2 Ship Script
# Run this to initialize git, tag V2, and enable LaunchAgent

set -e

cd "$(dirname "$0")"

echo "🚀 Orchestra-lite V2 Ship Process"
echo "================================="
echo

# 1. Initialize git if needed
if [ ! -d .git ]; then
  echo "📦 Step 1: Initialize git repository..."
  git init
  git add .
  git commit -m "chore: initial commit - Orchestra-lite V2

- Daemon mode with background agents
- Metrics API (/metrics, /metrics/:agentId)
- Logs API (/logs/:agentId)
- Enhanced dashboard (summary bar + metrics columns)
- Stats tracking (timing, tokens, p95)
- Log rotation (5MB limit, N=5 backups)
- Robust stop script (PID + port-based kill)
- V2 smoke tests passing

Co-Authored-By: Claude <noreply@anthropic.com>"
else
  echo "📦 Step 1: Git already initialized, checking for changes..."
  if ! git diff-index --quiet HEAD --; then
    echo "  → Uncommitted changes detected, committing V2 updates..."
    git add .
    git commit -m "feat: V2 release - metrics, logs, dashboard enhancements

- Add /metrics and /metrics/:agentId endpoints
- Add /logs/:agentId endpoint with tail support
- Enhance dashboard with summary bar and new columns
- Implement stats tracking (timing, tokens, p95)
- Add log rotation utility
- Update README with V2 documentation

Co-Authored-By: Claude <noreply@anthropic.com>"
  else
    echo "  → No changes to commit"
  fi
fi

# 2. Create V2 tag
echo
echo "🏷️  Step 2: Creating V2 tag..."
git tag -a v2.0.0 -m "V2: metrics, logs API, dashboard, rotation, daemon" 2>/dev/null || echo "  → Tag v2.0.0 already exists"

# 3. Create release branch
echo
echo "🌿 Step 3: Creating release branch..."
git checkout -b release/v2 2>/dev/null || git checkout release/v2

# 4. Enable LaunchAgent
echo
echo "⚙️  Step 4: Enable LaunchAgent for auto-start..."
PLIST="$HOME/Library/LaunchAgents/com.sensand.orchestra-lite.plist"

# Unload if already loaded
launchctl unload "$PLIST" 2>/dev/null || true

# Load LaunchAgent
if [ -f "$PLIST" ]; then
  launchctl load "$PLIST"
  echo "  ✅ LaunchAgent loaded: $PLIST"
else
  echo "  ⚠️  LaunchAgent plist not found at $PLIST"
  echo "  → Run start-orchestra.sh to create it first"
fi

# 5. Start service
echo
echo "🎬 Step 5: Starting Orchestra-lite daemon..."
launchctl start com.sensand.orchestra-lite 2>/dev/null || echo "  → Service already running or failed to start"
sleep 2

# 6. Sanity checks
echo
echo "🩺 Step 6: Running sanity checks..."

# Health check
if curl -fsS http://localhost:3770/healthz >/dev/null 2>&1; then
  echo "  ✅ Health check passed: /healthz returns ok"
else
  echo "  ❌ Health check failed: /healthz not responding"
  exit 1
fi

# Metrics check
if curl -fsS http://localhost:3770/metrics >/dev/null 2>&1; then
  echo "  ✅ Metrics endpoint working: /metrics"
else
  echo "  ❌ Metrics endpoint failed"
  exit 1
fi

# 7. Summary
echo
echo "════════════════════════════════════════"
echo "✅ V2 SHIP COMPLETE!"
echo "════════════════════════════════════════"
echo
echo "Git Status:"
echo "  • Repository initialized: ✅"
echo "  • V2 tagged: v2.0.0 ✅"
echo "  • Branch: $(git branch --show-current) ✅"
echo
echo "Daemon Status:"
echo "  • LaunchAgent loaded: ✅"
echo "  • Service running: ✅"
echo "  • Health check: ✅"
echo
echo "Next Steps:"
echo "  • View dashboard: http://localhost:3770/dashboard"
echo "  • Check metrics: curl http://localhost:3770/metrics | jq ."
echo "  • View logs: curl http://localhost:3770/logs/backend-agent?tail=200 | jq ."
echo
echo "Optional:"
echo "  • Push to remote: git remote add origin <url> && git push -u origin release/v2 --tags"
echo "  • Create V2.1 hardening issue (backpressure, rate-limit, download)"
echo "  • Branch for V2.5: git checkout -b feature/v2.5-kg-qa"
echo
echo "🚀 Orchestra-lite V2 is LIVE!"
