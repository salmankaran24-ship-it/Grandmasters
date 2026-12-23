/**
 * Pure TypeScript chess engine mirroring :core:chess-engine.
 * Supports full legal move generation, castling, en passant, promotion,
 * Zobrist hashing, threefold repetition, 50-move rule, insufficient mating
 * material, strict 6-field FEN parsing/validation/serialization, SAN, and PGN.
 */

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface Piece {
  color: Color;
  type: PieceType;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessMove {
  from: number;
  to: number;
  piece: Piece;
  captured?: Piece;
  promotion?: PieceType;
  isEnPassant?: boolean;
  isCastling?: 'K' | 'Q';
  san?: string;
  uci: string;
}

export interface Position {
  board: (Piece | null)[]; // length 64, 0=a8 .. 63=h1
  turn: Color;
  castling: CastlingRights;
  epSquare: number | null; // target square index or null
  halfMoveClock: number;
  fullMoveNumber: number;
}

export type GameStatus =
  | { state: 'playing' }
  | { state: 'checkmate'; winner: Color }
  | { state: 'stalemate' }
  | { state: 'draw_repetition' }
  | { state: 'draw_fifty_move' }
  | { state: 'draw_insufficient' };

export const STARTING_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function squareToAlgebraic(sq: number): string {
  const f = sq % 8;
  const r = Math.floor(sq / 8);
  return `${FILES[f]}${RANKS[r]}`;
}

export function algebraicToSquare(alg: string): number | null {
  if (alg.length !== 2) return null;
  const f = alg.charCodeAt(0) - 97;
  const r = 8 - parseInt(alg[1], 10);
  if (f < 0 || f > 7 || r < 0 || r > 7 || Number.isNaN(r)) return null;
  return r * 8 + f;
}

export function opponent(c: Color): Color {
  return c === 'w' ? 'b' : 'w';
}

export function squareColor(sq: number): Color {
  const r = Math.floor(sq / 8);
  const f = sq % 8;
  return (r + f) % 2 === 0 ? 'w' : 'b';
}

export function pieceToChar(p: Piece): string {
  return p.color === 'w' ? p.type.toUpperCase() : p.type;
}

export function charToPiece(ch: string): Piece | null {
  const lower = ch.toLowerCase();
  if (!['p', 'n', 'b', 'r', 'q', 'k'].includes(lower)) return null;
  return {
    color: ch === lower ? 'b' : 'w',
    type: lower as PieceType,
  };
}

export function clonePosition(pos: Position): Position {
  return {
    board: pos.board.slice(),
    turn: pos.turn,
    castling: { ...pos.castling },
    epSquare: pos.epSquare,
    halfMoveClock: pos.halfMoveClock,
    fullMoveNumber: pos.fullMoveNumber,
  };
}

// Deterministic Zobrist hashing (BigInt 64-bit) using SplitMix64 PRNG
const ZOBRIST_PIECES: bigint[][] = [];
const ZOBRIST_CASTLE: bigint[] = [];
const ZOBRIST_EP: bigint[] = [];
let ZOBRIST_TURN = 0n;

(function initZobrist() {
  let state = 0x9e3779b97f4a7c15n;
  const nextRand = (): bigint => {
    state = (state + 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & 0xffffffffffffffffn;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & 0xffffffffffffffffn;
    return (z ^ (z >> 31n)) & 0xffffffffffffffffn;
  };
  for (let p = 0; p < 12; p++) {
    const row: bigint[] = [];
    for (let sq = 0; sq < 64; sq++) row.push(nextRand());
    ZOBRIST_PIECES.push(row);
  }
  for (let i = 0; i < 4; i++) ZOBRIST_CASTLE.push(nextRand());
  for (let f = 0; f < 8; f++) ZOBRIST_EP.push(nextRand());
  ZOBRIST_TURN = nextRand();
})();

const PIECE_INDEX: Record<string, number> = {
  wp: 0, wn: 1, wb: 2, wr: 3, wq: 4, wk: 5,
  bp: 6, bn: 7, bb: 8, br: 9, bq: 10, bk: 11,
};

export function computeZobristHash(pos: Position): string {
  let h = 0n;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (p) h ^= ZOBRIST_PIECES[PIECE_INDEX[p.color + p.type]][sq];
  }
  if (pos.turn === 'b') h ^= ZOBRIST_TURN;
  if (pos.castling.wK) h ^= ZOBRIST_CASTLE[0];
  if (pos.castling.wQ) h ^= ZOBRIST_CASTLE[1];
  if (pos.castling.bK) h ^= ZOBRIST_CASTLE[2];
  if (pos.castling.bQ) h ^= ZOBRIST_CASTLE[3];
  if (pos.epSquare !== null) h ^= ZOBRIST_EP[pos.epSquare % 8];
  return h.toString(16).padStart(16, '0');
}

export function parseFen(fen: string): { position?: Position; error?: string } {
  const trimmed = fen.trim();
  if (!trimmed) return { error: 'FEN string is empty.' };
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 6) {
    return {
      error: `FEN must contain exactly 6 space-separated fields (found ${parts.length}).`,
    };
  }
  const [placement, turnStr, castleStr, epStr, halfStr, fullStr] = parts;
  const rows = placement.split('/');
  if (rows.length !== 8) {
    return { error: `Piece placement must have 8 ranks (found ${rows.length}).` };
  }

  const board: (Piece | null)[] = new Array(64).fill(null);
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        f += parseInt(ch, 10);
      } else {
        const piece = charToPiece(ch);
        if (!piece) {
          return { error: `Invalid piece character '${ch}' on rank ${8 - r}.` };
        }
        if (f >= 8) {
          return { error: `Rank ${8 - r} overflows 8 files.` };
        }
        board[r * 8 + f] = piece;
        f++;
      }
    }
    if (f !== 8) {
      return { error: `Rank ${8 - r} has ${f} squares instead of 8.` };
    }
  }

  if (turnStr !== 'w' && turnStr !== 'b') {
    return { error: `Active color must be 'w' or 'b' (found '${turnStr}').` };
  }

  const castling: CastlingRights = { wK: false, wQ: false, bK: false, bQ: false };
  if (castleStr !== '-') {
    if (!/^[KQkq]+$/.test(castleStr)) {
      return { error: `Invalid castling rights '${castleStr}'.` };
    }
    castling.wK = castleStr.includes('K');
    castling.wQ = castleStr.includes('Q');
    castling.bK = castleStr.includes('k');
    castling.bQ = castleStr.includes('q');
  }

  let epSquare: number | null = null;
  if (epStr !== '-') {
    const parsed = algebraicToSquare(epStr);
    if (parsed === null || (Math.floor(parsed / 8) !== 2 && Math.floor(parsed / 8) !== 5)) {
      return { error: `Invalid en passant square '${epStr}'.` };
    }
    epSquare = parsed;
  }

  if (!/^\d+$/.test(halfStr)) {
    return { error: `Invalid halfmove clock '${halfStr}'.` };
  }
  const halfMoveClock = parseInt(halfStr, 10);

  if (!/^\d+$/.test(fullStr) || parseInt(fullStr, 10) < 1) {
    return { error: `Invalid fullmove number '${fullStr}' (must be >= 1).` };
  }
  const fullMoveNumber = parseInt(fullStr, 10);

  const pos: Position = {
    board,
    turn: turnStr,
    castling,
    epSquare,
    halfMoveClock,
    fullMoveNumber,
  };

  const validationError = validatePositionLegality(pos);
  if (validationError) return { error: validationError };

  return { position: pos };
}

