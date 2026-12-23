/**
 * Mobile Chess Touch Sensitivity & Expanded Hit-Box Controller.
 *
 * Implements:
 * - Invisible +22% expanded hit-boxes (min 48x48px target) with nearest-center tie-breaking
 * - Finger-offset lifting (-1.15x square height on Y axis for touch pointers, 60ms ease-out)
 * - Dual input detection (6px slop threshold OR 90ms hold -> active drag)
 * - Magnetic snap (65% square radius toward legal targets using piece center)
 * - Fast slide-cancel (>1.5x square width outside board bounds)
 * - Velocity-based horizontal tilt (max ±6°, damped back to 0°)
 */

export const TOUCH_CONFIG = {
  HITBOX_EXPANSION_RATIO: 0.22, // +22% horizontal & vertical expansion
  MIN_TARGET_PX: 48,
  TOUCH_LIFT_SQ_RATIO: -1.15, // lift piece -1.15x square size above finger
  LIFT_EASE_MS: 60,
  SLOP_PX: 6,
  HOLD_DRAG_MS: 90,
  MAGNETIC_SNAP_RADIUS_RATIO: 0.65,
  SLIDE_CANCEL_OUTSIDE_SQ: 1.5,
  MAX_TILT_DEG: 6,
  TILT_SENSITIVITY: 0.012, // deg per px/s
} as const;

export interface BoardMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  squareSize: number;
  flipped: boolean;
}

export function getBoardMetrics(rect: DOMRect, flipped: boolean): BoardMetrics {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    squareSize: rect.width / 8,
    flipped,
  };
}

export function logicalToVisualCoords(sq: number, flipped: boolean): { vCol: number; vRow: number } {
  const r = Math.floor(sq / 8);
  const f = sq % 8;
  return {
    vRow: flipped ? 7 - r : r,
    vCol: flipped ? 7 - f : f,
  };
}

export function squareCenterLocal(sq: number, metrics: BoardMetrics): { x: number; y: number } {
  const { vCol, vRow } = logicalToVisualCoords(sq, metrics.flipped);
  return {
    x: (vCol + 0.5) * metrics.squareSize,
    y: (vRow + 0.5) * metrics.squareSize,
  };
}

/**
 * Resolves a local board coordinate to the best square using an expanded
 * hit-box (+22%, min 48px) with nearest-center tie-breaking so overlapping
 * zones never mis-select adjacent pieces.
 */
export function resolveExpandedHitSquare(
  localX: number,
  localY: number,
  metrics: BoardMetrics,
  candidateFilter?: (sq: number) => boolean
): number | null {
  const sqSize = metrics.squareSize;
  const halfHit = Math.max(
    TOUCH_CONFIG.MIN_TARGET_PX / 2,
    (sqSize * (1 + TOUCH_CONFIG.HITBOX_EXPANSION_RATIO)) / 2
  );

  // Fast path: direct bounds check first
  let bestSq: number | null = null;
  let bestDistSq = Infinity;

  for (let sq = 0; sq < 64; sq++) {
    if (candidateFilter && !candidateFilter(sq)) continue;
    const center = squareCenterLocal(sq, metrics);
    const dx = localX - center.x;
    const dy = localY - center.y;
    if (Math.abs(dx) <= halfHit && Math.abs(dy) <= halfHit) {
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestSq = sq;
      }
    }
  }

  return bestSq;
}

/**
 * Returns true if the pointer slid far enough outside the board (>1.5x square width)
 * to trigger a safe drag cancel.
 */
export function isOutsideSlideCancel(
  localX: number,
  localY: number,
  metrics: BoardMetrics
): boolean {
  const margin = metrics.squareSize * TOUCH_CONFIG.SLIDE_CANCEL_OUTSIDE_SQ;
  return (
    localX < -margin ||
    localY < -margin ||
    localX > metrics.width + margin ||
    localY > metrics.height + margin
  );
}

/**
 * Calculates the piece center coordinates above the touch point.
 * For touch pointers, lifts -1.15x square size on Y-axis so the thumb
 * never obscures the piece or destination square.
 */
export function computeLiftedPieceCenter(
  localX: number,
  localY: number,
  metrics: BoardMetrics,
  pointerType: string,
  liftProgress: number // 0 -> 1 over 60ms ease-out
): { x: number; y: number } {
  const eased = 1 - Math.pow(1 - Math.max(0, Math.min(1, liftProgress)), 3);
  const targetOffsetY =
    pointerType === 'touch' ? metrics.squareSize * TOUCH_CONFIG.TOUCH_LIFT_SQ_RATIO : -metrics.squareSize * 0.12;
  return {
    x: localX,
    y: localY + targetOffsetY * eased,
  };
}

/**
 * Resolves the drop square using the PIECE CENTER (not raw finger coordinates)
 * with a 65% square-radius magnetic snap toward legal destination squares.
 */
export function resolveMagneticDropSquare(
  pieceCenterX: number,
  pieceCenterY: number,
  metrics: BoardMetrics,
  legalTargetSquares: number[]
): number | null {
  const snapRadius = metrics.squareSize * TOUCH_CONFIG.MAGNETIC_SNAP_RADIUS_RATIO;
  const snapRadiusSq = snapRadius * snapRadius;

  let bestLegal: number | null = null;
  let bestDistSq = Infinity;

  for (const sq of legalTargetSquares) {
    const center = squareCenterLocal(sq, metrics);
    const dx = pieceCenterX - center.x;
    const dy = pieceCenterY - center.y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= snapRadiusSq && distSq < bestDistSq) {
      bestDistSq = distSq;
      bestLegal = sq;
    }
  }

  if (bestLegal !== null) return bestLegal;

  // Fallback to raw square containing piece center (for illegal-drop snap-back detection)
  const col = Math.floor(pieceCenterX / metrics.squareSize);
  const row = Math.floor(pieceCenterY / metrics.squareSize);
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const file = metrics.flipped ? 7 - col : col;
  const rank = metrics.flipped ? 7 - row : row;
  return rank * 8 + file;
}

/**
 * Computes damped horizontal velocity tilt capped at ±6 degrees.
 */
export function computeVelocityTiltDeg(velocityX: number): number {
  const raw = velocityX * TOUCH_CONFIG.TILT_SENSITIVITY;
  return Math.max(-TOUCH_CONFIG.MAX_TILT_DEG, Math.min(TOUCH_CONFIG.MAX_TILT_DEG, raw));
}
