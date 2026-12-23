/**
 * Stockfish-compatible Web Worker adapter for "Play vs. Bots".
 *
 * Uses our zero-asset TypeScript module Web Worker (`botEngineWorker.ts`) out
 * of the box so the app works 100% offline with zero external WASM downloads.
 *
 * To plug in an external `stockfish.js` / `stockfish.wasm` worker bundle later,
 * pass its URL to `attachExternalStockfishUci(workerUrl)` — it sends standard
 * UCI `setoption name Skill Level`, `UCI_LimitStrength`, `UCI_Elo`, `position`,
 * and `go movetime` commands.
 */

import type {
  BotEngineConfig,
  BotPlayingStyle,
  MoveFeedbackBadge,
} from '../types/botTypes';
import type {
  BotWorkerRequest,
  BotWorkerResponse,
  PvLineDto,
  ThreatArrowDto,
} from './botEngineWorker';

import { computeContinuousThinkTimeMs } from './eloCalibration';

export interface BotMoveResult {
  uci: string | null;
  san: string | null;
  scoreCp: number;
  mateIn: number | null;
  wasIntentionalMiss: boolean;
  missKind?: 'blunder' | 'inaccuracy' | 'softmax' | 'none';
  complexity: number;
}

export interface BotAnalysisResult {
  lines: PvLineDto[];
  wdl: [number, number, number];
  threats: ThreatArrowDto[];
  scoreCp: number;
  mateIn: number | null;
}

class StockfishBotAdapter {
  private worker: Worker | null = null;
  private reqSeq = 1;
  private pending = new Map<
    number,
    { resolve: (res: BotWorkerResponse) => void; reject: (err: Error) => void }
  >();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(
      new URL('./botEngineWorker.ts', import.meta.url),
      { type: 'module' }
    );
    worker.onmessage = (ev: MessageEvent<BotWorkerResponse>) => {
      const msg = ev.data;
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      if (msg.type === 'error') entry.reject(new Error(msg.message));
      else entry.resolve(msg);
    };
    worker.onerror = (err) => {
      for (const entry of this.pending.values()) {
        entry.reject(new Error(err.message || 'Bot engine worker failed'));
      }
      this.pending.clear();
      worker.terminate();
      if (this.worker === worker) this.worker = null;
    };
    this.worker = worker;
    return worker;
  }

  private send<T extends BotWorkerResponse>(
    payload: Record<string, unknown>
  ): Promise<T> {
    const worker = this.ensureWorker();
    const id = this.reqSeq++;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        reject(new Error('Bot engine request timed out'));
      }, 5000);
      this.pending.set(id, {
        resolve: (res: BotWorkerResponse) => {
          window.clearTimeout(timer);
          resolve(res as T);
        },
        reject: (err: Error) => {
          window.clearTimeout(timer);
          reject(err);
        },
      });
      worker.postMessage({ ...payload, id } as unknown as BotWorkerRequest);
    });
  }

  public async pickBotMove(params: {
    fen: string;
    plyCount: number;
    engineConfig: BotEngineConfig;
    playingStyle: BotPlayingStyle;
    adaptiveEloDelta?: number;
  }): Promise<BotMoveResult> {
    const res = await this.send<Extract<BotWorkerResponse, { type: 'pickMoveResult' }>>({
      type: 'pickMove',
      fen: params.fen,
      plyCount: params.plyCount,
      engineConfig: params.engineConfig,
      playingStyle: params.playingStyle,
      adaptiveEloDelta: params.adaptiveEloDelta ?? 0,
    });
    return {
      uci: res.uci,
      san: res.san,
      scoreCp: res.scoreCp,
      mateIn: res.mateIn,
      wasIntentionalMiss: res.wasIntentionalMiss,
      missKind: res.missKind,
      complexity: res.complexity,
    };
  }

  public async analyzePosition(
    fen: string,
    depth = 2,
    multiPv = 3
  ): Promise<BotAnalysisResult> {
    const res = await this.send<Extract<BotWorkerResponse, { type: 'analyzeResult' }>>({
      type: 'analyze',
      fen,
      depth,
      multiPv,
    });
    return {
      lines: res.lines,
      wdl: res.wdl,
      threats: res.threats,
      scoreCp: res.scoreCp,
      mateIn: res.mateIn,
    };
  }

  public terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.pending.clear();
  }
}

export const stockfishAdapter = new StockfishBotAdapter();

/**
 * Optional UCI command builder for an external Stockfish.js WASM worker.
 * Kept exported so wiring a hosted `stockfish-nnue.wasm` takes one call.
 */
