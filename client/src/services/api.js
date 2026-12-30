const configuredApiUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_SERVER_URL
export const API_BASE = configuredApiUrl || (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin)

// Browser-safe base64 decode for JWT
function decodeJwtPayload(token) {
  try {
    const base64Url = token.split('.')[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''))
    return JSON.parse(jsonPayload)
  } catch {
    return null
  }
}

class ApiClient {
  constructor() {
    this.token = localStorage.getItem('komaru_token')
  }

  setToken(token) {
    this.token = token
    if (token) {
      localStorage.setItem('komaru_token', token)
    } else {
      localStorage.removeItem('komaru_token')
    }
  }

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`
    }

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
        credentials: 'include'
      })

      // Safe JSON parsing - handle empty responses
      const text = await response.text()
      let data = {}
      try {
        data = text ? JSON.parse(text) : {}
      } catch {
        data = {}
      }

      if (!response.ok) {
        throw new Error(data.error || 'Request failed')
      }

      return data
    } catch (err) {
      // If network failure / server unavailable, rethrow as custom or let fallback handle it
      throw err
    }
  }

  // Auth
  async register(username, email, password) {
    return this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password })
    })
  }

  async login(email, password) {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    })
  }

  async getMe() {
    return this.request('/api/auth/me')
  }

  async updateProfile(payload) {
    return this.request('/api/auth/me', {
      method: 'PUT',
      body: JSON.stringify(payload)
    })
  }

  async logout() {
    return this.request('/api/auth/logout', { method: 'POST' })
  }

  // Google OAuth - with local fallback if server unavailable
  async googleAuth(credential) {
    try {
      return await this.request('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential })
      })
    } catch (err) {
      // Server unavailable - decode JWT locally and create local user
      console.warn('Backend unavailable, using local Google auth fallback:', err)

      const payload = decodeJwtPayload(credential)
      if (!payload) throw new Error('Invalid Google credential')

      const { email, name, picture, sub: googleId } = payload
      if (!email) throw new Error('Email not provided by Google')

      // Check if creator
      const isCreator = email === 'xxmonkxx6969@gmail.com' || name === 'DekoLan'

      const user = {
        id: 'user_' + Date.now(),
        username: isCreator ? 'DekoLan' : (email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || 'player' + Date.now().toString(36).slice(-6)),
        email,
        rating: { bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzle: 400 },
        stats: { games: 0, wins: 0, losses: 0, draws: 0 },
        history: [],
        friends: [],
        isCreator,
        isCrownAdmin: isCreator,
        avatar: picture || null,
        createdAt: new Date().toISOString()
      }

      const fakeToken = 'local_token_' + Date.now()
      this.setToken(fakeToken)

      return { token: fakeToken, user }
    }
  }

  // Users
  async searchUsers(query) {
    return this.request(`/api/users/search?q=${encodeURIComponent(query)}`)
  }

  async getUser(id) {
    return this.request(`/api/users/${id}`)
  }

  // Friends
  async getFriends() {
    return this.request('/api/friends')
  }

  async getFriendRequests() {
    return this.request('/api/friends/requests')
  }

  async sendFriendRequest(username) {
    return this.request('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username })
    })
  }

  async acceptFriendRequest(requestId) {
    return this.request(`/api/friends/request/${requestId}/accept`, { method: 'POST' })
  }

  async rejectFriendRequest(requestId) {
    return this.request(`/api/friends/request/${requestId}/reject`, { method: 'POST' })
  }

  async removeFriend(friendId) {
    return this.request(`/api/friends/${friendId}`, { method: 'DELETE' })
  }

  // Games
  async createGame(timeControl, mode, friendId) {
    return this.request('/api/games', {
      method: 'POST',
      body: JSON.stringify({ timeControl, mode, friendId })
    })
  }

  async getGame(id) {
    return this.request(`/api/games/${id}`)
  }

  // Leaderboard
  async getLeaderboard(mode = 'rapid') {
    return this.request(`/api/leaderboard?mode=${mode}`)
  }

  // Puzzles
  async getPuzzles() {
    return this.request('/api/puzzles')
  }

  async getRandomPuzzle() {
    return this.request('/api/puzzles/random')
  }

  // Admin
  async adminMute(userId, durationMinutes = 60) {
    return this.request('/api/admin/mute', {
      method: 'POST',
      body: JSON.stringify({ userId, durationMinutes })
    })
  }

  async adminKick(gameId) {
    return this.request('/api/admin/kick', {
      method: 'POST',
      body: JSON.stringify({ gameId })
    })
  }

  async adminBan(userId) {
    return this.request('/api/admin/ban', {
      method: 'POST',
      body: JSON.stringify({ userId })
    })
  }

  async adminUnlockAll(userId) {
    return this.request('/api/admin/unlock-all', {
      method: 'POST',
      body: JSON.stringify({ userId })
    })
  }

  async adminSetCrown(userId, grant = true) {
    return this.request('/api/admin/crown', {
      method: 'POST',
      body: JSON.stringify({ userId, grant })
    })
  }
}

export default new ApiClient()
export const api = new ApiClient()