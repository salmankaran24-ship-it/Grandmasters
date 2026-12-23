/**
 * Dedicated Web Worker for non-blocking chess move search, MultiPV evaluation,
 * threat arrow detection, and human-like Elo/style calibration.
 *
 * All heavy alpha-beta / quiescence calculation runs off the main thread so
 * piece dragging, clocks, and audio remain silky smooth at 60 fps.
 */

import {
  type ChessMove,
  type Color,
  type PieceType,
  type Position,
  applyMove,
  generateLegalMovesWithSan,
  isInCheck,
  isSquareAttacked,
  opponent,
  parseFen,
} from './chessEngine';
import {
  type ArchetypeId,
  analyzeMultiPv,
  cpToWdl,
} from './aiEngine';
import {
  computeContinuousEloCalibration,
  estimatePositionComplexity,
  sampleSoftmaxIndex,
} from './eloCalibration';
import type { BotEngineConfig, BotPlayingStyle } from '../types/botTypes';

export interface ThreatArrowDto {
  from: number;
  to: number;
  value: number;
}

export interface PvLineDto {
  rank: number;
  uci: string;
  san: string;
  from: number;
  to: number;
  scoreCp: number;
  mateIn: number | null;
  pvSan: string[];
}

export type BotWorkerRequest =
  | {
      id: number;
      type: 'pickMove';
      fen: string;
      plyCount: number;
      engineConfig: BotEngineConfig;
      playingStyle: BotPlayingStyle;
      adaptiveEloDelta?: number;
    }
  | {
      id: number;
      type: 'analyze';
      fen: string;
      depth?: number;
      multiPv?: number;
    };

export type BotWorkerResponse =
  | {
      id: number;
      type: 'pickMoveResult';
      uci: string | null;
      san: string | null;
      scoreCp: number;
      mateIn: number | null;
      wasIntentionalMiss: boolean;
      missKind?: 'blunder' | 'inaccuracy' | 'softmax' | 'none';
      complexity: number;
    }
  | {
      id: number;
      type: 'analyzeResult';
      lines: PvLineDto[];
      wdl: [number, number, number];
      threats: ThreatArrowDto[];
      scoreCp: number;
      mateIn: number | null;
    }
  | {
      id: number;
      type: 'error';
      message: string;
    };

const PIECE_VAL: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

function styleToArchetype(style: BotPlayingStyle): ArchetypeId {
  switch (style) {
    case 'aggressive':
    case 'queen-heavy':
      return 'attacker';
    case 'tactical':
      return 'tactician';
    case 'positional':
    case 'solid':
      return 'strategist';
    case 'endgame-specialist':
      return 'grinder';
    case 'chaotic':
      return 'club';
    default:
      return 'strategist';
  }
}

