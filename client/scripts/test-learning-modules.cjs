const assert = require('node:assert/strict')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { chromium } = require('playwright')
const { Chess } = require('chess.js')
const { setTimeout: delay } = require('node:timers/promises')

const clientDir = path.resolve(__dirname, '..')
const sourceFiles = [
  'src/components/views/Learn.jsx',
  'src/components/learn/RulesGuide.jsx',
  'src/components/learn/Glossary.jsx',
]

async function getFreePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

async function waitForDev(url, processRef) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < 30000) {
    if (processRef.exitCode !== null) throw new Error(`Vite exited with code ${processRef.exitCode}`)
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {}
    await delay(250)
  }
  throw new Error(`Vite did not become ready at ${url}`)
}

function auditPositions() {
  let checked = 0
  for (const relativePath of sourceFiles) {
    const source = fs.readFileSync(path.join(clientDir, relativePath), 'utf8')
    const fens = [...source.matchAll(/\bfen:\s*'([^']+)'/g)].map(match => match[1])
    for (const fen of fens) {
      assert.doesNotThrow(() => new Chess(fen), `${relativePath} contains an invalid FEN: ${fen}`)
      if (relativePath === 'src/components/views/Learn.jsx') assert.equal(fen.split(' ')[1], 'w', `lesson should start with White to move: ${fen}`)
      checked += 1
    }
  }
  assert.doesNotThrow(() => new Chess('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'))

  const stalemate = new Chess('k7/8/1QK5/8/8/8/8/8 b - - 0 1')
  assert.equal(stalemate.isStalemate(), true, 'stalemate example should be a draw')
  const mate = new Chess('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2')
  mate.move('Qh4#')
  assert.equal(mate.isCheckmate(), true, 'checkmate example should end in mate')
  const enPassant = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')
  assert.ok(enPassant.move({ from: 'e5', to: 'd6' }).flags.includes('e'), 'en passant example should allow the special capture')
  const promotion = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')
  assert.equal(promotion.move({ from: 'a7', to: 'a8', promotion: 'q' }).promotion, 'q', 'promotion example should promote')
  const fiftyMove = new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 99 1')
  fiftyMove.move({ from: 'a1', to: 'a2' })
  assert.equal(fiftyMove.isDrawByFiftyMoves(), true, 'quiet rook move should reach the 50-move threshold')
  const repetition = new Chess('1n2k3/8/8/8/8/8/8/1N2K3 w - - 0 1')
  for (const move of [
    { from: 'b1', to: 'c3' }, { from: 'b8', to: 'c6' },
    { from: 'c3', to: 'b1' }, { from: 'c6', to: 'b8' },
    { from: 'b1', to: 'c3' }, { from: 'b8', to: 'c6' },
    { from: 'c3', to: 'b1' }, { from: 'c6', to: 'b8' },
  ]) assert.ok(repetition.move(move), 'threefold-repetition example sequence must remain legal')
  assert.equal(repetition.isThreefoldRepetition(), true, 'repetition example should reach three occurrences')
  return checked
}

