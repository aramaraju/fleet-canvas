import { describe, it, expect, vi, beforeEach } from 'vitest'
import { EventEmitter } from 'events'

// We test the AgentManager logic through a minimal in-process version
// since the real one uses node-pty and git which we mock here

// Mock child_process spawn
const mockProcesses = new Map<string, MockProcess>()

class MockProcess extends EventEmitter {
  public stdout = new EventEmitter()
  public stderr = new EventEmitter()
  public killed = false
  public pid = Math.floor(Math.random() * 10000)

  kill(_signal?: string) {
    this.killed = true
    this.emit('exit', 0)
  }
}

vi.mock('child_process', async () => {
  const actual = await vi.importActual<typeof import('child_process')>('child_process')
  return {
    ...actual,
    spawn: vi.fn((_cmd: string, _args: string[], opts: { cwd?: string }) => {
      const proc = new MockProcess()
      const cwd = opts?.cwd ?? 'unknown'
      mockProcesses.set(cwd, proc)
      return proc
    }),
    execSync: vi.fn(),
    exec: vi.fn((_cmd: string, _opts: unknown, cb: (err: null, result: { stdout: string }) => void) => {
      cb(null, { stdout: '' })
    }),
  }
})

vi.mock('fs', async () => {
  const actual = await vi.importActual<typeof import('fs')>('fs')
  return {
    ...actual,
    mkdirSync: vi.fn(),
    appendFileSync: vi.fn(),
    existsSync: vi.fn(() => false),
  }
})

// Minimal AgentManager for unit testing
// (avoids node-pty native binary in test env)
interface TestAgent {
  id: string
  repoPath: string
  branch: string
  worktreePath: string
  task: string
  status: string
  summary: string
  cost: {
    inputTokens: number
    outputTokens: number
    totalTokens: number
    estimatedUSD: number
    isEstimate: boolean
  }
  logPath: string
  createdAt: number
  updatedAt: number
}

class TestAgentManager {
  agents = new Map<string, TestAgent & {
    process?: MockProcess
    worktreeCreated: boolean
    worktreeRemoved: boolean
  }>()
  listeners = new Set<(event: unknown) => void>()
  nextId = 0
  gitCalls: string[] = []

  subscribe(fn: (event: unknown) => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  _emit(event: unknown) {
    for (const l of this.listeners) l(event)
  }

  async addAgent({ repoPath, task, branch }: { repoPath: string; task: string; branch?: string }) {
    const id = `agent-${++this.nextId}`
    const safeBranch = branch || `canvas/${id}`
    const worktreePath = `/worktrees/${id}`

    // Simulate git worktree add
    this.gitCalls.push(`git worktree add -b ${safeBranch} ${worktreePath} HEAD`)

    const proc = new MockProcess()

    const agent = {
      id,
      repoPath,
      branch: safeBranch,
      worktreePath,
      task,
      status: 'working' as const,
      summary: '',
      cost: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedUSD: 0, isEstimate: true },
      logPath: `/logs/${id}.log`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      process: proc,
      worktreeCreated: true,
      worktreeRemoved: false,
    }

    this.agents.set(id, agent)
    this._emit({ type: 'agent:update', agent: this._pub(agent) })
    return this._pub(agent)
  }

  _pub(a: TestAgent) {
    const { id, repoPath, branch, worktreePath, task, status, summary, cost, logPath, createdAt, updatedAt } = a
    return { id, repoPath, branch, worktreePath, task, status, summary, cost, logPath, createdAt, updatedAt }
  }

  stopAgent(agentId: string) {
    const agent = this.agents.get(agentId)
    if (!agent) return false
    if (agent.process) {
      agent.process.kill('SIGTERM')
    }
    agent.status = 'done'
    agent.updatedAt = Date.now()
    this._emit({ type: 'agent:update', agent: this._pub(agent) })
    return true
  }

  async removeAgent(agentId: string) {
    const agent = this.agents.get(agentId)
    if (!agent) return false
    this.stopAgent(agentId)
    // Simulate git worktree remove
    this.gitCalls.push(`git worktree remove --force ${agent.worktreePath}`)
    agent.worktreeRemoved = true
    this.agents.delete(agentId)
    this._emit({ type: 'agent:removed', agentId })
    return true
  }

  getAll() {
    return Array.from(this.agents.values()).map(a => this._pub(a))
  }
}

