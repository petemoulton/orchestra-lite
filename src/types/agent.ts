export type AgentRole = 'orchestrator' | 'backend' | 'frontend';

export type AgentState = 'idle' | 'working' | 'finished' | 'error';

export interface AgentStats {
  tasksTotal: number;
  tasksSucceeded: number;
  tasksFailed: number;
  running: boolean;
  lastStart?: number;   // epoch ms
  lastEnd?: number;     // epoch ms
  lastMs?: number;
  sumMs: number;
  samples: number;      // for avg
  p95Window: number[];  // ring buffer recent durations
  tokensIn: number;     // placeholder (later populate)
  tokensOut: number;    // placeholder (later populate)
}

export interface AgentStatus {
  id: string;
  role: AgentRole;
  state: AgentState;
  currentTask: string;
  createdAt: Date;
  updatedAt: Date;
  terminalSession?: string;
  error?: string;
  stats?: AgentStats;
}

export interface AgentMessage {
  type: 'task_assigned' | 'task_completed' | 'task_failed' | 'state_update';
  agentId: string;
  payload?: any;
  error?: string;
}

export interface TaskDefinition {
  id: string;
  description: string;
  assignedTo: AgentRole;
  dependencies?: string[];
}
