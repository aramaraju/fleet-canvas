import { useState } from 'react'
import { useAgents } from './hooks/useAgents.js'
import { AgentCard } from './components/AgentCard.js'
import { AddAgentForm } from './components/AddAgentForm.js'
import { TotalCost } from './components/CostBadge.js'

export default function App() {
  const {
    agents,
    outputMessages,
    wsStatus,
    addAgent,
    stopAgent,
    restartAgent,
    removeAgent,
    subscribeOutput,
    unsubscribeOutput,
    anyBlocked,
  } = useAgents()

  const [showAddForm, setShowAddForm] = useState(false)

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '12px 20px',
        borderBottom: '1px solid var(--border)',
        background: 'var(--surface)',
        flexShrink: 0,
      }}>
        <h1 style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>
          Fleet Canvas
        </h1>

        {anyBlocked && (
          <span style={{
            padding: '3px 10px',
            borderRadius: '999px',
            fontSize: '11px',
            fontWeight: 700,
            background: '#ef444420',
            color: '#ef4444',
            border: '1px solid #ef444440',
            animation: 'pulse 1s ease-in-out infinite',
          }}>
            ⚠ Agent needs input
          </span>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}>
          <TotalCost agents={agents} />

          <span
            title={wsStatus}
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: wsStatus === 'connected' ? '#22c55e' : wsStatus === 'connecting' ? '#f59e0b' : '#ef4444',
              display: 'inline-block',
            }}
          />

          <button
            data-testid="add-agent-btn"
            onClick={() => setShowAddForm(true)}
            style={{
              padding: '7px 14px',
              borderRadius: 8,
              background: 'var(--accent)',
              color: 'white',
              fontWeight: 600,
              fontSize: 13,
              transition: 'background 0.15s',
            }}
          >
            + Add Agent
          </button>
        </div>
      </header>

      {/* Canvas */}
      <main style={{
        flex: 1,
        overflow: 'auto',
        padding: 20,
      }}>
        {agents.length === 0 ? (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            gap: 16,
            color: 'var(--text-muted)',
          }}>
            <div style={{ fontSize: 48, opacity: 0.3 }}>⬡</div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>No agents running</div>
            <div style={{ fontSize: 13, textAlign: 'center', maxWidth: 360 }}>
              Add an agent to start. Each agent gets its own git worktree and runs independently.
            </div>
            <button
              onClick={() => setShowAddForm(true)}
              style={{
                padding: '9px 20px',
                borderRadius: 8,
                background: 'var(--accent)',
                color: 'white',
                fontWeight: 600,
                fontSize: 14,
                marginTop: 8,
              }}
            >
              + Add Agent
            </button>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
            gap: 16,
            alignContent: 'start',
          }}>
            {agents.map(agent => (
              <AgentCard
                key={agent.id}
                agent={agent}
                onStop={stopAgent}
                onRestart={restartAgent}
                onRemove={removeAgent}
                onSubscribeOutput={subscribeOutput}
                onUnsubscribeOutput={unsubscribeOutput}
                outputMessages={outputMessages}
              />
            ))}
          </div>
        )}
      </main>

      {/* Add Agent Modal */}
      {showAddForm && (
        <AddAgentForm
          onAdd={addAgent}
          onClose={() => setShowAddForm(false)}
        />
      )}
    </div>
  )
}
