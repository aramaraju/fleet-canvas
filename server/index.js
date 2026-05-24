import express from 'express'
import { createServer } from 'http'
import { WebSocketServer } from 'ws'
import { fileURLToPath } from 'url'
import { join, dirname } from 'path'
import { existsSync } from 'fs'
import { AgentManager } from './agentManager.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 3001

const app = express()
app.use(express.json())

// Serve static frontend in production
const distPath = join(__dirname, '..', 'dist')
if (existsSync(distPath)) {
  app.use(express.static(distPath))
}

const server = createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })

const manager = new AgentManager()

// REST API endpoints
app.get('/api/agents', (_req, res) => {
  res.json(manager.getAll())
})

app.get('/api/agents/:id', (req, res) => {
  const agent = manager.get(req.params.id)
  if (!agent) return res.status(404).json({ error: 'Agent not found' })
  res.json(agent)
})

app.post('/api/agents', async (req, res) => {
  try {
    const { repoPath, task, branch } = req.body
    if (!repoPath || !task) {
      return res.status(400).json({ error: 'repoPath and task are required' })
    }
    const agent = await manager.addAgent({ repoPath, task, branch })
    res.status(201).json(agent)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/agents/:id/stop', (req, res) => {
  const ok = manager.stopAgent(req.params.id)
  if (!ok) return res.status(404).json({ error: 'Agent not found' })
  res.json(manager.get(req.params.id))
})

app.post('/api/agents/:id/restart', async (req, res) => {
  const agent = await manager.restartAgent(req.params.id)
  if (!agent) return res.status(404).json({ error: 'Agent not found' })
  res.json(agent)
})

app.delete('/api/agents/:id', async (req, res) => {
  const ok = await manager.removeAgent(req.params.id)
  if (!ok) return res.status(404).json({ error: 'Agent not found' })
  res.json({ ok: true })
})

// Serve frontend SPA for all non-API routes
if (existsSync(distPath)) {
  app.get('*', (_req, res) => {
    res.sendFile(join(distPath, 'index.html'))
  })
}

// WebSocket handling
wss.on('connection', (ws) => {
  // Send current agents immediately
  ws.send(JSON.stringify({ type: 'agents', agents: manager.getAll() }))

  // Subscribe to updates
  const unsubscribe = manager.subscribe((event) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(event))
    }
  })

  const outputUnsubs = new Map()

  ws.on('message', async (raw) => {
    let msg
    try {
      msg = JSON.parse(raw.toString())
    } catch {
      return
    }

    switch (msg.type) {
      case 'add': {
        try {
          await manager.addAgent({
            repoPath: msg.repoPath,
            task: msg.task,
            branch: msg.branch,
          })
        } catch (err) {
          ws.send(JSON.stringify({ type: 'error', message: err.message }))
        }
        break
      }
      case 'stop': {
        manager.stopAgent(msg.agentId)
        break
      }
      case 'restart': {
        await manager.restartAgent(msg.agentId)
        break
      }
      case 'remove': {
        await manager.removeAgent(msg.agentId)
        break
      }
      case 'subscribe:output': {
        if (outputUnsubs.has(msg.agentId)) break
        const unsub = manager.subscribeOutput(msg.agentId, (evt) => {
          if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({ type: 'agent:output', ...evt }))
          }
        })
        outputUnsubs.set(msg.agentId, unsub)
        break
      }
      case 'unsubscribe:output': {
        const unsub = outputUnsubs.get(msg.agentId)
        if (unsub) {
          unsub()
          outputUnsubs.delete(msg.agentId)
        }
        break
      }
    }
  })

  ws.on('close', () => {
    unsubscribe()
    for (const unsub of outputUnsubs.values()) unsub()
    outputUnsubs.clear()
  })
})

server.listen(PORT, () => {
  console.log(`fleet-canvas server running on http://localhost:${PORT}`)
})

export { manager, server, wss }
