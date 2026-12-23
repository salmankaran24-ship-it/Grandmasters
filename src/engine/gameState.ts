/**
 * Canonical Immutable Chess Game State Machine (Single Source of Truth).
 *
 * Drives UI rendering, monotonic clocks (<20s low-time threshold),
 * non-destructive ply scrubbing, captured material tracking,
 * asynchronous Stockfish-style WDL evaluation state, and frame-synced
 * `onMoveResolved` audio + visual + haptic dispatch.
 */

import {
  type ChessMove,
  type Color,
  type PieceType,
  type Position,
  STARTING_FEN,
  applyMove,
  canSideMateWithMaterial,
  computeZobristHash,
  exportPgn,
  findKing,
  generateLegalMovesWithSan,
  getCapturedMaterial,
  getGameStatus,
  isInCheck,
  parseFen,
  toFen,
} from './chessEngine';
import {
  playSound,
  resolvePrioritySoundEvent,
  type SoundEvent,
} from './soundEngine';
import { triggerHapticEvent, type HapticEvent } from './haptics';
import { LAYOUT_METRICS } from '../theme/designTokens';

export type Side = 'white' | 'black';

export type GameLifecycleStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'timeout'
  | 'resigned'
  | 'draw_agreed'
  | 'draw_repetition'
  | 'draw_insufficient'
  | 'aborted';

export interface MoveFlags {
  capture: boolean;
  castle: boolean;
  check: boolean;
  checkmate: boolean;
  promotion: boolean;
  enPassant: boolean;
}

export interface MoveRecord {
  ply: number; // 1-indexed
  san: string;
  uci: string;
  from: number;
  to: number;
  fen: string;
  timestampMs: number;
  captured?: PieceType;
  promotion?: PieceType;
  flags: MoveFlags;
  evalLabel?: string;
}

export interface MultiPvArrow {
  from: number;
  to: number;
  rank: number; // 1 = best, 2 = second, etc.
  color: string;
  evalBadge?: string;
}

export interface EvalState {
  scoreCp: number;
  mateIn: number | null;
  wdl: [number, number, number]; // [winPct, drawPct, lossPct] from White's perspective
  multiPvArrows: MultiPvArrow[];
  isComputing: boolean;
}

export interface ClockState {
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  activeSide: Side | null;
  isLowTimeWhite: boolean;
  isLowTimeBlack: boolean;
}

export interface CapturedState {
  whiteCaptured: PieceType[]; // Black pieces captured by White
  blackCaptured: PieceType[]; // White pieces captured by Black
  netMaterialAdvantage: number; // positive = White leads
}

export interface GameResult {
  winner: Side | 'draw' | null;
  reason: string;
  ratingDelta: number;
}

export interface GameState {
  initialFen: string;
  fen: string;
  position: Position;
  legalMoves: ChessMove[];
  legalMoveMap: Record<number, ChessMove[]>;
  isInCheck: boolean;
  checkSquare: number | null;
  turn: Side;
  orientation: Side;
  preMoveQueue: { from: number; to: number } | null;
  moves: MoveRecord[];
  positions: Position[]; // index 0 = initial, index N = after move N
  hashHistory: string[];
  currentPly: number; // 0..moves.length
  lastMove: { from: number; to: number } | null;
  clocks: ClockState;
  capturedPieces: CapturedState;
  eval: EvalState;
  status: GameLifecycleStatus;
  result: GameResult | null;
  playerColor: Side;
  timeControlLabel: string;
}

export interface MoveResolvedEvent {
  nextState: GameState;
  move: MoveRecord;
  soundEvent: SoundEvent;
  hapticEvent: HapticEvent;
  hapticsEnabled: boolean;
  fileIndex?: number;
}

export function colorToSide(color: Color): Side {
  return color === 'w' ? 'white' : 'black';
}

export function sideToColor(side: Side): Color {
  return side === 'white' ? 'w' : 'b';
}

function buildLegalMoveMap(moves: ChessMove[]): Record<number, ChessMove[]> {
  const map: Record<number, ChessMove[]> = {};
  for (const m of moves) {
    if (!map[m.from]) map[m.from] = [];
    map[m.from].push(m);
  }
  return map;
}

function computeCaptured(pos: Position): CapturedState {
  const raw = getCapturedMaterial(pos);
  return {
    whiteCaptured: raw.whiteCaptured,
    blackCaptured: raw.blackCaptured,
    netMaterialAdvantage: raw.materialDelta,
  };
}

