// Fast 0x88 chess core used by the bot search and the move-quality analysis.
// chess.js builds a verbose move (with SAN and two FEN strings) for every legal move, which limits
// searches to ~1k nodes/s. This module keeps the rules (standard chess) in typed arrays instead.
// Chess960 positions are loaded without castling rights, so the engine only ever returns legal moves.

export const P = 1
export const N = 2
export const B = 3
export const R = 4
export const Q = 5
export const K = 6

export const PIECE_VALUE = Object.freeze([0, 100, 320, 330, 500, 900, 20_000])
export const MATE_SCORE = 100_000
export const MATE_BOUND = MATE_SCORE - 1_000
export const INF = 1_000_000

const F_DOUBLE = 1
const F_EP = 2
const F_CASTLE = 4
const F_CAPTURE = 8

const KNIGHT_OFFSETS = [33, 31, 18, 14, -14, -18, -31, -33]
const KING_OFFSETS = [1, -1, 16, -16, 17, 15, -15, -17]
const BISHOP_DIRS = [17, 15, -15, -17]
const ROOK_DIRS = [1, -1, 16, -16]
const PROMOTIONS = [Q, R, B, N]

const CASTLE_MASK = new Int8Array(128).fill(15)
CASTLE_MASK[4] &= ~3
CASTLE_MASK[7] &= ~1
CASTLE_MASK[0] &= ~2
CASTLE_MASK[116] &= ~12
CASTLE_MASK[119] &= ~4
CASTLE_MASK[112] &= ~8

// ---- Zobrist keys (two independent 32-bit hashes) ----
function makeRandom(seed) {
  let state = seed >>> 0
  return () => {
    state ^= state << 13; state >>>= 0
    state ^= state >>> 17
    state ^= state << 5; state >>>= 0
    return state | 0
  }
}
const random = makeRandom(0x9e3779b9)
const Z1 = new Int32Array(13 * 128)
const Z2 = new Int32Array(13 * 128)
for (let index = 0; index < Z1.length; index += 1) { Z1[index] = random(); Z2[index] = random() }
const ZS1 = random(); const ZS2 = random()
const ZC1 = new Int32Array(16); const ZC2 = new Int32Array(16)
for (let index = 0; index < 16; index += 1) { ZC1[index] = random(); ZC2[index] = random() }
const ZE1 = new Int32Array(8); const ZE2 = new Int32Array(8)
for (let index = 0; index < 8; index += 1) { ZE1[index] = random(); ZE2[index] = random() }

