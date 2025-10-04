import { AgentStatus, AgentRole, AgentState, AgentStats } from '../types/agent.js';

class StateManager {
  private agents: Map<string, AgentStatus> = new Map();
  private startTime: number = Date.now();

  createAgent(id: string, role: AgentRole): AgentStatus {
    const agent: AgentStatus = {
      id,
      role,
      state: 'idle',
      currentTask: '',
      createdAt: new Date(),
      updatedAt: new Date(),
      stats: {
        tasksTotal: 0,
        tasksSucceeded: 0,
        tasksFailed: 0,
        running: false,
        sumMs: 0,
        samples: 0,
        p95Window: [],
        tokensIn: 0,
        tokensOut: 0,
      },
    };
    this.agents.set(id, agent);
    return agent;
  }

  updateAgentState(id: string, state: AgentState, currentTask: string = '', error?: string, terminalSession?: string): void {
    const agent = this.agents.get(id);
    if (!agent) {
      throw new Error(`Agent ${id} not found`);
    }
    agent.state = state;
    agent.currentTask = currentTask;
    agent.updatedAt = new Date();
    if (error) {
      agent.error = error;
    }
    if (terminalSession) {
      agent.terminalSession = terminalSession;
    }
  }

  getAgent(id: string): AgentStatus | undefined {
    return this.agents.get(id);
  }

  getAllAgents(): AgentStatus[] {
    return Array.from(this.agents.values());
  }

  deleteAgent(id: string): void {
    this.agents.delete(id);
  }

  reset(): void {
    this.agents.clear();
  }

  getUptimeSeconds(): number {
    return Math.floor((Date.now() - this.startTime) / 1000);
  }

  // Task lifecycle methods for stats tracking
  taskStart(agentId: string): void {
    const agent = this.agents.get(agentId);
    if (!agent || !agent.stats) return;

    agent.stats.running = true;
    agent.stats.lastStart = Date.now();
    agent.stats.tasksTotal++;
  }

  taskComplete(agentId: string, tokensIn: number = 0, tokensOut: number = 0): void {
    const agent = this.agents.get(agentId);
    if (!agent || !agent.stats) return;

    const now = Date.now();
    agent.stats.running = false;
    agent.stats.lastEnd = now;

    if (agent.stats.lastStart) {
      const duration = now - agent.stats.lastStart;
      agent.stats.lastMs = duration;
      agent.stats.sumMs += duration;
      agent.stats.samples++;

      // Add to p95 ring buffer (keep last 100 samples)
      agent.stats.p95Window.push(duration);
      if (agent.stats.p95Window.length > 100) {
        agent.stats.p95Window.shift();
      }
    }

    agent.stats.tasksSucceeded++;
    agent.stats.tokensIn += tokensIn;
    agent.stats.tokensOut += tokensOut;
  }

  taskFail(agentId: string): void {
    const agent = this.agents.get(agentId);
    if (!agent || !agent.stats) return;

    agent.stats.running = false;
    agent.stats.tasksFailed++;
  }

  getStats(agentId: string): AgentStats | undefined {
    const agent = this.agents.get(agentId);
    return agent?.stats;
  }

  getAllStats(): Record<string, AgentStats> {
    const stats: Record<string, AgentStats> = {};
    this.agents.forEach((agent, id) => {
      if (agent.stats) {
        stats[id] = agent.stats;
      }
    });
    return stats;
  }

  getP95(agentId: string): number | undefined {
    const agent = this.agents.get(agentId);
    if (!agent?.stats?.p95Window.length) return undefined;

    const sorted = [...agent.stats.p95Window].sort((a, b) => a - b);
    const idx = Math.floor(sorted.length * 0.95);
    return sorted[idx];
  }
}

export const stateManager = new StateManager();
