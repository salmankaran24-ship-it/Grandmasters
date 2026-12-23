import React, { useEffect, useRef, useState } from 'react';
import { type Color, type PieceType } from '../engine/chessEngine';
import { type BoardMetrics, logicalToVisualCoords } from '../engine/touchController';
import { ChessPieceSvg } from './ChessPieces';

export interface ActiveDragVisual {
  fromSq: number;
  piece: { color: Color; type: PieceType };
  pieceCenterX: number;
  pieceCenterY: number;
  tiltDeg: number;
  lifted: boolean;
  isOutsideCancel: boolean;
}

export interface SnapBackVisual {
  id: number;
  piece: { color: Color; type: PieceType };
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

export interface CaptureGhostVisual {
  id: number;
  sq: number;
  piece: { color: Color; type: PieceType };
}

interface BoardInteractionOverlayProps {
  metrics: BoardMetrics | null;
  pieceSet: 'staunton' | 'modern';
  activeDrag: ActiveDragVisual | null;
  hoverSq: number | null;
  hoverIsLegal: boolean;
  hoverIsCapture: boolean;
  snapBack: SnapBackVisual | null;
  captureGhost: CaptureGhostVisual | null;
  onSnapBackDone: (id: number) => void;
}

const SPRING_STIFFNESS = 420;
const SPRING_DAMPING = 28;

export const BoardInteractionOverlay: React.FC<BoardInteractionOverlayProps> = ({
  metrics,
  pieceSet,
  activeDrag,
  hoverSq,
  hoverIsLegal,
  hoverIsCapture,
  snapBack,
  captureGhost,
  onSnapBackDone,
}) => {
  const [snapPos, setSnapPos] = useState<{ x: number; y: number } | null>(null);
  const doneRef = useRef(onSnapBackDone);
  doneRef.current = onSnapBackDone;

  // Damped spring integrator for illegal drop snap-back (stiffness: 420, damping: 28)
  useEffect(() => {
    if (!snapBack) {
      setSnapPos(null);
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      doneRef.current(snapBack.id);
      return;
    }

    let x = snapBack.startX;
    let y = snapBack.startY;
    let vx = 0;
    let vy = 0;
    let lastTs = performance.now();
    const startTs = lastTs;
    let rafId = 0;

    setSnapPos({ x, y });

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const ax = -SPRING_STIFFNESS * (x - snapBack.targetX) - SPRING_DAMPING * vx;
      const ay = -SPRING_STIFFNESS * (y - snapBack.targetY) - SPRING_DAMPING * vy;
      vx += ax * dt;
      vy += ay * dt;
      x += vx * dt;
      y += vy * dt;

      const dist = Math.hypot(x - snapBack.targetX, y - snapBack.targetY);
      const speed = Math.hypot(vx, vy);

      if ((dist < 0.5 && speed < 8) || now - startTs > 650) {
        setSnapPos(null);
        doneRef.current(snapBack.id);
        return;
      }

      setSnapPos({ x, y });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [snapBack]);

  if (!metrics) return null;
  const sqSize = metrics.squareSize;
  const pieceBox = sqSize * 0.88;

  const getSquareRectStyle = (sq: number): React.CSSProperties => {
    const { vCol, vRow } = logicalToVisualCoords(sq, metrics.flipped);
    return {
      left: vCol * sqSize,
      top: vRow * sqSize,
      width: sqSize,
      height: sqSize,
    };
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-30" aria-hidden="true">
      {/* 1. Origin square recessed dim ring during drag */}
      {activeDrag && (
        <div
          style={getSquareRectStyle(activeDrag.fromSq)}
          className="absolute flex items-center justify-center"
        >
          <div className="absolute inset-0 bg-black/14" />
          <div className="w-[74%] h-[74%] rounded-full border-2 border-white/22 shadow-[inset_0_2px_6px_rgba(0,0,0,0.28)]" />
        </div>
      )}

      {/* 2. Hover legal expanding translucent ring OR warm amber/crimson capture edge */}
      {activeDrag && !activeDrag.isOutsideCancel && hoverSq !== null && hoverSq !== activeDrag.fromSq && (
        <div
          style={getSquareRectStyle(hoverSq)}
          className="absolute flex items-center justify-center"
        >
          {hoverIsCapture ? (
            <>
              <div className="absolute inset-0 bg-gradient-to-br from-amber-500/20 via-transparent to-rose-600/28" />
              <div className="absolute inset-[3%] rounded-[4px] border-[3px] border-amber-400/85 shadow-[inset_0_0_12px_rgba(225,29,72,0.45)]" />
            </>
          ) : hoverIsLegal ? (
            <>
              <div className="absolute inset-0 bg-white/14" />
              <div className="w-[82%] h-[82%] rounded-full border-[3px] border-white/60 opacity-35 target-ring-pulse" />
            </>
          ) : (
            <div className="absolute inset-0 ring-2 ring-inset ring-white/25" />
          )}
        </div>
      )}

      {/* 3. Capture 90ms micro-dissolve ghost */}
      {captureGhost && (
        <div
          key={captureGhost.id}
          style={getSquareRectStyle(captureGhost.sq)}
          className="absolute flex items-center justify-center"
        >
          <div className="w-[88%] h-[88%] piece-capture-dissolve">
            <ChessPieceSvg
              color={captureGhost.piece.color}
              type={captureGhost.piece.type}
              pieceSet={pieceSet}
            />
          </div>
        </div>
      )}

      {/* 4. Damped spring snap-back piece on illegal drop */}
      {snapBack && snapPos && (
        <div
          style={{
            width: pieceBox,
            height: pieceBox,
            transform: `translate(${snapPos.x - pieceBox / 2}px, ${snapPos.y - pieceBox / 2}px) scale(1.06)`,
            filter: 'drop-shadow(0 10px 16px rgba(0,0,0,0.28))',
            willChange: 'transform',
          }}
          className="absolute top-0 left-0"
        >
          <ChessPieceSvg
            color={snapBack.piece.color}
            type={snapBack.piece.type}
            pieceSet={pieceSet}
          />
        </div>
      )}

      {/* 5. Active floating dragged piece: outer wrapper tracks position with zero lag; inner handles 80ms spring scale lift, dynamic shadow, and ±6° velocity tilt */}
      {activeDrag && (
        <div
          style={{
            width: pieceBox,
            height: pieceBox,
            transform: `translate(${activeDrag.pieceCenterX - pieceBox / 2}px, ${activeDrag.pieceCenterY - pieceBox / 2}px)`,
            willChange: 'transform',
          }}
          className="absolute top-0 left-0"
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              transform: `scale(${activeDrag.lifted ? 1.22 : 1.04}) rotate(${activeDrag.tiltDeg.toFixed(2)}deg)`,
              opacity: activeDrag.isOutsideCancel ? 0.45 : 1,
              filter: 'drop-shadow(0 18px 28px rgba(0,0,0,0.34))',
              transition: 'transform 80ms cubic-bezier(0.22, 1.38, 0.36, 1), opacity 90ms ease',
              willChange: 'transform, opacity',
            }}
          >
            <ChessPieceSvg
              color={activeDrag.piece.color}
              type={activeDrag.piece.type}
              pieceSet={pieceSet}
            />
          </div>
        </div>
      )}
    </div>
  );
};
