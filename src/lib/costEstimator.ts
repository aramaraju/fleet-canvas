import type { AgentCost } from '../types/agent.js'

// Claude 3.5 Sonnet pricing (per million tokens)
const INPUT_TOKEN_COST_PER_M = 3.0  // $3 per million input tokens
const OUTPUT_TOKEN_COST_PER_M = 15.0 // $15 per million output tokens

// Fallback estimate when no token data available
const FALLBACK_INPUT_TOKENS = 5_000
const FALLBACK_OUTPUT_TOKENS = 2_000

export interface TokenData {
  inputTokens?: number
  outputTokens?: number
}

export function estimateCost(tokenData: TokenData): AgentCost {
  // Only not an estimate when BOTH input and output tokens are known
  const hasRealData = tokenData.inputTokens !== undefined && tokenData.outputTokens !== undefined

  const inputTokens = tokenData.inputTokens ?? FALLBACK_INPUT_TOKENS
  const outputTokens = tokenData.outputTokens ?? FALLBACK_OUTPUT_TOKENS
  const totalTokens = inputTokens + outputTokens

  const estimatedUSD =
    (inputTokens / 1_000_000) * INPUT_TOKEN_COST_PER_M +
    (outputTokens / 1_000_000) * OUTPUT_TOKEN_COST_PER_M

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedUSD: Math.round(estimatedUSD * 10_000) / 10_000, // round to 4 decimal places
    isEstimate: !hasRealData,
  }
}

export function sumCosts(costs: AgentCost[]): AgentCost {
  if (costs.length === 0) {
    return {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      estimatedUSD: 0,
      isEstimate: false,
    }
  }

  const inputTokens = costs.reduce((sum, c) => sum + c.inputTokens, 0)
  const outputTokens = costs.reduce((sum, c) => sum + c.outputTokens, 0)
  const totalTokens = costs.reduce((sum, c) => sum + c.totalTokens, 0)
  const estimatedUSD = costs.reduce((sum, c) => sum + c.estimatedUSD, 0)
  const isEstimate = costs.some(c => c.isEstimate)

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedUSD: Math.round(estimatedUSD * 10_000) / 10_000,
    isEstimate,
  }
}

export function parseTokensFromOutput(output: string): TokenData {
  // Parse token usage from Claude CLI output patterns like:
  // "Input tokens: 1234"
  // "Output tokens: 567"
  // "Tokens used: 1234 input, 567 output"
  const tokenData: TokenData = {}

  const inputMatch = output.match(/input\s+tokens?:\s*([0-9,]+)/i)
  if (inputMatch) {
    tokenData.inputTokens = parseInt(inputMatch[1].replace(/,/g, ''), 10)
  }

  const outputMatch = output.match(/output\s+tokens?:\s*([0-9,]+)/i)
  if (outputMatch) {
    tokenData.outputTokens = parseInt(outputMatch[1].replace(/,/g, ''), 10)
  }

  // Alternative: "Tokens used: X input, Y output"
  const combinedMatch = output.match(/tokens?\s+used:\s*([0-9,]+)\s+input,\s*([0-9,]+)\s+output/i)
  if (combinedMatch) {
    tokenData.inputTokens = parseInt(combinedMatch[1].replace(/,/g, ''), 10)
    tokenData.outputTokens = parseInt(combinedMatch[2].replace(/,/g, ''), 10)
  }

  return tokenData
}

export function zeroCost(): AgentCost {
  return {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedUSD: 0,
    isEstimate: true,
  }
}
