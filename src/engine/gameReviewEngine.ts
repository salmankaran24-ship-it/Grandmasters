/**
 * Post-Game Review Engine — Exact Chess.com Game Review palette & 11-tier
 * classification taxonomy sampled directly from ScreenRecording_12-23-2026_05-50-16.
 *
 * Includes:
 * - Brilliant (!! #3CAB92), Great (! #6688AD), Tricky (!? #6354C0), Best (★ #6AA043),
 *   Excellent (👍 #7FA64B), Good (✓ #849B7A), Book (#C48858), Inaccuracy (?! #D2AB47),
 *   Mistake (? #CA8858), Miss (× #C75147), Blunder (?? #E03739)
 * - Blue Skill Star (#3592C7) badges with contextual floating pill labels
 *   ("Develops Pieces", "Recaptures", "King Safety", "Creates Threats", etc.)
 * - Even depth-2 MultiPV analysis eliminating odd/even horizon oscillation
 * - Zero mate-score false loss bug when delivering checkmate
 */

import {
  type ChessMove,
  type Color,
  type Position,
  STARTING_FEN,
  applyMove,
  detectOpening,
  generateLegalMovesWithSan,
  isInCheck,
  parseFen,
  toFen,
} from './chessEngine';
import {
  acplToAccuracy,
  analyzeMultiPv,
  formatEvalScore,
} from './aiEngine';

export type ReviewBadgeKind =
  | 'brilliant'
  | 'great'
  | 'tricky'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface ReviewBadgeStyle {
  kind: ReviewBadgeKind;
  label: string;
  symbol: string;
  /** Exact video-sampled circular badge background */
  color: string;
  /** Move text color in the dark notation table */
  textColor: string;
  /** Destination square tint (exact video highlights) */
  squareLight: string;
  squareDark: string;
  /** Origin square tint */
  fromLight: string;
  fromDark: string;
  /** Primary arrow accent */
  arrowColor: string;
  /** Best/counter arrow accent (e.g., green on inaccuracy/mistake, cyan on blunder) */
  bestArrowColor: string;
  /** Short headline suffix */
  headline: string;
  /** Show Retry button in bottom toolbar */
  isRetryable: boolean;
}

export const SKILL_STAR_COLOR = '#3592C7';