/** Light style bias applied to opening-phase candidate moves (plies 0..9). */
function computeStyleMoveBonus(
  pos: Position,
  move: ChessMove,
  style: BotPlayingStyle,
  openingBias: string[],
  plyCount: number
): number {
  let bonus = 0;

  // Queen-heavy bots (e.g., Nelson) love early queen sorties
  if (style === 'queen-heavy' && move.piece.type === 'q' && plyCount < 10) {
    bonus += 135;
  }

  // Aggressive bots favor center breaks, captures, and checks
  if (style === 'aggressive') {
    if (move.captured) bonus += 24;
    if (plyCount < 8 && (move.san === 'e4' || move.san === 'd4' || move.san === 'f4' || move.san === 'c5')) {
      bonus += 26;
    }
  }

  // Positional / solid bots strongly prefer castling & classical development
  if (style === 'positional' || style === 'solid') {
    if (move.isCastling) bonus += 35;
    if (plyCount < 8 && (move.piece.type === 'n' || move.piece.type === 'b')) bonus += 16;
  }

  // Endgame specialists happily trade queens when roughly equal or ahead
  if (style === 'endgame-specialist' && move.captured?.type === 'q') {
    bonus += 28;
  }

  // Subtle opening-book bias using ECO prefix heuristics
  if (plyCount < 6 && openingBias.length > 0 && move.san) {
    const joined = openingBias.join(' ');
    if (joined.includes('B90') || joined.includes('B20') || joined.includes('B76')) {
      if (move.san === 'c5' || move.san === 'e4') bonus += 20;
    }
    if (joined.includes('D02') || joined.includes('D30') || joined.includes('D37')) {
      if (move.san === 'd4' || move.san === 'd5' || move.san === 'Bf4' || move.san === 'c4') bonus += 20;
    }
    if (joined.includes('C50') || joined.includes('C65')) {
      if (move.san === 'e4' || move.san === 'e5' || move.san === 'Nf3' || move.san === 'Bc4' || move.san === 'Bb5') {
        bonus += 22;
      }
    }
    if (joined.includes('B10') || joined.includes('B12')) {
      if (move.san === 'c6' || move.san === 'd5') bonus += 22;
    }
    if (joined.includes('A01') && plyCount === 0 && move.san === 'b3') {
      bonus += 45;
    }
    if (pos.turn === 'w' && plyCount === 0 && move.san === 'e4' && joined.includes('C')) {
      bonus += 15;
    }
  }

  return bonus;
}

/**
 * Finds immediate tactical threats (opponent pieces attacking our undefended
 * or higher-value pieces) so the UI can draw red Threat Arrows cleanly.
 */
function findThreatArrows(pos: Position): ThreatArrowDto[] {
  const defenderColor: Color = pos.turn;
  const attackerColor: Color = opponent(defenderColor);
  const threats: ThreatArrowDto[] = [];

  for (let to = 0; to < 64; to++) {
    const target = pos.board[to];
    if (!target || target.color !== defenderColor || target.type === 'k') continue;
    if (!isSquareAttacked(pos, to, attackerColor)) continue;

    const defended = isSquareAttacked(pos, to, defenderColor);
    // Find cheapest attacking square from opponent
    for (let from = 0; from < 64; from++) {
      const att = pos.board[from];
      if (!att || att.color !== attackerColor) continue;
      // Quick pseudo-attack check by temporarily testing capture legality isn't needed;
      // check direct sliding/jump geometry accurately via a minimal ray check:
      const fr = Math.floor(from / 8);
      const ff = from % 8;
      const tr = Math.floor(to / 8);
      const tf = to % 8;
      const dr = tr - fr;
      const df = tf - ff;
      const adr = Math.abs(dr);
      const adf = Math.abs(df);
      let hits = false;

      if (att.type === 'p') {
        const dir = att.color === 'w' ? -1 : 1;
        hits = dr === dir && adf === 1;
      } else if (att.type === 'n') {
        hits = (adr === 2 && adf === 1) || (adr === 1 && adf === 2);
      } else if (att.type === 'k') {
        hits = adr <= 1 && adf <= 1 && (adr > 0 || adf > 0);
      } else if (att.type === 'b' || att.type === 'r' || att.type === 'q') {
        const diag = adr === adf && adr > 0;
        const ortho = (adr === 0 || adf === 0) && (adr + adf > 0);
        const canSlide =
          (att.type === 'b' && diag) ||
          (att.type === 'r' && ortho) ||
          (att.type === 'q' && (diag || ortho));
        if (canSlide) {
          const sr = Math.sign(dr);
          const sf = Math.sign(df);
          let cr = fr + sr;
          let cf = ff + sf;
          let blocked = false;
          while (cr !== tr || cf !== tf) {
            if (pos.board[cr * 8 + cf] !== null) {
              blocked = true;
              break;
            }
            cr += sr;
            cf += sf;
          }
          hits = !blocked;
        }
      }

      if (hits) {
        const attVal = PIECE_VAL[att.type];
        const tgtVal = PIECE_VAL[target.type];
        if (!defended || tgtVal > attVal + 50) {
          threats.push({ from, to, value: tgtVal - (defended ? attVal : 0) });
        }
        break;
      }
    }
  }

  threats.sort((a, b) => b.value - a.value);
  return threats.slice(0, 3);
}

