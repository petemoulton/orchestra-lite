import Anthropic from '@anthropic-ai/sdk';
import { AgentMessage, AgentRole } from '../types/agent.js';

interface SubAgentConfig {
  agentId: string;
  role: AgentRole;
  apiKey: string;
  model: string;
  observabilityUrl: string;
}

export class SubAgent {
  private client: Anthropic;
  private agentId: string;
  private role: AgentRole;
  private model: string;
  private observabilityUrl: string;
  private taskCheckInterval?: NodeJS.Timeout;
  private lastTaskProcessed: string = '';

  constructor(config: SubAgentConfig) {
    this.agentId = config.agentId;
    this.role = config.role;
    this.model = config.model;
    this.observabilityUrl = config.observabilityUrl;
    this.client = new Anthropic({ apiKey: config.apiKey });
  }

  async executeTask(taskDescription: string): Promise<void> {
    // Parse allowWrite flag from task description
    const allowWrite = taskDescription.startsWith('[ALLOW_WRITE]');
    const actualTask = allowWrite ? taskDescription.replace('[ALLOW_WRITE]', '') : taskDescription;

    // Notify task start
    await this.notifyTaskStart();

    this.sendMessage({
      type: 'state_update',
      agentId: this.agentId,
      payload: { state: 'working', task: actualTask },
    });

    try {
      console.log(`[${this.role}] Starting task: ${actualTask}`);
      if (allowWrite) {
        console.log(`[${this.role}] 📝 File output enabled`);
      }

      const promptText = `You are a ${this.role} agent. Complete this task: ${actualTask}`;
      const promptTokens = Math.floor(promptText.length / 4); // Rough estimate: 1 token ≈ 4 chars

      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 8000,
        messages: [
          {
            role: 'user',
            content: promptText,
          },
        ],
      });

      const result = response.content[0].type === 'text' ? response.content[0].text : '';
      const completionTokens = Math.floor(result.length / 4); // Rough estimate

      // Apply OUTPUT_MAX_CHARS guard to prevent runaway prints
      const maxChars = parseInt(process.env.OUTPUT_MAX_CHARS || '50000', 10);
      const displayResult = result.length > maxChars
        ? result.substring(0, maxChars) + `\n\n[Output truncated at ${maxChars} chars]`
        : result;

      console.log(`\n[${this.role}] Task completed:\n`);
      console.log('─'.repeat(80));
      console.log(displayResult);
      console.log('─'.repeat(80));

      // Optional: Write to file if allowWrite is enabled
      if (allowWrite) {
        await this.writeResultToFile(actualTask, result);
      }

      // Notify task completion with token counts
      await this.notifyTaskComplete(promptTokens, completionTokens);

      this.sendMessage({
        type: 'task_completed',
        agentId: this.agentId,
        payload: { result },
      });

