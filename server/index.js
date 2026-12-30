import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

dotenv.config()

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
const httpServer = createServer(app)
const CLIENT_ORIGINS = (process.env.CLIENT_URL || '').split(',').map(origin => origin.trim()).filter(Boolean)
const corsOrigin = CLIENT_ORIGINS.length ? CLIENT_ORIGINS : true
const io = new Server(httpServer, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true
  }
})

const PORT = process.env.PORT || 3001
const JWT_SECRET = process.env.JWT_SECRET || 'komaru-chess-secret-key-change-in-production'
const INVITE_JOIN_DELAY_MS = process.env.NODE_ENV === 'test'
  ? Math.max(0, Number(process.env.KOMARU_TEST_INVITE_JOIN_DELAY_MS) || 0)
  : 0
const DATA_DIR = process.env.KOMARU_DATA_DIR || path.join(__dirname, 'data')
const DATA_FILE = path.join(DATA_DIR, 'db.json')
const LEGACY_DATA_FILE = path.join(__dirname, 'data.json')

// Creator usernames - Crown status is pinned to these on the server
const CREATOR_USERNAMES = ['DekoLan', 'KomaruChessOwner']
// Creator emails - Crown status also pinned to these emails
const CREATOR_EMAILS = ['xxmonkxx6969@gmail.com']

// Middleware
app.use(cors({
  origin: corsOrigin,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true
}))
app.use(express.json({ limit: '2mb' }))

// Data persistence
const defaultData = {
  users: [],
  games: [],
  friends: [],
  friendRequests: [],
  puzzles: [],
  leaderboard: []
}

function loadData() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8')
      const parsed = JSON.parse(raw)
      return { ...defaultData, ...parsed }
    }
    // Migrate legacy data.json (previous location at server root) if present
    if (fs.existsSync(LEGACY_DATA_FILE)) {
      const raw = fs.readFileSync(LEGACY_DATA_FILE, 'utf-8')
      const parsed = JSON.parse(raw)
      const merged = { ...defaultData, ...parsed }
      saveData(merged)
      console.log('[DB] Migrated legacy data.json -> data/db.json')
      return merged
    }
  } catch (e) {
    console.error('Error loading data:', e)
  }
  return defaultData
}

function saveData(dataToSave) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
    const payload = JSON.stringify(dataToSave, null, 2)
    // Atomic-ish write: temp file + rename, avoids truncated db.json on crash
    const tmp = DATA_FILE + '.tmp'
    fs.writeFileSync(tmp, payload)
    fs.renameSync(tmp, DATA_FILE)
  } catch (e) {
    console.error('Error saving data:', e)
  }
}

// Initialize data
let data = loadData()

// Auth middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization']
  const token = authHeader && authHeader.split(' ')[1]

  if (!token) return res.status(401).json({ error: 'Access token required' })

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' })
    req.user = user
    next()
  })
}

// Crown admin middleware - verifies user has Crown status server-side
const requireCrown = (req, res, next) => {
  const user = data.users.find(u => u.id === req.user.id)
  if (!user || !user.isCrownAdmin) {
    return res.status(403).json({ error: 'Forbidden: Crown admin required' })
  }
  req.crownUser = user
  next()
}

// Helper to check if username is a creator
const isCreatorUsername = (username) => CREATOR_USERNAMES.includes(username)

// Helper to check if email is a creator
const isCreatorEmail = (email) => CREATOR_EMAILS.includes(email)

// Helper to check if user is a creator (by username OR email)
const isCreator = (username, email) => CREATOR_USERNAMES.includes(username) || CREATOR_EMAILS.includes(email)

// Helper functions
const generateId = () => Math.random().toString(36).substr(2, 9)
const hashPassword = async (password) => await bcrypt.hash(password, 10)
const verifyPassword = async (password, hash) => await bcrypt.compare(password, hash)

// Random rating deltas (Lichess-style randomized rating updates):
// win: +10..+50, loss: -10..-40 (min 100), draw: -5..+15
const WIN_DELTA = () => Math.floor(Math.random() * 41) + 10          // 10..50
const LOSS_DELTA = () => -(Math.floor(Math.random() * 31) + 10)    // -10..-40
const DRAW_DELTA = () => Math.floor(Math.random() * 21) - 5        // -5..+15

const applyRandomDelta = (rating, delta) => Math.max(100, Math.round(rating + delta))
const RATING_MODES = new Set(['bullet', 'blitz', 'rapid', 'classical'])
const TIME_CONTROL_CATEGORIES = new Set([...RATING_MODES, 'custom', 'customGame', 'correspondence'])
const DEFAULT_RATING_MAP = { bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzle: 400, puzzles: 400 }

function normalizeRatingMap(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { bullet: value, blitz: value, rapid: value, classical: value, puzzle: value, puzzles: value }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_RATING_MAP }
  const rating = { ...DEFAULT_RATING_MAP, ...value }
  if (value.puzzle !== undefined && value.puzzles === undefined) rating.puzzles = value.puzzle
  if (value.puzzles !== undefined && value.puzzle === undefined) rating.puzzle = value.puzzles
  for (const mode of RATING_MODES) {
    if (typeof rating[mode] !== 'number' || !Number.isFinite(rating[mode])) rating[mode] = 400
  }
  return rating
}

function ensureRatingMap(user) {
  if (!user) return { ...DEFAULT_RATING_MAP }
  user.rating = normalizeRatingMap(user.rating)
  return user.rating
}

function normalizeTimeControl(timeControl) {
  if (timeControl && typeof timeControl === 'object' && !Array.isArray(timeControl)) {
    const category = typeof timeControl.category === 'string' && TIME_CONTROL_CATEGORIES.has(timeControl.category)
      ? timeControl.category
      : null
    return {
      id: String(timeControl.id || 'blitz-3'),
      label: timeControl.label || '3+0',
      initial: Number(timeControl.initial) || 180,
      increment: Number(timeControl.increment) || 0,
      ...(category ? { category } : {})
    }
  }
  return { id: String(timeControl), label: String(timeControl), initial: 180, increment: 0 }
}