// ---- Piece-square tables, listed from each side's home rank (index = rank * 8 + file) ----
const PST = {
  [P]: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, -20, -20, 10, 10, 5,
    5, -5, -10, 0, 0, -10, -5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, 5, 10, 25, 25, 10, 5, 5,
    10, 10, 20, 30, 30, 20, 10, 10,
    50, 50, 50, 50, 50, 50, 50, 50,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  [N]: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  [B]: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  [R]: [
    0, 0, 0, 5, 5, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  [Q]: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
}
const KING_MG = [
  20, 30, 10, 0, 0, 10, 30, 20,
  20, 20, 0, 0, 0, 0, 20, 20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
]
const KING_EG = [
  -50, -30, -30, -30, -30, -30, -30, -50,
  -30, -20, -10, -10, -10, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
]
const PASSED_BONUS = [0, 5, 12, 25, 45, 75, 120, 0]

export const sqToName = square => `${'abcdefgh'[square & 7]}${(square >> 4) + 1}`
export const nameToSq = name => (name.charCodeAt(0) - 97) + (Number(name[1]) - 1) * 16
export const moveFrom = move => move & 127
export const moveTo = move => (move >> 7) & 127
export const movePromotion = move => (move >> 14) & 7
const PROMOTION_LETTERS = ['', '', 'n', 'b', 'r', 'q']
export const moveKey = move => `${sqToName(moveFrom(move))}${sqToName(moveTo(move))}${PROMOTION_LETTERS[movePromotion(move)] || ''}`
const encode = (from, to, promotion, flags) => from | (to << 7) | (promotion << 14) | (flags << 17)

const STACK = 2048

export class FastBoard {
  constructor() {
    this.board = new Int8Array(128)
    this.side = 1
    this.castling = 0
    this.ep = -1
    this.half = 0
    this.kings = [4, 116]
    this.h1 = 0
    this.h2 = 0
    this.sp = 0
    this.stackMove = new Int32Array(STACK)
    this.stackCaptured = new Int8Array(STACK)
    this.stackCastling = new Int8Array(STACK)
    this.stackEp = new Int16Array(STACK)
    this.stackHalf = new Int16Array(STACK)
    this.stackH1 = new Int32Array(STACK)
    this.stackH2 = new Int32Array(STACK)
    this.scratch = new Int32Array(256)
    this._cnt = new Int8Array(16)
    this._wLow = new Int8Array(8)
    this._bHigh = new Int8Array(8)
    this._wp = new Int16Array(16)
    this._bp = new Int16Array(16)
    this._wr = new Int16Array(16)
    this._br = new Int16Array(16)
  }

  static fromFen(fen, { castling = true } = {}) {
    const instance = new FastBoard()
    const [placement, turn = 'w', castlingField = '-', epField = '-', halfField = '0'] = String(fen).trim().split(/\s+/)
    const types = { p: P, n: N, b: B, r: R, q: Q, k: K }
    const rows = placement.split('/')
    for (let row = 0; row < 8; row += 1) {
      let file = 0
      for (const char of rows[row]) {
        if (/\d/.test(char)) { file += Number(char); continue }
        const type = types[char.toLowerCase()]
        const color = char === char.toUpperCase() ? 1 : -1
        const square = (7 - row) * 16 + file
        instance.board[square] = type * color
        if (type === K) instance.kings[color === 1 ? 0 : 1] = square
        file += 1
      }
    }
    instance.side = turn === 'b' ? -1 : 1
    let rights = 0
    if (castling) {
      if (castlingField.includes('K')) rights |= 1
      if (castlingField.includes('Q')) rights |= 2
      if (castlingField.includes('k')) rights |= 4
      if (castlingField.includes('q')) rights |= 8
    }
    instance.castling = rights
    instance.ep = epField && epField !== '-' ? nameToSq(epField) : -1
    instance.half = Number(halfField) || 0
    instance.computeHash()
    return instance
  }

  computeHash() {
    let h1 = 0
    let h2 = 0
    for (let rank = 0; rank < 8; rank += 1) {
      for (let file = 0; file < 8; file += 1) {
        const square = rank * 16 + file
        const piece = this.board[square]
        if (piece !== 0) { h1 ^= Z1[(piece + 6) * 128 + square]; h2 ^= Z2[(piece + 6) * 128 + square] }
      }
    }
    if (this.side === -1) { h1 ^= ZS1; h2 ^= ZS2 }
    h1 ^= ZC1[this.castling]; h2 ^= ZC2[this.castling]
    if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7] }
    this.h1 = h1
    this.h2 = h2
  }

  key() {
    return (this.h1 & 0x1fffff) * 4294967296 + (this.h2 >>> 0)
  }

  isAttacked(square, by) {
    const board = this.board
    let s = square - by * 15
    if (!(s & 0x88) && board[s] === by) return true
    s = square - by * 17
    if (!(s & 0x88) && board[s] === by) return true
    const knight = by * N
    for (let index = 0; index < 8; index += 1) {
      s = square + KNIGHT_OFFSETS[index]
      if (!(s & 0x88) && board[s] === knight) return true
    }
    const king = by * K
    for (let index = 0; index < 8; index += 1) {
      s = square + KING_OFFSETS[index]
      if (!(s & 0x88) && board[s] === king) return true
    }
    const bishop = by * B
    const rook = by * R
    const queen = by * Q
    for (let index = 0; index < 4; index += 1) {
      const step = BISHOP_DIRS[index]
      s = square + step
      while (!(s & 0x88)) {
        const piece = board[s]
        if (piece !== 0) {
          if (piece === bishop || piece === queen) return true
          break
        }
        s += step
      }
    }
    for (let index = 0; index < 4; index += 1) {
      const step = ROOK_DIRS[index]
      s = square + step
      while (!(s & 0x88)) {
        const piece = board[s]
        if (piece !== 0) {
          if (piece === rook || piece === queen) return true
          break
        }
        s += step
      }
    }
    return false
  }

  inCheck() {
    return this.isAttacked(this.kings[this.side === 1 ? 0 : 1], -this.side)
  }

  // Pseudo-legal generation into `buf`; returns the move count.
  generate(buf, capturesOnly = false) {
    const board = this.board
    const side = this.side
    let count = 0
    const lastRank = side === 1 ? 7 : 0
    const startRank = side === 1 ? 1 : 6
    for (let rank = 0; rank < 8; rank += 1) {
      for (let file = 0; file < 8; file += 1) {
        const from = rank * 16 + file
        const piece = board[from]
        if (piece === 0 || (piece > 0) !== (side > 0)) continue
        const type = piece * side
        if (type === P) {
          const dir = side * 16
          const one = from + dir
          if (!(one & 0x88) && board[one] === 0) {
            if ((one >> 4) === lastRank) {
              for (let index = 0; index < 4; index += 1) buf[count++] = encode(from, one, PROMOTIONS[index], 0)
            } else if (!capturesOnly) {
              buf[count++] = encode(from, one, 0, 0)
              if (rank === startRank) {
                const two = one + dir
                if (board[two] === 0) buf[count++] = encode(from, two, 0, F_DOUBLE)
              }
            }
          }
          for (let side2 = -1; side2 <= 1; side2 += 2) {
            const to = from + dir + side2
            if (to & 0x88) continue
            const target = board[to]
            if (target !== 0 && (target > 0) !== (side > 0)) {
              if ((to >> 4) === lastRank) {
                for (let index = 0; index < 4; index += 1) buf[count++] = encode(from, to, PROMOTIONS[index], F_CAPTURE)
              } else buf[count++] = encode(from, to, 0, F_CAPTURE)
            } else if (to === this.ep && target === 0) {
              buf[count++] = encode(from, to, 0, F_EP | F_CAPTURE)
            }
          }
        } else if (type === N || type === K) {
          const offsets = type === N ? KNIGHT_OFFSETS : KING_OFFSETS
          for (let index = 0; index < 8; index += 1) {
            const to = from + offsets[index]
            if (to & 0x88) continue
            const target = board[to]
            if (target === 0) { if (!capturesOnly) buf[count++] = encode(from, to, 0, 0) }
            else if ((target > 0) !== (side > 0)) buf[count++] = encode(from, to, 0, F_CAPTURE)
          }
          if (type === K && !capturesOnly) {
            if (side === 1 && from === 4) {
              if ((this.castling & 1) && board[7] === R && board[5] === 0 && board[6] === 0 && !this.isAttacked(4, -1) && !this.isAttacked(5, -1) && !this.isAttacked(6, -1)) buf[count++] = encode(4, 6, 0, F_CASTLE)
              if ((this.castling & 2) && board[0] === R && board[1] === 0 && board[2] === 0 && board[3] === 0 && !this.isAttacked(4, -1) && !this.isAttacked(3, -1) && !this.isAttacked(2, -1)) buf[count++] = encode(4, 2, 0, F_CASTLE)
            } else if (side === -1 && from === 116) {
              if ((this.castling & 4) && board[119] === -R && board[117] === 0 && board[118] === 0 && !this.isAttacked(116, 1) && !this.isAttacked(117, 1) && !this.isAttacked(118, 1)) buf[count++] = encode(116, 118, 0, F_CASTLE)
              if ((this.castling & 8) && board[112] === -R && board[113] === 0 && board[114] === 0 && board[115] === 0 && !this.isAttacked(116, 1) && !this.isAttacked(115, 1) && !this.isAttacked(114, 1)) buf[count++] = encode(116, 114, 0, F_CASTLE)
            }
          }
        } else {
          const dirs = type === B ? BISHOP_DIRS : type === R ? ROOK_DIRS : null
          const total = dirs ? 4 : 8
          for (let index = 0; index < total; index += 1) {
            const step = dirs ? dirs[index] : KING_OFFSETS[index]
            let to = from + step
            while (!(to & 0x88)) {
              const target = board[to]
              if (target === 0) {
                if (!capturesOnly) buf[count++] = encode(from, to, 0, 0)
              } else {
                if ((target > 0) !== (side > 0)) buf[count++] = encode(from, to, 0, F_CAPTURE)
                break
              }
              to += step
            }
          }
        }
      }
    }
    return count
  }

  // Returns false (and restores the position) when the move leaves the mover's king in check.
  makeMove(move) {
    const board = this.board
    const from = move & 127
    const to = (move >> 7) & 127
    const promotion = (move >> 14) & 7
    const flags = move >>> 17
    const side = this.side
    const piece = board[from]
    let captured = board[to]
    const slot = this.sp++
    this.stackMove[slot] = move
    this.stackCastling[slot] = this.castling
    this.stackEp[slot] = this.ep
    this.stackHalf[slot] = this.half
    this.stackH1[slot] = this.h1
    this.stackH2[slot] = this.h2

    let h1 = this.h1 ^ ZC1[this.castling] ^ ZS1
    let h2 = this.h2 ^ ZC2[this.castling] ^ ZS2
    if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7] }

    board[from] = 0
    if (flags & F_EP) {
      const captureSquare = to - side * 16
      captured = board[captureSquare]
      board[captureSquare] = 0
      h1 ^= Z1[(captured + 6) * 128 + captureSquare]; h2 ^= Z2[(captured + 6) * 128 + captureSquare]
    } else if (captured !== 0) {
      h1 ^= Z1[(captured + 6) * 128 + to]; h2 ^= Z2[(captured + 6) * 128 + to]
    }
    this.stackCaptured[slot] = captured
    const placed = promotion ? side * promotion : piece
    board[to] = placed
    h1 ^= Z1[(piece + 6) * 128 + from] ^ Z1[(placed + 6) * 128 + to]
    h2 ^= Z2[(piece + 6) * 128 + from] ^ Z2[(placed + 6) * 128 + to]

    if (flags & F_CASTLE) {
      const rookFrom = to > from ? to + 1 : to - 2
      const rookTo = to > from ? to - 1 : to + 1
      const rook = board[rookFrom]
      board[rookFrom] = 0
      board[rookTo] = rook
      h1 ^= Z1[(rook + 6) * 128 + rookFrom] ^ Z1[(rook + 6) * 128 + rookTo]
      h2 ^= Z2[(rook + 6) * 128 + rookFrom] ^ Z2[(rook + 6) * 128 + rookTo]
    }
    const absolute = piece * side
    if (absolute === K) this.kings[side === 1 ? 0 : 1] = to
    this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to]
    this.ep = flags & F_DOUBLE ? from + side * 16 : -1
    this.half = absolute === P || captured !== 0 ? 0 : this.half + 1
    this.side = -side
    h1 ^= ZC1[this.castling]
    h2 ^= ZC2[this.castling]
    if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7] }
    this.h1 = h1
    this.h2 = h2

    if (this.isAttacked(this.kings[side === 1 ? 0 : 1], -side)) {
      this.unmakeMove()
      return false
    }
    return true
  }

  unmakeMove() {
    const board = this.board
    const slot = --this.sp
    const move = this.stackMove[slot]
    const from = move & 127
    const to = (move >> 7) & 127
    const promotion = (move >> 14) & 7
    const flags = move >>> 17
    this.side = -this.side
    const side = this.side
    const placed = board[to]
    const piece = promotion ? side * P : placed
    const captured = this.stackCaptured[slot]
    board[from] = piece
    if (flags & F_EP) {
      board[to] = 0
      board[to - side * 16] = captured
    } else board[to] = captured
    if (flags & F_CASTLE) {
      const rookFrom = to > from ? to + 1 : to - 2
      const rookTo = to > from ? to - 1 : to + 1
      board[rookFrom] = board[rookTo]
      board[rookTo] = 0
    }
    if (piece * side === K) this.kings[side === 1 ? 0 : 1] = from
    this.castling = this.stackCastling[slot]
    this.ep = this.stackEp[slot]
    this.half = this.stackHalf[slot]
    this.h1 = this.stackH1[slot]
    this.h2 = this.stackH2[slot]
  }

  makeNull() {
    const slot = this.sp++
    this.stackMove[slot] = 0
    this.stackEp[slot] = this.ep
    this.stackHalf[slot] = this.half
    this.stackH1[slot] = this.h1
    this.stackH2[slot] = this.h2
    if (this.ep >= 0) { this.h1 ^= ZE1[this.ep & 7]; this.h2 ^= ZE2[this.ep & 7] }
    this.ep = -1
    this.side = -this.side
    this.h1 ^= ZS1
    this.h2 ^= ZS2
    this.half += 1
  }

  unmakeNull() {
    const slot = --this.sp
    this.side = -this.side
    this.ep = this.stackEp[slot]
    this.half = this.stackHalf[slot]
    this.h1 = this.stackH1[slot]
    this.h2 = this.stackH2[slot]
  }

  legalMoves() {
    const buf = this.scratch
    const total = this.generate(buf, false)
    const legal = []
    for (let index = 0; index < total; index += 1) {
      const move = buf[index]
      if (this.makeMove(move)) {
        legal.push(move)
        this.unmakeMove()
      }
    }
    return legal
  }

  hasNonPawnMaterial(side) {
    const board = this.board
    for (let rank = 0; rank < 8; rank += 1) {
      for (let file = 0; file < 8; file += 1) {
        const piece = board[rank * 16 + file] * side
        if (piece >= N && piece <= Q) return true
      }
    }
    return false
  }

  isInsufficientMaterial() {
    const board = this.board
    let minors = 0
    for (let rank = 0; rank < 8; rank += 1) {
      for (let file = 0; file < 8; file += 1) {
        const type = Math.abs(board[rank * 16 + file])
        if (type === P || type === R || type === Q) return false
        if (type === N || type === B) minors += 1
      }
    }
    return minors <= 1
  }

  isRepetition() {
    const limit = Math.max(0, this.sp - this.half)
    for (let index = this.sp - 2; index >= limit; index -= 2) {
      if (this.stackH1[index] === this.h1 && this.stackH2[index] === this.h2) return true
    }
    return false
  }

  // Static evaluation in centipawns from the side to move's point of view.
  evaluate() {
    const board = this.board
    const counts = this._cnt.fill(0)
    const wLow = this._wLow.fill(8)
    const bHigh = this._bHigh.fill(-1)
    const wp = this._wp
    const bp = this._bp
    const wr = this._wr
    const br = this._br
    let nWP = 0; let nBP = 0; let nWR = 0; let nBR = 0
    let score = 0
    let nonPawn = 0
    let wBishops = 0; let bBishops = 0
    let wKing = 4; let bKing = 116
    for (let rank = 0; rank < 8; rank += 1) {
      for (let file = 0; file < 8; file += 1) {
        const square = rank * 16 + file
        const piece = board[square]
        if (piece === 0) continue
        if (piece > 0) {
          const index = rank * 8 + file
          if (piece === P) { score += 100 + PST[P][index]; counts[file] += 1; if (rank < wLow[file]) wLow[file] = rank; wp[nWP++] = square }
          else if (piece === K) wKing = square
          else {
            score += PIECE_VALUE[piece] + PST[piece][index]
            nonPawn += PIECE_VALUE[piece]
            if (piece === B) wBishops += 1
            else if (piece === R) wr[nWR++] = square
          }
        } else {
          const type = -piece
          const index = (7 - rank) * 8 + file
          if (type === P) { score -= 100 + PST[P][index]; counts[8 + file] += 1; if (rank > bHigh[file]) bHigh[file] = rank; bp[nBP++] = square }
          else if (type === K) bKing = square
          else {
            score -= PIECE_VALUE[type] + PST[type][index]
            nonPawn += PIECE_VALUE[type]
            if (type === B) bBishops += 1
            else if (type === R) br[nBR++] = square
          }
        }
      }
    }
    const middlegame = Math.min(1, nonPawn / 5200)
    const endgame = 1 - middlegame
    const wKingIndex = (wKing >> 4) * 8 + (wKing & 7)
    const bKingIndex = (7 - (bKing >> 4)) * 8 + (bKing & 7)
    score += middlegame * (KING_MG[wKingIndex] - KING_MG[bKingIndex]) + endgame * (KING_EG[wKingIndex] - KING_EG[bKingIndex])
    if (wBishops >= 2) score += 30
    if (bBishops >= 2) score -= 30

    for (let index = 0; index < nWP; index += 1) {
      const square = wp[index]
      const file = square & 7
      const rank = square >> 4
      if (counts[file] > 1) score -= 8
      if ((file === 0 || counts[file - 1] === 0) && (file === 7 || counts[file + 1] === 0)) score -= 10
      let passed = true
      for (let delta = -1; delta <= 1 && passed; delta += 1) {
        const other = file + delta
        if (other >= 0 && other <= 7 && bHigh[other] > rank) passed = false
      }
      if (passed) score += PASSED_BONUS[rank] * (1 + endgame * 0.6)
    }
    for (let index = 0; index < nBP; index += 1) {
      const square = bp[index]
      const file = square & 7
      const rank = square >> 4
      if (counts[8 + file] > 1) score += 8
      if ((file === 0 || counts[8 + file - 1] === 0) && (file === 7 || counts[8 + file + 1] === 0)) score += 10
      let passed = true
      for (let delta = -1; delta <= 1 && passed; delta += 1) {
        const other = file + delta
        if (other >= 0 && other <= 7 && wLow[other] < rank) passed = false
      }
      if (passed) score -= PASSED_BONUS[7 - rank] * (1 + endgame * 0.6)
    }
    for (let index = 0; index < nWR; index += 1) {
      const file = wr[index] & 7
      if (counts[file] === 0) score += counts[8 + file] === 0 ? 15 : 8
    }
    for (let index = 0; index < nBR; index += 1) {
      const file = br[index] & 7
      if (counts[8 + file] === 0) score -= counts[file] === 0 ? 15 : 8
    }
    // Pawn shield in front of the king (middlegame only).
    let shieldWhite = 0
    for (let rank = 1; rank <= 2; rank += 1) {
      for (let delta = -1; delta <= 1; delta += 1) {
        const square = wKing + rank * 16 + delta
        if (!(square & 0x88) && board[square] === P) shieldWhite += 1
      }
    }
    let shieldBlack = 0
    for (let rank = 1; rank <= 2; rank += 1) {
      for (let delta = -1; delta <= 1; delta += 1) {
        const square = bKing - rank * 16 + delta
        if (!(square & 0x88) && board[square] === -P) shieldBlack += 1
      }
    }
    score += middlegame * 7 * (shieldWhite - shieldBlack)
    score += this.side === 1 ? 10 : -10
    const rounded = Math.round(score)
    return this.side === 1 ? rounded : -rounded
  }
}

