import { AgentRole, TaskDefinition } from '../types/agent.js';
import { stateManager } from '../api/state.js';
import { TerminalSpawner } from './terminal-spawner.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class Orchestrator {
  private subAgentIds: Set<string> = new Set();
  private taskQueue: TaskDefinition[] = [];
  private completedTasks: Set<string> = new Set();
  private workingDir: string;
  private projectName: string;

  constructor(projectName: string = 'Orchestra-lite') {
    // Create orchestrator's own status
    stateManager.createAgent('orchestrator', 'orchestrator');
    stateManager.updateAgentState('orchestrator', 'idle', 'Orchestrator initialized');

    // Get project root directory
    this.workingDir = path.resolve(__dirname, '../..');
    this.projectName = projectName;
  }

  async spawnSubAgent(agentId: string, role: AgentRole): Promise<void> {
    console.log(`[Orchestrator] 🚀 Spawning ${role} agent in new terminal: ${agentId}`);

    // Register agent in state manager
    stateManager.createAgent(agentId, role);

    // Spawn in new terminal window
    try {
      await TerminalSpawner.spawnInTerminal({
        agentId,
        role,
        projectName: this.projectName,
        workingDir: this.workingDir,
      });

      this.subAgentIds.add(agentId);
      console.log(`[Orchestrator] ✅ Terminal spawned for ${role} agent`);
    } catch (error) {
      console.error(`[Orchestrator] ❌ Failed to spawn terminal for ${agentId}:`, error);
      stateManager.updateAgentState(agentId, 'error', '', (error as Error).message);
    }
  }

  async spawnSubAgentBackground(agentId: string, role: AgentRole): Promise<number> {
    const { spawn } = await import('child_process');
    const fs = await import('fs/promises');
    const pathModule = await import('path');

    // Ensure logs directory exists
    const logsDir = pathModule.join(this.workingDir, 'logs');
    await fs.mkdir(logsDir, { recursive: true });

    // Open log files
    const fsSync = await import('fs');
    const outLog = pathModule.join(logsDir, `${agentId}.out.log`);
    const errLog = pathModule.join(logsDir, `${agentId}.err.log`);
    const outFd = fsSync.openSync(outLog, 'a');
    const errFd = fsSync.openSync(errLog, 'a');

    // Path to compiled subagent
    const subagentPath = pathModule.join(this.workingDir, 'dist', 'agents', 'subagent.js');

    // Spawn detached background process
    const child = spawn(
      process.execPath,
      [subagentPath, 'spawn', agentId, role, '--daemon'],
      {
        cwd: this.workingDir,
        env: { ...process.env },
        detached: true,
        stdio: ['ignore', outFd, errFd],
      }
    );

    child.unref();

    // Register agent in state manager
    stateManager.createAgent(agentId, role);
    this.subAgentIds.add(agentId);

    return child.pid!;
  }

  assignTask(agentId: string, task: string, allowWrite: boolean = false): void {
    if (!this.subAgentIds.has(agentId)) {
      console.error(`[Orchestrator] Agent ${agentId} not found`);
      return;
    }

    console.log(`[Orchestrator] 📋 Assigning task to ${agentId}:`);
    console.log(`   → ${task.substring(0, 80)}${task.length > 80 ? '...' : ''}`);
    if (allowWrite) {
      console.log(`   📝 File output enabled`);
    }

    // Encode allowWrite flag in task description (will be parsed by subagent)
    const taskPayload = allowWrite ? `[ALLOW_WRITE]${task}` : task;

    // Update agent state - the sub-agent will poll and pick up the task
    stateManager.updateAgentState(agentId, 'working', taskPayload);
  }

  assignTasksInParallel(tasks: Array<{ agentId: string; task: string; allowWrite?: boolean }>): void {
    console.log('[Orchestrator] Assigning tasks in parallel');
    stateManager.updateAgentState('orchestrator', 'working', 'Coordinating parallel tasks');

    tasks.forEach(({ agentId, task, allowWrite }) => {
      this.assignTask(agentId, task, allowWrite);
    });
  }

  async assignTasksSequentially(tasks: Array<{ agentId: string; task: string; allowWrite?: boolean }>): Promise<void> {
    console.log('[Orchestrator] Assigning tasks sequentially');
    stateManager.updateAgentState('orchestrator', 'working', 'Coordinating sequential tasks');

    for (const { agentId, task, allowWrite } of tasks) {
      this.assignTask(agentId, task, allowWrite);

      // Wait for completion
      await this.waitForTaskCompletion(agentId);
    }

    stateManager.updateAgentState('orchestrator', 'finished', 'All sequential tasks completed');
  }

  private waitForTaskCompletion(agentId: string): Promise<void> {
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        const agent = stateManager.getAgent(agentId);
        if (agent && (agent.state === 'finished' || agent.state === 'error')) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
  }

  private processNextTask(): void {
    // Future enhancement: queue-based task processing
  }

  shutdown(): void {
    console.log('[Orchestrator] 🛑 Shutting down all agents');
    console.log('[Orchestrator] ℹ️  Please manually close agent terminal windows');
    this.subAgentIds.forEach((agentId) => {
      stateManager.deleteAgent(agentId);
    });
    this.subAgentIds.clear();
  }
}