export function validatePositionLegality(pos: Position): string | null {
  let wKings = 0;
  let bKings = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (!p) continue;
    const rank = Math.floor(sq / 8);
    if (p.type === 'k') {
      if (p.color === 'w') wKings++;
      else bKings++;
    }
    if (p.type === 'p' && (rank === 0 || rank === 7)) {
      return `Illegal pawn found on rank ${8 - rank}.`;
    }
  }
  if (wKings !== 1) return `Position must have exactly 1 White king (found ${wKings}).`;
  if (bKings !== 1) return `Position must have exactly 1 Black king (found ${bKings}).`;
  if (isInCheck(pos, opponent(pos.turn))) {
    return `Side not to move (${opponent(pos.turn) === 'w' ? 'White' : 'Black'}) cannot already be in check.`;
  }
  return null;
}

export function toFen(pos: Position): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.board[r * 8 + f];
      if (!p) empty++;
      else {
        if (empty > 0) {
          row += empty;
          empty = 0;
        }
        row += pieceToChar(p);
      }
    }
    if (empty > 0) row += empty;
    rows.push(row);
  }
  let castle = '';
  if (pos.castling.wK) castle += 'K';
  if (pos.castling.wQ) castle += 'Q';
  if (pos.castling.bK) castle += 'k';
  if (pos.castling.bQ) castle += 'q';
  if (!castle) castle = '-';
  const ep = pos.epSquare !== null ? squareToAlgebraic(pos.epSquare) : '-';
  return `${rows.join('/')} ${pos.turn} ${castle} ${ep} ${pos.halfMoveClock} ${pos.fullMoveNumber}`;
}

