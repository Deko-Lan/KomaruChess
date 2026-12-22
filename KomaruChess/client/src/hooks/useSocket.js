import { useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import { API_BASE } from '../services/api'

let socketInstance = null

export function initializeSocket(user) {
  if (socketInstance?.connected) return socketInstance

  const token = localStorage.getItem('komaru_token')

  socketInstance = io(API_BASE, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
  })

  socketInstance.on('connect', () => {
    console.log('Socket connected:', socketInstance.id)
    const currentToken = localStorage.getItem('komaru_token')
    if (currentToken) socketInstance.emit('authenticate', currentToken)
  })

  socketInstance.on('disconnect', (reason) => {
    console.log('Socket disconnected:', reason)
  })

  socketInstance.on('connect_error', (error) => {
    console.error('Socket connection error:', error.message)
  })

  return socketInstance
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect()
    socketInstance = null
  }
}

export function useSocket(user) {
  const [socket, setSocket] = useState(null)
  const [connected, setConnected] = useState(false)
  const userRef = useRef(user)
  const initializedRef = useRef(false)

  userRef.current = user

  useEffect(() => {
    if (!user) {
      if (initializedRef.current) disconnectSocket()
      initializedRef.current = false
      setSocket(null)
      setConnected(false)
      return
    }

    const sock = initializeSocket(user)
    setSocket(sock)

    const onConnect = () => setConnected(true)
    const onDisconnect = () => setConnected(false)

    sock.on('connect', onConnect)
    sock.on('disconnect', onDisconnect)

    if (sock.connected) setConnected(true)

    initializedRef.current = true

    return () => {
      sock.off('connect', onConnect)
      sock.off('disconnect', onDisconnect)
    }
  }, [user])

  const emit = useCallback((event, data) => {
    if (socket?.connected) {
      socket.emit(event, data)
    } else {
      console.warn('Socket not connected, cannot emit:', event)
    }
  }, [socket])

  const on = useCallback((event, handler) => {
    if (socket) {
      socket.on(event, handler)
    }
  }, [socket])

  const off = useCallback((event, handler) => {
    if (socket) {
      socket.off(event, handler)
    }
  }, [socket])

  return { socket, connected, emit, on, off }
}