async function main() {
  const positionCount = auditPositions()
  console.log(`PASS position audit: ${positionCount} lesson, rule, and glossary FENs; special-move and draw examples`)
  const { chooseEasyBotMove, getCoachComment, replayCoachMoves } = await import('../src/components/learn/learningLogic.js')
  const coachGame = new Chess()
  const firstMove = coachGame.move('e4')
  assert.match(getCoachComment(firstMove, coachGame, 'ru'), /Идея позиции:/, 'Russian coach comment should include a position idea')
  const opponentGame = replayCoachMoves([{ from: firstMove.from, to: firstMove.to }])
  const opponentMove = chooseEasyBotMove(opponentGame)
  assert.ok(opponentMove && opponentGame.move({ from: opponentMove.from, to: opponentMove.to, promotion: opponentMove.promotion }), 'local opponent should choose a legal reply')
  assert.match(getCoachComment(opponentGame.history({ verbose: true }).at(-1), opponentGame, 'en'), /Position idea:/, 'English coach comment should include a position idea')
  console.log('PASS Coach logic: legal opponent reply and RU/EN move comments')

  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const viteCommand = process.env.E2E_PREVIEW === '1' ? 'preview' : 'dev'
  const vite = spawn(process.execPath, [path.join(clientDir, 'node_modules/vite/bin/vite.js'), viteCommand, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: clientDir,
    stdio: 'inherit',
  })
  let browser
  try {
    await waitForDev(baseUrl, vite)
    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1365, height: 960 } })
    page.setDefaultTimeout(15000)
    page.setDefaultNavigationTimeout(20000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    await page.addInitScript(() => {
      localStorage.clear()
      sessionStorage.clear()
      localStorage.setItem('komaru_lang', 'ru')
      localStorage.setItem('komaru_lang_manual', '1')
      localStorage.setItem('komaru_country_manual', '1')
      sessionStorage.setItem('komaru_learn_module', 'glossary')
    })
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByText('Играть как гость', { exact: true }).click()
    await page.getByRole('button', { name: 'Обучение', exact: true }).click()
    await page.getByTestId('learn-glossary').waitFor()
    if (process.env.E2E_PREVIEW !== '1') {
      const moveGuardResults = await page.evaluate(async () => {
        const [{ validateLessonMoveFromFen }, { validateRulesMoveFromFen }] = await Promise.all([
          import('/src/components/views/Learn.jsx'),
          import('/src/components/learn/RulesGuide.jsx'),
        ])
        const startFen = '4k3/p7/8/8/8/8/7P/4K3 w - - 0 1'
        const afterKingMove = '4k3/p7/8/8/8/8/7P/3K4 b - - 1 1'
        const legalWhiteMove = { from: 'e1', to: 'd1', color: 'w', san: 'Kd1' }
        const illegalMove = { from: 'e1', to: 'a8', color: 'w', san: 'Ka8' }
        const blackMove = { from: 'e8', to: 'd8', color: 'b', san: 'Kd8' }
        const stalemateFen = 'k7/8/1QK5/8/8/8/8/8 b - - 0 1'
        const result = (value) => Boolean(value)
        return {
          lessonLegal: result(validateLessonMoveFromFen(startFen, legalWhiteMove, afterKingMove)),
          lessonIllegal: result(validateLessonMoveFromFen(startFen, illegalMove, afterKingMove)),
          lessonOutOfTurn: result(validateLessonMoveFromFen(startFen, blackMove, afterKingMove)),
          lessonMismatchedFen: result(validateLessonMoveFromFen(startFen, legalWhiteMove, startFen)),
          rulesLegal: result(validateRulesMoveFromFen(startFen, [], legalWhiteMove, afterKingMove)),
          rulesIllegal: result(validateRulesMoveFromFen(startFen, [], illegalMove, afterKingMove)),
          rulesOutOfTurn: result(validateRulesMoveFromFen(startFen, [], blackMove, afterKingMove)),
          rulesCompleted: result(validateRulesMoveFromFen(stalemateFen, [], blackMove, stalemateFen)),
        }
      })
      assert.deepEqual(moveGuardResults, { lessonLegal: true, lessonIllegal: false, lessonOutOfTurn: false, lessonMismatchedFen: false, rulesLegal: true, rulesIllegal: false, rulesOutOfTurn: false, rulesCompleted: false }, 'lesson and Rules handlers should reject invalid, out-of-turn, mismatched, and completed moves')
      console.log('PASS direct lesson and Rules move-guard cases')
    } else {
      console.log('SKIP source-module guard imports in production preview')
    }
    assert.equal(await page.evaluate(() => sessionStorage.getItem('komaru_learn_module')), null, 'Learn should consume and clear the requested module')
    assert.equal(await page.getByTestId('learn-module-glossary').getAttribute('aria-selected'), 'true')
    console.log('PASS sessionStorage module selection and clearing')
    await page.getByTestId('glossary-search').fill('zugzwang')
    assert.equal(await page.getByTestId('glossary-term-zugzwang').count(), 1, 'glossary search should find zugzwang')
    await page.getByTestId('glossary-term-zugzwang').click()
    assert.match(await page.getByTestId('glossary-detail').innerText(), /Цугцванг/)
    console.log('PASS glossary search and mini-board detail')

    await page.evaluate(() => window.dispatchEvent(new CustomEvent('komaru:learn-module', { detail: 'rules' })))
    await page.getByTestId('learn-rules').waitFor()
    for (const id of ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn', 'castling', 'en-passant', 'promotion', 'check', 'checkmate', 'stalemate', 'draws']) {
      assert.equal(await page.getByTestId(`rules-topic-${id}`).count(), 1, `rules guide should include ${id}`)
    }
    await page.getByTestId('rules-topic-king').click()
    const rulesBoard = page.locator('[data-testid="rules-board"] svg[data-testid="chessboard"]')
    const initialKingFen = await rulesBoard.getAttribute('data-fen')
    await rulesBoard.locator('rect[data-square="e1"]').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="rules-board"] [data-legal-move="d2"]'))
    await rulesBoard.locator('rect[data-square="d2"]').click()
    await page.waitForFunction(previousFen => document.querySelector('[data-testid="rules-board"] svg[data-testid="chessboard"]')?.getAttribute('data-fen') !== previousFen, initialKingFen)
    const blackToMoveFen = await rulesBoard.getAttribute('data-fen')
    await rulesBoard.locator('rect[data-square="d2"]').click()
    await rulesBoard.locator('rect[data-square="d3"]').click()
    assert.equal(await rulesBoard.getAttribute('data-fen'), blackToMoveFen, 'out-of-turn rule input should not change the position')
    await page.getByTestId('rules-mark-learned').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="rules-progress"]')?.textContent.includes('1/13'))
    assert.match(await page.getByTestId('rules-progress').innerText(), /1\/13/)
    const learnedKingFen = await rulesBoard.getAttribute('data-fen')
    await rulesBoard.locator('rect[data-square="d2"]').click()
    await rulesBoard.locator('rect[data-square="d3"]').click()
    assert.equal(await rulesBoard.getAttribute('data-fen'), learnedKingFen, 'a learned rule example should reject further board moves')
    assert.match(await page.getByTestId('rules-progress').innerText(), /1\/13/)
    console.log('PASS out-of-turn and learned-rule actions leave Rules state unchanged')
    await page.getByTestId('rules-topic-draws').click()
    await page.getByTestId('rules-example-draw-repetition').click()
    await page.getByTestId('rules-show-repetition').click()
    assert.match(await page.getByTestId('rules-status').innerText(), /три раза/i, 'repetition example should describe the threefold result')
    await page.getByTestId('rules-reset-example').click()
    const repetitionBoard = page.locator('[data-testid="rules-board"] svg[data-testid="chessboard"]')
    await repetitionBoard.locator('rect[data-square="b1"]').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="rules-board"] [data-legal-move="c3"]'))
    await repetitionBoard.locator('rect[data-square="c3"]').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="rules-board"] svg[data-testid="chessboard"]')?.getAttribute('data-fen')?.split(' ')[1] === 'b')
    await page.getByTestId('rules-topic-checkmate').click()
    const mateBoard = page.locator('[data-testid="rules-board"] svg[data-testid="chessboard"]')
    await mateBoard.locator('rect[data-square="g6"]').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="rules-board"] [data-legal-move="g7"]'))
    await mateBoard.locator('rect[data-square="g7"]').click()
    assert.match(await page.getByTestId('rules-status').innerText(), /Мат:/, 'checkmate example should allow the learner to deliver mate')
    console.log('PASS interactive king, draw, retry, and checkmate examples')

    await page.getByTestId('learn-module-coach').click()
    await page.getByTestId('learn-coach').waitFor()
    const coachBoard = page.locator('[data-testid="coach-board"] svg[data-testid="chessboard"]')
    const playCoachMove = async (from, to) => {
      await coachBoard.locator(`rect[data-square="${from}"]`).click()
      await page.waitForFunction(square => document.querySelector(`[data-testid="coach-board"] [data-legal-move="${square}"]`), to)
      await coachBoard.locator(`rect[data-square="${to}"]`).click()
      await page.waitForFunction(() => document.querySelector('[data-testid="coach-board"] svg[data-testid="chessboard"]')?.getAttribute('data-fen')?.split(' ')[1] === 'b')
      await page.waitForFunction(() => {
        const fen = document.querySelector('[data-testid="coach-board"] svg[data-testid="chessboard"]')?.getAttribute('data-fen')
        const status = document.querySelector('[data-testid="coach-status"]')?.textContent || ''
        return fen?.split(' ')[1] === 'w' || /checkmate|stalemate|draw|мат|пат|ничья/i.test(status)
      })
    }
    const playAnyCoachMove = async () => {
      const fen = await coachBoard.getAttribute('data-fen')
      const position = new Chess(fen)
      const move = position.moves({ verbose: true }).find(candidate => !candidate.promotion)
      assert.ok(move, 'coach position should have a legal move')
      await playCoachMove(move.from, move.to)
    }
    await playCoachMove('e2', 'e4')
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="coach-comment"]').length >= 3)
    assert.match(await page.getByTestId('coach-comments').innerText(), /Идея позиции:/, 'coach comments should include actionable position advice')
    await page.getByTestId('coach-take-back').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="coach-board"] svg[data-testid="chessboard"]')?.getAttribute('data-fen') === 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    await playCoachMove('e2', 'e4')
    await playAnyCoachMove()
    await playAnyCoachMove()
    assert.equal(await page.getByTestId('coach-claim-reward').isEnabled(), true, 'coach reward should unlock after three learner moves')
    await page.getByTestId('coach-claim-reward').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="learn-wallet-balance"]')?.textContent.includes('25'))
    assert.equal(await page.getByTestId('coach-claim-reward').isDisabled(), true, 'coach reward should not be claimable twice in one session')
    console.log('PASS coach commentary, take-back, three-move reward, and duplicate prevention')

    await page.getByTestId('learn-module-glossary').click()
    await page.getByTestId('glossary-search').fill('')
    for (const id of ['fork', 'pin', 'skewer', 'double-check', 'outpost']) await page.getByTestId(`glossary-term-${id}`).click()
    assert.equal(await page.getByTestId('glossary-claim-reward').isEnabled(), true, 'glossary reward should unlock after five terms')
    await page.getByTestId('glossary-claim-reward').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="learn-wallet-balance"]')?.textContent.includes('45'))
    console.log('PASS glossary exploration reward and wallet sync')

    await page.getByTestId('learn-module-lessons').click()
    await page.getByRole('button', { name: /Как ходят фигуры/ }).click()
    const lessonBoard = page.locator('svg[data-testid="chessboard"]')
    const walletBeforeIllegalLessonMove = await page.getByTestId('learn-wallet-balance').innerText()
    const lessonStartFen = await lessonBoard.getAttribute('data-fen')
    await lessonBoard.locator('rect[data-square="e1"]').click()
    await lessonBoard.locator('rect[data-square="a8"]').click()
    assert.equal(await lessonBoard.getAttribute('data-fen'), lessonStartFen, 'an illegal lesson move should not change the position')
    assert.equal(await page.getByRole('button', { name: 'Далее', exact: true }).isDisabled(), true, 'an illegal move should not complete a lesson step')
    assert.equal(await page.getByTestId('learn-wallet-balance').innerText(), walletBeforeIllegalLessonMove, 'an illegal move should not change the wallet')
    console.log('PASS illegal lesson move leaves board and wallet unchanged')
    const playLessonMove = async (from, to) => {
      const beforeFen = await lessonBoard.getAttribute('data-fen')
      await lessonBoard.locator(`rect[data-square="${from}"]`).click()
      await page.waitForFunction(square => document.querySelector(`[data-testid="chessboard"] [data-legal-move="${square}"]`), to)
      await lessonBoard.locator(`rect[data-square="${to}"]`).click()
      await page.waitForFunction(previousFen => document.querySelector('svg[data-testid="chessboard"]')?.getAttribute('data-fen') !== previousFen, beforeFen)
    }
    const lessonMoves = [['e1', 'd1'], ['d4', 'd5'], ['d4', 'd5'], ['d4', 'e5'], ['d4', 'f5'], ['d4', 'd5']]
    for (let index = 0; index < lessonMoves.length - 1; index += 1) {
      await playLessonMove(...lessonMoves[index])
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim().startsWith('Далее') && !button.disabled))
      if (index === 0) {
        const completedStepFen = await lessonBoard.getAttribute('data-fen')
        await lessonBoard.locator('rect[data-square="d1"]').click()
        await lessonBoard.locator('rect[data-square="d2"]').click()
        assert.equal(await lessonBoard.getAttribute('data-fen'), completedStepFen, 'a completed lesson step should reject further moves')
        assert.equal(await page.getByTestId('learn-wallet-balance').innerText(), walletBeforeIllegalLessonMove)
        console.log('PASS completed lesson step blocks further moves')
      }
      const lessonNextButton = page.getByRole('button', { name: 'Далее', exact: true })
      const lessonNextEnabled = await lessonNextButton.isEnabled()
      console.log(`lesson step ${index + 1}: next enabled=${lessonNextEnabled}, fen=${await lessonBoard.getAttribute('data-fen')}`)
      assert.equal(lessonNextEnabled, true, `valid lesson move should complete step ${index + 1}`)
      await lessonNextButton.click()
      await page.getByText(`Шаг ${index + 2} из 6`, { exact: true }).waitFor()
    }
    await playLessonMove(...lessonMoves.at(-1))
    await page.waitForFunction(() => document.querySelector('[data-testid="learn-wallet-balance"]')?.textContent.includes('55'))
    const lessonReward = await page.evaluate(() => {
      const user = JSON.parse(localStorage.getItem('komaru_local_user'))
      const wallet = JSON.parse(localStorage.getItem(`komaru_wallet_v1:${user.id}`) || 'null')
      const lessons = JSON.parse(localStorage.getItem(`komaru_completed_lessons:${user.id}`) || '[]')
      return { claimed: wallet?.claimedRewards?.includes('learn:lesson:basics-1:v1'), completed: lessons.includes('basics-1') }
    })
    assert.deepEqual(lessonReward, { claimed: true, completed: true }, 'lesson completion should persist progress and a stable reward ID')
    console.log('PASS legacy lesson completion, progress persistence, and coin reward')

    await page.getByRole('button', { name: 'Настройки', exact: true }).click()
    await page.getByTestId('language-option-en').click()
    await page.getByRole('button', { name: 'Learn', exact: true }).click()
    await page.getByTestId('learn-module-coach').click()
    await page.getByRole('heading', { name: 'Coach mode', exact: true }).waitFor()
    assert.deepEqual(errors, [], `browser errors:\n${errors.join('\n')}`)
    console.log(`PASS ${positionCount} lesson, rule, and glossary positions; module routing, Coach, rewards, glossary search, and EN copy`)
  } finally {
    if (browser) await browser.close()
    if (vite && !vite.killed) vite.kill('SIGTERM')
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