export function findKing(pos: Position, color: Color): number {
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (p && p.color === color && p.type === 'k') return sq;
  }
  return -1;
}

const KNIGHT_OFFSETS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const KING_OFFSETS = [
  [-1, -1], [-1, 0], [-1, 1], [0, -1],
  [0, 1], [1, -1], [1, 0], [1, 1],
];

export function isSquareAttacked(pos: Position, sq: number, byColor: Color): boolean {
  const tr = Math.floor(sq / 8);
  const tf = sq % 8;

  // Pawns
  const pawnRow = byColor === 'w' ? tr + 1 : tr - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    for (const df of [-1, 1]) {
      const pf = tf + df;
      if (pf >= 0 && pf < 8) {
        const p = pos.board[pawnRow * 8 + pf];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
  }

  // Knights
  for (const [dr, df] of KNIGHT_OFFSETS) {
    const nr = tr + dr;
    const nf = tf + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // Kings
  for (const [dr, df] of KING_OFFSETS) {
    const nr = tr + dr;
    const nf = tf + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p && p.color === byColor && p.type === 'k') return true;
    }
  }

  // Bishops / Queens
  for (const [dr, df] of BISHOP_DIRS) {
    let nr = tr + dr;
    let nf = tf + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nf += df;
    }
  }

  // Rooks / Queens
  for (const [dr, df] of ROOK_DIRS) {
    let nr = tr + dr;
    let nf = tf + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nf += df;
    }
  }

  return false;
}

export function isInCheck(pos: Position, color: Color): boolean {
  const k = findKing(pos, color);
  if (k === -1) return false;
  return isSquareAttacked(pos, k, opponent(color));
}

function makeMoveObj(
  from: number,
  to: number,
  piece: Piece,
  extras: Partial<Omit<ChessMove, 'from' | 'to' | 'piece' | 'uci'>> = {}
): ChessMove {
  const promoChar = extras.promotion ?? '';
  return {
    from,
    to,
    piece,
    ...extras,
    uci: `${squareToAlgebraic(from)}${squareToAlgebraic(to)}${promoChar}`,
  };
}