export function perft(board, depth) {
  if (depth === 0) return 1
  const buf = new Int32Array(256)
  const total = board.generate(buf, false)
  let nodes = 0
  for (let index = 0; index < total; index += 1) {
    const move = buf[index]
    if (!board.makeMove(move)) continue
    nodes += depth === 1 ? 1 : perft(board, depth - 1)
    board.unmakeMove()
  }
  return nodes
}

const MAX_PLY = 96

export class Searcher {
  constructor(board, { maxNodes = 50_000, maxTimeMs = 500, maxQuiescenceDepth = 8 } = {}) {
    this.board = board
    this.maxNodes = Math.max(1, Math.floor(maxNodes))
    this.deadline = Date.now() + Math.max(1, maxTimeMs)
    this.maxQuiescenceDepth = maxQuiescenceDepth
    this.nodes = 0
    this.stopped = false
    this.tt = new Map()
    this.killers = new Int32Array(MAX_PLY * 2 + 4)
    this.history = new Int32Array(128 * 128)
    this.moveBuffers = Array.from({ length: MAX_PLY + 24 }, () => new Int32Array(256))
    this.scoreBuffers = Array.from({ length: MAX_PLY + 24 }, () => new Int32Array(256))
  }

  tick() {
    this.nodes += 1
    if (this.nodes >= this.maxNodes || ((this.nodes & 511) === 0 && Date.now() >= this.deadline)) this.stopped = true
    return !this.stopped
  }

