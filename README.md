# Orchestra-lite

Multi-agent orchestration MVP with visible terminal windows and lightweight observability.

## Overview

Orchestra-lite is a minimal multi-agent system where:
- **Orchestrator** manages Backend and Frontend sub-agents
- **Sub-agents** run in separate, visible terminal windows (iTerm2/Terminal.app)
- **Communication** via HTTP polling (no WebSockets/database)
- **State** in-memory only (no persistence)
- **Observability** lightweight dashboard with manual refresh

## Architecture

```
┌─────────────────┐
│  Orchestrator   │──┐
│   (Main CLI)    │  │
└─────────────────┘  │
                     │
    ┌────────────────┼────────────────┐
    │                │                │
    ▼                ▼                ▼
┌─────────┐    ┌─────────┐    ┌─────────┐
│ Backend │    │Frontend │    │Observ.  │
│ Agent   │    │ Agent   │    │ Server  │
│(iTerm2) │    │(iTerm2) │    │:3770    │
└─────────┘    └─────────┘    └─────────┘
```

### State Machine
```
idle → working → finished
         ↓
       error
```

## Setup

### Prerequisites
- Node.js 20+
- macOS (for iTerm2/Terminal.app spawning)
- Anthropic API key

### Installation

1. **Clone and install**
   ```bash
   git clone <repo>
   cd orchestra-lite
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env and add your ANTHROPIC_API_KEY
   ```

3. **Build**
   ```bash
   npm run build
   ```

## Running

### Development Mode (with visible terminals)
```bash
npm run dev
```

This will:
1. Start observability server on port 3770
2. Spawn Backend and Frontend agents in separate terminal windows
3. Run demo tasks automatically
4. Keep process in foreground

### Background Service Mode (daemon)
```bash
npm run start:daemon
```

This will:
1. Start observability server on port 3770
2. Spawn agents as background processes (no visible windows)
3. Agents wait in `idle` state for API task assignment
4. Health check ensures successful startup

**Stop daemon:**
```bash
npm run stop:daemon
```

### Auto-Start on System Boot (LaunchAgent)

Load the LaunchAgent:
```bash
launchctl load ~/Library/LaunchAgents/com.sensand.orchestra-lite.plist
```

Start manually:
```bash
launchctl start com.sensand.orchestra-lite
```

Check status:
```bash
launchctl list | grep orchestra-lite
```

Unload (disable auto-start):
```bash
launchctl unload ~/Library/LaunchAgents/com.sensand.orchestra-lite.plist
```

### View the dashboard
Open http://localhost:3770/dashboard in your browser

The dashboard shows:
- **Terminal ID** (e.g., `ttys009` or `N/A` for daemon mode)
- **Agent ID** and **Role** (orchestrator/backend/frontend)
- **State** (idle/working/finished/error)
- **Current Task** (truncated to 160 chars)
- **Last Updated** timestamp

## Task Assignment

Assign tasks to agents via the REST API:

### Backend Task Example (Terminal Output Only)
```bash
curl -X POST http://localhost:3770/agents/update \
  -H "Content-Type: application/json" \
  -d '{
    "agentId": "backend-agent",
    "state": "working",
    "currentTask": "Create an Express+TS API for /metrics with GET /metrics and GET /metrics/:id, in-memory store, and seed() data."
  }'
```

### Backend Task with File Output
To enable file output, prefix the task with `[ALLOW_WRITE]`:

```bash
curl -X POST http://localhost:3770/agents/update \
  -H "Content-Type: application/json" \
  -d '{
    "agentId": "backend-agent",
    "state": "working",
    "currentTask": "[ALLOW_WRITE]Create an Express+TS API for /metrics with GET /metrics and GET /metrics/:id, in-memory store, and seed() data."
  }'
```

When `[ALLOW_WRITE]` is present:
- Agent output is written to `./output/<role>-<task-slug>-<timestamp>.txt`
- Output directory is created automatically
- Full Claude response is saved (not truncated)
- Terminal output is still displayed

### Frontend Task Example
```bash
curl -X POST http://localhost:3770/agents/update \
  -H "Content-Type: application/json" \
  -d '{
    "agentId": "frontend-agent",
    "state": "working",
    "currentTask": "Build a React+TS Dashboard that calls /metrics, renders 4 cards and a line chart, with useInterval refresh."
  }'
```

### Coordinated Tasks
Both agents can work in parallel on related tasks. The orchestrator manages state, while each agent executes independently in its terminal window.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `ANTHROPIC_API_KEY` | _(required)_ | Your Anthropic API key |
| `OBSERVABILITY_URL` | `http://localhost:3770` | Observability server URL |
| `OBSERVABILITY_PORT` | `3770` | Port for observability server |
| `ORCHESTRATOR_MODEL` | `claude-sonnet-4-5-20250929` | Model for orchestrator |
| `SUBAGENT_MODEL` | `claude-sonnet-4-5-20250929` | Model for sub-agents |
| `OUTPUT_MAX_CHARS` | `50000` | Max chars before truncating terminal output |

## Project Structure

