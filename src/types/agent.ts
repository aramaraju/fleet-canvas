export type AgentStatus = 'working' | 'idle' | 'blocked' | 'done' | 'error'

export interface AgentCost {
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimatedUSD: number
  isEstimate: boolean
}

export interface Agent {
  id: string
  repoPath: string
  branch: string
  worktreePath: string
  task: string
  status: AgentStatus
  summary: string
  cost: AgentCost
  logPath: string
  createdAt: number
  updatedAt: number
}

export interface AgentOutput {
  agentId: string
  data: string
  timestamp: number
}

// WebSocket message types
export type WsMessage =
  | { type: 'agents'; agents: Agent[] }
  | { type: 'agent:update'; agent: Agent }
  | { type: 'agent:output'; agentId: string; data: string; timestamp: number }
  | { type: 'agent:removed'; agentId: string }
  | { type: 'error'; message: string }

export type WsCommand =
  | { type: 'add'; repoPath: string; task: string; branch?: string }
  | { type: 'stop'; agentId: string }
  | { type: 'restart'; agentId: string }
  | { type: 'remove'; agentId: string }
  | { type: 'subscribe:output'; agentId: string }
  | { type: 'unsubscribe:output'; agentId: string }