export const REVIEW_BADGE_STYLES: Record<ReviewBadgeKind, ReviewBadgeStyle> = {
  brilliant: {
    kind: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#3CAB92',
    textColor: '#3CAB92',
    squareLight: 'rgba(60, 171, 146, 0.56)',
    squareDark: 'rgba(42, 145, 122, 0.62)',
    fromLight: 'rgba(60, 171, 146, 0.34)',
    fromDark: 'rgba(42, 145, 122, 0.38)',
    arrowColor: '#3CAB92',
    bestArrowColor: '#3CAB92',
    headline: 'is a brilliant move',
    isRetryable: false,
  },
  great: {
    kind: 'great',
    label: 'Great',
    symbol: '!',
    color: '#6688AD',
    textColor: '#7EA3C9',
    // Exact sampled coral-terracotta dest (#D59176) + slate-blue origin
    squareLight: 'rgba(213, 145, 118, 0.72)',
    squareDark: 'rgba(186, 116, 88, 0.76)',
    fromLight: 'rgba(130, 162, 184, 0.58)',
    fromDark: 'rgba(110, 142, 166, 0.62)',
    arrowColor: '#E2B332',
    bestArrowColor: '#6AA043',
    headline: 'is a great move',
    isRetryable: false,
  },
  tricky: {
    kind: 'tricky',
    label: 'Tricky',
    symbol: '!?',
    color: '#6354C0',
    textColor: '#8F82E3',
    squareLight: 'rgba(99, 84, 192, 0.50)',
    squareDark: 'rgba(79, 66, 164, 0.58)',
    fromLight: 'rgba(99, 84, 192, 0.28)',
    fromDark: 'rgba(79, 66, 164, 0.34)',
    arrowColor: '#E2B332',
    bestArrowColor: '#6AA043',
    headline: 'is a tricky move',
    isRetryable: false,
  },
  best: {
    kind: 'best',
    label: 'Best',
    symbol: '★',
    color: '#6AA043',
    textColor: '#79B443',
    squareLight: 'rgba(148, 191, 88, 0.58)',
    squareDark: 'rgba(118, 162, 68, 0.62)',
    fromLight: 'rgba(148, 191, 88, 0.34)',
    fromDark: 'rgba(118, 162, 68, 0.38)',
    arrowColor: '#6AA043',
    bestArrowColor: '#6AA043',
    headline: 'is best',
    isRetryable: false,
  },
  excellent: {
    kind: 'excellent',
    label: 'Excellent',
    symbol: 'thumbs',
    color: '#7FA64B',
    textColor: '#96BC4B',
    squareLight: 'rgba(140, 178, 86, 0.50)',
    squareDark: 'rgba(114, 148, 68, 0.54)',
    fromLight: 'rgba(140, 178, 86, 0.30)',
    fromDark: 'rgba(114, 148, 68, 0.34)',
    arrowColor: '#E2B332',
    bestArrowColor: '#6AA043',
    headline: 'is excellent',
    isRetryable: false,
  },
  good: {
    kind: 'good',
    label: 'Good',
    symbol: 'check',
    color: '#849B7A',
    textColor: '#E5E3DF',
    squareLight: 'rgba(242, 236, 128, 0.48)',
    squareDark: 'rgba(182, 194, 72, 0.52)',
    fromLight: 'rgba(242, 236, 128, 0.30)',
    fromDark: 'rgba(182, 194, 72, 0.34)',
    arrowColor: '#E2B332',
    bestArrowColor: '#6AA043',
    headline: 'is good',
    isRetryable: false,
  },
  book: {
    kind: 'book',
    label: 'Book',
    symbol: 'book',
    color: '#C48858',
    textColor: '#E8E6E1',
    squareLight: 'rgba(213, 160, 118, 0.66)',
    squareDark: 'rgba(184, 128, 88, 0.70)',
    fromLight: 'rgba(213, 160, 118, 0.48)',
    fromDark: 'rgba(184, 128, 88, 0.52)',
    arrowColor: '#E2B332',
    bestArrowColor: '#6AA043',
    headline: 'is a book move',
    isRetryable: false,
  },
  inaccuracy: {
    kind: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#D2AB47',
    textColor: '#E5C158',
    // Exact sampled golden-mustard highlight (#E0B437)
    squareLight: 'rgba(224, 180, 55, 0.62)',
    squareDark: 'rgba(198, 152, 38, 0.66)',
    fromLight: 'rgba(224, 180, 55, 0.36)',
    fromDark: 'rgba(198, 152, 38, 0.40)',
    arrowColor: '#E04E45',
    bestArrowColor: '#6AA043',
    headline: 'is an inaccuracy',
    isRetryable: true,
  },
  mistake: {
    kind: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#CA8858',
    textColor: '#DE914F',
    squareLight: 'rgba(240, 182, 88, 0.62)',
    squareDark: 'rgba(212, 140, 56, 0.66)',
    fromLight: 'rgba(240, 182, 88, 0.36)',
    fromDark: 'rgba(212, 140, 56, 0.40)',
    arrowColor: '#E04E45',
    bestArrowColor: '#6AA043',
    headline: 'is a mistake',
    isRetryable: true,
  },
  miss: {
    kind: 'miss',
    label: 'Miss',
    symbol: '×',
    color: '#C75147',
    textColor: '#D46258',
    squareLight: 'rgba(199, 81, 71, 0.62)',
    squareDark: 'rgba(172, 64, 56, 0.66)',
    fromLight: 'rgba(199, 81, 71, 0.34)',
    fromDark: 'rgba(172, 64, 56, 0.38)',
    arrowColor: '#E04E45',
    bestArrowColor: '#58BFE2',
    headline: 'is a miss',
    isRetryable: true,
  },
  blunder: {
    kind: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#E03739',
    textColor: '#E54B4D',
    squareLight: 'rgba(224, 55, 57, 0.62)',
    squareDark: 'rgba(196, 42, 44, 0.68)',
    fromLight: 'rgba(224, 55, 57, 0.36)',
    fromDark: 'rgba(196, 42, 44, 0.40)',
    arrowColor: '#58BFE2',
    bestArrowColor: '#58BFE2',
    headline: 'is a blunder',
    isRetryable: true,
  },
};

export interface ReviewMoveEntry {
  ply: number; // 1-indexed
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  from: number;
  to: number;
  positionBefore: Position;
  positionAfter: Position;
  fenAfter: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  mateIn: number | null;
  evalLabel: string;
  cpLoss: number;
  badge: ReviewBadgeKind;
  /** Optional Chess.com Skills blue-star label ("Develops Pieces", "Recaptures", etc.) */
  skillLabel?: string;
  bestMove?: {
    from: number;
    to: number;
    san: string;
    uci: string;
  };
  coachText: string;
  isCheck: boolean;
  isCapture: boolean;
  isCastle: boolean;
}

export interface ReviewCounts {
  brilliant: number;
  great: number;
  tricky: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  miss: number;
  blunder: number;
}

export interface ReviewPhaseGrade {
  label: 'Opening' | 'Tactics' | 'Strategy' | 'Endgame';
  whiteGrade: 'check' | 'thumbs' | 'neutral' | 'unplayed';
  blackGrade: 'check' | 'thumbs' | 'neutral' | 'unplayed';
  whiteAcc: number | null;
  blackAcc: number | null;
  whiteMoves: number;
  blackMoves: number;
  coachNote: string;
}

