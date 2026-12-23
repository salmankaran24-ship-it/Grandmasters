/**
 * Continuous Elo Calibration Engine
 *
 * Zero-bracket mathematical formulas for any arbitrary integer E >= 0.
 * Every engine parameter derives smoothly from:
 *   E = Math.max(0, Math.round(inputElo))
 *   x = E / 1000
 *
 * No if/else rating brackets are used anywhere in the parameter curves.
 */

export interface ContinuousEloParams {
  /** Sanitized integer Elo (E >= 0). */
  elo: number;
  /** Normalized Elo (x = E / 1000). */
  x: number;
  /** Unrounded continuous search depth: 1 + 23 * (1 - e^(-0.38x)). */
  depthExact: number;
  /** Rounded nominal search depth (plies / UCI depth). */
  searchDepth: number;
  /** Tactical horizon (plies): round(2 * depthExact + 14 * (1 - e^(-0.55x))). */
  tacticalHorizonPlies: number;
  /** Softmax temperature in centipawns: 6 + 420 * e^(-1.75x). */
  softmaxTemperatureCp: number;
  /** Candidate move pool size: max(1, round(1 + 19 * e^(-1.35x))). */
  candidatePoolSize: number;
  /** Blunder probability [0..1]: 0.002 + 0.55 * e^(-2.1x). */
  blunderRate: number;
  /** Inaccuracy probability [0..1]: 0.015 + 0.38 * e^(-0.95x) * (1 - 0.35 * e^(-3.0x)). */
  inaccuracyRate: number;
  /** Think-time pacing multiplier: 0.45 + 0.95 * (1 - e^(-0.85x)). */
  thinkPacing: number;
  /** Continuous UCI Skill Level equivalent (0..20) derived smoothly from E. */
  skillLevel: number;
}

/**
 * Pure zero-bracket continuous Elo calibration function.
 */
export function computeContinuousEloCalibration(inputElo: number): ContinuousEloParams {
  const safeInput = Number.isFinite(inputElo) ? inputElo : 0;
  const elo = Math.max(0, Math.round(safeInput));
  const x = elo / 1000;

  const depthExact = 1 + 23 * (1 - Math.exp(-0.38 * x));
  const searchDepth = Math.round(depthExact);
  const tacticalHorizonPlies = Math.round(
    2 * depthExact + 14 * (1 - Math.exp(-0.55 * x))
  );
  const softmaxTemperatureCp = 6 + 420 * Math.exp(-1.75 * x);
  const candidatePoolSize = Math.max(1, Math.round(1 + 19 * Math.exp(-1.35 * x)));
  const blunderRate = 0.002 + 0.55 * Math.exp(-2.1 * x);
  const inaccuracyRate =
    0.015 + 0.38 * Math.exp(-0.95 * x) * (1 - 0.35 * Math.exp(-3.0 * x));
  const thinkPacing = 0.45 + 0.95 * (1 - Math.exp(-0.85 * x));
  const skillLevel = Math.min(20, Math.max(0, Math.round(20 * (1 - Math.exp(-0.95 * x)))));

  return {
    elo,
    x,
    depthExact,
    searchDepth,
    tacticalHorizonPlies,
    softmaxTemperatureCp,
    candidatePoolSize,
    blunderRate,
    inaccuracyRate,
    thinkPacing,
    skillLevel,
  };
}

/**
 * Continuous think-time pacing calculator:
 *   base = clamp(remainingMs / 28, 120, remainingMs * 0.25) + 0.6 * incrementMs
 *   pacing(E) = 0.45 + 0.95 * (1 - e^(-0.85x))
 *   thinkMs = base * pacing(E) * (0.65 + 0.7 * complexity)
 */
export function computeContinuousThinkTimeMs(params: {
  elo: number;
  remainingMs: number;
  incrementMs: number;
  /** Position complexity normalized to [0..1]. */
  complexity: number;
  /** Optional upper safety cap for UI responsiveness (default Infinity = pure formula). */
  maxCapMs?: number;
}): number {
  const { elo, remainingMs, incrementMs, complexity, maxCapMs = Infinity } = params;
  const cal = computeContinuousEloCalibration(elo);
  const safeRemaining = Math.max(120, remainingMs);
  const safeInc = Math.max(0, incrementMs);
  const safeComplexity = Math.max(0, Math.min(1, complexity));

  const minBase = 120;
  const maxBase = Math.max(minBase, safeRemaining * 0.25);
  const base = Math.max(minBase, Math.min(maxBase, safeRemaining / 28)) + 0.6 * safeInc;

  const rawThinkMs = base * cal.thinkPacing * (0.65 + 0.7 * safeComplexity);
  return Math.round(Math.max(120, Math.min(maxCapMs, rawThinkMs)));
}

/**
 * Softmax move sampler over candidate centipawn scores using temperature T (in cp).
 * Numerically stabilized via max-score subtraction.
 */
export function sampleSoftmaxIndex(
  scoresCp: number[],
  temperatureCp: number,
  rng: () => number = Math.random
): number {
  if (scoresCp.length <= 1) return 0;
  const safeT = Math.max(1e-3, temperatureCp);
  const maxScore = Math.max(...scoresCp);
  const weights = scoresCp.map((s) => Math.exp((s - maxScore) / safeT));
  const sum = weights.reduce((acc, w) => acc + w, 0);
  if (!Number.isFinite(sum) || sum <= 0) return 0;

  let r = rng() * sum;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/**
 * Continuous position complexity score [0..1] derived smoothly from:
 * - legal move branching factor
 * - non-pawn piece density
 * - available captures / checks
 */
export function estimatePositionComplexity(params: {
  legalMoveCount: number;
  captureCount: number;
  nonPawnMaterial: number;
  inCheck: boolean;
}): number {
  const mobilityFactor = 1 - Math.exp(-params.legalMoveCount / 28);
  const densityFactor = Math.min(1, params.nonPawnMaterial / 6200);
  const tacticFactor = 1 - Math.exp(-params.captureCount / 4.5);
  const checkBoost = params.inCheck ? 0.12 : 0;
  return Math.max(
    0,
    Math.min(1, 0.4 * mobilityFactor + 0.32 * densityFactor + 0.28 * tacticFactor + checkBoost)
  );
}
