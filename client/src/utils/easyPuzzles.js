// Easy, clearly-worded tactics: mate in 1–2, forks, a pin and winning a piece. Every line is checked by scripts/audit-easy-puzzles.mjs.
export const EASY_PUZZLES = [
  { id: 301, fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', solution: ['Rd8#'], rating: 400, themes: ['mate', 'oneMove'], title: 'Mate in 1: back rank', titleRu: 'Мат в 1 ход: тыловая линия' },
  { id: 302, fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', solution: ['Nf7#'], rating: 500, themes: ['mate', 'oneMove'], title: 'Mate in 1: smothered mate', titleRu: 'Мат в 1 ход: мат конём' },
  { id: 303, fen: 'k7/8/1K6/8/8/8/8/7R w - - 0 1', solution: ['Rh8#'], rating: 400, themes: ['mate', 'oneMove'], title: 'Mate in 1: rook and king', titleRu: 'Мат в 1 ход: ладья и король' },
  { id: 304, fen: '1R6/4k3/R7/8/8/8/4K3/8 w - - 0 1', solution: ['Rb7+', 'Kd8', 'Ra8#'], rating: 700, themes: ['mate', 'mateIn2'], title: 'Mate in 2: ladder', titleRu: 'Мат в 2 хода: лесенка' },
  { id: 305, fen: '1R6/8/8/8/1K6/1R6/7k/8 w - - 0 1', solution: ['Rg8', 'Kh1', 'Rh3#'], rating: 800, themes: ['mate', 'mateIn2'], title: 'Mate in 2: two rooks', titleRu: 'Мат в 2 хода: две ладьи' },
  { id: 306, fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', solution: ['Nc7+', 'Kd7', 'Nxa8'], rating: 600, themes: ['fork'], title: 'Knight fork: king and rook', titleRu: 'Вилка конём: король и ладья' },
  { id: 307, fen: '3q3k/8/8/4N3/8/8/8/4K3 w - - 0 1', solution: ['Nf7+', 'Kg8', 'Nxd8'], rating: 600, themes: ['fork'], title: 'Knight fork: king and queen', titleRu: 'Вилка конём: король и ферзь' },
  { id: 308, fen: '4k3/4n3/3P4/8/8/8/4R3/4K3 w - - 0 1', solution: ['dxe7'], rating: 500, themes: ['pin', 'capture'], title: 'Pin: win the pinned knight', titleRu: 'Связка: берём связанного коня' },
  { id: 309, fen: 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', solution: ['Nxh4'], rating: 400, themes: ['queen', 'capture'], title: 'Win the queen', titleRu: 'Выигрыш ферзя: конь берёт' },
  { id: 310, fen: '4k3/8/8/8/3q4/8/8/3RK3 w - - 0 1', solution: ['Rxd4'], rating: 400, themes: ['queen', 'capture'], title: 'Win the queen: rook takes', titleRu: 'Выигрыш ферзя: ладья берёт' },
]
