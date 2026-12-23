import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ChessMove,
  type Color,
  FILES,
  type PieceType,
  type Position,
  RANKS,
  findKing,
  isInCheck,
  squareToAlgebraic,
} from '../engine/chessEngine';
import {
  type BoardMetrics,
  TOUCH_CONFIG,
  computeLiftedPieceCenter,
  computeVelocityTiltDeg,
  getBoardMetrics,
  isOutsideSlideCancel,
  resolveExpandedHitSquare,
  resolveMagneticDropSquare,
  squareCenterLocal,
} from '../engine/touchController';
import { playSound, warmUpAudioEngine } from '../engine/soundEngine';
import {
  BOARD_PALETTES as DESIGN_BOARD_PALETTES,
  type BoardPaletteId,
} from '../theme/designTokens';
import {
  type ActiveDragVisual,
  BoardInteractionOverlay,
  type CaptureGhostVisual,
  type SnapBackVisual,
} from './BoardInteractionOverlay';
import { ChessPieceSvg } from './ChessPieces';

export type BoardTheme = 'chesscom' | 'green' | 'wood' | 'emerald' | 'slate';

export interface BoardArrow {
  from: number;
  to: number;
  color: string;
  opacity?: number;
  evalBadge?: string;
}

interface ChessBoardProps {
  position: Position;
  flipped?: boolean;
  theme?: BoardTheme;
  highContrast?: boolean;
  pieceSet?: 'neo' | 'classic' | 'staunton' | 'modern';
  showCoords?: boolean;
  interactive?: boolean;
  loading?: boolean;
  allowColor?: Color | 'both';
  legalMoves?: ChessMove[];
  lastMove?: { from: number; to: number } | null;
  arrows?: BoardArrow[];
  highlightSquares?: number[];
  threatZones?: number[];
  hintSquares?: { from?: number; to?: number };
  premove?: { from: number; to: number; promotion?: PieceType } | null;
  boardBadges?: Array<{ sq: number; kind: 'winner' | 'resign' | 'checkmate' | 'draw' }>;
  /** Custom square tint override used by Game Review (e.g., tan for book/great) */
  lastMoveOverride?: { fromLight: string; fromDark: string; toLight: string; toDark: string } | null;
  /** Floating Chess.com-style move classification badge anchored to destination square corner */
  moveBadge?: {
    sq: number;
    symbol: string;
    bg: string;
    isBook?: boolean;
    iconKind?: 'book' | 'thumbs' | 'check' | 'star';
  } | null;
  feedbackFlash?: { sq: number; kind: 'correct' | 'wrong' } | null;
  lastMoveAnnouncement?: string;
  hapticsEnabled?: boolean;
  onMove?: (move: ChessMove) => void;
  onPremove?: (from: number, to: number, promotion?: PieceType) => void;
  onCancelPremove?: () => void;
  onEditorClick?: (sq: number) => void;
}

/**
 * Generates Chess.com-style pseudo-legal premove destination squares so players
 * can queue recaptures, anticipations, king moves, pawn pushes/captures, and castling
 * while waiting for the opponent to move.
 */
