// Chess utility functions for board rendering and game logic
import { Chess } from 'chess.js'

// Patch chess.js 1.0.0 prototype for backward compatibility with pre-1.0 call sites
if (Chess && Chess.prototype) {
  if (!Chess.prototype.inCheckmate) Chess.prototype.inCheckmate = function() { return this.isCheckmate(); };
  if (!Chess.prototype.inDraw) Chess.prototype.inDraw = function() { return this.isDraw(); };
  if (!Chess.prototype.inStalemate) Chess.prototype.inStalemate = function() { return this.isStalemate(); };
  if (!Chess.prototype.inThreefoldRepetition) Chess.prototype.inThreefoldRepetition = function() { return this.isThreefoldRepetition(); };
  if (!Chess.prototype.game_over) Chess.prototype.game_over = function() { return this.isGameOver(); };
}

export const SQUARE_SIZE = 60
export const BOARD_SIZE = SQUARE_SIZE * 8

export const COLORS = {
  lightSquare: '#E0F2FE',
  darkSquare: '#0284C7',
  // selectedSquare removed - no solid fill on selected square (Lichess style uses only outline/glow)
  legalEmpty: '#00B4D8',
  legalOccupied: '#00B4D8',
  lastMove: 'rgba(56, 189, 248, 0.24)',
  check: '#FCA5A5',
  evalBarWhite: '#FFFFFF',
  evalBarBlack: '#0B0D10',
  evalBarNeutral: '#00B4D8',
}

export const PIECE_SYMBOLS = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
}

