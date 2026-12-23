import { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { Brain, Zap, RotateCw, Download, ChevronLeft, ChevronRight, Play, Pause, SkipBack, SkipForward, Settings, Search, X, Maximize, Minimize } from 'lucide-react'
import ChessBoard from '../ChessBoard'
import { createChessGame } from '../../utils/chessVariant.js'
import { formatTimeShort } from '../../utils/chess'
import { getMoveQualityClass, getMoveQualityLabel } from '../../utils/chess'
import { classifyMoveQuality, evaluateMoveQuality } from '../../utils/botSearch.js'
import { useAudio } from '../../hooks/useAudio'

// Mock Stockfish evaluation data for demo
const MOCK_EVALUATIONS = [
  { depth: 18, score: 0.12, lines: [
    { move: 'e4', score: 0.12, pv: 'e4 e5 Nf3 Nc6 Bb5' },
    { move: 'd4', score: 0.08, pv: 'd4 d5 c4 e6 Nc3' },
    { move: 'Nf3', score: 0.05, pv: 'Nf3 d5 d4 Nf6 c4' },
  ]},
  { depth: 20, score: -0.25, lines: [
    { move: 'e5', score: -0.25, pv: 'e5 Nf3 Nc6 Bb5 a6' },
    { move: 'c5', score: -0.18, pv: 'c5 Nf3 d6 d4 cxd4' },
    { move: 'e6', score: -0.15, pv: 'e6 d4 d5 Nc3 Nf6' },
  ]},
]

function loadBotAnalysisHandoff() {
  const standardStartFen = createChessGame().fen()
  if (typeof window === 'undefined') return { game: createChessGame(), chess960: false, startFen: standardStartFen }
  const chess960 = sessionStorage.getItem('komaru_analysis_chess960') === 'true'
  const startFen = sessionStorage.getItem('komaru_analysis_start_fen') || standardStartFen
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

export default function AnalysisView({ socket, user, onNavigate }) {
  const [handoff] = useState(loadBotAnalysisHandoff)
  const [game, setGame] = useState(() => handoff.game)
  const [analysisChess960, setAnalysisChess960] = useState(handoff.chess960)
  const [analysisStartFen, setAnalysisStartFen] = useState(handoff.startFen)
  const [evaluation, setEvaluation] = useState(null)
  const [bestLines, setBestLines] = useState([])
  const [arrows, setArrows] = useState([])
  const [engineRunning, setEngineRunning] = useState(false)
  const [engineDepth, setEngineDepth] = useState(0)
  const [currentLineIndex, setCurrentLineIndex] = useState(0)
  const [showEnginePanel, setShowEnginePanel] = useState(true)
  const [multiPv, setMultiPv] = useState(3)
  const [flipped, setFlipped] = useState(false)
  const [moveClassifications, setMoveClassifications] = useState({})
  const [lastMove, setLastMove] = useState(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    for (const key of ['komaru_analysis_pgn', 'komaru_analysis_fen', 'komaru_analysis_start_fen', 'komaru_analysis_chess960']) sessionStorage.removeItem(key)
  }, [])

  const { playMove, playCapture, playCheck, setEnabled: setAudioEnabled } = useAudio()

  // Simulate engine analysis
  const analyzePosition = useCallback(async (fen) => {
    setEngineRunning(true)
    setEngineDepth(0)

    // Simulate progressive depth
    for (let d = 1; d <= 22; d++) {
      await new Promise(r => setTimeout(r, 80))
      setEngineDepth(d)
      if (!engineRunning) break
    }

    if (engineRunning) {
      // Pick a mock evaluation based on position
      const mockEval = MOCK_EVALUATIONS[Math.floor(Math.random() * MOCK_EVALUATIONS.length)]
      setEvaluation({
        score: mockEval.score,
        depth: mockEval.depth,
        mate: null,
      })
      setBestLines(mockEval.lines.slice(0, multiPv))
      setArrows(mockEval.lines.slice(0, 3).map((line, i) => ({
        from: 'e2', // Simplified
        to: 'e4',
        color: i === 0 ? '#00B4D8' : i === 1 ? '#22C55E' : '#F59E0B',
      })))
    }
    setEngineRunning(false)
  }, [engineRunning, multiPv])

  // Analyze on position change
  useEffect(() => {
    const fen = game.fen()
    analyzePosition(fen)
  }, [game.fen(), analyzePosition])

  const handleBoardMove = useCallback((move, fen, clockTimes, restoredHistory, restoredStartFen) => {
    if (!move) {
      const resetGame = createChessGame(restoredStartFen || analysisStartFen, { chess960: analysisChess960 })
      for (const historyMove of restoredHistory || []) resetGame.move({ from: historyMove.from, to: historyMove.to, ...(historyMove.promotion ? { promotion: historyMove.promotion } : {}) })
      setGame(resetGame)
      setMoveClassifications({})
      setLastMove(restoredHistory?.at(-1) || null)
      return
    }

    const newGame = createChessGame(analysisStartFen, { chess960: analysisChess960 })
    for (const historyMove of game.history({ verbose: true })) {
      newGame.move({ from: historyMove.from, to: historyMove.to, ...(historyMove.promotion ? { promotion: historyMove.promotion } : {}) })
    }
    newGame.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    if (newGame.fen() !== fen) newGame.load(fen)
    setGame(newGame)
    setLastMove(move)

    const moveEvaluation = evaluateMoveQuality(game, newGame, move, {}, { chess960: analysisChess960 })
    const playedMove = move.san
    const quality = classifyMoveQuality(moveEvaluation.loss, moveEvaluation)
    const playedPly = game.history().length
    const moveKey = Math.floor(playedPly / 2) + 1 + (move.color === 'b' ? 0.5 : 0)
    setMoveClassifications(prev => ({
      ...prev,
      [moveKey]: {
        move: playedMove,
        quality,
        evaluation: moveEvaluation.afterScore,
        beforeScore: moveEvaluation.beforeScore,
        afterScore: moveEvaluation.afterScore,
        loss: moveEvaluation.loss,
      }
    }))

    // Play sound
    if (move.flags.includes('c') || move.flags.includes('e')) {
      playCapture()
    } else {
      playMove()
    }
    if (newGame.inCheck()) playCheck()
  }, [playMove, playCapture, playCheck, game, analysisStartFen, analysisChess960])

  const handleUndo = useCallback(() => {
    const history = game.history({ verbose: true })
    if (!history.length) return
    const undoneMove = history.at(-1)
    const undonePly = history.length - 1
    const undoneMoveKey = Math.floor(undonePly / 2) + 1 + (undoneMove.color === 'b' ? 0.5 : 0)
    const remaining = history.slice(0, -1)
    const nextGame = createChessGame(analysisStartFen, { chess960: analysisChess960 })
    for (const move of remaining) nextGame.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    setGame(nextGame)
    setMoveClassifications(prev => {
      const next = { ...prev }
      delete next[undoneMoveKey]
      return next
    })
    setLastMove(remaining.at(-1) || null)
  }, [game, analysisStartFen, analysisChess960])

  const handleReset = useCallback(() => {
    setGame(createChessGame(analysisStartFen, { chess960: analysisChess960 }))
    setMoveClassifications({})
    setLastMove(null)
    setEvaluation(null)
    setBestLines([])
    setArrows([])
    setEngineDepth(0)
  }, [analysisStartFen, analysisChess960])

  const handleFlip = useCallback(() => {
    setFlipped(prev => !prev)
  }, [])

  const handlePgnLoad = useCallback((e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const pgn = event.target.result
      const loadedChess960 = String(pgn).toLowerCase().includes('[variant "chess960"]') || analysisChess960
      const newGame = createChessGame(analysisStartFen, { chess960: loadedChess960 })
      const success = newGame.loadPgn(pgn)
      if (success) {
        setGame(newGame)
        setAnalysisChess960(loadedChess960)
        setAnalysisStartFen(newGame.getHeaders?.().FEN || analysisStartFen)
        setMoveClassifications({})
        setLastMove(null)
      }
    }
    reader.readAsText(file)
  }, [analysisStartFen, analysisChess960])

  const handlePgnDownload = useCallback(() => {
    const pgn = game.pgn()
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `analysis-${Date.now()}.pgn`
    a.click()
    URL.revokeObjectURL(url)
  }, [game])

  const handleFenCopy = useCallback(() => {
    navigator.clipboard.writeText(game.fen())
  }, [game])

  const handleEngineToggle = useCallback(() => {
    setEngineRunning(prev => !prev)
    if (!engineRunning) {
      analyzePosition(game.fen())
    }
  }, [engineRunning, analyzePosition, game.fen()])

  // Evaluation bar percentage
  const evalPercent = useMemo(() => {
    if (!evaluation) return 50
    const score = evaluation.mate !== null
      ? (evaluation.mate > 0 ? 100 : -100)
      : evaluation.score
    return Math.max(0, Math.min(100, 50 + score * 10))
  }, [evaluation])

  const isWhiteWinning = useMemo(() => {
    if (!evaluation) return false
    if (evaluation.mate !== null) return evaluation.mate > 0
    return evaluation.score > 0.2
  }, [evaluation])

  const isBlackWinning = useMemo(() => {
    if (!evaluation) return false
    if (evaluation.mate !== null) return evaluation.mate < 0
    return evaluation.score < -0.2
  }, [evaluation])

  const analysisMoveBadge = useMemo(() => {
    const history = game.history({ verbose: true })
    const last = history.at(-1)
    if (!last) return null
    const ply = history.length - 1
    const moveKey = Math.floor(ply / 2) + 1 + (last.color === 'b' ? 0.5 : 0)
    const classification = moveClassifications[moveKey]
    const isCastle = last.flags.includes('k') || last.flags.includes('q')
    const badgeSquare = analysisChess960 && isCastle ? `${last.flags.includes('k') ? 'g' : 'c'}${last.color === 'w' ? '1' : '8'}` : last.to
    return classification ? { square: badgeSquare, quality: classification.quality } : null
  }, [game, moveClassifications, analysisChess960])

  return (
    <div className="flex min-w-0 flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4 flex-wrap">
          <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
            <Brain className="w-7 h-7 text-komaru-accent" />
            Analysis
          </h1>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-komaru-bg border border-komaru-border rounded-lg">
            <Zap className="w-4 h-4 text-komaru-accent" />
            <span className="text-sm font-medium text-komaru-text">Stockfish 16+</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-2 text-sm text-komaru-textMuted">
            <input
              type="checkbox"
              checked={showEnginePanel}
              onChange={(e) => setShowEnginePanel(e.target.checked)}
              className="w-4 h-4 rounded border-komaru-border bg-komaru-bg text-komaru-accent focus:ring-komaru-accent"
            />
            Engine Panel
          </label>
          <button
            onClick={() => navigator.clipboard.writeText(game.fen())}
            className="btn-ghost text-sm flex items-center gap-1"
            title="Copy FEN"
          >
            <Settings className="w-4 h-4" />
            FEN
          </button>
          <input
            type="file"
            accept=".pgn"
            onChange={handlePgnLoad}
            className="hidden"
            id="pgn-upload"
          />
          <label htmlFor="pgn-upload" className="btn-ghost text-sm flex items-center gap-1">
            <Download className="w-4 h-4" />
            Load PGN
          </label>
          <button onClick={handlePgnDownload} className="btn-ghost text-sm flex items-center gap-1">
            <Download className="w-4 h-4" />
            Save PGN
          </button>
        </div>
      </div>

      {/* Main Layout: Board + Engine Panel */}
      <div data-testid="analysis-game-layout" className="komaru-game-layout" style={showEnginePanel ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {/* Board Area */}
        <div className="komaru-game-layout__board flex min-w-0 flex-col gap-4">
          {/* Evaluation Bar */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isWhiteWinning ? 'bg-white' : isBlackWinning ? 'bg-komaru-bg border border-komaru-border' : 'bg-komaru-accent/20'}`}>
                  {isWhiteWinning ? (
                    <span className="text-komaru-text font-bold text-sm">W</span>
                  ) : isBlackWinning ? (
                    <span className="text-white font-bold text-sm">B</span>
                  ) : (
                    <Brain className="w-4 h-4 text-komaru-accent" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-komaru-text">Evaluation</p>
                  <p className="text-xs text-komaru-textMuted">Depth {engineDepth || evaluation?.depth || '—'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {engineRunning ? (
                  <span className="flex items-center gap-1 text-sm text-komaru-accent animate-pulse">
                    <Zap className="w-4 h-4" />
                    Analyzing...
                  </span>
                ) : evaluation && (
                  <span className={`text-lg font-bold font-mono ${isWhiteWinning ? 'text-white' : isBlackWinning ? 'text-komaru-text' : 'text-komaru-accent'}`}>
                    {evaluation.mate !== null
                      ? `Mate ${Math.abs(evaluation.mate)}`
                      : `${evaluation.score > 0 ? '+' : ''}${evaluation.score.toFixed(2)}`}
                  </span>
                )}
              </div>
            </div>

            <div className="relative h-3 bg-komaru-bg rounded-full overflow-hidden border border-komaru-border">
              <div
                className="absolute top-0 bottom-0 bg-gradient-to-r from-white via-komaru-accent to-komaru-bg rounded-full transition-all duration-500"
                style={{ width: `${evalPercent}%` }}
              />
              <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-komaru-border -translate-x-1/2" />
            </div>

            <div className="flex justify-between text-xs text-komaru-textDim mt-2 font-mono">
              <span>Black winning</span>
              <span>Equal</span>
              <span>White winning</span>
            </div>
          </div>

          {/* Chess Board */}
          <ChessBoard
            game={game}
            initialFen={analysisStartFen}
            chess960={analysisChess960}
            onMove={handleBoardMove}
            onGameEnd={() => {}}
            orientation={flipped ? 'black' : 'white'}
            flipped={flipped}
            showCoords={true}
            enableSounds={true}
            analysisMode={true}
            evaluation={evaluation}
            bestLines={bestLines}
            arrows={arrows}
            lastMove={lastMove}
            moveQualityBadge={analysisMoveBadge}
            check={game.inCheck()}
            highlightSquares={bestLines.length > 0 ? [bestLines[0].move] : []}
          />

          {/* Move List with Classifications */}
          <div className="card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-komaru-text">Move List</h3>
              <div className="flex items-center gap-2">
                <button onClick={handleUndo} disabled={game.history().length === 0} className="btn-ghost p-2">
                  <SkipBack className="w-5 h-5" />
                </button>
                <button onClick={handleReset} className="btn-ghost p-2">
                  <RotateCw className="w-5 h-5" />
                </button>
                <button onClick={handleFlip} className="btn-ghost p-2">
                  <Maximize className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto scrollbar-thin">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-komaru-border text-komaru-textDim">
                    <th className="text-left py-2 px-3 w-16">#</th>
                    <th className="text-left py-2 px-3">White</th>
                    <th className="text-left py-2 px-3">Black</th>
                    <th className="text-right py-2 px-3 w-24">Eval</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const history = game.history({ verbose: true })
                    const rows = []
                    for (let i = 0; i < history.length; i += 2) {
                      const moveNumber = Math.floor(i / 2) + 1
                      const whiteMove = history[i]
                      const blackMove = history[i + 1]
                      const wClass = moveClassifications[moveNumber]?.quality
                      const bClass = moveClassifications[moveNumber + (whiteMove && !blackMove ? 0 : 0.5)]?.quality

                      rows.push(
                        <tr key={moveNumber} className="border-b border-komaru-border/50 hover:bg-komaru-border/30">
                          <td className="py-2 px-3 font-mono text-komaru-textDim">{moveNumber}.</td>
                          <td className="py-2 px-3 font-mono text-komaru-text">
                            {whiteMove ? whiteMove.san : '—'}
                            {wClass && (
                              <span className={`ml-2 text-xs ${getMoveQualityClass(wClass)}`}>
                                {getMoveQualityLabel(wClass)}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-komaru-text">
                            {blackMove ? blackMove.san : '—'}
                            {bClass && (
                              <span className={`ml-2 text-xs ${getMoveQualityClass(bClass)}`}>
                                {getMoveQualityLabel(bClass)}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-komaru-textMuted">
                            {moveClassifications[moveNumber]?.evaluation !== undefined
                              ? `${moveClassifications[moveNumber].evaluation > 0 ? '+' : ''}${moveClassifications[moveNumber].evaluation.toFixed(2)}`
                              : '—'}
                          </td>
                        </tr>
                      )
                    }
                    return rows
                  })()}
                  {game.history().length === 0 && (
                    <tr>
                      <td colSpan="4" className="text-center text-komaru-textDim py-8">
                        Start a game or load a PGN to analyze
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Engine Panel */}
        {showEnginePanel && (
          <aside data-testid="analysis-engine-panel" className="komaru-game-panel">
            <div className="komaru-game-panel__scroll flex min-w-0 flex-col gap-4">
            {/* Top Lines */}
            <div className="card flex-1 overflow-hidden">
              <div className="p-4 border-b border-komaru-border flex items-center justify-between">
                <h3 className="text-lg font-semibold text-komaru-text flex items-center gap-2">
                  <Brain className="w-5 h-5 text-komaru-accent" />
                  Top {multiPv} Lines
                </h3>
                <select
                  value={multiPv}
                  onChange={(e) => setMultiPv(parseInt(e.target.value))}
                  className="bg-komaru-bg border border-komaru-border rounded-lg px-2 py-1 text-komaru-text text-sm focus:outline-none focus:border-komaru-accent"
                >
                  <option value={1}>1 Line</option>
                  <option value={2}>2 Lines</option>
                  <option value={3}>3 Lines</option>
                  <option value={4}>4 Lines</option>
                  <option value={5}>5 Lines</option>
                </select>
              </div>

              <div className="p-4 overflow-y-auto max-h-[400px]">
                {bestLines.length === 0 ? (
                  <div className="text-center text-komaru-textDim py-8">
                    {engineRunning ? (
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-8 h-8 border-2 border-komaru-accent border-t-transparent rounded-full animate-spin" />
                        <span>Analyzing position...</span>
                      </div>
                    ) : (
                      <span>Make a move to see engine lines</span>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {bestLines.map((line, index) => (
                      <div
                        key={index}
                        className={`p-3 rounded-lg border transition-all ${
                          index === 0
                            ? 'bg-komaru-accent/10 border-komaru-accent/30'
                            : 'bg-komaru-bg border-komaru-border hover:border-komaru-accent/30'
                        }`}
                      >
                        <div className="flex items-center gap-3 mb-2">
                          <span className={`font-bold text-sm ${index === 0 ? 'text-komaru-accent' : 'text-komaru-text'}`}>
                            Line {index + 1}
                          </span>
                          <span className={`font-mono text-sm ${line.score > 0 ? 'text-green-400' : line.score < 0 ? 'text-red-400' : 'text-komaru-accent'}`}>
                            {line.score > 0 ? '+' : ''}{line.score.toFixed(2)}
                          </span>
                          {index === 0 && (
                            <span className="text-xs px-2 py-0.5 bg-komaru-accent/20 text-komaru-accent rounded-full">Best</span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 text-sm font-mono text-komaru-textMuted">
                          {line.pv.split(' ').slice(0, 8).map((move, mi) => (
                            <span key={mi} className={mi % 2 === 0 ? 'text-komaru-text' : 'text-komaru-textDim'}>
                              {move}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Engine Controls */}
            <div className="card p-4">
              <h4 className="text-sm font-semibold text-komaru-text mb-3 flex items-center gap-2">
                <Settings className="w-4 h-4 text-komaru-accent" />
                Engine Settings
              </h4>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-komaru-textMuted block mb-1">Threads</label>
                  <select className="w-full bg-komaru-bg border border-komaru-border rounded-lg px-3 py-2 text-komaru-text focus:outline-none focus:border-komaru-accent">
                    <option value="1">1 Thread</option>
                    <option value="2">2 Threads</option>
                    <option value="4">4 Threads</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-komaru-textMuted block mb-1">Hash (MB)</label>
                  <select className="w-full bg-komaru-bg border border-komaru-border rounded-lg px-3 py-2 text-komaru-text focus:outline-none focus:border-komaru-accent">
                    <option value="128">128 MB</option>
                    <option value="256">256 MB</option>
                    <option value="512">512 MB</option>
                    <option value="1024">1024 MB</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-komaru-textMuted block mb-1">MultiPV</label>
                  <select
                    value={multiPv}
                    onChange={(e) => setMultiPv(parseInt(e.target.value))}
                    className="w-full bg-komaru-bg border border-komaru-border rounded-lg px-3 py-2 text-komaru-text focus:outline-none focus:border-komaru-accent"
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                  </select>
                </div>
                <button
                  onClick={handleEngineToggle}
                  className={`w-full flex items-center justify-center gap-2 ${engineRunning ? 'btn-danger' : 'btn-primary'}`}
                >
                  {engineRunning ? (
                    <>
                      <Pause className="w-4 h-4" />
                      Stop Engine
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      Start Engine
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Position Info */}
            <div className="card p-4">
              <h4 className="text-sm font-semibold text-komaru-text mb-3 flex items-center gap-2">
                <Search className="w-4 h-4 text-komaru-accent" />
                Position Info
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-komaru-textMuted">FEN</span>
                  <span className="font-mono text-komaru-text truncate max-w-[150px]">{game.fen()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-komaru-textMuted">Turn</span>
                  <span className="font-medium text-komaru-text capitalize">{game.turn() === 'w' ? 'White' : 'Black'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-komaru-textMuted">Move</span>
                  <span className="font-medium text-komaru-text">{game.moveNumber()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-komaru-textMuted">In Check</span>
                  <span className="font-medium text-komaru-text">{game.inCheck() ? 'Yes' : 'No'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-komaru-textMuted">Game Over</span>
                  <span className="font-medium text-komaru-text">{game.isGameOver() ? 'Yes' : 'No'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-komaru-textMuted">Draw</span>
                  <span className="font-medium text-komaru-text">{game.inDraw() ? 'Yes' : 'No'}</span>
                </div>
              </div>
            </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}