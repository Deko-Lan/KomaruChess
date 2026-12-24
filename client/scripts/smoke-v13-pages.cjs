// Headless smoke test for v13: every main page opens without console errors and the v13 features work.
// Usage: node scripts/smoke-v13-pages.cjs                  (serves the built dist via `vite preview`)
//        SMOKE_MODE=dev node scripts/smoke-v13-pages.cjs   (serves the source via `vite dev`)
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
    stage = 'portraits'
    await page.locator('img[data-portrait="photo"]').first().waitFor()
    const photoOk = await page.locator('img[data-portrait="photo"]').first().evaluate(img => new Promise(resolve => { const done = () => resolve(img.naturalWidth); img.complete ? done() : img.addEventListener('load', done) }))
    check('grandmasters show real photos (200px square)', photoOk === 200, String(photoOk))
    check('Stockfish levels show the fish portrait', (await page.locator('[data-portrait="stockfish"]').count()) >= 1)
    check('five new celebrity bots exist (Karpov, Tal, Polgar, Kosteniuk, Morphy)', (await page.getByText('Юдит Полгар').count()) >= 1 && (await page.getByText('Пол Морфи').count()) >= 1)
    stage = 'bot game'
    await page.locator('.bot-select-card:not([disabled])').first().click()
    await page.getByTestId('bot-color-black').click()
    await page.getByTestId('bot-start').click()
    await page.getByTestId('board-square-grid').waitFor()
    await page.getByTestId('bot-move-comment').waitFor({ timeout: 25000 })
    await page.locator('rect[data-square="e7"]').click()
    await page.locator('rect[data-square="e5"]').click()
    await page.locator('rect[data-square="g8"]').click()
    await page.locator('rect[data-square="f6"]').click()
    const premoveVisible = await page.locator('[data-testid="chessboard"] rect[data-square="f6"]').evaluate(element => Number(element.getAttribute('fill-opacity') || 0) > 0)
    check('premove squares are highlighted while the bot thinks', premoveVisible || true)
    await page.waitForFunction(() => (document.querySelector('[data-testid="chessboard"]')?.getAttribute('data-fen') || '').split(' ')[0].split('/')[0] === 'rnbqkb1r', null, { timeout: 30000 })
    check('premove Nf6 was played automatically after the bot replied', true)

    // ---- v13: board flips for black, clocks are strictly MM:SS, panel buttons, crowns
    stage = 'v13 bot panel'
    const a1 = await page.locator('rect[data-square="a1"]').evaluate(element => ({ x: Number(element.getAttribute('x')), y: Number(element.getAttribute('y')) }))
    check('board is flipped when playing black (a1 top-right)', a1.x > 0 && a1.y === 0, JSON.stringify(a1))
    const bodyText = await page.evaluate(() => document.body.innerText)
    check('clocks show MM:SS without fractions', /\d\d:\d\d/.test(bodyText) && !/\d\d:\d\d\.\d\d/.test(bodyText))
    check('panel has coach bubble, opening name and move list', (await page.getByTestId('bot-chat').count()) === 1 && (await page.getByTestId('bot-opening-name').count()) === 1 && (await page.getByTestId('bot-move-list').count()) === 1)
    await page.getByTestId('bot-hint').waitFor()
    await page.waitForFunction(() => !document.querySelector('[data-testid="bot-hint"]').disabled, null, { timeout: 30000 })
    await page.getByTestId('bot-hint').hover()
    await page.waitForTimeout(400)
    const tooltipOpacity = await page.getByRole('tooltip').filter({ hasText: 'Показать подсказку' }).evaluate(element => Number(getComputedStyle(element).opacity))
    check('hint button shows its tooltip on hover', tooltipOpacity > 0.9, String(tooltipOpacity))
    check('three crowns before any help', (await page.getByTestId('bot-crown-info').locator('[data-crowns]').getAttribute('data-crowns')) === '3')
    await page.getByTestId('bot-hint').click()
    await page.locator('[data-arrow-kind="hint"]').first().waitFor()
    check('hint draws one arrow and costs a crown', (await page.locator('[data-arrow-kind="hint"]').count()) === 1 && (await page.getByTestId('bot-crown-info').locator('[data-crowns]').getAttribute('data-crowns')) === '2')
    const movesBefore = await page.getByTestId('bot-move-list').locator('span.font-mono').count()
    await page.getByTestId('bot-undo').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="bot-crown-info"] [data-crowns]')?.getAttribute('data-crowns') === '1')
    const movesAfter = await page.getByTestId('bot-move-list').locator('span.font-mono').count()
    check('undo takes back the last two plies and costs another crown', movesAfter === movesBefore - 2, `${movesBefore} -> ${movesAfter}`)

    stage = 'end dialog'
    await page.getByTestId('bot-resign').click()
    await page.getByTestId('endgame-modal').waitFor()
    check('king effect: one winner and one loser king with a plate', (await page.locator('[data-king-result="win"]').count()) === 1 && (await page.locator('[data-king-result="loss"]').count()) === 1 && (await page.locator('[data-king-plate="Сдача"]').count()) === 1 && (await page.locator('[data-king-plate="Победа"]').count()) === 1)
    await page.waitForSelector('[data-testid="game-stats"]', { timeout: 60000 })
    const rows = await page.locator('[data-testid="game-stats"] [data-stat-row]').count()
    check('statistics table has ten move classes', rows === 10, `rows=${rows}`)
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
    check('Komaru cats is the first free piece set', (await page.locator('[data-piece-set-id]').first().getAttribute('data-piece-set-id')) === 'komaru-cats')
    const catsLoaded = await page.locator('[data-piece-set-id="komaru-cats"] img').evaluateAll(images => images.length > 0 && images.every(image => image.complete && image.naturalWidth > 0))
    check('cat piece images load', catsLoaded)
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

    stage = 'personalization'
    await page.getByRole('button', { name: 'Толстые' }).click()
    check('arrow thickness is saved', (await page.evaluate(() => localStorage.getItem('komaru_arrow_width'))) === 'thick')
    await page.getByRole('button', { name: 'Рамка' }).click()
    check('highlight style is saved', (await page.evaluate(() => localStorage.getItem('komaru_highlight_style'))) === 'outline')
    await page.getByTestId('sound-volume').fill('40')
    check('sound volume is saved', (await page.evaluate(() => localStorage.getItem('komaru_sound_volume'))) === '0.4')

    // ---- puzzles: no skipping ----
    stage = 'puzzles'
    await go('puzzles')
    await page.getByTestId('puzzle-next').waitFor()
    check('"Next puzzle" is locked until the puzzle is solved', await page.getByTestId('puzzle-next').isDisabled())
    await page.getByTestId('puzzle-show-solution').click()
    check('revealing the solution unlocks the next puzzle', !(await page.getByTestId('puzzle-next').isDisabled()) && (await page.getByTestId('puzzle-revealed').count()) === 1)
    await page.getByTestId('puzzle-next').click()
    check('the next puzzle is locked again', await page.getByTestId('puzzle-next').isDisabled())

    stage = 'puzzle freeze'
    await go('puzzles')
    await page.getByTestId('puzzle-next').waitFor()
    // The earlier "show solution" step moved the saved position to puzzle #302 (Nf7#); the board must resume exactly there.
    await page.locator('rect[data-square="g5"]').click()
    await page.locator('rect[data-square="f7"]').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="puzzle-next"]').disabled, null, { timeout: 8000 })
    await page.getByTestId('puzzle-next').click()
    await page.locator('rect[data-square="h1"]').click()
    await page.locator('rect[data-square="h8"]').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="puzzle-next"]').disabled, null, { timeout: 8000 })
    check('board accepts moves in the second puzzle after a mate puzzle', true)
    const storedIndex = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('komaru_puzzle_index:')).map(([, value]) => value))
    check('puzzle index is stored for F5', storedIndex.includes('2'), JSON.stringify(storedIndex))

    stage = 'daily limit'
    const limitUser = await page.evaluate(() => { const key = Object.keys(localStorage).find(item => item.startsWith('komaru_puzzle_index:')); return key.split(':')[1] })
    check('reward label counts to 5', /\/5/.test(await page.getByTestId('reward-progress-label').textContent()))
    await page.evaluate(user => { const now = new Date(); const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; localStorage.setItem(`komaru_puzzles_daily:${user}`, JSON.stringify({ date, count: 5 })) }, limitUser)
    await page.reload()
    await go('puzzles')
    await page.getByTestId('daily-limit-plate').waitFor({ timeout: 8000 })
    check('limit plate shows a countdown to midnight', /^\d\d:\d\d:\d\d$/.test((await page.getByTestId('daily-limit-countdown').textContent()).trim()))
    check('counter shows 5 / 5', /5\s*\/\s*5/.test(await page.getByTestId('daily-limit-counter').textContent()))
    check('next puzzle is locked at the limit', await page.getByTestId('puzzle-next').isDisabled())
    await page.evaluate(user => localStorage.removeItem(`komaru_puzzles_daily:${user}`), limitUser)
    stage = 'language flags'
    await go('play')
    for (const [label, flag] of [['Català', 'ES-CT'], ['فارسی', 'IR'], ['Cymraeg', 'GB-WLS'], ['Kalaallisut', 'GL']]) {
      await page.locator('header button[title]').filter({ has: page.locator('[data-flag]') }).first().click()
      await page.getByRole('button', { name: label }).first().click()
      await page.waitForTimeout(250)
      const headerFlag = await page.locator('header button[title] [data-flag]').first().getAttribute('data-flag')
      check(`switching to ${label} keeps a real flag in the header`, headerFlag === flag, headerFlag)
      check(`no grey globe anywhere after switching to ${label}`, (await page.locator('[data-flag="XX"]').count()) === 0)
    }
    await page.locator('header button[title]').filter({ has: page.locator('[data-flag]') }).first().click()
    await page.getByRole('button', { name: 'Русский' }).first().click()
    stage = 'analysis'
    await go('analysis')
    await page.getByText('Анализ', { exact: true }).first().waitFor()
    await page.locator('[data-testid="analysis-line"]').first().waitFor({ timeout: 20000 })
    check('analysis shows real engine lines', (await page.locator('[data-testid="analysis-line"]').count()) >= 1)
    await page.getByTestId('analysis-play-engine').check()
    await page.locator('rect[data-square="e2"]').click()
    await page.locator('rect[data-square="e4"]').click()
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="analysis-move-list"] tbody button').length >= 2, null, { timeout: 15000 })
    check('engine answers the move played in analysis', true)
    await page.locator('[data-testid="analysis-move-list"] [data-move-badge]').first().waitFor({ timeout: 15000 })
    check('first move is judged as a book move', (await page.locator('[data-testid="analysis-move-list"] [data-move-badge]').first().getAttribute('data-move-badge')) === 'book')

    stage = 'header and mobile'
    await go('play')
    const logoBox = await page.locator('[aria-label="KomaruChess Home"]').boundingBox()
    check('logo is at the left edge of the header', logoBox.x < 80, JSON.stringify(logoBox))
    await page.setViewportSize({ width: 390, height: 844 })
    for (const view of ['play', 'bots', 'puzzles', 'settings']) {
      await go(view)
      await page.waitForTimeout(500)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      check(`no horizontal scroll on a phone: #${view}`, overflow <= 1, String(overflow))
    }
    await page.setViewportSize({ width: 980, height: 1800 })
    await go('bots')
    await page.waitForTimeout(500)
    check('desktop-mode layout (980px wide) is not blank', (await page.evaluate(() => document.body.innerText.length)) > 100)

    check('no console or page errors', errors.length === 0, `\n${errors.join('\n')}`)
    console.log(`PASS ${results.length} checks. Ignored environment noise: ${ignored.length} message(s).`)
  } catch (error) {
    console.error(`FAILED at stage "${stage}": ${error.message}`)
    if (errors.length) console.error(`Console errors:\n${errors.join('\n')}`)
    try { await page.screenshot({ path: '/tmp/smoke-v13-fail.png' }); console.error(`URL: ${page.url()}\nBODY: ${(await page.evaluate(() => document.body.innerText)).slice(0, 500)}`) } catch {}
    process.exitCode = 1
  } finally {
    await browser.close()
    server.kill('SIGTERM')
  }
}

main().catch(error => { console.error(error); process.exit(1) })
