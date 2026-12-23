const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const net = require('node:net')
const path = require('node:path')
const { chromium } = require('playwright')
const { setTimeout: delay } = require('node:timers/promises')

let baseUrl = process.env.E2E_BASE_URL || null
const startsPreview = !baseUrl
const devMode = process.env.E2E_DEV === '1'
let preview

async function getFreePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

async function waitForPreview() {
  const startedAt = Date.now()
  while (Date.now() - startedAt < 30000) {
    if (preview?.exitCode !== null && preview?.exitCode !== undefined) {
      throw new Error(`Vite preview exited with code ${preview.exitCode}`)
    }
    try {
      const response = await fetch(baseUrl)
      if (response.ok) return
    } catch {}
    await delay(250)
  }
  throw new Error(`Vite preview did not become ready at ${baseUrl}`)
}

async function rightClickDrag(page, board, from, to) {
  const squareCenter = async (square) => {
    const box = await board.locator(`rect[data-square="${square}"]`).boundingBox()
    assert.ok(box, `square ${square} should be visible`)
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const start = await squareCenter(from)
  const end = await squareCenter(to)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(end.x, end.y, { steps: 8 })
  await page.mouse.up({ button: 'right' })
}

async function main() {
  if (startsPreview) {
    const port = await getFreePort()
    baseUrl = `http://127.0.0.1:${port}`
    const viteArgs = devMode ? ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'] : ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort']
    preview = spawn(process.execPath, [path.join(__dirname, 'node_modules/vite/bin/vite.js'), ...viteArgs], {
      cwd: __dirname,
      stdio: 'inherit',
    })
    await waitForPreview()
  }

  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const browserErrors = []
  let browserStage = 'initial load'
  page.on('pageerror', error => browserErrors.push(`${browserStage}: pageerror: ${error.message}`))
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push(`${browserStage}: console: ${message.text()}`)
  })

  try {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('__komaru_test_seeded') === '1') return
      localStorage.clear()
      sessionStorage.clear()
      localStorage.setItem('komaru_lang', 'ru')
      localStorage.setItem('komaru_lang_manual', '1')
      localStorage.setItem('komaru_country_manual', '1')
      sessionStorage.setItem('__komaru_test_seeded', '1')
    })
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    browserStage = 'guest login'
    await page.getByText('Играть как гость', { exact: true }).click()
    browserStage = 'Bots navigation'
    await page.getByText('Боты', { exact: true }).click()
    await page.getByRole('heading', { name: 'Игра против ботов' }).waitFor()

    await page.locator('.bot-select-card:not([disabled])').first().click()
    const playButton = page.getByRole('button', { name: /ИГРАТЬ/ })
    await playButton.waitFor()
    const setupPanel = page.locator('aside').filter({ has: playButton })
    assert.equal(await setupPanel.evaluate(element => getComputedStyle(element).position), 'sticky', 'bot setup panel should be sticky on desktop')
    await page.getByTestId('bot-mode-toggle').click()
    await page.getByTestId('bot-mode-chess960').click()
    assert.equal(await page.getByTestId('bot-mode-chess960').getAttribute('aria-checked'), 'true')
    await page.getByTestId('bot-mode-fen').click()
    const fenInput = page.getByTestId('bot-custom-fen')
    await fenInput.fill('not a FEN')
    assert.equal(await playButton.isDisabled(), true, 'invalid custom FEN should prevent starting')
    await fenInput.fill('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    assert.equal(await playButton.isDisabled(), false, 'valid FEN should permit starting')
    await page.getByTestId('bot-mode-classic').click()
    const hintToggle = page.getByTestId('bot-assist-hints')
    await hintToggle.click()
    assert.equal(await hintToggle.getAttribute('aria-checked'), 'true')
    const untimedControl = page.getByTestId('time-control-untimed')
    await untimedControl.click()
    assert.equal(await untimedControl.getAttribute('aria-pressed'), 'true')
    browserStage = 'starting bot game'
    await playButton.click()

    const board = page.getByTestId('chessboard')
    await board.waitFor({ state: 'visible' })
    const activePanel = page.getByTestId('active-bot-panel')
    assert.equal(await activePanel.evaluate(element => getComputedStyle(element).position), 'sticky', 'active bot controls should stay in a sticky panel')
    assert.equal(await page.getByTestId('player-timer').count(), 0, 'untimed games should not render clocks')
    await page.getByTestId('eval-bar').waitFor({ state: 'visible' })
    const hintArrow = board.locator('[data-arrow-kind="hint"]')
    await hintArrow.waitFor({ state: 'attached' })
    assert.equal(await hintArrow.getAttribute('data-arrow-width'), '9', 'hint arrow strokes should use 15% of a 60 px square')
    const openingFen = await board.getAttribute('data-fen')
    const desktopBoardBox = await board.boundingBox()
    assert.ok(desktopBoardBox, 'chessboard should have a visible bounding box')
    assert.ok(desktopBoardBox.width <= 720, 'desktop board should not exceed 720 px')
    await board.locator('image').first().waitFor({ state: 'attached' })
    const renderedPieceWidth = Number(await board.locator('image').first().getAttribute('width'))
    assert.ok(Math.abs(renderedPieceWidth - 52.8) < 0.1, 'pieces should occupy 88% of a 60 px square')
    await page.setViewportSize({ width: 390, height: 844 })
    const mobileBoardBox = await board.boundingBox()
    assert.ok(mobileBoardBox && mobileBoardBox.width <= 390, 'board should fit a 390 px viewport')
    await page.setViewportSize({ width: 1440, height: 1000 })

    browserStage = 'legal move selection'
    await page.locator('rect[data-square="e2"]').click()
    await page.waitForFunction(() => document.querySelectorAll('[data-legal-move]').length === 2)
    const legalTargets = await board.locator('[data-legal-move]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-legal-move')).sort())
    assert.deepEqual(legalTargets, ['e3', 'e4'], 'selecting e2 should show the legal target dots')
    const legalDotColors = await board.locator('[data-legal-move]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('data-legal-move'), node.getAttribute('fill')]).sort((left, right) => left[0].localeCompare(right[0])))
    assert.deepEqual(legalDotColors, [['e3', 'rgba(56, 189, 248, 0.35)'], ['e4', 'rgba(0, 0, 0, 0.18)']], 'legal dots should use the specified contrasting colors')

    browserStage = 'annotation draw and clear'
    await rightClickDrag(page, board, 'a1', 'h8')
    const arrow = board.locator('[data-annotation-type="arrow"][data-annotation-from="a1"][data-annotation-to="h8"]')
    await arrow.waitFor({ state: 'attached' })
    await rightClickDrag(page, board, 'a1', 'h8')
    await arrow.waitFor({ state: 'detached' })

    const circle = board.locator('[data-annotation-type="circle"][data-annotation-square="d4"]')
    const d4Box = await board.locator('rect[data-square="d4"]').boundingBox()
    assert.ok(d4Box, 'square d4 should be visible')
    const d4 = { x: d4Box.x + d4Box.width / 2, y: d4Box.y + d4Box.height / 2 }
    await page.mouse.click(d4.x, d4.y, { button: 'right' })
    await circle.waitFor({ state: 'attached' })
    await page.mouse.click(d4.x, d4.y, { button: 'right' })
    await circle.waitFor({ state: 'detached' })

    browserStage = 'player and bot moves'
    await page.locator('rect[data-square="e4"]').click()
    await page.waitForFunction((previousFen) => {
      const currentFen = document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen')
      return currentFen && currentFen !== previousFen && currentFen.split(' ')[1] === 'b'
    }, openingFen)
    await page.getByTestId('bot-move-quality').waitFor({ state: 'visible', timeout: 10000 })
    const playerFen = await board.getAttribute('data-fen')
    const highlightedSquares = await board.locator('[data-last-move-square]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-last-move-square')).sort())
    assert.deepEqual(highlightedSquares, ['e2', 'e4'], 'both last-move squares should glow')
    const pieceAnimation = board.locator('[data-piece-animation]')
    await pieceAnimation.waitFor({ state: 'attached' })
    assert.equal(await pieceAnimation.evaluate(element => getComputedStyle(element).animationName), 'piece-move-3d', 'piece movement should use translate3d animation')
    assert.equal(await pieceAnimation.evaluate(element => getComputedStyle(element).animationDuration), '0.22s', 'piece movement should animate for 220 ms')
    await page.locator('rect[data-square="e7"]').click()
    assert.equal(await board.getAttribute('data-fen'), playerFen, 'opponent-side clicks must not change the player position')
    await page.waitForFunction((previousFen) => {
      const currentFen = document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen')
      return currentFen && currentFen !== previousFen && currentFen.split(' ')[1] === 'w'
    }, playerFen, { timeout: 15000 })

    browserStage = 'endgame report handoff'
    const reportFen = await board.getAttribute('data-fen')
    await page.getByRole('button', { name: 'Сдаться' }).click()
    await page.getByTestId('endgame-modal').waitFor({ state: 'visible' })
    await page.getByTestId('endgame-report').click()
    await page.waitForFunction(() => window.location.hash === '#analysis')
    await page.waitForFunction(expectedFen => document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen') === expectedFen, reportFen)

    browserStage = 'settings persistence'
    await page.getByRole('button', { name: 'Настройки' }).click()
    const schemeButton = page.getByTestId('board-scheme-brown-blue')
    await schemeButton.click()
    assert.equal(await schemeButton.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_board_scheme')), 'brown-blue')

    const themeBefore = await page.evaluate(() => localStorage.getItem('komaru_theme') || 'dark')
    await page.getByTestId('theme-toggle').click()
    const savedTheme = await page.evaluate(() => localStorage.getItem('komaru_theme'))
    assert.notEqual(savedTheme, themeBefore, 'theme choice should persist')

    const orangePreset = page.getByTestId('annotation-color-orange')
    await orangePreset.click()
    assert.equal(await orangePreset.getAttribute('aria-pressed'), 'true', 'selected annotation color should be marked pressed')
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_annotation_color')), 'orange')

    await page.getByRole('button', { name: 'Фигуры', exact: true }).click()
    const catalog = page.getByTestId('piece-set-catalog')
    const catalogCount = await catalog.locator('[data-piece-set-id]').count()
    const freeCount = await catalog.locator('[data-piece-set-locked="false"]').count()
    const lockedCount = await catalog.locator('[data-piece-set-locked="true"]').count()
    assert.equal(catalogCount, 110, 'catalog should show 110 styles')
    assert.equal(freeCount, 10, 'catalog should expose exactly 10 free styles')
    assert.equal(lockedCount, 100, 'catalog should expose exactly 100 locked styles')
    const lockedSet = catalog.locator('[data-piece-set-id="anarcandy"]')
    assert.match(await lockedSet.innerText(), /Решите ещё/, 'locked style should explain its unlock condition')
    assert.equal(await lockedSet.locator('img').count(), 6, 'locked style should show a piece preview')
    await catalog.locator('[data-piece-set-id="merida"]').click()
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_piece_set')), 'merida')

    const soundToggle = page.getByTestId('sound-toggle')
    assert.equal(await soundToggle.getAttribute('aria-checked'), 'true')
    await soundToggle.click()
    assert.equal(await soundToggle.getAttribute('aria-checked'), 'false')
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_sound_enabled')), 'false')

    const anonymityToggle = page.getByTestId('anonymity-toggle')
    await anonymityToggle.click()
    await page.waitForFunction(() => document.querySelector('[data-testid="anonymity-toggle"]')?.getAttribute('aria-pressed') === 'true')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('komaru_local_user')).anonymityEnabled), true)

    await page.getByTestId('language-option-en').click()
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_lang')), 'en')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await page.getByRole('heading', { name: 'Play online', exact: true }).waitFor()
    assert.ok(await page.getByTestId('bullet-icon').count() > 0, 'Play time controls should use the vector bullet icon')

    const persistedSettings = await page.evaluate(() => ({
      boardScheme: localStorage.getItem('komaru_board_scheme'),
      theme: localStorage.getItem('komaru_theme'),
      pieceSet: localStorage.getItem('komaru_piece_set'),
      annotationColor: localStorage.getItem('komaru_annotation_color'),
      soundEnabled: localStorage.getItem('komaru_sound_enabled'),
      language: localStorage.getItem('komaru_lang'),
      anonymous: JSON.parse(localStorage.getItem('komaru_local_user')).anonymityEnabled,
    }))
    assert.deepEqual(persistedSettings, { boardScheme: 'brown-blue', theme: savedTheme, pieceSet: 'merida', annotationColor: 'orange', soundEnabled: 'false', language: 'en', anonymous: true })

    browserStage = 'settings reload'
    await page.reload({ waitUntil: 'domcontentloaded' })
    const persistedAfterReload = await page.evaluate(() => ({
      boardScheme: localStorage.getItem('komaru_board_scheme'),
      theme: localStorage.getItem('komaru_theme'),
      pieceSet: localStorage.getItem('komaru_piece_set'),
      annotationColor: localStorage.getItem('komaru_annotation_color'),
      soundEnabled: localStorage.getItem('komaru_sound_enabled'),
      language: localStorage.getItem('komaru_lang'),
      anonymous: JSON.parse(localStorage.getItem('komaru_local_user')).anonymityEnabled,
    }))
    assert.deepEqual(persistedAfterReload, persistedSettings, 'all selected Settings values should survive a page reload')

    assert.deepEqual(browserErrors, [], `browser reported errors:\n${browserErrors.join('\n')}`)
    console.log('PASS bot modes, hints, untimed clocks, endgame Analysis handoff, board behavior, 10/100 catalog, Settings, and Play bullet/i18n')
  } finally {
    await browser.close()
    if (preview && !preview.killed) preview.kill('SIGTERM')
  }
}

main().catch(error => {
  console.error(error)
  if (preview && !preview.killed) preview.kill('SIGTERM')
  process.exitCode = 1
})