function generatePremoveTargets(pos: Position, fromSq: number): number[] {
  const piece = pos.board[fromSq];
  if (!piece) return [];
  const fr = Math.floor(fromSq / 8);
  const ff = fromSq % 8;
  const targets: number[] = [];
  const add = (r: number, f: number) => {
    if (r >= 0 && r < 8 && f >= 0 && f < 8) targets.push(r * 8 + f);
  };

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRank = piece.color === 'w' ? 6 : 1;
    add(fr + dir, ff);
    if (fr === startRank) add(fr + dir * 2, ff);
    // Allow diagonal pawn premoves even if empty (for anticipated captures!)
    add(fr + dir, ff - 1);
    add(fr + dir, ff + 1);
    return targets;
  }

  if (piece.type === 'n') {
    for (const [dr, df] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      add(fr + dr, ff + df);
    }
    return targets;
  }

  if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let df = -1; df <= 1; df++) {
        if (dr !== 0 || df !== 0) add(fr + dr, ff + df);
      }
    }
    // Allow premoving castling from home square
    if ((piece.color === 'w' && fr === 7 && ff === 4) || (piece.color === 'b' && fr === 0 && ff === 4)) {
      add(fr, 6);
      add(fr, 2);
    }
    return targets;
  }

  // Sliding pieces (b, r, q): allow entire ray for true Chess.com-style recapture premoves
  const dirs: Array<[number, number]> = [];
  if (piece.type === 'b' || piece.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  if (piece.type === 'r' || piece.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  for (const [dr, df] of dirs) {
    let r = fr + dr;
    let f = ff + df;
    while (r >= 0 && r < 8 && f >= 0 && f < 8) {
      targets.push(r * 8 + f);
      r += dr;
      f += df;
    }
  }
  return targets;
}

interface GestureState {
  pointerId: number;
  pointerType: string;
  startSq: number;
  startClientX: number;
  startClientY: number;
  lastClientX: number;
  lastClientY: number;
  lastMoveTs: number;
  wasAlreadySelected: boolean;
  didDrag: boolean;
  dragStartedTs: number;
  lastHoverSq: number | null;
  holdTimer: number | null;
  liftRaf: number | null;
  tiltResetTimer: number | null;
}

function resolvePaletteId(theme: BoardTheme): BoardPaletteId {
  if (theme === 'chesscom' || theme === 'green') return 'green';
  return theme;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  position,
  flipped = false,
  theme = 'green',
  highContrast = false,
  pieceSet = 'neo',
  showCoords = true,
  interactive = true,
  loading = false,
  allowColor = 'both',
  legalMoves = [],
  lastMove = null,
  arrows = [],
  highlightSquares = [],
  threatZones = [],
  hintSquares,
  premove = null,
  boardBadges = [],
  lastMoveOverride = null,
  moveBadge = null,
  feedbackFlash = null,
  lastMoveAnnouncement,
  onMove,
  onPremove,
  onCancelPremove,
  onEditorClick,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<GestureState | null>(null);
  const effectSeqRef = useRef(0);
  const prevBoardRef = useRef(position.board);

  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDragVisual | null>(null);
  const [metrics, setMetrics] = useState<BoardMetrics | null>(null);
  const [hoverSq, setHoverSq] = useState<number | null>(null);
  const [snapBack, setSnapBack] = useState<SnapBackVisual | null>(null);
  const [captureGhost, setCaptureGhost] = useState<CaptureGhostVisual | null>(null);
  const [settleSq, setSettleSq] = useState<number | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{
    from: number;
    to: number;
    color: Color;
    options: ChessMove[];
    isPremove?: boolean;
  } | null>(null);

  const clearGestureTimers = useCallback((g: GestureState | null) => {
    if (!g) return;
    if (g.holdTimer !== null) window.clearTimeout(g.holdTimer);
    if (g.liftRaf !== null) cancelAnimationFrame(g.liftRaf);
    if (g.tiltResetTimer !== null) window.clearTimeout(g.tiltResetTimer);
    g.holdTimer = null;
    g.liftRaf = null;
    g.tiltResetTimer = null;
  }, []);

  useEffect(() => {
    return () => clearGestureTimers(gestureRef.current);
  }, [clearGestureTimers]);

  useEffect(() => {
    const prevBoard = prevBoardRef.current;
    prevBoardRef.current = position.board;

    clearGestureTimers(gestureRef.current);
    gestureRef.current = null;
    setSelectedSq(null);
    setActiveDrag(null);
    setHoverSq(null);
    setPendingPromo(null);

    if (lastMove) {
      setSettleSq(lastMove.to);
      const settleTimer = window.setTimeout(() => setSettleSq(null), 130);

      const prevTarget = prevBoard[lastMove.to];
      const movedPiece = position.board[lastMove.to];
      if (prevTarget && movedPiece && prevTarget.color !== movedPiece.color) {
        const id = ++effectSeqRef.current;
        setCaptureGhost({ id, sq: lastMove.to, piece: prevTarget });
        const ghostTimer = window.setTimeout(() => {
          setCaptureGhost((cur) => (cur?.id === id ? null : cur));
        }, 105);
        return () => {
          window.clearTimeout(settleTimer);
          window.clearTimeout(ghostTimer);
        };
      }
      return () => window.clearTimeout(settleTimer);
    }
  }, [position, lastMove, clearGestureTimers]);

  const palette = useMemo(() => {
    const base = DESIGN_BOARD_PALETTES[resolvePaletteId(theme)];
    if (!highContrast) return base;
    return {
      name: 'High Contrast',
      light: '#FFFFFF',
      dark: '#1F2937',
      lastLight: 'rgba(253, 224, 71, 0.72)',
      lastDark: 'rgba(202, 138, 4, 0.78)',
      premoveLight: 'rgba(235, 125, 106, 0.75)',
      premoveDark: 'rgba(211, 108, 80, 0.75)',
      coordOnLight: 'rgba(17, 24, 39, 0.85)',
      coordOnDark: 'rgba(249, 250, 251, 0.85)',
    };
  }, [theme, highContrast]);

  const checkSq = useMemo(() => {
    return isInCheck(position, position.turn) ? findKing(position, position.turn) : -1;
  }, [position]);

  const highlightSet = useMemo(() => new Set(highlightSquares), [highlightSquares]);
  const threatSet = useMemo(() => new Set(threatZones), [threatZones]);

  const isPremoveTurn = Boolean(onPremove && allowColor !== 'both' && position.turn !== allowColor);

  const premoveTargetsForSelected = useMemo(() => {
    if (!isPremoveTurn || selectedSq === null) return new Set<number>();
    const p = position.board[selectedSq];
    if (!p || p.color !== allowColor) return new Set<number>();
    return new Set(generatePremoveTargets(position, selectedSq));
  }, [isPremoveTurn, selectedSq, position, allowColor]);

  const targetsForSelected = useMemo(() => {
    if (selectedSq === null) return new Map<number, ChessMove[]>();
    const map = new Map<number, ChessMove[]>();
    for (const m of legalMoves) {
      if (m.from === selectedSq) {
        const list = map.get(m.to) ?? [];
        list.push(m);
        map.set(m.to, list);
      }
    }
    return map;
  }, [selectedSq, legalMoves]);

  const legalTargetsForSquare = useCallback(
    (fromSq: number): number[] => {
      if (isPremoveTurn) {
        const p = position.board[fromSq];
        if (!p || p.color !== allowColor) return [];
        return generatePremoveTargets(position, fromSq);
      }
      const seen = new Set<number>();
      for (const m of legalMoves) {
        if (m.from === fromSq) seen.add(m.to);
      }
      return Array.from(seen);
    },
    [isPremoveTurn, position, allowColor, legalMoves]
  );

  const canSelectPiece = useCallback(
    (sq: number) => {
      if (!interactive || loading || onEditorClick) return false;
      const p = position.board[sq];
      if (!p) return false;
      if (allowColor === 'both') return p.color === position.turn;
      return p.color === allowColor;
    },
    [interactive, loading, onEditorClick, position.board, position.turn, allowColor]
  );

  const getMetrics = useCallback((): BoardMetrics | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    return getBoardMetrics(rect, flipped);
  }, [flipped]);

  const triggerSnapBack = useCallback(
    (fromSq: number, startX: number, startY: number, currentMetrics: BoardMetrics) => {
      const piece = position.board[fromSq];
      if (!piece) return;
      const origin = squareCenterLocal(fromSq, currentMetrics);
      const id = ++effectSeqRef.current;
      setMetrics(currentMetrics);
      setSnapBack({
        id,
        piece,
        startX,
        startY,
        targetX: origin.x,
        targetY: origin.y,
      });
    },
    [position.board]
  );

  const attemptMove = useCallback(
    (from: number, to: number): boolean => {
      const matching = legalMoves.filter((m) => m.from === from && m.to === to);
      const activeTurnAllowed = allowColor === 'both' || position.turn === allowColor;

      if (matching.length > 0 && activeTurnAllowed) {
        if (matching.length > 1 && matching[0].promotion) {
          setPendingPromo({
            from,
            to,
            color: position.board[from]?.color ?? 'w',
            options: matching,
          });
        } else {
          const chosen = matching[0];
          if (chosen.captured) {
            const capSq = chosen.isEnPassant ? Math.floor(from / 8) * 8 + (to % 8) : to;
            const capPiece = position.board[capSq];
            if (capPiece) {
              const id = ++effectSeqRef.current;
              setCaptureGhost({ id, sq: capSq, piece: capPiece });
              window.setTimeout(() => {
                setCaptureGhost((cur) => (cur?.id === id ? null : cur));
              }, 105);
            }
          }
          onMove?.(chosen);
        }
        setSelectedSq(null);
        return true;
      }

      const movingPiece = position.board[from];
      if (
        onPremove &&
        allowColor !== 'both' &&
        movingPiece?.color === allowColor &&
        position.turn !== allowColor &&
        from !== to
      ) {
        const allowedTargets = generatePremoveTargets(position, from);
        if (!allowedTargets.includes(to)) {
          return false;
        }
        const destRank = Math.floor(to / 8);
        const isPromoRank =
          movingPiece.type === 'p' &&
          ((movingPiece.color === 'w' && destRank === 0) ||
            (movingPiece.color === 'b' && destRank === 7));
        if (isPromoRank) {
          setPendingPromo({
            from,
            to,
            color: movingPiece.color,
            options: [],
            isPremove: true,
          });
          setSelectedSq(null);
          return true;
        }
        onPremove(from, to);
        playSound('premove', { fileIndex: to % 8 });
        setSelectedSq(null);
        return true;
      }

      return false;
    },
    [legalMoves, allowColor, position, onMove, onPremove]
  );

  const beginDragSession = useCallback(
    (g: GestureState, clientX: number, clientY: number) => {
      if (g.didDrag) return;
      const m = getMetrics();
      const piece = position.board[g.startSq];
      if (!m || !piece) return;

      g.didDrag = true;
      g.dragStartedTs = performance.now();
      setMetrics(m);
      setSnapBack(null);

      warmUpAudioEngine();
      playSound('grab', { fileIndex: g.startSq % 8 });

      const updateFrame = () => {
        const cur = gestureRef.current;
        if (!cur || cur.pointerId !== g.pointerId || !cur.didDrag) return;
        const bm = getMetrics();
        if (!bm) return;

        const elapsed = performance.now() - cur.dragStartedTs;
        const liftProgress = Math.min(1, elapsed / TOUCH_CONFIG.LIFT_EASE_MS);
        const localX = cur.lastClientX - bm.left;
        const localY = cur.lastClientY - bm.top;
        const center = computeLiftedPieceCenter(localX, localY, bm, cur.pointerType, liftProgress);

        const outside = isOutsideSlideCancel(localX, localY, bm);
        const legalTargets = legalTargetsForSquare(cur.startSq);
        const targetSq = outside
          ? null
          : resolveMagneticDropSquare(center.x, center.y, bm, legalTargets);

        if (targetSq !== cur.lastHoverSq) {
          cur.lastHoverSq = targetSq;
          setHoverSq(targetSq);
        }

        setMetrics(bm);
        setActiveDrag((prev) => ({
          fromSq: cur.startSq,
          piece,
          pieceCenterX: center.x,
          pieceCenterY: center.y,
          tiltDeg: prev?.tiltDeg ?? 0,
          lifted: true,
          isOutsideCancel: outside,
        }));

        if (liftProgress < 1) {
          cur.liftRaf = requestAnimationFrame(updateFrame);
        } else {
          cur.liftRaf = null;
        }
      };

      g.lastClientX = clientX;
      g.lastClientY = clientY;
      updateFrame();
    },
    [getMetrics, position.board, legalTargetsForSquare]
  );

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (pendingPromo || loading) return;
    if (gestureRef.current && gestureRef.current.pointerId !== e.pointerId) return;

    warmUpAudioEngine();

    const m = getMetrics();
    if (!m) return;
    const localX = e.clientX - m.left;
    const localY = e.clientY - m.top;

    if (
      localX < -m.squareSize * 0.25 ||
      localY < -m.squareSize * 0.25 ||
      localX > m.width + m.squareSize * 0.25 ||
      localY > m.height + m.squareSize * 0.25
    ) {
      return;
    }

    if (onEditorClick) {
      const sq = resolveExpandedHitSquare(localX, localY, m);
      if (sq !== null) onEditorClick(sq);
      return;
    }
    if (!interactive) return;

    if (selectedSq !== null) {
      const legalTargets = legalTargetsForSquare(selectedSq);
      const legalHit = resolveExpandedHitSquare(localX, localY, m, (sq) => legalTargets.includes(sq));
      if (legalHit !== null && legalHit !== selectedSq) {
        if (attemptMove(selectedSq, legalHit)) {
          gestureRef.current = null;
          return;
        }
      }
    }

    const selectableSq = resolveExpandedHitSquare(localX, localY, m, canSelectPiece);
    if (selectableSq !== null) {
      const wasAlready = selectedSq === selectableSq;
      const g: GestureState = {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startSq: selectableSq,
        startClientX: e.clientX,
        startClientY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        lastMoveTs: performance.now(),
        wasAlreadySelected: wasAlready,
        didDrag: false,
        dragStartedTs: 0,
        lastHoverSq: null,
        holdTimer: null,
        liftRaf: null,
        tiltResetTimer: null,
      };

      g.holdTimer = window.setTimeout(() => {
        if (gestureRef.current?.pointerId === g.pointerId && !g.didDrag) {
          beginDragSession(g, g.lastClientX, g.lastClientY);
        }
      }, TOUCH_CONFIG.HOLD_DRAG_MS);

      gestureRef.current = g;
      setSelectedSq(selectableSq);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    gestureRef.current = null;
    if (isPremoveTurn && premove && onCancelPremove) {
      onCancelPremove();
    }
    setSelectedSq(null);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;

    const now = performance.now();
    const dtSec = Math.max(0.008, (now - g.lastMoveTs) / 1000);
    const vx = (e.clientX - g.lastClientX) / dtSec;
    g.lastClientX = e.clientX;
    g.lastClientY = e.clientY;
    g.lastMoveTs = now;

    const dist = Math.hypot(e.clientX - g.startClientX, e.clientY - g.startClientY);
    if (!g.didDrag) {
      if (dist < TOUCH_CONFIG.SLOP_PX) return;
      if (g.holdTimer !== null) {
        window.clearTimeout(g.holdTimer);
        g.holdTimer = null;
      }
      beginDragSession(g, e.clientX, e.clientY);
      return;
    }

    const m = getMetrics();
    const piece = position.board[g.startSq];
    if (!m || !piece) return;

    const elapsed = now - g.dragStartedTs;
    const liftProgress = Math.min(1, elapsed / TOUCH_CONFIG.LIFT_EASE_MS);
    const localX = e.clientX - m.left;
    const localY = e.clientY - m.top;
    const center = computeLiftedPieceCenter(localX, localY, m, g.pointerType, liftProgress);
    const outside = isOutsideSlideCancel(localX, localY, m);
    const legalTargets = legalTargetsForSquare(g.startSq);
    const targetSq = outside
      ? null
      : resolveMagneticDropSquare(center.x, center.y, m, legalTargets);

    if (targetSq !== g.lastHoverSq) {
      g.lastHoverSq = targetSq;
      setHoverSq(targetSq);
    }

    const tiltDeg = computeVelocityTiltDeg(vx);
    if (g.tiltResetTimer !== null) window.clearTimeout(g.tiltResetTimer);
    g.tiltResetTimer = window.setTimeout(() => {
      setActiveDrag((prev) => (prev ? { ...prev, tiltDeg: 0 } : null));
    }, 85);

    setMetrics(m);
    setActiveDrag({
      fromSq: g.startSq,
      piece,
      pieceCenterX: center.x,
      pieceCenterY: center.y,
      tiltDeg,
      lifted: true,
      isOutsideCancel: outside,
    });
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;

    clearGestureTimers(g);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (!cancelled) {
      if (g.didDrag) {
        const m = getMetrics();
        if (m) {
          const localX = e.clientX - m.left;
          const localY = e.clientY - m.top;
          const center = computeLiftedPieceCenter(localX, localY, m, g.pointerType, 1);
          const outside = isOutsideSlideCancel(localX, localY, m);

          if (outside) {
            triggerSnapBack(g.startSq, center.x, center.y, m);
          } else {
            const legalTargets = legalTargetsForSquare(g.startSq);
            const dest = resolveMagneticDropSquare(center.x, center.y, m, legalTargets);
            if (dest !== null && dest !== g.startSq) {
              const moved = attemptMove(g.startSq, dest);
              if (!moved) {
                playSound('illegal', { fileIndex: dest % 8 });
                triggerSnapBack(g.startSq, center.x, center.y, m);
              }
            } else {
              triggerSnapBack(g.startSq, center.x, center.y, m);
            }
          }
        }
      } else if (g.wasAlreadySelected) {
        setSelectedSq(null);
      }
    }

    gestureRef.current = null;
    setActiveDrag(null);
    setHoverSq(null);
  };

  const handleSquareKeyDown = (e: React.KeyboardEvent, sq: number) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (onEditorClick) {
      onEditorClick(sq);
      return;
    }
    if (!interactive || pendingPromo || loading) return;
    if (selectedSq !== null && selectedSq !== sq && attemptMove(selectedSq, sq)) return;
    if (canSelectPiece(sq)) setSelectedSq((prev) => (prev === sq ? null : sq));
    else setSelectedSq(null);
  };

  const visualToLogical = (vIdx: number) => {
    const vr = Math.floor(vIdx / 8);
    const vf = vIdx % 8;
    const r = flipped ? 7 - vr : vr;
    const f = flipped ? 7 - vf : vf;
    return r * 8 + f;
  };

  const sqCenterPercent = (sq: number) => {
    const r = Math.floor(sq / 8);
    const f = sq % 8;
    const vr = flipped ? 7 - r : r;
    const vf = flipped ? 7 - f : f;
    return { x: (vf + 0.5) * 12.5, y: (vr + 0.5) * 12.5 };
  };

  const pieceLabel = (type: PieceType) =>
    ({ p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' })[type];

  const hoverIsLegal = useMemo(() => {
    if (!activeDrag || hoverSq === null || hoverSq === activeDrag.fromSq) return false;
    if (isPremoveTurn) {
      return generatePremoveTargets(position, activeDrag.fromSq).includes(hoverSq);
    }
    return legalMoves.some((m) => m.from === activeDrag.fromSq && m.to === hoverSq);
  }, [activeDrag, hoverSq, legalMoves, isPremoveTurn, position]);

  const hoverIsCapture = useMemo(() => {
    if (!activeDrag || hoverSq === null || !hoverIsLegal) return false;
    return (
      position.board[hoverSq] !== null ||
      legalMoves.some((m) => m.from === activeDrag.fromSq && m.to === hoverSq && m.isEnPassant)
    );
  }, [activeDrag, hoverSq, hoverIsLegal, position.board, legalMoves]);

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (onCancelPremove && premove) {
      e.preventDefault();
      onCancelPremove();
      setSelectedSq(null);
    }
  };

  return (
    <div
      ref={boardRef}
      onPointerDown={handleBoardPointerDown}
      onPointerMove={handleBoardPointerMove}
      onPointerUp={(e) => finishGesture(e, false)}
      onPointerCancel={(e) => finishGesture(e, true)}
      onContextMenu={handleContextMenu}
      className="relative w-full aspect-square select-none touch-none rounded-[3px] shadow-[0_4px_20px_rgba(0,0,0,0.45)] cursor-pointer"
      role="grid"
      aria-label="Chessboard"
    >
      {lastMoveAnnouncement && (
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {lastMoveAnnouncement}
        </div>
      )}

      {/* Clipped inner grid keeps board corners crisp while lifted dragged piece floats freely */}
      <div className="relative grid grid-cols-8 grid-rows-8 w-full h-full rounded-[4px] overflow-hidden">
        {Array.from({ length: 64 }).map((_, vIdx) => {
          const sq = visualToLogical(vIdx);
          const vr = Math.floor(vIdx / 8);
          const vf = vIdx % 8;
          const r = Math.floor(sq / 8);
          const f = sq % 8;
          const isLight = (r + f) % 2 === 0;
          const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
          const isSelected = selectedSq === sq;
          const isPremoveSq = premove && (premove.from === sq || premove.to === sq);
          const isHintFrom = hintSquares?.from === sq;
          const isHintTo = hintSquares?.to === sq;
          const isHighlighted = highlightSet.has(sq);
          const isThreat = threatSet.has(sq);
          const isCheck = checkSq === sq;
          const isCaptureTargetHovered = hoverIsCapture && hoverSq === sq && activeDrag !== null;
          const isSettling = settleSq === sq;
          const piece = position.board[sq];
          const legalHere = targetsForSelected.get(sq);
          const isFlash = feedbackFlash?.sq === sq ? feedbackFlash.kind : null;

          const baseBg = isLight ? palette.light : palette.dark;
          const coordText = isLight ? palette.coordOnLight : palette.coordOnDark;
          const alg = squareToAlgebraic(sq);

          return (
            <div
              key={sq}
              role="gridcell"
              tabIndex={0}
              onKeyDown={(e) => handleSquareKeyDown(e, sq)}
              aria-label={`${alg}${piece ? `, ${piece.color === 'w' ? 'White' : 'Black'} ${pieceLabel(piece.type)}` : ', empty'}`}
              style={{ backgroundColor: baseBg }}
              className="relative flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#81B64C]"
            >
              {/* Exact alpha-blended last-move highlight (or Game Review classification tint) */}
              {isLast && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: lastMoveOverride
                      ? lastMove?.from === sq
                        ? isLight
                          ? lastMoveOverride.fromLight
                          : lastMoveOverride.fromDark
                        : isLight
                          ? lastMoveOverride.toLight
                          : lastMoveOverride.toDark
                      : isLight
                        ? palette.lastLight
                        : palette.lastDark,
                  }}
                />
              )}
              {isSelected && !activeDrag && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ backgroundColor: isLight ? palette.lastLight : palette.lastDark }}
                />
              )}
              {isPremoveSq && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ backgroundColor: isLight ? palette.premoveLight : palette.premoveDark }}
                />
              )}
              {isHighlighted && (
                <div className="absolute inset-0 bg-[#81B64C]/38 ring-2 ring-inset ring-[#81B64C]/80 pointer-events-none" />
              )}
              {isThreat && (
                <div className="absolute inset-0 bg-[#CA3431]/32 ring-2 ring-inset ring-[#CA3431]/75 pointer-events-none" />
              )}
              {(isHintFrom || isHintTo) && (
                <div className="absolute inset-0 ring-4 ring-inset ring-[#F7C631] bg-[#F7C631]/25 pointer-events-none" />
              )}
              {isFlash === 'correct' && (
                <div className="absolute inset-0 bg-[#81B64C]/65 pointer-events-none" />
              )}
              {isFlash === 'wrong' && (
                <div className="absolute inset-0 bg-[#CA3431]/60 pointer-events-none" />
              )}
              {/* In-check radial gradient: #FF0000 -> #E70000 (80%) -> transparent at 85% */}
              {isCheck && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(255,0,0,1) 0%, rgba(231,0,0,0.8) 42%, rgba(231,0,0,0) 85%)',
                  }}
                />
              )}

              {/* Edge coordinates: 10px bold, opposite square color at 85% alpha */}
              {showCoords && vf === 0 && (
                <span
                  style={{ color: coordText }}
                  className="absolute top-[2px] left-[3px] text-[10px] font-bold leading-none pointer-events-none"
                >
                  {RANKS[r]}
                </span>
              )}
              {showCoords && vr === 7 && (
                <span
                  style={{ color: coordText }}
                  className="absolute bottom-[2px] right-[3px] text-[10px] font-bold leading-none pointer-events-none"
                >
                  {FILES[f]}
                </span>
              )}

              {/* Resting / settling Neo/Classic piece */}
              {!loading && piece && activeDrag?.fromSq !== sq && (
                <div
                  data-piece-color={piece.color}
                  className={`relative z-10 w-[88%] h-[88%] pointer-events-none ${
                    isSettling ? 'piece-squash-settle' : 'piece-transition'
                  }`}
                  style={{
                    filter:
                      piece.color === 'w'
                        ? 'drop-shadow(0 1.5px 1.8px rgba(0,0,0,0.35))'
                        : 'drop-shadow(0 1.5px 1.8px rgba(0,0,0,0.45))',
                    transform: isCaptureTargetHovered ? 'scale(0.94)' : undefined,
                  }}
                >
                  <ChessPieceSvg color={piece.color} type={piece.type} pieceSet={pieceSet} />
                </div>
              )}

              {/* Legal move dots / rings (and subtle dots for premove targets) */}
              {!loading && ((legalHere && legalHere.length > 0) || premoveTargetsForSelected.has(sq)) && (
                piece ? (
                  <div
                    className="absolute rounded-full pointer-events-none z-20"
                    style={{
                      width: '90%',
                      height: '90%',
                      border: premoveTargetsForSelected.has(sq)
                        ? '4.4px solid rgba(244, 104, 92, 0.45)'
                        : '4.4px solid rgba(0, 0, 0, 0.14)',
                    }}
                  />
                ) : (
                  <div
                    className="rounded-full pointer-events-none z-20"
                    style={{
                      width: '28%',
                      height: '28%',
                      backgroundColor: premoveTargetsForSelected.has(sq)
                        ? 'rgba(244, 104, 92, 0.42)'
                        : 'rgba(0, 0, 0, 0.14)',
                    }}
                  />
                )
              )}
            </div>
          );
        })}

        {/* Loading skeleton shimmer overlay */}
        {loading && (
          <div className="absolute inset-0 z-30 bg-black/25 overflow-hidden flex items-center justify-center">
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent board-skeleton-shimmer" />
            <div className="relative px-4 py-2 rounded-md bg-[#262421]/90 text-xs font-semibold text-white">
              Preparing board...
            </div>
          </div>
        )}
      </div>

      {/* Analysis / Multi-PV SVG Arrows (shaft 8% sq width = 1.0, triangular head 28% sq width = 3.5) */}
      {!loading && arrows.length > 0 && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          aria-hidden="true"
        >
          <defs>
            {arrows.map((a, idx) => (
              <marker
                key={idx}
                id={`board-arrow-head-${idx}`}
                markerWidth="3.5"
                markerHeight="3.5"
                refX="2.1"
                refY="1.75"
                orient="auto"
              >
                <polygon points="0 0, 3.5 1.75, 0 3.5" fill={a.color} />
              </marker>
            ))}
          </defs>
          {arrows.map((a, idx) => {
            const p1 = sqCenterPercent(a.from);
            const p2 = sqCenterPercent(a.to);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const shrink = 3.1;
            return (
              <g key={idx}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x - (dx / len) * shrink}
                  y2={p2.y - (dy / len) * shrink}
                  stroke={a.color}
                  strokeWidth="1.95"
                  strokeLinecap="round"
                  opacity={a.opacity ?? 0.85}
                  markerEnd={`url(#board-arrow-head-${idx})`}
                />
                {a.evalBadge && (
                  <g transform={`translate(${Math.min(93, Math.max(7, p2.x + 2.8))}, ${Math.min(93, Math.max(7, p2.y - 2.8))})`}>
                    <rect
                      x="-4.6"
                      y="-2.4"
                      width="9.2"
                      height="4.8"
                      rx="1.2"
                      fill="#262421"
                      stroke={a.color}
                      strokeWidth="0.45"
                    />
                    <text
                      x="0"
                      y="0.85"
                      textAnchor="middle"
                      fontSize="2.35"
                      fontWeight="800"
                      fill="#FFFFFF"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {a.evalBadge}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      )}

      {/* Weighted tactile drag overlay */}
      <BoardInteractionOverlay
        metrics={metrics}
        pieceSet={pieceSet === 'classic' ? 'staunton' : pieceSet === 'neo' ? 'modern' : pieceSet}
        activeDrag={activeDrag}
        hoverSq={hoverSq}
        hoverIsLegal={hoverIsLegal}
        hoverIsCapture={hoverIsCapture}
        snapBack={snapBack}
        captureGhost={captureGhost}
        onSnapBackDone={(id) => {
          setSnapBack((cur) => (cur?.id === id ? null : cur));
        }}
      />

      {/* Winner / Resign / Checkmate / Draw King Corner Badges */}
      {boardBadges.length > 0 && (
        <div className="absolute inset-0 pointer-events-none z-20">
          {boardBadges.map((b, i) => {
            const f = b.sq % 8;
            const r = Math.floor(b.sq / 8);
            const vf = flipped ? 7 - f : f;
            const vr = flipped ? 7 - r : r;
            const leftPct = Math.min(96.5, Math.max(3.5, (vf + 0.88) * 12.5));
            const topPct = Math.min(96.5, Math.max(3.5, (vr + 0.14) * 12.5));
            const bgClass =
              b.kind === 'winner'
                ? 'bg-[#81B64C]'
                : b.kind === 'resign' || b.kind === 'checkmate'
                  ? 'bg-[#CA3431]'
                  : 'bg-[#6F6C68]';
            const label =
              b.kind === 'winner'
                ? 'Winner'
                : b.kind === 'resign'
                  ? 'Resigned / Left game'
                  : b.kind === 'checkmate'
                    ? 'Checkmated'
                    : 'Draw';
            return (
              <div
                key={`${b.sq}-${i}`}
                role="img"
                aria-label={label}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: 'clamp(22px, 6.2%, 34px)',
                  height: 'clamp(22px, 6.2%, 34px)',
                  transform: 'translate(-50%, -50%)',
                }}
                className={`absolute flex items-center justify-center rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.55)] ring-[1.5px] ring-white/85 ${bgClass}`}
              >
                {b.kind === 'winner' && (
                  <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] fill-white" aria-hidden="true">
                    <path d="M3 18h18v2H3v-2zm0-2L2 7l5.5 4.2L12 5l4.5 6.2L22 7l-1 9H3z" />
                  </svg>
                )}
                {b.kind === 'resign' && (
                  <svg viewBox="0 0 24 24" className="w-[60%] h-[60%] fill-white" aria-hidden="true">
                    <path d="M5 3a1 1 0 0 1 1 1v1.2c1.8-.9 3.6-1.2 5.4-.5 1.8.7 3.4 1.3 5.6.3a1 1 0 0 1 1.4.9v7.6a1 1 0 0 1-.6.9c-2.3 1-4.3.4-6.2-.3-1.8-.7-3.6-.5-5.6.5V20a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1z" />
                  </svg>
                )}
                {b.kind === 'checkmate' && (
                  <span className="text-white font-black leading-none text-[clamp(12px,3.2vw,18px)]">
                    #
                  </span>
                )}
                {b.kind === 'draw' && (
                  <span className="text-white font-black leading-none text-[clamp(12px,3.2vw,17px)]">
                    ½
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Game Review Move Classification Corner Badge (small icon only, no text on board) */}
      {moveBadge && (() => {
        const destFile = moveBadge.sq % 8;
        const destRank = Math.floor(moveBadge.sq / 8);
        const vf = flipped ? 7 - destFile : destFile;
        const vr = flipped ? 7 - destRank : destRank;
        const leftPct = Math.min(97.2, Math.max(2.8, (vf + 0.92) * 12.5));
        const topPct = Math.min(97.2, Math.max(2.8, (vr + 0.12) * 12.5));
        const iconKind =
          moveBadge.iconKind ??
          (moveBadge.isBook ? 'book' : moveBadge.symbol === '★' ? 'star' : undefined);

        return (
          <div
            className="absolute pointer-events-none z-20 flex items-center justify-center rounded-full shadow-md"
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
              width: 'clamp(22px, 5.2%, 34px)',
              height: 'clamp(22px, 5.2%, 34px)',
              backgroundColor: moveBadge.bg,
              boxShadow: '0 2px 6px rgba(0,0,0,0.38)',
            }}
          >
            {iconKind === 'book' ? (
              <svg viewBox="0 0 24 24" className="w-[58%] h-[58%] text-white" fill="currentColor" aria-hidden="true">
                <path d="M12 6.2C10.5 5 8.4 4.4 6 4.4c-1.2 0-2.3.2-3.2.5A1 1 0 0 0 2 5.8v11.6a1 1 0 0 0 1.3.95c.8-.25 1.75-.35 2.7-.35 2.15 0 4.05.6 5.45 1.7.32.25.78.25 1.1 0 1.4-1.1 3.3-1.7 5.45-1.7.95 0 1.9.1 2.7.35a1 1 0 0 0 1.3-.95V5.8a1 1 0 0 0-.8-.98c-.9-.22-2-.42-3.2-.42-2.4 0-4.5.6-6 1.8Zm-1 10.6c-1.3-.75-3-1.1-5-1.1-.7 0-1.4.06-2 .17V6.65c.6-.15 1.3-.25 2-.25 2.05 0 3.75.55 5 1.5v8.9Zm9-.93c-.6-.11-1.3-.17-2-.17-2 0-3.7.35-5 1.1v-8.9c1.25-.95 2.95-1.5 5-1.5.7 0 1.4.1 2 .25v9.22Z" />
              </svg>
            ) : iconKind === 'thumbs' ? (
              <svg viewBox="0 0 24 24" className="w-[56%] h-[56%] text-white" fill="currentColor" aria-hidden="true">
                <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3v11Zm2-11.17L13.34 3.6a1.65 1.65 0 0 1 2.94 1.38L15.2 9h4.6a2 2 0 0 1 1.96 2.38l-1.33 7A2 2 0 0 1 18.46 20H9V10.83Z" />
              </svg>
            ) : iconKind === 'check' ? (
              <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-white" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : iconKind === 'star' ? (
              <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-white" fill="currentColor" aria-hidden="true">
                <path d="M12 2.4l2.85 5.77 6.37.93-4.61 4.49 1.09 6.34L12 16.93l-5.7 3 1.09-6.34-4.61-4.49 6.37-.93L12 2.4z" />
              </svg>
            ) : (
              <span className="text-white font-black leading-none select-none" style={{ fontSize: 'clamp(11px, 2.2cqw, 17px)' }}>
                {moveBadge.symbol}
              </span>
            )}
          </div>
        );
      })()}

      {/* Chess.com-style Vertical White Promotion Popover (supports both live & premove promotions) */}
      {pendingPromo && (() => {
        const destFile = pendingPromo.to % 8;
        const destRank = Math.floor(pendingPromo.to / 8);
        const vf = flipped ? 7 - destFile : destFile;
        const vr = flipped ? 7 - destRank : destRank;
        const anchorTop = vr <= 3;
        return (
          <div
            className="absolute inset-0 z-40"
            onPointerDown={(e) => {
              e.stopPropagation();
              setPendingPromo(null);
            }}
          >
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: `${vf * 12.5}%`,
                width: '12.5%',
                ...(anchorTop ? { top: '0%' } : { bottom: '0%' }),
              }}
              className="absolute bg-white rounded-[6px] shadow-[0_8px_28px_rgba(0,0,0,0.52)] overflow-hidden flex flex-col"
            >
              {(['q', 'n', 'r', 'b'] as PieceType[]).map((pt) => {
                const moveOpt = pendingPromo.isPremove
                  ? null
                  : pendingPromo.options.find((o) => o.promotion === pt);
                return (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => {
                      if (pendingPromo.isPremove) {
                        onPremove?.(pendingPromo.from, pendingPromo.to, pt);
                        playSound('premove', { fileIndex: pendingPromo.to % 8 });
                      } else if (moveOpt) {
                        onMove?.(moveOpt);
                      }
                      setPendingPromo(null);
                    }}
                    className="w-full aspect-square p-[10%] hover:bg-[#EBECD0] active:bg-[#D4D6B4] transition-colors flex items-center justify-center cursor-pointer"
                    aria-label={`Promote to ${pieceLabel(pt)}`}
                  >
                    <ChessPieceSvg color={pendingPromo.color} type={pt} pieceSet={pieceSet} />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setPendingPromo(null)}
                className="w-full py-1.5 bg-[#F1F1EF] hover:bg-[#E2E2DF] text-[#5C5A57] text-[12px] font-bold leading-none cursor-pointer border-t border-black/10"
                aria-label="Cancel promotion"
              >
                ×
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
