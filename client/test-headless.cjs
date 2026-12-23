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

async function dragPiece(page, board, from, to) {
  await board.locator(`rect[data-square="${from}"]`).scrollIntoViewIfNeeded()
  const squareCenter = async (square) => {
    const box = await board.locator(`rect[data-square="${square}"]`).boundingBox()
    assert.ok(box, `square ${square} should be visible`)
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const start = await squareCenter(from)
  const end = await squareCenter(to)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  const overlay = page.getByTestId('piece-drag-overlay')
  await overlay.waitFor({ state: 'visible' })
  const source = board.locator(`image[data-dragged-source="${from}"]`)
  await source.waitFor({ state: 'attached' })
  assert.equal(await source.evaluate(element => Number(getComputedStyle(element).opacity)), 0.25, 'dragging should leave a translucent source ghost')
  await page.mouse.move(end.x, end.y, { steps: 8 })
  await page.waitForFunction(target => document.querySelector(`svg[data-testid="chessboard"] rect[data-square="${target}"]`)?.getAttribute('data-drag-target') === 'true', to)
  const overlayStyle = await overlay.evaluate(element => ({
    position: getComputedStyle(element).position,
    left: Number.parseFloat(element.style.left),
    top: Number.parseFloat(element.style.top),
  }))
  assert.equal(overlayStyle.position, 'fixed', 'drag piece should follow the pointer in a fixed overlay')
  assert.ok(Math.abs(overlayStyle.left - end.x) < 1 && Math.abs(overlayStyle.top - end.y) < 1, 'drag overlay should remain centered under the pointer')
  await page.mouse.up()
  await overlay.waitFor({ state: 'detached' })
}

async function dragFirstLegalMove(page, board) {
  const fen = await board.getAttribute('data-fen')
  const [placement, turn] = fen.split(' ')
  const sourceSquares = []
  placement.split('/').forEach((rank, row) => {
    let file = 0
    for (const symbol of rank) {
      if (/\d/.test(symbol)) {
        file += Number(symbol)
      } else {
        const color = symbol === symbol.toUpperCase() ? 'w' : 'b'
        if (color === turn) sourceSquares.push(`${String.fromCharCode(97 + file)}${8 - row}`)
        file += 1
      }
    }
  })
  for (const from of sourceSquares) {
    await board.locator(`rect[data-square="${from}"]`).click()
    const targets = await board.locator('[data-legal-move]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-legal-move')))
    if (targets.length) {
      await dragPiece(page, board, from, targets[0])
      return { from, to: targets[0] }
    }
  }
  throw new Error('No legal move found for the active Analysis side')
}

