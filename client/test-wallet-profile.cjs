const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { mkdtemp, rm } = require('node:fs/promises')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

const serverDir = path.resolve(__dirname, '..', 'server')

async function getFreePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Test server exited with ${child.exitCode}`)
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await delay(100)
  }
  throw new Error(`Test server did not become ready at ${url}`)
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(2000)])
  if (child.exitCode === null) {
    child.kill('SIGKILL')
    await new Promise(resolve => child.once('exit', resolve))
  }
}

async function main() {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'komaru-wallet-profile-'))
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const server = spawn(process.execPath, [path.join(serverDir, 'index.js')], {
    cwd: serverDir,
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), CLIENT_URL: baseUrl, JWT_SECRET: 'wallet-profile-test-secret', KOMARU_DATA_DIR: dataDir },
    stdio: 'ignore',
  })

  try {
    await waitForServer(`${baseUrl}/health`, server)
    const suffix = Date.now().toString(36)
    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: `Wallet${suffix.slice(-7)}`, email: `wallet-${suffix}@example.test`, password: 'isolated-wallet-test-password' }),
    })
    const registered = await registration.json()
    assert.equal(registration.status, 200)
    assert.equal(registered.user.komaruCoins, 0)
    assert.deepEqual(registered.user.shopInventory, [])
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${registered.token}` }

    const update = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ komaruCoins: 125, shopInventory: ['board:neon', 'title:tactician'] }),
    })
    assert.equal(update.status, 200)
    const updated = await update.json()
    assert.equal(updated.user.komaruCoins, 125)
    assert.deepEqual(updated.user.shopInventory, ['board:neon', 'title:tactician'])

    const invalid = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ komaruCoins: -1 }),
    })
    assert.equal(invalid.status, 400)
    const profile = await fetch(`${baseUrl}/api/auth/me`, { headers })
    const current = await profile.json()
    assert.equal(current.user.komaruCoins, 125)
    assert.deepEqual(current.user.shopInventory, ['board:neon', 'title:tactician'])
    console.log('PASS registration, profile sync, persistence, and wallet validation')
  } finally {
    await stopServer(server)
    await rm(dataDir, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
