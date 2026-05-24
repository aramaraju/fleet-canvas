# Fleet Canvas — Progress Log

## 2026-05-23

### 20:00 — Project initialized
- Created React + TypeScript + Vite frontend
- Node.js backend with WebSockets + node-pty
- Full project directory structure

### 20:06 — M1 complete: Spawn & stream
- Backend spawns agents via child_process (node-pty fallback)
- StreamParser with status detection (blocked/working/idle/done/error)
- CostEstimator with honest isEstimate flag
- fake-claude.mjs with done/blocked/idle/crash modes
- WebSocket server streams agent events and output

### 20:06 — M2 complete: Many agents
- N agents, N cards, full add/stop/restart/remove lifecycle
- git worktree creation and cleanup
- AgentManager event bus for WebSocket broadcasting
- Per-agent output subscriptions

### 20:06 — M3 complete: Status + cost
- Parser-driven status badges (working/idle/blocked/done/error)
- Per-agent cost + total across all agents
- Blocked agent shows loud red banner
- isEstimate flag shown with ~ indicator

### 20:06 — M4 complete: Overnight polish
- Per-agent log files (logs/<agentId>.log)
- Frontend reconnects after WS disconnect
- Blocked surface with banner + header alert
- Agent state rehydrates on browser refresh

### 20:08 — npm run verify: PASS ✓

All checks green:
- ✓ tsc --noEmit (TypeScript)
- ✓ eslint . --max-warnings 0
- ✓ vitest run (43 tests: streamParser, costEstimator, agentManager)
- ✓ vite build
- ✓ playwright test (7 e2e tests)
- ✓ node scripts/smoke.mjs

Tag: m1-green, m2-green, m3-green, m4-green
