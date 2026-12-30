import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Book, BookOpen, Bot, Boxes, Clock, Eye, Gift, Grid2x2, Palette, Scale, ShoppingBag,
  Sparkles, Swords, Target, Trophy, Users, Wand2, X, Check, RotateCcw,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']

function randomSquare(except = '') {
  let square = ''
  do {
    square = `${FILES[Math.floor(Math.random() * 8)]}${RANKS[Math.floor(Math.random() * 8)]}`
  } while (square === except)
  return square
}

function BoardVision({ lang }) {
  const isRu = lang === 'ru'
  const storageKey = 'komaru_board_vision_record'
  const [record, setRecord] = useState(() => {
    const value = Number(localStorage.getItem(storageKey))
    return Number.isFinite(value) ? value : 0
  })
  const [phase, setPhase] = useState('idle') // idle | playing | over
  const [timeLeft, setTimeLeft] = useState(30)
  const [target, setTarget] = useState('')
  const [score, setScore] = useState(0)
  const [mistakes, setMistakes] = useState(0)
  const [lastResult, setLastResult] = useState(null)

  useEffect(() => {
    if (phase !== 'playing') return undefined
    const timer = setInterval(() => setTimeLeft(previous => Math.max(0, previous - 1)), 1000)
    return () => clearInterval(timer)
  }, [phase])

  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0) {
      setPhase('over')
      setRecord(previous => {
        if (score > previous) {
          try { localStorage.setItem(storageKey, String(score)) } catch {}
          return score
        }
        return previous
      })
    }
  }, [phase, timeLeft, score])

  const start = () => {
    setPhase('playing')
    setTimeLeft(30)
    setScore(0)
    setMistakes(0)
    setLastResult(null)
    setTarget(randomSquare())
  }

  const pickSquare = (square) => {
    if (phase !== 'playing') return
    if (square === target) {
      setScore(previous => previous + 1)
      setLastResult({ ok: true, square })
      setTarget(randomSquare(square))
    } else {
      setMistakes(previous => previous + 1)
      setLastResult({ ok: false, square })
    }
  }

  const newRecord = phase === 'over' && score > 0 && score >= record

  return (
    <div data-testid="board-vision" className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-komaru-text"><Eye className="h-4 w-4 text-komaru-accent" />{isRu ? 'Видение доски' : 'Board Vision'}</h3>
          <p className="text-xs text-komaru-textMuted">{isRu ? 'Найдите названную клетку за 30 секунд' : 'Find the named square in 30 seconds'}</p>
        </div>
        <span className="rounded-full bg-komaru-bg px-3 py-1 text-xs font-semibold text-komaru-textMuted">{isRu ? 'Рекорд' : 'Record'}: <span className="text-komaru-accent">{record}</span></span>
      </div>

      {phase === 'idle' && (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <Target className="h-10 w-10 text-komaru-accent" />
          <p className="text-sm text-komaru-textMuted">{isRu ? 'Тренируйте мгновенное распознавание координат.' : 'Train instant coordinate recognition.'}</p>
          <button type="button" onClick={start} className="btn-primary inline-flex items-center gap-2"><Clock className="h-4 w-4" />{isRu ? 'Начать забег' : 'Start run'}</button>
        </div>
      )}

      {(phase === 'playing' || phase === 'over') && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="rounded-lg bg-komaru-bg px-3 py-1.5 font-medium text-komaru-text">{isRu ? 'Осталось' : 'Time'}: <b className={timeLeft <= 10 ? 'text-red-400' : 'text-komaru-accent'}>{timeLeft}s</b></span>
            <span className="rounded-lg bg-komaru-bg px-3 py-1.5 font-medium text-komaru-text">{isRu ? 'Счёт' : 'Score'}: <b className="text-komaru-accent">{score}</b></span>
            <span className="rounded-lg bg-komaru-bg px-3 py-1.5 font-medium text-komaru-text">{isRu ? 'Ошибки' : 'Misses'}: <b className="text-red-400">{mistakes}</b></span>
          </div>

          {phase === 'playing' && (
            <p data-testid="board-vision-target" className="text-center text-2xl font-extrabold tracking-wide text-komaru-text">
              {isRu ? 'Найдите' : 'Find'} <span className="text-komaru-accent">{target}</span>
            </p>
          )}

          {phase === 'over' && (
            <div className="rounded-xl border border-komaru-accent/40 bg-komaru-accent/10 px-4 py-3 text-center">
              <p className="font-semibold text-komaru-text">{isRu ? `Результат: ${score} из ${score + mistakes}` : `Result: ${score} of ${score + mistakes}`}</p>
              {newRecord && <p className="mt-1 text-sm font-bold text-komaru-accent">{isRu ? 'Новый рекорд!' : 'New record!'}</p>}
            </div>
          )}

          <div className="mx-auto grid aspect-square w-full max-w-sm grid-cols-8 overflow-hidden rounded-xl border border-komaru-border">
            {RANKS.flatMap((rank, row) => FILES.map((file, col) => {
              const square = `${file}${rank}`
              const dark = (row + col) % 2 === 1
              const picked = lastResult?.square === square
              return (
                <button
                  key={square}
                  type="button"
                  data-testid={`board-vision-${square}`}
                  disabled={phase !== 'playing'}
                  onClick={() => pickSquare(square)}
                  className="relative flex aspect-square items-center justify-center text-[10px] font-bold transition-colors"
                  style={{ backgroundColor: dark ? 'var(--komaru-board-dark, #0284C7)' : 'var(--komaru-board-light, #E0F2FE)' }}
                >
                  {picked && (
                    <span className={`absolute inset-0 flex items-center justify-center ${lastResult.ok ? 'bg-green-500/60' : 'bg-red-500/60'}`}>
                      {lastResult.ok ? <Check className="h-4 w-4 text-white" /> : <X className="h-4 w-4 text-white" />}
                    </span>
                  )}
                  {col === 0 && <span className="absolute left-0.5 top-0.5 opacity-60 text-slate-900 dark:text-white">{rank}</span>}
                  {row === 7 && <span className="absolute bottom-0.5 right-0.5 opacity-60 text-slate-900 dark:text-white">{file}</span>}
                </button>
              )
            }))}
          </div>

          {phase === 'over' && (
            <button type="button" onClick={start} className="btn-primary mx-auto flex items-center gap-2"><RotateCcw className="h-4 w-4" />{isRu ? 'Ещё раз' : 'Again'}</button>
          )}
        </div>
      )}
    </div>
  )
}

