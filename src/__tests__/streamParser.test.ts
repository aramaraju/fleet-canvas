import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StreamParser, parseOutputChunk } from '../lib/streamParser.js'
import type { AgentStatus } from '../types/agent.js'

describe('StreamParser', () => {
  describe('parseOutputChunk', () => {
    it('returns blocked status for prompt-for-input patterns', () => {
      const inputs = [
        'Do you want to proceed? [y/n] ',
        'Continue? ',
        'Waiting for input...',
        'Please enter your choice: ',
        'Press enter to continue',
      ]
      for (const input of inputs) {
        const result = parseOutputChunk(input, 'working')
        expect(result.status).toBe('blocked')
      }
    })

    it('returns done status for completion markers', () => {
      const inputs = [
        'Task complete.',
        'All done.',
        'Completed successfully.',
        '[done]',
        '[complete]',
        '✓ done',
      ]
      for (const input of inputs) {
        const result = parseOutputChunk(input, 'working')
        expect(result.status).toBe('done')
      }
    })

    it('returns working status for active work output', () => {
      const inputs = [
        'Writing file main.ts...',
        'Reading package.json',
        'Running tests...',
        'Building project...',
        'Creating new component',
      ]
      for (const input of inputs) {
        const result = parseOutputChunk(input, 'idle')
        expect(result.status).toBe('working')
      }
    })

    it('returns working status and non-empty summary for token output', () => {
      const output = 'Analyzing your codebase and making improvements...'
      const result = parseOutputChunk(output, 'working')
      expect(result.status).toBe('working')
      expect(result.summary).toBeTruthy()
      expect(result.summary.length).toBeGreaterThan(0)
      expect(result.summary.length).toBeLessThanOrEqual(120)
    })

    it('returns summary with length at most 120 chars', () => {
      const longLine = 'x'.repeat(200)
      const result = parseOutputChunk(longLine, 'working')
      expect(result.summary.length).toBeLessThanOrEqual(120)
    })

    it('preserves current status for empty output', () => {
      const statuses: AgentStatus[] = ['working', 'idle', 'blocked', 'done']
      for (const status of statuses) {
        const result = parseOutputChunk('', status)
        expect(result.status).toBe(status)
      }
    })
  })

  describe('StreamParser class', () => {
    let parser: StreamParser
    let changes: Array<{ status: AgentStatus; summary: string }>

    beforeEach(() => {
      vi.useFakeTimers()
      changes = []
      parser = new StreamParser((result) => {
        changes.push(result)
      })
    })

    afterEach(() => {
      parser.destroy()
      vi.useRealTimers()
    })

    it('starts with working status', () => {
      expect(parser.getStatus()).toBe('working')
    })

    it('transitions to blocked on prompt output', () => {
      parser.feed('Do you want to continue? [y/n] ')
      const blocked = changes.find(c => c.status === 'blocked')
      expect(blocked).toBeDefined()
      expect(parser.getStatus()).toBe('blocked')
    })

    it('transitions to done on completion output', () => {
      parser.feed('Task complete.\n')
      const done = changes.find(c => c.status === 'done')
      expect(done).toBeDefined()
      expect(parser.getStatus()).toBe('done')
    })

    it('transitions to idle after silence timeout', () => {
      parser.feed('Working on it...\n')
      expect(parser.getStatus()).toBe('working')

      // Advance fake timer past the idle timeout
      vi.advanceTimersByTime(31_000)

      expect(parser.getStatus()).toBe('idle')
    })

    it('does not go idle if output continues', () => {
      parser.feed('Working...\n')
      vi.advanceTimersByTime(20_000)
      parser.feed('Still working...\n')
      vi.advanceTimersByTime(20_000)
      // Should still be working since we fed output before timeout
      expect(parser.getStatus()).toBe('working')
    })

    it('extracting summary is at most 120 chars', () => {
      const longOutput = 'x'.repeat(150) + '\n'
      parser.feed(longOutput)
      expect(parser.getSummary().length).toBeLessThanOrEqual(120)
    })

    it('markDone sets status to done', () => {
      parser.markDone()
      expect(parser.getStatus()).toBe('done')
      const done = changes.find(c => c.status === 'done')
      expect(done).toBeDefined()
    })

    it('markError sets status to error', () => {
      parser.markError()
      expect(parser.getStatus()).toBe('error')
    })

    it('cleans up timers on destroy', () => {
      parser.feed('working...\n')
      parser.destroy()
      // Should not throw after destroy
      vi.advanceTimersByTime(60_000)
    })
  })
})
