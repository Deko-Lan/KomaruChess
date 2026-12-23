export const SOLO_CHESS_TIERS = ['beginner', 'amateur', 'master']

export const SOLO_CHESS_LEVELS = [
  {
    id: 'beginner-king-step',
    tier: 'beginner',
    titleRu: 'Шаг короля',
    titleEn: 'King’s path',
    pieces: [
      { id: 'wk', type: 'k', color: 'w', square: 'e1' },
      { id: 'br1', type: 'r', color: 'b', square: 'e2' },
      { id: 'bn1', type: 'n', color: 'b', square: 'e3' },
    ],
  },
  {
    id: 'beginner-bishop-trail',
    tier: 'beginner',
    titleRu: 'Диагональный след',
    titleEn: 'Diagonal trail',
    pieces: [
      { id: 'wb', type: 'b', color: 'w', square: 'c1' },
      { id: 'bp1', type: 'p', color: 'b', square: 'd2' },
      { id: 'bp2', type: 'p', color: 'b', square: 'e3' },
    ],
  },
  {
    id: 'amateur-rook-chain',
    tier: 'amateur',
    titleRu: 'Цепочка ладьи',
    titleEn: 'Rook chain',
    pieces: [
      { id: 'wr', type: 'r', color: 'w', square: 'a1' },
      { id: 'bn1', type: 'n', color: 'b', square: 'b1' },
      { id: 'bb1', type: 'b', color: 'b', square: 'c1' },
      { id: 'br1', type: 'r', color: 'b', square: 'd1' },
    ],
  },
  {
    id: 'amateur-knight-path',
    tier: 'amateur',
    titleRu: 'Маршрут коня',
    titleEn: 'Knight route',
    pieces: [
      { id: 'wn', type: 'n', color: 'w', square: 'b1' },
      { id: 'br1', type: 'r', color: 'b', square: 'c3' },
      { id: 'bb1', type: 'b', color: 'b', square: 'd5' },
      { id: 'bn1', type: 'n', color: 'b', square: 'e7' },
    ],
  },
  {
    id: 'master-queen-switchback',
    tier: 'master',
    titleRu: 'Разворот ферзя',
    titleEn: 'Queen switchback',
    pieces: [
      { id: 'wq', type: 'q', color: 'w', square: 'a1' },
      { id: 'bp1', type: 'p', color: 'b', square: 'a2' },
      { id: 'bn1', type: 'n', color: 'b', square: 'a3' },
      { id: 'br1', type: 'r', color: 'b', square: 'b3' },
      { id: 'wb', type: 'b', color: 'w', square: 'b2' },
    ],
  },
  {
    id: 'master-king-evacuation',
    tier: 'master',
    titleRu: 'Королевская эвакуация',
    titleEn: 'King’s evacuation',
    pieces: [
      { id: 'wr', type: 'r', color: 'w', square: 'a1' },
      { id: 'bn1', type: 'n', color: 'b', square: 'a2' },
      { id: 'bb1', type: 'b', color: 'b', square: 'a3' },
      { id: 'br1', type: 'r', color: 'b', square: 'b3' },
      { id: 'wb', type: 'b', color: 'w', square: 'b2' },
      { id: 'br2', type: 'r', color: 'b', square: 'a4' },
      { id: 'wb2', type: 'b', color: 'w', square: 'c1' },
      { id: 'bk', type: 'k', color: 'b', square: 'b4' },
    ],
  },
]
