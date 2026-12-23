/**
 * Pure TypeScript alpha-beta chess evaluator & MultiPV analysis engine
 * with archetype personality weights, WDL probabilities, and mate detection.
 * Mirrors the :core:ai-engine contract in the live web workbench.
 */

import {
  type ChessMove,
  type Color,
  type PieceType,
  type Position,
  applyMove,
  generateLegalMoves,
  generateLegalMovesWithSan,
  isInCheck,
  isInsufficientMaterial,
} from './chessEngine';

export type ArchetypeId =
  | 'tactician'
  | 'strategist'
  | 'attacker'
  | 'grinder'
  | 'club';

export interface ArchetypeWeights {
  materialWeight: number;
  mobilityWeight: number;
  attackWeight: number;
  endgameBonus: number;
  blunderNoiseCp: number;
}

export const ARCHETYPE_WEIGHTS: Record<ArchetypeId, ArchetypeWeights> = {
  tactician: { materialWeight: 1.0, mobilityWeight: 1.25, attackWeight: 1.2, endgameBonus: 0.9, blunderNoiseCp: 12 },
  strategist: { materialWeight: 1.0, mobilityWeight: 1.45, attackWeight: 0.95, endgameBonus: 1.15, blunderNoiseCp: 8 },
  attacker: { materialWeight: 0.96, mobilityWeight: 1.15, attackWeight: 1.6, endgameBonus: 0.8, blunderNoiseCp: 22 },
  grinder: { materialWeight: 1.05, mobilityWeight: 1.1, attackWeight: 0.8, endgameBonus: 1.45, blunderNoiseCp: 6 },
  club: { materialWeight: 1.0, mobilityWeight: 0.9, attackWeight: 1.0, endgameBonus: 0.85, blunderNoiseCp: 95 },
};

const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (index 0 = a8 .. 63 = h1)
const PST_PAWN = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 27, 27, 10,  5,  5,
   0,  0,  0, 24, 24,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0,
];

const PST_KNIGHT = [
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 10, 15, 15, 10,  0,-30,
 -30,  5, 15, 20, 20, 15,  5,-30,
 -30,  0, 15, 20, 20, 15,  0,-30,
 -30,  5, 10, 15, 15, 10,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50,
];

const PST_BISHOP = [
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5, 10, 10,  5,  0,-10,
 -10,  5,  5, 10, 10,  5,  5,-10,
 -10,  0, 10, 10, 10, 10,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  5,  0,  0,  0,  0,  5,-10,
 -20,-10,-10,-10,-10,-10,-10,-20,
];

const PST_ROOK = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0,
];

const PST_QUEEN = [
 -20,-10,-10, -5, -5,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
   0,  0,  5,  5,  5,  5,  0, -5,
 -10,  5,  5,  5,  5,  5,  0,-10,
 -10,  0,  5,  0,  0,  0,  0,-10,
 -20,-10,-10, -5, -5,-10,-10,-20,
];

const PST_KING_MID = [
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 30, 10,  0,  0, 10, 30, 20,
];

const PST_KING_END = [
 -50,-40,-30,-20,-20,-30,-40,-50,
 -30,-20,-10,  0,  0,-10,-20,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-30,  0,  0,  0,  0,-30,-30,
 -50,-30,-30,-30,-30,-30,-30,-50,
];

const MATE_SCORE = 30000;

export function evaluatePosition(
  pos: Position,
  archetype: ArchetypeId = 'strategist'
): number {
  if (isInsufficientMaterial(pos)) return 0;

  const w = ARCHETYPE_WEIGHTS[archetype];
  let score = 0;
  let totalNonPawnMaterial = 0;
  let wKingSq = -1;
  let bKingSq = -1;

  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (!p) continue;
    if (p.type !== 'p' && p.type !== 'k') totalNonPawnMaterial += PIECE_VALUES[p.type];
    if (p.type === 'k') {
      if (p.color === 'w') wKingSq = sq;
      else bKingSq = sq;
    }
  }
  const isEndgame = totalNonPawnMaterial <= 2600;

  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (!p) continue;
    const isW = p.color === 'w';
    const pstIdx = isW ? sq : (7 - Math.floor(sq / 8)) * 8 + (sq % 8);
    let val = PIECE_VALUES[p.type] * w.materialWeight;

    switch (p.type) {
      case 'p':
        val += PST_PAWN[pstIdx];
        break;
      case 'n':
        val += PST_KNIGHT[pstIdx];
        break;
      case 'b':
        val += PST_BISHOP[pstIdx];
        break;
      case 'r':
        val += PST_ROOK[pstIdx];
        break;
      case 'q':
        val += PST_QUEEN[pstIdx];
        break;
      case 'k':
        val += isEndgame
          ? PST_KING_END[pstIdx] * w.endgameBonus
          : PST_KING_MID[pstIdx];
        break;
    }

    // Subtle attacking bonus for proximity to opponent king
    if (!isEndgame && p.type !== 'k' && p.type !== 'p') {
      const oppK = isW ? bKingSq : wKingSq;
      if (oppK >= 0) {
        const dist =
          Math.abs(Math.floor(sq / 8) - Math.floor(oppK / 8)) +
          Math.abs((sq % 8) - (oppK % 8));
        val += Math.max(0, 8 - dist) * 2.5 * (w.attackWeight - 0.5);
      }
    }

    score += isW ? val : -val;
  }

  return Math.round(pos.turn === 'w' ? score : -score);
}

