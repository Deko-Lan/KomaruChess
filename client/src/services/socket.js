import { io } from 'socket.io-client'

import { API_BASE } from './api'

const SERVER_URL = API_BASE

class SocketService {
  constructor() {
    this.socket = null
    this.listeners = new Map()
  }

  connect(token) {
    if (this.socket?.connected) return

    this.socket = io(SERVER_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    })

    this.socket.on('connect', () => {
      console.log('Socket connected:', this.socket.id)
      this.emit('authenticate', token)
    })

    this.socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason)
    })

    this.socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error)
    })

    // Forward all events to registered listeners
    this.socket.onAny((event, ...args) => {
      const listeners = this.listeners.get(event) || []
      listeners.forEach(cb => cb(...args))
    })
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, [])
    }
    this.listeners.get(event).push(callback)

    // Return unsubscribe function
    return () => {
      const listeners = this.listeners.get(event) || []
      const index = listeners.indexOf(callback)
      if (index !== -1) listeners.splice(index, 1)
    }
  }

  off(event, callback) {
    const listeners = this.listeners.get(event) || []
    const index = listeners.indexOf(callback)
    if (index !== -1) listeners.splice(index, 1)
  }

  emit(event, data) {
    this.socket?.emit(event, data)
  }

  // Game events
  findMatch(timeControl) {
    this.emit('findMatch', { timeControl })
  }

  cancelSearch() {
    this.emit('cancelSearch')
  }

  makeMove(gameId, move, fen) {
    this.emit('makeMove', { gameId, move, fen })
  }

  offerDraw(gameId) {
    this.emit('offerDraw', { gameId })
  }

  acceptDraw(gameId) {
    this.emit('acceptDraw', { gameId })
  }

  resign(gameId) {
    this.emit('resign', { gameId })
  }

  requestRematch(gameId) {
    this.emit('rematch', { gameId })
  }

  acceptRematch(gameId) {
    this.emit('acceptRematch', { gameId })
  }

  sendMessage(gameId, message) {
    this.emit('sendMessage', { gameId, message })
  }
}

export const socket = new SocketService()