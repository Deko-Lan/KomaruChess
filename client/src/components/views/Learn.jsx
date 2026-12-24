import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { BookOpen, CheckCircle, ArrowRight, ArrowLeft, Star, Brain, Target, Crown, Zap, Lock, X, Coins } from 'lucide-react'
import ChessBoard from '../ChessBoard'
import { Chess } from 'chess.js'
import { useAudio } from '../../hooks/useAudio'
import { useAuth } from '../../context/AuthContext'
import { readCompletedLessonIds, recordPieceLesson } from '../../utils/pieceProgress.js'
import { awardKomaruCoins } from '../../utils/komaruWallet.js'
import CoachMode from '../learn/CoachMode.jsx'
import RulesGuide from '../learn/RulesGuide.jsx'
import Glossary from '../learn/Glossary.jsx'
import { isRussianLanguage } from '../learn/learningLogic.js'

const LEARN_BOARD_TIME_CONTROL = Object.freeze({ id: 'learn-untimed', label: 'Untimed', initial: 0, increment: 0 })

export function validateLessonMoveFromFen(positionFen, move, resultingFen) {
  if (typeof positionFen !== 'string' || !move || typeof move.from !== 'string' || typeof move.to !== 'string' || typeof resultingFen !== 'string') return null
  try {
    const game = new Chess(positionFen)
    if (game.isGameOver() || game.turn() !== 'w' || move.color !== 'w') return null
    const legalMove = game.moves({ verbose: true }).find(candidate => (
      candidate.from === move.from && candidate.to === move.to && (candidate.promotion || null) === (move.promotion || null)
    ))
    if (!legalMove) return null
    const validatedGame = new Chess(game.fen())
    const validatedMove = validatedGame.move({ from: legalMove.from, to: legalMove.to, promotion: legalMove.promotion })
    if (!validatedMove || validatedMove.color !== 'w' || validatedGame.fen() !== resultingFen) return null
    if (typeof move.san === 'string' && move.san !== validatedMove.san) return null
    return { game: validatedGame, move: validatedMove }
  } catch {
    return null
  }
}

