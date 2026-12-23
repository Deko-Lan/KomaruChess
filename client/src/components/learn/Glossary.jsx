import { useMemo, useState } from 'react'
import { BookOpen, Search, Sparkles, Trophy } from 'lucide-react'
import MiniBoard from './MiniBoard.jsx'
import { isRussianLanguage } from './learningLogic.js'

const INITIAL_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const CATEGORY_LABELS = {
  all: { ru: 'Все темы', en: 'All topics' },
  tactics: { ru: 'Тактика', en: 'Tactics' },
  strategy: { ru: 'Стратегия', en: 'Strategy' },
  phases: { ru: 'Этапы партии', en: 'Game phases' },
  openings: { ru: 'Дебюты', en: 'Openings' },
  tournament: { ru: 'Турнир', en: 'Tournament' },
}

const TERMS = [
  { id: 'fork', category: 'tactics', nameRu: 'Вилка', nameEn: 'Fork', descriptionRu: 'Одна фигура одновременно нападает на две или более цели. Соперник обычно может спасти только одну.', descriptionEn: 'One piece attacks two or more targets at once. The opponent usually cannot save them all.', fen: '8/4k3/5q2/3N4/2B5/8/8/4K3 b - - 0 1', highlights: ['d5', 'e7', 'f6'], exampleRu: 'Конь d5 нападает на короля e7 и ферзя f6.', exampleEn: 'The knight on d5 attacks the king on e7 and the queen on f6.' },
  { id: 'pin', category: 'tactics', nameRu: 'Связка', nameEn: 'Pin', descriptionRu: 'Фигура не может безопасно уйти с линии атаки, потому что за ней стоит более ценная цель, часто король.', descriptionEn: 'A piece cannot safely leave an attack line because a more valuable target, often the king, stands behind it.', fen: '4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', highlights: ['b5', 'c6', 'e8'], exampleRu: 'Слон b5 связал коня c6 с королём e8.', exampleEn: 'The bishop on b5 pins the knight on c6 to the king on e8.' },
  { id: 'skewer', category: 'tactics', nameRu: 'Связка с нападением на ценную фигуру', nameEn: 'Skewer', descriptionRu: 'Линейная атака сначала вынуждает более ценную фигуру уйти, а затем открывает менее ценную цель позади неё.', descriptionEn: 'A line attack forces a more valuable piece to move first, exposing a less valuable target behind it.', fen: '4q3/8/8/4k3/8/8/8/4R1K1 b - - 0 1', highlights: ['e1', 'e5', 'e8'], exampleRu: 'Ладья e1 шахует короля e5; после ухода короля ладья может взять ферзя e8.', exampleEn: 'The rook on e1 checks the king on e5; after the king moves, the rook can take the queen on e8.' },
  { id: 'double-check', category: 'tactics', nameRu: 'Двойной шах', nameEn: 'Double check', descriptionRu: 'Королю одновременно шахуют две фигуры. От двойного шаха обычно можно защититься только ходом короля.', descriptionEn: 'Two pieces give check at the same time. A king move is normally the only way to escape a double check.', fen: '4k3/8/8/1B6/8/8/8/4R1K1 b - - 0 1', highlights: ['b5', 'e1', 'e8'], exampleRu: 'Слон b5 и ладья e1 одновременно атакуют короля e8.', exampleEn: 'The bishop on b5 and rook on e1 both attack the king on e8.' },
  { id: 'deflection', category: 'tactics', nameRu: 'Отвлечение защитника', nameEn: 'Deflection', descriptionRu: 'Тактический ход заставляет фигуру-защитника покинуть важное поле или линию.', descriptionEn: 'A tactical move forces a defending piece away from an important square or line.', fen: '4r1k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', highlights: ['e1', 'e8', 'g8'], exampleRu: 'Отмеченные ладьи показывают линию защиты: ищите шах или размен, который отвлечёт защитника.', exampleEn: 'The marked rooks show a defended line: look for a check or exchange that pulls the defender away.' },
  { id: 'decoy', category: 'tactics', nameRu: 'Приманка', nameEn: 'Decoy', descriptionRu: 'Жертва или угроза заманивает фигуру соперника на поле, где она становится уязвимой.', descriptionEn: 'A sacrifice or threat lures an enemy piece onto a square where it becomes vulnerable.', fen: '6k1/5ppp/8/8/8/8/5PPP/6KQ w - - 0 1', highlights: ['h1', 'g8', 'g7'], exampleRu: 'Ищите ход, который заманит защитника с его удобного поля к королю или к другой цели.', exampleEn: 'Look for a move that lures a defender away from a useful square and toward the king or another target.' },
  { id: 'zugzwang', category: 'strategy', nameRu: 'Цугцванг', nameEn: 'Zugzwang', descriptionRu: 'Сторона должна ходить, но любой легальный ход ухудшает её позицию.', descriptionEn: 'A player must move, but every legal move makes their position worse.', fen: '4k3/8/4K3/4P3/8/8/8/8 b - - 0 1', highlights: ['e8', 'e6', 'e5'], exampleRu: 'В окончаниях с королями важно, кому предстоит ход: уступка ключевого поля может решить партию.', exampleEn: 'In king-and-pawn endings, whose turn it is matters: giving up a key square can decide the game.' },
  { id: 'smothered-mate', category: 'tactics', nameRu: 'Удушающий мат', nameEn: 'Smothered mate', descriptionRu: 'Конь ставит мат королю, которому некуда уйти из-за собственных фигур.', descriptionEn: 'A knight checkmates a king that has no escape squares because its own pieces block them.', fen: '6rk/6pp/7N/8/8/8/8/K7 w - - 0 1', highlights: ['h6', 'f7', 'g8', 'g7', 'h7'], exampleRu: 'Ход конём h6–f7 даёт мат королю h8, окружённому своими фигурами.', exampleEn: 'The knight can move from h6 to f7 to mate the king on h8, boxed in by its own pieces.' },
  { id: 'outpost', category: 'strategy', nameRu: 'Форпост', nameEn: 'Outpost', descriptionRu: 'Защищённое поле на территории соперника, где фигуру трудно прогнать пешками.', descriptionEn: 'A protected square on the opponent’s side where pawns cannot easily drive a piece away.', fen: '4k3/8/8/4N3/3P4/8/8/4K3 w - - 0 1', highlights: ['d4', 'e5'], exampleRu: 'Пешка d4 поддерживает коня e5, который занимает форпост.', exampleEn: 'The pawn on d4 supports the knight on e5, which occupies an outpost.' },
  { id: 'open-file', category: 'strategy', nameRu: 'Открытая вертикаль', nameEn: 'Open file', descriptionRu: 'Вертикаль без пешек, по которой ладьи и ферзи могут быстро проникать к цели.', descriptionEn: 'A file with no pawns, where rooks and queens can quickly reach targets.', fen: '4r1k1/8/8/8/8/8/8/4R1K1 w - - 0 1', highlights: ['e1', 'e8'], exampleRu: 'Белая и чёрная ладьи стоят на открытой вертикали e.', exampleEn: 'The white and black rooks contest the open e-file.' },
  { id: 'fianchetto', category: 'strategy', nameRu: 'Фианкетто', nameEn: 'Fianchetto', descriptionRu: 'Развитие слона на длинную диагональ после продвижения пешки b- или g-файла.', descriptionEn: 'Developing a bishop onto a long diagonal after moving the b- or g-pawn one square.', fen: '4k3/8/8/8/8/6P1/5PBP/4K3 w - - 0 1', highlights: ['g2', 'g3', 'a8'], exampleRu: 'Пешка g3 освобождает поле g2 для слона, который смотрит по длинной диагонали.', exampleEn: 'The pawn on g3 clears g2 for a bishop aimed along a long diagonal.' },
  { id: 'isolated-pawn', category: 'strategy', nameRu: 'Изолированная пешка', nameEn: 'Isolated pawn', descriptionRu: 'Пешка, у которой нет пешек того же цвета на соседних вертикалях для поддержки.', descriptionEn: 'A pawn with no friendly pawns on neighboring files to support it.', fen: '4k3/8/8/8/3P4/8/8/4K3 w - - 0 1', highlights: ['d4'], exampleRu: 'Пешка d4 изолирована: на вертикалях c и e нет белых пешек.', exampleEn: 'The pawn on d4 is isolated: there are no white pawns on the c- or e-file.' },
  { id: 'middlegame', category: 'phases', nameRu: 'Миттельшпиль', nameEn: 'Middlegame', descriptionRu: 'Средняя стадия партии после дебюта, когда фигуры уже развиты и важны планы, тактика и безопасность короля.', descriptionEn: 'The phase after the opening, when pieces are developed and plans, tactics, and king safety matter.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 4 3', highlights: ['c4', 'f3', 'c6', 'e5'], exampleRu: 'Фигуры обеих сторон развиты, поэтому можно строить план и искать тактические возможности.', exampleEn: 'Both sides have developed pieces, so it is time to build a plan and look for tactics.' },
  { id: 'endgame', category: 'phases', nameRu: 'Эндшпиль', nameEn: 'Endgame', descriptionRu: 'Финальная стадия партии с малым числом фигур; король становится активной фигурой.', descriptionEn: 'The final phase with few pieces, when the king becomes an active piece.', fen: '8/8/4k3/4p3/4P3/4K3/8/8 w - - 0 1', highlights: ['e3', 'e4', 'e5', 'e6'], exampleRu: 'Короли и пешки показывают типичное пешечное окончание.', exampleEn: 'The kings and pawns show a typical pawn endgame.' },
  { id: 'openings', category: 'openings', nameRu: 'Дебюты', nameEn: 'Openings', descriptionRu: 'Начало партии: боритесь за центр, развивайте фигуры и заботьтесь о безопасности короля.', descriptionEn: 'The start of a game: contest the center, develop pieces, and protect the king.', fen: INITIAL_POSITION, highlights: ['d4', 'e4', 'd5', 'e5'], exampleRu: 'Начальная позиция: первые ходы обычно влияют на центр и развитие.', exampleEn: 'The starting position: the first moves usually shape central control and development.' },
  { id: 'time-control', category: 'tournament', nameRu: 'Контроль времени', nameEn: 'Time control', descriptionRu: 'Общий лимит времени на партию или каждому игроку; например, 10 минут на сторону.', descriptionEn: 'The total time for a game or for each player, such as 10 minutes per side.', fen: INITIAL_POSITION, highlights: ['e1', 'e8'], exampleRu: 'Перед партией проверьте время на часах и правила добавления секунд.', exampleEn: 'Before a game, check the clock setting and whether seconds are added.' },
  { id: 'increment', category: 'tournament', nameRu: 'Добавление времени', nameEn: 'Increment', descriptionRu: 'Секунды, которые добавляются к часам после каждого сделанного хода.', descriptionEn: 'Seconds added to a player’s clock after each move.', fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', highlights: ['e2', 'e4'], exampleRu: 'Например, «5+3» означает пять минут и три секунды добавления за ход.', exampleEn: 'For example, “5+3” means five minutes plus three seconds added per move.' },
  { id: 'flag-fall', category: 'tournament', nameRu: 'Просрочка времени', nameEn: 'Flag fall', descriptionRu: 'Игрок проигрывает по времени, когда его часы доходят до нуля, если правила не предусматривают ничью из-за невозможности мата.', descriptionEn: 'A player loses on time when their clock reaches zero, unless the position is drawn because checkmate is impossible.', fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', highlights: ['e1', 'e8'], exampleRu: 'Следите за часами так же внимательно, как за угрозами на доске.', exampleEn: 'Watch the clock as carefully as the threats on the board.' },
  { id: 'swiss-system', category: 'tournament', nameRu: 'Швейцарская система', nameEn: 'Swiss system', descriptionRu: 'Формат турнира, где игроки с близким текущим результатом встречаются в каждом туре; выбывания после поражения нет.', descriptionEn: 'A tournament format that pairs players with similar scores each round; a loss does not eliminate a player.', fen: INITIAL_POSITION, highlights: ['a1', 'h8'], exampleRu: 'В каждом туре соперник определяется по таблице результатов.', exampleEn: 'Each round pairs opponents using the current standings.' },
  { id: 'bye', category: 'tournament', nameRu: 'Бай', nameEn: 'Bye', descriptionRu: 'Пропуск тура без партии; в некоторых турнирах за него начисляют заранее оговорённые очки.', descriptionEn: 'A round with no game; some tournaments award a preset number of points for it.', fen: INITIAL_POSITION, highlights: ['e1', 'e8'], exampleRu: 'Уточните в регламенте, сколько очков даёт бай.', exampleEn: 'Check the event rules to see how many points a bye earns.' },
  { id: 'touch-move', category: 'tournament', nameRu: 'Тронул — ходи', nameEn: 'Touch-move', descriptionRu: 'В классических правилах игрок, намеренно коснувшийся своей фигуры, обязан ею походить, если есть легальный ход.', descriptionEn: 'Under standard over-the-board rules, deliberately touching your piece means you must move it if a legal move exists.', fen: INITIAL_POSITION, highlights: ['e2', 'e4'], exampleRu: 'Сначала обдумайте ход, затем касайтесь фигуры.', exampleEn: 'Choose your move before touching a piece.' },
  { id: 'arbiter', category: 'tournament', nameRu: 'Арбитр', nameEn: 'Arbiter', descriptionRu: 'Официальное лицо, которое следит за соблюдением правил и разрешает спорные ситуации в турнире.', descriptionEn: 'An official who ensures the rules are followed and resolves disputes during a tournament.', fen: INITIAL_POSITION, highlights: ['e1', 'e8'], exampleRu: 'При неясной ситуации остановите часы и обратитесь к арбитру.', exampleEn: 'If a situation is unclear, stop the clock and ask the arbiter.' },
]

const COPY = {
  ru: {
    title: 'Шахматный словарь', subtitle: 'Ищите термины и изучайте позицию на мини-доске.', search: 'Поиск термина или объяснения', examples: 'Мини-доска', example: 'Пример', terms: 'Найдено терминов', progress: 'Изучено терминов', reward: 'Награда за знакомство с 5 терминами', claim: 'Забрать 20 монет', claimed: 'Награда уже получена', empty: 'По вашему запросу ничего не найдено.', choose: 'Выберите термин, чтобы открыть объяснение и пример.',
  },
  en: {
    title: 'Chess glossary', subtitle: 'Search for a term and study its position on a mini-board.', search: 'Search terms or explanations', examples: 'Mini-board', example: 'Example', terms: 'Terms found', progress: 'Terms explored', reward: 'Reward for exploring 5 terms', claim: 'Claim 20 coins', claimed: 'Reward already claimed', empty: 'No terms match your search.', choose: 'Choose a term to open its explanation and example.',
  },
}

export default function Glossary({ language = 'ru', onReward }) {
  const isRu = isRussianLanguage(language)
  const copy = isRu ? COPY.ru : COPY.en
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [visited, setVisited] = useState(() => new Set())
  const [rewardClaimed, setRewardClaimed] = useState(false)
  const [rewardNotice, setRewardNotice] = useState('')

  const visibleTerms = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return TERMS.filter(term => {
      if (category !== 'all' && term.category !== category) return false
      if (!normalizedQuery) return true
      return [term.nameRu, term.nameEn, term.descriptionRu, term.descriptionEn, term.exampleRu, term.exampleEn]
        .some(value => value.toLocaleLowerCase().includes(normalizedQuery))
    })
  }, [category, query])
  const selectedTerm = visibleTerms.find(term => term.id === selectedId) || visibleTerms[0] || null

  const selectTerm = (term) => {
    setSelectedId(term.id)
    setVisited(previous => {
      const next = new Set(previous)
      next.add(term.id)
      return next
    })
  }

  const claimReward = () => {
    const awarded = onReward?.(20, 'learn:module:glossary:v1')
    setRewardClaimed(true)
    setRewardNotice(awarded ? (isRu ? 'Вы получили 20 монет.' : 'You earned 20 coins.') : copy.claimed)
  }

  return (
    <section className="space-y-4" data-testid="learn-glossary">
      <header className="rounded-2xl border border-komaru-border bg-komaru-card p-5">
        <div className="flex items-start gap-3">
          <BookOpen className="mt-1 h-6 w-6 shrink-0 text-komaru-accent" aria-hidden="true" />
          <div>
            <h2 className="text-xl font-bold text-komaru-text">{copy.title}</h2>
            <p className="mt-1 text-sm text-komaru-textMuted">{copy.subtitle}</p>
          </div>
        </div>
      </header>

      <div className="rounded-2xl border border-komaru-border bg-komaru-card p-4">
        <label className="relative block">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-komaru-textMuted" aria-hidden="true" />
          <input
            className="input-field pl-10"
            data-testid="glossary-search"
            onChange={event => setQuery(event.target.value)}
            placeholder={copy.search}
            type="search"
            value={query}
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2" aria-label={isRu ? 'Категории словаря' : 'Glossary categories'}>
          {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={category === id}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${category === id ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent' : 'border-komaru-border text-komaru-textMuted hover:border-komaru-accent/60 hover:text-komaru-text'}`}
              onClick={() => setCategory(id)}
              type="button"
            >
              {isRu ? label.ru : label.en}
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-2 border-t border-komaru-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-komaru-textMuted" data-testid="glossary-progress">
            <Sparkles className="mr-1 inline h-4 w-4 text-komaru-accent" aria-hidden="true" />
            {copy.progress}: {Math.min(visited.size, 5)}/5 · {copy.terms}: {visibleTerms.length}
          </p>
          <div className="flex items-center gap-2">
            {rewardNotice && <span className="text-xs text-komaru-textMuted" role="status">{rewardNotice}</span>}
            <button
              className="btn-primary inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="glossary-claim-reward"
              disabled={visited.size < 5 || rewardClaimed}
              onClick={claimReward}
              type="button"
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              {rewardClaimed ? copy.claimed : copy.claim}
            </button>
          </div>
        </div>
      </div>

      {visibleTerms.length === 0 ? (
        <div className="rounded-2xl border border-komaru-border bg-komaru-card p-8 text-center text-komaru-textMuted" role="status">{copy.empty}</div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(15rem,0.85fr)_minmax(0,1.5fr)]">
          <nav className="max-h-[34rem] space-y-2 overflow-y-auto rounded-2xl border border-komaru-border bg-komaru-card p-3 scrollbar-thin" aria-label={isRu ? 'Термины' : 'Terms'}>
            {visibleTerms.map(term => {
              const active = selectedTerm?.id === term.id
              return (
                <button
                  key={term.id}
                  aria-pressed={active}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${active ? 'border-komaru-accent bg-komaru-accent/10' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/60'}`}
                  data-testid={`glossary-term-${term.id}`}
                  onClick={() => selectTerm(term)}
                  type="button"
                >
                  <span className="block font-semibold text-komaru-text">{isRu ? term.nameRu : term.nameEn}</span>
                  <span className="mt-1 block text-xs text-komaru-textMuted">{isRu ? CATEGORY_LABELS[term.category].ru : CATEGORY_LABELS[term.category].en}</span>
                </button>
              )
            })}
          </nav>

          {selectedTerm ? (
            <article className="rounded-2xl border border-komaru-border bg-komaru-card p-4 sm:p-5" data-testid="glossary-detail">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wide text-komaru-accent">{isRu ? CATEGORY_LABELS[selectedTerm.category].ru : CATEGORY_LABELS[selectedTerm.category].en}</span>
                  <h3 className="mt-1 text-xl font-bold text-komaru-text">{isRu ? selectedTerm.nameRu : selectedTerm.nameEn}</h3>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-komaru-textMuted">{isRu ? selectedTerm.descriptionRu : selectedTerm.descriptionEn}</p>
                </div>
                {visited.has(selectedTerm.id) && <span className="rounded-full border border-komaru-accent/40 bg-komaru-accent/10 px-2.5 py-1 text-xs text-komaru-accent">{isRu ? 'Изучено' : 'Explored'}</span>}
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <MiniBoard fen={selectedTerm.fen} highlights={selectedTerm.highlights} label={`${isRu ? selectedTerm.nameRu : selectedTerm.nameEn}: ${isRu ? selectedTerm.exampleRu : selectedTerm.exampleEn}`} />
                <div className="min-w-0 rounded-xl border border-komaru-border bg-komaru-bg p-4">
                  <h4 className="text-sm font-semibold text-komaru-text">{copy.example}</h4>
                  <p className="mt-2 text-sm leading-6 text-komaru-textMuted">{isRu ? selectedTerm.exampleRu : selectedTerm.exampleEn}</p>
                </div>
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-komaru-border bg-komaru-card p-8 text-center text-komaru-textMuted">{copy.choose}</div>
          )}
        </div>
      )}
    </section>
  )
}