function getRatingMode(timeControl) {
  const category = timeControl?.category
  if (RATING_MODES.has(category)) return category
  const id = String(timeControl?.id || '').toLowerCase()
  if (id.startsWith('bullet')) return 'bullet'
  if (id.startsWith('blitz')) return 'blitz'
  if (id.startsWith('classical') || id.startsWith('rapid-30')) return 'classical'
  if (id.startsWith('rapid')) return 'rapid'
  return 'classical'
}

function getPlayerRating(userId, timeControl) {
  const user = data.users.find(item => item.id === userId)
  const value = normalizeRatingMap(user?.rating)[getRatingMode(timeControl)]
  return Number.isFinite(value) ? value : 400
}

function getOpponentPayload(userId, timeControl, fallbackUsername) {
  const user = data.users.find(item => item.id === userId)
  return {
    id: userId,
    username: user?.username || fallbackUsername || 'Player',
    rating: getPlayerRating(userId, timeControl),
    anonymityEnabled: !!user?.anonymityEnabled
  }
}

// ============ AUTH ROUTES ============

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'All fields required' })
    }

    if (data.users.find(u => u.email === email || u.username === username)) {
      return res.status(400).json({ error: 'User already exists' })
    }

    const hashedPassword = await hashPassword(password)
    const creator = isCreator(username, email)
    const user = {
      id: generateId(),
      username,
      email,
      password: hashedPassword,
      rating: normalizeRatingMap({ bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzles: 400 }),
      puzzlesSolved: 0,
      stats: { wins: 0, losses: 0, draws: 0, botWins: 0, botWins1000Plus: 0, lessonsCompleted: 0 },
      openedPacks: [],
      komaruCoins: 0,
      shopInventory: [],
      isCreator: creator,
      isCrownAdmin: creator,
      createdAt: new Date().toISOString(),
      lastSeen: new Date().toISOString(),
      isOnline: true
    }

    data.users.push(user)
    saveData(data)

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' })
    res.json({ token, user: { id: user.id, username, email, rating: user.rating, stats: user.stats, komaruCoins: user.komaruCoins || 0, shopInventory: user.shopInventory || [], isCreator: user.isCreator, isCrownAdmin: user.isCrownAdmin } })
  } catch (e) {
    res.status(500).json({ error: 'Registration failed' })
  }
})

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body

    const user = data.users.find(u => u.email === email)
    if (!user || !(await verifyPassword(password, user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    user.isOnline = true
    user.lastSeen = new Date().toISOString()
    ensureRatingMap(user)
    saveData(data)

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' })
    res.json({ token, user: { id: user.id, username: user.username, email: user.email, rating: user.rating, stats: user.stats, bio: user.bio || null, status: user.status || null, role: user.role || 'user', country: user.country || null, avatar: user.avatar || null, createdAt: user.createdAt, komaruCoins: user.komaruCoins || 0, shopInventory: user.shopInventory || [], isCreator: user.isCreator, isCrownAdmin: user.isCrownAdmin } })
  } catch (e) {
    res.status(500).json({ error: 'Login failed' })
  }
})

// Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = data.users.find(u => u.id === req.user.id)
  if (!user) return res.status(404).json({ error: 'User not found' })
  const rating = ensureRatingMap(user)

  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      rating,
      stats: user.stats,
      createdAt: user.createdAt,
      bio: user.bio || null,
      status: user.status || null,
      role: user.role || 'user',
      country: user.country || null,
      avatar: user.avatar || null,
      anonymityEnabled: !!user.anonymityEnabled,
      puzzlesSolved: Math.max(0, Number(user.puzzlesSolved) || 0),
      lessonsCompleted: Math.max(0, Number(user.lessonsCompleted) || 0),
      openedPacks: user.openedPacks || [],
      komaruCoins: Math.max(0, Number(user.komaruCoins) || 0),
      shopInventory: Array.isArray(user.shopInventory) ? user.shopInventory : [],
      isCreator: user.isCreator || false,
      isCrownAdmin: user.isCrownAdmin || false,
      isMuted: user.isMuted || false,
      isBanned: user.isBanned || false,
      banExpires: user.banExpires || null
    }
  })
})