// Lesson data structure
const LESSONS = [
  {
    id: 'basics-1',
    title: 'How Pieces Move',
    description: 'Learn how each piece moves and captures',
    category: 'Basics',
    difficulty: 'Beginner',
    xp: 50,
    locked: false,
    completed: true,
    steps: [
      {
        id: 'king',
        title: 'The King',
        fen: '4k3/p7/8/8/8/8/7P/4K3 w - - 0 1',
        instruction: 'The King moves one square in any direction. Click the highlighted squares to see legal moves.',
        highlightSquares: ['e1', 'd1', 'f1', 'd2', 'e2', 'f2'],
        expectedMove: null,
      },
      {
        id: 'queen',
        title: 'The Queen',
        fen: '4k3/8/8/8/3Q4/8/8/4K3 w - - 0 1',
        instruction: 'The Queen combines Rook and Bishop movement - any number of squares horizontally, vertically, or diagonally.',
        highlightSquares: ['d4', 'd5', 'd6', 'd7', 'd8', 'd3', 'd2', 'd1', 'a4', 'b4', 'c4', 'e4', 'f4', 'g4', 'h4', 'a1', 'b2', 'c3', 'e5', 'f6', 'g7', 'h8', 'g1', 'f2', 'e3', 'a7', 'b6', 'c5'],
        expectedMove: null,
      },
      {
        id: 'rook',
        title: 'The Rook',
        fen: '4k3/8/8/8/3R4/8/8/4K3 w - - 0 1',
        instruction: 'The Rook moves any number of squares horizontally or vertically.',
        highlightSquares: ['d4', 'd5', 'd6', 'd7', 'd8', 'd3', 'd2', 'd1', 'a4', 'b4', 'c4', 'e4', 'f4', 'g4', 'h4'],
        expectedMove: null,
      },
      {
        id: 'bishop',
        title: 'The Bishop',
        fen: '4k3/p7/8/8/3B4/8/7P/4K3 w - - 0 1',
        instruction: 'The Bishop moves any number of squares diagonally. It stays on the same color squares.',
        highlightSquares: ['d4', 'e5', 'f6', 'g7', 'h8', 'c5', 'b6', 'a7', 'e3', 'f2', 'g1', 'c3', 'b2', 'a1'],
        expectedMove: null,
      },
      {
        id: 'knight',
        title: 'The Knight',
        fen: '4k3/p7/8/8/3N4/8/7P/4K3 w - - 0 1',
        instruction: 'The Knight moves in an L-shape: two squares in one direction, then one perpendicular. It jumps over pieces.',
        highlightSquares: ['d4', 'e6', 'f5', 'f3', 'e2', 'c2', 'b3', 'b5', 'c6'],
        expectedMove: null,
      },
      {
        id: 'pawn',
        title: 'The Pawn',
        fen: '4k3/8/8/8/3P4/8/8/4K3 w - - 0 1',
        instruction: 'Pawns move forward one square (two on first move), capture diagonally. Try moving the pawn forward.',
        highlightSquares: ['d4', 'd5', 'd6'],
        expectedMove: 'd5',
      },
    ],
  },
  {
    id: 'basics-2',
    title: 'Special Moves',
    description: 'Castling, en passant, and pawn promotion',
    category: 'Basics',
    difficulty: 'Beginner',
    xp: 75,
    locked: false,
    completed: false,
    steps: [
      {
        id: 'castling-kingside',
        title: 'Kingside Castling',
        fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
        instruction: 'Castling moves the King two squares toward the Rook, then places the Rook next to the King. Click the King on e1, then g1.',
        highlightSquares: ['e1', 'g1'],
        expectedMove: 'g1',
      },
      {
        id: 'castling-queenside',
        title: 'Queenside Castling',
        fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
        instruction: 'Queenside castling moves the King two squares toward the queenside Rook. Click the King on e1, then c1.',
        highlightSquares: ['e1', 'c1'],
        expectedMove: 'c1',
      },
      {
        id: 'en-passant',
        title: 'En Passant',
        fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
        instruction: 'When a pawn moves two squares and lands beside an enemy pawn, that enemy pawn can capture "en passant" as if it moved only one square. Capture on d6.',
        highlightSquares: ['e5', 'd6'],
        expectedMove: 'd6',
      },
      {
        id: 'promotion',
        title: 'Pawn Promotion',
        fen: 'k7/3P4/8/8/8/8/8/4K3 w - - 0 1',
        instruction: 'When a pawn reaches the last rank, it promotes to any piece (usually Queen). Advance the pawn to d8.',
        highlightSquares: ['d4', 'd5', 'd6', 'd7', 'd8'],
        expectedMove: 'd8',
      },
    ],
  },
  {
    id: 'tactics-1',
    title: 'Basic Tactics: Forks',
    description: 'Learn the double attack - hitting two pieces at once',
    category: 'Tactics',
    difficulty: 'Beginner',
    xp: 100,
    locked: false,
    completed: false,
    steps: [
      {
        id: 'knight-fork',
        title: 'Knight Fork',
        fen: 'k2q3r/5ppp/8/6N1/8/8/8/4K3 w - - 0 1',
        instruction: 'The White Knight on g5 can capture on f7. Play Nxf7: the Knight forks the Queen on d8 and the Rook on h8, and Black cannot save both!',
        highlightSquares: ['g5', 'f7', 'd8', 'h8'],
        expectedMove: 'f7',
      },
      {
        id: 'pawn-fork',
        title: 'Pawn Fork',
        fen: '4k3/8/3n1n2/8/4P3/8/8/4K3 w - - 0 1',
        instruction: 'A pawn can fork two pieces. Push the pawn from e4 to e5 to attack both Knights, on d6 and f6!',
        highlightSquares: ['e4', 'e5', 'd6', 'f6'],
        expectedMove: 'e5',
      },
    ],
  },
  {
    id: 'tactics-2',
    title: 'Pins and Skewers',
    description: 'Line pieces up and win material',
    category: 'Tactics',
    difficulty: 'Intermediate',
    xp: 125,
    locked: true,
    completed: false,
    steps: [
      {
        id: 'absolute-pin',
        title: 'Absolute Pin',
        fen: 'r1bqkb1r/ppp2ppp/2n2n2/1B1pp3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 5',
        instruction: 'The Bishop on b5 pins the Knight on c6 to the King on e8. The Knight cannot move!',
        highlightSquares: ['b5', 'c6', 'd7', 'e8'],
        expectedMove: null,
      },
      {
        id: 'skewer',
        title: 'Skewer',
        fen: '3q4/8/8/3k4/8/8/5K2/R7 w - - 0 1',
        instruction: 'A skewer attacks a valuable piece so that it must move, exposing a piece behind it. Play Rd1+: the King must leave the d-file and the Rook takes the Queen on d8.',
        highlightSquares: ['a1', 'd1', 'd5', 'd8'],
        expectedMove: 'd1',
      },
    ],
  },
  {
    id: 'openings-1',
    title: 'Opening Principles',
    description: 'Control the center, develop pieces, castle early',
    category: 'Openings',
    difficulty: 'Beginner',
    xp: 100,
    locked: false,
    completed: false,
    steps: [
      {
        id: 'center-control',
        title: 'Control the Center',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        instruction: 'The center squares (e4, d4, e5, d5) are the most important. Play e4 to stake your claim.',
        highlightSquares: ['e2', 'e4', 'd2', 'd4'],
        expectedMove: 'e4',
      },
      {
        id: 'develop-knights',
        title: 'Develop Knights Before Bishops',
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        instruction: 'After 1.e4 e5, develop your knight to f3. It controls the center and prepares castling.',
        highlightSquares: ['g1', 'f3'],
        expectedMove: 'f3',
      },
      {
        id: 'castling-early',
        title: 'Castle Early',
        fen: 'rnbqkb1r/pppppppp/5n2/8/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 3',
        instruction: 'The Bishop and Knight are developed, so the way is clear. Castle kingside by moving the King to g1.',
        highlightSquares: ['e1', 'g1'],
        expectedMove: 'g1',
      },
    ],
  },
  {
    id: 'endgames-1',
    title: 'Basic Checkmates',
    description: 'King + Queen vs King, King + Rook vs King',
    category: 'Endgames',
    difficulty: 'Beginner',
    xp: 150,
    locked: true,
    completed: false,
    steps: [
      {
        id: 'queen-mate',
        title: 'King + Queen vs King',
        fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',
        instruction: 'The Queen and King work together. The King on f6 guards g7, so Qg7 is checkmate.',
        highlightSquares: ['g1', 'g7'],
        expectedMove: 'g7',
      },
      {
        id: 'rook-mate',
        title: 'King + Rook vs King',
        fen: '6k1/8/6K1/8/8/8/8/R7 w - - 0 1',
        instruction: 'The King on g6 takes away the escape squares and the Rook cuts off the back rank. Play Ra8 checkmate.',
        highlightSquares: ['a1', 'a8'],
        expectedMove: 'a8',
      },
    ],
  },
  {
    id: 'strategy-1',
    title: 'Pawn Structures',
    description: 'Understanding pawn chains, islands, and weaknesses',
    category: 'Strategy',
    difficulty: 'Intermediate',
    xp: 200,
    locked: true,
    completed: false,
    steps: [
      {
        id: 'pawn-chain',
        title: 'Pawn Chains',
        fen: 'r1bqkbnr/pppn1ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 5',
        instruction: 'The White pawns on d4 and e5 form a chain. The base (d4) is its weak point, so Black attacks it with ...c5.',
        highlightSquares: ['d4', 'e5', 'd5', 'e6'],
        expectedMove: null,
      },
    ],
  },
]