function orderMoves(moves: ChessMove[]): ChessMove[] {
  return moves.slice().sort((a, b) => {
    const scoreA =
      (a.captured ? PIECE_VALUES[a.captured.type] * 10 - PIECE_VALUES[a.piece.type] : 0) +
      (a.promotion ? PIECE_VALUES[a.promotion] * 8 : 0) +
      (a.isCastling ? 60 : 0);
    const scoreB =
      (b.captured ? PIECE_VALUES[b.captured.type] * 10 - PIECE_VALUES[b.piece.type] : 0) +
      (b.promotion ? PIECE_VALUES[b.promotion] * 8 : 0) +
      (b.isCastling ? 60 : 0);
    return scoreB - scoreA;
  });
}

interface SearchCounter {
  nodes: number;
}

function quiescence(
  pos: Position,
  alpha: number,
  beta: number,
  archetype: ArchetypeId,
  counter: SearchCounter,
  qDepth = 0
): number {
  counter.nodes++;
  const standPat = evaluatePosition(pos, archetype);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth >= 2) return standPat;

  const captures = orderMoves(generateLegalMoves(pos).filter((m) => m.captured || m.promotion));
  for (const m of captures) {
    const score = -quiescence(applyMove(pos, m), -beta, -alpha, archetype, counter, qDepth + 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  pos: Position,
  depth: number,
  alpha: number,
  beta: number,
  archetype: ArchetypeId,
  counter: SearchCounter,
  ply: number
): number {
  counter.nodes++;
  if (depth === 0) return quiescence(pos, alpha, beta, archetype, counter);

  const legal = generateLegalMoves(pos);
  if (legal.length === 0) {
    if (isInCheck(pos, pos.turn)) return -MATE_SCORE + ply;
    return 0; // Stalemate
  }

  const ordered = orderMoves(legal);
  let best = -Infinity;
  for (const m of ordered) {
    const score = -negamax(applyMove(pos, m), depth - 1, -beta, -alpha, archetype, counter, ply + 1);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

export interface PvLine {
  rank: number;
  move: ChessMove;
  scoreCp: number; // Always from White's perspective
  mateIn: number | null; // +N White mates in N, -N Black mates in N
  pvSan: string[];
  pvUci: string[];
}

export interface AnalysisResult {
  lines: PvLine[];
  depth: number;
  nodes: number;
  nps: number;
  wdl: { win: number; draw: number; loss: number }; // White's W/D/L %
}

export function cpToWdl(cpWhite: number): { win: number; draw: number; loss: number } {
  // Logistic WDL model calibrated to Stockfish curves
  const clamped = Math.max(-1500, Math.min(1500, cpWhite));
  const winProb = 1 / (1 + Math.exp(-(clamped - 90) / 145));
  const lossProb = 1 / (1 + Math.exp((clamped + 90) / 145));
  const drawProb = Math.max(0, 1 - winProb - lossProb);
  const sum = winProb + drawProb + lossProb || 1;
  return {
    win: Math.round((winProb / sum) * 100),
    draw: Math.round((drawProb / sum) * 100),
    loss: Math.round((lossProb / sum) * 100),
  };
}

export function formatEvalScore(scoreCp: number, mateIn: number | null): string {
  if (mateIn !== null) return mateIn > 0 ? `M${mateIn}` : `-M${Math.abs(mateIn)}`;
  const pawns = scoreCp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

function extractPvLine(pos: Position, firstMove: ChessMove, depth: number, archetype: ArchetypeId): { san: string[]; uci: string[] } {
  const san: string[] = [firstMove.san ?? firstMove.uci];
  const uci: string[] = [firstMove.uci];
  let curr = applyMove(pos, firstMove);
  const counter: SearchCounter = { nodes: 0 };

  for (let d = 1; d < depth; d++) {
    const leg = generateLegalMovesWithSan(curr);
    if (leg.length === 0) break;
    let bestM = leg[0];
    let bestScore = -Infinity;
    for (const m of orderMoves(leg).slice(0, 10)) {
      const s = -negamax(applyMove(curr, m), 0, -Infinity, Infinity, archetype, counter, 1);
      if (s > bestScore) {
        bestScore = s;
        bestM = m;
      }
    }
    san.push(bestM.san ?? bestM.uci);
    uci.push(bestM.uci);
    curr = applyMove(curr, bestM);
  }
  return { san, uci };
}

export function analyzeMultiPv(
  pos: Position,
  depth = 2,
  multiPv = 3,
  archetype: ArchetypeId = 'strategist',
  includePv = true
): AnalysisResult {
  const start = performance.now();
  const counter: SearchCounter = { nodes: 0 };
  const legal = generateLegalMovesWithSan(pos);
  if (legal.length === 0) {
    const inCheck = isInCheck(pos, pos.turn);
    const whiteScore = inCheck ? (pos.turn === 'w' ? -MATE_SCORE : MATE_SCORE) : 0;
    return {
      lines: [],
      depth,
      nodes: 0,
      nps: 0,
      wdl: inCheck
        ? pos.turn === 'w'
          ? { win: 0, draw: 0, loss: 100 }
          : { win: 100, draw: 0, loss: 0 }
        : { win: 0, draw: 100, loss: 0 },
    };
    void whiteScore;
  }

  const sign = pos.turn === 'w' ? 1 : -1;
  const scored: { move: ChessMove; whiteCp: number; mateIn: number | null }[] = [];

  const ordered = orderMoves(legal);
  for (const m of ordered) {
    const next = applyMove(pos, m);
    const raw = -negamax(next, Math.max(0, depth - 1), -MATE_SCORE - 10, MATE_SCORE + 10, archetype, counter, 1);
    const whiteCp = raw * sign;
    let mateIn: number | null = null;
    if (Math.abs(raw) > MATE_SCORE - 200) {
      const plies = MATE_SCORE - Math.abs(raw);
      const movesToMate = Math.max(1, Math.ceil(plies / 2));
      mateIn = whiteCp > 0 ? movesToMate : -movesToMate;
    }
    scored.push({ move: m, whiteCp, mateIn });
  }

  scored.sort((a, b) => (pos.turn === 'w' ? b.whiteCp - a.whiteCp : a.whiteCp - b.whiteCp));

  const lines: PvLine[] = scored.slice(0, Math.min(multiPv, scored.length)).map((item, idx) => {
    const pv = includePv
      ? extractPvLine(pos, item.move, Math.min(4, depth + 2), archetype)
      : { san: [item.move.san ?? item.move.uci], uci: [item.move.uci] };
    return {
      rank: idx + 1,
      move: item.move,
      scoreCp: item.whiteCp,
      mateIn: item.mateIn,
      pvSan: pv.san,
      pvUci: pv.uci,
    };
  });

  const elapsedSec = Math.max(0.001, (performance.now() - start) / 1000);
  const topCp = lines[0]?.scoreCp ?? 0;
  return {
    lines,
    depth,
    nodes: counter.nodes,
    nps: Math.round(counter.nodes / elapsedSec),
    wdl: lines[0]?.mateIn !== null
      ? lines[0].mateIn > 0
        ? { win: 99, draw: 1, loss: 0 }
        : { win: 0, draw: 1, loss: 99 }
      : cpToWdl(topCp),
  };
}

export function pickBotMove(
  pos: Position,
  elo: number,
  archetype: ArchetypeId,
  blunderProbability: number,
  adaptiveNoiseDelta = 0
): ChessMove | null {
  const depth = elo >= 2100 ? 3 : elo >= 1300 ? 2 : 1;
  const analysis = analyzeMultiPv(pos, depth, 5, archetype);
  if (analysis.lines.length === 0) return null;

  const w = ARCHETYPE_WEIGHTS[archetype];
  const roll = Math.random();

  // Realistic human-scaled inaccuracy/blunder chance
  const effectiveBlunder = Math.min(0.45, Math.max(0, blunderProbability + adaptiveNoiseDelta));
  if (roll < effectiveBlunder && analysis.lines.length >= 3) {
    const pool = analysis.lines.slice(1, Math.min(5, analysis.lines.length));
    return pool[Math.floor(Math.random() * pool.length)].move;
  }

  // Slight variety among top-2 moves for natural human feel
  const noiseScale = Math.max(0, (2800 - elo) / 18 + w.blunderNoiseCp * 0.4);
  if (analysis.lines.length >= 2 && noiseScale > 25 && Math.random() < 0.25) {
    const delta = Math.abs(analysis.lines[0].scoreCp - analysis.lines[1].scoreCp);
    if (delta <= noiseScale) {
      return analysis.lines[1].move;
    }
  }

  return analysis.lines[0].move;
}

export type MoveClassification =
  | 'Brilliant'
  | 'Great'
  | 'Good'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Blunder';

export function classifyMoveDelta(
  cpLoss: number,
  isSacrifice = false
): { label: MoveClassification; symbol: string } {
  if (cpLoss <= 12 && isSacrifice) return { label: 'Brilliant', symbol: '!!' };
  if (cpLoss <= 15) return { label: 'Great', symbol: '!' };
  if (cpLoss <= 45) return { label: 'Good', symbol: '' };
  if (cpLoss <= 110) return { label: 'Inaccuracy', symbol: '?!' };
  if (cpLoss <= 240) return { label: 'Mistake', symbol: '?' };
  return { label: 'Blunder', symbol: '??' };
}

export function acplToAccuracy(acpl: number): number {
  // Matches Lichess/Chess.com exponential accuracy curve
  const raw = 103.1668 * Math.exp(-0.004354 * Math.max(0, acpl)) - 3.1669;
  return Math.max(0, Math.min(100, Math.round(raw * 10) / 10));
}

export function isBotColor(turn: Color, playerColor: Color): boolean {
  return turn !== playerColor;
}