export function createInitialGameState(options?: {
  fen?: string;
  baseSeconds?: number;
  incrementSeconds?: number;
  timeControlLabel?: string;
  playerColor?: Side;
  status?: GameLifecycleStatus;
}): GameState {
  const fen = options?.fen ?? STARTING_FEN;
  const parsed = parseFen(fen).position ?? parseFen(STARTING_FEN).position!;
  const legalMoves = generateLegalMovesWithSan(parsed);
  const inCheck = isInCheck(parsed, parsed.turn);
  const baseMs = (options?.baseSeconds ?? 600) * 1000;
  const incMs = (options?.incrementSeconds ?? 0) * 1000;
  const playerColor: Side = options?.playerColor ?? 'white';

  return {
    initialFen: fen,
    fen: toFen(parsed),
    position: parsed,
    legalMoves,
    legalMoveMap: buildLegalMoveMap(legalMoves),
    isInCheck: inCheck,
    checkSquare: inCheck ? findKing(parsed, parsed.turn) : null,
    turn: colorToSide(parsed.turn),
    orientation: playerColor,
    preMoveQueue: null,
    moves: [],
    positions: [parsed],
    hashHistory: [computeZobristHash(parsed)],
    currentPly: 0,
    lastMove: null,
    clocks: {
      whiteMs: baseMs,
      blackMs: baseMs,
      incrementMs: incMs,
      activeSide: null,
      isLowTimeWhite: baseMs < LAYOUT_METRICS.lowTimeThresholdMs,
      isLowTimeBlack: baseMs < LAYOUT_METRICS.lowTimeThresholdMs,
    },
    capturedPieces: computeCaptured(parsed),
    eval: {
      scoreCp: 18,
      mateIn: null,
      wdl: [36, 48, 16],
      multiPvArrows: [],
      isComputing: false,
    },
    status: options?.status ?? 'playing',
    result: null,
    playerColor,
    timeControlLabel: options?.timeControlLabel ?? 'Rapid 10+0',
  };
}

/**
 * Pure immutable transition applying a legal move to the live game tip.
 * Always auto-snaps `currentPly` to the newly appended latest ply.
 */
