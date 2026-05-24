import { useState, useEffect, useRef } from 'react'
import type { Agent, WsMessage } from '../types/agent.js'
import { StatusBadge } from './StatusBadge.js'
import { CostBadge } from './CostBadge.js'

interface AgentCardProps {
  agent: Agent
  onStop: (id: string) => void
  onRestart: (id: string) => void
  onRemove: (id: string) => void
  onSubscribeOutput: (id: string) => void
  onUnsubscribeOutput: (id: string) => void
  outputMessages: WsMessage[]
}

export function AgentCard({
  agent,
  onStop,
  onRestart,
  onRemove,
  onSubscribeOutput,
  onUnsubscribeOutput,
  outputMessages,
}: AgentCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [output, setOutput] = useState('')
  const outputRef = useRef<HTMLPreElement>(null)

  // Subscribe to output when expanded
  useEffect(() => {
    if (expanded) {
      onSubscribeOutput(agent.id)
    } else {
      onUnsubscribeOutput(agent.id)
    }
    return () => {
      onUnsubscribeOutput(agent.id)
    }
  }, [expanded, agent.id, onSubscribeOutput, onUnsubscribeOutput])

  // Accumulate output from WS messages
  useEffect(() => {
    for (const msg of outputMessages) {
      if (msg.type === 'agent:output' && msg.agentId === agent.id) {
        setOutput(prev => prev + msg.data)
      }
    }
  }, [outputMessages, agent.id])

  // Auto-scroll
  useEffect(() => {
    if (outputRef.current && expanded) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight
    }
  }, [output, expanded])

  const isBlocked = agent.status === 'blocked'
  const isRunning = agent.status === 'working'

  const relPath = agent.repoPath.split('/').slice(-2).join('/')

  return (
    <article
      data-testid="agent-card"
      data-agent-id={agent.id}
      data-status={agent.status}
      style={{
        background: 'var(--surface)',
        border: `1px solid ${isBlocked ? '#ef444440' : 'var(--border)'}`,
        borderRadius: 'var(--radius)',
        boxShadow: isBlocked
          ? '0 0 0 2px #ef444420, var(--shadow)'
          : 'var(--shadow)',
        overflow: 'hidden',
        transition: 'all 0.2s',
      }}
    >
      {/* Blocked banner */}
      {isBlocked && (
        <div style={{
          background: '#ef444420',
          borderBottom: '1px solid #ef444440',
          padding: '6px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '12px',
          color: '#ef4444',
          fontWeight: 600,
        }}>
          <span>⚠</span>
          Waiting for input — agent is blocked
        </div>
      )}

      {/* Card header */}
      <div style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '8px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontSize: '12px',
              color: 'var(--text-muted)',
              marginBottom: '3px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              {relPath} · {agent.branch}
            </div>
            <div style={{
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              {agent.task}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
            <StatusBadge status={agent.status} />
            <CostBadge cost={agent.cost} />
          </div>
        </div>

        {/* Summary line */}
        {agent.summary && (
          <div style={{
            fontSize: '12px',
            color: 'var(--text-muted)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            marginBottom: '10px',
          }}>
            {agent.summary}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={() => setExpanded(e => !e)}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              fontSize: '12px',
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
              transition: 'all 0.15s',
            }}
          >
            {expanded ? '▾ Collapse' : '▸ Expand'}
          </button>

          {isRunning && (
            <button
              data-testid="stop-btn"
              onClick={() => onStop(agent.id)}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '12px',
                background: '#ef444415',
                border: '1px solid #ef444440',
                color: '#ef4444',
              }}
            >
              Stop
            </button>
          )}

          {(agent.status === 'done' || agent.status === 'error' || agent.status === 'idle') && (
            <button
              data-testid="restart-btn"
              onClick={() => onRestart(agent.id)}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '12px',
                background: '#6366f115',
                border: '1px solid #6366f140',
                color: '#6366f1',
              }}
            >
              Restart
            </button>
          )}

          <button
            data-testid="remove-btn"
            onClick={() => onRemove(agent.id)}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              fontSize: '12px',
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
              marginLeft: 'auto',
            }}
          >
            Remove
          </button>
        </div>
      </div>

      {/* Expanded output */}
      {expanded && (
        <div style={{
          borderTop: '1px solid var(--border)',
          background: '#0a0a0e',
        }}>
          <pre
            ref={outputRef}
            data-testid="agent-output"
            style={{
              padding: '12px 16px',
              fontSize: '12px',
              fontFamily: 'ui-monospace, "Cascadia Code", "SF Mono", monospace',
              color: '#b0b0c0',
              maxHeight: '300px',
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              lineHeight: 1.6,
            }}
          >
            {output || '(no output yet)'}
          </pre>
        </div>
      )}
    </article>
  )
}