export const PIECE_SVG = {
  // White pieces: white fill (#FFFFFF), dark blue stroke (#0F172A, strokeWidth="1.6")
  wK: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 4.5 C22.5 3.1 23.6 2 25 2 C26.4 2 27.5 3.1 27.5 4.5 L27.5 9 L32.5 9 C33.9 9 35 10.1 35 11.5 L35 16.5 C35 17.9 33.9 19 32.5 19 L12.5 19 C11.1 19 10 17.9 10 16.5 L10 11.5 C10 10.1 11.1 9 12.5 9 L17.5 9 L17.5 4.5 C17.5 3.1 18.6 2 20 2 C21.4 2 22.5 3.1 22.5 4.5 Z M15 19 L14 26 L16 26 L15 19 Z M18 19 L18 29 L20 29 L20 19 Z M22 19 L22 31 L24 31 L24 19 Z M26 19 L26 29 L28 29 L28 19 Z M29 19 L29 26 L31 26 L31 19 Z M12 19 L12 35 L33 35 L33 19 L12 19 Z" stroke="#0F172A" stroke-width="1.6" fill="#FFFFFF" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  wQ: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 4.5 C22.5 3.1 23.6 2 25 2 C26.4 2 27.5 3.1 27.5 4.5 L27.5 9 L32.5 9 C33.9 9 35 10.1 35 11.5 L35 16.5 C35 17.9 33.9 19 32.5 19 L12.5 19 C11.1 19 10 17.9 10 16.5 L10 11.5 C10 10.1 11.1 9 12.5 9 L17.5 9 L17.5 4.5 C17.5 3.1 18.6 2 20 2 C21.4 2 22.5 3.1 22.5 4.5 Z M15 19 L14 26 L16 26 L15 19 Z M18 19 L18 29 L20 29 L20 19 Z M22 19 L22 31 L24 31 L24 19 Z M26 19 L26 29 L28 29 L28 19 Z M29 19 L29 26 L31 26 L31 19 Z M12 19 L12 35 L33 35 L33 19 L12 19 Z M22.5 19 L15 29 L17 29 L19 39 L22.5 34 L26 39 L28 29 L30 29 L22.5 19 Z" stroke="#0F172A" stroke-width="1.6" fill="#FFFFFF" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  wR: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M15 10 L15 4.5 L30 4.5 L30 10 M12 10 L12 35 L33 35 L33 10 Z M16 10 L16 35 M29 10 L29 35 M12 10 L15 10 L15 4.5 L30 4.5 L30 10 L33 10 L33 19 L30 19 L30 15 L25 15 L25 19 L20 19 L20 15 L15 15 L15 19 L12 19 Z" stroke="#0F172A" stroke-width="1.6" fill="#FFFFFF" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  wB: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 4.5 C22.5 3.1 23.6 2 25 2 C26.4 2 27.5 3.1 27.5 4.5 L27.5 9 L32.5 9 C33.9 9 35 10.1 35 11.5 L35 16.5 C35 17.9 33.9 19 32.5 19 L12.5 19 C11.1 19 10 17.9 10 16.5 L10 11.5 C10 10.1 11.1 9 12.5 9 L17.5 9 L17.5 4.5 C17.5 3.1 18.6 2 20 2 C21.4 2 22.5 3.1 22.5 4.5 Z M22.5 19 L14 35 L16 35 L22.5 27 L29 35 L31 35 L22.5 19 Z M12 19 L12 35 L33 35 L33 19 L12 19 Z" stroke="#0F172A" stroke-width="1.6" fill="#FFFFFF" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  wN: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M30 8 L30 4.5 L15 4.5 L15 14 L19 14 L20 24 L24 17 L28 24 L30 17 L29 14 L33 14 L33 8 Z M12 35 L12 14 L14 14 L14 35 Z M31 14 L31 35 L33 35 L33 14 Z" stroke="#0F172A" stroke-width="1.6" fill="#FFFFFF" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  wP: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 6 C22.5 4.9 23.4 4 24.5 4 C25.6 4 26.5 4.9 26.5 6 L26.5 11 L30.5 11 C31.9 11 33 12.1 33 13.5 L33 18.5 C33 19.9 31.9 21 30.5 21 L14.5 21 C13.1 21 12 19.9 12 18.5 L12 13.5 C12 12.1 13.1 11 14.5 11 L18.5 11 L18.5 6 C18.5 4.9 19.4 4 20.5 4 C21.6 4 22.5 4.9 22.5 6 Z M14.5 21 L14.5 35 L30.5 35 L30.5 21 L14.5 21 Z" stroke="#0F172A" stroke-width="1.6" fill="#FFFFFF" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  // Black pieces: deep dark blue/black (#0F172A), light blue stroke (#38BDF8, strokeWidth="1.5") with white/blue internal strokes
  bK: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 4.5 C22.5 3.1 23.6 2 25 2 C26.4 2 27.5 3.1 27.5 4.5 L27.5 9 L32.5 9 C33.9 9 35 10.1 35 11.5 L35 16.5 C35 17.9 33.9 19 32.5 19 L12.5 19 C11.1 19 10 17.9 10 16.5 L10 11.5 C10 10.1 11.1 9 12.5 9 L17.5 9 L17.5 4.5 C17.5 3.1 18.6 2 20 2 C21.4 2 22.5 3.1 22.5 4.5 Z M15 19 L14 26 L16 26 L15 19 Z M18 19 L18 29 L20 29 L20 19 Z M22 19 L22 31 L24 31 L24 19 Z M26 19 L26 29 L28 29 L28 19 Z M29 19 L29 26 L31 26 L31 19 Z M12 19 L12 35 L33 35 L33 19 L12 19 Z" stroke="#38BDF8" stroke-width="1.5" fill="#0F172A" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bQ: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 4.5 C22.5 3.1 23.6 2 25 2 C26.4 2 27.5 3.1 27.5 4.5 L27.5 9 L32.5 9 C33.9 9 35 10.1 35 11.5 L35 16.5 C35 17.9 33.9 19 32.5 19 L12.5 19 C11.1 19 10 17.9 10 16.5 L10 11.5 C10 10.1 11.1 9 12.5 9 L17.5 9 L17.5 4.5 C17.5 3.1 18.6 2 20 2 C21.4 2 22.5 3.1 22.5 4.5 Z M15 19 L14 26 L16 26 L15 19 Z M18 19 L18 29 L20 29 L20 19 Z M22 19 L22 31 L24 31 L24 19 Z M26 19 L26 29 L28 29 L28 19 Z M29 19 L29 26 L31 26 L31 19 Z M12 19 L12 35 L33 35 L33 19 L12 19 Z M22.5 19 L15 29 L17 29 L19 39 L22.5 34 L26 39 L28 29 L30 29 L22.5 19 Z" stroke="#38BDF8" stroke-width="1.5" fill="#0F172A" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bR: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M15 10 L15 4.5 L30 4.5 L30 10 M12 10 L12 35 L33 35 L33 10 Z M16 10 L16 35 M29 10 L29 35 M12 10 L15 10 L15 4.5 L30 4.5 L30 10 L33 10 L33 19 L30 19 L30 15 L25 15 L25 19 L20 19 L20 15 L15 15 L15 19 L12 19 Z" stroke="#38BDF8" stroke-width="1.5" fill="#0F172A" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bB: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 4.5 C22.5 3.1 23.6 2 25 2 C26.4 2 27.5 3.1 27.5 4.5 L27.5 9 L32.5 9 C33.9 9 35 10.1 35 11.5 L35 16.5 C35 17.9 33.9 19 32.5 19 L12.5 19 C11.1 19 10 17.9 10 16.5 L10 11.5 C10 10.1 11.1 9 12.5 9 L17.5 9 L17.5 4.5 C17.5 3.1 18.6 2 20 2 C21.4 2 22.5 3.1 22.5 4.5 Z M22.5 19 L14 35 L16 35 L22.5 27 L29 35 L31 35 L22.5 19 Z M12 19 L12 35 L33 35 L33 19 L12 19 Z" stroke="#38BDF8" stroke-width="1.5" fill="#0F172A" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bN: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M30 8 L30 4.5 L15 4.5 L15 14 L19 14 L20 24 L24 17 L28 24 L30 17 L29 14 L33 14 L33 8 Z M12 35 L12 14 L14 14 L14 35 Z M31 14 L31 35 L33 35 L33 14 Z" stroke="#38BDF8" stroke-width="1.5" fill="#0F172A" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bP: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><path d="M22.5 6 C22.5 4.9 23.4 4 24.5 4 C25.6 4 26.5 4.9 26.5 6 L26.5 11 L30.5 11 C31.9 11 33 12.1 33 13.5 L33 18.5 C33 19.9 31.9 21 30.5 21 L14.5 21 C13.1 21 12 19.9 12 18.5 L12 13.5 C12 12.1 13.1 11 14.5 11 L18.5 11 L18.5 6 C18.5 4.9 19.4 4 20.5 4 C21.6 4 22.5 4.9 22.5 6 Z M14.5 21 L14.5 35 L30.5 35 L30.5 21 L14.5 21 Z" stroke="#38BDF8" stroke-width="1.5" fill="#0F172A" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
}

