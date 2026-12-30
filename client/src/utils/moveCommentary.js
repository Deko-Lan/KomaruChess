// Russian move commentary built from the position before/after a move and the engine's verdict.

const NAMES = {
  p: { nom: 'пешка', acc: 'пешку', ins: 'пешкой', word: 'пешка' },
  n: { nom: 'конь', acc: 'коня', ins: 'конём', word: 'фигура' },
  b: { nom: 'слон', acc: 'слона', ins: 'слоном', word: 'фигура' },
  r: { nom: 'ладья', acc: 'ладью', ins: 'ладьёй', word: 'фигура' },
  q: { nom: 'ферзь', acc: 'ферзя', ins: 'ферзём', word: 'фигура' },
  k: { nom: 'король', acc: 'короля', ins: 'королём', word: 'фигура' },
}
const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
const upper = text => text.charAt(0).toUpperCase() + text.slice(1)

// Phase of the game used to keep commentary relevant instead of repeating opening clichés forever.
function detectStage(beforeGame, afterGame) {
  const ply = afterGame.history().length
  const material = afterGame.board().flat().reduce((sum, piece) => {
    if (!piece || piece.type === 'k' || piece.type === 'p') return sum
    return sum + (VALUE[piece.type] || 0)
  }, 0)
  const matingNet = afterGame.inCheck() && afterGame.moves({ verbose: true }).filter(move => move.san.endsWith('#')).length > 0
  if (matingNet) return 'mating'
  if (material <= 1400 || ply >= 56) return 'endgame'
  if (ply <= 16) return 'opening'
  return 'middlegame'
}

const STAGE_NOTES = {
  opening: [
    'Идёт дебют: главное — быстро развить фигуры и позаботиться о безопасности короля.',
    'Дебютная стадия: борьба идёт за центр и удобные стоянки для фигур.',
  ],
  middlegame: [
    'Миттельшпиль: позиция требует конкретного плана и внимания к тактическим ударам.',
    'Середина партии: фигуры уже в игре, поэтому важнее всего координация и слабые поля.',
  ],
  endgame: [
    'Эндшпиль: на первый план выходят активность короля и проведение пешек.',
    'Эндшпильная стадия: каждый темп и каждая пешка теперь имеют большой вес.',
  ],
  mating: [
    'Матовая атака: у соперника нет времени на спокойную защиту, нужно считать форсированные продолжения.',
    'Позиция созрела для решающей атаки на короля.',
  ],
}
const formatLoss = loss => (Number.isFinite(loss) ? Math.max(0.1, loss).toFixed(1).replace('.', ',') : null)

function attackedEnemyTargets(game, moverColor) {
  const enemy = moverColor === 'w' ? 'b' : 'w'
  const targets = []
  for (const row of game.board()) {
    for (const piece of row) {
      if (!piece || piece.color !== enemy || piece.type === 'k') continue
      if (game.isAttacked(piece.square, moverColor)) targets.push(piece)
    }
  }
  return targets
}

function describeAction(beforeGame, afterGame, move) {
  const enemy = move.color === 'w' ? 'b' : 'w'
  const flags = move.flags || ''
  const piece = NAMES[move.piece]
  if (flags.includes('k')) return 'Короткая рокировка: король уходит в безопасное место, а ладья вступает в игру.'
  if (flags.includes('q')) return 'Длинная рокировка: король прячется за пешками, ладья сразу оказывается ближе к центру.'
  if (flags.includes('e')) return `Взятие на проходе: пешка забирает пешку на ${move.to[0]}${move.from[1]}.`
  if (move.promotion) {
    const promoted = NAMES[move.promotion].acc
    return move.captured
      ? `Пешка берёт ${NAMES[move.captured].acc} на ${move.to} и превращается в ${promoted}!`
      : `Пешка доходит до поля ${move.to} и превращается в ${promoted}!`
  }
  if (move.captured) {
    const victim = NAMES[move.captured]
    const base = `${upper(piece.nom)} берёт ${victim.acc} на ${move.to}`
    const defended = beforeGame.isAttacked(move.to, enemy)
    const gain = VALUE[move.captured]
    const risk = VALUE[move.piece]
    if (!defended) return `${base}: ${victim.word} стояла без защиты, это бесплатный материал.`
    if (gain > risk) return `${base}: выгодное взятие, забрано больше, чем рискуем.`
    if (gain === risk || Math.abs(gain - risk) <= 20) return `${base}: размен на равных, после ответного взятия материал уравняется.`
    return `${base}, но поле защищено: это жертва, ведь ${piece.nom} стоит дороже.`
  }

  const to = move.to
  const fileIndex = to.charCodeAt(0) - 97
  const rank = Number(to[1])
  const relativeRank = move.color === 'w' ? rank : 9 - rank
  const homeRank = move.color === 'w' ? '1' : '8'
  switch (move.piece) {
    case 'p':
      if (['e4', 'd4', 'e5', 'd5'].includes(to)) return 'Пешка занимает центр: это даёт пространство и открывает линии фигурам.'
      if (relativeRank >= 6) return 'Проходная пешка почти у цели: до превращения осталось один-два шага.'
      if (fileIndex <= 1 || fileIndex >= 6) return 'Фланговая пешка отвоёвывает пространство.'
      return 'Пешка продвигается вперёд, отвоёвывая пространство.'
    case 'n':
      if (move.from[1] === homeRank) return `Развитие коня: он выходит на ${to} и начинает участвовать в игре.`
      if (fileIndex >= 2 && fileIndex <= 5 && rank >= 3 && rank <= 6) return `Конь занимает сильную центральную позицию на ${to}.`
      if (fileIndex === 0 || fileIndex === 7) return `Конь уходит на край доски (${to}), где он контролирует мало полей.`
      return `Конь перепрыгивает на ${to}.`
    case 'b':
      if (move.from[1] === homeRank) return `Развитие слона: диагональ открыта, фигура выходит на ${to}.`
      return `Слон переходит на ${to}, нацеливаясь вдоль диагонали.`
    case 'r': {
      const fileHasPawns = Array.from({ length: 8 }, (_, index) => afterGame.get(`${to[0]}${index + 1}`)).some(item => item?.type === 'p')
      return fileHasPawns ? `Ладья переходит на ${to}.` : `Ладья занимает открытую вертикаль «${to[0]}».`
    }
    case 'q': {
      const stage = detectStage(beforeGame, afterGame)
      if (stage === 'opening') return `Ферзь выходит на ${to}: в дебюте он уязвим для нападений, поэтому следите, чтобы соперник не выиграл темп.`
      if (stage === 'endgame') return `Ферзь переходит на ${to} и берёт под контроль ключевые поля эндшпиля.`
      if (stage === 'mating') return `Ферзь идёт на ${to}, усиливая матовые угрозы вокруг короля.`
      return `Ферзь переходит на ${to}, поддерживая активные действия в центре.`
    }
    default:
      return `Король делает ход на ${to}: следите за его безопасностью.`
  }
}

