const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const net = require('node:net')
const path = require('node:path')
const { chromium } = require('playwright')
const { setTimeout: delay } = require('node:timers/promises')

async function getFreePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

async function main() {
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const vite = spawn(process.execPath, [path.join(__dirname, '../node_modules/vite/bin/vite.js'), 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: path.resolve(__dirname, '..'), stdio: 'ignore' })
  const browser = await chromium.launch({ headless: true })
  try {
    let ready = false
    for (let attempt = 0; attempt < 120; attempt += 1) {
      try { ready = (await fetch(baseUrl)).ok } catch {}
      if (ready) break
      await delay(250)
    }
    assert.ok(ready, 'Vite dev server should become available')
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    await page.addInitScript(() => localStorage.setItem('komaru_lang', 'ru'))
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByText('Играть как гость', { exact: true }).click()
    await page.evaluate(() => {
      const user = JSON.parse(localStorage.getItem('komaru_local_user'))
      const items = ['frame:aurora', 'title:strategist']
      localStorage.setItem(`komaru_wallet_v1:${user.id}`, JSON.stringify({ version: 1, balance: 0, ownedItems: items, claimedRewards: [] }))
      localStorage.setItem(`komaru_profile_frame_v1:${user.id}`, items[0])
      localStorage.setItem(`komaru_profile_title_v1:${user.id}`, items[1])
    })
    await page.getByTestId('sidebar').waitFor({ state: 'visible' })
    await page.getByTestId('sidebar').getByRole('button', { name: 'Настройки' }).click()
    await page.getByTestId('settings-open-shop').waitFor({ state: 'visible' })
    await page.getByTestId('sidebar-profile').click()
    await page.getByTestId('profile-avatar-frame').waitFor({ state: 'visible' })
    assert.equal(await page.getByTestId('profile-avatar-frame').getAttribute('data-frame-id'), 'frame:aurora')
    assert.equal(await page.getByTestId('profile-active-title').getAttribute('data-title-id'), 'title:strategist')
    assert.deepEqual(pageErrors, [])
    console.log('PASS profile route, owned frame and title display')
  } finally {
    await browser.close()
    vite.kill('SIGTERM')
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
