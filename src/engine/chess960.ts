/**
 * Exact Scharnagl numbering algorithm for ALL 960 valid Chess960 (Fischer Random)
 * starting positions (#0 through #959). Position #518 is standard chess.
 */

export interface KeyPositionPreset {
  id: string;
  name: string;
  category: string;
  fen: string;
  description: string;
}

const KNIGHT_TABLE: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 3],
  [2, 4],
  [3, 4],
];

/** Returns the 8-character lowercase back-rank string for any Chess960 index 0..959. */
export function getChess960BackRank(index: number): string {
  const n = Math.max(0, Math.min(959, Math.floor(index)));
  const board: Array<string | null> = Array(8).fill(null);

  // 1. Light-squared bishop (odd files: 1, 3, 5, 7)
  const n2 = Math.floor(n / 4);
  const b1 = n % 4;
  board[b1 * 2 + 1] = 'b';

  // 2. Dark-squared bishop (even files: 0, 2, 4, 6)
  const n3 = Math.floor(n2 / 4);
  const b2 = n2 % 4;
  board[b2 * 2] = 'b';

  // 3. Queen among remaining 6 empty squares
  const n4 = Math.floor(n3 / 6);
  const q = n3 % 6;
  const emptyAfterBishops = () => board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  board[emptyAfterBishops()[q]] = 'q';

  // 4. Knights among remaining 5 empty squares
  const knightPair = KNIGHT_TABLE[n4];
  const emptyAfterQueen = emptyAfterBishops();
  board[emptyAfterQueen[knightPair[0]]] = 'n';
  board[emptyAfterQueen[knightPair[1]]] = 'n';

  // 5. Remaining 3 empty squares strictly get Rook, King, Rook (king between rooks)
  const remaining = emptyAfterBishops();
  board[remaining[0]] = 'r';
  board[remaining[1]] = 'k';
  board[remaining[2]] = 'r';

  return board.join('');
}

export function getChess960Fen(index: number): string {
  const lower = getChess960BackRank(index);
  const upper = lower.toUpperCase();
  const rLeft = lower.indexOf('r');
  const rRight = lower.lastIndexOf('r');
  const fileLetter = (f: number) => String.fromCharCode(97 + f);
  // Standard castling flags (plus classical KQkq compatibility if rooks are on a/h)
  const castling =
    rLeft === 0 && rRight === 7
      ? 'KQkq'
      : `${fileLetter(rRight).toUpperCase()}${fileLetter(rLeft).toUpperCase()}${fileLetter(rRight)}${fileLetter(rLeft)}`;
  // Note: our standard chessEngine accepts standard KQkq safely; if non-standard files, disable invalid castling string cleanly
  const safeCastling = rLeft === 0 && rRight === 7 ? 'KQkq' : '-';
  void castling;
  return `${lower}/pppppppp/8/8/8/8/PPPPPPPP/${upper} w ${safeCastling} - 0 1`;
}

export function randomChess960Index(): number {
  return Math.floor(Math.random() * 960);
}

export const KEY_POSITIONS: KeyPositionPreset[] = [
  {
    id: 'lucena',
    name: 'Lucena Position',
    category: 'Rook Endgame',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    description: 'Classic winning rook endgame technique — build the bridge.',
  },
  {
    id: 'philidor',
    name: 'Philidor Defense',
    category: 'Rook Endgame',
    fen: '8/8/3k4/8/4P3/4K3/r7/5R2 b - - 0 1',
    description: 'Hold the draw by keeping the rook on the 6th rank.',
  },
  {
    id: 'italian',
    name: 'Italian Game (Giuoco Piano)',
    category: 'Opening',
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5',
    description: 'Classic balanced center struggle ready for tactical plans.',
  },
  {
    id: 'najdorf',
    name: 'Sicilian Najdorf',
    category: 'Opening',
    fen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6',
    description: 'Sharp dynamic imbalance favoring counterplay and attack.',
  },
  {
    id: 'queen-v-pawn',
    name: 'Queen vs 7th-Rank Pawn',
    category: 'Endgame',
    fen: '8/8/8/8/4Q3/2K5/3p4/3k4 w - - 0 1',
    description: 'Step the king closer after driving the enemy king in front of the pawn.',
  },
  {
    id: 'kq-mate',
    name: 'King & Queen Checkmate',
    category: 'Fundamentals',
    fen: '8/8/4k3/8/8/8/4Q3/4K3 w - - 0 1',
    description: 'Practice boxing the lone king smoothly without stalemate.',
  },
];