  scoreMoves(buf, scores, count, ttMove, ply) {
    const board = this.board.board
    const killerA = this.killers[ply * 2]
    const killerB = this.killers[ply * 2 + 1]
    for (let index = 0; index < count; index += 1) {
      const move = buf[index]
      let value = 0
      if (move === ttMove) value = 10_000_000
      else {
        const flags = move >>> 17
        const promotion = (move >> 14) & 7
        if (flags & F_CAPTURE) {
          const victim = flags & F_EP ? P : Math.abs(board[(move >> 7) & 127])
          const attacker = Math.abs(board[move & 127])
          value = 1_000_000 + PIECE_VALUE[victim] * 10 - attacker
        }
        if (promotion) value += 900_000 + PIECE_VALUE[promotion]
        if (!(flags & F_CAPTURE) && !promotion) {
          if (move === killerA) value = 800_000
          else if (move === killerB) value = 700_000
          else value = this.history[((move & 127) << 7) | ((move >> 7) & 127)]
        }
      }
      scores[index] = value
    }
  }

  pickMove(buf, scores, from, count) {
    let best = from
    for (let index = from + 1; index < count; index += 1) if (scores[index] > scores[best]) best = index
    if (best !== from) {
      const move = buf[best]; buf[best] = buf[from]; buf[from] = move
      const score = scores[best]; scores[best] = scores[from]; scores[from] = score
    }
    return buf[from]
  }