// Update current user profile (username, bio, country, avatar, openedPacks)
app.put('/api/auth/me', authenticateToken, (req, res) => {
  const user = data.users.find(u => u.id === req.user.id)
  if (!user) return res.status(404).json({ error: 'User not found' })

  const { username, bio, status, country, avatar, openedPacks, anonymityEnabled, puzzlesSolved, lessonsCompleted, botWins, botWins1000Plus, komaruCoins, shopInventory } = req.body || {}

  if (username !== undefined) {
    if (typeof username !== 'string' || username.length < 3 || username.length > 20) {
      return res.status(400).json({ error: 'Username must be 3-20 characters' })
    }
    const taken = data.users.find(u => u.username === username && u.id !== user.id)
    if (taken) return res.status(409).json({ error: 'Username already taken' })
    user.username = username
  }
  if (bio !== undefined) user.bio = typeof bio === 'string' ? bio.slice(0, 500) : ''
  if (status !== undefined) user.status = typeof status === 'string' ? status.slice(0, 80) : ''
  if (country !== undefined) {
    user.country = typeof country === 'string' ? country.slice(0, 10).toUpperCase() : user.country
  }
  if (avatar !== undefined) {
    if (avatar !== null && (typeof avatar !== 'string' || !avatar.startsWith('data:image/'))) {
      return res.status(400).json({ error: 'Avatar must be an image data URL' })
    }
    user.avatar = avatar
  }
  if (anonymityEnabled !== undefined) {
    user.anonymityEnabled = anonymityEnabled === true
  }
  if (puzzlesSolved !== undefined) {
    const solvedCount = Number(puzzlesSolved)
    if (!Number.isSafeInteger(solvedCount) || solvedCount < 0) {
      return res.status(400).json({ error: 'Invalid puzzle progress' })
    }
    user.puzzlesSolved = Math.max(Number(user.puzzlesSolved) || 0, solvedCount)
  }
  for (const [field, value] of Object.entries({ lessonsCompleted, botWins, botWins1000Plus })) {
    if (value !== undefined && (!Number.isSafeInteger(Number(value)) || Number(value) < 0)) {
      return res.status(400).json({ error: `Invalid ${field} progress` })
    }
  }
  if (botWins !== undefined || botWins1000Plus !== undefined) {
    user.stats = { wins: 0, losses: 0, draws: 0, botWins: 0, botWins1000Plus: 0, lessonsCompleted: 0, ...(user.stats || {}) }
    if (botWins !== undefined) user.stats.botWins = Math.max(Number(user.stats.botWins) || 0, Number(botWins))
    if (botWins1000Plus !== undefined) user.stats.botWins1000Plus = Math.max(Number(user.stats.botWins1000Plus) || 0, Number(botWins1000Plus))
  }
  if (lessonsCompleted !== undefined) {
    user.lessonsCompleted = Math.max(Number(user.lessonsCompleted) || 0, Number(lessonsCompleted))
    user.stats = { wins: 0, losses: 0, draws: 0, botWins: 0, botWins1000Plus: 0, lessonsCompleted: 0, ...(user.stats || {}), lessonsCompleted: user.lessonsCompleted }
  }
  if (openedPacks !== undefined) {
    user.openedPacks = Array.isArray(openedPacks) ? openedPacks.slice(0, 110) : (user.openedPacks || [])
  }
  if (komaruCoins !== undefined) {
    const balance = Number(komaruCoins)
    if (!Number.isSafeInteger(balance) || balance < 0 || balance > 1_000_000_000) {
      return res.status(400).json({ error: 'Invalid Komaru coin balance' })
    }
    user.komaruCoins = balance
  }
  if (shopInventory !== undefined) {
    if (!Array.isArray(shopInventory) || shopInventory.length > 500 || shopInventory.some(item => typeof item !== 'string' || item.trim().length === 0 || item.length > 100)) {
      return res.status(400).json({ error: 'Invalid shop inventory' })
    }
    user.shopInventory = [...new Set(shopInventory.map(item => item.trim()))]
  }

  // Enforce server-side protection for Crown/creator status:
  // If user tries to set isCrownAdmin/isCreator falsely, block or ignore unless authorized.
  // Creators are strictly pinned to CREATOR_USERNAMES.
  if (CREATOR_USERNAMES.includes(user.username)) {
    user.isCreator = true
    user.isCrownAdmin = true
  }

  ensureRatingMap(user)
  saveData(data)
  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      rating: user.rating,
      stats: user.stats,
      createdAt: user.createdAt,
      bio: user.bio || null,
      status: user.status || null,
      role: user.role || 'user',
      country: user.country || null,
      avatar: user.avatar || null,
      anonymityEnabled: !!user.anonymityEnabled,
      puzzlesSolved: Math.max(0, Number(user.puzzlesSolved) || 0),
      lessonsCompleted: Math.max(0, Number(user.lessonsCompleted) || 0),
      openedPacks: user.openedPacks || [],
      komaruCoins: Math.max(0, Number(user.komaruCoins) || 0),
      shopInventory: Array.isArray(user.shopInventory) ? user.shopInventory : [],
      isCreator: user.isCreator || false,
      isCrownAdmin: user.isCrownAdmin || false
    }
  })
})

// Logout
app.post('/api/auth/logout', authenticateToken, (req, res) => {
  const user = data.users.find(u => u.id === req.user.id)
  if (user) {
    user.isOnline = false
    user.lastSeen = new Date().toISOString()
    saveData(data)
  }
  res.json({ success: true })
})

// Google OAuth 2.0 - Exchange Google JWT credential for KomaruChess token
app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential } = req.body

    if (!credential) {
      return res.status(400).json({ error: 'Google credential required' })
    }

    // Decode the Google JWT (Google ID token) - use base64url decoding
    // Google ID tokens are JWTs, we can decode the payload without verification
    // (in production, you should verify with Google's public keys)
    let payload
    try {
      const base64Url = credential.split('.')[1]
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
      payload = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'))
    } catch (e) {
      return res.status(400).json({ error: 'Invalid Google credential format' })
    }

    const { email, name, picture, sub: googleId } = payload

    if (!email) {
      return res.status(400).json({ error: 'Email not provided by Google' })
    }

    // Find existing user by email
    let user = data.users.find(u => u.email === email)

    if (!user) {
      // Create new user from Google profile
      // Generate a username from email or name
      let baseUsername = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20)
      if (baseUsername.length < 3) baseUsername = 'player' + Date.now().toString(36).slice(-6)

      // Ensure unique username
      let username = baseUsername
      let counter = 1
      while (data.users.find(u => u.username === username)) {
        username = `${baseUsername}${counter}`
        counter++
      }

      const creator = isCreator(username, email)
      user = {
        id: generateId(),
        username,
        email,
        password: '', // No password for OAuth users
        googleId,
        avatar: picture || null,
        rating: normalizeRatingMap({ bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzles: 400 }),
        puzzlesSolved: 0,
        stats: { wins: 0, losses: 0, draws: 0, botWins: 0, botWins1000Plus: 0, lessonsCompleted: 0 },
        openedPacks: [],
        komaruCoins: 0,
        shopInventory: [],
        isCreator: creator,
        isCrownAdmin: creator,
        createdAt: new Date().toISOString(),
        lastSeen: new Date().toISOString(),
        isOnline: true
      }

      data.users.push(user)
      saveData(data)
    } else {
      // Update existing user with Google info
      user.googleId = googleId
      if (picture && !user.avatar) user.avatar = picture
      user.isOnline = true
      user.lastSeen = new Date().toISOString()
      // Enforce creator/crown status for the creator email
      if (isCreatorEmail(user.email)) {
        user.isCreator = true
        user.isCrownAdmin = true
        // Also ensure username is DekoLan for the creator
        user.username = 'DekoLan'
      }
      ensureRatingMap(user)
      saveData(data)
    }

    // Generate KomaruChess JWT token
    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' })

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        rating: ensureRatingMap(user),
        stats: user.stats,
        komaruCoins: user.komaruCoins || 0,
        shopInventory: user.shopInventory || [],
        isCreator: user.isCreator || false,
        isCrownAdmin: user.isCrownAdmin || false,
        avatar: user.avatar || null
      }
    })
  } catch (e) {
    console.error('Google auth error:', e)
    res.status(500).json({ error: 'Google authentication failed' })
  }
})

