import type { AgentStatus } from '../types/agent.js'

// eslint-disable-next-line no-control-regex
const ANSI_ESCAPE = /\x1b\[[0-9;]*m/g

export interface ParseResult {
  status: AgentStatus
  summary: string
}

// Patterns that indicate the agent is waiting for user input
const BLOCKED_PATTERNS = [
  /\?\s*$/m,
  />\s*$/m,
  /input:/i,
  /enter\s+(your|the|a)\s+/i,
  /press\s+(enter|any\s+key)/i,
  /\[y\/n\]/i,
  /\(yes\/no\)/i,
  /continue\?/i,
  /proceed\?/i,
  /waiting for input/i,
  /esc to cancel/i,
  /◆|❯|▶/,
]

// Patterns that indicate completion
const DONE_PATTERNS = [
  /task\s+complete/i,
  /done\./i,
  /finished\./i,
  /completed\s+successfully/i,
  /all\s+(tasks?\s+)?done/i,
  /\[done\]/i,
  /\[complete\]/i,
  /exit\s+code\s+0/i,
  /✓\s+done/i,
]

// Patterns that indicate active work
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

const IDLE_TIMEOUT_MS = 30_000 // 30 seconds of silence = idle
const MAX_SUMMARY_LENGTH = 120

export class StreamParser {
  private lastActivityTime: number
  private currentStatus: AgentStatus
  private outputBuffer: string
  private summary: string
  private idleTimer: ReturnType<typeof setTimeout> | null
  private onStatusChange: (result: ParseResult) => void

  constructor(onStatusChange: (result: ParseResult) => void) {
    this.lastActivityTime = Date.now()
    this.currentStatus = 'working'
    this.outputBuffer = ''
    this.summary = ''
    this.idleTimer = null
    this.onStatusChange = onStatusChange
  }

  feed(data: string): void {
    this.lastActivityTime = Date.now()
    this.outputBuffer += data

    // Keep buffer manageable
    if (this.outputBuffer.length > 10_000) {
      this.outputBuffer = this.outputBuffer.slice(-5_000)
    }

    const newStatus = this.detectStatus(data)
    const newSummary = this.extractSummary(data)

    if (newSummary) {
      this.summary = newSummary
    }

    if (newStatus !== this.currentStatus) {
      this.currentStatus = newStatus
      this.notifyChange()
    }

    // Reset idle timer on new output
    this.resetIdleTimer()
  }

  private detectStatus(recentData: string): AgentStatus {
    // Check done first (highest priority)
    for (const pattern of DONE_PATTERNS) {
      if (pattern.test(recentData) || pattern.test(this.outputBuffer)) {
        return 'done'
      }
    }

    // Check blocked (waiting for input)
    for (const pattern of BLOCKED_PATTERNS) {
      if (pattern.test(recentData)) {
        return 'blocked'
      }
    }

    // Check if actively working
    for (const pattern of WORKING_PATTERNS) {
      if (pattern.test(recentData)) {
        return 'working'
      }
    }

    // If we have recent data, consider it working
    if (recentData.trim().length > 0) {
      return 'working'
    }

    return this.currentStatus
  }

  private extractSummary(data: string): string {
    // Extract the last meaningful non-empty line as the summary
    const lines = data.split('\n')
      .map(l => l.replace(ANSI_ESCAPE, '').trim()) // strip ANSI
      .filter(l => l.length > 0 && l.length < MAX_SUMMARY_LENGTH)

    if (lines.length === 0) return ''

    const lastLine = lines[lines.length - 1]
    return lastLine.slice(0, MAX_SUMMARY_LENGTH)
  }

  private resetIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
    }
    this.idleTimer = setTimeout(() => {
      if (this.currentStatus === 'working') {
        this.currentStatus = 'idle'
        this.notifyChange()
      }
    }, IDLE_TIMEOUT_MS)
  }

  private notifyChange(): void {
    this.onStatusChange({
      status: this.currentStatus,
      summary: this.summary,
    })
  }

  markDone(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    this.currentStatus = 'done'
    this.notifyChange()
  }

  markError(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    this.currentStatus = 'error'
    this.notifyChange()
  }

  getStatus(): AgentStatus {
    return this.currentStatus
  }

  getSummary(): string {
    return this.summary
  }

  getTimeSinceLastActivity(): number {
    return Date.now() - this.lastActivityTime
  }

  destroy(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
  }
}

// For use with fake timers in tests
export function parseOutputChunk(
  output: string,
  currentStatus: AgentStatus
): ParseResult {
  // Check done
  for (const pattern of DONE_PATTERNS) {
    if (pattern.test(output)) {
      return { status: 'done', summary: extractLastLine(output) }
    }
  }

  // Check blocked
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(output)) {
      return { status: 'blocked', summary: extractLastLine(output) }
    }
  }

  // Check working
  for (const pattern of WORKING_PATTERNS) {
    if (pattern.test(output)) {
      return { status: 'working', summary: extractLastLine(output) }
    }
  }

  if (output.trim().length > 0) {
    return { status: 'working', summary: extractLastLine(output) }
  }

  return { status: currentStatus, summary: '' }
}

function extractLastLine(text: string): string {
  const lines = text.split('\n')
    .map(l => l.replace(ANSI_ESCAPE, '').trim())
    .filter(l => l.length > 0)
  if (lines.length === 0) return ''
  return lines[lines.length - 1].slice(0, MAX_SUMMARY_LENGTH)
}