  quiescence(alpha, beta, ply, qply) {
    if (!this.tick()) return 0
    const board = this.board
    const inCheck = board.inCheck()
    let standPat = -INF
    if (!inCheck) {
      standPat = board.evaluate()
      if (standPat >= beta) return standPat
      if (standPat > alpha) alpha = standPat
      if (qply >= this.maxQuiescenceDepth || ply >= MAX_PLY) return standPat
    } else if (qply >= this.maxQuiescenceDepth + 4 || ply >= MAX_PLY) return board.evaluate()

    const buf = this.moveBuffers[ply]
    const scores = this.scoreBuffers[ply]
    const count = board.generate(buf, !inCheck)
    this.scoreMoves(buf, scores, count, 0, ply)
    let best = inCheck ? -INF : standPat
    let legal = 0
    for (let index = 0; index < count; index += 1) {
      const move = this.pickMove(buf, scores, index, count)
      if (!inCheck && !((move >> 14) & 7)) {
        const flags = move >>> 17
        const victim = flags & F_EP ? P : Math.abs(board.board[(move >> 7) & 127])
        if (standPat + PIECE_VALUE[victim] + 200 < alpha) continue
      }
      if (!board.makeMove(move)) continue
      legal += 1
      const score = -this.quiescence(-beta, -alpha, ply + 1, qply + 1)
      board.unmakeMove()
      if (this.stopped) return 0
      if (score > best) {
        best = score
        if (score > alpha) {
          alpha = score
          if (alpha >= beta) break
        }
      }
    }
    if (inCheck && legal === 0) return -MATE_SCORE + ply
    return best
  }