export interface GameReviewReport {
  baseFen: string;
  openingEco: string;
  openingName: string;
  moves: ReviewMoveEntry[];
  positions: Position[];
  evalSeriesCp: number[];
  evalSeriesLabels: string[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  whiteGameRating: number;
  blackGameRating: number;
  whiteCounts: ReviewCounts;
  blackCounts: ReviewCounts;
  skillsDelta: number;
  phases: ReviewPhaseGrade[];
  summaryHeadline: string;
}

export interface MinimalReviewMove {
  from: number;
  to: number;
  san?: string;
  uci?: string;
  captured?: unknown;
  promotion?: string;
  isCastling?: unknown;
}

export const LOADING_CHESS_FACTS = [
  'Until the 1600s, castling required two moves.',
  'The longest theoretical chess game is 5,899 moves.',
  'There are more possible chess games than atoms in the observable universe.',
  'A knight on the center can jump to eight different squares.',
  'Checking the opponent with two pieces at once is called a double check.',
];

function emptyCounts(): ReviewCounts {
  return {
    brilliant: 0,
    great: 0,
    tricky: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function nonPawnMaterial(pos: Position): number {
  let total = 0;
  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (!p || p.type === 'k' || p.type === 'p') continue;
    if (p.type === 'q') total += 9;
    else if (p.type === 'r') total += 5;
    else total += 3;
  }
  return total;
}

function isEndgamePosition(pos: Position): boolean {
  let queens = 0;
  let nonPawn = 0;
  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (!p || p.type === 'k' || p.type === 'p') continue;
    if (p.type === 'q') {
      queens += 1;
      nonPawn += 9;
    } else if (p.type === 'r') {
      nonPawn += 5;
    } else {
      nonPawn += 3;
    }
  }
  // Standard endgame boundary: queenless with <= 26 non-pawn pts, or <= 20 non-pawn pts with queens
  return (queens === 0 && nonPawn <= 26) || nonPawn <= 20;
}

/** Published Stockfish / Lichess centipawn -> winning percentage (0–100). */
function cpToWinPct(cp: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/** Published Stockfish / Lichess per-move accuracy from win-probability drop. */
function winLossToMoveAccuracy(winBefore: number, winAfter: number): number {
  const loss = Math.max(0, winBefore - winAfter);
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function aggregateAccuracy(accValues: number[]): number | null {
  if (accValues.length === 0) return null;
  // Blend arithmetic and harmonic means (matches Lichess CAPS-style weighting so blunders genuinely count)
  const mean = accValues.reduce((s, v) => s + v, 0) / accValues.length;
  const clampedForHarm = accValues.map((v) => Math.max(8, v));
  const harmonic = clampedForHarm.length / clampedForHarm.reduce((s, v) => s + 1 / v, 0);
  return Math.round((mean * 0.65 + harmonic * 0.35) * 10) / 10;
}

function colorMaterial(pos: Position, color: Color): number {
  let total = 0;
  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (!p || p.color !== color || p.type === 'k') continue;
    if (p.type === 'q') total += 9;
    else if (p.type === 'r') total += 5;
    else if (p.type === 'b' || p.type === 'n') total += 3;
    else total += 1;
  }
  return total;
}

const BOOK_FIRST_MOVES = new Set([
  'e4', 'd4', 'c4', 'Nf3', 'g3', 'b3', 'f4', 'e3', 'd3', 'Nc3',
  'e5', 'c5', 'e6', 'c6', 'd5', 'Nf6', 'g6', 'd6', 'Bg7', 'Be7',
  'Bb5', 'Bc4', 'Bb4', 'Be2', 'Bf4', 'O-O', 'Bg4', 'Bf5',
]);

function detectSkillLabel(args: {
  badge: ReviewBadgeKind;
  ply: number;
  prevWasCapture: boolean;
  isCapture: boolean;
  isCastle: boolean;
  isCheck: boolean;
  san: string;
  toSq: number;
}): string | undefined {
  const { badge, ply, prevWasCapture, isCapture, isCastle, isCheck, san, toSq } = args;
  if (badge !== 'best' && badge !== 'great' && badge !== 'brilliant') return undefined;
  if (prevWasCapture && isCapture) return 'Recaptures';
  if (isCastle) return 'King Safety';
  if (ply <= 12 && (san.startsWith('N') || san.startsWith('B')) && !isCapture) return 'Develops Pieces';
  if (isCheck) return 'Creates Check';
  if (ply <= 10 && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(san)) return 'Controls Center';
  const r = Math.floor(toSq / 8);
  if (ply >= 30 && (r === 0 || r === 7) && san.includes('=')) return 'Promotion';
  if (badge === 'great') return 'Great';
  if (badge === 'brilliant') return 'Brilliant';
  return undefined;
}

function buildBookCommentary(san: string, openingName: string): string {
  const map: Record<string, string> = {
    e4: 'A fundamental move that leads to several exciting openings.',
    d4: "Opening with the queen's pawn stakes an immediate claim in the center.",
    c4: 'The English Opening fights for d5 while keeping central options flexible.',
    Nf3: 'Developing a knight early controls e5 and d4 without committing pawns.',
    e5: 'Mirroring the center fights for space and opens lines for development.',
    c5: 'The Sicilian Defense unbalances the game and fights actively for d4.',
    g6: 'Setting up the dark-squared bishop for a long-range diagonal.',
    Bg7: 'The bishop is fianchettoed, ready to influence the board from the long diagonal.',
    Nf6: 'Nf6 develops the knight toward the center and attacks the e4 pawn.',
    d6: 'Quietly preparing to claim space in the center and clear the bishop.',
    d5: 'Claiming central space immediately challenges the pawn chain.',
    c6: 'Supporting a future central push while keeping pieces flexible.',
    e6: 'A resilient structure that prepares to strike back in the center.',
  };
  if (map[san]) return map[san];
  return `This follows established ${openingName} theory, keeping your position harmonious.`;
}

function buildMoveCoachText(args: {
  badge: ReviewBadgeKind;
  skillLabel?: string;
  san: string;
  bestSan?: string;
  cpLoss: number;
  isCheck: boolean;
  isCapture: boolean;
  isCastle: boolean;
  openingName: string;
  ply: number;
}): string {
  const { badge, skillLabel, san, bestSan, cpLoss, isCheck, isCapture, isCastle, openingName } = args;

  if (badge === 'book') return buildBookCommentary(san, openingName);

  if (badge === 'brilliant') {
    return 'Remarkable find! You sacrificed material or found a daring tactical shot that seizes a decisive edge.';
  }

  if (badge === 'great') {
    if (isCapture) {
      return 'This is the only move that works and keeps you firmly ahead — disrupting your opponent’s structure.';
    }
    return 'Nice find! You spotted the only move in this position that clearly builds or preserves your advantage.';
  }

  if (badge === 'tricky') {
    return 'A clever, double-edged move that creates practical problems and tests your opponent’s calculation.';
  }

  if (badge === 'best') {
    if (skillLabel === 'Recaptures') return 'Clean recapture — keeps material balanced and maintains piece activity.';
    if (skillLabel === 'Develops Pieces') return 'Solid development! Bringing minor pieces out early activates your army.';
    if (isCastle) return 'Safe king, connected rooks — textbook kingside castling.';
    if (isCheck) return 'Precise forcing move! Keeping the initiative firmly in your hands.';
    if (isCapture) return 'A fair trade that keeps maximum pressure on your opponent’s position.';
    return `Nice! Definitely the right move — ${san} keeps your pieces active and preserves your best chances.`;
  }

  if (badge === 'excellent') {
    return `They played one of the best moves here${bestSan && bestSan !== san ? ` (${bestSan} was slightly stronger)` : ''}.`;
  }

  if (badge === 'good') {
    return `A practical, solid move that keeps the game steady${bestSan && bestSan !== san ? `, though ${bestSan} was sharper` : ''}.`;
  }

  if (badge === 'inaccuracy') {
    return bestSan && bestSan !== san
      ? `A slight inaccuracy. ${bestSan} was more accurate to keep control of the key squares.`
      : 'They moved away from the sharpest plan, allowing a small bit of counterplay.';
  }

  if (badge === 'mistake') {
    const lossStr = (cpLoss / 100).toFixed(1);
    return bestSan && bestSan !== san
      ? `Your better option was ${bestSan}. This costs roughly ${lossStr} pawns of advantage.`
      : `This lets your opponent grab counterplay and costs roughly ${lossStr} pawns.`;
  }

  if (badge === 'miss') {
    return bestSan && bestSan !== san
      ? `You missed a big chance here! ${bestSan} would have created a crushing advantage.`
      : 'A tactical opportunity slipped away on this turn — look for forcing checks first.';
  }

  return bestSan && bestSan !== san
    ? `This move left a serious threat hanging. ${bestSan} was the safer, much stronger reply.`
    : 'A decisive tactical slip that hands your opponent a winning attack.';
}

/**
 * Empirical performance Elo calibrated from actual game accuracy, ACPL, and
 * blunder rate — NOT glued tightly to the player's starting rating so a 1500
 * player genuinely sees ~700 Elo after a blunder-filled game and ~1900–2200+
 * Elo after sharp, accurate play.
 */
function estimateGameRating(args: {
  baseRating: number;
  opponentRating: number;
  accuracy: number;
  acpl: number;
  moveCount: number;
  blunders: number;
  misses: number;
  mistakes: number;
}): number {
  const { opponentRating, accuracy, acpl, moveCount, blunders, misses, mistakes } = args;
  // Accuracy -> expected Elo anchor points (empirical Stockfish/Chess.com curve)
  const anchors: Array<[number, number]> = [
    [0, 100],
    [25, 250],
    [40, 450],
    [50, 650],
    [60, 900],
    [68, 1180],
    [74, 1400],
    [79, 1600],
    [84, 1840],
    [88, 2060],
    [92, 2290],
    [95, 2520],
    [97.5, 2750],
    [100, 3100],
  ];

  const acc = Math.max(0, Math.min(100, accuracy));
  let eloFromAcc = 100;
  for (let i = 0; i < anchors.length - 1; i++) {
    const [a0, e0] = anchors[i];
    const [a1, e1] = anchors[i + 1];
    if (acc >= a0 && acc <= a1) {
      const t = (acc - a0) / (a1 - a0);
      eloFromAcc = e0 + t * (e1 - e0);
      break;
    }
  }

  // Blend slightly with ACPL-derived Elo for extra stability on lopsided positions
  const eloFromAcpl = Math.max(100, Math.min(3100, 2950 - Math.pow(Math.max(0, acpl), 0.72) * 58));
  let perf = eloFromAcc * 0.78 + eloFromAcpl * 0.22;

  // Blunder / mistake density adjustment
  const denom = Math.max(10, moveCount);
  const blunderRate = (blunders + misses * 0.55) / denom;
  const mistakeRate = mistakes / denom;
  perf -= blunderRate * 900 + mistakeRate * 260;

  // Light context adjustment for opponent strength (max ~±140 Elo, never dominates move quality)
  const oppAdjust = Math.max(-140, Math.min(140, (opponentRating - eloFromAcc) * 0.1));
  perf += oppAdjust;

  // Lightly damp extreme highs/lows on very short games (< 6 moves by this side)
  if (moveCount < 6) {
    const weight = Math.max(0.25, moveCount / 6);
    perf = 1200 + (perf - 1200) * weight;
  }

  return Math.max(100, Math.min(3400, Math.round(perf / 50) * 50));
}

function gradeFromAcc(acc: number | null): 'check' | 'thumbs' | 'neutral' | 'unplayed' {
  if (acc === null) return 'unplayed';
  if (acc >= 78) return 'check';
  if (acc >= 60) return 'thumbs';
  return 'neutral';
}

function classifyReviewMove(args: {
  ply: number;
  san: string;
  cpLoss: number;
  evalBeforeMover: number;
  evalAfterMover: number;
  bestMoveGapCp: number;
  wasTopEngineMove: boolean;
  isOpeningBook: boolean;
  isCapture: boolean;
  isCheck: boolean;
  materialDropByMover: number;
  missedBigSwing: boolean;
}): ReviewBadgeKind {
  const {
    cpLoss,
    evalBeforeMover,
    evalAfterMover,
    bestMoveGapCp,
    wasTopEngineMove,
    isOpeningBook,
    materialDropByMover,
    missedBigSwing,
    isCheck,
  } = args;

  if (isOpeningBook && cpLoss <= 85) return 'book';

  if (wasTopEngineMove && materialDropByMover >= 2 && evalAfterMover >= 40) {
    return 'brilliant';
  }

  if (
    cpLoss <= 16 &&
    (bestMoveGapCp >= 75 || (evalBeforeMover < 30 && evalAfterMover >= 110) || (isCheck && evalAfterMover >= 160))
  ) {
    return 'great';
  }

  if (wasTopEngineMove || cpLoss <= 14) return 'best';

  if (cpLoss <= 34) return 'excellent';

  if (cpLoss <= 52 && isCheck) return 'tricky';

  if (cpLoss <= 62) return 'good';

  if (cpLoss <= 105) return 'inaccuracy';

  if (missedBigSwing && cpLoss >= 145) return 'miss';

  if (cpLoss <= 185) return 'mistake';

  return 'blunder';
}

function buildSummaryHeadline(args: {
  winner?: 'white' | 'black' | 'draw';
  playerColor: 'white' | 'black';
  whiteAcc: number;
  blackAcc: number;
  whiteCounts: ReviewCounts;
  blackCounts: ReviewCounts;
}): string {
  const { winner, playerColor, whiteAcc, blackAcc, whiteCounts, blackCounts } = args;
  const playerAcc = playerColor === 'white' ? whiteAcc : blackAcc;
  const playerCounts = playerColor === 'white' ? whiteCounts : blackCounts;

  if (winner === playerColor) {
    if (playerCounts.brilliant > 0) return 'Brilliant tactics decided a sharp battle. Superb conversion!';
    if (playerCounts.great >= 2) return 'Your key tactical moves swung a balanced game. Great finish!';
    if (playerAcc >= 88) return 'Exceptionally accurate play from start to finish. Well earned!';
    return 'Your endgame mating tactic swung a balanced game. Great finish!';
  }
  if (winner === 'draw') return 'A hard-fought balance where both sides defended key moments well.';
  if (playerCounts.miss + playerCounts.blunder > 0) {
    return 'A tense game turned on a couple of critical moments. Review them below!';
  }
  return 'Strong fight — let’s step through the key turning points together.';
}

/**
 * Computes a complete Game Review asynchronously using even depth-2 MultiPV,
 * streaming progress ply-by-ply so the chessboard can animate during loading.
 */
export async function analyzeGameForReview(params: {
  moves: MinimalReviewMove[];
  baseFen?: string;
  playerColor?: 'white' | 'black';
  whiteBaseRating?: number;
  blackBaseRating?: number;
  winner?: 'white' | 'black' | 'draw';
  onProgress?: (pct: number, currentPly: number) => void;
  isCancelled?: () => boolean;
}): Promise<GameReviewReport> {
  const {
    moves,
    baseFen = STARTING_FEN,
    playerColor = 'white',
    whiteBaseRating = 1050,
    blackBaseRating = 1050,
    winner,
    onProgress,
    isCancelled,
  } = params;

  const startPos = parseFen(baseFen).position ?? parseFen(STARTING_FEN).position!;
  const positions: Position[] = [startPos];
  const resolvedMoves: ChessMove[] = [];

  let cursor = startPos;
  for (const raw of moves) {
    const legals = generateLegalMovesWithSan(cursor);
    const match =
      legals.find((m) => m.from === raw.from && m.to === raw.to && (!raw.promotion || m.promotion === raw.promotion)) ??
      legals.find((m) => m.from === raw.from && m.to === raw.to);
    if (!match) break;
    resolvedMoves.push(match);
    cursor = applyMove(cursor, match);
    positions.push(cursor);
  }

  const openingInfo = detectOpening(resolvedMoves);
  const evalSeriesCp: number[] = [];
  const evalSeriesLabels: string[] = [];
  const entries: ReviewMoveEntry[] = [];
  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();

  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];
  const whiteMoveAccs: number[] = [];
  const blackMoveAccs: number[] = [];
  const openingW: number[] = [];
  const openingB: number[] = [];
  const midW: number[] = [];
  const midB: number[] = [];
  const endW: number[] = [];
  const endB: number[] = [];
  const tacticW: number[] = [];
  const tacticB: number[] = [];
  let enteredEndgame = false;
  let leftOpening = isEndgamePosition(startPos);

  const total = Math.max(1, resolvedMoves.length);
  let prevWhiteCp = 25;
  let prevBest: { from: number; to: number; san: string; uci: string } | undefined;
  let prevBestGap = 0;

  if (positions.length > 0) {
    const initRes = analyzeMultiPv(positions[0], 2, 2, 'strategist', false);
    prevWhiteCp = initRes.lines[0]?.scoreCp ?? 25;
    const initBest = initRes.lines[0]?.move;
    prevBest = initBest
      ? { from: initBest.from, to: initBest.to, san: initBest.san ?? initBest.uci, uci: initBest.uci }
      : undefined;
    prevBestGap =
      initRes.lines.length >= 2
        ? Math.abs((initRes.lines[0].scoreCp ?? 0) - (initRes.lines[1].scoreCp ?? 0))
        : 0;
    evalSeriesCp.push(prevWhiteCp);
    evalSeriesLabels.push(formatEvalScore(prevWhiteCp, initRes.lines[0]?.mateIn ?? null));
  }

  for (let i = 0; i < resolvedMoves.length; i++) {
    if (isCancelled?.()) break;

    const mv = resolvedMoves[i];
    const posBefore = positions[i];
    const posAfter = positions[i + 1];
    const ply = i + 1;
    const moverColor = posBefore.turn;
    const moverSign = moverColor === 'w' ? 1 : -1;
    const prevWasCapture = i > 0 ? Boolean(resolvedMoves[i - 1].captured) : false;

    const res = analyzeMultiPv(posAfter, 2, 2, 'strategist', false);
    const bestAfter = res.lines[0];
    let afterWhiteCp = bestAfter?.scoreCp ?? prevWhiteCp;
    const afterMate = bestAfter?.mateIn ?? null;

    const postLegals = generateLegalMovesWithSan(posAfter);
    const isCheck = isInCheck(posAfter, posAfter.turn);
    const deliveredMate = postLegals.length === 0 && isCheck;
    if (postLegals.length === 0) {
      afterWhiteCp = isCheck ? (moverColor === 'w' ? 30000 : -30000) : 0;
    }

    const clampForLoss = (cp: number) => Math.max(-1000, Math.min(1000, cp));
    const evalBeforeMover = prevWhiteCp * moverSign;
    const evalAfterMover = afterWhiteCp * moverSign;
    const cpLoss = deliveredMate
      ? 0
      : Math.max(0, Math.min(600, clampForLoss(prevWhiteCp) * moverSign - clampForLoss(afterWhiteCp) * moverSign));
    const wasTop = deliveredMate || Boolean(prevBest && prevBest.from === mv.from && prevBest.to === mv.to);
    const san = mv.san ?? mv.uci;
    const isOpeningBook = !deliveredMate && ply <= 8 && (BOOK_FIRST_MOVES.has(san) || (openingInfo.eco !== 'A00' && ply <= 6));
    const materialDropByMover =
      colorMaterial(posBefore, moverColor) - colorMaterial(posAfter, moverColor);
    const missedBigSwing = evalBeforeMover >= 170 && evalAfterMover <= 60;

    const badge: ReviewBadgeKind = deliveredMate
      ? 'great'
      : classifyReviewMove({
          ply,
          san,
          cpLoss,
          evalBeforeMover,
          evalAfterMover,
          bestMoveGapCp: prevBestGap,
          wasTopEngineMove: wasTop,
          isOpeningBook,
          isCapture: Boolean(mv.captured),
          isCheck,
          materialDropByMover,
          missedBigSwing,
        });

    const skillLabel = detectSkillLabel({
      badge,
      ply,
      prevWasCapture,
      isCapture: Boolean(mv.captured),
      isCastle: Boolean(mv.isCastling),
      isCheck,
      san,
      toSq: mv.to,
    });

    const winBeforeMover = cpToWinPct(evalBeforeMover);
    const winAfterMover = deliveredMate ? 100 : cpToWinPct(evalAfterMover);
    const moveAcc = deliveredMate ? 100 : winLossToMoveAccuracy(winBeforeMover, winAfterMover);

    const beforeIsEndgame = isEndgamePosition(posBefore);
    if (beforeIsEndgame) {
      enteredEndgame = true;
      leftOpening = true;
    } else if (!leftOpening && (ply > 16 || nonPawnMaterial(posBefore) <= 46)) {
      leftOpening = true;
    }
    const isTacticalMove =
      Boolean(mv.captured) ||
      isCheck ||
      cpLoss >= 90 ||
      prevBestGap >= 110 ||
      Math.abs(evalAfterMover - evalBeforeMover) >= 95;

    if (moverColor === 'w') {
      whiteCounts[badge] += 1;
      whiteLosses.push(cpLoss);
      whiteMoveAccs.push(moveAcc);
      if (enteredEndgame || beforeIsEndgame) endW.push(moveAcc);
      else if (!leftOpening) openingW.push(moveAcc);
      else midW.push(moveAcc);
      if (isTacticalMove) tacticW.push(moveAcc);
    } else {
      blackCounts[badge] += 1;
      blackLosses.push(cpLoss);
      blackMoveAccs.push(moveAcc);
      if (enteredEndgame || beforeIsEndgame) endB.push(moveAcc);
      else if (!leftOpening) openingB.push(moveAcc);
      else midB.push(moveAcc);
      if (isTacticalMove) tacticB.push(moveAcc);
    }

    const evalLabel = deliveredMate
      ? moverColor === 'w'
        ? '1-0'
        : '0-1'
      : formatEvalScore(afterWhiteCp, afterMate);

    entries.push({
      ply,
      moveNumber: Math.floor(i / 2) + 1,
      color: moverColor,
      san,
      uci: mv.uci,
      from: mv.from,
      to: mv.to,
      positionBefore: posBefore,
      positionAfter: posAfter,
      fenAfter: toFen(posAfter),
      evalBeforeCp: prevWhiteCp,
      evalAfterCp: afterWhiteCp,
      mateIn: afterMate,
      evalLabel,
      cpLoss,
      badge,
      skillLabel,
      bestMove: prevBest,
      coachText: deliveredMate
        ? 'Checkmate! Decisive finish to seal the game.'
        : buildMoveCoachText({
            badge,
            skillLabel,
            san,
            bestSan: prevBest?.san,
            cpLoss,
            isCheck,
            isCapture: Boolean(mv.captured),
            isCastle: Boolean(mv.isCastling),
            openingName: openingInfo.name,
            ply,
          }),
      isCheck,
      isCapture: Boolean(mv.captured),
      isCastle: Boolean(mv.isCastling),
    });

    evalSeriesCp.push(afterWhiteCp);
    evalSeriesLabels.push(evalLabel);

    prevWhiteCp = afterWhiteCp;
    const nextBest = bestAfter?.move;
    prevBest = nextBest
      ? { from: nextBest.from, to: nextBest.to, san: nextBest.san ?? nextBest.uci, uci: nextBest.uci }
      : undefined;
    prevBestGap =
      res.lines.length >= 2
        ? Math.abs((res.lines[0].scoreCp ?? 0) - (res.lines[1].scoreCp ?? 0))
        : 0;

    onProgress?.(Math.round(((i + 1) / total) * 100), ply);
    await new Promise((r) => setTimeout(r, 0));
  }

  const avgCp = (arr: number[], fallback = 0) =>
    arr.length > 0 ? arr.reduce((s, v) => s + v, 0) / arr.length : fallback;

  const whiteAcpl = Math.round(avgCp(whiteLosses, 0));
  const blackAcpl = Math.round(avgCp(blackLosses, 0));
  const whiteAccuracy = aggregateAccuracy(whiteMoveAccs) ?? acplToAccuracy(whiteAcpl);
  const blackAccuracy = aggregateAccuracy(blackMoveAccs) ?? acplToAccuracy(blackAcpl);

  const pCounts = playerColor === 'white' ? whiteCounts : blackCounts;
  const skillsDelta = Math.max(
    1,
    Math.round(
      pCounts.brilliant * 6 +
        pCounts.great * 2 +
        pCounts.best * 0.25 +
        (winner === playerColor ? 4 : 0)
    )
  );

  const roundNullable = (v: number | null): number | null => (v === null ? null : Math.round(v));
  const openW = roundNullable(aggregateAccuracy(openingW));
  const openB = roundNullable(aggregateAccuracy(openingB));
  const tacW = roundNullable(aggregateAccuracy(tacticW));
  const tacB = roundNullable(aggregateAccuracy(tacticB));
  const midAccW = roundNullable(aggregateAccuracy(midW));
  const midAccB = roundNullable(aggregateAccuracy(midB));
  const endAccW = roundNullable(aggregateAccuracy(endW));
  const endAccB = roundNullable(aggregateAccuracy(endB));

  const playerPhaseVal = (w: number | null, b: number | null) => (playerColor === 'white' ? w : b);

  const phases: ReviewPhaseGrade[] = [
    {
      label: 'Opening',
      whiteGrade: gradeFromAcc(openW),
      blackGrade: gradeFromAcc(openB),
      whiteAcc: openW,
      blackAcc: openB,
      whiteMoves: openingW.length,
      blackMoves: openingB.length,
      coachNote:
        playerPhaseVal(openW, openB) === null
          ? 'This position started past the opening phase.'
          : (playerPhaseVal(openW, openB) ?? 0) >= 80
            ? 'Strong opening play gave you active pieces early.'
            : 'Opening play had a few early inaccuracies that let counterplay in.',
    },
    {
      label: 'Tactics',
      whiteGrade: gradeFromAcc(tacW),
      blackGrade: gradeFromAcc(tacB),
      whiteAcc: tacW,
      blackAcc: tacB,
      whiteMoves: tacticW.length,
      blackMoves: tacticB.length,
      coachNote:
        playerPhaseVal(tacW, tacB) === null
          ? 'No sharp tactical sequences occurred in this game.'
          : (playerPhaseVal(tacW, tacB) ?? 0) >= 78
            ? 'Sharp eye for forcing captures, checks, and threats throughout the game.'
            : 'Double-check hanging pieces and opponent forcing replies before moving.',
    },
    {
      label: 'Strategy',
      whiteGrade: gradeFromAcc(midAccW),
      blackGrade: gradeFromAcc(midAccB),
      whiteAcc: midAccW,
      blackAcc: midAccB,
      whiteMoves: midW.length,
      blackMoves: midB.length,
      coachNote:
        playerPhaseVal(midAccW, midAccB) === null
          ? 'This game finished before entering a middlegame phase.'
          : (playerPhaseVal(midAccW, midAccB) ?? 0) >= 78
            ? 'Good middlegame coordination and steady positional pressure.'
            : 'Aim to keep your pieces working together around central squares.',
    },
    {
      label: 'Endgame',
      whiteGrade: gradeFromAcc(endAccW),
      blackGrade: gradeFromAcc(endAccB),
      whiteAcc: endAccW,
      blackAcc: endAccB,
      whiteMoves: endW.length,
      blackMoves: endB.length,
      coachNote:
        playerPhaseVal(endAccW, endAccB) === null
          ? 'This game ended before reaching the endgame.'
          : (playerPhaseVal(endAccW, endAccB) ?? 0) >= 78
            ? 'Solid king activity and conversion technique in the endgame.'
            : 'Activating your king early and pushing passed pawns pays off in simplified positions.',
    },
  ];

  return {
    baseFen,
    openingEco: openingInfo.eco,
    openingName: openingInfo.name,
    moves: entries,
    positions,
    evalSeriesCp,
    evalSeriesLabels,
    whiteAccuracy,
    blackAccuracy,
    whiteAcpl,
    blackAcpl,
    whiteGameRating: estimateGameRating({
      baseRating: whiteBaseRating,
      opponentRating: blackBaseRating,
      accuracy: whiteAccuracy,
      acpl: whiteAcpl,
      moveCount: whiteMoveAccs.length,
      blunders: whiteCounts.blunder,
      misses: whiteCounts.miss,
      mistakes: whiteCounts.mistake,
    }),
    blackGameRating: estimateGameRating({
      baseRating: blackBaseRating,
      opponentRating: whiteBaseRating,
      accuracy: blackAccuracy,
      acpl: blackAcpl,
      moveCount: blackMoveAccs.length,
      blunders: blackCounts.blunder,
      misses: blackCounts.miss,
      mistakes: blackCounts.mistake,
    }),
    whiteCounts,
    blackCounts,
    skillsDelta,
    phases,
    summaryHeadline: buildSummaryHeadline({
      winner,
      playerColor,
      whiteAcc: whiteAccuracy,
      blackAcc: blackAccuracy,
      whiteCounts,
      blackCounts,
    }),
  };
}
