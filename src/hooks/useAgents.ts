import { useState, useCallback, useRef } from 'react'
import type { Agent, WsMessage, WsCommand } from '../types/agent.js'
import { useWebSocket } from './useWebSocket.js'

export function useAgents() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [outputMessages, setOutputMessages] = useState<WsMessage[]>([])
  const sendRef = useRef<((cmd: WsCommand) => void) | null>(null)

  const handleMessage = useCallback((msg: WsMessage) => {
    switch (msg.type) {
      case 'agents': {
        setAgents(msg.agents)
        break
      }
      case 'agent:update': {
        setAgents(prev => {
          const idx = prev.findIndex(a => a.id === msg.agent.id)
          if (idx === -1) return [...prev, msg.agent]
          const next = [...prev]
          next[idx] = msg.agent
          return next
        })
        break
      }
      case 'agent:removed': {
        setAgents(prev => prev.filter(a => a.id !== msg.agentId))
        break
      }
      case 'agent:output': {
        setOutputMessages(prev => [...prev.slice(-500), msg])
        break
      }
    }
  }, [])

  const { send, status } = useWebSocket({ onMessage: handleMessage })
  sendRef.current = send

  const addAgent = useCallback((repoPath: string, task: string, branch?: string) => {
    sendRef.current?.({ type: 'add', repoPath, task, branch })
  }, [])

  const stopAgent = useCallback((agentId: string) => {
    sendRef.current?.({ type: 'stop', agentId })
  }, [])

  const restartAgent = useCallback((agentId: string) => {
    sendRef.current?.({ type: 'restart', agentId })
  }, [])

  const removeAgent = useCallback((agentId: string) => {
    sendRef.current?.({ type: 'remove', agentId })
  }, [])

  const subscribeOutput = useCallback((agentId: string) => {
    sendRef.current?.({ type: 'subscribe:output', agentId })
  }, [])

  const unsubscribeOutput = useCallback((agentId: string) => {
    sendRef.current?.({ type: 'unsubscribe:output', agentId })
  }, [])

  const totalCost = agents.reduce((sum, a) => sum + a.cost.estimatedUSD, 0)
  const anyBlocked = agents.some(a => a.status === 'blocked')

  return {
    agents,
    outputMessages,
    wsStatus: status,
    addAgent,
    stopAgent,
    restartAgent,
    removeAgent,
    subscribeOutput,
    unsubscribeOutput,
    totalCost,
    anyBlocked,
  }
}
