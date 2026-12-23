const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { mkdtemp, rm, writeFile } = require('node:fs/promises')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const { chromium } = require('playwright')
const { io } = require('socket.io-client')

const projectRoot = path.resolve(__dirname, '..')
const serverDir = path.join(projectRoot, 'server')
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const TEST_TIME_CONTROL = { id: 'blitz-5', label: '5+0', initial: 300, increment: 0 }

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
      const response = await fetch(url)
      if (response.ok) return
    } catch {}
    await delay(100)
  }
  throw new Error(`${label} did not become ready at ${url}:\n${getOutput()}`)
}

function waitForSocketEvent(socket, eventName, timeoutMs = 10000, label = eventName) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, onEvent)
      reject(new Error(`Timed out waiting for ${label}`))
    }, timeoutMs)
    const onEvent = payload => {
      clearTimeout(timer)
      resolve(payload)
    }
    socket.once(eventName, onEvent)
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

function emitWithAck(socket, eventName, payload, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(eventName, payload, (error, response) => {
      if (error) reject(error)
      else resolve(response)
    })
  })
}

async function registerUser(serverUrl, label) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const response = await fetch(`${serverUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: `Invite${label}${suffix.slice(-5)}`,
      email: `invite-${label}-${suffix}@example.test`,
      password: 'isolated-invite-test-password'
    })
  })
  const data = await response.json()
  assert.equal(response.status, 200, `test account registration failed: ${data.error || response.status}`)
  return data
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    delay(2000)
  ])
  if (child.exitCode === null) {
    child.kill('SIGKILL')
    await new Promise(resolve => child.once('exit', resolve))
  }
}

async function main() {
  const tempDataDir = await mkdtemp(path.join(os.tmpdir(), 'komaru-invite-test-'))
  const serverPort = await getFreePort()
  let clientPort = await getFreePort()
  while (clientPort === serverPort) clientPort = await getFreePort()
  const serverUrl = `http://127.0.0.1:${serverPort}`
  const clientUrl = `http://127.0.0.1:${clientPort}`
  const sockets = []
  let serverProcess
  let viteProcess
  let browser

  try {
    await writeFile(path.join(tempDataDir, 'db.json'), JSON.stringify({ users: [], games: [], friends: [], friendRequests: [], puzzles: [], leaderboard: [] }))
    serverProcess = spawn(process.execPath, [path.join(serverDir, 'index.js')], {
      cwd: serverDir,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(serverPort),
        CLIENT_URL: clientUrl,
        JWT_SECRET: 'komaru-invite-test-secret',
        KOMARU_DATA_DIR: tempDataDir,
        KOMARU_TEST_INVITE_JOIN_DELAY_MS: '1200'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const serverOutput = captureOutput(serverProcess)
    await waitForHttp(`${serverUrl}/health`, serverProcess, 'test server', serverOutput)

    const creatorAccount = await registerUser(serverUrl, 'Creator')
    const inviteeAccount = await registerUser(serverUrl, 'Invitee')
    const observerAccount = await registerUser(serverUrl, 'Observer')

    const vitePath = path.join(__dirname, 'node_modules/vite/bin/vite.js')
    viteProcess = spawn(process.execPath, [vitePath, '--host', '127.0.0.1', '--port', String(clientPort), '--strictPort'], {
      cwd: __dirname,
      env: { ...process.env, VITE_SERVER_URL: serverUrl },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const viteOutput = captureOutput(viteProcess)
    await waitForHttp(clientUrl, viteProcess, 'Vite dev server', viteOutput)

    browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    await page.addInitScript(({ user, token }) => {
      localStorage.setItem('komaru_token', token)
      localStorage.setItem('komaru_local_user', JSON.stringify(user))
      localStorage.setItem('komaru_lang', 'en')
      localStorage.setItem('komaru_lang_manual', '1')
      localStorage.setItem('komaru_country_manual', '1')
    }, { user: inviteeAccount.user, token: inviteeAccount.token })

    const creator = await connectAuthenticatedSocket(serverUrl, creatorAccount.token)
    sockets.push(creator)
    const createdInvite = waitForSocketEvent(creator, 'challenge:created')
    creator.emit('challenge:create', { timeControl: TEST_TIME_CONTROL })
    const { inviteId } = await createdInvite
    assert.ok(inviteId, 'server should return an invite id')
    const observer = await connectAuthenticatedSocket(serverUrl, observerAccount.token)
    sockets.push(observer)
    const openListPromise = waitForSocketEvent(observer, 'challenge:list', 10000, 'open lobby list response')
    observer.emit('challenge:list')
    const openList = await openListPromise
    assert.ok(openList.challenges.some(challenge => challenge.inviteId === inviteId), 'lobby challenge listing should include the new invite')
    const creatorMatchPromise = waitForSocketEvent(creator, 'matchFound', 30000, 'creator matchFound')
    await page.goto(`${clientUrl}/?invite=${encodeURIComponent(inviteId)}#play`, { waitUntil: 'domcontentloaded' })

    await page.waitForFunction(expected => new URL(window.location.href).searchParams.get('invite') === expected, inviteId, { timeout: 15000 })
    await delay(250)
    assert.equal(new URL(page.url()).searchParams.get('invite'), inviteId, 'invite query should remain while the server is deciding the join')

    const board = page.getByTestId('chessboard')
    await board.waitFor({ state: 'visible', timeout: 15000 })
    await page.waitForFunction(expected => new URL(window.location.href).searchParams.get('invite') !== expected, inviteId, { timeout: 10000 })
    assert.equal(creator.connected, true, 'creator socket should remain connected through invite acceptance')
    const creatorMatch = await creatorMatchPromise
    const refreshedObserver = await connectAuthenticatedSocket(serverUrl, observerAccount.token)
    sockets.push(refreshedObserver)
    const closedListPromise = waitForSocketEvent(refreshedObserver, 'challenge:list', 10000, 'refreshed lobby list after invite acceptance')
    refreshedObserver.emit('challenge:list')
    const closedList = await closedListPromise
    assert.equal(closedList.challenges.some(challenge => challenge.inviteId === inviteId), false, 'accepted invite should leave the lobby list')

    assert.equal(creatorMatch.inviteId, inviteId)
    assert.equal(creatorMatch.gameId, creatorMatch.game.id)
    assert.equal(creatorMatch.color, 'white')
    assert.equal(creatorMatch.game.fen, START_FEN)
    assert.deepEqual(creatorMatch.game.timeControl, TEST_TIME_CONTROL)
    assert.equal(creatorMatch.game.whiteTime, TEST_TIME_CONTROL.initial)
    assert.equal(creatorMatch.game.blackTime, TEST_TIME_CONTROL.initial)

    const inviteeReplaySocket = await connectAuthenticatedSocket(serverUrl, inviteeAccount.token)
    sockets.push(inviteeReplaySocket)
    const inviteeMatchPromise = waitForSocketEvent(inviteeReplaySocket, 'matchFound', 10000, 'invitee replay matchFound')
    const retryAckPromise = emitWithAck(inviteeReplaySocket, 'challenge:join', { inviteId })
    const [inviteeMatch, retryAck] = await Promise.all([inviteeMatchPromise, retryAckPromise])
    assert.equal(retryAck.ok, true, 'retry should acknowledge the already accepted invite')
    assert.equal(retryAck.gameId, creatorMatch.gameId, 'retry should reuse the active game')
    assert.equal(inviteeMatch.gameId, creatorMatch.gameId)
    assert.equal(inviteeMatch.color, 'black')
    assert.equal(inviteeMatch.game.fen, creatorMatch.game.fen)
    assert.deepEqual(inviteeMatch.game.timeControl, creatorMatch.game.timeControl)

    const invalidContext = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const invalidPage = await invalidContext.newPage()
    await invalidPage.addInitScript(({ user, token }) => {
      localStorage.setItem('komaru_token', token)
      localStorage.setItem('komaru_local_user', JSON.stringify(user))
      localStorage.setItem('komaru_lang', 'en')
      localStorage.setItem('komaru_lang_manual', '1')
      localStorage.setItem('komaru_country_manual', '1')
    }, { user: observerAccount.user, token: observerAccount.token })
    await invalidPage.goto(`${clientUrl}/?invite=missing-invite#play`, { waitUntil: 'domcontentloaded' })
    await invalidPage.waitForFunction(() => new URL(window.location.href).searchParams.get('invite') === 'missing-invite', null, { timeout: 15000 })
    await delay(250)
    assert.equal(new URL(invalidPage.url()).searchParams.get('invite'), 'missing-invite', 'rejected invite query should remain until the server responds')
    await invalidPage.waitForFunction(() => new URL(window.location.href).searchParams.get('invite') !== 'missing-invite', null, { timeout: 10000 })

    await invalidContext.close()
    await context.close()
    console.log('PASS deep-link retention, accepted/rejected acknowledgements, replay, colors, FEN, time control, and lobby list')
  } finally {
    for (const socket of sockets) socket.disconnect()
    if (browser) await browser.close()
    await stopChild(viteProcess)
    await stopChild(serverProcess)
    await rm(tempDataDir, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
