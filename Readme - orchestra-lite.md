# Orchestra-lite

Multi-agent orchestration MVP with observability. Demonstrates orchestrator → sub-agent delegation using Claude SDK with minimal infrastructure.

## Features

✅ **Orchestrator Agent** - Manages backend + frontend sub-agents
✅ **Parent-Child IPC** - Direct message passing between orchestrator and sub-agents
✅ **In-Memory State Management** - No database, runtime-only state
✅ **Observability Dashboard** - Lightweight HTML page with auto-refresh
✅ **Parallel + Sequential Tasks** - Demonstrates both execution patterns
✅ **Auto-Approval** - Orchestrator approves tool calls (no user intervention)

## Architecture

```
User Terminal → Orchestrator Agent (Claude SDK)
   ├─ Backend Agent (child process)
   └─ Frontend Agent (child process)

Observability API (Express on port 3770)
   ├─ GET /agents → JSON state snapshot
   ├─ POST /agents/update → State updates
   └─ GET /dashboard → HTML dashboard
```

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY
```

### 3. Build

```bash
npm run build
```

### 4. Run

```bash
npm run dev
```

The orchestrator will:
1. Start the observability server on port 3770
2. Spawn backend and frontend agents as child processes
3. Execute parallel tasks (both agents work simultaneously)
4. Execute sequential tasks (backend → frontend)

### 5. View Dashboard

Open [http://localhost:3770/dashboard](http://localhost:3770/dashboard) to observe agent states in real-time.

## Project Structure

```
orchestra-lite/
├── src/
│   ├── agents/
│   │   ├── orchestrator.ts   # Main orchestrator logic
│   │   └── subagent.ts        # Sub-agent child process
│   ├── api/
│   │   ├── server.ts          # Express observability server
│   │   └── state.ts           # In-memory state manager
│   ├── types/
│   │   └── agent.ts           # TypeScript type definitions
│   └── index.ts               # Entry point
├── package.json
├── tsconfig.json
└── .env.example
```

## State Machine

```
idle → working → finished
       ↓
     error
```

## Exclusions (Not in MVP)

❌ TMUX / terminal multiplexing
❌ WebSockets / live streaming
❌ Database / persistent logging
❌ RAG / Knowledge Graph integration
❌ Advanced tool approval logic

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `ANTHROPIC_API_KEY` | - | Your Anthropic API key (required) |
| `OBSERVABILITY_PORT` | 3770 | Port for observability server |
| `ORCHESTRATOR_MODEL` | claude-sonnet-4-5-20250929 | Model for orchestrator |
| `SUBAGENT_MODEL` | claude-sonnet-4-5-20250929 | Model for sub-agents |

## Development

### Run in Dev Mode

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Run Observability Server Only

```bash
npm run observability
```

## Ports

- **3770-3779**: Orchestra-lite block (registered in port registry)
- **3770**: Observability server (default)

## Future Extensions (Post-MVP)

- WebSockets for live dashboard updates
- Knowledge Graph integration for richer context
- Additional agent roles (docs, test, debug)
- Advanced tool approval rules (read/write separation)
- Persistent logging and analytics

## License

MIT