```
orchestra-lite/
├── src/
│   ├── agents/
│   │   ├── orchestrator.ts      # Main orchestrator logic
│   │   ├── subagent.ts          # Sub-agent execution engine
│   │   └── terminal-spawner.ts  # iTerm2/Terminal.app spawning
│   ├── api/
│   │   ├── server.ts            # Express observability server
│   │   └── state.ts             # In-memory state manager
│   ├── types/
│   │   └── agent.ts             # TypeScript type definitions
│   └── index.ts                 # Entry point
├── dist/                        # Compiled JavaScript (generated)
├── spawn-agent.sh               # Wrapper script for env loading
├── .env                         # Environment configuration
└── package.json
```

## API Reference

### GET /agents
Returns all agent statuses as JSON.

**Response:**
```json
{
  "timestamp": "2025-10-03T00:00:00.000Z",
  "count": 3,
  "agents": [
    {
      "id": "orchestrator",
      "role": "orchestrator",
      "state": "idle",
      "currentTask": "",
      "terminalSession": "ttys001",
      "createdAt": "2025-10-03T00:00:00.000Z",
      "updatedAt": "2025-10-03T00:00:00.000Z"
    }
  ]
}
```

### POST /agents/update
Update agent state (orchestrator-only).

**Request:**
```json
{
  "agentId": "backend-agent",
  "state": "working",
  "currentTask": "Create REST API...",
  "error": "optional error message",
  "terminalSession": "ttys009"
}
```

### GET /dashboard
HTML dashboard with auto-refresh (every 2s). V2 includes:
- Summary bar: Agents, Running, Succeeded, Failed, Uptime
- Enhanced table: Tasks (ok/total), Last(ms), Avg(ms), p95(ms), Tokens (in/out)
- Log links: Direct access to agent logs

### GET /healthz
Lightweight health check endpoint (returns `ok`).

### V2 Metrics & Logs Endpoints

#### GET /metrics
Global metrics snapshot.

**Response:**
```json
{
  "uptimeSec": 1234,
  "agents": {
    "backend-agent": {
      "tasksTotal": 7,
      "tasksRunning": 0,
      "tasksFailed": 1,
      "avgMs": 2180,
      "lastMs": 1540,
      "tokensIn": 12500,
      "tokensOut": 8300
    }
  }
}
```

#### GET /metrics/:agentId
Per-agent detailed metrics.

**Response:**
```json
{
  "agentId": "backend-agent",
  "tasksTotal": 7,
  "tasksSucceeded": 6,
  "tasksFailed": 1,
  "running": false,
  "avgMs": 2180,
  "p95Ms": 4100,
  "lastStart": "2025-10-04T12:34:00.000Z",
  "lastEnd": "2025-10-04T12:34:05.000Z",
  "tokensIn": 12500,
  "tokensOut": 8300
}
```

#### GET /logs/:agentId
Tail agent logs (default 200 lines, max 1000).

**Query Parameters:**
- `tail` (optional): Number of lines to return (default: 200, max: 1000)
- `error` (optional): Set to `true` to read `.err.log` instead of `.out.log`

**Response:**
```json
{
  "agentId": "backend-agent",
  "tail": 200,
  "lines": [
    "📥 [BACKEND] Received new task!",
    "[backend] Starting task: Create API...",
    "[backend] Task completed"
  ]
}
```

**Examples:**
```bash
# Get last 200 lines of backend agent stdout
curl http://localhost:3770/logs/backend-agent?tail=200

# Get last 50 lines of frontend agent stderr
curl http://localhost:3770/logs/frontend-agent?tail=50&error=true

# Get orchestrator logs
curl http://localhost:3770/logs/orchestrator
```

## Design Principles

### MVP Exclusions
- ❌ No WebSockets (HTTP polling only)
- ❌ No database/persistence (in-memory state)
- ❌ No knowledge graph integration
- ❌ No complex task graphs or dependencies
- ❌ No agent-to-agent direct communication

### MVP Inclusions
- ✅ Visible terminal windows per agent
- ✅ HTTP-based IPC via polling
- ✅ Simple state machine (idle → working → finished/error)
- ✅ Lightweight observability dashboard
- ✅ Auto-approval of all sub-agent actions
- ✅ TTY session tracking
- ✅ Optional file output (`[ALLOW_WRITE]` flag)

## Troubleshooting

### Agents not spawning
- Ensure `spawn-agent.sh` is executable: `chmod +x spawn-agent.sh`
- Check that `.env` file exists with valid `ANTHROPIC_API_KEY`
- Verify TypeScript is compiled: `npm run build`

### No output in agent terminals
- Check that `OUTPUT_MAX_CHARS` is not set too low
- Verify agents are receiving tasks via dashboard
- Confirm API key is valid

### Dashboard shows "N/A" for TTY
- **This is expected behavior** when agents run in spawned terminal windows
- The `tty` command may not detect proper TTY in AppleScript-launched terminals
- "N/A" indicates the TTY could not be determined (cosmetic only, doesn't affect functionality)
- Orchestrator always shows `null` as it runs in the main terminal

### File output not working
- Verify task includes `[ALLOW_WRITE]` prefix
- Check `./output` directory permissions
- Confirm agent reached "finished" state (file written at completion)

## V2 Roadmap (Future)

Potential enhancements behind feature flags:
- Agent relationship graph visualization
- Task lineage tracking (parent/child tasks)
- Retry logic with exponential backoff
- Controlled file writes (orchestrator-only WRITE: convention)
- Health ping heartbeats (green/amber/red status)
- Optional SSE/WebSocket toggle for live updates

## License

MIT
