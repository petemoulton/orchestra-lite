import express from 'express';
import { stateManager } from './state.js';
import { AgentState } from '../types/agent.js';
import * as fs from 'fs/promises';
import * as path from 'path';

const app = express();
app.use(express.json());

// GET /healthz - Lightweight health check
app.get('/healthz', (req, res) => {
  res.status(200).send('ok');
});

// GET /agents - Return all agent statuses
app.get('/agents', (req, res) => {
  const agents = stateManager.getAllAgents();
  res.json({
    timestamp: new Date().toISOString(),
    count: agents.length,
    agents,
  });
});

// POST /agents/update - Update agent state (orchestrator-only)
app.post('/agents/update', (req, res) => {
  const { agentId, state, currentTask, error, terminalSession } = req.body;

  if (!agentId || !state) {
    return res.status(400).json({ error: 'Missing required fields: agentId, state' });
  }

  try {
    stateManager.updateAgentState(agentId, state as AgentState, currentTask, error, terminalSession);
    res.json({ success: true, agent: stateManager.getAgent(agentId) });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

// POST /stats/task-start - Notify task start
app.post('/stats/task-start', (req, res) => {
  const { agentId } = req.body;
  if (!agentId) {
    return res.status(400).json({ error: 'Missing agentId' });
  }
  stateManager.taskStart(agentId);
  res.json({ success: true });
});

// POST /stats/task-complete - Notify task completion
app.post('/stats/task-complete', (req, res) => {
  const { agentId, tokensIn, tokensOut } = req.body;
  if (!agentId) {
    return res.status(400).json({ error: 'Missing agentId' });
  }
  stateManager.taskComplete(agentId, tokensIn || 0, tokensOut || 0);
  res.json({ success: true });
});

// POST /stats/task-fail - Notify task failure
app.post('/stats/task-fail', (req, res) => {
  const { agentId } = req.body;
  if (!agentId) {
    return res.status(400).json({ error: 'Missing agentId' });
  }
  stateManager.taskFail(agentId);
  res.json({ success: true });
});

// GET /metrics - Global metrics snapshot
app.get('/metrics', (req, res) => {
  const allStats = stateManager.getAllStats();
  const agents: Record<string, any> = {};

  Object.keys(allStats).forEach((agentId) => {
    const stats = allStats[agentId];
    const avgMs = stats.samples > 0 ? Math.round(stats.sumMs / stats.samples) : 0;

    agents[agentId] = {
      tasksTotal: stats.tasksTotal,
      tasksRunning: stats.running ? 1 : 0,
      tasksFailed: stats.tasksFailed,
      avgMs,
      lastMs: stats.lastMs || 0,
      tokensIn: stats.tokensIn,
      tokensOut: stats.tokensOut,
    };
  });

  res.json({
    uptimeSec: stateManager.getUptimeSeconds(),
    agents,
  });
});

// GET /metrics/:agentId - Per-agent metrics detail
app.get('/metrics/:agentId', (req, res) => {
  const { agentId } = req.params;
  const stats = stateManager.getStats(agentId);

  if (!stats) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const avgMs = stats.samples > 0 ? Math.round(stats.sumMs / stats.samples) : 0;
  const p95Ms = stateManager.getP95(agentId) || 0;

  const lastStart = stats.lastStart ? new Date(stats.lastStart).toISOString() : undefined;
  const lastEnd = stats.lastEnd ? new Date(stats.lastEnd).toISOString() : undefined;

  res.json({
    agentId,
    tasksTotal: stats.tasksTotal,
    tasksSucceeded: stats.tasksSucceeded,
    tasksFailed: stats.tasksFailed,
    running: stats.running,
    avgMs,
    p95Ms,
    lastStart,
    lastEnd,
    tokensIn: stats.tokensIn,
    tokensOut: stats.tokensOut,
  });
});

// GET /logs/:agentId - Tail agent logs
app.get('/logs/:agentId', async (req, res) => {
  const { agentId } = req.params;
  const tail = Math.min(parseInt(req.query.tail as string) || 200, 1000);
  const useErrorLog = req.query.error === 'true';

  const logsDir = path.join(process.cwd(), 'logs');
  const logFile = useErrorLog ? `${agentId}.err.log` : `${agentId}.out.log`;
  const logPath = path.join(logsDir, logFile);

  try {
    const content = await fs.readFile(logPath, 'utf-8');
    const lines = content.split('\n');
    const tailedLines = lines.slice(-tail);

    res.json({
      agentId,
      tail,
      lines: tailedLines,
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return res.status(404).json({ error: 'Log file not found' });
    }
    res.status(500).json({ error: 'Failed to read log file' });
  }
});

// Serve dashboard HTML
app.get('/dashboard', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Orchestra-lite Dashboard</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'SF Mono', 'Monaco', 'Courier New', monospace;
      background: #0d1117;
      color: #c9d1d9;
      padding: 20px;
    }
    h1 {
      margin-bottom: 20px;
      color: #58a6ff;
      font-size: 24px;
    }
    .refresh-info {
      margin-bottom: 15px;
      color: #8b949e;
      font-size: 12px;
    }
    .summary-bar {
      display: flex;
      gap: 24px;
      margin-bottom: 20px;
      padding: 16px;
      background: #161b22;
      border-radius: 6px;
      font-size: 14px;
    }
    .summary-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .summary-item strong {
      color: #58a6ff;
    }
    .log-link {
      color: #58a6ff;
      text-decoration: none;
      font-size: 11px;
      margin-left: 8px;
    }
    .log-link:hover {
      text-decoration: underline;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: #161b22;
      border-radius: 6px;
      overflow: hidden;
    }
    th, td {
      padding: 12px 16px;
      text-align: left;
      border-bottom: 1px solid #21262d;
    }
    th {
      background: #0d1117;
      color: #58a6ff;
      font-weight: 600;
      text-transform: uppercase;
      font-size: 12px;
      letter-spacing: 0.5px;
    }
    tr:last-child td {
      border-bottom: none;
    }
    .state-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
    }
    .state-idle { background: #1f6feb; color: white; }
    .state-working { background: #da3633; color: white; }
    .state-finished { background: #2ea043; color: white; }
    .state-error { background: #f85149; color: white; }
    .role-orchestrator {
      color: #f778ba;
      font-weight: 600;
    }
    .role-backend {
      color: #79c0ff;
      font-weight: 600;
    }
    .role-frontend {
      color: #d2a8ff;
      font-weight: 600;
    }
    .tty-cell {
      font-family: 'SF Mono', 'Monaco', monospace;
      color: #8b949e;
      font-size: 11px;
    }
    .error-msg {
      color: #f85149;
      font-size: 11px;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <h1>🎭 Orchestra-lite Dashboard v2</h1>
  <div class="refresh-info">Last updated: <span id="timestamp">--</span> | Auto-refresh every 2s</div>

  <div class="summary-bar" id="summary-bar">
    <div class="summary-item">Agents: <strong id="sum-agents">--</strong></div>
    <div class="summary-item">Running: <strong id="sum-running">--</strong></div>
    <div class="summary-item">Succeeded: <strong id="sum-succeeded">--</strong></div>
    <div class="summary-item">Failed: <strong id="sum-failed">--</strong></div>
    <div class="summary-item">Uptime: <strong id="sum-uptime">--</strong></div>
  </div>

  <table id="agents-table">
    <thead>
      <tr>
        <th>Terminal</th>
        <th>Agent ID</th>
        <th>Role</th>
        <th>State</th>
        <th>Tasks</th>
        <th>Last(ms)</th>
        <th>Avg(ms)</th>
        <th>p95(ms)</th>
        <th>Tokens</th>
        <th>Current Task</th>
        <th>Logs</th>
      </tr>
    </thead>
    <tbody id="agents-body">
      <tr><td colspan="11" style="text-align: center; color: #8b949e;">Loading...</td></tr>
    </tbody>
  </table>

  <script>
    function formatTime(date) {
      return new Date(date).toLocaleTimeString();
    }

    function formatUptime(seconds) {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      return \`\${h.toString().padStart(2,'0')}:\${m.toString().padStart(2,'0')}:\${s.toString().padStart(2,'0')}\`;
    }

    let metricsCache = {};

    async function fetchData() {
      try {
        // Fetch agents and metrics in parallel
        const [agentsRes, metricsRes] = await Promise.all([
          fetch('/agents'),
          fetch('/metrics')
        ]);

        const agentsData = await agentsRes.json();
        const metricsData = await metricsRes.json();
        metricsCache = metricsData.agents;

        // Update timestamp
        document.getElementById('timestamp').textContent = formatTime(agentsData.timestamp);

        // Update summary bar
        const totalAgents = agentsData.agents.length;
        let totalRunning = 0;
        let totalSucceeded = 0;
        let totalFailed = 0;

        Object.values(metricsCache).forEach(stats => {
          totalRunning += stats.tasksRunning;
          totalSucceeded += (stats.tasksTotal - stats.tasksFailed - stats.tasksRunning);
          totalFailed += stats.tasksFailed;
        });

        document.getElementById('sum-agents').textContent = totalAgents;
        document.getElementById('sum-running').textContent = totalRunning;
        document.getElementById('sum-succeeded').textContent = totalSucceeded;
        document.getElementById('sum-failed').textContent = totalFailed;
        document.getElementById('sum-uptime').textContent = formatUptime(metricsData.uptimeSec || 0);

        // Update agents table
        const tbody = document.getElementById('agents-body');
        if (agentsData.agents.length === 0) {
          tbody.innerHTML = '<tr><td colspan="11" style="text-align: center; color: #8b949e;">No agents running</td></tr>';
          return;
        }

        // Fetch p95 for each agent
        const p95Promises = agentsData.agents.map(agent =>
          fetch(\`/metrics/\${agent.id}\`)
            .then(r => r.json())
            .catch(() => ({ agentId: agent.id, p95Ms: 0 }))
        );
        const p95Data = await Promise.all(p95Promises);
        const p95Map = {};
        p95Data.forEach(d => { p95Map[d.agentId] = d.p95Ms || 0; });

        tbody.innerHTML = agentsData.agents.map(agent => {
          const stats = metricsCache[agent.id] || {};
          const p95 = p95Map[agent.id] || 0;

          const errorRow = agent.error
            ? \`<div class="error-msg">Error: \${agent.error}</div>\`
            : '';

          const taskPreview = agent.currentTask
            ? (agent.currentTask.length > 100
                ? agent.currentTask.substring(0, 100) + '…'
                : agent.currentTask)
            : '<em>No task</em>';

          const roleClass = agent.role === 'orchestrator'
            ? 'role-orchestrator'
            : agent.role === 'backend'
            ? 'role-backend'
            : 'role-frontend';

          const tasksOk = (stats.tasksTotal || 0) - (stats.tasksFailed || 0) - (stats.tasksRunning || 0);

          return \`
            <tr>
              <td class="tty-cell">\${agent.terminalSession || 'N/A'}</td>
              <td><code>\${agent.id}</code></td>
              <td><span class="\${roleClass}">\${agent.role}</span></td>
              <td><span class="state-badge state-\${agent.state}">\${agent.state}</span></td>
              <td>\${tasksOk}/\${stats.tasksTotal || 0}</td>
              <td>\${stats.lastMs || 0}</td>
              <td>\${stats.avgMs || 0}</td>
              <td>\${p95}</td>
              <td>\${stats.tokensIn || 0}/\${stats.tokensOut || 0}</td>
              <td>\${taskPreview}\${errorRow}</td>
              <td><a href="/logs/\${agent.id}?tail=200" target="_blank" class="log-link">View</a></td>
            </tr>
          \`;
        }).join('');
      } catch (err) {
        console.error('Failed to fetch data:', err);
      }
    }

    // Initial fetch
    fetchData();

    // Auto-refresh every 2 seconds
    setInterval(fetchData, 2000);
  </script>
</body>
</html>
  `);
});

const PORT = process.env.OBSERVABILITY_PORT || 3770;

export function startServer() {
  app.listen(PORT, () => {
    console.log(`🎭 Observability server running at http://localhost:${PORT}`);
    // Output clickable URL using OSC 8 hyperlink format (works in iTerm2, modern terminals)
    console.log(`📊 Dashboard: \x1b]8;;http://localhost:${PORT}/dashboard\x1b\\http://localhost:${PORT}/dashboard\x1b]8;;\x1b\\`);
  });
}

// If run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  startServer();
}
