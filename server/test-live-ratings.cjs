const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { createRequire } = require('node:module')
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

const serverDir = __dirname
const projectRoot = path.resolve(serverDir, '..')
const clientDir = path.join(projectRoot, 'client')
const requireServer = createRequire(path.join(serverDir, 'package.json'))
const requireClient = createRequire(path.join(clientDir, 'package.json'))
const jwt = requireServer('jsonwebtoken')
const { io } = requireClient('socket.io-client')
const { chromium } = requireClient('playwright')
const JWT_SECRET = 'komaru-live-ratings-test-secret'
const MODES = ['bullet', 'blitz', 'rapid', 'classical']
const CONTROLS = {
  bullet: { id: 'bullet-1', label: '1+0', initial: 60, increment: 0, category: 'bullet' },
  blitz: { id: 'blitz-5', label: '5+0', initial: 300, increment: 0, category: 'blitz' },
  rapid: { id: 'rapid-10', label: '10+0', initial: 600, increment: 0, category: 'rapid' },
  classical: { id: 'rapid-30', label: '30+0', initial: 1800, increment: 0, category: 'classical' },
}
const INITIAL_WHITE_RATINGS = { bullet: 410, blitz: 520, rapid: 630, classical: 740, puzzle: 850, puzzles: 850 }
const INITIAL_BLACK_RATINGS = { bullet: 810, blitz: 920, rapid: 1030, classical: 1140, puzzle: 1250, puzzles: 1250 }
const DEFAULT_STATS = { wins: 0, losses: 0, draws: 0, botWins: 0, botWins1000Plus: 0, lessonsCompleted: 0 }

async function getFreePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

function captureOutput(child) {
  let output = ''
  for (const stream of [child.stdout, child.stderr]) {
    stream?.on('data', chunk => {
      output += chunk.toString()
      if (output.length > 20000) output = output.slice(-10000)
    })
  }
  return () => output
}

async function waitForHttp(url, child, label, getOutput) {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`${label} exited (${child.exitCode}):\n${getOutput()}`)
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await delay(100)
  }
  throw new Error(`${label} did not become ready at ${url}:\n${getOutput()}`)
}

function waitForSocketEvent(socket, name, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, onEvent)
      reject(new Error(`Timed out waiting for Socket.IO ${name}`))
    }, timeoutMs)
    const onEvent = payload => {
      clearTimeout(timer)
      resolve(payload)
    }
    socket.once(name, onEvent)
  })
}

function emitWithAck(socket, name, payload, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(name, payload, (error, response) => {
      if (error) reject(error)
      else resolve(response)
    })
  })
}

async function connectAuthenticatedSocket(serverUrl, token) {
  const socket = io(serverUrl, { autoConnect: false, transports: ['websocket'], reconnection: false })
  const connected = waitForSocketEvent(socket, 'connect')
  socket.connect()
  await connected
  socket.emit('authenticate', token)
  return socket
}

function withTimeout(promise, timeoutMs, label) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs)
    })
  ]).finally(() => clearTimeout(timer))
}