export default function OtherHub({ onNavigate, user }) {
  const { language } = useAuth()
  const lang = language || 'ru'
  const isRu = lang === 'ru'
  const [openTool, setOpenTool] = useState(null)
  const [showVision, setShowVision] = useState(false)

  const cards = useMemo(() => [
    { id: 'board-vision', title: isRu ? 'Видение доски' : 'Board Vision', subtitle: isRu ? '30 секунд · рекорд' : '30 sec · record', icon: Eye, bg: 'from-emerald-500/25 to-emerald-700/10', action: () => setShowVision(true) },
    { id: 'collections', title: isRu ? 'Коллекции' : 'Collections', subtitle: isRu ? 'Открытые наборы и награды' : 'Unlocked sets & awards', icon: Boxes, bg: 'from-sky-500/25 to-sky-700/10', action: () => onNavigate?.('profile') },
    { id: 'gm-games', title: isRu ? 'Партии гроссмейстеров' : 'GM games', subtitle: isRu ? 'Классика для разбора' : 'Classics to study', icon: CrownIcon, bg: 'from-amber-500/25 to-amber-700/10', action: () => setOpenTool('gm-games') },
    { id: 'glossary', title: isRu ? 'Шахматный словарь' : 'Chess glossary', subtitle: isRu ? 'Термины простыми словами' : 'Terms explained simply', icon: BookOpen, bg: 'from-violet-500/25 to-violet-700/10', action: () => { try { sessionStorage.setItem('komaru_learn_module', 'glossary') } catch {}; onNavigate?.('learn'); window.dispatchEvent(new CustomEvent('komaru:learn-module', { detail: 'glossary' })) } },
    { id: 'rules', title: isRu ? 'Правила' : 'Rules', subtitle: isRu ? 'Все правила и особые ходы' : 'All rules and special moves', icon: Book, bg: 'from-rose-500/25 to-rose-700/10', action: () => { try { sessionStorage.setItem('komaru_learn_module', 'rules') } catch {}; onNavigate?.('learn'); window.dispatchEvent(new CustomEvent('komaru:learn-module', { detail: 'rules' })) } },
    { id: 'solo', title: isRu ? 'Одиночные шахматы' : 'Solo chess', subtitle: isRu ? 'Расставляйте фигуры сами' : 'Arrange pieces yourself', icon: Grid2x2, bg: 'from-cyan-500/25 to-cyan-700/10', action: () => { try { sessionStorage.setItem('komaru_puzzles_mode', 'solo') } catch {}; onNavigate?.('puzzles') } },
    { id: 'consultation', title: isRu ? 'Консультационные шахматы' : 'Consultation chess', subtitle: 'СКОРО', soon: true, icon: Users, bg: 'from-indigo-500/25 to-indigo-700/10', action: () => setOpenTool('soon') },
    { id: 'engine-battle', title: isRu ? 'Битва движков' : 'Engine battle', subtitle: isRu ? 'Бот против бота' : 'Bot vs bot', icon: Bot, bg: 'from-orange-500/25 to-orange-700/10', action: () => { try { sessionStorage.setItem('komaru_bot_mode', 'classic') } catch {}; onNavigate?.('bots') } },
    { id: 'shop', title: isRu ? 'Магазин' : 'Shop', subtitle: isRu ? 'Косметика и монеты' : 'Cosmetics and coins', icon: ShoppingBag, bg: 'from-yellow-500/25 to-yellow-700/10', action: () => onNavigate?.('shop') },
    { id: 'customize', title: isRu ? 'Персонализация' : 'Customization', subtitle: isRu ? 'Доска, фигуры, звуки' : 'Board, pieces, sounds', icon: Palette, bg: 'from-fuchsia-500/25 to-fuchsia-700/10', action: () => onNavigate?.('settings') },
    { id: 'gift', title: isRu ? 'Сделать подарок' : 'Send a gift', subtitle: isRu ? 'Подарите монеты другу' : 'Gift coins to a friend', icon: Gift, bg: 'from-pink-500/25 to-pink-700/10', action: () => setOpenTool('gift') },
    { id: 'year-review', title: isRu ? 'Итоги года' : 'Year in review', subtitle: isRu ? 'Ваша шахматная статистика' : 'Your chess stats', icon: Sparkles, bg: 'from-teal-500/25 to-teal-700/10', action: () => onNavigate?.('profile') },
  ], [isRu, onNavigate])

  return (
    <div data-testid="other-hub" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-komaru-text">••• {isRu ? 'Другое' : 'More'}</h1>
          <p className="mt-1 text-sm text-komaru-textMuted">{isRu ? 'Инструменты, тренировки и развлечения KomaruChess' : 'Tools, training and fun on KomaruChess'}</p>
        </div>
        <button type="button" onClick={() => onNavigate?.('play')} className="btn-outline inline-flex items-center gap-2 text-sm"><Swords className="h-4 w-4" />{isRu ? 'К игре' : 'Play'}</button>
      </header>

      {showVision && (
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-2 flex justify-end">
            <button type="button" onClick={() => setShowVision(false)} className="btn-ghost inline-flex items-center gap-1 text-xs"><X className="h-3.5 w-3.5" />{isRu ? 'Закрыть' : 'Close'}</button>
          </div>
          <BoardVision lang={lang} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cards.map(card => {
          const Icon = card.icon
          return (
            <button
              key={card.id}
              type="button"
              data-testid={`other-card-${card.id}`}
              onClick={card.action}
              className={`group relative flex min-h-[8.5rem] flex-col justify-between overflow-hidden rounded-2xl border border-komaru-border bg-gradient-to-br ${card.bg} p-4 text-left transition-transform duration-200 hover:-translate-y-1 hover:border-komaru-accent/50`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-komaru-text"><Icon className="h-5 w-5" /></span>
              <span className="mt-4 block">
                <span className="flex items-center gap-2 text-sm font-bold leading-tight text-komaru-text">{card.title}{card.soon && <span className="rounded-full bg-black/30 px-2 py-0.5 text-[9px] font-semibold uppercase text-komaru-textMuted">{isRu ? 'скоро' : 'soon'}</span>}</span>
                <span className="mt-1 block text-xs text-komaru-textMuted">{card.subtitle}</span>
              </span>
            </button>
          )
        })}
      </div>

      {openTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setOpenTool(null)}>
          <div className="modal-overlay w-full max-w-md rounded-2xl p-6" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-komaru-text">{openTool === 'gift' ? (isRu ? 'Сделать подарок' : 'Send a gift') : openTool === 'gm-games' ? (isRu ? 'Партии гроссмейстеров' : 'GM games') : (isRu ? 'Скоро' : 'Coming soon')}</h2>
              <button type="button" onClick={() => setOpenTool(null)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
            </div>
            {openTool === 'gm-games' ? (
              <div className="space-y-2 text-sm text-komaru-textMuted">
                <p>{isRu ? 'Легендарные партии для самостоятельного разбора. Откройте анализ и загрузите PGN.' : 'Legendary games for study. Open Analysis and load a PGN.'}</p>
                <ul className="space-y-1 rounded-xl bg-komaru-bg p-3 font-mono text-xs text-komaru-text">
                  <li>Морфи — Герцог Карл, Париж 1858 («Опера»)</li>
                  <li>Фишер — Спасский, Рейкьявик 1972, 6-я партия</li>
                  <li>Каспаров — Топалов, Вейк-ан-Зее 1999</li>
                  <li>Карлсен — Карякин, Нью-Йорк 2016, тай-брейк</li>
                </ul>
                <button type="button" onClick={() => { setOpenTool(null); onNavigate?.('analysis') }} className="btn-primary mt-2 w-full">{isRu ? 'Открыть анализ' : 'Open analysis'}</button>
              </div>
            ) : openTool === 'gift' ? (
              <div className="space-y-3 text-sm text-komaru-textMuted">
                <p>{isRu ? 'Подарки доступны через магазин: выберите косметику или монеты и отправьте другу.' : 'Gifts are available through the shop: pick cosmetics or coins and send them to a friend.'}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setOpenTool(null); onNavigate?.('shop') }} className="btn-primary flex-1">{isRu ? 'В магазин' : 'Open shop'}</button>
                  <button type="button" onClick={() => { setOpenTool(null); onNavigate?.('friends') }} className="btn-outline flex-1">{isRu ? 'К друзьям' : 'Friends'}</button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-komaru-textMuted">
                <p>{isRu ? 'Этот раздел появится в одном из следующих обновлений. А пока попробуйте «Видение доски» или партии гроссмейстеров.' : 'This section is coming in a future update. Meanwhile try Board Vision or GM games.'}</p>
                <button type="button" onClick={() => setOpenTool(null)} className="btn-primary w-full">{isRu ? 'Понятно' : 'Got it'}</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CrownIcon(props) {
  return <Trophy {...props} />
}