const CATEGORIES = [
  { id: 'all', label: 'All', labelRu: 'Все темы', icon: BookOpen },
  { id: 'Basics', label: 'Basics', labelRu: 'Основы', icon: Target },
  { id: 'Tactics', label: 'Tactics', labelRu: 'Тактика', icon: Zap },
  { id: 'Openings', label: 'Openings', labelRu: 'Дебюты', icon: Brain },
  { id: 'Endgames', label: 'Endgames', labelRu: 'Эндшпиль', icon: Crown },
  { id: 'Strategy', label: 'Strategy', labelRu: 'Стратегия', icon: Star },
]

const RU_LESSON_COPY = {
  'basics-1': {
    title: 'Как ходят фигуры', description: 'Изучите ходы и взятия всех фигур', difficulty: 'Начальный',
    steps: {
      king: ['Король', 'Король ходит на одну клетку в любом направлении. Выберите подсвеченное поле, чтобы увидеть легальные ходы.'],
      queen: ['Ферзь', 'Ферзь ходит на любое число клеток по горизонтали, вертикали или диагонали.'],
      rook: ['Ладья', 'Ладья ходит на любое число клеток по горизонтали или вертикали.'],
      bishop: ['Слон', 'Слон ходит на любое число клеток по диагонали и остаётся на цвете исходного поля.'],
      knight: ['Конь', 'Конь ходит буквой «Г»: две клетки в одном направлении и одна поперёк. Он перепрыгивает через фигуры.'],
      pawn: ['Пешка', 'Пешка идёт вперёд на одну клетку, с исходного поля может пройти две, а берёт по диагонали. Попробуйте ход d5.'],
    },
  },
  'basics-2': {
    title: 'Особые ходы', description: 'Рокировка, взятие на проходе и превращение пешки', difficulty: 'Начальный',
    steps: {
      'castling-kingside': ['Короткая рокировка', 'Король перемещается на две клетки к ладье, а ладья становится рядом. Переместите короля с e1 на g1.'],
      'castling-queenside': ['Длинная рокировка', 'При длинной рокировке король идёт на две клетки к ладье со стороны ферзя. Переместите его с e1 на c1.'],
      'en-passant': ['Взятие на проходе', 'Если пешка соперника проходит две клетки рядом с вашей пешкой, её можно взять как после хода на одну клетку. Возьмите на d6.'],
      promotion: ['Превращение пешки', 'Дойдя до последней горизонтали, пешка превращается в выбранную фигуру, чаще всего в ферзя. Продвиньте её до d8.'],
    },
  },
  'tactics-1': {
    title: 'Основная тактика: вилки', description: 'Двойное нападение на две цели одновременно', difficulty: 'Начальный',
    steps: {
      'knight-fork': ['Вилка конём', 'Белый конь на g5 может взять пешку f7. Сыграйте Nxf7: конь нападает сразу на ферзя d8 и ладью h8, и чёрные не смогут спасти обе фигуры.'],
      'pawn-fork': ['Вилка пешкой', 'Пешка тоже может атаковать две фигуры. Сыграйте e4–e5: пешка нападает на коней d6 и f6 одновременно.'],
    },
  },
  'tactics-2': {
    title: 'Связки и сквозные нападения', description: 'Выстраивайте фигуры на одной линии и выигрывайте материал', difficulty: 'Средний',
    steps: {
      'absolute-pin': ['Абсолютная связка', 'Слон на b5 связал коня c6 с королём e8. Уход коня открыл бы короля под шах, поэтому конь ходить не может.'],
      skewer: ['Сквозное нападение', 'Сквозное нападение вынуждает ценную фигуру уйти и открывает фигуру позади неё. Сыграйте Rd1+: король обязан сойти с линии d, и ладья берёт ферзя на d8.'],
    },
  },
  'openings-1': {
    title: 'Принципы дебюта', description: 'Контролируйте центр, развивайте фигуры и рокируйте', difficulty: 'Начальный',
    steps: {
      'center-control': ['Контроль центра', 'Центральные поля e4, d4, e5 и d5 особенно важны. Сыграйте e4.'],
      'develop-knights': ['Развивайте коней', 'После 1.e4 e5 развивайте коня на f3: он влияет на центр и помогает подготовить рокировку.'],
      'castling-early': ['Рокируйте вовремя', 'Конь и слон уже развиты, путь свободен. Уведите короля в безопасное место: сыграйте короткую рокировку (король на g1).'],
    },
  },
  'endgames-1': {
    title: 'Основы матования', description: 'Ферзь и король против короля, ладья и король против короля', difficulty: 'Начальный',
    steps: {
      'queen-mate': ['Ферзь и король против короля', 'Ферзь и король работают вместе. Король на f6 защищает поле g7, поэтому Qg7 — мат.'],
      'rook-mate': ['Ладья и король против короля', 'Король на g6 забирает поля отхода, а ладья отрезает последнюю горизонталь. Сыграйте Ra8 — мат.'],
    },
  },
  'strategy-1': {
    title: 'Пешечные структуры', description: 'Пешечные цепи, группы и слабые поля', difficulty: 'Средний',
    steps: {
      'pawn-chain': ['Пешечная цепь', 'Белые пешки d4 и e5 образуют цепь. Её основание (d4) слабое место, поэтому чёрные атакуют его ходом ...c5.'],
    },
  },
}

