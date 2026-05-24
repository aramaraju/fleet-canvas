import { useEffect, useRef, useCallback, useState } from 'react'
import type { WsMessage, WsCommand } from '../types/agent.js'

export type WsStatus = 'connecting' | 'connected' | 'disconnected'

interface UseWebSocketOptions {
  onMessage: (msg: WsMessage) => void
  reconnectInterval?: number
}

export function useWebSocket({ onMessage, reconnectInterval = 2000 }: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null)
  const [status, setStatus] = useState<WsStatus>('connecting')
  const onMessageRef = useRef(onMessage)
  onMessageRef.current = onMessage

  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.host
    const ws = new WebSocket(`${protocol}//${host}/ws`)
    wsRef.current = ws

    ws.onopen = () => {
      setStatus('connected')
    }

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as WsMessage
        onMessageRef.current(msg)
      } catch (_e) { /* ignore parse errors */ }
    }

    ws.onclose = () => {
      setStatus('disconnected')
      // Reconnect after interval
      reconnectTimer.current = setTimeout(() => {
        setStatus('connecting')
        connect()
      }, reconnectInterval)
    }

    ws.onerror = () => {
      ws.close()
    }
  }, [reconnectInterval])

  useEffect(() => {
    connect()
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current)
      wsRef.current?.close()
    }
  }, [connect])

  const send = useCallback((cmd: WsCommand) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(cmd))
    }
  }, [])

  return { send, status }
}
