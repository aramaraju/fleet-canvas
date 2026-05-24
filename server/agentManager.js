import { spawn, execSync } from 'child_process'
import { exec } from 'child_process'
import { promisify } from 'util'
import { mkdirSync, appendFileSync } from 'fs'
import { join, resolve } from 'path'
import { randomUUID } from 'crypto'
import { createRequire } from 'module'

const execAsync = promisify(exec)
const _require = createRequire(import.meta.url)

const IDLE_TIMEOUT_MS = 30_000

// Blocked patterns - agent waiting for input
const BLOCKED_PATTERNS = [
  /\?\s*$/m,
  /input:/i,
  /press\s+(enter|any\s+key)/i,
  /\[y\/n\]/i,
  /\(yes\/no\)/i,
  /continue\?/i,
  /proceed\?/i,
  /waiting for input/i,
  /◆|❯|▶/,
  /esc to cancel/i,
]

// Done patterns
const DONE_PATTERNS = [
  /task\s+complete/i,
  /done\.\s*$/im,
  /finished\./i,
  /completed\s+successfully/i,
  /all\s+(tasks?\s+)?done/i,
  /\[done\]/i,
  /\[complete\]/i,
  /✓\s+done/i,
]

// Working patterns
const WORKING_PATTERNS = [
  /writing/i,
  /reading/i,
  /running/i,
  /executing/i,
  /creating/i,
  /updating/i,
  /installing/i,
  /building/i,
  /compiling/i,
  /fetching/i,
  /processing/i,
  /analyzing/i,
  /searching/i,
]

const INPUT_TOKEN_COST_PER_M = 3.0
const OUTPUT_TOKEN_COST_PER_M = 15.0

function estimateCost(inputTokens, outputTokens, hasRealData) {
  const estimatedUSD =
    (inputTokens / 1_000_000) * INPUT_TOKEN_COST_PER_M +
    (outputTokens / 1_000_000) * OUTPUT_TOKEN_COST_PER_M
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    estimatedUSD: Math.round(estimatedUSD * 10_000) / 10_000,
    isEstimate: !hasRealData,
  }
}

function detectStatus(output, currentStatus) {
  for (const p of DONE_PATTERNS) {
    if (p.test(output)) return 'done'
  }
  for (const p of BLOCKED_PATTERNS) {
    if (p.test(output)) return 'blocked'
  }
  for (const p of WORKING_PATTERNS) {
    if (p.test(output)) return 'working'
  }
  if (output.trim().length > 0) return 'working'
  return currentStatus
}

