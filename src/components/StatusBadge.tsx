import type { AgentStatus } from '../types/agent.js'

interface StatusBadgeProps {
  status: AgentStatus
  pulse?: boolean
}

const STATUS_CONFIG: Record<AgentStatus, { label: string; color: string }> = {
  working: { label: 'Working', color: '#22c55e' },
  idle: { label: 'Idle', color: '#f59e0b' },
  blocked: { label: 'Needs Input', color: '#ef4444' },
  done: { label: 'Done', color: '#6366f1' },
  error: { label: 'Error', color: '#dc2626' },
}

export function StatusBadge({ status, pulse }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status]
  const shouldPulse = pulse ?? (status === 'blocked' || status === 'working')

  return (
    <span
      data-testid="status-badge"
      data-status={status}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '2px 8px',
        borderRadius: '999px',
        fontSize: '11px',
        fontWeight: 600,
        background: `${config.color}20`,
        color: config.color,
        border: `1px solid ${config.color}40`,
        letterSpacing: '0.02em',
        textTransform: 'uppercase',
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: config.color,
          animation: shouldPulse ? 'pulse 2s ease-in-out infinite' : 'none',
          flexShrink: 0,
        }}
      />
      {config.label}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </span>
  )
}