export function generatePseudoLegalMoves(pos: Position): ChessMove[] {
  const moves: ChessMove[] = [];
  const turn = pos.turn;
  const enemy = opponent(turn);

  for (let sq = 0; sq < 64; sq++) {
    const piece = pos.board[sq];
    if (!piece || piece.color !== turn) continue;
    const r = Math.floor(sq / 8);
    const f = sq % 8;

    if (piece.type === 'p') {
      const dir = turn === 'w' ? -1 : 1;
      const startRank = turn === 'w' ? 6 : 1;
      const promoRank = turn === 'w' ? 0 : 7;

      // Forward 1
      const nr = r + dir;
      if (nr >= 0 && nr < 8) {
        const fwd = nr * 8 + f;
        if (!pos.board[fwd]) {
          if (nr === promoRank) {
            for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
              moves.push(makeMoveObj(sq, fwd, piece, { promotion: promo }));
            }
          } else {
            moves.push(makeMoveObj(sq, fwd, piece));
            // Forward 2
            if (r === startRank) {
              const fwd2 = (r + dir * 2) * 8 + f;
              if (!pos.board[fwd2]) moves.push(makeMoveObj(sq, fwd2, piece));
            }
          }
        }
        // Captures + En Passant
        for (const df of [-1, 1]) {
          const nf = f + df;
          if (nf < 0 || nf > 7) continue;
          const cap = nr * 8 + nf;
          const target = pos.board[cap];
          if (target && target.color === enemy) {
            if (nr === promoRank) {
              for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
                moves.push(makeMoveObj(sq, cap, piece, { captured: target, promotion: promo }));
              }
            } else {
              moves.push(makeMoveObj(sq, cap, piece, { captured: target }));
            }
          } else if (cap === pos.epSquare) {
            const epVictim = pos.board[r * 8 + nf] ?? { color: enemy, type: 'p' };
            moves.push(makeMoveObj(sq, cap, piece, { captured: epVictim, isEnPassant: true }));
          }
        }
      }
    } else if (piece.type === 'n') {
      for (const [dr, df] of KNIGHT_OFFSETS) {
        const nr = r + dr;
        const nf = f + df;
        if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
        const dest = nr * 8 + nf;
        const target = pos.board[dest];
        if (!target || target.color === enemy) {
          moves.push(makeMoveObj(sq, dest, piece, target ? { captured: target } : {}));
        }
      }
    } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
      const dirs =
        piece.type === 'b'
          ? BISHOP_DIRS
          : piece.type === 'r'
            ? ROOK_DIRS
            : [...BISHOP_DIRS, ...ROOK_DIRS];
      for (const [dr, df] of dirs) {
        let nr = r + dr;
        let nf = f + df;
        while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
          const dest = nr * 8 + nf;
          const target = pos.board[dest];
          if (!target) {
            moves.push(makeMoveObj(sq, dest, piece));
          } else {
            if (target.color === enemy) {
              moves.push(makeMoveObj(sq, dest, piece, { captured: target }));
            }
            break;
          }
          nr += dr;
          nf += df;
        }
      }
    } else if (piece.type === 'k') {
      for (const [dr, df] of KING_OFFSETS) {
        const nr = r + dr;
        const nf = f + df;
        if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
        const dest = nr * 8 + nf;
        const target = pos.board[dest];
        if (!target || target.color === enemy) {
          moves.push(makeMoveObj(sq, dest, piece, target ? { captured: target } : {}));
        }
      }
      // Castling
      if (turn === 'w' && sq === 60 && !isSquareAttacked(pos, 60, 'b')) {
        if (
          pos.castling.wK &&
          !pos.board[61] &&
          !pos.board[62] &&
          pos.board[63]?.type === 'r' &&
          pos.board[63]?.color === 'w' &&
          !isSquareAttacked(pos, 61, 'b') &&
          !isSquareAttacked(pos, 62, 'b')
        ) {
          moves.push(makeMoveObj(60, 62, piece, { isCastling: 'K' }));
        }
        if (
          pos.castling.wQ &&
          !pos.board[59] &&
          !pos.board[58] &&
          !pos.board[57] &&
          pos.board[56]?.type === 'r' &&
          pos.board[56]?.color === 'w' &&
          !isSquareAttacked(pos, 59, 'b') &&
          !isSquareAttacked(pos, 58, 'b')
        ) {
          moves.push(makeMoveObj(60, 58, piece, { isCastling: 'Q' }));
        }
      } else if (turn === 'b' && sq === 4 && !isSquareAttacked(pos, 4, 'w')) {
        if (
          pos.castling.bK &&
          !pos.board[5] &&
          !pos.board[6] &&
          pos.board[7]?.type === 'r' &&
          pos.board[7]?.color === 'b' &&
          !isSquareAttacked(pos, 5, 'w') &&
          !isSquareAttacked(pos, 6, 'w')
        ) {
          moves.push(makeMoveObj(4, 6, piece, { isCastling: 'K' }));
        }
        if (
          pos.castling.bQ &&
          !pos.board[3] &&
          !pos.board[2] &&
          !pos.board[1] &&
          pos.board[0]?.type === 'r' &&
          pos.board[0]?.color === 'b' &&
          !isSquareAttacked(pos, 3, 'w') &&
          !isSquareAttacked(pos, 2, 'w')
        ) {
          moves.push(makeMoveObj(4, 2, piece, { isCastling: 'Q' }));
        }
      }
    }
  }

  return moves;
}