// ============ USER ROUTES ============

// Search users
app.get('/api/users/search', authenticateToken, (req, res) => {
  const { q } = req.query
  if (!q || q.length < 2) return res.json([])

  const users = data.users
    .filter(u => u.id !== req.user.id && u.username.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 10)
    .map(u => ({ id: u.id, username: u.username, rating: normalizeRatingMap(u.rating), isOnline: u.isOnline }))

  res.json(users)
})

// Get user profile
app.get('/api/users/:id', authenticateToken, (req, res) => {
  const user = data.users.find(u => u.id === req.params.id)
  if (!user) return res.status(404).json({ error: 'User not found' })

  res.json({
    id: user.id,
    username: user.username,
    rating: normalizeRatingMap(user.rating),
    stats: user.stats,
    createdAt: user.createdAt,
    isOnline: user.isOnline,
    lastSeen: user.lastSeen,
    isCreator: user.isCreator || false,
    isCrownAdmin: user.isCrownAdmin || false
  })
})

// ============ FRIENDS ROUTES ============

// Get friends
app.get('/api/friends', authenticateToken, (req, res) => {
  const friendships = data.friends.filter(f => f.userId === req.user.id || f.friendId === req.user.id)
  const friendIds = friendships.map(f => f.userId === req.user.id ? f.friendId : f.userId)
  const friends = data.users
    .filter(u => friendIds.includes(u.id))
    .map(u => ({ id: u.id, username: u.username, rating: normalizeRatingMap(u.rating), isOnline: u.isOnline, lastSeen: u.lastSeen }))

  res.json(friends)
})

// Get friend requests
app.get('/api/friends/requests', authenticateToken, (req, res) => {
  const requests = data.friendRequests
    .filter(r => r.toUserId === req.user.id && r.status === 'pending')
    .map(r => {
      const fromUser = data.users.find(u => u.id === r.fromUserId)
      return { id: r.id, fromUser: fromUser ? { id: fromUser.id, username: fromUser.username, rating: normalizeRatingMap(fromUser.rating) } : null, createdAt: r.createdAt }
    })

  res.json(requests)
})

// Send friend request
app.post('/api/friends/request', authenticateToken, (req, res) => {
  const { username } = req.body
  const targetUser = data.users.find(u => u.username === username)

  if (!targetUser) return res.status(404).json({ error: 'User not found' })
  if (targetUser.id === req.user.id) return res.status(400).json({ error: 'Cannot add yourself' })

  // Check if already friends
  const alreadyFriends = data.friends.some(f =>
    (f.userId === req.user.id && f.friendId === targetUser.id) ||
    (f.userId === targetUser.id && f.friendId === req.user.id)
  )
  if (alreadyFriends) return res.status(400).json({ error: 'Already friends' })

  // Check if request exists
  const existingRequest = data.friendRequests.find(r =>
    ((r.fromUserId === req.user.id && r.toUserId === targetUser.id) ||
      (r.fromUserId === targetUser.id && r.toUserId === req.user.id)) &&
    r.status === 'pending'
  )
  if (existingRequest) return res.status(400).json({ error: 'Request already sent' })

  const request = {
    id: generateId(),
    fromUserId: req.user.id,
    toUserId: targetUser.id,
    status: 'pending',
    createdAt: new Date().toISOString()
  }

  data.friendRequests.push(request)
  saveData(data)
  res.json({ success: true })
})

// Accept friend request
app.post('/api/friends/request/:id/accept', authenticateToken, (req, res) => {
  const request = data.friendRequests.find(r => r.id === req.params.id && r.toUserId === req.user.id)
  if (!request) return res.status(404).json({ error: 'Request not found' })

  request.status = 'accepted'
  data.friends.push({ id: generateId(), userId: request.fromUserId, friendId: request.toUserId, createdAt: new Date().toISOString() })
  saveData(data)
  res.json({ success: true })
})

// Reject friend request
app.post('/api/friends/request/:id/reject', authenticateToken, (req, res) => {
  const request = data.friendRequests.find(r => r.id === req.params.id && r.toUserId === req.user.id)
  if (!request) return res.status(404).json({ error: 'Request not found' })

  request.status = 'rejected'
  saveData(data)
  res.json({ success: true })
})

// Remove friend
app.delete('/api/friends/:id', authenticateToken, (req, res) => {
  const friendId = req.params.id
  const before = data.friends.length
  data.friends = data.friends.filter(f => !(
    (f.userId === req.user.id && f.friendId === friendId) ||
    (f.userId === friendId && f.friendId === req.user.id)
  ))
  if (data.friends.length === before) return res.status(404).json({ error: 'Friendship not found' })
  saveData(data)
  res.json({ success: true })
})