function firstSquareOfColor(fen, color) {
  const ranks = fen.split(' ')[0].split('/')
  for (let row = 0; row < ranks.length; row += 1) {
    let file = 0
    for (const symbol of ranks[row]) {
      if (/\d/.test(symbol)) {
        file += Number(symbol)
        continue
      }
      if ((symbol === symbol.toUpperCase() ? 'w' : 'b') === color) {
        return `${String.fromCharCode(97 + file)}${8 - row}`
      }
      file += 1
    }
  }
  return null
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
    const expectedBotRapidRating = 633
    await page.evaluate(rapidRating => {
      const profile = JSON.parse(localStorage.getItem('komaru_local_user'))
      profile.rating = { ...profile.rating, bullet: 411, blitz: 522, rapid: rapidRating, classical: 744 }
      localStorage.setItem('komaru_local_user', JSON.stringify(profile))
      localStorage.setItem(`komaru_wallet_v1:${profile.id}`, JSON.stringify({ version: 1, balance: 10000, ownedItems: [], claimedRewards: [] }))
    }, expectedBotRapidRating)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByText('Боты', { exact: true }).waitFor({ state: 'visible' })
    browserStage = 'Bots navigation'
    await page.getByText('Боты', { exact: true }).click()
    await page.getByRole('heading', { name: 'Игра против ботов' }).waitFor()

    await page.locator('.bot-select-card:not([disabled])').first().click()
    const playButton = page.getByRole('button', { name: /ИГРАТЬ/ })
    await playButton.waitFor()
    const setupPanel = page.locator('aside').filter({ has: playButton })
    const setupPanelGeometry = await setupPanel.evaluate(element => ({
      position: getComputedStyle(element).position,
      top: Number.parseFloat(getComputedStyle(element).top),
      height: element.getBoundingClientRect().height,
    }))
    assert.equal(setupPanelGeometry.position, 'sticky', 'bot setup panel should be sticky on desktop')
    assert.equal(setupPanelGeometry.top, 72, 'right panels should stick 72 px below the viewport top')
    assert.ok(Math.abs(setupPanelGeometry.height - (1000 - 88)) < 1, 'right panels should fill the viewport minus 88 px')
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
    const assistAccordion = page.getByTestId('bot-assist-toggle')
    await assistAccordion.click()
    assert.equal(await assistAccordion.getAttribute('aria-expanded'), 'true')
    const hintToggle = page.getByTestId('bot-assist-hints')
    await hintToggle.click()
    assert.equal(await hintToggle.getAttribute('aria-checked'), 'true')
    await assistAccordion.click()
    assert.equal(await assistAccordion.getAttribute('aria-expanded'), 'false', 'assistance accordion should close on a second click')
    const timeAccordion = page.getByTestId('bot-time-controls-toggle')
    await timeAccordion.click()
    assert.equal(await timeAccordion.getAttribute('aria-expanded'), 'true')
    const untimedControl = page.getByTestId('time-control-untimed')
    await untimedControl.click()
    assert.equal(await untimedControl.getAttribute('aria-pressed'), 'true')
    assert.equal(await timeAccordion.getAttribute('aria-expanded'), 'false', 'choosing a control should collapse the time accordion')
    await timeAccordion.click()
    assert.equal(await timeAccordion.getAttribute('aria-expanded'), 'true')
    await timeAccordion.click()
    assert.equal(await timeAccordion.getAttribute('aria-expanded'), 'false', 'time accordion should close when clicked again')
    browserStage = 'starting bot game'
    await playButton.click()

    const board = page.getByTestId('chessboard')
    await board.waitFor({ state: 'visible' })
    const boardGrid = page.getByTestId('board-square-grid')
    const gridMetrics = await boardGrid.evaluate(element => ({
      display: getComputedStyle(element).display,
      columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length,
      rows: getComputedStyle(element).gridTemplateRows.trim().split(/\s+/).length,
      width: element.clientWidth,
      height: element.clientHeight,
      cells: element.querySelectorAll('[data-board-cell]').length,
    }))
    assert.equal(gridMetrics.display, 'grid')
    assert.equal(gridMetrics.columns, 8, 'board grid should contain eight columns')
    assert.equal(gridMetrics.rows, 8, 'board grid should contain eight rows')
    assert.equal(gridMetrics.cells, 64, 'board grid should contain 64 fixed cells')
    assert.ok(Math.abs(gridMetrics.width - gridMetrics.height) <= 1, 'board grid should stay square')
    const activePanel = page.getByTestId('active-bot-panel')
    const activePanelGeometry = await activePanel.evaluate(element => ({
      position: getComputedStyle(element).position,
      top: Number.parseFloat(getComputedStyle(element).top),
      height: element.getBoundingClientRect().height,
    }))
    assert.equal(activePanelGeometry.position, 'sticky', 'active bot controls should stay in a sticky panel')
    assert.equal(activePanelGeometry.top, 72)
    assert.ok(Math.abs(activePanelGeometry.height - (1000 - 88)) < 1)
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
    await dragPiece(page, board, 'e2', 'e5')
    assert.equal(await board.getAttribute('data-fen'), openingFen, 'an illegal drop should restore the board position')
    assert.equal(await board.locator('[data-legal-move]').count(), 2, 'an illegal drop should leave the source selected with legal targets')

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
    await dragPiece(page, board, 'e2', 'e4')
    const playerMoveStateHandle = await page.waitForFunction((previousFen) => {
      const activeBoard = document.querySelector('svg[data-testid="chessboard"]')
      const fen = activeBoard?.getAttribute('data-fen')
      const highlightedSquares = activeBoard
        ? [...activeBoard.querySelectorAll('[data-last-move-square]')].map(node => node.getAttribute('data-last-move-square')).sort()
        : []
      return fen && fen !== previousFen && fen.split(' ')[1] === 'b' && highlightedSquares.length === 2
        ? { fen, highlightedSquares }
        : false
    }, openingFen)
    const playerMoveState = await playerMoveStateHandle.jsonValue()
    assert.deepEqual(playerMoveState.highlightedSquares, ['e2', 'e4'], 'the player move should highlight e2-e4')
    const playerFen = playerMoveState.fen
    await page.waitForFunction((previousFen) => {
      const currentFen = document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen')
      return currentFen && currentFen !== previousFen && currentFen.split(' ')[1] === 'w'
    }, playerFen, { timeout: 15000 })
    await page.getByTestId('bot-move-quality').waitFor({ state: 'visible', timeout: 10000 })
    const qualityBadge = board.locator('[data-testid="move-quality-badge"]')
    await qualityBadge.waitFor({ state: 'attached', timeout: 10000 })
    assert.notEqual(await qualityBadge.getAttribute('data-move-quality'), 'best', 'a quiet opening bot move should not be labeled best by default')
    assert.ok(await qualityBadge.getAttribute('aria-label'), 'move quality badges should expose an accessible tooltip')
    const botFen = await board.getAttribute('data-fen')
    const botMoveHighlights = await board.locator('[data-last-move-square]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-last-move-square')).sort())
    assert.equal(botMoveHighlights.length, 2, 'both bot-reply squares should be highlighted')
    const pieceAnimation = board.locator('[data-piece-animation]')
    await pieceAnimation.waitFor({ state: 'attached' })
    assert.equal(await pieceAnimation.evaluate(element => getComputedStyle(element).animationName), 'piece-move-3d', 'piece movement should use translate3d animation')
    assert.equal(await pieceAnimation.evaluate(element => getComputedStyle(element).animationDuration), '0.22s', 'piece movement should animate for 220 ms')
    const opponentSquare = firstSquareOfColor(botFen, 'b')
    assert.ok(opponentSquare, 'a black piece should remain on the board')
    await board.locator(`rect[data-square="${opponentSquare}"]`).click()
    assert.equal(await board.getAttribute('data-fen'), botFen, 'opponent-side clicks must not change the player position')

    browserStage = 'endgame report handoff'
    const reportFen = await board.getAttribute('data-fen')
    await page.getByRole('button', { name: 'Сдаться' }).click()
    await page.getByTestId('endgame-modal').waitFor({ state: 'visible' })
    await page.getByTestId('endgame-report').click()
    await page.waitForFunction(() => window.location.hash === '#analysis')
    await page.waitForFunction(expectedFen => document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen') === expectedFen, reportFen)
    const analysisLayout = page.getByTestId('analysis-game-layout')
    const analysisPanel = page.getByTestId('analysis-engine-panel')
    await analysisPanel.waitFor({ state: 'visible' })
    const analysisGeometry = await analysisLayout.evaluate(element => {
      const boardPanel = element.querySelector('.komaru-game-layout__board')
      const panel = element.querySelector('[data-testid="analysis-engine-panel"]')
      const style = getComputedStyle(panel)
      return {
        columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length,
        boardWidth: boardPanel.getBoundingClientRect().width,
        panelWidth: panel.getBoundingClientRect().width,
        position: style.position,
        top: Number.parseFloat(style.top),
        height: panel.getBoundingClientRect().height,
      }
    })
    assert.equal(analysisGeometry.columns, 2)
    assert.equal(analysisGeometry.position, 'sticky')
    assert.equal(analysisGeometry.top, 72)
    assert.ok(Math.abs(analysisGeometry.height - (1000 - 88)) < 1)
    const analysisBoardShare = analysisGeometry.boardWidth / (analysisGeometry.boardWidth + analysisGeometry.panelWidth)
    assert.ok(analysisBoardShare >= 0.52 && analysisBoardShare <= 0.55)
    const analysisBeforeFen = await board.getAttribute('data-fen')
    const analysisMove = await dragFirstLegalMove(page, board)
    await page.waitForFunction(previousFen => document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen') !== previousFen, analysisBeforeFen)
    const analysisQualityBadge = board.locator('[data-testid="move-quality-badge"]')
    await analysisQualityBadge.waitFor({ state: 'attached' })
    assert.equal(await analysisQualityBadge.getAttribute('data-move-square'), analysisMove.to, 'Analysis should classify the dragged move on its destination square')

    browserStage = 'settings persistence'
    await page.getByRole('button', { name: 'Настройки' }).click()
    const schemeButton = page.getByTestId('board-scheme-brown-blue')
    assert.equal(await page.getByTestId('board-scheme-neon').getAttribute('data-theme-locked'), 'true', 'unowned premium themes should remain locked')
    await schemeButton.click()
    assert.equal(await schemeButton.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_board_scheme')), 'brown-blue')
    const preview = page.getByTestId('settings-board-preview')
    const previewMetrics = await preview.evaluate(element => ({
      display: getComputedStyle(element).display,
      columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length,
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
      lightColor: getComputedStyle(element.querySelector('[data-preview-cell="0"]')).backgroundColor,
    }))
    assert.equal(previewMetrics.display, 'grid')
    assert.equal(previewMetrics.columns, 8)
    assert.ok(previewMetrics.width <= 360, 'Settings preview should cap at 360 px')
    assert.ok(Math.abs(previewMetrics.width - previewMetrics.height) <= 1, 'Settings preview should remain square')
    assert.equal(previewMetrics.lightColor, 'rgb(240, 217, 181)', 'preview should update to the selected board colors')
    assert.equal(await page.getByTestId('settings-board-controls').evaluate(element => getComputedStyle(element).minWidth), '0px')

    const themeBefore = await page.evaluate(() => localStorage.getItem('komaru_theme') || 'dark')
    await page.getByTestId('theme-toggle').click()
    const savedTheme = await page.evaluate(() => localStorage.getItem('komaru_theme'))
    assert.notEqual(savedTheme, themeBefore, 'theme choice should persist')
    const sidebarContrast = await page.getByTestId('sidebar').evaluate(element => ({
      background: getComputedStyle(element).backgroundColor,
      color: getComputedStyle(element).color,
    }))
    assert.deepEqual(sidebarContrast, { background: 'rgb(255, 255, 255)', color: 'rgb(15, 23, 42)' }, 'light Sidebar should keep a white background and dark text')

    assert.equal(await page.getByTestId('annotation-color-glow-cyan').getAttribute('data-highlight-locked'), 'true', 'unowned glow colors should remain locked')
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

    browserStage = 'Shop route and premium theme'
    const moreToggle = page.locator('[data-testid="sidebar"] button[aria-label="Показать ещё"]')
    await moreToggle.click()
    await page.getByTestId('sidebar-shop').click()
    await page.getByTestId('shop-root').waitFor({ state: 'visible' })
    await page.getByTestId('shop-category-themes').click()
    await page.getByTestId('shop-action-theme-neon').click()
    await page.getByTestId('shop-tab-collection').click()
    await page.getByTestId('shop-category-themes').click()
    await page.getByTestId('shop-apply-theme-neon').click()
    await page.waitForFunction(() => localStorage.getItem('komaru_board_scheme') === 'neon')
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--komaru-board-dark').trim()), '#1D6B91')

    browserStage = 'piece and glow application'
    await page.getByTestId('sidebar').getByRole('button', { name: 'Settings' }).click()
    const neonScheme = page.getByTestId('board-scheme-neon')
    assert.equal(await neonScheme.getAttribute('data-theme-locked'), 'false', 'owned premium themes should be selectable')
    assert.equal(await neonScheme.getAttribute('aria-pressed'), 'true')
    await page.getByTestId('settings-open-shop').click()
    await page.getByTestId('shop-category-pieces').click()
    await page.getByTestId('shop-action-piece-anarcandy').click()
    await page.getByTestId('shop-tab-collection').click()
    await page.getByTestId('shop-category-pieces').click()
    await page.getByTestId('shop-apply-piece-anarcandy').click()
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_piece_set')), 'anarcandy')
    await page.getByTestId('shop-tab-shop').click()
    await page.getByTestId('shop-category-highlights').click()
    await page.getByTestId('shop-action-highlight-glow-cyan').click()
    await page.getByTestId('shop-tab-collection').click()
    await page.getByTestId('shop-category-highlights').click()
    await page.getByTestId('shop-apply-highlight-glow-cyan').click()
    assert.equal(await page.evaluate(() => localStorage.getItem('komaru_annotation_color')), 'glow-cyan')
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--komaru-highlight-glow-color').trim()), '#22D3EE')

    browserStage = 'profile cosmetic collection'
    await page.getByTestId('shop-tab-shop').click()
    await page.getByTestId('shop-category-frames').click()
    await page.getByTestId('shop-action-frame-aurora').click()
    await page.getByTestId('shop-tab-shop').click()
    await page.getByTestId('shop-category-titles').click()
    await page.getByTestId('shop-action-title-strategist').click()
    await page.getByTestId('shop-tab-collection').click()
    await page.getByTestId('shop-category-frames').click()
    await page.getByTestId('shop-apply-frame-aurora').click()
    await page.getByTestId('shop-category-titles').click()
    await page.getByTestId('shop-apply-title-strategist').click()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.location.hash === '#shop')
    const cosmeticsAfterReload = await page.evaluate(() => ({
      boardScheme: localStorage.getItem('komaru_board_scheme'),
      pieceSet: localStorage.getItem('komaru_piece_set'),
      highlight: localStorage.getItem('komaru_annotation_color'),
      glowColor: getComputedStyle(document.documentElement).getPropertyValue('--komaru-highlight-glow-color').trim(),
    }))
    assert.deepEqual(cosmeticsAfterReload, { boardScheme: 'neon', pieceSet: 'anarcandy', highlight: 'glow-cyan', glowColor: '#22D3EE' })
    await page.getByTestId('sidebar-profile').click()
    const profileFrame = page.getByTestId('profile-avatar-frame')
    await page.waitForFunction(() => document.querySelector('[data-testid="profile-avatar-frame"]')?.getAttribute('data-frame-id') === 'frame:aurora')
    assert.equal(await profileFrame.getAttribute('data-frame-id'), 'frame:aurora')
    await page.waitForFunction(() => document.querySelector('[data-testid="profile-active-title"]')?.getAttribute('data-title-id') === 'title:strategist')
    assert.equal(await page.getByTestId('profile-active-title').getAttribute('data-title-id'), 'title:strategist')

    browserStage = 'Sidebar learning deep links'
    const coachShortcut = page.getByTestId('sidebar-learn-coach')
    if (!(await coachShortcut.isVisible())) await page.getByTestId('sidebar').getByRole('button', { name: 'Показать ещё' }).click()
    await coachShortcut.click()
    const coachTab = page.getByTestId('learn-module-coach')
    await page.waitForFunction(() => document.querySelector('[data-testid="learn-module-coach"]')?.getAttribute('aria-selected') === 'true')
    await coachTab.waitFor({ state: 'visible' })
    const coachBoard = page.getByTestId('coach-board').getByTestId('chessboard')
    const coachStartFen = await coachBoard.getAttribute('data-fen')
    await dragPiece(page, coachBoard, 'e2', 'e4')
    await page.waitForFunction(previousFen => document.querySelector('[data-testid="coach-board"] svg[data-testid="chessboard"]')?.getAttribute('data-fen') !== previousFen, coachStartFen)
    const coachQuality = page.getByTestId('coach-move-quality').first()
    await coachQuality.waitFor({ state: 'visible' })
    assert.notEqual(await coachQuality.getAttribute('data-move-quality'), 'best', 'a quiet Coach opening move should not be labeled best by default')
    assert.notEqual(await coachQuality.getAttribute('data-move-quality'), 'brilliant', 'a quiet Coach opening move should not be labeled brilliant')
    await page.getByTestId('sidebar-learn-rules').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="learn-module-rules"]')?.getAttribute('aria-selected') === 'true')
    await page.getByTestId('sidebar-learn-glossary').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="learn-module-glossary"]')?.getAttribute('aria-selected') === 'true')

    browserStage = 'black-side bot opening'
    await page.getByTestId('sidebar').getByText('Bots', { exact: true }).click()
    await page.locator('.bot-select-card:not([disabled])').first().click()
    const botTimeControls = page.getByTestId('bot-time-controls-toggle')
    await botTimeControls.click()
    const rapidBotControl = page.getByTestId('time-control-rapid-10-0')
    await rapidBotControl.click()
    assert.equal(await rapidBotControl.getAttribute('aria-pressed'), 'true')
    await page.getByTestId('bot-color-black').click()
    await page.getByRole('button', { name: /ИГРАТЬ/ }).click()
    const blackBoard = page.getByTestId('chessboard')
    await blackBoard.waitFor({ state: 'visible' })
    assert.equal(await blackBoard.getAttribute('data-flipped'), 'true', 'black should orient the board from Black’s side')
    assert.equal(await page.locator('[data-player-strip="true"]').count(), 2, 'timed games should show both compact player strips')
    const botPlayerStripTexts = await page.locator('[data-player-strip="true"]').allTextContents()
    assert.equal(botPlayerStripTexts.filter(text => text.includes(String(expectedBotRapidRating))).length, 1, 'Black’s player strip should show the selected Rapid rating')
    await page.waitForFunction(() => {
      const fen = document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen')
      return fen && fen.split(' ')[1] === 'b'
    }, null, { timeout: 15000 })
    const afterBotOpening = await blackBoard.getAttribute('data-fen')
    await blackBoard.locator('rect[data-square="e1"]').click()
    assert.equal(await blackBoard.getAttribute('data-fen'), afterBotOpening, 'a black player must not move a white piece')
    await blackBoard.locator('rect[data-square="e7"]').click()
    await page.waitForFunction(() => [...document.querySelectorAll('[data-legal-move]')].some(node => node.getAttribute('data-legal-move') === 'e5'))
    await blackBoard.locator('rect[data-square="e5"]').click()
    await page.waitForFunction(() => {
      const fen = document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen')
      return fen && fen.split(' ')[0].split('/')[3] === '4p3'
    }, null, { timeout: 5000 })
    assert.equal(await blackBoard.getAttribute('data-flipped'), 'true', 'black orientation should remain after a legal black move')

    browserStage = 'random-color resolution'
    await page.getByRole('button', { name: 'Сдаться' }).click()
    await page.getByTestId('endgame-modal').waitFor({ state: 'visible' })
    await page.getByTestId('endgame-new-bot').click()
    await page.locator('.bot-select-card:not([disabled])').first().click()
    await page.getByTestId('bot-color-random').click()
    const randomPlayButton = page.getByRole('button', { name: /ИГРАТЬ/ })
    await page.evaluate(() => {
      window.__komaruOriginalRandom = Math.random
      Math.random = () => 0.1
    })
    try {
      await randomPlayButton.click()
    } finally {
      await page.evaluate(() => {
        Math.random = window.__komaruOriginalRandom
        delete window.__komaruOriginalRandom
      })
    }
    const randomBoard = page.getByTestId('chessboard')
    await page.waitForFunction(() => {
      const board = document.querySelector('svg[data-testid="chessboard"]')
      const fen = board?.getAttribute('data-fen')
      return board?.getAttribute('data-flipped') === 'true' && fen?.split(' ')[1] === 'b'
    }, null, { timeout: 15000 })
    assert.equal(await randomBoard.getAttribute('data-flipped'), 'true', 'a deterministic random Black player should receive Black orientation')
    assert.equal((await randomBoard.getAttribute('data-fen')).split(' ')[1], 'b', 'the bot should make the first White move after random resolves to Black')

    assert.deepEqual(browserErrors, [], `browser reported errors:\n${browserErrors.join('\n')}`)
    console.log('PASS drag/drop, bot colors, board UI, Settings, Shop, Learn, Play/i18n')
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
