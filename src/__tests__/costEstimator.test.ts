import { describe, it, expect } from 'vitest'
import {
  estimateCost,
  sumCosts,
  parseTokensFromOutput,
  zeroCost,
} from '../lib/costEstimator.js'

describe('costEstimator', () => {
  describe('estimateCost', () => {
    it('returns correct cost for known token counts', () => {
      const cost = estimateCost({ inputTokens: 1_000_000, outputTokens: 1_000_000 })
      // $3 input + $15 output = $18 for 1M each
      expect(cost.estimatedUSD).toBeCloseTo(18.0, 2)
      expect(cost.isEstimate).toBe(false)
    })

    it('returns correct cost for small token counts', () => {
      const cost = estimateCost({ inputTokens: 1000, outputTokens: 500 })
      // $0.003 + $0.0075 = $0.0105
      expect(cost.estimatedUSD).toBeCloseTo(0.0105, 4)
      expect(cost.isEstimate).toBe(false)
    })

    it('sets isEstimate true when no token data provided', () => {
      const cost = estimateCost({})
      expect(cost.isEstimate).toBe(true)
      expect(cost.estimatedUSD).toBeGreaterThan(0) // never silently 0
    })

    it('uses fallback tokens when data is missing', () => {
      const cost = estimateCost({})
      expect(cost.inputTokens).toBeGreaterThan(0)
      expect(cost.outputTokens).toBeGreaterThan(0)
      expect(cost.totalTokens).toBe(cost.inputTokens + cost.outputTokens)
    })

    it('sets isEstimate true when only partial data provided', () => {
      const costInputOnly = estimateCost({ inputTokens: 1000 })
      expect(costInputOnly.isEstimate).toBe(true)

      const costOutputOnly = estimateCost({ outputTokens: 500 })
      expect(costOutputOnly.isEstimate).toBe(true)
    })

    it('totalTokens equals inputTokens + outputTokens', () => {
      const cost = estimateCost({ inputTokens: 1234, outputTokens: 567 })
      expect(cost.totalTokens).toBe(cost.inputTokens + cost.outputTokens)
      expect(cost.totalTokens).toBe(1234 + 567)
    })
  })

  describe('sumCosts', () => {
    it('totals equal sum of per-agent costs', () => {
      const cost1 = estimateCost({ inputTokens: 1000, outputTokens: 500 })
      const cost2 = estimateCost({ inputTokens: 2000, outputTokens: 1000 })
      const total = sumCosts([cost1, cost2])

      expect(total.inputTokens).toBe(cost1.inputTokens + cost2.inputTokens)
      expect(total.outputTokens).toBe(cost1.outputTokens + cost2.outputTokens)
      expect(total.totalTokens).toBe(cost1.totalTokens + cost2.totalTokens)
      expect(total.estimatedUSD).toBeCloseTo(cost1.estimatedUSD + cost2.estimatedUSD, 6)
    })

    it('returns zero cost for empty array', () => {
      const total = sumCosts([])
      expect(total.estimatedUSD).toBe(0)
      expect(total.totalTokens).toBe(0)
      expect(total.isEstimate).toBe(false)
    })

    it('marks isEstimate true if any agent is estimated', () => {
      const real = estimateCost({ inputTokens: 1000, outputTokens: 500 })
      const est = estimateCost({}) // no data → isEstimate true
      const total = sumCosts([real, est])
      expect(total.isEstimate).toBe(true)
    })

    it('isEstimate false if all agents have real data', () => {
      const r1 = estimateCost({ inputTokens: 100, outputTokens: 50 })
      const r2 = estimateCost({ inputTokens: 200, outputTokens: 100 })
      const total = sumCosts([r1, r2])
      expect(total.isEstimate).toBe(false)
    })
  })

  describe('parseTokensFromOutput', () => {
    it('parses "Input tokens: N" format', () => {
      const tokens = parseTokensFromOutput('Input tokens: 1234\nOutput tokens: 567')
      expect(tokens.inputTokens).toBe(1234)
      expect(tokens.outputTokens).toBe(567)
    })

    it('parses numbers with commas', () => {
      const tokens = parseTokensFromOutput('Input tokens: 1,234,567')
      expect(tokens.inputTokens).toBe(1234567)
    })

    it('parses "Tokens used: X input, Y output" format', () => {
      const tokens = parseTokensFromOutput('Tokens used: 1000 input, 500 output')
      expect(tokens.inputTokens).toBe(1000)
      expect(tokens.outputTokens).toBe(500)
    })

    it('returns undefined for missing fields', () => {
      const tokens = parseTokensFromOutput('nothing relevant here')
      expect(tokens.inputTokens).toBeUndefined()
      expect(tokens.outputTokens).toBeUndefined()
    })

    it('is case insensitive', () => {
      const tokens = parseTokensFromOutput('INPUT TOKENS: 100\nOUTPUT TOKENS: 50')
      expect(tokens.inputTokens).toBe(100)
      expect(tokens.outputTokens).toBe(50)
    })
  })

  describe('zeroCost', () => {
    it('returns all zeros with isEstimate true', () => {
      const cost = zeroCost()
      expect(cost.estimatedUSD).toBe(0)
      expect(cost.totalTokens).toBe(0)
      expect(cost.isEstimate).toBe(true)
    })
  })
})