export function applyMove(pos: Position, move: ChessMove): Position {
  const next = clonePosition(pos);
  const movedPiece = next.board[move.from];
  if (!movedPiece) return next;

  next.board[move.from] = null;
  if (move.isEnPassant) {
    const captureSq = Math.floor(move.from / 8) * 8 + (move.to % 8);
    next.board[captureSq] = null;
  }

  next.board[move.to] = move.promotion
    ? { color: movedPiece.color, type: move.promotion }
    : movedPiece;

  if (move.isCastling === 'K') {
    if (movedPiece.color === 'w') {
      next.board[61] = next.board[63];
      next.board[63] = null;
    } else {
      next.board[5] = next.board[7];
      next.board[7] = null;
    }
  } else if (move.isCastling === 'Q') {
    if (movedPiece.color === 'w') {
      next.board[59] = next.board[56];
      next.board[56] = null;
    } else {
      next.board[3] = next.board[0];
      next.board[0] = null;
    }
  }

  // Update castling rights
  if (move.from === 60 || move.to === 60) { next.castling.wK = false; next.castling.wQ = false; }
  if (move.from === 4 || move.to === 4) { next.castling.bK = false; next.castling.bQ = false; }
  if (move.from === 63 || move.to === 63) next.castling.wK = false;
  if (move.from === 56 || move.to === 56) next.castling.wQ = false;
  if (move.from === 7 || move.to === 7) next.castling.bK = false;
  if (move.from === 0 || move.to === 0) next.castling.bQ = false;

  // En passant target
  if (movedPiece.type === 'p' && Math.abs(move.to - move.from) === 16) {
    next.epSquare = (move.from + move.to) / 2;
  } else {
    next.epSquare = null;
  }

  if (movedPiece.type === 'p' || move.captured) next.halfMoveClock = 0;
  else next.halfMoveClock += 1;

  if (pos.turn === 'b') next.fullMoveNumber += 1;
  next.turn = opponent(pos.turn);
  return next;
}

export function generateLegalMoves(pos: Position): ChessMove[] {
  const pseudo = generatePseudoLegalMoves(pos);
  const legal: ChessMove[] = [];
  for (const m of pseudo) {
    const next = applyMove(pos, m);
    if (!isInCheck(next, pos.turn)) {
      legal.push(m);
    }
  }
  return legal;
}

export function generateLegalMovesWithSan(pos: Position): ChessMove[] {
  const legal = generateLegalMoves(pos);
  return legal.map((m) => ({
    ...m,
    san: computeSan(pos, m, legal),
  }));
}