function localizeLesson(lesson, isRussian) {
  if (!isRussian) return { ...lesson, difficultyLabel: lesson.difficulty }
  const copy = RU_LESSON_COPY[lesson.id]
  if (!copy) return { ...lesson, difficultyLabel: lesson.difficulty }
  return {
    ...lesson,
    title: copy.title,
    description: copy.description,
    difficultyLabel: copy.difficulty,
    steps: lesson.steps.map(step => {
      const stepCopy = copy.steps[step.id]
      return stepCopy ? { ...step, title: stepCopy[0], instruction: stepCopy[1] } : step
    }),
  }
}

function BookIcon({ category }) {
  const found = CATEGORIES.find(c => [c.id, c.label].includes(category)) || CATEGORIES[0]
  return <found.icon className="w-5 h-5" />
}

export default function LearnView({ socket, user, onNavigate }) {
  const { updateUser, language } = useAuth()
  const isRussian = isRussianLanguage(language)
  const [activeModule, setActiveModule] = useState('lessons')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [selectedLesson, setSelectedLesson] = useState(null)
  const [currentStep, setCurrentStep] = useState(0)
  const [game, setGame] = useState(() => new Chess())
  const [stepCompleted, setStepCompleted] = useState({})
  const [lessonCompleted, setLessonCompleted] = useState(() => Object.fromEntries(readCompletedLessonIds(user?.id).map(id => [id, true])))
  const stepCompletedRef = useRef({})
  const completedLessonIdsRef = useRef(new Set(readCompletedLessonIds(user?.id)))
  const activeStepRef = useRef({ lessonId: null, stepIndex: -1 })
  const stepAdvanceTimerRef = useRef(null)
  const activeModuleRef = useRef('lessons')
  const [showLessonPanel, setShowLessonPanel] = useState(true)
  const [xp, setXp] = useState(1250)
  const [level, setLevel] = useState(5)

  const { playMove, playCapture, playGameEnd, playNotification, playError } = useAudio()

  const selectLearningModule = useCallback((moduleId) => {
    if (!['lessons', 'coach', 'rules', 'glossary'].includes(moduleId)) return
    activeModuleRef.current = moduleId
    if (moduleId !== 'lessons' && stepAdvanceTimerRef.current !== null) {
      clearTimeout(stepAdvanceTimerRef.current)
      stepAdvanceTimerRef.current = null
    }
    setActiveModule(moduleId)
  }, [])

  useEffect(() => {
    let requestedModule = null
    try {
      requestedModule = sessionStorage.getItem('komaru_learn_module')
      sessionStorage.removeItem('komaru_learn_module')
    } catch {}
    const openModule = (value) => {
      if (['coach', 'rules', 'glossary'].includes(value)) selectLearningModule(value)
    }
    openModule(requestedModule)
    const handleModuleRequest = (event) => {
      try {
        if (sessionStorage.getItem('komaru_learn_module') === event.detail) sessionStorage.removeItem('komaru_learn_module')
      } catch {}
      openModule(event.detail)
    }
    window.addEventListener('komaru:learn-module', handleModuleRequest)
    return () => window.removeEventListener('komaru:learn-module', handleModuleRequest)
  }, [selectLearningModule])

  useEffect(() => () => {
    if (stepAdvanceTimerRef.current !== null) clearTimeout(stepAdvanceTimerRef.current)
  }, [])

  const awardLearningCoins = useCallback((amount, rewardId) => {
    const { wallet, awarded } = awardKomaruCoins(user?.id || 'guest', amount, rewardId, user || {})
    if (awarded) updateUser({ komaruCoins: wallet.balance, shopInventory: wallet.ownedItems })
    return awarded
  }, [user, updateUser])

  const filteredLessons = useMemo(() => {
    if (selectedCategory === 'all') return LESSONS
    return LESSONS.filter(l => l.category === selectedCategory)
  }, [selectedCategory])
  const visibleLessons = useMemo(() => filteredLessons.map(lesson => localizeLesson(lesson, isRussian)), [filteredLessons, isRussian])
  const selectedLessonDisplay = useMemo(() => {
    if (!selectedLesson) return null
    const original = LESSONS.find(lesson => lesson.id === selectedLesson.id) || selectedLesson
    return localizeLesson(original, isRussian)
  }, [selectedLesson, isRussian])

  const markStepCompleted = useCallback((stepKey) => {
    stepCompletedRef.current = { ...stepCompletedRef.current, [stepKey]: true }
    setStepCompleted(previous => ({ ...previous, [stepKey]: true }))
  }, [])

  const selectLesson = useCallback((lesson) => {
    if (activeModuleRef.current !== 'lessons' || !lesson || lesson.locked || !lesson.steps?.length) return
    if (stepAdvanceTimerRef.current !== null) clearTimeout(stepAdvanceTimerRef.current)
    stepAdvanceTimerRef.current = null
    activeStepRef.current = { lessonId: lesson.id, stepIndex: 0 }
    setSelectedLesson(lesson)
    setCurrentStep(0)
    setGame(new Chess(lesson.steps[0].fen))
    setShowLessonPanel(true)
  }, [])

  const recordLessonCompletion = useCallback((lessonId) => {
    const completion = recordPieceLesson(user, lessonId)
    setLessonCompleted(previous => ({ ...previous, [lessonId]: true }))
    completedLessonIdsRef.current.add(lessonId)
    if (!completion.added) return false
    awardLearningCoins(10, `learn:lesson:${lessonId}:v1`)
    const stats = { ...(user?.stats || {}), lessonsCompleted: completion.lessonsCompleted }
    updateUser({ lessonsCompleted: completion.lessonsCompleted, stats })
    return true
  }, [user, updateUser, awardLearningCoins])

  const nextStep = useCallback((expectedStep = null) => {
    if (activeModuleRef.current !== 'lessons' || !selectedLesson) return
    const activeStep = activeStepRef.current
    if (activeStep.lessonId !== selectedLesson.id || activeStep.stepIndex !== currentStep) return
    if (expectedStep && (expectedStep.lessonId !== activeStep.lessonId || expectedStep.stepIndex !== activeStep.stepIndex)) return
    const stepKey = `${selectedLesson.id}-${currentStep}`
    if (!stepCompletedRef.current[stepKey] || completedLessonIdsRef.current.has(selectedLesson.id)) return
    if (stepAdvanceTimerRef.current !== null) clearTimeout(stepAdvanceTimerRef.current)
    stepAdvanceTimerRef.current = null

    const next = currentStep + 1
    if (next < selectedLesson.steps.length) {
      activeStepRef.current = { lessonId: selectedLesson.id, stepIndex: next }
      setCurrentStep(next)
      setGame(new Chess(selectedLesson.steps[next].fen))
    } else if (recordLessonCompletion(selectedLesson.id)) {
      setXp(previous => previous + selectedLesson.xp)
      playGameEnd(true)
      playNotification()
    }
  }, [selectedLesson, currentStep, playGameEnd, playNotification, recordLessonCompletion])

  const prevStep = useCallback(() => {
    if (!selectedLesson || currentStep <= 0) return
    if (stepAdvanceTimerRef.current !== null) clearTimeout(stepAdvanceTimerRef.current)
    stepAdvanceTimerRef.current = null
    const previousStep = currentStep - 1
    activeStepRef.current = { lessonId: selectedLesson.id, stepIndex: previousStep }
    setCurrentStep(previousStep)
    setGame(new Chess(selectedLesson.steps[previousStep].fen))
  }, [currentStep, selectedLesson])

  const handleBoardMove = useCallback((move, fen) => {
    if (activeModuleRef.current !== 'lessons' || !selectedLesson || selectedLesson.locked || !move || !fen) return
    const step = selectedLesson.steps[currentStep]
    const stepKey = `${selectedLesson.id}-${currentStep}`
    const activeStep = activeStepRef.current
    if (!step || activeStep.lessonId !== selectedLesson.id || activeStep.stepIndex !== currentStep) return
    if (completedLessonIdsRef.current.has(selectedLesson.id) || lessonCompleted[selectedLesson.id] || stepCompletedRef.current[stepKey]) return
    if (game.isGameOver() || game.turn() !== 'w' || move.color !== 'w') return

    const validatedMove = validateLessonMoveFromFen(game.fen(), move, fen)
    if (!validatedMove) return
    const { game: nextGame, move: appliedMove } = validatedMove
    if (step.expectedMove) {
      const expectedMove = String(step.expectedMove).trim()
      const moveMatches = appliedMove.to === expectedMove || `${appliedMove.from}${appliedMove.to}` === expectedMove || appliedMove.san === expectedMove || appliedMove.san.startsWith(`${expectedMove}=`)
      if (!moveMatches) {
        playError()
        setGame(new Chess(step.fen))
        return
      }
    }

    setGame(nextGame)
    if (appliedMove.flags.includes('c') || appliedMove.flags.includes('e')) playCapture()
    else playMove()
    if (nextGame.inCheck()) playNotification()
    markStepCompleted(stepKey)

    if (step.expectedMove) {
      const expectedStep = { lessonId: selectedLesson.id, stepIndex: currentStep }
      if (stepAdvanceTimerRef.current !== null) clearTimeout(stepAdvanceTimerRef.current)
      stepAdvanceTimerRef.current = setTimeout(() => {
        const active = activeStepRef.current
        if (active.lessonId === expectedStep.lessonId && active.stepIndex === expectedStep.stepIndex) nextStep(expectedStep)
      }, 500)
    }
  }, [selectedLesson, currentStep, game, lessonCompleted, playMove, playCapture, playNotification, playError, markStepCompleted, nextStep])

  const getLevelProgress = () => {
    const xpForLevel = level * 500
    const xpForNextLevel = (level + 1) * 500
    return ((xp - xpForLevel) / (xpForNextLevel - xpForLevel)) * 100
  }

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6">
      {/* Header with XP */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
            <BookOpen className="w-7 h-7 text-komaru-accent" />
            {isRussian ? 'Обучение' : 'Learn'}
          </h1>
          <p className="text-komaru-textMuted mt-1">{isRussian ? 'Интерактивные уроки и практика шахмат' : 'Interactive lessons to master chess'}</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:block w-48">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-komaru-textMuted">{isRussian ? 'Уровень' : 'Level'} {level}</span>
              <span className="text-komaru-text font-bold">{xp} XP</span>
            </div>
            <div className="h-2 bg-komaru-bg rounded-full overflow-hidden">
              <div className="h-full bg-komaru-accent rounded-full transition-all duration-500" style={{ width: `${getLevelProgress()}%` }} />
            </div>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-komaru-bg border border-komaru-border rounded-lg">
            <Star className="w-4 h-4 text-yellow-400" />
            <span className="text-sm font-medium text-komaru-text">{xp} XP</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-komaru-border bg-komaru-bg px-3 py-1.5" data-testid="learn-wallet-balance">
            <Coins className="h-4 w-4 text-komaru-accent" aria-hidden="true" />
            <span className="text-sm font-medium text-komaru-text">{Number(user?.komaruCoins) || 0} {isRussian ? 'монет' : 'coins'}</span>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-komaru-border bg-komaru-card p-2">
        <div className="flex gap-1 overflow-x-auto scrollbar-thin" role="tablist" aria-label={isRussian ? 'Разделы обучения' : 'Learning modules'} data-testid="learn-module-tabs">
          {[
            { id: 'lessons', label: isRussian ? 'Уроки' : 'Lessons', icon: BookOpen },
            { id: 'coach', label: isRussian ? 'Тренер' : 'Coach', icon: Brain },
            { id: 'rules', label: isRussian ? 'Правила' : 'Rules', icon: Target },
            { id: 'glossary', label: isRussian ? 'Словарь' : 'Glossary', icon: BookOpen },
          ].map(module => (
            <button
              key={module.id}
              aria-selected={activeModule === module.id}
              className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${activeModule === module.id ? 'bg-komaru-accent text-komaru-bg shadow-lg' : 'text-komaru-textMuted hover:bg-komaru-bg hover:text-komaru-text'}`}
              data-testid={`learn-module-${module.id}`}
              onClick={() => selectLearningModule(module.id)}
              role="tab"
              type="button"
            >
              <module.icon className="h-4 w-4" aria-hidden="true" />
              {module.label}
            </button>
          ))}
        </div>
      </div>

      {activeModule === 'coach' && <CoachMode language={language} onReward={awardLearningCoins} />}
      {activeModule === 'rules' && <RulesGuide language={language} onReward={awardLearningCoins} />}
      {activeModule === 'glossary' && <Glossary language={language} onReward={awardLearningCoins} />}

      {activeModule === 'lessons' && <>
      {/* Category Tabs */}
      <div className="card p-2">
        <div className="flex gap-1 overflow-x-auto scrollbar-thin" role="tablist">
          {CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              role="tab"
              aria-selected={selectedCategory === cat.id}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'bg-komaru-accent text-komaru-bg shadow-lg'
                  : 'text-komaru-textMuted hover:text-komaru-text hover:bg-komaru-border'
              }`}
            >
              <cat.icon className="w-4 h-4" />
              <span className="font-medium">{isRussian ? cat.labelRu : cat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Lesson List Sidebar */}
        <div className={`${showLessonPanel ? 'lg:w-72' : 'hidden lg:block'} flex-shrink-0`}>
          <div className="card flex-1 flex flex-col">
            <div className="p-4 border-b border-komaru-border flex items-center justify-between">
              <h3 className="font-semibold text-komaru-text flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-komaru-accent" />
                {isRussian ? 'Уроки' : 'Lessons'}
              </h3>
              <button
                onClick={() => setShowLessonPanel(!showLessonPanel)}
                className="md:hidden p-2 rounded-lg hover:bg-komaru-border transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-2">
              {visibleLessons.map(lesson => (
                <button
                  key={lesson.id}
                  onClick={() => selectLesson(lesson)}
                  disabled={lesson.locked}
                  className={`w-full p-4 rounded-xl border-2 transition-all duration-200 text-left flex items-start gap-3 ${
                    lesson.locked
                      ? 'border-komaru-border bg-komaru-bg/50 opacity-60 cursor-not-allowed'
                      : selectedLesson?.id === lesson.id
                        ? 'border-komaru-accent bg-komaru-accent/10'
                        : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    (lesson.completed || lessonCompleted[lesson.id]) ? 'bg-green-500/20 text-green-400' :
                    lesson.locked ? 'bg-komaru-bg border border-komaru-border text-komaru-textDim' :
                    'bg-komaru-accent/20 text-komaru-accent'
                  }`}>
                    {(lesson.completed || lessonCompleted[lesson.id]) ? (
                      <CheckCircle className="w-5 h-5" />
                    ) : lesson.locked ? (
                      <Lock className="w-5 h-5" />
                    ) : (
                      <BookIcon category={lesson.category} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-medium text-komaru-text truncate">{lesson.title}</h4>
                      {(lesson.completed || lessonCompleted[lesson.id]) && <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />}
                    </div>
                    <p className="text-xs text-komaru-textMuted truncate">{lesson.description}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-komaru-bg border border-komaru-border text-komaru-textDim">
                        {lesson.difficultyLabel}
                      </span>
                      <span className="text-xs text-komaru-accent font-medium flex items-center gap-1">
                        <Star className="w-3 h-3" />
                        +{lesson.xp} XP
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Lesson Content */}
        <div className="flex-1 flex flex-col gap-4">
          {selectedLesson ? (
            <>
              {/* Lesson Header */}
              <div className="card p-4">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className={`w-14 h-14 rounded-xl flex items-center justify-center text-2xl ${
                      (selectedLesson.completed || lessonCompleted[selectedLesson.id]) ? 'bg-green-500/20 text-green-400' : 'bg-komaru-accent/20 text-komaru-accent'
                    }`}>
                      {(selectedLesson.completed || lessonCompleted[selectedLesson.id]) ? <CheckCircle className="w-7 h-7" /> : <BookOpen className="w-7 h-7" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h2 className="text-xl font-bold text-komaru-text">{selectedLessonDisplay.title}</h2>
                        {(selectedLesson.completed || lessonCompleted[selectedLesson.id]) && (
                          <span className="text-xs px-2 py-0.5 bg-green-500/20 text-green-400 rounded-full font-medium">
                            {isRussian ? 'Завершён' : 'Completed'}
                          </span>
                        )}
                      </div>
                      <p className="text-komaru-textMuted">{selectedLessonDisplay.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-komaru-accent flex items-center gap-1">
                      <Star className="w-4 h-4" />
                      +{selectedLesson.xp} XP
                    </span>
                    <div className="flex items-center gap-1">
                      {selectedLessonDisplay.steps.map((_, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            if (stepAdvanceTimerRef.current !== null) clearTimeout(stepAdvanceTimerRef.current)
                            stepAdvanceTimerRef.current = null
                            activeStepRef.current = { lessonId: selectedLesson.id, stepIndex: i }
                            setCurrentStep(i)
                            setGame(new Chess(selectedLesson.steps[i].fen))
                          }}
                          disabled={i > currentStep && !stepCompleted[selectedLesson.id + '-' + (i - 1)]}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-medium transition-all ${
                            i === currentStep
                              ? 'bg-komaru-accent text-komaru-bg'
                              : stepCompleted[selectedLesson.id + '-' + i]
                                ? 'bg-green-500/20 text-green-400'
                                : i < currentStep
                                  ? 'bg-komaru-border text-komaru-textMuted'
                                  : 'bg-komaru-bg text-komaru-textDim'
                          } ${i > currentStep && !stepCompleted[selectedLesson.id + '-' + (i - 1)] ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {stepCompleted[selectedLesson.id + '-' + i] ? <CheckCircle className="w-4 h-4" /> : i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Current Step */}
              <div className="card p-4 pt-6">
                <div className="mb-4 pt-1">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-xs px-2 py-1 leading-4 rounded-full bg-komaru-accent/20 text-komaru-accent font-medium">
                      {isRussian ? 'Шаг' : 'Step'} {currentStep + 1} {isRussian ? 'из' : 'of'} {selectedLesson.steps.length}
                    </span>
                    <h3 className="text-lg font-semibold text-komaru-text">{selectedLessonDisplay.steps[currentStep].title}</h3>
                  </div>
                  <p className="text-komaru-textMuted">{selectedLessonDisplay.steps[currentStep].instruction}</p>
                </div>

                <ChessBoard
                  showEndEffect={false}
                  game={game}
                  onMove={handleBoardMove}
                  onGameEnd={() => {}}
                  orientation="white"
                  flipped={false}
                  showCoords={true}
                  enableSounds={false}
                  timeControl={LEARN_BOARD_TIME_CONTROL}
                  clockRunning={false}
                  showTimerSidebar={false}
                  gameDisabled={activeModule !== 'lessons' || game.isGameOver() || Boolean(lessonCompleted[selectedLesson.id]) || completedLessonIdsRef.current.has(selectedLesson.id) || Boolean(stepCompleted[selectedLesson.id + '-' + currentStep])}
                  highlightSquares={selectedLesson.steps[currentStep].highlightSquares}
                  lastMove={null}
                  check={game.inCheck()}
                />

                <div className="flex items-center justify-between mt-4 pt-4 border-t border-komaru-border">
                  <button
                    onClick={prevStep}
                    disabled={currentStep === 0}
                    className="btn-outline flex items-center gap-2 disabled:opacity-50"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {isRussian ? 'Назад' : 'Previous'}
                  </button>

                  <div className="flex items-center gap-2 text-sm text-komaru-textMuted">
                    {stepCompleted[selectedLesson.id + '-' + currentStep] && (
                      <span className="flex items-center gap-1 text-green-400">
                        <CheckCircle className="w-4 h-4" />
                        {isRussian ? 'Завершён' : 'Completed'}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => nextStep()}
                    disabled={!stepCompleted[selectedLesson.id + '-' + currentStep] || lessonCompleted[selectedLesson.id]}
                    className="btn-primary flex items-center gap-2 disabled:opacity-50"
                  >
                    {isRussian ? 'Далее' : 'Next'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="card flex flex-col items-center justify-center py-16">
              <div className="w-24 h-24 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center mb-6">
                <BookOpen className="w-12 h-12 text-komaru-accent" />
              </div>
              <h3 className="text-2xl font-bold text-komaru-text mb-2">{isRussian ? 'Начните обучение' : 'Start Learning'}</h3>
              <p className="text-komaru-textMuted text-center max-w-md mb-6">
                {isRussian ? 'Выберите урок в списке. В уроках есть правила движения фигур, тактика и стратегия.' : 'Select a lesson from the sidebar to begin. Lessons cover everything from piece movement to advanced strategy.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-4">
                {CATEGORIES.slice(1, 4).map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className="btn-outline flex items-center gap-2"
                  >
                    <cat.icon className="w-4 h-4" />
                    {isRussian ? cat.labelRu : cat.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      </>}
    </div>
  )
}