export function resolveMoveTransition(
  state: GameState,
  move: ChessMove,
  nowMs = performance.now()
): { nextState: GameState; record: MoveRecord; soundEvent: SoundEvent; hapticEvent: HapticEvent } {
  const livePos = state.positions[state.positions.length - 1];
  const moverSide = colorToSide(livePos.turn);
  const nextPos = applyMove(livePos, move);
  const nextFen = toFen(nextPos);
  const nextHash = computeZobristHash(nextPos);
  const nextHashes = [...state.hashHistory, nextHash];
  const nextLegal = generateLegalMovesWithSan(nextPos);
  const checkAfter = isInCheck(nextPos, nextPos.turn);
  const checkSq = checkAfter ? findKing(nextPos, nextPos.turn) : null;
  const gameStatus = getGameStatus(nextPos, nextHashes);
  const isMate = gameStatus.state === 'checkmate';

  const flags: MoveFlags = {
    capture: Boolean(move.captured),
    castle: Boolean(move.isCastling),
    check: checkAfter,
    checkmate: isMate,
    promotion: Boolean(move.promotion),
    enPassant: Boolean(move.isEnPassant),
  };

  const record: MoveRecord = {
    ply: state.moves.length + 1,
    san: move.san ?? move.uci,
    uci: move.uci,
    from: move.from,
    to: move.to,
    fen: nextFen,
    timestampMs: nowMs,
    captured: move.captured?.type,
    promotion: move.promotion,
    flags,
  };

  const nextMoves = [...state.moves, record];
  const nextPositions = [...state.positions, nextPos];

  // Add Fischer increment on mover's clock when clock has started
  let whiteMs = state.clocks.whiteMs;
  let blackMs = state.clocks.blackMs;
  if (state.clocks.activeSide !== null) {
    if (moverSide === 'white') whiteMs += state.clocks.incrementMs;
    else blackMs += state.clocks.incrementMs;
  }

  let status: GameLifecycleStatus = 'playing';
  let result: GameResult | null = null;
  let activeSide: Side | null = colorToSide(nextPos.turn);

  if (gameStatus.state === 'checkmate') {
    status = 'checkmate';
    const winner = colorToSide(gameStatus.winner);
    const playerWon = winner === state.playerColor;
    result = {
      winner,
      reason: 'Checkmate',
      ratingDelta: playerWon ? 8 : -7,
    };
    activeSide = null;
  } else if (gameStatus.state === 'stalemate') {
    status = 'stalemate';
    result = { winner: 'draw', reason: 'Stalemate', ratingDelta: 0 };
    activeSide = null;
  } else if (gameStatus.state === 'draw_repetition') {
    status = 'draw_repetition';
    result = { winner: 'draw', reason: 'Threefold Repetition', ratingDelta: 0 };
    activeSide = null;
  } else if (gameStatus.state === 'draw_fifty_move') {
    status = 'draw_agreed';
    result = { winner: 'draw', reason: '50-Move Rule', ratingDelta: 0 };
    activeSide = null;
  } else if (gameStatus.state === 'draw_insufficient') {
    status = 'draw_insufficient';
    result = { winner: 'draw', reason: 'Insufficient Material', ratingDelta: 0 };
    activeSide = null;
  }

  const isDraw =
    status === 'stalemate' ||
    status === 'draw_repetition' ||
    status === 'draw_agreed' ||
    status === 'draw_insufficient';

  const isSelf = moverSide === state.playerColor;
  const outcome: 'victory' | 'defeat' | 'draw' | undefined = isMate
    ? result?.winner === state.playerColor
      ? 'victory'
      : 'defeat'
    : isDraw
      ? 'draw'
      : undefined;

  const soundEvent = resolvePrioritySoundEvent({
    isSelf,
    isCapture: flags.capture,
    isCastle: flags.castle,
    isPromotion: flags.promotion,
    isCheck: checkAfter,
    isCheckmate: isMate,
    isDraw,
    outcome,
    fileIndex: move.to % 8,
  });

  // Critical events only — regular moves & castling produce NO vibration
  const hapticEvent: HapticEvent = isMate
    ? 'checkmate'
    : checkAfter
      ? 'check'
      : flags.promotion
        ? 'promote'
        : flags.capture
          ? 'capture'
          : flags.castle
            ? 'castle'
            : 'move';

  const nextState: GameState = {
    ...state,
    fen: nextFen,
    position: nextPos,
    legalMoves: nextLegal,
    legalMoveMap: buildLegalMoveMap(nextLegal),
    isInCheck: checkAfter,
    checkSquare: checkSq,
    turn: colorToSide(nextPos.turn),
    moves: nextMoves,
    positions: nextPositions,
    hashHistory: nextHashes,
    currentPly: nextMoves.length,
    lastMove: { from: move.from, to: move.to },
    clocks: {
      whiteMs,
      blackMs,
      incrementMs: state.clocks.incrementMs,
      activeSide,
      isLowTimeWhite: whiteMs < LAYOUT_METRICS.lowTimeThresholdMs,
      isLowTimeBlack: blackMs < LAYOUT_METRICS.lowTimeThresholdMs,
    },
    capturedPieces: computeCaptured(nextPos),
    status,
    result,
  };

  return { nextState, record, soundEvent, hapticEvent };
}

/**
 * Single unified frame-synced dispatcher: commits state, triggers visual settle,
 * synthesizes procedural audio, and fires haptic feedback on the exact same rAF.
 */
export function onMoveResolved(
  event: MoveResolvedEvent,
  commitStateAndVisual: (nextState: GameState, move: MoveRecord) => void
): void {
  requestAnimationFrame(() => {
    commitStateAndVisual(event.nextState, event.move);
    playSound(event.soundEvent, { fileIndex: event.fileIndex ?? event.move.to % 8 });
    triggerHapticEvent(event.hapticEvent, event.hapticsEnabled);
  });
}

/**
 * Non-destructive history scrubber: views any ply `0..moves.length` without
 * mutating the live game state, clocks, or move list.
 */