export function computeSan(pos: Position, move: ChessMove, allLegal?: ChessMove[]): string {
  const legal = allLegal ?? generateLegalMoves(pos);
  let san = '';
  if (move.isCastling === 'K') {
    san = 'O-O';
  } else if (move.isCastling === 'Q') {
    san = 'O-O-O';
  } else if (move.piece.type === 'p') {
    if (move.captured || move.isEnPassant) {
      san += FILES[move.from % 8] + 'x';
    }
    san += squareToAlgebraic(move.to);
    if (move.promotion) san += '=' + move.promotion.toUpperCase();
  } else {
    san += move.piece.type.toUpperCase();
    const ambig = legal.filter(
      (other) =>
        other.piece.type === move.piece.type &&
        other.to === move.to &&
        other.from !== move.from
    );
    if (ambig.length > 0) {
      const sameFile = ambig.some((o) => o.from % 8 === move.from % 8);
      const sameRank = ambig.some((o) => Math.floor(o.from / 8) === Math.floor(move.from / 8));
      if (!sameFile) san += FILES[move.from % 8];
      else if (!sameRank) san += RANKS[Math.floor(move.from / 8)];
      else san += squareToAlgebraic(move.from);
    }
    if (move.captured) san += 'x';
    san += squareToAlgebraic(move.to);
  }

  const next = applyMove(pos, move);
  if (isInCheck(next, next.turn)) {
    const replies = generateLegalMoves(next);
    san += replies.length === 0 ? '#' : '+';
  }
  return san;
}

export function isInsufficientMaterial(pos: Position): boolean {
  const pieces: { sq: number; piece: Piece }[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (p && p.type !== 'k') pieces.push({ sq, piece: p });
  }
  if (pieces.length === 0) return true; // K vs K
  if (pieces.length === 1) {
    const t = pieces[0].piece.type;
    return t === 'n' || t === 'b'; // K+N vs K, K+B vs K
  }
  if (pieces.length === 2) {
    const [a, b] = pieces;
    if (a.piece.type === 'b' && b.piece.type === 'b' && a.piece.color !== b.piece.color) {
      return squareColor(a.sq) === squareColor(b.sq);
    }
  }
  return false;
}

export function canSideMateWithMaterial(pos: Position, side: Color): boolean {
  let bishops = 0;
  let knights = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (!p || p.color !== side) continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return true;
    if (p.type === 'b') bishops++;
    if (p.type === 'n') knights++;
  }
  return bishops >= 2 || (bishops >= 1 && knights >= 1) || knights >= 3;
}

export function getGameStatus(pos: Position, hashHistory: string[]): GameStatus {
  const legal = generateLegalMoves(pos);
  if (legal.length === 0) {
    if (isInCheck(pos, pos.turn)) {
      return { state: 'checkmate', winner: opponent(pos.turn) };
    }
    return { state: 'stalemate' };
  }
  if (isInsufficientMaterial(pos)) return { state: 'draw_insufficient' };
  if (pos.halfMoveClock >= 100) return { state: 'draw_fifty_move' };
  const currentHash = computeZobristHash(pos);
  let count = 0;
  for (const h of hashHistory) {
    if (h === currentHash) count++;
  }
  if (count >= 3) return { state: 'draw_repetition' };
  return { state: 'playing' };
}

export function findMoveByUci(pos: Position, uci: string): ChessMove | null {
  const clean = uci.trim().toLowerCase();
  if (clean.length < 4) return null;
  const legal = generateLegalMovesWithSan(pos);
  return legal.find((m) => m.uci === clean) ?? null;
}