// Community leaderboard by rating category
app.get('/api/leaderboard', authenticateToken, (req, res) => {
  const requested = String(req.query.mode || 'rapid').toLowerCase()
  const mode = RATING_MODES.has(requested) || requested === 'puzzles' ? requested : 'rapid'
  const players = data.users
    .map(u => ({
      id: u.id,
      username: u.username,
      country: u.country || '',
      avatar: u.avatar || null,
      isOnline: !!u.isOnline,
      rating: normalizeRatingMap(u.rating)[mode],
      stats: u.stats || {},
    }))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 50)
  res.json({ mode, players })
})

// ============ GAME ROUTES ============

// Create game
app.post('/api/games', authenticateToken, (req, res) => {
  const { timeControl, mode, friendId } = req.body

  const game = {
    id: generateId(),
    white: req.user.id,
    black: mode === 'friend' ? friendId : null,
    mode,
    timeControl,
    status: mode === 'friend' ? 'waiting' : 'matching',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    moves: [],
    createdAt: new Date().toISOString()
  }

  data.games.push(game)
  saveData(data)
  res.json(game)
})

// Get game
app.get('/api/games/:id', authenticateToken, (req, res) => {
  const game = data.games.find(g => g.id === req.params.id)
  if (!game) return res.status(404).json({ error: 'Game not found' })
  res.json(game)
})

// ============ ADMIN ROUTES ============

// Crown Admin Action: Mute
app.post('/api/admin/mute', authenticateToken, requireCrown, (req, res) => {
  const { userId, durationMinutes } = req.body
  const user = data.users.find(u => u.id === userId)
  if (!user) return res.status(404).json({ error: 'User not found' })

  user.isMuted = true
  // Optionally: user.muteExpires = new Date(Date.now() + durationMinutes * 60000).toISOString()
  saveData(data)
  res.json({ success: true, muted: true })
})

// Crown Admin Action: Kick (from game)
app.post('/api/admin/kick', authenticateToken, requireCrown, (req, res) => {
  const { gameId } = req.body
  const game = data.games.find(g => g.id === gameId)
  if (!game) return res.status(404).json({ error: 'Game not found' })

  game.status = 'finished'
  game.result = 'kick'
  saveData(data)
  io.to(game.white).emit('gameEnd', { result: 'kick' })
  io.to(game.black).emit('gameEnd', { result: 'kick' })
  res.json({ success: true })
})

// Crown Admin Action: Ban
app.post('/api/admin/ban', authenticateToken, requireCrown, (req, res) => {
  const { userId } = req.body
  const user = data.users.find(u => u.id === userId)
  if (!user) return res.status(404).json({ error: 'User not found' })

  user.isBanned = true
  saveData(data)
  res.json({ success: true, banned: true })
})

// Crown Admin Action: Unlock All Packs
app.post('/api/admin/unlock-all', authenticateToken, requireCrown, (req, res) => {
  const { userId } = req.body
  const user = data.users.find(u => u.id === userId)
  if (!user) return res.status(404).json({ error: 'User not found' })

  // Fill all 110 packs
  user.openedPacks = Array.from({ length: 110 }, (_, i) => `pack_${i + 1}`)
  saveData(data)
  res.json({ success: true, openedPacks: user.openedPacks })
})

// Crown Admin Action: Grant/Revoke Crown
app.post('/api/admin/crown', authenticateToken, requireCrown, (req, res) => {
  const { userId, grant } = req.body
  const user = data.users.find(u => u.id === userId)
  if (!user) return res.status(404).json({ error: 'User not found' })

  user.isCrownAdmin = !!grant
  user.isCreator = !!grant
  saveData(data)
  res.json({ success: true, isCrownAdmin: user.isCrownAdmin })
})

// ============ PUZZLES ============