  negamax(depth, alpha, beta, ply, allowNull) {
    if (!this.tick()) return 0
    const board = this.board
    if (ply > 0) {
      if (board.half >= 100 || board.isRepetition() || board.isInsufficientMaterial()) return 0
    }
    if (ply >= MAX_PLY) return board.evaluate()
    const inCheck = board.inCheck()
    if (inCheck) depth += 1
    if (depth <= 0) return this.quiescence(alpha, beta, ply, 0)

    const originalAlpha = alpha
    const key = board.key()
    const entry = this.tt.get(key)
    let ttMove = 0
    if (entry) {
      ttMove = entry.move
      if (ply > 0 && entry.depth >= depth) {
        let ttScore = entry.score
        if (ttScore > MATE_BOUND) ttScore -= ply
        else if (ttScore < -MATE_BOUND) ttScore += ply
        if (entry.flag === 0) return ttScore
        if (entry.flag === 1 && ttScore > alpha) alpha = ttScore
        else if (entry.flag === 2 && ttScore < beta) beta = ttScore
        if (alpha >= beta) return ttScore
      }
    }

    if (allowNull && !inCheck && depth >= 3 && beta < MATE_BOUND && board.hasNonPawnMaterial(board.side)) {
      board.makeNull()
      const score = -this.negamax(depth - 3, -beta, -beta + 1, ply + 1, false)
      board.unmakeNull()
      if (this.stopped) return 0
      if (score >= beta) return beta
    }

    const buf = this.moveBuffers[ply]
    const scores = this.scoreBuffers[ply]
    const count = board.generate(buf, false)
    this.scoreMoves(buf, scores, count, ttMove, ply)
    let best = -INF
    let bestMove = 0
    let legal = 0
    for (let index = 0; index < count; index += 1) {
      const move = this.pickMove(buf, scores, index, count)
      if (!board.makeMove(move)) continue
      legal += 1
      const flags = move >>> 17
      const quiet = !(flags & F_CAPTURE) && !((move >> 14) & 7)
      let score
      if (legal === 1) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true)
      else {
        let reduction = 0
        if (depth >= 3 && legal > 3 && quiet && !inCheck && !board.inCheck()) reduction = legal > 8 ? 2 : 1
        score = -this.negamax(depth - 1 - reduction, -alpha - 1, -alpha, ply + 1, true)
        if (score > alpha && reduction > 0) score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1, true)
        if (score > alpha && score < beta) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true)
      }
      board.unmakeMove()
      if (this.stopped) return 0
      if (score > best) {
        best = score
        bestMove = move
        if (score > alpha) {
          alpha = score
          if (alpha >= beta) {
            if (quiet) {
              if (this.killers[ply * 2] !== move) { this.killers[ply * 2 + 1] = this.killers[ply * 2]; this.killers[ply * 2] = move }
              const slot = ((move & 127) << 7) | ((move >> 7) & 127)
              this.history[slot] = Math.min(400_000, this.history[slot] + depth * depth)
            }
            break
          }
        }
      }
    }
    if (legal === 0) return inCheck ? -MATE_SCORE + ply : 0
    if (this.tt.size > 400_000) this.tt.clear()
    let stored = best
    if (stored > MATE_BOUND) stored += ply
    else if (stored < -MATE_BOUND) stored -= ply
    this.tt.set(key, { depth, score: stored, flag: best <= originalAlpha ? 2 : best >= beta ? 1 : 0, move: bestMove })
    return best
  }

  // Searches every root move. Scores are exact for moves within `margin` of the best (and for `forced`);
  // anything worse is only an upper bound and is flagged `exact: false`.
  searchRoot(depth, moves, { margin = 0, forced = 0 } = {}) {
    const board = this.board
    let best = -INF
    const results = []
    for (const move of moves) {
      const lower = move === forced || best === -INF ? -INF : Math.max(-INF, best - margin)
      if (!board.makeMove(move)) continue
      const score = -this.negamax(depth - 1, -INF, -lower, 1, true)
      board.unmakeMove()
      if (this.stopped) return { completed: false, results, best }
      results.push({ move, score, exact: lower === -INF || score > lower })
      if (score > best) best = score
    }
    return { completed: true, results, best }
  }
}