async function getProfile(serverUrl, token) {
  const response = await withTimeout(
    fetch(`${serverUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } }),
    5000,
    'profile request'
  )
  const body = await withTimeout(response.json(), 5000, 'profile response body')
  assert.equal(response.status, 200, `profile read failed: ${body.error || response.status}`)
  return body.user
}

async function waitForStoredOnline(dataDir, userId, expected) {
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const database = JSON.parse(await readFile(path.join(dataDir, 'db.json'), 'utf8'))
    const user = database.users.find(candidate => candidate.id === userId)
    if (user?.isOnline === expected) return
    await delay(50)
  }
  throw new Error(`User ${userId} did not reach isOnline=${expected}`)
}

async function updateProfile(serverUrl, token, fields) {
  const response = await fetch(`${serverUrl}/api/auth/me`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(fields)
  })
  const body = await response.json()
  assert.equal(response.status, 200, `profile write failed: ${body.error || response.status}`)
  return body.user
}

function ratingValues(rating) {
  return Object.fromEntries(MODES.map(mode => [mode, rating[mode]]))
}

function assertOnlySelectedRatingChanged(before, after, mode) {
  for (const otherMode of MODES) {
    if (otherMode !== mode) assert.equal(after[otherMode], before[otherMode], `${otherMode} rating must remain unchanged`)
  }
}

async function startRandomMatch(white, black, control) {
  const searching = waitForSocketEvent(white, 'searching')
  white.emit('findMatch', { timeControl: control })
  await searching
  const whiteMatch = waitForSocketEvent(white, 'matchFound')
  const blackMatch = waitForSocketEvent(black, 'matchFound')
  black.emit('findMatch', { timeControl: control })
  return Promise.all([whiteMatch, blackMatch])
}

async function finishGame(white, black, gameId, result, expectedMode, serverUrl, whiteToken, blackToken) {
  const whiteUpdate = waitForSocketEvent(white, 'ratingUpdate')
  const blackUpdate = waitForSocketEvent(black, 'ratingUpdate')
  white.emit('finishGame', { gameId, result })
  const [whiteEvent, blackEvent] = await Promise.all([whiteUpdate, blackUpdate])
  const [whiteProfile, blackProfile] = await Promise.all([
    getProfile(serverUrl, whiteToken),
    getProfile(serverUrl, blackToken),
  ])
  assert.equal(whiteEvent.mode, expectedMode)
  assert.equal(blackEvent.mode, expectedMode)
  assert.equal(whiteEvent.rating, whiteProfile.rating[expectedMode])
  assert.equal(blackEvent.rating, blackProfile.rating[expectedMode])
  return { whiteEvent, blackEvent, whiteProfile, blackProfile }
}

async function stopChild(child, label = 'child') {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = new Promise(resolve => child.once('exit', () => resolve(true)))
  const termSent = child.kill('SIGTERM')
  process.stdout.write(`Cleanup: ${label} SIGTERM sent=${termSent}\n`)
  const termExit = await Promise.race([exited, delay(2000).then(() => false)])
  if (termExit || child.exitCode !== null || child.signalCode !== null) return
  const killSent = child.kill('SIGKILL')
  process.stdout.write(`Cleanup: ${label} SIGKILL sent=${killSent}\n`)
  if (!killSent) return
  const killExit = await Promise.race([exited, delay(2000).then(() => false)])
  if (!killExit && child.exitCode === null && child.signalCode === null) {
    throw new Error(`${label} did not exit after SIGKILL (pid=${child.pid})`)
  }
}

async function main() {
  process.stdout.write('Starting isolated rating sync test\n')
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'komaru-ratings-test-'))
  const serverPort = await getFreePort()
  let clientPort = await getFreePort()
  while (clientPort === serverPort) clientPort = await getFreePort()
  const serverUrl = `http://127.0.0.1:${serverPort}`
  const clientUrl = `http://127.0.0.1:${clientPort}`
  const sockets = []
  let serverProcess
  let viteProcess
  let browser
  let keepAlive

  try {
    keepAlive = setInterval(() => {}, 1000)
    const users = [
      { id: 'rating-white', username: 'RatingWhite', email: 'rating-white@example.test', rating: INITIAL_WHITE_RATINGS, stats: { ...DEFAULT_STATS }, createdAt: new Date().toISOString(), isOnline: false },
      { id: 'rating-black', username: 'RatingBlack', email: 'rating-black@example.test', rating: INITIAL_BLACK_RATINGS, stats: { ...DEFAULT_STATS }, createdAt: new Date().toISOString(), isOnline: false },
    ]
    await writeFile(path.join(dataDir, 'db.json'), JSON.stringify({ users, games: [], friends: [], friendRequests: [], puzzles: [], leaderboard: [] }))
    const whiteToken = jwt.sign({ id: users[0].id, username: users[0].username }, JWT_SECRET)
    const blackToken = jwt.sign({ id: users[1].id, username: users[1].username }, JWT_SECRET)

    serverProcess = spawn(process.execPath, [path.join(serverDir, 'index.js')], {
      cwd: serverDir,
      env: { ...process.env, NODE_ENV: 'test', PORT: String(serverPort), CLIENT_URL: clientUrl, JWT_SECRET, KOMARU_DATA_DIR: dataDir },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const serverOutput = captureOutput(serverProcess)
    await waitForHttp(`${serverUrl}/health`, serverProcess, 'test server', serverOutput)
    process.stdout.write('Rating test: temporary server ready\n')

    const initialWhite = await getProfile(serverUrl, whiteToken)
    const initialBlack = await getProfile(serverUrl, blackToken)
    assert.deepEqual(ratingValues(initialWhite.rating), ratingValues(INITIAL_WHITE_RATINGS))
    assert.deepEqual(ratingValues(initialBlack.rating), ratingValues(INITIAL_BLACK_RATINGS))
    const forgedProfile = await updateProfile(serverUrl, whiteToken, {
      bio: 'profile write preserves ratings',
      rating: { bullet: 1, blitz: 2, rapid: 3, classical: 4 }
    })
    assert.deepEqual(ratingValues(forgedProfile.rating), ratingValues(INITIAL_WHITE_RATINGS), 'profile writes must not replace server-owned ratings')
    assert.deepEqual(ratingValues((await getProfile(serverUrl, whiteToken)).rating), ratingValues(INITIAL_WHITE_RATINGS))
    process.stdout.write('Rating test: profile map preserved\n')

    const white = await connectAuthenticatedSocket(serverUrl, whiteToken)
    const black = await connectAuthenticatedSocket(serverUrl, blackToken)
    sockets.push(white, black)

    for (const mode of MODES) {
      const control = CONTROLS[mode]
      const beforeRandomWhite = await getProfile(serverUrl, whiteToken)
      const beforeRandomBlack = await getProfile(serverUrl, blackToken)
      const [randomWhiteMatch, randomBlackMatch] = await startRandomMatch(white, black, control)
      assert.equal(randomWhiteMatch.game.timeControl.category, mode)
      assert.equal(randomWhiteMatch.opponent.rating, beforeRandomBlack.rating[mode])
      assert.equal(randomBlackMatch.opponent.rating, beforeRandomWhite.rating[mode])
      assert.equal(randomWhiteMatch.gameId, randomBlackMatch.gameId)

      const randomResult = await finishGame(white, black, randomWhiteMatch.gameId, 'white', mode, serverUrl, whiteToken, blackToken)
      assertOnlySelectedRatingChanged(ratingValues(beforeRandomWhite.rating), ratingValues(randomResult.whiteProfile.rating), mode)
      assertOnlySelectedRatingChanged(ratingValues(beforeRandomBlack.rating), ratingValues(randomResult.blackProfile.rating), mode)
      assert.equal(randomResult.whiteEvent.rating - beforeRandomWhite.rating[mode], randomResult.whiteEvent.delta)
      assert.equal(randomResult.blackEvent.rating - beforeRandomBlack.rating[mode], randomResult.blackEvent.delta)

      const beforeInviteWhite = randomResult.whiteProfile
      const beforeInviteBlack = randomResult.blackProfile
      const challengeCreated = waitForSocketEvent(white, 'challenge:created')
      const openChallenges = waitForSocketEvent(black, 'challenge:list')
      white.emit('challenge:create', { timeControl: control })
      const { inviteId } = await challengeCreated
      const openList = await openChallenges
      const listedChallenge = openList.challenges.find(item => item.inviteId === inviteId)
      assert.ok(listedChallenge, `${mode} invite should appear in the lobby`)
      assert.equal(listedChallenge.rating, beforeInviteWhite.rating[mode])
      assert.equal(listedChallenge.timeControl.category, mode)

      const inviteWhiteMatch = waitForSocketEvent(white, 'matchFound')
      const inviteBlackMatch = waitForSocketEvent(black, 'matchFound')
      const closedChallenges = waitForSocketEvent(black, 'challenge:list')
      const inviteAck = emitWithAck(black, 'challenge:join', { inviteId })
      const [inviteWhite, inviteBlack, ack, closedList] = await Promise.all([
        inviteWhiteMatch, inviteBlackMatch, inviteAck, closedChallenges,
      ])
      assert.equal(ack.ok, true)
      assert.equal(closedList.challenges.some(item => item.inviteId === inviteId), false)
      assert.equal(inviteWhite.color, 'white')
      assert.equal(inviteBlack.color, 'black')
      assert.equal(inviteWhite.gameId, inviteBlack.gameId)
      assert.equal(inviteWhite.game.timeControl.category, mode)
      assert.equal(inviteWhite.opponent.rating, beforeInviteBlack.rating[mode])
      assert.equal(inviteBlack.opponent.rating, beforeInviteWhite.rating[mode])

      const drawOffer = waitForSocketEvent(black, 'drawOffered')
      white.emit('offerDraw', { gameId: inviteWhite.gameId })
      await drawOffer
      const inviteDrawWhiteUpdate = waitForSocketEvent(white, 'ratingUpdate')
      const inviteDrawBlackUpdate = waitForSocketEvent(black, 'ratingUpdate')
      black.emit('acceptDraw', { gameId: inviteWhite.gameId })
      const [drawWhiteEvent, drawBlackEvent] = await Promise.all([inviteDrawWhiteUpdate, inviteDrawBlackUpdate])
      assert.equal(drawWhiteEvent.mode, mode)
      assert.equal(drawBlackEvent.mode, mode)
      const [afterInviteWhite, afterInviteBlack] = await Promise.all([
        getProfile(serverUrl, whiteToken), getProfile(serverUrl, blackToken),
      ])
      assert.equal(afterInviteWhite.rating[mode], drawWhiteEvent.rating)
      assert.equal(afterInviteBlack.rating[mode], drawBlackEvent.rating)

      const rematchOffer = waitForSocketEvent(black, 'rematchOffered')
      white.emit('rematch', { gameId: inviteWhite.gameId })
      const offer = await rematchOffer
      assert.equal(offer.opponent.rating, afterInviteWhite.rating[mode])
      assert.equal(offer.timeControl.category, mode)

      const rematchWhiteMatch = waitForSocketEvent(white, 'matchFound')
      const rematchBlackMatch = waitForSocketEvent(black, 'matchFound')
      black.emit('acceptRematch', { gameId: inviteWhite.gameId })
      const [rematchWhite, rematchBlack] = await Promise.all([rematchWhiteMatch, rematchBlackMatch])
      assert.equal(rematchWhite.game.timeControl.category, mode)
      assert.equal(rematchWhite.color, 'black')
      assert.equal(rematchBlack.color, 'white')
      assert.equal(rematchWhite.gameId, rematchBlack.gameId)
      assert.equal(rematchWhite.opponent.rating, afterInviteBlack.rating[mode])
      assert.equal(rematchBlack.opponent.rating, afterInviteWhite.rating[mode])

      const rematchUpdates = await finishGame(white, black, rematchWhite.gameId, 'draw', mode, serverUrl, whiteToken, blackToken)
      assert.equal(rematchUpdates.whiteEvent.mode, mode)
      assert.equal(rematchUpdates.blackEvent.mode, mode)
      process.stdout.write(`Rating test: ${mode} passed\n`)
    }

    white.disconnect()
    await waitForStoredOnline(dataDir, users[0].id, false)
    process.stdout.write('Rating test: prior white socket disconnected\n')

    const vitePath = path.join(clientDir, 'node_modules/vite/bin/vite.js')
    viteProcess = spawn(process.execPath, [vitePath, '--host', '127.0.0.1', '--port', String(clientPort), '--strictPort'], {
      cwd: clientDir,
      env: { ...process.env, VITE_API_URL: '', VITE_SERVER_URL: serverUrl },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const viteOutput = captureOutput(viteProcess)
    await waitForHttp(clientUrl, viteProcess, 'Vite dev server', viteOutput)
    process.stdout.write('Rating test: AuthContext browser harness ready\n')
    browser = await chromium.launch({ headless: true, timeout: 15000 })
    process.stdout.write('Rating test: Chromium launched\n')
    const page = await browser.newPage()
    await page.addInitScript(() => {
      localStorage.setItem('komaru_lang_manual', '1')
      localStorage.setItem('komaru_country_manual', '1')
    })
    await page.goto(clientUrl, { waitUntil: 'domcontentloaded' })
    process.stdout.write('Rating test: client page loaded\n')
    const contextRating = await page.evaluate(async initialRatings => {
      const { sanitizeUser, applyRatingUpdate } = await import('/src/context/AuthContext.jsx')
      const user = sanitizeUser({ id: 'context-rating-test', username: 'ContextTest', rating: initialRatings })
      const updated = applyRatingUpdate(user, { mode: 'classical', rating: 777 })
      const rejected = applyRatingUpdate(updated, { mode: 'unknown', rating: 999 })
      return { before: user.rating, after: updated.rating, invalidUpdateIgnored: rejected === updated }
    }, INITIAL_WHITE_RATINGS)
    process.stdout.write('Rating test: AuthContext map helper evaluated\n')
    assert.deepEqual(ratingValues(contextRating.before), ratingValues(INITIAL_WHITE_RATINGS))
    assert.equal(contextRating.after.classical, 777)
    assert.equal(contextRating.after.bullet, INITIAL_WHITE_RATINGS.bullet)
    assert.equal(contextRating.after.blitz, INITIAL_WHITE_RATINGS.blitz)
    assert.equal(contextRating.after.rapid, INITIAL_WHITE_RATINGS.rapid)
    assert.equal(contextRating.invalidUpdateIgnored, true)

    process.stdout.write(`Rating test: starting Play UI integration (server exit=${serverProcess.exitCode})\n`)
    const playHealth = await withTimeout(fetch(`${serverUrl}/health`), 5000, 'Play test server health request')
    process.stdout.write(`Rating test: Play test server health ${playHealth.status}\n`)
    const beforePlayWhite = await getProfile(serverUrl, whiteToken)
    process.stdout.write('Rating test: Play white profile fetched\n')
    const beforePlayBlack = await getProfile(serverUrl, blackToken)
    process.stdout.write('Rating test: Play black profile fetched\n')
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.evaluate(({ token, profile }) => {
      localStorage.setItem('komaru_token', token)
      localStorage.setItem('komaru_local_user', JSON.stringify(profile))
    }, { token: whiteToken, profile: beforePlayWhite })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByTestId('play-view').waitFor({ state: 'visible' })
    await page.waitForFunction(() => {
      const button = document.querySelector('[data-testid="play-find-game"]')
      return button && !button.disabled
    }, null, { timeout: 15000 })
    process.stdout.write('Rating test: authenticated Play ready\n')
    await waitForStoredOnline(dataDir, users[0].id, true)
    process.stdout.write('Rating test: browser socket authenticated\n')
    const rapidControlButton = page.getByTestId('play-time-control-rapid-10')
    await withTimeout(rapidControlButton.waitFor({ state: 'visible', timeout: 5000 }), 6000, 'rapid control visibility')
    process.stdout.write('Rating test: rapid control visible\n')
    await withTimeout(rapidControlButton.click({ timeout: 5000 }), 6000, 'rapid control click')
    process.stdout.write('Rating test: rapid control selected\n')
    await withTimeout(page.getByTestId('play-find-game').click({ timeout: 5000 }), 6000, 'Play find-game click')
    process.stdout.write('Rating test: find-game clicked\n')
    await withTimeout(page.getByTestId('play-searching').waitFor({ state: 'visible', timeout: 5000 }), 6000, 'Play searching indicator')
    process.stdout.write('Rating test: browser searching state visible\n')
    const blackMatch = waitForSocketEvent(black, 'matchFound')
    process.stdout.write(`Rating test: requesting black match (socket connected=${black.connected})\n`)
    black.emit('findMatch', { timeControl: CONTROLS.rapid })
    process.stdout.write('Rating test: black match request sent\n')
    const blackMatchData = await withTimeout(blackMatch, 12000, 'black matchFound event').catch(error => {
      throw new Error(`${error.message}\nServer output:\n${serverOutput()}`)
    })
    process.stdout.write(`Rating test: Play match started (${blackMatchData.gameId})\n`)
    const playLayout = page.getByTestId('play-active-layout')
    await withTimeout(playLayout.waitFor({ state: 'visible', timeout: 5000 }), 6000, 'Play active layout')
    const opponentRatingBadge = page.getByTestId('play-opponent-rating')
    const userRatingBadge = page.getByTestId('play-user-rating')
    await withTimeout(opponentRatingBadge.waitFor({ state: 'visible', timeout: 5000 }), 6000, 'opponent rating badge')
    await withTimeout(userRatingBadge.waitFor({ state: 'visible', timeout: 5000 }), 6000, 'user rating badge')
    assert.equal(await opponentRatingBadge.getAttribute('data-rating-mode'), 'rapid')
    assert.equal(await opponentRatingBadge.getAttribute('data-rating-value'), String(beforePlayBlack.rating.rapid))
    assert.equal(await userRatingBadge.getAttribute('data-rating-mode'), 'rapid')
    assert.equal(await userRatingBadge.getAttribute('data-rating-value'), String(beforePlayWhite.rating.rapid))
    assert.equal(blackMatchData.opponent.rating, beforePlayWhite.rating.rapid)
    const layoutMetrics = await playLayout.evaluate(element => {
      const board = element.querySelector('[data-testid="play-board-panel"]')
      const panel = element.querySelector('[data-testid="play-game-panel"]')
      const style = getComputedStyle(panel)
      return {
        columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length,
        boardWidth: board.getBoundingClientRect().width,
        panelWidth: panel.getBoundingClientRect().width,
        position: style.position,
        top: Number.parseFloat(style.top),
        panelHeight: panel.getBoundingClientRect().height,
        viewportHeight: window.innerHeight,
      }
    })
    assert.equal(layoutMetrics.columns, 2)
    assert.equal(layoutMetrics.position, 'sticky')
    assert.equal(layoutMetrics.top, 72)
    assert.ok(Math.abs(layoutMetrics.panelHeight - (layoutMetrics.viewportHeight - 88)) < 1)
    const boardShare = layoutMetrics.boardWidth / (layoutMetrics.boardWidth + layoutMetrics.panelWidth)
    assert.ok(boardShare >= 0.52 && boardShare <= 0.55, 'Play should reserve roughly 52–55% for the board')
    process.stdout.write(`Rating test: desktop layout columns=${layoutMetrics.columns}, boardShare=${boardShare.toFixed(3)}, stickyTop=${layoutMetrics.top}px, panelHeight=${layoutMetrics.panelHeight}px\n`)

    await page.setViewportSize({ width: 390, height: 844 })
    const mobileMetrics = await playLayout.evaluate(element => {
      const board = element.querySelector('[data-testid="play-board-panel"]')
      const panel = element.querySelector('[data-testid="play-game-panel"]')
      return {
        columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length,
        position: getComputedStyle(panel).position,
        boardBottom: board.getBoundingClientRect().bottom,
        panelTop: panel.getBoundingClientRect().top,
      }
    })
    assert.equal(mobileMetrics.columns, 1)
    assert.equal(mobileMetrics.position, 'static')
    assert.ok(mobileMetrics.panelTop >= mobileMetrics.boardBottom, 'mobile layout should stack the panel below the board')
    process.stdout.write(`Rating test: mobile layout columns=${mobileMetrics.columns}, panelPosition=${mobileMetrics.position}\n`)
    await page.setViewportSize({ width: 1440, height: 1000 })

    const blackRatingUpdate = waitForSocketEvent(black, 'ratingUpdate')
    black.emit('finishGame', { gameId: blackMatchData.gameId, result: 'black' })
    const blackUpdate = await blackRatingUpdate
    process.stdout.write('Rating test: server ratingUpdate received\n')
    assert.equal(blackUpdate.mode, 'rapid')
    const afterPlayWhite = await getProfile(serverUrl, whiteToken)
    await page.waitForFunction(rating => document.querySelector('[data-testid="play-user-rating"]')?.getAttribute('data-rating-value') === String(rating), afterPlayWhite.rating.rapid, { timeout: 10000 })
    assert.equal(await userRatingBadge.getAttribute('data-rating-value'), String(afterPlayWhite.rating.rapid), 'Play should apply the authenticated user’s ratingUpdate to the selected control')

    process.stdout.write('PASS four-mode rating persistence, Play ratingUpdate UI, and sticky board-panel layout\n')
  } finally {
    const cleanupErrors = []
    process.stdout.write('Cleanup: closing Socket.IO clients\n')
    for (const socket of sockets) {
      try {
        socket.disconnect()
        socket.io.disconnect()
      } catch (error) {
        cleanupErrors.push(error)
      }
    }
    if (browser) {
      try {
        await browser.close()
      } catch (error) {
        cleanupErrors.push(error)
      }
    }
    process.stdout.write('Cleanup: stopping Vite\n')
    try {
      await stopChild(viteProcess, 'Vite')
    } catch (error) {
      cleanupErrors.push(error)
    }
    process.stdout.write('Cleanup: stopping test server\n')
    try {
      await stopChild(serverProcess, 'test server')
    } catch (error) {
      cleanupErrors.push(error)
    }
    try {
      await rm(dataDir, { recursive: true, force: true })
    } catch (error) {
      cleanupErrors.push(error)
    }
    if (keepAlive) clearInterval(keepAlive)
    process.stdout.write('Cleanup: complete\n')
    if (cleanupErrors.length) throw cleanupErrors[0]
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