export function findMoveBySan(pos: Position, rawSan: string): ChessMove | null {
  const cleaned = rawSan
    .trim()
    .replace(/[+#!?]+$/g, '')
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O');
  const legal = generateLegalMovesWithSan(pos);
  for (const m of legal) {
    const mSan = (m.san ?? '').replace(/[+#!?]+$/g, '');
    if (mSan === cleaned) return m;
  }
  return null;
}

export interface ParsedPgn {
  headers: Record<string, string>;
  moves: ChessMove[];
  positions: Position[]; // positions[0] = start, positions[i+1] = after moves[i]
  comments: Record<number, string>; // moveIndex -> comment
  nags: Record<number, string>;
  error?: string;
}

export function parsePgn(pgn: string): ParsedPgn {
  const headers: Record<string, string> = {};
  const tagRegex = /\[([A-Za-z0-9_]+)\s+"([^"]*)"\]/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(pgn)) !== null) {
    headers[match[1]] = match[2];
  }

  const startFen = headers['FEN'] || STARTING_FEN;
  const parsedStart = parseFen(startFen);
  if (!parsedStart.position) {
    return {
      headers,
      moves: [],
      positions: [],
      comments: {},
      nags: {},
      error: parsedStart.error ?? 'Invalid FEN header in PGN.',
    };
  }

  // Strip header lines
  let body = pgn.replace(/\[[^\]]*\]/g, ' ');
  // Remove recursive variations (...) cleanly
  let prevLen = -1;
  while (body.length !== prevLen) {
    prevLen = body.length;
    body = body.replace(/\([^()]*\)/g, ' ');
  }

  // Tokenize keeping {comments}, $NAGs, and SAN tokens
  const tokens = body.match(/\{[^}]*\}|\$\d+|1\/2-1\/2|1-0|0-1|\*|\d+\.+|[A-Za-z0-9+#=xO-]+/g) ?? [];
  const moves: ChessMove[] = [];
  const positions: Position[] = [parsedStart.position];
  const comments: Record<number, string> = {};
  const nags: Record<number, string> = {};
  let current = parsedStart.position;

  for (const tok of tokens) {
    if (tok.startsWith('{') && tok.endsWith('}')) {
      if (moves.length > 0) {
        comments[moves.length - 1] = tok.slice(1, -1).trim();
      }
      continue;
    }
    if (tok.startsWith('$')) {
      if (moves.length > 0) nags[moves.length - 1] = tok;
      continue;
    }
    if (tok === '1-0' || tok === '0-1' || tok === '1/2-1/2' || tok === '*') break;
    if (/^\d+\.+$/.test(tok)) continue; // move numbers like 1. or 1...

    const move = findMoveBySan(current, tok) ?? findMoveByUci(current, tok);
    if (!move) {
      return {
        headers,
        moves,
        positions,
        comments,
        nags,
        error: `Could not parse move '${tok}' at ply ${moves.length + 1}.`,
      };
    }
    moves.push(move);
    current = applyMove(current, move);
    positions.push(current);
  }

  return { headers, moves, positions, comments, nags };
}

export function exportPgn(
  moves: ChessMove[],
  headers: Partial<Record<string, string>> = {},
  result = '*'
): string {
  const defaultHeaders: Record<string, string> = {
    Event: 'Grandmaster Studio Match',
    Site: 'Offline',
    Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
    Round: '1',
    White: 'Player',
    Black: 'Engine',
    Result: result,
    ...headers,
  };
  const headerBlock = Object.entries(defaultHeaders)
    .map(([k, v]) => `[${k} "${v}"]`)
    .join('\n');

  const moveParts: string[] = [];
  for (let i = 0; i < moves.length; i++) {
    if (i % 2 === 0) moveParts.push(`${Math.floor(i / 2) + 1}.`);
    moveParts.push(moves[i].san ?? moves[i].uci);
  }
  moveParts.push(result);
  return `${headerBlock}\n\n${moveParts.join(' ')}`;
}

// Compact ECO opening detector for immediate offline recognition
const ECO_OPENINGS: { moves: string; eco: string; name: string }[] = [
  { moves: 'e4 e5 Nf3 Nc6 Bb5 a6', eco: 'C70', name: 'Ruy Lopez: Morphy Defense' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5', eco: 'C60', name: 'Ruy Lopez (Spanish Opening)' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5', eco: 'C50', name: 'Italian Game: Giuoco Piano' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6', eco: 'C55', name: 'Two Knights Defense' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4', eco: 'C50', name: 'Italian Game' },
  { moves: 'e4 e5 Nf3 Nc6 d4', eco: 'C44', name: 'Scotch Game' },
  { moves: 'e4 e5 Nf3 Nf6', eco: 'C42', name: 'Petrov Defense' },
  { moves: 'e4 e5 f4', eco: 'C30', name: 'King\'s Gambit' },
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', eco: 'B90', name: 'Sicilian Defense: Najdorf' },
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', eco: 'B70', name: 'Sicilian Defense: Dragon' },
  { moves: 'e4 c5 Nf3 Nc6', eco: 'B30', name: 'Sicilian Defense: Old/Rossolimo' },
  { moves: 'e4 c5 Nf3', eco: 'B27', name: 'Sicilian Defense' },
  { moves: 'e4 c5', eco: 'B20', name: 'Sicilian Defense' },
  { moves: 'e4 e6 d4 d5', eco: 'C00', name: 'French Defense' },
  { moves: 'e4 e6', eco: 'C00', name: 'French Defense' },
  { moves: 'e4 c6 d4 d5', eco: 'B10', name: 'Caro-Kann Defense' },
  { moves: 'e4 c6', eco: 'B10', name: 'Caro-Kann Defense' },
  { moves: 'e4 d5', eco: 'B01', name: 'Scandinavian Defense' },
  { moves: 'e4 d6', eco: 'B07', name: 'Pirc Defense' },
  { moves: 'd4 d5 c4 e6', eco: 'D30', name: 'Queen\'s Gambit Declined' },
  { moves: 'd4 d5 c4 c6', eco: 'D10', name: 'Slav Defense' },
  { moves: 'd4 d5 c4 dxc4', eco: 'D20', name: 'Queen\'s Gambit Accepted' },
  { moves: 'd4 d5 c4', eco: 'D06', name: 'Queen\'s Gambit' },
  { moves: 'd4 d5 Bf4', eco: 'D00', name: 'London System' },
  { moves: 'd4 Nf6 c4 g6 Nc3 Bg7', eco: 'E60', name: 'King\'s Indian Defense' },
  { moves: 'd4 Nf6 c4 e6 Nc3 Bb4', eco: 'E20', name: 'Nimzo-Indian Defense' },
  { moves: 'd4 Nf6 c4 e6', eco: 'E00', name: 'Indian Game' },
  { moves: 'd4 Nf6 Bf4', eco: 'A45', name: 'London System' },
  { moves: 'c4', eco: 'A10', name: 'English Opening' },
  { moves: 'Nf3', eco: 'A04', name: 'Réti Opening' },
  { moves: 'e4', eco: 'B00', name: 'King\'s Pawn Opening' },
  { moves: 'd4', eco: 'A40', name: 'Queen\'s Pawn Opening' },
];

export function detectOpening(moves: ChessMove[]): { eco: string; name: string } {
  const sanLine = moves
    .slice(0, 12)
    .map((m) => (m.san ?? '').replace(/[+#!?]+$/g, ''))
    .join(' ');
  for (const op of ECO_OPENINGS) {
    if (sanLine === op.moves || sanLine.startsWith(op.moves + ' ')) {
      return { eco: op.eco, name: op.name };
    }
  }
  return { eco: 'A00', name: moves.length === 0 ? 'Starting Position' : 'Uncommon Opening' };
}

export function getCapturedMaterial(pos: Position): {
  whiteCaptured: PieceType[];
  blackCaptured: PieceType[];
  materialDelta: number; // + for White advantage
} {
  const startCounts: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const wCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const bCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const p of pos.board) {
    if (!p) continue;
    if (p.color === 'w') wCounts[p.type]++;
    else bCounts[p.type]++;
  }
  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
  const vals: Record<PieceType, number> = { q: 9, r: 5, b: 3, n: 3, p: 1, k: 0 };
  const whiteCaptured: PieceType[] = [];
  const blackCaptured: PieceType[] = [];
  let materialDelta = 0;

  for (const t of order) {
    const missingB = Math.max(0, startCounts[t] - bCounts[t]);
    const missingW = Math.max(0, startCounts[t] - wCounts[t]);
    for (let i = 0; i < missingB; i++) whiteCaptured.push(t);
    for (let i = 0; i < missingW; i++) blackCaptured.push(t);
    materialDelta += (wCounts[t] - bCounts[t]) * vals[t];
  }
  return { whiteCaptured, blackCaptured, materialDelta };
}
