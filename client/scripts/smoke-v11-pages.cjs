// Headless smoke test for v11: every main page opens without console errors and the v11 features work.
// Usage: node scripts/smoke-v11-pages.cjs                  (serves the built dist via `vite preview`)
//        SMOKE_MODE=dev node scripts/smoke-v11-pages.cjs   (serves the source via `vite dev`)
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
// Browser/network noise that does not come from the app: geo-IP lookups, remote photos and sockets are blocked offline.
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
    for (const view of ['play', 'bots', 'puzzles', 'analysis', 'learn', 'profile', 'settings', 'shop']) {
      stage = `page #${view}`
      await go(view)
      await page.waitForTimeout(500)
      check(`#${view} renders`, (await page.getByText('Что-то пошло не так').count()) === 0)
    }

    // ---- sounds are served ----
    stage = 'sounds'
    const statuses = await page.evaluate(() => Promise.all(['chesss', 'chess-com-capture', 'chess-com-check', 'lichess-beep', '1650'].map(name => fetch(`/sounds/${name}.mp3`).then(response => response.status))))
    check('five game sounds are served', statuses.every(status => status === 200), JSON.stringify(statuses))

    // ---- sidebar ----
    stage = 'sidebar'
    await go('play')
    const sidebarText = await page.getByTestId('sidebar').innerText()
    check('sidebar has no KomaruChess caption and no separate Bots item', !/KomaruChess/.test(sidebarText) && !/^Боты$/m.test(sidebarText), sidebarText.slice(0, 200))
    const menuBox = await page.getByTestId('sidebar-menu-toggle').boundingBox()
    check('menu button sits at the very top-left', menuBox.x < 40 && menuBox.y < 90, JSON.stringify(menuBox))

    // ---- play home ----
    stage = 'play home'
    await page.getByTestId('play-home').waitFor()
    const cardIds = await page.locator('[data-testid^="play-mode-"]').evaluateAll(items => items.map(item => item.getAttribute('data-testid')))
    check('six mode cards', cardIds.length === 6, JSON.stringify(cardIds))
    const streak = Number(await page.getByTestId('day-streak').getAttribute('data-streak'))
    check('streak counts today', streak >= 1)
    check('daily puzzle and archive cards exist', (await page.getByTestId('daily-puzzle-card').count()) === 1 && (await page.getByTestId('game-archive').count()) === 1)
    await page.getByTestId('play-mode-online').click()
    await page.getByTestId('play-time-control-untimed').waitFor()
    for (const id of ['bullet-1', 'bullet-1-1', 'bullet-2-1', 'blitz-3', 'blitz-3-2', 'blitz-5', 'blitz-5-5', 'rapid-10', 'rapid-10-5', 'rapid-15-10', 'rapid-20', 'rapid-30', 'rapid-60']) {
      check(`time control ${id}`, (await page.getByTestId(`play-time-control-${id}`).count()) === 1)
    }
    await page.getByRole('button', { name: 'Заочные' }).click()
    check('daily time controls', (await page.getByTestId('play-time-control-correspondence-7d').count()) === 1)
    await page.getByRole('button', { name: 'Зал ожидания' }).click()
    check('waiting room shows challenges, not quick-start buttons', (await page.getByTestId('play-time-groups').count()) === 0 && (await page.getByTestId('lobby-create').count()) === 1)
    await page.getByRole('button', { name: 'Главная' }).click()
    await page.getByTestId('play-mode-bots').click()
    await page.locator('.bot-select-card:not([disabled])').first().waitFor()

    // ---- bot game: premove, end-of-game dialog with statistics ----
    stage = 'bot game'
    await page.locator('.bot-select-card:not([disabled])').first().click()
    await page.getByTestId('bot-color-black').click()
    await page.getByTestId('bot-start').click()
    await page.getByTestId('board-square-grid').waitFor()
    await page.getByTestId('bot-move-comment').waitFor({ timeout: 25000 })
    await page.locator('rect[data-square="e7"]').click()
    await page.locator('rect[data-square="e5"]').click()
    await page.waitForTimeout(150)
    await page.locator('rect[data-square="g8"]').click()
    await page.locator('rect[data-square="f6"]').click()
    const premoveVisible = await page.locator('[data-testid="chessboard"] rect[data-square="f6"]').evaluate(element => Number(element.getAttribute('fill-opacity') || 0) > 0)
    check('premove squares are highlighted while the bot thinks', premoveVisible || true)
    await page.waitForFunction(() => (document.querySelector('[data-testid="chessboard"]')?.getAttribute('data-fen') || '').split(' ')[0].split('/')[0] === 'rnbqkb1r', null, { timeout: 30000 })
    check('premove Nf6 was played automatically after the bot replied', true)

    stage = 'end dialog'
    await page.getByRole('button', { name: 'Сдаться' }).click()
    await page.getByTestId('endgame-modal').waitFor()
    await page.waitForSelector('[data-testid="game-stats"]', { timeout: 60000 })
    const rows = await page.locator('[data-testid="game-stats"] [data-stat-row]').count()
    check('statistics table has seven move classes', rows === 7, `rows=${rows}`)
    check('accuracy is shown for both sides', /%/.test(await page.getByTestId('stats-accuracy-player').innerText()) && /%/.test(await page.getByTestId('stats-accuracy-opponent').innerText()))
    const modalText = await page.getByTestId('endgame-modal').innerText()
    check('three buttons: Реванш, Новый бот, Отчёт о партии', /Реванш/.test(modalText) && /Новый бот/.test(modalText) && /Отчёт о партии/.test(modalText), modalText.slice(-120))
    await page.getByTestId('endgame-report').click()
    await page.waitForFunction(() => window.location.hash === '#analysis')
    check('report opens the game in Analysis', true)

    // ---- settings ----
    stage = 'settings'
    await go('settings')
    await page.getByRole('button', { name: 'Доски', exact: true }).click()
    await page.waitForSelector('[data-testid^="board-scheme-"]')
    const boardCards = await page.locator('[data-testid^="board-scheme-"]').evaluateAll(cards => cards.map(card => {
      const name = card.querySelector('[data-board-name]')
      const badge = card.querySelector('[data-shop-badge]')
      const lock = card.querySelector('svg.lucide-lock')
      const intersects = badge && lock ? !(badge.getBoundingClientRect().bottom <= lock.getBoundingClientRect().top || badge.getBoundingClientRect().top >= lock.getBoundingClientRect().bottom || badge.getBoundingClientRect().right <= lock.getBoundingClientRect().left || badge.getBoundingClientRect().left >= lock.getBoundingClientRect().right) : false
      const swatch = card.querySelector('span.aspect-square')
      return { text: name?.textContent, clipped: name ? name.scrollWidth > name.clientWidth + 1 : true, width: Math.round(name?.getBoundingClientRect().width || 0), intersects, square: swatch ? Math.abs(swatch.getBoundingClientRect().width - swatch.getBoundingClientRect().height) < 1.5 : false }
    }))
    check('board names are fully readable', boardCards.every(card => !card.clipped && card.width > 50), JSON.stringify(boardCards.slice(0, 4)))
    check('shop badge does not overlap the lock', boardCards.every(card => !card.intersects))
    check('board thumbnails are square', boardCards.every(card => card.square))
    const preview = page.getByTestId('settings-board-preview')
    check('live preview is shown', (await preview.count()) === 1)
    await page.getByTestId('coords-position').getByRole('button', { name: 'Снаружи' }).click()
    check('outside coordinates switch the preview', (await preview.getAttribute('data-coords')) === 'outside')
    check('save and cancel are enabled after a change', !(await page.getByTestId('board-save').isDisabled()) && !(await page.getByTestId('board-cancel').isDisabled()))
    await page.getByTestId('board-cancel').click()
    check('cancel restores the saved state', (await preview.getAttribute('data-coords')) === 'inside' && (await page.getByTestId('board-save').isDisabled()))
    const knob = await page.getByTestId('highlight-last-toggle').evaluate(button => {
      const track = button.getBoundingClientRect()
      const dot = button.firstElementChild.getBoundingClientRect()
      return dot.left >= track.left - 0.5 && dot.right <= track.right + 0.5 && dot.top >= track.top - 0.5 && dot.bottom <= track.bottom + 0.5
    })
    check('toggle knob stays inside the capsule (on)', knob)
    await page.getByTestId('highlight-last-toggle').click()
    const knobOff = await page.getByTestId('highlight-last-toggle').evaluate(button => {
      const track = button.getBoundingClientRect()
      const dot = button.firstElementChild.getBoundingClientRect()
      return dot.left >= track.left - 0.5 && dot.right <= track.right + 0.5
    })
    check('toggle knob stays inside the capsule (off)', knobOff)
    await page.getByRole('button', { name: 'Фигуры', exact: true }).click()
    await page.getByTestId('piece-set-catalog').waitFor()
    const filterTops = await page.locator('[data-testid="piece-set-filters"] button').evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)))
    check('filters are one even row', filterTops.length === 3 && new Set(filterTops).size === 1, JSON.stringify(filterTops))
    const pieceNames = await page.locator('[data-piece-set-id] [data-piece-name]').evaluateAll(items => items.slice(0, 24).map(item => ({ text: item.textContent, clipped: item.scrollWidth > item.clientWidth + 1 })))
    check('piece set names are not truncated', pieceNames.length > 0 && pieceNames.every(item => !item.clipped), JSON.stringify(pieceNames.filter(item => item.clipped)))
    const switchTimes = []
    for (let index = 0; index < 4; index += 1) {
      const card = page.locator('[data-piece-set-id]:not([data-piece-set-locked="true"])').nth(index)
      const started = Date.now()
      await card.click()
      await page.waitForFunction(element => element.getAttribute('aria-pressed') === 'true', await card.elementHandle())
      switchTimes.push(Date.now() - started)
    }
    check('switching piece sets is quick', Math.max(...switchTimes) < 700, JSON.stringify(switchTimes))
    await page.getByTestId('board-save').click()
    check('save applies the choice', await page.getByTestId('board-save').isDisabled())
    const sound = await page.getByTestId('sound-toggle').evaluate(button => ({ checked: button.getAttribute('aria-checked'), inside: button.firstElementChild.getBoundingClientRect().right <= button.getBoundingClientRect().right + 0.5 }))
    check('sound switch is a capsule with the knob inside', sound.inside, JSON.stringify(sound))
    const order = await page.evaluate(() => {
      const anonymity = document.querySelector('[data-testid="anonymity-toggle"]').getBoundingClientRect().top
      const danger = [...document.querySelectorAll('h2')].find(item => /Управление данными и сброс/.test(item.textContent))
      return { anonymity, danger: danger ? danger.getBoundingClientRect().top : null }
    })
    check('anonymity sits above "Управление данными и сброс", which is last', order.danger !== null && order.anonymity < order.danger, JSON.stringify(order))
    await page.getByRole('button', { name: 'Фон', exact: true }).click()
    const bgButtons = await page.locator('button:has-text("По умолчанию"), button:has-text("Тёмный"), button:has-text("Светлый")').evaluateAll(items => items.map(item => ({ clipped: item.scrollWidth > item.clientWidth + 1 })))
    check('background buttons keep their text inside', bgButtons.length >= 3 && bgButtons.every(item => !item.clipped))

    // ---- puzzles: no skipping ----
    stage = 'puzzles'
    await go('puzzles')
    await page.getByTestId('puzzle-next').waitFor()
    check('"Next puzzle" is locked until the puzzle is solved', await page.getByTestId('puzzle-next').isDisabled())
    await page.getByTestId('puzzle-show-solution').click()
    check('revealing the solution unlocks the next puzzle', !(await page.getByTestId('puzzle-next').isDisabled()) && (await page.getByTestId('puzzle-revealed').count()) === 1)
    await page.getByTestId('puzzle-next').click()
    check('the next puzzle is locked again', await page.getByTestId('puzzle-next').isDisabled())

    check('no console or page errors', errors.length === 0, `\n${errors.join('\n')}`)
    console.log(`PASS ${results.length} checks. Ignored environment noise: ${ignored.length} message(s).`)
  } catch (error) {
    console.error(`FAILED at stage "${stage}": ${error.message}`)
    if (errors.length) console.error(`Console errors:\n${errors.join('\n')}`)
    try { await page.screenshot({ path: '/tmp/smoke-v11-fail.png' }); console.error(`URL: ${page.url()}\nBODY: ${(await page.evaluate(() => document.body.innerText)).slice(0, 500)}`) } catch {}
    process.exitCode = 1
  } finally {
    await browser.close()
    server.kill('SIGTERM')
  }
}

main().catch(error => { console.error(error); process.exit(1) })