/**
 * Continuous zero-bracket move selection using:
 *  - Candidate Pool Size: K(E) = max(1, round(1 + 19 * e^(-1.35x)))
 *  - Softmax Temperature: T(E) = 6 + 420 * e^(-1.75x)  (centipawns)
 *  - Blunder Rate:        P_blunder(E) = 0.002 + 0.55 * e^(-2.1x)
 *  - Inaccuracy Rate:     P_inacc(E)   = 0.015 + 0.38 * e^(-0.95x) * (1 - 0.35 * e^(-3.0x))
 *
 * Inside the pure-JS browser worker we cap the raw alpha-beta depth to stay
 * responsive on mobile, scaling smoothly with depthExact(E) instead of hard jumps.
 */
function selectCalibratedBotMove(
  pos: Position,
  plyCount: number,
  cfg: BotEngineConfig,
  style: BotPlayingStyle,
  adaptiveEloDelta = 0
): BotWorkerResponse {
  const effectiveElo = Math.max(0, Math.round(cfg.targetElo + adaptiveEloDelta));
  const cal = computeContinuousEloCalibration(effectiveElo);
  const archetype = styleToArchetype(style);
  const legal = generateLegalMovesWithSan(pos);

  // Compute continuous position complexity [0..1] for think-time pacing
  let nonPawnMaterial = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (p && p.type !== 'p' && p.type !== 'k') nonPawnMaterial += PIECE_VAL[p.type];
  }
  const captureCount = legal.filter((m) => Boolean(m.captured)).length;
  const complexity = estimatePositionComplexity({
    legalMoveCount: legal.length,
    captureCount,
    nonPawnMaterial,
    inCheck: isInCheck(pos, pos.turn),
  });

  if (legal.length === 0) {
    return {
      id: 0,
      type: 'pickMoveResult',
      uci: null,
      san: null,
      scoreCp: 0,
      mateIn: null,
      wasIntentionalMiss: false,
      missKind: 'none',
      complexity,
    };
  }

  // Smooth worker-safe depth (1..3 plies + quiescence) while exposing exact depth(E)
  const workerDepth = Math.max(1, Math.min(3, Math.round(1 + 2 * (1 - Math.exp(-0.42 * cal.x)))));
  const poolCap = Math.max(1, Math.min(legal.length, cal.candidatePoolSize));
  const searchMultiPv = Math.min(legal.length, Math.max(poolCap, 4));
  const analysis = analyzeMultiPv(pos, workerDepth, searchMultiPv, archetype, false);

  if (analysis.lines.length === 0) {
    const fallback = legal[0];
    return {
      id: 0,
      type: 'pickMoveResult',
      uci: fallback.uci,
      san: fallback.san ?? fallback.uci,
      scoreCp: 0,
      mateIn: null,
      wasIntentionalMiss: false,
      missKind: 'none',
      complexity,
    };
  }

  const sign = pos.turn === 'w' ? 1 : -1;
  const weighted = analysis.lines
    .map((line) => {
      const styleBonus = computeStyleMoveBonus(
        pos,
        line.move,
        style,
        cfg.openingBookBias,
        plyCount
      );
      const rawCpForMover = line.scoreCp * sign;
      return {
        line,
        rawCpForMover,
        effectiveCpForMover: rawCpForMover + styleBonus,
      };
    })
    .sort((a, b) => b.effectiveCpForMover - a.effectiveCpForMover);

  const roll = Math.random();
  const pBlunder = Math.max(0, Math.min(1, cal.blunderRate));
  const pInacc = Math.max(0, Math.min(1 - pBlunder, cal.inaccuracyRate));

  let chosenIdx = 0;
  let wasIntentionalMiss = false;
  let missKind: 'blunder' | 'inaccuracy' | 'softmax' | 'none' = 'none';

  if (roll < pBlunder && weighted.length > 1) {
    // Blunder draw: widen temperature sharply across the full scored pool
    const blunderScores = weighted.slice(1).map((w) => w.effectiveCpForMover);
    chosenIdx = 1 + sampleSoftmaxIndex(blunderScores, cal.softmaxTemperatureCp * 2.25 + 90);
    wasIntentionalMiss = true;
    missKind = 'blunder';
  } else if (roll < pBlunder + pInacc && weighted.length > 1) {
    // Inaccuracy draw: choose a plausible suboptimal candidate from top min(pool, 6)
    const subCount = Math.min(weighted.length - 1, Math.max(1, Math.min(poolCap, 6)));
    const inaccScores = weighted.slice(1, 1 + subCount).map((w) => w.effectiveCpForMover);
    chosenIdx = 1 + sampleSoftmaxIndex(inaccScores, Math.max(18, cal.softmaxTemperatureCp * 1.15));
    wasIntentionalMiss = true;
    missKind = 'inaccuracy';
  } else {
    // Normal calibrated draw: Softmax over top K(E) candidates at temperature T(E)
    const pool = weighted.slice(0, Math.min(weighted.length, poolCap));
    chosenIdx = sampleSoftmaxIndex(
      pool.map((w) => w.effectiveCpForMover),
      cal.softmaxTemperatureCp
    );
    if (chosenIdx > 0) missKind = 'softmax';
  }

  const chosen = weighted[Math.min(chosenIdx, weighted.length - 1)].line;
  return {
    id: 0,
    type: 'pickMoveResult',
    uci: chosen.move.uci,
    san: chosen.move.san ?? chosen.move.uci,
    scoreCp: chosen.scoreCp,
    mateIn: chosen.mateIn,
    wasIntentionalMiss,
    missKind,
    complexity,
  };
}