export function buildUciCalibrationCommands(
  cfg: BotEngineConfig,
  fen: string
): string[] {
  const limitStrength = cfg.targetElo < 3000;
  return [
    'uci',
    `setoption name Skill Level value ${cfg.skillLevel}`,
    `setoption name UCI_LimitStrength value ${limitStrength ? 'true' : 'false'}`,
    ...(limitStrength ? [`setoption name UCI_Elo value ${Math.max(1320, Math.min(3190, cfg.targetElo))}`] : []),
    `position fen ${fen}`,
    `go depth ${cfg.searchDepth} movetime ${Math.max(150, Math.round(cfg.moveTimeMs))}`,
  ];
}

/**
 * Continuous zero-bracket think-time pacing:
 *   base = clamp(remainingMs / 28, 120, remainingMs * 0.25) + 0.6 * incrementMs
 *   pacing(E) = 0.45 + 0.95 * (1 - e^(-0.85x))
 *   thinkMs = base * pacing(E) * (0.65 + 0.7 * complexity)
 *
 * For untimed games we feed a calm nominal 100s reference clock.
 */
export function computeHumanThinkingDelayMs(params: {
  elo: number;
  remainingMs: number;
  incrementMs?: number;
  complexity?: number;
  timeControlCategory: 'Untimed' | 'Bullet' | 'Blitz' | 'Rapid';
}): number {
  const {
    elo,
    remainingMs,
    incrementMs = 0,
    complexity = 0.5,
    timeControlCategory,
  } = params;

  const effectiveRemaining =
    timeControlCategory === 'Untimed' ? 28_000 : Math.max(120, remainingMs);

  return computeContinuousThinkTimeMs({
    elo,
    remainingMs: effectiveRemaining,
    incrementMs,
    complexity,
    maxCapMs: 2600,
  });
}

/** Maps centipawn loss to Chess.com-style move feedback badge. */
export function classifyBotMoveFeedback(cpLoss: number): MoveFeedbackBadge {
  if (cpLoss <= 12) return 'Best';
  if (cpLoss <= 30) return 'Excellent';
  if (cpLoss <= 65) return 'Good';
  if (cpLoss <= 120) return 'Inaccuracy';
  if (cpLoss <= 240) return 'Mistake';
  return 'Blunder';
}

export const FEEDBACK_COLORS: Record<
  MoveFeedbackBadge,
  { bg: string; text: string; symbol: string }
> = {
  Best: { bg: '#81B64C', text: '#FFFFFF', symbol: '★' },
  Excellent: { bg: '#96BC4B', text: '#FFFFFF', symbol: '!' },
  Good: { bg: '#7FA650', text: '#FFFFFF', symbol: '✓' },
  Inaccuracy: { bg: '#F7C631', text: '#262421', symbol: '?!' },
  Mistake: { bg: '#FFA459', text: '#262421', symbol: '?' },
  Blunder: { bg: '#CA3431', text: '#FFFFFF', symbol: '??' },
};

/** Generates crisp Coach Mode commentary for a player move. */
export function generateCoachTip(params: {
  badge: MoveFeedbackBadge;
  playedSan: string;
  bestSan?: string;
  cpLoss: number;
  isCheck: boolean;
  isCapture: boolean;
  isCastle: boolean;
  ply: number;
}): string {
  const { badge, playedSan, bestSan, cpLoss, isCheck, isCapture, isCastle, ply } = params;

  if (badge === 'Blunder') {
    return bestSan
      ? `Hold on — ${playedSan} loses about ${(cpLoss / 100).toFixed(1)} pawns. ${bestSan} kept everything safe and active.`
      : `Careful — ${playedSan} gives away major material or tactics. Double-check hanging pieces!`;
  }
  if (badge === 'Mistake') {
    return bestSan
      ? `${playedSan} lets your opponent grab momentum. Look closely at ${bestSan} instead.`
      : `${playedSan} misses a stronger threat. Scan checks, captures, and threats before committing.`;
  }
  if (badge === 'Inaccuracy') {
    return bestSan && bestSan !== playedSan
      ? `Playable, though ${bestSan} would fight for the center even more cleanly.`
      : `Reasonable move — keep improving your least active piece.`;
  }
  if (isCastle) {
    return `Great choice! Castling with ${playedSan} safeguards your king and activates your rook.`;
  }
  if (isCheck) {
    return `Nice forcing check with ${playedSan} — always check if your opponent has a safe block.`;
  }
  if (isCapture && (badge === 'Best' || badge === 'Excellent')) {
    return `Crisp capture! ${playedSan} simplifies favorably and keeps control of the board.`;
  }
  if (ply <= 10 && (badge === 'Best' || badge === 'Excellent')) {
    return `Textbook opening play with ${playedSan} — developing pieces with purpose!`;
  }
  if (badge === 'Best') {
    return `Top engine move! ${playedSan} poses the strongest practical problem.`;
  }
  return `Solid move with ${playedSan}. Keep monitoring your king safety and piece coordination.`;
}
