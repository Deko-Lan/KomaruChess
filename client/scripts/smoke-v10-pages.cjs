// Quick headless smoke test: every main page opens without console errors, and the v10 layout fixes hold.
// Usage: node scripts/smoke-v10-pages.cjs            (serves the built dist via `vite preview`)
//        SMOKE_MODE=dev node scripts/smoke-v10-pages.cjs   (serves the source via `vite dev`)
const assert = require('node:assert/strict')
const net = require('node:net')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { chromium } = require('playwright')

const root = path.join(__dirname, '..')
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const getFreePort = () => new Promise((resolve, reject) => {
  const server = net.createServer()
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)) })
  server.on('error', reject)
})
// Browser/network noise that does not come from the app: geo-IP lookups and external images are blocked offline.
const IGNORED = [/Failed to load resource/i, /net::ERR/i, /ipwho|ipapi/i, /ERR_INTERNET|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION/i, /socket\.io|WebSocket/i]

async function main() {
  const mode = process.env.SMOKE_MODE === 'dev' ? 'dev' : 'preview'
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), mode, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' })
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try { if ((await fetch(baseUrl)).ok) break } catch {}
    await delay(250)
  }
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  const ignored = []
  let stage = 'load'
  const record = text => (IGNORED.some(pattern => pattern.test(text)) ? ignored : errors).push(`${stage}: ${text}`)
  page.on('pageerror', error => record(`pageerror: ${error.message}`))
  page.on('console', message => { if (message.type() === 'error') record(`console: ${message.text()}`) })

  // The app resets plain hash edits through its popstate guard, so navigate the way navigateTo() does.
  const go = view => page.evaluate(value => { window.history.pushState({ guard: true }, '', `#${value}`); window.dispatchEvent(new HashChangeEvent('hashchange')) }, view)
  const results = []
  const check = (name, condition, detail = '') => { assert.ok(condition, `${name} ${detail}`); results.push(name) }
  try {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('__smoke_seeded') === '1') return
      localStorage.clear()
      sessionStorage.clear()
      localStorage.setItem('komaru_lang', 'ru')
      localStorage.setItem('komaru_lang_manual', '1')
      localStorage.setItem('komaru_country_manual', '1')
      localStorage.setItem('komaru_country', 'RU')
      sessionStorage.setItem('__smoke_seeded', '1')
    })
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    stage = 'guest login'
    await page.getByText('Играть как гость', { exact: true }).click()
    await page.getByTestId('sidebar').waitFor()

    // ---- every main page opens without a crash ----
    for (const view of ['play', 'bots', 'puzzles', 'analysis', 'learn', 'friends', 'leaderboard', 'spectate', 'community', 'profile', 'settings', 'shop']) {
      stage = `page #${view}`
      await go(view)
      await page.waitForTimeout(500)
      check(`#${view} renders`, (await page.getByText('Что-то пошло не так').count()) === 0)
    }

    // ---- left panel: menu button in the sidebar corner, compact profile row ----
    stage = 'sidebar'
    await go('bots')
    const menu = page.getByTestId('sidebar-menu-toggle')
    const menuBox = await menu.boundingBox()
    check('menu button is in the sidebar top-left corner', menuBox && menuBox.x < 60 && menuBox.y < 140, JSON.stringify(menuBox))
    const rowTops = await Promise.all(['sidebar-theme', 'sidebar-settings', 'sidebar-logout'].map(async id => (await page.getByTestId(id).boundingBox()).y))
    check('theme/settings/logout icons share one row', Math.max(...rowTops) - Math.min(...rowTops) < 2, JSON.stringify(rowTops))
    const profileBox = await page.getByTestId('sidebar-profile').boundingBox()
    check('profile avatar sits on the same row as the icons', Math.abs(profileBox.y + profileBox.height / 2 - (rowTops[0] + 16)) < 14)
    const headerMenuVisible = await page.locator('header button[aria-label]').first().isVisible()
    check('header has no desktop menu button', !headerMenuVisible || (await page.locator('header button.lg\\:hidden').first().isHidden()))
    check('language button shows a vector flag, not letters', (await page.locator('header [data-flag]').count()) >= 1 && !/^[A-Z]{2}$/.test((await page.locator('header button[aria-label^="Language"]').innerText()).trim()))
    await page.getByTestId('sidebar-theme').click()
    check('light theme applied', (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'light')
    const nickColor = await page.locator('.komaru-sidebar-nick').evaluate(element => getComputedStyle(element).color)
    check('profile nick is dark in the light theme', nickColor === 'rgb(15, 23, 42)', nickColor)
    await page.getByTestId('sidebar-theme').click()

    // ---- bots: sticky right panel and the Play button stay in view ----
    stage = 'bots setup'
    await page.locator('.bot-select-card:not([disabled])').first().click()
    const panel = page.getByTestId('bot-setup-panel')
    await panel.waitFor()
    const playButton = page.getByTestId('bot-start')
    await page.mouse.wheel(0, 900)
    await page.waitForTimeout(400)
    const panelBox = await panel.boundingBox()
    check('right panel is pinned 72px below the top after scrolling down', Math.abs(panelBox.y - 72) <= 1.5, `y=${panelBox.y}`)
    const playBox = await playButton.boundingBox()
    check('PLAY button is fully visible', playBox.y + playBox.height <= 900 + 1, `bottom=${playBox.y + playBox.height}`)
    await page.mouse.wheel(0, -2000)
    await page.waitForTimeout(300)
    check('right panel stays pinned after scrolling back up', Math.abs((await panel.boundingBox()).y - 72) <= 1.5 || (await panel.boundingBox()).y > 72)

    // ---- bots: the board does not move while the bot thinks; plates use "Name (Elo) [flag]" ----
    stage = 'bot game'
    await page.getByTestId('bot-color-black').click()
    await page.getByTestId('bot-start').click()
    const grid = page.getByTestId('board-square-grid')
    await grid.waitFor()
    const infoBar = page.getByTestId('bot-info-bar')
    const baseline = { board: await grid.boundingBox(), bar: await infoBar.boundingBox() }
    const samples = []
    for (let index = 0; index < 14; index += 1) {
      samples.push({ board: await grid.boundingBox(), bar: await infoBar.boundingBox() })
      await page.waitForTimeout(80)
    }
    check('board stays put while the bot thinks', samples.every(sample => Math.abs(sample.board.y - baseline.board.y) < 0.5 && Math.abs(sample.board.height - baseline.board.height) < 0.5), JSON.stringify(samples.map(sample => sample.board.y)))
    check('bot info bar keeps a constant height', samples.every(sample => Math.abs(sample.bar.height - baseline.bar.height) < 0.5))
    check('board is large and square', baseline.board.width >= 520 && Math.abs(baseline.board.width - baseline.board.height) < 1.5, `${baseline.board.width}x${baseline.board.height}`)
    const strips = page.locator('[data-player-strip="true"]')
    check('two player plates', (await strips.count()) === 2)
    const stripHeights = await strips.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().height)))
    check('player plates have a fixed height', stripHeights[0] === stripHeights[1] && stripHeights[0] <= 52, JSON.stringify(stripHeights))
    const plateText = await strips.first().innerText()
    check('plate shows "(rating)"', /\(\d+\)/.test(plateText), plateText)
    check('plates carry SVG flags', (await strips.locator('[data-flag] svg').count()) >= 1)
    check('plate has no emoji/letter flag', !/[\u{1F1E6}-\u{1F1FF}]/u.test(plateText))

    stage = 'bot commentary'
    await page.getByTestId('bot-move-comment').waitFor({ timeout: 20000 })
    const commentText = await page.getByTestId('bot-move-comment').innerText()
    check('live Russian comment for the bot move', /[А-Яа-я]{4,}/.test(commentText) && !/Приблизительная/.test(commentText), commentText)
    await page.locator('rect[data-square="e7"]').click()
    await page.locator('rect[data-square="e5"]').click()
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="bot-move-comments"] li').length >= 2, null, { timeout: 25000 })
    check('every move gets a comment', (await page.locator('[data-testid="bot-move-comments"] li').count()) >= 2)
    await page.waitForTimeout(1500)

    // ---- settings: board cards and piece catalogue ----
    stage = 'settings'
    await go('settings')
    await page.getByRole('button', { name: 'Доски', exact: true }).click()
    await page.waitForSelector('[data-testid^="board-scheme-"]')
    const boardCards = await page.locator('[data-testid^="board-scheme-"]').evaluateAll(cards => cards.map(card => {
      const name = card.querySelector('span.block')
      const badge = card.querySelector('span.rounded-full')
      const lock = card.querySelector('svg.lucide-lock')
      const intersects = badge && lock ? !(badge.getBoundingClientRect().right <= lock.getBoundingClientRect().left || badge.getBoundingClientRect().left >= lock.getBoundingClientRect().right) : false
      return { text: name?.textContent, clipped: name ? name.scrollWidth > name.clientWidth + 1 : false, width: Math.round(name?.getBoundingClientRect().width || 0), intersects }
    }))
    check('board names are not cut off', boardCards.every(card => !card.clipped && card.width > 40), JSON.stringify(boardCards.slice(0, 4)))
    check('shop badge does not overlap the lock', boardCards.every(card => !card.intersects))
    await page.getByRole('button', { name: 'Фигуры', exact: true }).click()
    await page.getByTestId('piece-set-catalog').waitFor()
    const filterTops = await page.locator('[data-testid="piece-set-filters"] button').evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)))
    check('filters are one even row', filterTops.length === 3 && new Set(filterTops).size === 1, JSON.stringify(filterTops))
    const pieceNames = await page.locator('[data-piece-set-id] span.block').evaluateAll(items => items.slice(0, 24).map(item => ({ text: item.textContent, clipped: item.scrollWidth > item.clientWidth + 1 })))
    check('piece set names are not truncated', pieceNames.every(item => !item.clipped), JSON.stringify(pieceNames.filter(item => item.clipped)))
    const rendered = await page.locator('[data-piece-set-id]').count()
    check('catalogue renders in pages (not all at once)', rendered <= 24 + 1, `rendered=${rendered}`)
    const switchTimes = []
    for (let index = 0; index < 4; index += 1) {
      const card = page.locator('[data-piece-set-id]:not([data-piece-set-locked="true"])').nth(index)
      const started = Date.now()
      await card.click()
      await page.waitForFunction(element => element.getAttribute('aria-pressed') === 'true', await card.elementHandle())
      switchTimes.push(Date.now() - started)
    }
    check('switching piece sets is quick', Math.max(...switchTimes) < 700, JSON.stringify(switchTimes))
    await page.getByRole('button', { name: 'Бесплатные', exact: true }).click()
    await page.getByRole('button', { name: 'Открываемые', exact: true }).click()
    await page.getByRole('button', { name: 'Все', exact: true }).click()
    const showMore = page.getByTestId('piece-set-show-more')
    if (await showMore.count()) { await showMore.click(); check('show more adds cards', (await page.locator('[data-piece-set-id]').count()) > 24) }

    // ---- profile flag picker (vector flags) ----
    stage = 'profile'
    await go('profile')
    await page.waitForTimeout(500)

    check('no console or page errors', errors.length === 0, `\n${errors.join('\n')}`)
    console.log(`PASS ${results.length} checks. Ignored environment noise: ${ignored.length} message(s).`)
  } catch (error) {
    console.error(`FAILED at stage "${stage}": ${error.message}`)
    if (errors.length) console.error(`Console errors:\n${errors.join('\n')}`)
    try { await page.screenshot({ path: '/tmp/smoke-v10-fail.png' }); console.error(`URL: ${page.url()}\nBODY: ${(await page.evaluate(() => document.body.innerText)).slice(0, 700)}`) } catch {}
    process.exitCode = 1
  } finally {
    await browser.close()
    server.kill('SIGTERM')
  }
}

main().catch(error => { console.error(error); process.exit(1) })
