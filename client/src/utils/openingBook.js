// Small opening-theory book: the first plies of popular openings are "book" moves, never "brilliant" ones.
const LINES = [
  ['Открытая игра', 'Итальянская партия', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4'],
  ['Открытая игра', 'Итальянская партия: защита двух коней', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5'],
  ['Открытая игра', 'Испанская партия', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5'],
  ['Открытая игра', 'Испанская партия: Берлинская защита', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6'],
  ['Открытая игра', 'Шотландская партия', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6'],
  ['Открытая игра', 'Русская партия (защита Петрова)', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5'],
  ['Открытая игра', 'Королевский гамбит', 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6'],
  ['Открытая игра', 'Венская партия', 'e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6'],
  ['Сицилианская защита', 'Сицилианская защита: вариант Найдорфа', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5'],
  ['Сицилианская защита', 'Сицилианская защита: ускоренный дракон', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6'],
  ['Сицилианская защита', 'Сицилианская защита: вариант Скевенинген', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6'],
  ['Сицилианская защита', 'Сицилианская защита: вариант Алапина', 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 e6 Be2 Nc6'],
  ['Французская защита', 'Французская защита: вариант Винаверa', 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7'],
  ['Французская защита', 'Французская защита: классическая система', 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7'],
  ['Французская защита', 'Французская защита: вариант продвижения', 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4'],
  ['Защита Каро-Канн', 'Защита Каро-Канн: классическая система', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6'],
  ['Защита Каро-Канн', 'Защита Каро-Канн: вариант продвижения', 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nd7'],
  ['Скандинавская защита', 'Скандинавская защита', 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6'],
  ['Защита Пирца–Уфимцева', 'Защита Пирца–Уфимцева', 'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O'],
  ['Современная защита', 'Современная защита', 'e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2 b5'],
  ['Защита Алёхина', 'Защита Алёхина', 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6'],
  ['Ферзевый гамбит', 'Ферзевый гамбит: отказанный', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7'],
  ['Ферзевый гамбит', 'Ферзевый гамбит: принятый', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6'],
  ['Ферзевый гамбит', 'Славянская защита', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6'],
  ['Индийские защиты', 'Староиндийская защита', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'],
  ['Индийские защиты', 'Защита Грюнфельда', 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7'],
  ['Индийские защиты', 'Нимцово-индийская защита', 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5'],
  ['Индийские защиты', 'Ферзевоиндийская защита', 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7'],
  ['Лондонская система', 'Лондонская система', 'd4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O'],
  ['Английское начало', 'Английское начало', 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5'],
  ['Английское начало', 'Английское начало: симметричный вариант', 'c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6 Bg2 Bg7'],
  ['Начало Рети', 'Начало Рети', 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O'],
]

const MAX_BOOK_PLIES = 12
const OPENINGS = LINES.map(([family, name, moves]) => ({ family, name, moves: moves.split(' ') }))
const normalizeSan = (san) => String(san || '').replace(/[+#!?]/g, '')

// sanList: every move played so far, including the one being judged. Returns { name } while the game is still "in book".
export function matchOpening(sanList = []) {
  const played = sanList.map(normalizeSan)
  if (!played.length || played.length > MAX_BOOK_PLIES) return null
  const matches = OPENINGS.filter(line => played.every((san, index) => normalizeSan(line.moves[index]) === san))
  if (!matches.length) return null
  const names = [...new Set(matches.map(line => line.name))]
  const families = [...new Set(matches.map(line => line.family))]
  return { name: names.length === 1 ? names[0] : families.length === 1 ? families[0] : 'Дебютная теория' }
}
