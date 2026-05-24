import { useState } from 'react'

interface AddAgentFormProps {
  onAdd: (repoPath: string, task: string, branch?: string) => void
  onClose: () => void
}

export function AddAgentForm({ onAdd, onClose }: AddAgentFormProps) {
  const [repoPath, setRepoPath] = useState('')
  const [task, setTask] = useState('')
  const [branch, setBranch] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!repoPath.trim() || !task.trim()) return
    onAdd(repoPath.trim(), task.trim(), branch.trim() || undefined)
    onClose()
  }

  return (
    <div
      data-testid="add-agent-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: 24,
          width: 440,
          maxWidth: '90vw',
          boxShadow: 'var(--shadow)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Add Agent</h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
            Repo Path
          </label>
          <input
            data-testid="repo-path-input"
            type="text"
            value={repoPath}
            onChange={e => setRepoPath(e.target.value)}
            placeholder="/path/to/your/repo"
            required
            autoFocus
            style={{ width: '100%' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
            Task
          </label>
          <textarea
            data-testid="task-input"
            value={task}
            onChange={e => setTask(e.target.value)}
            placeholder="Describe what you want this agent to do..."
            required
            rows={3}
            style={{ width: '100%', resize: 'vertical' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
            Branch (optional)
          </label>
          <input
            data-testid="branch-input"
            type="text"
            value={branch}
            onChange={e => setBranch(e.target.value)}
            placeholder="canvas/my-feature (auto-generated if empty)"
          />
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
              fontSize: 13,
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="add-agent-submit"
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              background: 'var(--accent)',
              border: 'none',
              color: 'white',
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            Add Agent
          </button>
        </div>
      </form>
    </div>
  )
}