export function getPieceKey(piece) {
  if (!piece) return null
  return `${piece.color === 'w' ? 'w' : 'b'}${piece.type.toUpperCase()}`
}

export function getSquareColor(row, col) {
  return (row + col) % 2 === 0 ? COLORS.lightSquare : COLORS.darkSquare
}

export function squareToCoords(square, isFlipped) {
  const file = square.charCodeAt(0) - 97
  const rank = 8 - parseInt(square[1]) // 0-indexed from TOP (a8=0, a1=7)
  const displayCol = isFlipped ? 7 - file : file
  // When not flipped (white at bottom): visual row 0 = rank 8 (top), visual row 7 = rank 1 (bottom)
  // rank is 0-indexed from TOP, so displayRow = rank for non-flipped
  // When flipped (black at bottom): visual row 0 = rank 1 (top), visual row 7 = rank 8 (bottom)
  // displayRow = 7 - rank for flipped
  const displayRow = isFlipped ? 7 - rank : rank
  return { row: displayRow, col: displayCol }
}

export function coordsToSquare(row, col, isFlipped) {
  const file = isFlipped ? 7 - col : col
  // row is 0-indexed visual row (0 = top, 7 = bottom)
  // When not flipped: visual row 0 = rank 8, visual row 7 = rank 1
  // When flipped: visual row 0 = rank 1, visual row 7 = rank 8
  const rank = isFlipped ? row + 1 : 8 - row
  return `${String.fromCharCode(97 + file)}${rank}`
}

