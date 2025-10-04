import 'dotenv/config';
import { Orchestrator } from './agents/orchestrator.js';
import { startServer } from './api/server.js';

// Track child PIDs for graceful shutdown
const childPids: number[] = [];

async function main() {
  const isDaemon = process.env.NODE_ENV === 'production';

  if (!isDaemon) {
    console.log('🎭 Orchestra-lite starting...\n');
  }

  // Start observability server
  startServer();

  if (!isDaemon) {
    console.log('\n⏳ Waiting for observability server to start...\n');
  }
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Initialize orchestrator
  const orchestrator = new Orchestrator();

  // Spawn sub-agents in background
  if (isDaemon) {
    // Background daemon mode
    const backendPid = await orchestrator.spawnSubAgentBackground('backend-agent', 'backend');
    const frontendPid = await orchestrator.spawnSubAgentBackground('frontend-agent', 'frontend');
    childPids.push(backendPid, frontendPid);
  } else {
    // Development mode with visible terminals
    console.log('🖥️  Spawning agents in new terminal windows...\n');
    await orchestrator.spawnSubAgent('backend-agent', 'backend');
    await orchestrator.spawnSubAgent('frontend-agent', 'frontend');

    console.log('\n⏳ Waiting for agents to connect...\n');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Demo tasks (only in dev mode)
    console.log('\n--- Testing Parallel Task Execution ---\n');
    orchestrator.assignTasksInParallel([
      {
        agentId: 'backend-agent',
        task: 'Design a RESTful API schema for a task management system with endpoints for creating, reading, updating, and deleting tasks.',
      },
      {
        agentId: 'frontend-agent',
        task: 'Design a responsive UI component structure for a task management dashboard including task list, task details, and task creation form.',
      },
    ]);

    await new Promise(resolve => setTimeout(resolve, 15000));

    console.log('\n--- Testing Sequential Task Execution ---\n');
    await orchestrator.assignTasksSequentially([
      {
        agentId: 'backend-agent',
        task: 'Define the database schema for storing user authentication data including tables, fields, and relationships.',
      },
      {
        agentId: 'frontend-agent',
        task: 'Based on standard authentication flows, design a login form component with username, password fields, and error handling.',
      },
    ]);

    console.log('\n--- All tasks completed ---\n');
  }

  // Output dashboard URL
  const port = process.env.OBSERVABILITY_PORT || 3770;
  if (!isDaemon) {
    console.log(`\n📊 Dashboard: \x1b]8;;http://localhost:${port}/dashboard\x1b\\http://localhost:${port}/dashboard\x1b]8;;\x1b\\\n`);
  }

  // Graceful shutdown handlers
  const gracefulShutdown = async (signal: string) => {
    if (!isDaemon) {
      console.log(`\n\nReceived ${signal}, shutting down gracefully...`);
    }

    // Send SIGTERM to all child processes
    for (const pid of childPids) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch (err) {
        // Process may already be dead
      }
    }

    // Wait 5 seconds for graceful shutdown
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Force kill any remaining processes
    for (const pid of childPids) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch (err) {
        // Process already dead
      }
    }

    orchestrator.shutdown();
    process.exit(0);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