function describeRefutation(afterGame, move) {
  const replies = afterGame.moves({ verbose: true })
  const mate = replies.find(reply => reply.san.endsWith('#'))
  if (mate) return `Соперник отвечает матом: ${mate.san}.`
  const mover = move.color
  let best = null
  for (const reply of replies) {
    if (!reply.captured) continue
    const defended = afterGame.isAttacked(reply.to, mover)
    const net = VALUE[reply.captured] - (defended ? VALUE[reply.piece] : 0)
    if (net >= 100 && (!best || net > best.net)) best = { reply, net }
  }
  if (best) return `Соперник забирает ${NAMES[best.reply.captured].acc} на ${best.reply.to} (${best.reply.san}).`
  return null
}

export function buildMoveCommentary({ beforeGame, afterGame, move, evaluation = {}, quality = 'good' }) {
  if (!beforeGame || !afterGame || !move) return ''
  const mover = move.color
  const enemy = mover === 'w' ? 'b' : 'w'
  if (afterGame.isCheckmate()) return `${describeAction(beforeGame, afterGame, move)} Мат! Партия окончена.`

  const sentences = [describeAction(beforeGame, afterGame, move)]
  if (afterGame.isStalemate()) sentences.push('Пат: никто не может победить, партия заканчивается вничью.')
  else if (afterGame.inCheck()) sentences.push('Шах! Король вынужден защищаться.')

  // Threats created by this move.
  const attackedBefore = new Set(attackedEnemyTargets(beforeGame, mover).map(piece => piece.square))
  const fresh = attackedEnemyTargets(afterGame, mover)
    .filter(piece => !attackedBefore.has(piece.square) && (VALUE[piece.type] >= 300 || !afterGame.isAttacked(piece.square, enemy)))
    .sort((left, right) => VALUE[right.type] - VALUE[left.type])
  if (fresh.length >= 2 && !afterGame.inCheck()) {
    sentences.push(`Вилка: под ударом сразу ${NAMES[fresh[0].type].nom} на ${fresh[0].square} и ${NAMES[fresh[1].type].nom} на ${fresh[1].square}.`)
  } else if (fresh.length === 1 && !move.captured) {
    const target = fresh[0]
    const loose = !afterGame.isAttacked(target.square, enemy)
    sentences.push(`Ход создаёт угрозу: под ударом ${NAMES[target.type].nom} соперника на ${target.square}${loose ? ' (без защиты)' : ''}.`)
  }

  const moved = afterGame.get(move.to)
  if (moved && moved.type !== 'k' && VALUE[moved.type] >= 300 && afterGame.isAttacked(move.to, enemy) && !afterGame.isAttacked(move.to, mover) && !afterGame.inCheck()) {
    sentences.push(`Внимание: ${NAMES[moved.type].nom} на ${move.to} остаётся без защиты.`)
  }

  const loss = formatLoss(evaluation.loss)
  const best = evaluation.bestSan && evaluation.bestSan !== move.san ? evaluation.bestSan : null
  switch (quality) {
    case 'brilliant':
      sentences.push('Блестящий ход! Жертва оправдана: позиция остаётся выигрышной.')
      break
    case 'great':
      sentences.push('Сильный ход: остальные продолжения заметно слабее.')
      break
    case 'miss':
      sentences.push(`Упущен шанс${best ? `: сильнее было ${best}` : ''}.${loss ? ` Потеря около ${loss} пешки.` : ''}`)
      break
    case 'best':
      sentences.push('Это сильнейшее продолжение в позиции.')
      break
    case 'excellent':
      sentences.push('Очень точный ход, почти не уступает лучшему.')
      break
    case 'inaccuracy':
      sentences.push(`Неточность${loss ? ` (потеря около ${loss} пешки)` : ''}${best ? `: сильнее было ${best}.` : '.'}`)
      break
    case 'mistake':
    case 'blunder': {
      const label = quality === 'blunder' ? 'Зевок!' : 'Ошибка.'
      const reason = describeRefutation(afterGame, move)
      sentences.push(`${label} Оценка позиции резко ухудшилась${loss ? ` (около ${loss} пешки)` : ''}.${reason ? ` ${reason}` : ''}${best ? ` Лучше было ${best}.` : ''}`)
      break
    }
    default: {
      const stage = detectStage(beforeGame, afterGame)
      const notes = STAGE_NOTES[stage] || STAGE_NOTES.middlegame
      const note = notes[afterGame.history().length % notes.length]
      sentences.push(note)
      break
    }
  }
  return sentences.join(' ')
}