// eslint-disable-next-line no-control-regex
const ANSI_REGEX = /\x1b\[[0-9;]*m/g

function extractSummary(data) {
  const lines = data
    .split('\n')
    .map(l => l.replace(ANSI_REGEX, '').trim())
    .filter(l => l.length > 0 && l.length < 120)
  if (lines.length === 0) return ''
  return lines[lines.length - 1].slice(0, 120)
}

function parseTokens(output) {
  const inputMatch = output.match(/input\s+tokens?:\s*([0-9,]+)/i)
  const outputMatch = output.match(/output\s+tokens?:\s*([0-9,]+)/i)
  return {
    input: inputMatch ? parseInt(inputMatch[1].replace(/,/g, ''), 10) : null,
    output: outputMatch ? parseInt(outputMatch[1].replace(/,/g, ''), 10) : null,
  }
}

// Try to load node-pty, gracefully fall back if unavailable
let nodePty = null
try {
  nodePty = _require('node-pty')
} catch {
  // node-pty not available, will use child_process
}

export class AgentManager {
  constructor() {
    this.agents = new Map()
    this.listeners = new Set()
    this.outputListeners = new Map()
    this.logsDir = resolve(process.cwd(), 'logs')
    mkdirSync(this.logsDir, { recursive: true })
    this.worktreesDir = resolve(process.cwd(), 'worktrees')
    mkdirSync(this.worktreesDir, { recursive: true })
  }

  subscribe(listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeOutput(agentId, listener) {
    if (!this.outputListeners.has(agentId)) {
      this.outputListeners.set(agentId, new Set())
    }
    this.outputListeners.get(agentId).add(listener)
    return () => {
      const set = this.outputListeners.get(agentId)
      if (set) set.delete(listener)
    }
  }

  _emit(event) {
    for (const listener of this.listeners) {
      try { listener(event) } catch (_e) { /* ignore */ }
    }
  }

  _emitOutput(agentId, data) {
    const set = this.outputListeners.get(agentId)
    if (set) {
      for (const listener of set) {
        try { listener({ agentId, data, timestamp: Date.now() }) } catch (_e) { /* ignore */ }
      }
    }
  }

  getAll() {
    return Array.from(this.agents.values()).map(a => this._toPublic(a))
  }

  get(agentId) {
    const a = this.agents.get(agentId)
    return a ? this._toPublic(a) : null
  }

  _toPublic(a) {
    return {
      id: a.id,
      repoPath: a.repoPath,
      branch: a.branch,
      worktreePath: a.worktreePath,
      task: a.task,
      status: a.status,
      summary: a.summary,
      cost: a.cost,
      logPath: a.logPath,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    }
  }

  async addAgent({ repoPath, task, branch }) {
    const id = randomUUID()
    const safeBranch = branch || `canvas/${id.slice(0, 8)}`
    const worktreePath = join(this.worktreesDir, id)
    const logPath = join(this.logsDir, `${id}.log`)

    const repoAbs = resolve(repoPath)
    let isGitWorktree = false

    // Check if it's a valid git repo with commits
    let isGitRepo = false
    let hasCommit = false
    try {
      execSync('git rev-parse --git-dir', { cwd: repoAbs, stdio: 'ignore' })
      isGitRepo = true
      execSync('git rev-parse HEAD', { cwd: repoAbs, stdio: 'ignore' })
      hasCommit = true
    } catch {
      // Not a git repo or no commits
    }

    if (isGitRepo && hasCommit) {
      try {
        execSync(`git worktree add -b "${safeBranch}" "${worktreePath}" HEAD`, {
          cwd: repoAbs,
          stdio: 'pipe',
        })
        isGitWorktree = true
      } catch {
        try {
          execSync(`git worktree add "${worktreePath}" HEAD`, {
            cwd: repoAbs,
            stdio: 'pipe',
          })
          isGitWorktree = true
        } catch {
          mkdirSync(worktreePath, { recursive: true })
        }
      }
    } else {
      mkdirSync(worktreePath, { recursive: true })
    }

    const agent = {
      id,
      repoPath,
      branch: safeBranch,
      worktreePath,
      task,
      status: 'working',
      summary: '',
      cost: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedUSD: 0, isEstimate: true },
      logPath,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pty: null,
      ptyType: null,
      idleTimer: null,
      inputTokens: 0,
      outputTokens: 0,
      hasRealTokenData: false,
      isGitWorktree,
      repoAbs,
    }

    this.agents.set(id, agent)
    this._emit({ type: 'agent:update', agent: this._toPublic(agent) })

    this._spawnAgent(agent)

    return this._toPublic(agent)
  }

  _spawnAgent(agent) {
    const agentCmd = process.env.CANVAS_AGENT_CMD || 'claude'
    const parts = agentCmd.split(' ')
    const cmd = parts[0]
    const extraArgs = parts.slice(1)

    if (nodePty) {
      try {
        const ptyProcess = nodePty.spawn(cmd, [...extraArgs, '--print', agent.task], {
          name: 'xterm-color',
          cols: 120,
          rows: 30,
          cwd: agent.worktreePath,
          env: { ...process.env },
        })
        agent.pty = ptyProcess
        agent.ptyType = 'node-pty'

        ptyProcess.onData((data) => this._handleOutput(agent, data))
        ptyProcess.onExit(({ exitCode }) => this._handleExit(agent, exitCode))
        return
      } catch {
        // Fall through to child_process
      }
    }

    // Fallback: regular child process
    const childProc = spawn(cmd, [...extraArgs, '--print', agent.task], {
      cwd: agent.worktreePath,
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    agent.pty = childProc
    agent.ptyType = 'child_process'

    childProc.stdout.on('data', (data) => this._handleOutput(agent, data.toString()))
    childProc.stderr.on('data', (data) => this._handleOutput(agent, data.toString()))
    childProc.on('exit', (code) => this._handleExit(agent, code))
    childProc.on('error', (err) => {
      this._handleOutput(agent, `Error: ${err.message}\n`)
      this._handleExit(agent, 1)
    })
  }

  _handleOutput(agent, data) {
    try { appendFileSync(agent.logPath, data) } catch (_e) { /* ignore */ }

    const tokens = parseTokens(data)
    if (tokens.input !== null) {
      agent.inputTokens = tokens.input
      agent.hasRealTokenData = true
    }
    if (tokens.output !== null) {
      agent.outputTokens = tokens.output
      agent.hasRealTokenData = true
    }

    const costIn = agent.hasRealTokenData ? agent.inputTokens : 5000
    const costOut = agent.hasRealTokenData ? agent.outputTokens : 2000
    agent.cost = estimateCost(costIn, costOut, agent.hasRealTokenData)

    const newStatus = detectStatus(data, agent.status)
    const newSummary = extractSummary(data)
    if (newSummary) agent.summary = newSummary

    if (agent.idleTimer) clearTimeout(agent.idleTimer)

    const statusChanged = newStatus !== agent.status
    if (statusChanged) agent.status = newStatus

    if (agent.status === 'working') {
      agent.idleTimer = setTimeout(() => {
        if (agent.status === 'working') {
          agent.status = 'idle'
          agent.updatedAt = Date.now()
          this._emit({ type: 'agent:update', agent: this._toPublic(agent) })
        }
      }, IDLE_TIMEOUT_MS)
    }

    agent.updatedAt = Date.now()
    this._emit({ type: 'agent:update', agent: this._toPublic(agent) })
    this._emitOutput(agent.id, data)
  }

  _handleExit(agent, exitCode) {
    if (agent.idleTimer) clearTimeout(agent.idleTimer)
    if (exitCode === 0 || exitCode === null) {
      if (agent.status !== 'done' && agent.status !== 'blocked') {
        agent.status = 'done'
      }
    } else {
      agent.status = 'error'
    }
    agent.updatedAt = Date.now()
    this._emit({ type: 'agent:update', agent: this._toPublic(agent) })
  }

  stopAgent(agentId) {
    const agent = this.agents.get(agentId)
    if (!agent) return false

    if (agent.idleTimer) clearTimeout(agent.idleTimer)

    if (agent.pty) {
      try {
        if (agent.ptyType === 'node-pty') {
          agent.pty.kill()
        } else {
          agent.pty.kill('SIGTERM')
        }
      } catch (_e) { /* ignore */ }
      agent.pty = null
    }

    agent.status = 'done'
    agent.updatedAt = Date.now()
    this._emit({ type: 'agent:update', agent: this._toPublic(agent) })
    return true
  }

  async restartAgent(agentId) {
    const agent = this.agents.get(agentId)
    if (!agent) return null

    if (agent.pty) {
      try {
        if (agent.ptyType === 'node-pty') {
          agent.pty.kill()
        } else {
          agent.pty.kill('SIGTERM')
        }
      } catch (_e) { /* ignore */ }
      agent.pty = null
    }
    if (agent.idleTimer) clearTimeout(agent.idleTimer)

    agent.status = 'working'
    agent.summary = ''
    agent.cost = { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedUSD: 0, isEstimate: true }
    agent.inputTokens = 0
    agent.outputTokens = 0
    agent.hasRealTokenData = false
    agent.updatedAt = Date.now()

    this._emit({ type: 'agent:update', agent: this._toPublic(agent) })
    this._spawnAgent(agent)

    return this._toPublic(agent)
  }

  async removeAgent(agentId) {
    const agent = this.agents.get(agentId)
    if (!agent) return false

    this.stopAgent(agentId)

    if (agent.isGitWorktree) {
      try {
        await execAsync(`git worktree remove --force "${agent.worktreePath}"`, {
          cwd: agent.repoAbs,
        })
      } catch {
        // Ignore cleanup errors
      }
    } else {
      // Try to remove the directory
      try {
        await execAsync(`rm -rf "${agent.worktreePath}"`)
      } catch (_e) { /* ignore */ }
    }

    this.agents.delete(agentId)
    this._emit({ type: 'agent:removed', agentId })
    return true
  }

  async removeAll() {
    const ids = Array.from(this.agents.keys())
    for (const id of ids) {
      await this.removeAgent(id)
    }
  }
}