const defaultPuzzles = [
  { id: 'p1', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', solution: ['e5d6'], rating: 800, themes: ['fork'] },
  { id: 'p2', fen: 'r1bqk2r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K2R w - - 0 1', solution: ['h5f7'], rating: 1000, themes: ['mate'] },
  { id: 'p3', fen: 'r1bq1rk1/ppp2ppp/2np1n2/3Pp3/2P1P3/2N2N2/PP3PPP/R1BQ1RK1 w - - 0 1', solution: ['d5e6'], rating: 1200, themes: ['pin'] },
  { id: 'p4', fen: '8/8/8/3k4/8/8/4K3/8 w - - 0 1', solution: ['e2e3'], rating: 400, themes: ['endgame'] },
]

app.get('/api/puzzles', (req, res) => {
  const puzzles = data.puzzles.length > 0 ? data.puzzles : defaultPuzzles
  res.json(puzzles)
})

app.get('/api/puzzles/random', (req, res) => {
  const puzzles = data.puzzles.length > 0 ? data.puzzles : defaultPuzzles
  const random = puzzles[Math.floor(Math.random() * puzzles.length)]
  res.json(random)
})

// ============ SOCKET.IO ============

const waitingPlayers = new Map()
const friendChallenges = new Map()
const joinedChallenges = new Map()

// Broadcast the real number of connected WebSocket clients
function broadcastOnlineCount() {
  const count = io.engine.clientsCount
  io.emit('onlineCount', { count })
}

function notifyOnlineCount(socket) {
  socket.emit('onlineCount', { count: io.engine.clientsCount })
}

function publicPlayerName(userId) {
  const user = data.users.find(item => item.id === userId)
  return !user ? 'Player' : user.anonymityEnabled ? 'Anonymous' : user.username || 'Player'
}

function publicSpectatorGame(game) {
  const initial = Number(game.timeControl?.initial) || 180
  return {
    gameId: game.id,
    whiteName: publicPlayerName(game.white),
    blackName: publicPlayerName(game.black),
    fen: game.fen,
    moves: Array.isArray(game.moves) ? game.moves : [],
    timeControl: game.timeControl || { label: '3+0', initial, increment: 0 },
    whiteTime: Number.isFinite(game.whiteTime) ? game.whiteTime : initial,
    blackTime: Number.isFinite(game.blackTime) ? game.blackTime : initial,
    clockStarted: game.clockStarted ?? (Array.isArray(game.moves) && game.moves.length > 0),
    status: game.status,
  }
}

function getOpenChallenges(viewerId = null) {
  return [...friendChallenges.values()]
    .filter(challenge => challenge.userId !== viewerId)
    .map(challenge => ({
      inviteId: challenge.inviteId,
      username: publicPlayerName(challenge.userId),
      rating: getPlayerRating(challenge.userId, challenge.timeControl),
      timeControl: challenge.timeControl,
      createdAt: challenge.createdAt,
    }))
}

function broadcastOpenChallenges() {
  io.sockets.sockets.forEach(client => {
    client.emit('challenge:list', { challenges: getOpenChallenges(client.userId) })
  })
}

io.on('connection', (socket) => {
  console.log('User connected:', socket.id)

  notifyOnlineCount(socket)
  broadcastOnlineCount()

  socket.on('getOnlineCount', () => notifyOnlineCount(socket))
  socket.on('challenge:list', () => socket.emit('challenge:list', { challenges: getOpenChallenges(socket.userId) }))
  socket.on('spectate:list', () => {
    const games = data.games.filter(game => game.status === 'playing').slice(-50).map(publicSpectatorGame)
    socket.emit('spectate:list', { games })
  })
  socket.on('spectate:join', ({ gameId } = {}) => {
    const game = data.games.find(item => item.id === gameId && item.status === 'playing')
    if (!game) return socket.emit('spectate:ended', { gameId })
    const previousId = socket.data.spectatingGameId
    if (previousId) socket.leave(`spectators:${previousId}`)
    socket.data.spectatingGameId = game.id
    socket.join(`spectators:${game.id}`)
    socket.emit('spectate:state', publicSpectatorGame(game))
  })
  socket.on('spectate:leave', () => {
    const gameId = socket.data.spectatingGameId
    if (gameId) socket.leave(`spectators:${gameId}`)
    socket.data.spectatingGameId = null
  })

  socket.on('authenticate', (token) => {
    try {
      const decoded = jwt.verify(token, JWT_SECRET)
      socket.userId = decoded.id
      socket.username = decoded.username
      socket.join(decoded.id) // Ensure userId room is joined

      const user = data.users.find(u => u.id === decoded.id)
      if (user) {
        user.isOnline = true
        user.lastSeen = new Date().toISOString()
        saveData(data)

        // Notify friends
        const friendships = data.friends.filter(f => f.userId === user.id || f.friendId === user.id)
        friendships.forEach(f => {
          const friendId = f.userId === user.id ? f.friendId : f.userId
          io.emit(`user:${friendId}:status`, { userId: user.id, isOnline: true })
        })
      }
    } catch (e) {
      console.log('Auth failed:', e.message)
    }
  })

  socket.on('findMatch', ({ timeControl }) => {
    if (!socket.userId || !timeControl) return

    const control = normalizeTimeControl(timeControl)
    const key = control.id
    if (!waitingPlayers.has(key)) waitingPlayers.set(key, [])

    const queue = waitingPlayers.get(key)
    const existing = queue.find(p => p.userId === socket.userId)
    if (existing) return

    queue.push({ socketId: socket.id, userId: socket.userId, username: socket.username, timeControl: control })

    if (queue.length >= 2) {
      const player1 = queue.shift()
      const player2 = queue.shift()

      const game = {
        id: generateId(),
        white: player1.userId,
        black: player2.userId,
        mode: 'random',
        timeControl: player1.timeControl,
        status: 'playing',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        moves: [],
        whiteTime: player1.timeControl.initial,
        blackTime: player1.timeControl.initial,
        createdAt: new Date().toISOString()
      }

      data.games.push(game)
      saveData(data)

      io.to(player1.socketId).emit('matchFound', { game, gameId: game.id, color: 'white', opponent: getOpponentPayload(player2.userId, player1.timeControl, player2.username) })
      io.to(player2.socketId).emit('matchFound', { game, gameId: game.id, color: 'black', opponent: getOpponentPayload(player1.userId, player1.timeControl, player1.username) })
    } else {
      socket.emit('searching', { timeControl })
    }
  })

  socket.on('challenge:create', ({ timeControl } = {}) => {
    if (!socket.userId || !timeControl) return
    const control = normalizeTimeControl(timeControl)
    const inviteId = generateId()
    friendChallenges.set(inviteId, { inviteId, userId: socket.userId, username: socket.username, timeControl: control, createdAt: Date.now() })
    setTimeout(() => {
      if (friendChallenges.delete(inviteId)) broadcastOpenChallenges()
    }, 30 * 60 * 1000)
    broadcastOpenChallenges()
    socket.emit('challenge:created', { inviteId })
  })

  socket.on('challenge:join', async (payload = {}, acknowledge) => {
    const inviteId = payload?.inviteId
    const rejectJoin = () => {
      const response = { ok: false, code: 'invite_unavailable', inviteId, message: 'Приглашение недоступно или уже принято' }
      if (typeof acknowledge === 'function') acknowledge(response)
      else socket.emit('challenge:error', response)
    }

    if (INVITE_JOIN_DELAY_MS > 0) {
      await new Promise(resolve => setTimeout(resolve, INVITE_JOIN_DELAY_MS))
    }

    if (!socket.userId || typeof inviteId !== 'string') return rejectJoin()

    const acceptedInvite = joinedChallenges.get(inviteId)
    if (acceptedInvite) {
      if (acceptedInvite.inviteeId !== socket.userId) return rejectJoin()
      const activeGame = data.games.find(game => game.id === acceptedInvite.gameId && game.status === 'playing')
      if (!activeGame) {
        joinedChallenges.delete(inviteId)
        return rejectJoin()
      }
      const replay = {
        game: activeGame,
        gameId: activeGame.id,
        inviteId,
        color: 'black',
        opponent: getOpponentPayload(acceptedInvite.creatorId, activeGame.timeControl, acceptedInvite.creatorUsername)
      }
      socket.emit('matchFound', replay)
      if (typeof acknowledge === 'function') acknowledge({ ok: true, inviteId, gameId: activeGame.id })
      return
    }

    const challenge = friendChallenges.get(inviteId)
    if (!challenge || challenge.userId === socket.userId) return rejectJoin()

    friendChallenges.delete(inviteId)
    broadcastOpenChallenges()
    const game = {
      id: generateId(),
      white: challenge.userId,
      black: socket.userId,
      mode: 'friend',
      timeControl: challenge.timeControl,
      status: 'playing',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [],
      whiteTime: challenge.timeControl.initial,
      blackTime: challenge.timeControl.initial,
      createdAt: new Date().toISOString()
    }
    data.games.push(game)
    saveData(data)

    const joinedChallenge = {
      inviteeId: socket.userId,
      creatorId: challenge.userId,
      creatorUsername: challenge.username,
      gameId: game.id
    }
    joinedChallenges.set(inviteId, joinedChallenge)
    const cleanupTimer = setTimeout(() => {
      if (joinedChallenges.get(inviteId) === joinedChallenge) joinedChallenges.delete(inviteId)
    }, 30 * 60 * 1000)
    cleanupTimer.unref?.()

    io.to(challenge.userId).emit('matchFound', {
      game,
      gameId: game.id,
      inviteId,
      color: 'white',
      opponent: getOpponentPayload(socket.userId, game.timeControl, socket.username)
    })
    io.to(socket.userId).emit('matchFound', {
      game,
      gameId: game.id,
      inviteId,
      color: 'black',
      opponent: getOpponentPayload(challenge.userId, game.timeControl, challenge.username)
    })
    if (typeof acknowledge === 'function') acknowledge({ ok: true, inviteId, gameId: game.id })
  })

  socket.on('cancelSearch', () => {
    waitingPlayers.forEach((queue, key) => {
      const index = queue.findIndex(p => p.socketId === socket.id)
      if (index !== -1) queue.splice(index, 1)
    })
  })

  socket.on('makeMove', ({ gameId, move, fen, whiteTime, blackTime }) => {
    const game = data.games.find(g => g.id === gameId && g.status === 'playing')
    if (!game || ![game.white, game.black].includes(socket.userId)) return

    game.fen = fen
    game.moves.push(move)
    game.clockStarted = true
    if (Number.isFinite(whiteTime)) game.whiteTime = Math.max(0, whiteTime)
    if (Number.isFinite(blackTime)) game.blackTime = Math.max(0, blackTime)
    saveData(data)

    const opponentId = game.white === socket.userId ? game.black : game.white
    socket.to(opponentId).emit('opponentMove', { gameId, move, fen, whiteTime: game.whiteTime, blackTime: game.blackTime })
    io.to(`spectators:${game.id}`).emit('spectate:move', publicSpectatorGame(game))
  })

  socket.on('finishGame', ({ gameId, result }) => {
    const game = data.games.find(g => g.id === gameId && g.status === 'playing')
    if (!game || ![game.white, game.black].includes(socket.userId)) return
    if (!['white', 'black', 'draw'].includes(result)) return
    game.status = result === 'draw' ? 'draw' : 'finished'
    game.result = result
    game.endedAt = new Date().toISOString()
    saveData(data)
    updateRatings(game)
    io.to(`spectators:${game.id}`).emit('spectate:ended', { gameId })
    io.to(game.white).emit('gameEnd', { gameId, result })
    io.to(game.black).emit('gameEnd', { gameId, result })
  })

  socket.on('offerDraw', ({ gameId }) => {
    const game = data.games.find(g => g.id === gameId && g.status === 'playing')
    if (!game || ![game.white, game.black].includes(socket.userId)) return

    const opponentId = game.white === socket.userId ? game.black : game.white
    io.to(opponentId).emit('drawOffered', { gameId, from: socket.username })
  })

  socket.on('acceptDraw', ({ gameId }) => {
    const game = data.games.find(g => g.id === gameId && g.status === 'playing')
    if (!game || ![game.white, game.black].includes(socket.userId)) return

    game.status = 'draw'
    game.result = 'draw'
    game.endedAt = new Date().toISOString()
    updateRatings(game)
    io.to(`spectators:${game.id}`).emit('spectate:ended', { gameId })

    io.to(game.white).emit('gameEnd', { result: 'draw' })
    io.to(game.black).emit('gameEnd', { result: 'draw' })
  })

  socket.on('resign', ({ gameId }) => {
    const game = data.games.find(g => g.id === gameId && g.status === 'playing')
    if (!game || ![game.white, game.black].includes(socket.userId)) return

    const winner = game.white === socket.userId ? game.black : game.white
    game.status = 'finished'
    game.result = winner === game.white ? 'white' : 'black'
    game.endedAt = new Date().toISOString()
    saveData(data)

    // Update ratings (randomized)
    updateRatings(game)
    io.to(`spectators:${game.id}`).emit('spectate:ended', { gameId })

    io.to(game.white).emit('gameEnd', { result: game.result, winner })
    io.to(game.black).emit('gameEnd', { result: game.result, winner })
  })

  socket.on('rematch', ({ gameId }) => {
    const game = data.games.find(g => g.id === gameId)
    if (!game || ![game.white, game.black].includes(socket.userId)) return

    const opponentId = game.white === socket.userId ? game.black : game.white
    io.to(opponentId).emit('rematchOffered', {
      gameId,
      from: socket.username,
      opponent: getOpponentPayload(socket.userId, game.timeControl, socket.username),
      timeControl: game.timeControl
    })
  })

  socket.on('acceptRematch', ({ gameId }) => {
    const oldGame = data.games.find(g => g.id === gameId)
    if (!oldGame || ![oldGame.white, oldGame.black].includes(socket.userId)) return

    const newGame = {
      id: generateId(),
      white: oldGame.black,
      black: oldGame.white,
      mode: oldGame.mode,
      timeControl: oldGame.timeControl,
      status: 'playing',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [],
      createdAt: new Date().toISOString()
    }

    data.games.push(newGame)
    saveData(data)

    io.to(oldGame.white).emit('matchFound', {
      game: newGame,
      gameId: newGame.id,
      color: 'black',
      opponent: getOpponentPayload(oldGame.black, newGame.timeControl)
    })
    io.to(oldGame.black).emit('matchFound', {
      game: newGame,
      gameId: newGame.id,
      color: 'white',
      opponent: getOpponentPayload(oldGame.white, newGame.timeControl)
    })
  })

  socket.on('sendMessage', ({ gameId, message }) => {
    const game = data.games.find(g => g.id === gameId)
    if (!game || ![game.white, game.black].includes(socket.userId) || typeof message !== 'string') return
    message = message.trim().slice(0, 300)
    if (!message) return

    const user = data.users.find(u => u.id === socket.userId)
    if (user && user.isMuted) {
      return socket.emit('chatError', { message: 'You are muted' })
    }

    const opponentId = game.white === socket.userId ? game.black : game.white
    const opponent = data.users.find(u => u.id === opponentId)
    const isAnonymous = data.users.find(u => u.id === socket.userId)?.anonymityEnabled
    io.to(opponentId).emit('chatMessage', { from: isAnonymous ? 'Anonymous' : socket.username, message, timestamp: new Date().toISOString() })
  })

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id)

    if (socket.userId) {
      const user = data.users.find(u => u.id === socket.userId)
      if (user) {
        user.isOnline = false
        user.lastSeen = new Date().toISOString()
        saveData(data)

        const friendships = data.friends.filter(f => f.userId === user.id || f.friendId === user.id)
        friendships.forEach(f => {
          const friendId = f.userId === user.id ? f.friendId : f.userId
          io.emit(`user:${friendId}:status`, { userId: user.id, isOnline: false, lastSeen: user.lastSeen })
        })
      }
    }

    if (socket.userId) {
      const abandonedGames = data.games.filter(game => game.status === 'playing' && [game.white, game.black].includes(socket.userId))
      abandonedGames.forEach(game => {
        const opponentId = game.white === socket.userId ? game.black : game.white
        game.status = 'finished'
        game.result = 'draw'
        game.endedAt = new Date().toISOString()
        io.to(opponentId).emit('opponentLeft', { gameId: game.id })
        io.to(`spectators:${game.id}`).emit('spectate:ended', { gameId: game.id })
      })
      if (abandonedGames.length) saveData(data)
    }
    waitingPlayers.forEach((queue) => {
      const index = queue.findIndex(p => p.socketId === socket.id)
      if (index !== -1) queue.splice(index, 1)
    })
    if (socket.userId) {
      let challengeRemoved = false
      friendChallenges.forEach((challenge, inviteId) => {
        if (challenge.userId === socket.userId) challengeRemoved = friendChallenges.delete(inviteId) || challengeRemoved
      })
      if (challengeRemoved) broadcastOpenChallenges()
    }

    broadcastOnlineCount()
  })
})