      this.sendMessage({
        type: 'state_update',
        agentId: this.agentId,
        payload: { state: 'finished', task: taskDescription },
      });
    } catch (error) {
      console.error(`[${this.role}] Task failed:`, error);

      // Notify task failure
      await this.notifyTaskFail();

      this.sendMessage({
        type: 'task_failed',
        agentId: this.agentId,
        error: (error as Error).message,
      });

      this.sendMessage({
        type: 'state_update',
        agentId: this.agentId,
        payload: { state: 'error', task: taskDescription, error: (error as Error).message },
      });
    }
  }

  private async sendStateUpdate(state: string, task: string, error?: string, terminalSession?: string): Promise<void> {
    try {
      await fetch(`${this.observabilityUrl}/agents/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: this.agentId,
          state,
          currentTask: task,
          error,
          terminalSession,
        }),
      });
    } catch (err) {
      console.error(`[${this.role}] Failed to send state update:`, err);
    }
  }

  private sendMessage(message: AgentMessage): void {
    // Convert message to state update
    if (message.type === 'state_update') {
      const { state, task, error } = message.payload;
      this.sendStateUpdate(state, task, error);
    }
  }

  private async notifyTaskStart(): Promise<void> {
    try {
      await fetch(`${this.observabilityUrl}/stats/task-start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: this.agentId }),
      });
    } catch (err) {
      // Silently ignore - stats are non-critical
    }
  }

  private async notifyTaskComplete(tokensIn: number, tokensOut: number): Promise<void> {
    try {
      await fetch(`${this.observabilityUrl}/stats/task-complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: this.agentId, tokensIn, tokensOut }),
      });
    } catch (err) {
      // Silently ignore - stats are non-critical
    }
  }

  private async notifyTaskFail(): Promise<void> {
    try {
      await fetch(`${this.observabilityUrl}/stats/task-fail`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: this.agentId }),
      });
    } catch (err) {
      // Silently ignore - stats are non-critical
    }
  }

  async listen(): Promise<void> {
    // Parse daemon mode flag
    const isDaemon = process.argv.includes('--daemon');

    // Get stable TTY ID via tty CLI
    let terminalSession = 'N/A';
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      const { stdout } = await execAsync('tty');
      const ttyPath = stdout.trim();

      // Extract ttysNNN from /dev/ttysNNN
      const match = ttyPath.match(/\/dev\/(ttys\d+)/);
      if (match && match[1]) {
        terminalSession = match[1];
      } else {
        // If not in expected format, use the whole path without /dev/
        terminalSession = ttyPath.replace('/dev/', '') || 'N/A';
      }
    } catch (err) {
      // If tty command fails, mark as N/A (not available)
      terminalSession = 'N/A';
    }

    // Suppress banners in daemon mode
    if (!isDaemon) {
      console.log(`\n🤖 [${this.role.toUpperCase()}] Agent ${this.agentId} ready and listening`);
      console.log(`📡 Connected to observability server: ${this.observabilityUrl}`);
      console.log(`🖥️  Terminal session: ${terminalSession}`);
      console.log(`⏳ Waiting for tasks...\n`);
    }

    // Register terminal session with orchestrator
    await this.sendStateUpdate('idle', 'Waiting for tasks', undefined, terminalSession);

    // Poll observability server for task assignments
    this.taskCheckInterval = setInterval(async () => {
      try {
        const response = await fetch(`${this.observabilityUrl}/agents`);
        const data: any = await response.json();
        const myAgent = data.agents.find((a: any) => a.id === this.agentId);

        if (myAgent && myAgent.state === 'working' && myAgent.currentTask) {
          // Check if this is a NEW task (different from last one processed)
          if (myAgent.currentTask !== this.lastTaskProcessed) {
            console.log(`\n📥 [${this.role.toUpperCase()}] Received new task!`);
            this.lastTaskProcessed = myAgent.currentTask;
            await this.executeTask(myAgent.currentTask);
          }
        }
      } catch (error) {
        // Silently ignore polling errors
      }
    }, 1000);
  }

  stop(): void {
    if (this.taskCheckInterval) {
      clearInterval(this.taskCheckInterval);
    }
  }

  private async writeResultToFile(task: string, result: string): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');

      // Generate filename from task description and timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const taskSlug = task
        .substring(0, 50)
        .replace(/[^a-zA-Z0-9]/g, '-')
        .toLowerCase();
      const filename = `${this.role}-${taskSlug}-${timestamp}.txt`;
      const filepath = path.join(process.cwd(), 'output', filename);

      // Ensure output directory exists
      await fs.mkdir(path.join(process.cwd(), 'output'), { recursive: true });

      // Write result to file
      await fs.writeFile(filepath, result, 'utf-8');

      console.log(`[${this.role}] 📁 Result written to: ${filepath}`);
    } catch (error) {
      console.error(`[${this.role}] ❌ Failed to write result to file:`, error);
    }
  }
}

// Entry point for spawned child process
if (process.argv[2] === 'spawn') {
  const agentId = process.argv[3];
  const role = process.argv[4] as AgentRole;
  const apiKey = process.env.ANTHROPIC_API_KEY!;
  const model = process.env.SUBAGENT_MODEL || 'claude-sonnet-4-5-20250929';
  const observabilityUrl = process.env.OBSERVABILITY_URL || 'http://localhost:3770';
  const isDaemon = process.argv.includes('--daemon');

  const agent = new SubAgent({ agentId, role, apiKey, model, observabilityUrl });
  agent.listen();

  // Graceful shutdown handlers
  const gracefulShutdown = async () => {
    if (!isDaemon) {
      console.log(`\n\n👋 [${role}] Shutting down...`);
    }
    agent.stop();
    // Flush any pending buffers
    await new Promise(resolve => setTimeout(resolve, 100));
    process.exit(0);
  };

  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}