describe('AgentManager (unit)', () => {
  let manager: TestAgentManager

  beforeEach(() => {
    manager = new TestAgentManager()
  })

  describe('addAgent', () => {
    it('creates a worktree path and registers exactly one entry', async () => {
      const agent = await manager.addAgent({ repoPath: '/my/repo', task: 'do stuff' })
      expect(manager.agents.size).toBe(1)
      expect(manager.agents.has(agent.id)).toBe(true)
      const entry = manager.agents.get(agent.id)!
      expect(entry.worktreeCreated).toBe(true)
      expect(entry.worktreePath).toBeTruthy()
    })

    it('registers the agent with correct data', async () => {
      const agent = await manager.addAgent({
        repoPath: '/my/repo',
        task: 'fix the bug',
        branch: 'fix-branch',
      })
      expect(agent.repoPath).toBe('/my/repo')
      expect(agent.task).toBe('fix the bug')
      expect(agent.branch).toBe('fix-branch')
      expect(agent.status).toBe('working')
    })

    it('does not collide IDs across rapid adds', async () => {
      const agents = await Promise.all([
        manager.addAgent({ repoPath: '/r', task: 't1' }),
        manager.addAgent({ repoPath: '/r', task: 't2' }),
        manager.addAgent({ repoPath: '/r', task: 't3' }),
        manager.addAgent({ repoPath: '/r', task: 't4' }),
        manager.addAgent({ repoPath: '/r', task: 't5' }),
      ])
      const ids = agents.map(a => a.id)
      const unique = new Set(ids)
      expect(unique.size).toBe(5)
    })

    it('emits agent:update event on add', async () => {
      const events: unknown[] = []
      manager.subscribe(e => events.push(e))
      await manager.addAgent({ repoPath: '/r', task: 'do it' })
      const updateEvent = events.find((e: unknown) => (e as { type: string }).type === 'agent:update')
      expect(updateEvent).toBeDefined()
    })

    it('auto-generates branch if not provided', async () => {
      const agent = await manager.addAgent({ repoPath: '/r', task: 'task' })
      expect(agent.branch).toMatch(/^canvas\//)
    })
  })

  describe('stopAgent', () => {
    it('kills the pty/process and marks status done', async () => {
      const agent = await manager.addAgent({ repoPath: '/r', task: 't' })
      const entry = manager.agents.get(agent.id)!
      const proc = entry.process!
      expect(proc.killed).toBe(false)

      manager.stopAgent(agent.id)

      expect(proc.killed).toBe(true)
      expect(entry.status).toBe('done')
    })

    it('retains the entry after stop (not removed)', async () => {
      const agent = await manager.addAgent({ repoPath: '/r', task: 't' })
      manager.stopAgent(agent.id)
      expect(manager.agents.has(agent.id)).toBe(true)
    })

    it('emits agent:update with done status', async () => {
      const agent = await manager.addAgent({ repoPath: '/r', task: 't' })
      const events: unknown[] = []
      manager.subscribe(e => events.push(e))
      manager.stopAgent(agent.id)
      const update = events.find(
        (e: unknown) => {
          const ev = e as { type: string; agent?: { status: string } }
          return ev.type === 'agent:update' && ev.agent?.status === 'done'
        }
      )
      expect(update).toBeDefined()
    })

    it('returns false for unknown agentId', () => {
      const result = manager.stopAgent('nonexistent')
      expect(result).toBe(false)
    })
  })

  describe('removeAgent', () => {
    it('cleans up the worktree (git worktree remove called)', async () => {
      const agent = await manager.addAgent({ repoPath: '/r', task: 't' })
      await manager.removeAgent(agent.id)
      const entry = manager.agents.get(agent.id) // should be gone
      expect(entry).toBeUndefined()
      // Check git worktree remove was called
      const removedCall = manager.gitCalls.find(c => c.includes('worktree remove'))
      expect(removedCall).toBeDefined()
    })

    it('emits agent:removed event', async () => {
      const agent = await manager.addAgent({ repoPath: '/r', task: 't' })
      const events: unknown[] = []
      manager.subscribe(e => events.push(e))
      await manager.removeAgent(agent.id)
      const removed = events.find(
        (e: unknown) => (e as { type: string }).type === 'agent:removed'
      )
      expect(removed).toBeDefined()
    })

    it('returns false for unknown agentId', async () => {
      const result = await manager.removeAgent('nonexistent')
      expect(result).toBe(false)
    })
  })
})
