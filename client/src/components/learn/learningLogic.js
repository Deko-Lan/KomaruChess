import { Chess } from 'chess.js'

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5'])
const HOME_MINOR_SQUARES = {
  w: ['b1', 'g1', 'c1', 'f1'],
  b: ['b8', 'g8', 'c8', 'f8'],
}

export function isRussianLanguage(language) {
  return String(language || 'ru').toLowerCase().startsWith('ru')
}

function pieceName(type, language) {
  if (!isRussianLanguage(language)) {
    return ({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' })[type] || 'piece'
  }
  return ({ p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' })[type] || 'фигура'
}

function getForkTargets(game, move) {
  const enemyColor = move.color === 'w' ? 'b' : 'w'
  const targets = []
  for (let rank = 1; rank <= 8; rank += 1) {
    for (let fileCode = 97; fileCode <= 104; fileCode += 1) {
      const square = `${String.fromCharCode(fileCode)}${rank}`
      const piece = game.get(square)
      if (!piece || piece.color !== enemyColor || square === move.to) continue
      if (game.attackers(square, move.color).includes(move.to)) targets.push({ square, type: piece.type })
    }
  }
  return targets
}

function positionIdea(game, color, language) {
  const isRu = isRussianLanguage(language)
  const historyLength = game.history().length
  const undeveloped = HOME_MINOR_SQUARES[color].filter(square => game.get(square)?.color === color)
  const kingSquare = color === 'w' ? 'e1' : 'e8'
  if (historyLength < 20 && undeveloped.length > 0) {
    return isRu
      ? 'Идея позиции: выведите наименее активного коня или слона и подготовьте рокировку.'
      : 'Position idea: develop the least active knight or bishop and prepare to castle.'
  }
  if (historyLength < 24 && game.get(kingSquare)?.type === 'k') {
    return isRu
      ? 'Идея позиции: подумайте о безопасности короля и подходящем моменте для рокировки.'
      : 'Position idea: consider king safety and whether castling is still available.'
  }
  const openFile = 'abcdefgh'.split('').find(file => {
    for (let rank = 1; rank <= 8; rank += 1) {
      if (game.get(`${file}${rank}`)?.type === 'p') return false
    }
    return true
  })
  if (openFile) {
    return isRu
      ? `Идея позиции: откройте или займитесь вертикалью ${openFile}, чтобы активизировать ладью.`
      : `Position idea: use the open ${openFile}-file to activate a rook.`
  }
  return isRu
    ? 'Идея позиции: сравните активность фигур и улучшите ту, которой не хватает хорошего поля.'
    : 'Position idea: compare piece activity and improve the piece with the least useful square.'
}

function resultNote(game, language, color) {
  const isRu = isRussianLanguage(language)
  const actor = color === 'w' ? (isRu ? 'Вы' : 'You') : (isRu ? 'Соперник' : 'The opponent')
  if (game.isCheckmate()) return isRu ? 'Мат! Партия завершилась этим ходом.' : `${actor} delivered checkmate.`
  if (game.isStalemate()) return isRu ? 'Пат: у соперника нет легальных ходов, но шаха нет.' : 'Stalemate: the opponent has no legal move but is not in check.'
  if (game.isThreefoldRepetition()) return isRu ? 'Ничья: позиция повторилась три раза.' : 'Draw: the position has occurred three times.'
  if (game.isDrawByFiftyMoves()) return isRu ? 'Ничья по правилу 50 ходов без взятия и хода пешкой.' : 'Draw by the 50-move rule: no pawn move or capture occurred for 50 moves.'
  if (game.isInsufficientMaterial()) return isRu ? 'Ничья: на доске недостаточно материала для мата.' : 'Draw: neither side has enough material to checkmate.'
  if (game.inCheck()) return isRu ? 'Шах! Сначала найдите легальный ответ на угрозу королю.' : 'Check! Find a legal response to the threat against the king.'
  return ''
}

export function getCoachComment(move, afterGame, language = 'ru') {
  if (!move || !afterGame) return ''
  const isRu = isRussianLanguage(language)
  const actor = move.color === 'w' ? (isRu ? 'Вы' : 'You') : (isRu ? 'Соперник' : 'The opponent')
  const movedName = pieceName(move.piece, language)
  const parts = [`${actor}: ${move.san}.`]
  const result = resultNote(afterGame, language, move.color)
  if (result) parts.push(result)

  if (move.flags?.includes('k') || move.flags?.includes('q')) {
    parts.push(isRu ? 'Рокировка помогает королю укрыться и вводит ладью в игру.' : 'Castling protects the king and brings a rook into play.')
  } else if (move.flags?.includes('e')) {
    parts.push(isRu ? 'Взятие на проходе возможно только сразу после двойного хода пешки соперника.' : 'En passant is available only immediately after the opponent advances a pawn two squares.')
  } else if (move.promotion) {
    parts.push(isRu ? `Пешка превратилась в выбранную фигуру (${pieceName(move.promotion, language)}).` : `The pawn promoted to a ${pieceName(move.promotion, language)}.`)
  } else if (move.captured) {
    const capturedName = pieceName(move.captured, language)
    parts.push(isRu
      ? `Взятие фигуры соперника (${capturedName}); проверьте, не последует ли ответное взятие.`
      : `${move.color === 'w' ? 'You' : 'The opponent'} captured a ${capturedName}; check whether it can be recaptured.`)
  }

  if (['n', 'b'].includes(move.piece) && move.from[1] === (move.color === 'w' ? '1' : '8')) {
    parts.push(isRu
      ? `Развитие: фигура (${movedName}) покинула исходное поле.`
      : `Development: the ${movedName} has left its home square and entered play.`)
  } else if (CENTER_SQUARES.has(move.to)) {
    parts.push(isRu ? 'Ход усиливает контроль над центром.' : 'This move adds influence over the center.')
  }

  if (!afterGame.isGameOver()) {
    const forkTargets = getForkTargets(afterGame, move)
    const valuableTargets = forkTargets.filter(target => ['k', 'q', 'r'].includes(target.type))
    if (forkTargets.length >= 2 && valuableTargets.length > 0) {
      const names = forkTargets.slice(0, 3).map(target => pieceName(target.type, language)).join(isRu ? ' и ' : ' and ')
      parts.push(isRu
        ? `Возможна вилка: фигура атакует несколько целей (${names}). Проверьте ответ соперника.`
        : `A fork may be available: the piece attacks multiple targets (${names}). Check the opponent's reply.`)
    }

    const movedPiece = afterGame.get(move.to)
    if (movedPiece && movedPiece.type !== 'k' && (PIECE_VALUES[movedPiece.type] || 0) >= 3) {
      const enemyColor = move.color === 'w' ? 'b' : 'w'
      const attackers = afterGame.attackers(move.to, enemyColor).length
      const defenders = afterGame.attackers(move.to, move.color).length
      if (attackers > 0 && attackers > defenders) {
        parts.push(isRu
          ? `Тактическое предупреждение: фигура (${movedName}) на ${move.to} может быть под боем без достаточной защиты; проверьте, не зевается ли она.`
          : `Tactical warning: ${move.color === 'w' ? 'your' : "the opponent's"} ${movedName} on ${move.to} may be attacked without enough defenders; check whether it is hanging.`)
      }
    }
  }

  parts.push(positionIdea(afterGame, 'w', language))
  return parts.join(' ')
}

export function chooseEasyBotMove(game) {
  const moves = game.moves({ verbose: true })
  if (moves.length === 0) return null
  const value = (type) => PIECE_VALUES[type] || 0
  return moves
    .map(move => {
      const centerBonus = CENTER_SQUARES.has(move.to) ? 0.25 : 0
      const captureBonus = move.captured ? value(move.captured) * 0.55 : 0
      const checkBonus = move.san.includes('#') ? 20 : move.san.includes('+') ? 1.5 : 0
      return { move, score: captureBonus + checkBonus + centerBonus + Math.random() }
    })
    .sort((left, right) => right.score - left.score)[0].move
}

export function replayCoachMoves(moves = []) {
  const game = new Chess()
  for (const move of moves) game.move({ from: move.from, to: move.to, promotion: move.promotion })
  return game
}