export function formatTime(seconds) {
  if (seconds < 0) seconds = 0
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  const centis = Math.floor((seconds % 1) * 100)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centis.toString().padStart(2, '0')}`
}

export function formatTimeShort(seconds) {
  if (seconds < 0) seconds = 0
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

export const TIME_CONTROLS = [
  { id: 'bullet', label: 'Bullet', initial: 60, increment: 0, color: 'text-red-500' },
  { id: 'blitz', label: 'Blitz', initial: 180, increment: 2, color: 'text-orange-500' },
  { id: 'rapid', label: 'Rapid', initial: 600, increment: 5, color: 'text-komaru-accent' },
  { id: 'classical', label: 'Classical', initial: 1800, increment: 30, color: 'text-green-600' },
  { id: 'custom', label: 'Custom', initial: 300, increment: 0, color: 'text-komaru-text' },
]

export const BOTS = [
  // Zak (100 Elo) + Classic Bots
  { id: 'zak', name: 'Зак', rating: 100, avatar: '🐣', style: 'Совсем новичок', blurb: 'Делает случайные ходы и часто зевает фигуры.' },
  { id: 'bot1', name: 'Пешечный танкист', rating: 300, avatar: '♟️', style: 'Случайные легальные ходы', blurb: 'Только учится тому, как ходят фигуры...' },
  { id: 'bot2', name: 'Конный рыцарь', rating: 600, avatar: '♞', style: 'Любит коней и вилки', blurb: 'Остерегайтесь этих L-образных прыжков!' },
  { id: 'bot3', name: 'Слон-крушитель', rating: 900, avatar: '♝', style: 'Диагональное доминирование', blurb: 'Контролирует длинные диагонали доски.' },
  { id: 'bot4', name: 'Ладейный новичок', rating: 1200, avatar: '♜', style: 'Энтузиаст открытых линий', blurb: 'Ладьи созданы для открытых вертикалей.' },
  { id: 'bot5', name: 'Безопасность короля', rating: 1700, avatar: '♚', style: 'Защитная, солидная игра', blurb: 'Рано рокирует, строит надежную крепость.' },
  { id: 'bot7', name: 'Тактический титан', rating: 1900, avatar: '⚔️', style: 'Острое тактическое зрение', blurb: 'Видит комбинации на 3 хода вперёд.' },
  { id: 'bot8', name: 'Позиционный ас', rating: 2100, avatar: '🎯', style: 'Выжимает микропреимущества', blurb: 'Постепенно переигрывает соперника.' },
  { id: 'bot9', name: 'Эксперт эндшпиля', rating: 2300, avatar: '📚', style: 'Мастер финальной стадии', blurb: 'Конвертирует малейшее преимущество в победу.' },
  { id: 'bot10', name: 'Оракул дебютов', rating: 2500, avatar: '📖', style: 'Энциклопедия теории', blurb: 'Знает все варианты на 20 ходов вглубь.' },
  { id: 'bot11', name: 'Гроссмейстер', rating: 2700, avatar: '🏆', style: 'Точность мирового класса', blurb: 'Редко допускает хоть одну неточность.' },
  { id: 'bot12', name: 'Stockfish 16', rating: 2800, avatar: '🐟', style: 'Машинное совершенство', blurb: 'Сильнейшая шахматная сущность во вселенной.' },

  // Celebrities & Grandmasters (New category)
  {
    id: 'magnus',
    name: 'Магнус Карлсен',
    rating: 2882,
    avatar: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Magnus_Carlsen_2013_%28cropped%29.jpg/330px-Magnus_Carlsen_2013_%28cropped%29.jpg',
    isCelebrity: true,
    title: 'GM',
    style: '16-й чемпион мира, король эндшпиля',
    blurb: 'Король эндшпиля и нечеловеческой точности в затяжных позициях.',
    quotes: {
      start: 'Давайте сыграем в качественные шахматы.',
      check: 'Аккуратнее с королем.',
      capture: 'Отличный размен.',
      blunder: 'Хм, это была неточность.',
      win: 'Классическая позиционная победа.',
      lose: 'Прекрасная игра с вашей стороны!'
    }
  },
  {
    id: 'hikaru',
    name: 'Хикару Накамура',
    rating: 2850,
    avatar: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Hikaru_Nakamura_2016.jpg/330px-Hikaru_Nakamura_2016.jpg',
    isCelebrity: true,
    title: 'GM',
    style: 'Мастер блица и пули, скорость мышления',
    blurb: 'Молниеносные тактические удары и невероятная игра в цейтноте.',
    quotes: {
      start: 'Блиц — это моя стихия!',
      check: 'Шах! Время тикает.',
      capture: 'Забираем материал.',
      blunder: 'Ой-ой, это зевок в цейтноте!',
      win: 'Чат, мы победили на скорости!',
      lose: 'Вау, невероятно сильно сыграно!'
    }
  },
  {
    id: 'alireza',
    name: 'Алиреза Фирузджа',
    rating: 2800,
    avatar: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Alireza_Firouzja_2021.jpg/330px-Alireza_Firouzja_2021.jpg',
    isCelebrity: true,
    title: 'GM',
    style: 'Агрессивный атакующий стиль',
    blurb: 'Творческие жертвы и сокрушительная инициатива на королевском фланге.',
    quotes: {
      start: 'Пойдем на обострение с первых ходов.',
      check: 'Атака на короля неизбежна.',
      capture: 'Жертва ради инициативы!',
      blunder: 'Слишком рискованный ход.',
      win: 'Атака прошла блестяще.',
      lose: 'Вы прекрасно защищались.'
    }
  },
  {
    id: 'kasparov',
    name: 'Гарри Каспаров',
    rating: 2851,
    avatar: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cf/Garry_Kasparov_2018_%28cropped%29.jpg/330px-Garry_Kasparov_2018_%28cropped%29.jpg',
    isCelebrity: true,
    title: 'GM',
    style: 'Легендарный натиск и динамика',
    blurb: 'Мощнейшая дебютная подготовка и железная воля к победе.',
    quotes: {
      start: 'Шахматы — это жизнь в миниатюре.',
      check: 'Ваш король под давлением!',
      capture: 'Инициатива в наших руках.',
      blunder: 'Непростительная слабость позиции.',
      win: 'Победа куется через напряжение сил.',
      lose: 'Великолепная борьба.'
    }
  },
  {
    id: 'nepomniachtchi',
    name: 'Ян Непомнящий',
    rating: 2795,
    avatar: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/93/Ian_Nepomniachtchi_2021_%28cropped%29.jpg/330px-Ian_Nepomniachtchi_2021_%28cropped%29.jpg',
    isCelebrity: true,
    title: 'GM',
    style: 'Молниеносный счет и острые позиции',
    blurb: 'Глубокое понимание динамики и быстрая игра в сложных позициях.',
    quotes: {
      start: 'Всем привет! Начнем интересную дуэль.',
      check: 'Смотрите за шахом.',
      capture: 'Фигура уходит с доски.',
      blunder: 'Тут можно было сыграть точнее.',
      win: 'Партия осталась за нами.',
      lose: 'Отличная партия, поздравляю!'
    }
  },
  {
    id: 'botez',
    name: 'Александра Ботез',
    rating: 2050,
    avatar: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Alexandra_Botez_2022.jpg/330px-Alexandra_Botez_2022.jpg',
    isCelebrity: true,
    title: 'WFM',
    style: 'Популярный стример, Гамбит Ботез',
    blurb: 'Веселый стримерский стиль. Осторожнее со своим ферзем!',
    quotes: {
      start: 'Всем привет на трансляции! Поехали!',
      check: 'Ой, король попался под шах!',
      capture: 'Забираем! Чат, вы это видите?',
      blunder: 'О нет! Только не легендарный Гамбит Ботез (потеря ферзя)!',
      win: 'Победа на стриме! Ставьте лайки!',
      lose: 'GG! Было очень весело.'
    }
  },
  {
    id: 'gotham',
    name: 'Леви Розман (GothamChess)',
    rating: 2350,
    avatar: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Levy_Rozman_2022.jpg/330px-Levy_Rozman_2022.jpg',
    isCelebrity: true,
    title: 'IM',
    style: 'Популярный тренер и комментатор',
    blurb: 'Знаменитый тренер. Любит громкие фразы и обучающие разборы.',
    quotes: {
      start: 'Добро пожаловать в мой шахматный класс!',
      check: 'КОРОЛЬ ПОД АТАКОЙ! Читайте учебники!',
      capture: 'Забираем материал без колебаний.',
      blunder: 'THE ROOOOK! Вы только что отдали ладью!',
      win: 'Это было поучительно для всех зрителей.',
      lose: 'Невероятно! Вы заслужили победу.'
    }
  },
  {
    id: 'beth',
    name: 'Бет Хармон',
    rating: 2650,
    avatar: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?auto=format&fit=crop&w=400&q=80',
    isCelebrity: true,
    title: 'IM',
    style: 'Интуитивный гений из «Хода королевы»',
    blurb: 'Холодный расчет, комбинационное зрение и потолок из фигур на потолке.',
    quotes: {
      start: 'Я вижу всю доску целиком.',
      check: 'Ваш король уязвим.',
      capture: 'Жертва просчитана до конца.',
      blunder: 'Вы упустили скрытую угрозу.',
      win: 'Победа была неизбежна.',
      lose: 'Удивительная глубина мысли.'
    }
  }
]

const EXCLUSIVE_BOT_NAMES = [
  'Ворон', 'Стальной лад', 'Тихий аналитик', 'Хранитель дебюта', 'Контргамбит',
  'Архивариус', 'Северный мастер', 'Ферзевый охотник', 'Эндшпильщик', 'Последний ход',
]

export const EXCLUSIVE_BOTS = EXCLUSIVE_BOT_NAMES.map((name, index) => ({
  id: `exclusive-${index + 1}`,
  name,
  rating: 1200 + index * 200,
  isExclusive: true,
  unlockAt: (index + 1) * 3,
  avatar: null,
  style: 'Эксклюзивный стиль игры',
  blurb: `Откроется после решения ${(index + 1) * 3} задач.`,
}))

export function getClockColor(time) {
  if (time <= 10) return '#EF4444'
  if (time <= 30) return '#F59E0B'
  return '#00B4D8'
}

export function getMoveQualityClass(quality) {
  switch (quality) {
    case 'brilliant': return 'text-teal-400'
    case 'great': return 'text-sky-400'
    case 'best': return 'text-green-400'
    case 'excellent': return 'text-cyan-400'
    case 'good': return 'text-komaru-accent'
    case 'inaccuracy': return 'text-yellow-400'
    case 'mistake': return 'text-orange-400'
    case 'blunder': return 'text-red-400'
    default: return 'text-komaru-textMuted'
  }
}

export function getMoveQualityLabel(quality, language) {
  const activeLanguage = language || (typeof localStorage === 'undefined' ? 'ru' : localStorage.getItem('komaru_lang') || 'ru')
  const labels = activeLanguage === 'ru' ? {
    brilliant: '!! Блестящий ход',
    great: '! Отличный ход',
    best: '★ Лучший ход',
    excellent: '! Отличный ход',
    good: 'Хороший ход',
    inaccuracy: '?! Неточность',
    mistake: '? Ошибка',
    blunder: '?? Зевок',
  } : {
    brilliant: '!! Brilliant',
    great: '! Excellent',
    best: '★ Best',
    excellent: '! Excellent',
    good: 'Good',
    inaccuracy: '?! Inaccuracy',
    mistake: '? Mistake',
    blunder: '?? Blunder',
  }
  return labels[quality] || quality
}