// Worker message listener
const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<BotWorkerRequest>) => void) | null;
  postMessage: (msg: BotWorkerResponse) => void;
};

ctx.onmessage = (ev: MessageEvent<BotWorkerRequest>) => {
  const req = ev.data;
  try {
    const parsed = parseFen(req.fen);
    if (!parsed.position) {
      ctx.postMessage({ id: req.id, type: 'error', message: parsed.error ?? 'Invalid FEN' });
      return;
    }

    if (req.type === 'pickMove') {
      const res = selectCalibratedBotMove(
        parsed.position,
        req.plyCount,
        req.engineConfig,
        req.playingStyle,
        req.adaptiveEloDelta ?? 0
      );
      ctx.postMessage({ ...res, id: req.id });
      return;
    }

    if (req.type === 'analyze') {
      const depth = Math.max(1, Math.min(3, req.depth ?? 2));
      const multiPv = Math.max(1, Math.min(3, req.multiPv ?? 3));
      const result = analyzeMultiPv(parsed.position, depth, multiPv, 'strategist');
      const topCp = result.lines[0]?.scoreCp ?? 0;
      const topMate = result.lines[0]?.mateIn ?? null;
      const wdlObj = result.wdl ?? cpToWdl(topCp);
      const threats = isInCheck(parsed.position, parsed.position.turn)
        ? []
        : findThreatArrows(parsed.position);

      ctx.postMessage({
        id: req.id,
        type: 'analyzeResult',
        lines: result.lines.map((l) => ({
          rank: l.rank,
          uci: l.move.uci,
          san: l.move.san ?? l.move.uci,
          from: l.move.from,
          to: l.move.to,
          scoreCp: l.scoreCp,
          mateIn: l.mateIn,
          pvSan: l.pvSan,
        })),
        wdl: [wdlObj.win, wdlObj.draw, wdlObj.loss],
        threats,
        scoreCp: topCp,
        mateIn: topMate,
      });
    }
  } catch (err) {
    ctx.postMessage({
      id: req.id,
      type: 'error',
      message: err instanceof Error ? err.message : 'Worker error',
    });
  }
};
