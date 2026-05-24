import type { AgentCost } from '../types/agent.js'

interface CostBadgeProps {
  cost: AgentCost
  showDetails?: boolean
}

export function CostBadge({ cost, showDetails }: CostBadgeProps) {
  const formattedCost = cost.estimatedUSD < 0.0001
    ? '<$0.0001'
    : `$${cost.estimatedUSD.toFixed(4)}`

  return (
    <span
      data-testid="cost-badge"
      title={showDetails ? `${cost.totalTokens.toLocaleString()} tokens${cost.isEstimate ? ' (estimated)' : ''}` : undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '2px 8px',
        borderRadius: '999px',
        fontSize: '11px',
        fontWeight: 600,
        background: '#ffffff10',
        color: '#a0a0b0',
        border: '1px solid #ffffff15',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {formattedCost}
      {cost.isEstimate && (
        <span title="Estimated cost" style={{ color: '#f59e0b', fontSize: '10px' }}>~</span>
      )}
    </span>
  )
}

interface TotalCostProps {
  agents: { cost: AgentCost }[]
}

export function TotalCost({ agents }: TotalCostProps) {
  const total = agents.reduce((sum, a) => sum + a.cost.estimatedUSD, 0)
  const isEstimate = agents.some(a => a.cost.isEstimate)
  const formattedTotal = total < 0.0001 && total > 0
    ? '<$0.0001'
    : `$${total.toFixed(4)}`

  return (
    <span
      data-testid="total-cost"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '13px',
        fontWeight: 600,
        color: '#e8e8ed',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      Total: {formattedTotal}
      {isEstimate && (
        <span title="Some costs are estimated" style={{ color: '#f59e0b', fontSize: '11px' }}>~</span>
      )}
    </span>
  )
}