function updateRatings(game) {
  const whiteUser = data.users.find(u => u.id === game.white)
  const blackUser = data.users.find(u => u.id === game.black)
  if (!whiteUser || !blackUser) return

  const mode = getRatingMode(game.timeControl)
  const whiteRatings = ensureRatingMap(whiteUser)
  const blackRatings = ensureRatingMap(blackUser)

  const whiteWon = game.result === 'white'
  const blackWon = game.result === 'black'
  const isDraw = game.result === 'draw'

  // Random rating deltas: win +10..+50, loss -10..-40 (min 100), draw -5..+15
  const whiteDelta = isDraw ? DRAW_DELTA() : whiteWon ? WIN_DELTA() : LOSS_DELTA()
  const blackDelta = isDraw ? DRAW_DELTA() : blackWon ? WIN_DELTA() : LOSS_DELTA()

  whiteRatings[mode] = applyRandomDelta(whiteRatings[mode] || 400, whiteDelta)
  blackRatings[mode] = applyRandomDelta(blackRatings[mode] || 400, blackDelta)

  if (game.result === 'white') { whiteUser.stats.wins++; blackUser.stats.losses++ }
  else if (game.result === 'black') { blackUser.stats.wins++; whiteUser.stats.losses++ }
  else { whiteUser.stats.draws++; blackUser.stats.draws++ }

  saveData(data)

  // Notify clients about the applied rating changes (client must connect socket even as guest to receive)
  io.to(whiteUser.id).emit('ratingUpdate', {
    mode,
    rating: whiteRatings[mode],
    delta: whiteDelta,
    result: whiteWon ? 'win' : isDraw ? 'draw' : 'loss'
  })
  io.to(blackUser.id).emit('ratingUpdate', {
    mode,
    rating: blackRatings[mode],
    delta: blackDelta,
    result: blackWon ? 'win' : isDraw ? 'draw' : 'loss'
  })
}

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }))

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
  console.log(`DB file: ${DATA_FILE}`)
})