export function scrubToPly(state: GameState, ply: number): GameState {
  const clamped = Math.max(0, Math.min(state.moves.length, ply));
  const targetPos = state.positions[clamped];
  const legal = generateLegalMovesWithSan(targetPos);
  const inCheck = isInCheck(targetPos, targetPos.turn);
  const moveAtPly = clamped > 0 ? state.moves[clamped - 1] : null;

  return {
    ...state,
    fen: toFen(targetPos),
    position: targetPos,
    legalMoves: legal,
    legalMoveMap: buildLegalMoveMap(legal),
    isInCheck: inCheck,
    checkSquare: inCheck ? findKing(targetPos, targetPos.turn) : null,
    turn: colorToSide(targetPos.turn),
    currentPly: clamped,
    lastMove: moveAtPly ? { from: moveAtPly.from, to: moveAtPly.to } : null,
    capturedPieces: computeCaptured(targetPos),
  };
}

export function tickGameClock(state: GameState, deltaMs: number): GameState {
  if (state.status !== 'playing' || !state.clocks.activeSide || deltaMs <= 0) return state;

  let whiteMs = state.clocks.whiteMs;
  let blackMs = state.clocks.blackMs;

  if (state.clocks.activeSide === 'white') whiteMs = Math.max(0, whiteMs - deltaMs);
  else blackMs = Math.max(0, blackMs - deltaMs);

  const isLowTimeWhite = whiteMs < LAYOUT_METRICS.lowTimeThresholdMs;
  const isLowTimeBlack = blackMs < LAYOUT_METRICS.lowTimeThresholdMs;

  if (whiteMs === 0 || blackMs === 0) {
    const flaggedSide: Side = whiteMs === 0 ? 'white' : 'black';
    const winnerSide: Side = flaggedSide === 'white' ? 'black' : 'white';
    const livePos = state.positions[state.positions.length - 1];
    const hasMateMat = canSideMateWithMaterial(livePos, sideToColor(winnerSide));

    return {
      ...state,
      clocks: {
        ...state.clocks,
        whiteMs,
        blackMs,
        activeSide: null,
        isLowTimeWhite,
        isLowTimeBlack,
      },
      status: hasMateMat ? 'timeout' : 'draw_insufficient',
      result: hasMateMat
        ? {
            winner: winnerSide,
            reason: 'Win on Time',
            ratingDelta: winnerSide === state.playerColor ? 8 : -7,
          }
        : {
            winner: 'draw',
            reason: 'Timeout vs Insufficient Material',
            ratingDelta: 0,
          },
    };
  }

  return {
    ...state,
    clocks: {
      ...state.clocks,
      whiteMs,
      blackMs,
      isLowTimeWhite,
      isLowTimeBlack,
    },
  };
}

export function flipBoardOrientation(state: GameState): GameState {
  return {
    ...state,
    orientation: state.orientation === 'white' ? 'black' : 'white',
  };
}

export function queuePreMove(state: GameState, from: number, to: number): GameState {
  return { ...state, preMoveQueue: { from, to } };
}

export function clearPreMove(state: GameState): GameState {
  return { ...state, preMoveQueue: null };
}

export function updateEvalState(state: GameState, patch: Partial<EvalState>): GameState {
  return { ...state, eval: { ...state.eval, ...patch } };
}

export function setManualOutcome(
  state: GameState,
  status: Extract<GameLifecycleStatus, 'resigned' | 'draw_agreed' | 'aborted'>,
  reason: string
): GameState {
  const winner: Side | 'draw' | null =
    status === 'resigned'
      ? state.playerColor === 'white'
        ? 'black'
        : 'white'
      : status === 'draw_agreed'
        ? 'draw'
        : null;
  const ratingDelta = status === 'resigned' ? -7 : 0;

  return {
    ...state,
    status,
    result: { winner, reason, ratingDelta },
    clocks: { ...state.clocks, activeSide: null },
    preMoveQueue: null,
  };
}

export function buildPgnExport(
  state: GameState,
  whiteName: string,
  blackName: string
): string {
  const resultToken =
    state.result?.winner === 'white'
      ? '1-0'
      : state.result?.winner === 'black'
        ? '0-1'
        : state.result?.winner === 'draw'
          ? '1/2-1/2'
          : '*';
  return exportPgn(
    state.moves.map((m) => ({
      from: m.from,
      to: m.to,
      piece: { color: 'w', type: 'p' },
      san: m.san,
      uci: m.uci,
    })),
    {
      Event: state.timeControlLabel,
      White: whiteName,
      Black: blackName,
      Result: resultToken,
      ...(state.initialFen !== STARTING_FEN ? { FEN: state.initialFen, SetUp: '1' } : {}),
    }
  );
}
