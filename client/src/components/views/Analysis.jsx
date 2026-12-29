import { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { Brain, Zap, RotateCw, Download, SkipBack, SkipForward, ChevronLeft, ChevronRight, Play, Pause, Settings, Search, Maximize, Copy } from 'lucide-react'
import ChessBoard from '../ChessBoard'
import MoveBadge from '../MoveBadge'
import { createChessGame } from '../../utils/chessVariant.js'
// Chess960 is available via dynamic import when needed
import { getMoveQualityClass, getMoveQualityLabel } from '../../utils/chess'
import { useAudio } from '../../hooks/useAudio'
import { useAnalysisEngine } from '../../hooks/useAnalysisEngine.js'
import { useMoveEvaluator } from '../../hooks/useMoveEvaluator.js'
import { matchOpening } from '../../utils/openingBook.js'
import { analyzeGameMoves } from '../../utils/gameStats.js'

const STANDARD_START_FEN = createChessGame().fen()
const LINE_COLORS = ['#00B4D8', '#22C55E', '#F59E0B']
const toMoveInput = (move) => ({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })

function loadBotAnalysisHandoff() {
  if (typeof window === 'undefined') return { game: createChessGame(), chess960: false, startFen: STANDARD_START_FEN }
  const chess960 = sessionStorage.getItem('komaru_analysis_chess960') === 'true'
  const startFen = sessionStorage.getItem('komaru_analysis_start_fen') || STANDARD_START_FEN
  const pgn = sessionStorage.getItem('komaru_analysis_pgn')
  const fen = sessionStorage.getItem('komaru_analysis_fen')
  const game = createChessGame(startFen, { chess960 })
  try {
    if (pgn) {
      const loaded = game.loadPgn(pgn)
      if (loaded === false && fen) game.load(fen)
    } else if (fen) game.load(fen)
  } catch {
    if (fen) game.load(fen)
  }
  return { game, chess960, startFen }
}

const formatScore = (score, mate) => (mate !== null && mate !== undefined ? `Мат в ${Math.abs(mate)}` : `${score > 0 ? '+' : ''}${score.toFixed(2)}`)

export default function AnalysisView() {
  const [handoff] = useState(loadBotAnalysisHandoff)
  const [game, setGame] = useState(() => handoff.game)
  const [analysisChess960, setAnalysisChess960] = useState(handoff.chess960)
  const [analysisStartFen, setAnalysisStartFen] = useState(handoff.startFen)
  const [futureMoves, setFutureMoves] = useState([])
  const [evaluation, setEvaluation] = useState(null)
  const [bestLines, setBestLines] = useState([])
  const [arrows, setArrows] = useState([])
  const [engineEnabled, setEngineEnabled] = useState(true)
  const [engineBusy, setEngineBusy] = useState(false)
  const [engineDepth, setEngineDepth] = useState(0)
  const [showEnginePanel, setShowEnginePanel] = useState(true)
  const [multiPv, setMultiPv] = useState(3)
  const [flipped, setFlipped] = useState(false)
  const [classifications, setClassifications] = useState({})
  const [lastMove, setLastMove] = useState(() => handoff.game.history({ verbose: true }).at(-1) || null)
  const [playEngine, setPlayEngine] = useState(false)
  const [engineReplying, setEngineReplying] = useState(false)
  const [reviewProgress, setReviewProgress] = useState(null)
  const generationRef = useRef(0)
  const gameRef = useRef(game)
  gameRef.current = game
  const cancelAnalysisRef = useRef(null)
  const { analyze, findReply } = useAnalysisEngine()
  const evaluateMove = useMoveEvaluator()
  const { playMove, playCapture, playCheck } = useAudio()

  useEffect(() => {
    if (typeof window === 'undefined') return
    for (const key of ['komaru_analysis_pgn', 'komaru_analysis_fen', 'komaru_analysis_start_fen', 'komaru_analysis_chess960']) sessionStorage.removeItem(key)
  }, [])

  const historyMoves = useMemo(() => game.history({ verbose: true }), [game])
  const fen = game.fen()
  const isClassicStart = !analysisChess960 && analysisStartFen === STANDARD_START_FEN

  const buildGame = useCallback((moves) => {
    const rebuilt = createChessGame(analysisStartFen, { chess960: analysisChess960 })
    for (const move of moves) rebuilt.move(toMoveInput(move))
    return rebuilt
  }, [analysisStartFen, analysisChess960])

  // ---- engine analysis: Web Worker + 250 ms debounce, newer positions cancel the running search
  useEffect(() => {
    if (!engineEnabled) {
      setEngineBusy(false)
      return undefined
    }
    setEngineBusy(true)
    const turn = fen.split(' ')[1]
    const timer = setTimeout(() => {
      cancelAnalysisRef.current = analyze(fen, { lines: multiPv, depth: 10, chess960: analysisChess960 }, (update) => {
        setEngineDepth(update.depth || 0)
        if (update.terminal) {
          setBestLines([])
          setArrows([])
          setEvaluation(update.terminal === 'checkmate' ? { score: turn === 'w' ? -99 : 99, mate: null, depth: 0, label: 'Мат' } : { score: 0, mate: null, depth: 0, label: 'Ничья' })
        } else {
          setBestLines(update.lines)
          setArrows(update.lines.slice(0, 3).map((line, index) => ({ from: line.from, to: line.to, color: LINE_COLORS[index] })))
          const top = update.lines[0]
          setEvaluation(top ? { score: top.score, mate: top.mate, depth: update.depth } : null)
        }
        if (update.phase === 'final') setEngineBusy(false)
      })
    }, 250)
    return () => {
      clearTimeout(timer)
      cancelAnalysisRef.current?.()
      cancelAnalysisRef.current = null
    }
  }, [fen, engineEnabled, multiPv, analysisChess960, analyze])

  // ---- move quality (worker) with honest opening handling
  const requestClassification = useCallback((beforeFen, move, ply, sansBefore) => {
    const generation = generationRef.current
    evaluateMove({ beforeFen, san: move.san, from: move.from, to: move.to, promotion: move.promotion, chess960: analysisChess960 }).then(report => {
      if (!report || generation !== generationRef.current) return
      const book = isClassicStart ? matchOpening([...sansBefore, move.san]) : null
      let quality = report.quality
      if (book) quality = 'book'
      else if ((quality === 'brilliant' || quality === 'great') && ply < 12) quality = 'best'
      setClassifications(previous => ({
        ...previous,
        [ply]: { quality, san: report.san, loss: report.loss, score: report.color === 'w' ? report.score : -report.score, comment: book ? `Теоретический ход (Книга): ${book.name}.` : report.comment },
      }))
    })
  }, [evaluateMove, analysisChess960, isClassicStart])

  const playSoundFor = useCallback((move, position) => {
    if (move.flags?.includes('c') || move.flags?.includes('e')) playCapture()
    else playMove()
    if (position.inCheck()) playCheck()
  }, [playCapture, playMove, playCheck])

  const scheduleEngineReply = useCallback(async (position) => {
    const generation = generationRef.current
    const startFen = position.fen()
    setEngineReplying(true)
    const reply = await findReply(startFen, { chess960: analysisChess960 })
    setEngineReplying(false)
    if (!reply || generation !== generationRef.current || gameRef.current.fen() !== startFen) return
    const before = gameRef.current.history({ verbose: true })
    const next = buildGame([...before, reply])
    const played = next.history({ verbose: true }).at(-1)
    if (!played) return
    setGame(next)
    setLastMove(played)
    setFutureMoves([])
    requestClassification(startFen, played, before.length, before.map(item => item.san))
    playSoundFor(played, next)
  }, [findReply, analysisChess960, buildGame, requestClassification, playSoundFor])

  const handleBoardMove = useCallback((move, fenAfter, clockTimes, restoredHistory, restoredStartFen) => {
    if (!move) {
      generationRef.current += 1
      const resetGame = createChessGame(restoredStartFen || analysisStartFen, { chess960: analysisChess960 })
      for (const item of restoredHistory || []) resetGame.move(toMoveInput(item))
      setGame(resetGame)
      setClassifications({})
      setFutureMoves([])
      setLastMove(restoredHistory?.at(-1) || null)
      return
    }
    const before = game.history({ verbose: true })
    const newGame = buildGame([...before, move])
    if (newGame.fen() !== fenAfter) newGame.load(fenAfter)
    setGame(newGame)
    setLastMove(move)
    setFutureMoves([])
    // A new move after stepping back replaces the old continuation.
    setClassifications(previous => Object.fromEntries(Object.entries(previous).filter(([ply]) => Number(ply) < before.length)))
    requestClassification(game.fen(), move, before.length, before.map(item => item.san))
    playSoundFor(move, newGame)
    if (playEngine && !newGame.isGameOver()) scheduleEngineReply(newGame)
  }, [game, analysisStartFen, analysisChess960, buildGame, requestClassification, playSoundFor, playEngine, scheduleEngineReply])

  const goToPly = useCallback((count) => {
    const all = [...game.history({ verbose: true }), ...futureMoves]
    const target = Math.max(0, Math.min(all.length, count))
    generationRef.current += 1
    setGame(buildGame(all.slice(0, target)))
    setFutureMoves(all.slice(target))
    setLastMove(all[target - 1] || null)
  }, [game, futureMoves, buildGame])

  const handleReset = useCallback(() => {
    generationRef.current += 1
    setGame(createChessGame(analysisStartFen, { chess960: analysisChess960 }))
    setClassifications({})
    setFutureMoves([])
    setLastMove(null)
    setEvaluation(null)
    setBestLines([])
    setArrows([])
    setReviewProgress(null)
  }, [analysisStartFen, analysisChess960])

  const handlePgnLoad = useCallback((event) => {
    const file = event.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (loadEvent) => {
      const pgn = String(loadEvent.target.result)
      const loadedChess960 = pgn.toLowerCase().includes('[variant "chess960"]') || analysisChess960
      const newGame = createChessGame(analysisStartFen, { chess960: loadedChess960 })
      if (newGame.loadPgn(pgn)) {
        generationRef.current += 1
        setGame(newGame)
        setAnalysisChess960(loadedChess960)
        setAnalysisStartFen(newGame.getHeaders?.().FEN || analysisStartFen)
        setClassifications({})
        setFutureMoves([])
        setLastMove(newGame.history({ verbose: true }).at(-1) || null)
      }
    }
    reader.readAsText(file)
    event.target.value = ''
  }, [analysisStartFen, analysisChess960])

  const handlePgnDownload = useCallback(() => {
    const blob = new Blob([game.pgn()], { type: 'application/x-chess-pgn' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `analysis-${Date.now()}.pgn`
    link.click()
    URL.revokeObjectURL(url)
  }, [game])

  // Judges every move of the current line one after another in the worker.
  const handleReviewGame = useCallback(async () => {
    const line = [...game.history({ verbose: true }), ...futureMoves]
    if (!line.length || reviewProgress !== null) return
    const generation = generationRef.current
    setReviewProgress(0)
    const entries = await analyzeGameMoves({
      startFen: isClassicStart ? null : analysisStartFen,
      sanMoves: line.map(item => item.san),
      evaluateMove: (payload) => evaluateMove({ ...payload, chess960: analysisChess960 }),
      onProgress: (done) => setReviewProgress(done),
      isCancelled: () => generation !== generationRef.current,
    })
    if (generation === generationRef.current) {
      setClassifications(Object.fromEntries(entries.map((entry, ply) => [ply, { quality: entry.quality, san: entry.san, loss: entry.loss, score: null, comment: '' }])))
    }
    setReviewProgress(null)
  }, [game, futureMoves, reviewProgress, isClassicStart, analysisStartFen, evaluateMove, analysisChess960])

  const evalPercent = useMemo(() => {
    if (!evaluation) return 50
    if (evaluation.mate !== null && evaluation.mate !== undefined) return evaluation.mate > 0 ? 98 : 2
    return Math.max(2, Math.min(98, 50 + 50 * Math.tanh(evaluation.score / 4)))
  }, [evaluation])
  const whiteAhead = evaluation && (evaluation.mate > 0 || (evaluation.mate === null || evaluation.mate === undefined) && evaluation.score > 0.2)
  const blackAhead = evaluation && (evaluation.mate < 0 || (evaluation.mate === null || evaluation.mate === undefined) && evaluation.score < -0.2)

  const analysisMoveBadge = useMemo(() => {
    const last = historyMoves.at(-1)
    const classification = classifications[historyMoves.length - 1]
    if (!last || !classification) return null
    const isCastle = last.flags.includes('k') || last.flags.includes('q')
    const square = analysisChess960 && isCastle ? `${last.flags.includes('k') ? 'g' : 'c'}${last.color === 'w' ? '1' : '8'}` : last.to
    return { square, quality: classification.quality, comment: classification.comment }
  }, [historyMoves, classifications, analysisChess960])

  const totalMoves = historyMoves.length + futureMoves.length
  const rows = useMemo(() => {
    const all = [...historyMoves, ...futureMoves]
    const list = []
    for (let index = 0; index < all.length; index += 2) list.push({ number: index / 2 + 1, white: all[index], black: all[index + 1], ply: index })
    return list
  }, [historyMoves, futureMoves])
  const lastClassification = classifications[historyMoves.length - 1]

  const MoveCell = ({ move, ply }) => {
    if (!move) return <td className="px-3 py-1.5 text-komaru-textDim">—</td>
    const quality = classifications[ply]?.quality
    const isCurrent = ply === historyMoves.length - 1
    return (
      <td className="px-1 py-1">
        <button type="button" onClick={() => goToPly(ply + 1)} className={`flex w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-left font-mono text-sm transition-colors ${isCurrent ? 'bg-komaru-accent/20 text-komaru-text' : ply >= historyMoves.length ? 'text-komaru-textDim hover:bg-komaru-border/40' : 'text-komaru-text hover:bg-komaru-border/40'}`}>
          {move.san}{quality && <MoveBadge quality={quality} size={16} />}
        </button>
      </td>
    )
  }

  return (
    <div className="mx-auto flex h-full w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="flex items-center gap-3 text-2xl font-bold text-komaru-text md:text-3xl"><Brain className="h-7 w-7 text-komaru-accent" />Анализ</h1>
          <div className="hidden items-center gap-2 rounded-lg border border-komaru-border bg-komaru-bg px-3 py-1.5 sm:flex">
            <Zap className="h-4 w-4 text-komaru-accent" />
            <span className="text-sm font-medium text-komaru-text">Встроенный движок Komaru</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-komaru-textMuted">
            <input type="checkbox" checked={showEnginePanel} onChange={(event) => setShowEnginePanel(event.target.checked)} className="h-4 w-4 rounded border-komaru-border bg-komaru-bg text-komaru-accent" />
            Панель движка
          </label>
          <button onClick={() => navigator.clipboard?.writeText(game.fen())} className="btn-ghost flex items-center gap-1 text-sm" title="Скопировать FEN"><Copy className="h-4 w-4" />FEN</button>
          <input type="file" accept=".pgn" onChange={handlePgnLoad} className="hidden" id="pgn-upload" />
          <label htmlFor="pgn-upload" className="btn-ghost flex cursor-pointer items-center gap-1 text-sm"><Download className="h-4 w-4" />Загрузить PGN</label>
          <button onClick={handlePgnDownload} className="btn-ghost flex items-center gap-1 text-sm"><Download className="h-4 w-4" />Сохранить PGN</button>
        </div>
      </div>

      <div data-testid="analysis-game-layout" className="komaru-game-layout" style={showEnginePanel ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div className="komaru-game-layout__board flex min-w-0 flex-col gap-4">
          <div className="card p-4" data-testid="analysis-eval">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-komaru-text">Оценка позиции</p>
                <p className="text-xs text-komaru-textMuted">Глубина {engineDepth || '—'}{engineEnabled ? '' : ' · движок выключен'}</p>
              </div>
              <div className="flex items-center gap-2">
                {engineBusy && engineEnabled && <span className="flex animate-pulse items-center gap-1 text-sm text-komaru-accent"><Zap className="h-4 w-4" />Считаю…</span>}
                {evaluation && <span data-testid="analysis-score" className={`font-mono text-lg font-bold ${whiteAhead ? 'text-komaru-text' : blackAhead ? 'text-komaru-textMuted' : 'text-komaru-accent'}`}>{evaluation.label || formatScore(evaluation.score, evaluation.mate)}</span>}
              </div>
            </div>
            <div className="relative h-3 overflow-hidden rounded-full border border-komaru-border bg-slate-800" role="img" aria-label="Шкала оценки">
              <div className="absolute inset-y-0 left-0 bg-white transition-[width] duration-500" style={{ width: `${evalPercent}%` }} />
              <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-komaru-accent/70" />
            </div>
            <div className="mt-2 flex justify-between font-mono text-xs text-komaru-textDim"><span>Белые</span><span>Равно</span><span>Чёрные</span></div>
          </div>

          <ChessBoard
            game={game}
            initialFen={analysisStartFen}
            chess960={analysisChess960}
            onMove={handleBoardMove}
            onGameEnd={() => {}}
            orientation={flipped ? 'black' : 'white'}
            flipped={flipped}
            showCoords={true}
            enableSounds={false}
            analysisMode={true}
            evaluation={evaluation}
            bestLines={bestLines}
            arrows={engineEnabled ? arrows : []}
            lastMove={lastMove}
            moveQualityBadge={analysisMoveBadge}
            check={game.inCheck()}
          />

          <div className="card flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="flex items-center gap-1">
              <button onClick={() => goToPly(0)} disabled={!historyMoves.length} className="btn-ghost p-2" aria-label="В начало"><SkipBack className="h-5 w-5" /></button>
              <button onClick={() => goToPly(historyMoves.length - 1)} disabled={!historyMoves.length} className="btn-ghost p-2" aria-label="Ход назад" data-testid="analysis-back"><ChevronLeft className="h-5 w-5" /></button>
              <button onClick={() => goToPly(historyMoves.length + 1)} disabled={!futureMoves.length} className="btn-ghost p-2" aria-label="Ход вперёд"><ChevronRight className="h-5 w-5" /></button>
              <button onClick={() => goToPly(totalMoves)} disabled={!futureMoves.length} className="btn-ghost p-2" aria-label="В конец"><SkipForward className="h-5 w-5" /></button>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setFlipped(value => !value)} className="btn-ghost flex items-center gap-1 p-2 text-sm" aria-label="Перевернуть доску"><Maximize className="h-5 w-5" /><span className="hidden sm:inline">Перевернуть</span></button>
              <button onClick={handleReset} className="btn-ghost flex items-center gap-1 p-2 text-sm" aria-label="Сбросить"><RotateCw className="h-5 w-5" /><span className="hidden sm:inline">Сбросить</span></button>
            </div>
          </div>
        </div>

        {showEnginePanel && (
          <aside data-testid="analysis-engine-panel" className="komaru-game-panel">
            <div className="komaru-game-panel__scroll flex min-w-0 flex-col gap-4">
              <div className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-komaru-border p-4">
                  <h3 className="flex items-center gap-2 text-lg font-semibold text-komaru-text"><Brain className="h-5 w-5 text-komaru-accent" />Лучшие линии</h3>
                  <select value={multiPv} onChange={(event) => setMultiPv(parseInt(event.target.value, 10))} aria-label="Число линий" className="rounded-lg border border-komaru-border bg-komaru-bg px-2 py-1 text-sm text-komaru-text focus:border-komaru-accent focus:outline-none">
                    {[1, 2, 3, 4, 5].map(count => <option key={count} value={count}>{count} {count === 1 ? 'линия' : count < 5 ? 'линии' : 'линий'}</option>)}
                  </select>
                </div>
                <div className="max-h-[320px] overflow-y-auto p-4">
                  {!engineEnabled ? <p className="py-6 text-center text-komaru-textDim">Движок выключен</p>
                    : bestLines.length === 0 ? (
                      <div className="py-6 text-center text-komaru-textDim">
                        {engineBusy ? <div className="flex flex-col items-center gap-3"><div className="h-8 w-8 animate-spin rounded-full border-2 border-komaru-accent border-t-transparent" /><span>Анализирую позицию…</span></div> : <span>{game.isGameOver() ? 'Партия окончена' : 'Сделайте ход, чтобы увидеть линии'}</span>}
                      </div>
                    ) : (
                      <div className="space-y-3" data-testid="analysis-lines">
                        {bestLines.map((line, index) => (
                          <div key={`${line.san}-${index}`} data-testid="analysis-line" className={`rounded-lg border p-3 ${index === 0 ? 'border-komaru-accent/30 bg-komaru-accent/10' : 'border-komaru-border bg-komaru-bg'}`}>
                            <div className="mb-2 flex items-center gap-3">
                              <span className={`text-sm font-bold ${index === 0 ? 'text-komaru-accent' : 'text-komaru-text'}`}>Линия {index + 1}</span>
                              <span className={`font-mono text-sm ${line.score > 0 ? 'text-green-400' : line.score < 0 ? 'text-red-400' : 'text-komaru-accent'}`}>{formatScore(line.score, line.mate)}</span>
                              {index === 0 && <span className="rounded-full bg-komaru-accent/20 px-2 py-0.5 text-xs text-komaru-accent">Лучшая</span>}
                            </div>
                            <div className="flex flex-wrap gap-1 font-mono text-sm">
                              {line.pv.split(' ').map((san, moveIndex) => <span key={moveIndex} className={moveIndex % 2 === 0 ? 'text-komaru-text' : 'text-komaru-textDim'}>{san}</span>)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              </div>

              <div className="card space-y-3 p-4">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-komaru-text"><Settings className="h-4 w-4 text-komaru-accent" />Движок</h4>
                <button onClick={() => setEngineEnabled(value => !value)} data-testid="analysis-engine-toggle" className={`flex w-full items-center justify-center gap-2 ${engineEnabled ? 'btn-danger' : 'btn-primary'}`}>
                  {engineEnabled ? <><Pause className="h-4 w-4" />Остановить движок</> : <><Play className="h-4 w-4" />Запустить движок</>}
                </button>
                <label className="flex items-center justify-between gap-3 text-sm text-komaru-text">
                  <span>Играть против движка{engineReplying ? ' · думает…' : ''}</span>
                  <input type="checkbox" data-testid="analysis-play-engine" checked={playEngine} onChange={(event) => setPlayEngine(event.target.checked)} className="h-4 w-4 rounded border-komaru-border bg-komaru-bg text-komaru-accent" />
                </label>
                <button onClick={handleReviewGame} disabled={!totalMoves || reviewProgress !== null} className="btn-outline w-full text-sm">
                  {reviewProgress !== null ? `Оцениваю ходы: ${reviewProgress} / ${totalMoves}` : 'Оценить все ходы партии'}
                </button>
              </div>

              <div className="card p-4" data-testid="analysis-move-list">
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-komaru-text">Список ходов</h4>
                  <span className="text-xs text-komaru-textMuted">{totalMoves}</span>
                </div>
                {lastClassification && (
                  <p className={`mb-2 text-xs ${getMoveQualityClass(lastClassification.quality)}`}>{getMoveQualityLabel(lastClassification.quality)}{lastClassification.score !== null && lastClassification.score !== undefined ? ` · оценка ${lastClassification.score > 0 ? '+' : ''}${lastClassification.score.toFixed(2)}` : ''}</p>
                )}
                <div className="scrollbar-thin max-h-72 overflow-y-auto">
                  <table className="w-full table-fixed text-sm">
                    <tbody>
                      {rows.map(row => (
                        <tr key={row.number} className="border-b border-komaru-border/40">
                          <td className="w-10 px-2 py-1.5 font-mono text-komaru-textDim">{row.number}.</td>
                          <MoveCell move={row.white} ply={row.ply} />
                          <MoveCell move={row.black} ply={row.ply + 1} />
                        </tr>
                      ))}
                      {!rows.length && <tr><td colSpan="3" className="py-6 text-center text-komaru-textDim">Сыграйте ход или загрузите PGN</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card p-4">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-komaru-text"><Search className="h-4 w-4 text-komaru-accent" />Позиция</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3"><span className="text-komaru-textMuted">FEN</span><span className="max-w-[150px] truncate font-mono text-komaru-text" title={game.fen()}>{game.fen()}</span></div>
                  <div className="flex justify-between"><span className="text-komaru-textMuted">Ход</span><span className="font-medium text-komaru-text">{game.turn() === 'w' ? 'Белых' : 'Чёрных'}</span></div>
                  <div className="flex justify-between"><span className="text-komaru-textMuted">Номер хода</span><span className="font-medium text-komaru-text">{game.moveNumber()}</span></div>
                  <div className="flex justify-between"><span className="text-komaru-textMuted">Шах</span><span className="font-medium text-komaru-text">{game.inCheck() ? 'Да' : 'Нет'}</span></div>
                  <div className="flex justify-between"><span className="text-komaru-textMuted">Партия окончена</span><span className="font-medium text-komaru-text">{game.isGameOver() ? 'Да' : 'Нет'}</span></div>
                  <div className="flex justify-between"><span className="text-komaru-textMuted">Ничья</span><span className="font-medium text-komaru-text">{game.isDraw() ? 'Да' : 'Нет'}</span></div>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
