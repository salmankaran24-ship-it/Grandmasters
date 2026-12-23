import React from 'react';
import { formatEvalScore } from '../../engine/aiEngine';

interface BotEvalBarProps {
  scoreCp: number;
  mateIn: number | null;
  flipped?: boolean;
}

/**
 * Crisp Chess.com-style vertical evaluation bar for the split-screen Bot Arena.
 * White fills from bottom when unflipped; displays exact pawn advantage or M#.
 */
export const BotEvalBar: React.FC<BotEvalBarProps> = ({
  scoreCp,
  mateIn,
  flipped = false,
}) => {
  const whiteAdv = mateIn !== null ? mateIn > 0 : scoreCp >= 0;
  const label = formatEvalScore(scoreCp, mateIn).replace('+', '');

  // Logistic curve tuned for intuitive visual eval shifts (±8 pawns fills bar)
  const whitePct =
    mateIn !== null
      ? mateIn > 0
        ? 100
        : 0
      : Math.max(4, Math.min(96, 50 + 50 * Math.tanh(scoreCp / 340)));

  const blackPct = 100 - whitePct;
  const labelAtBottom = (whiteAdv && !flipped) || (!whiteAdv && flipped);

  return (
    <div
      className="relative w-[24px] h-full rounded-[4px] overflow-hidden shrink-0 border border-black/30 bg-[#2B2927] select-none"
      role="img"
      aria-label={`Engine evaluation ${formatEvalScore(scoreCp, mateIn)}`}
    >
      <div className="flex flex-col w-full h-full">
        {!flipped ? (
          <>
            <div
              className="w-full bg-[#3A3835] transition-[height] duration-300 ease-out"
              style={{ height: `${blackPct}%` }}
            />
            <div
              className="w-full bg-[#FFFFFF] transition-[height] duration-300 ease-out"
              style={{ height: `${whitePct}%` }}
            />
          </>
        ) : (
          <>
            <div
              className="w-full bg-[#FFFFFF] transition-[height] duration-300 ease-out"
              style={{ height: `${whitePct}%` }}
            />
            <div
              className="w-full bg-[#3A3835] transition-[height] duration-300 ease-out"
              style={{ height: `${blackPct}%` }}
            />
          </>
        )}
      </div>
      <span
        className={`absolute inset-x-0 text-center font-mono text-[9px] font-extrabold tracking-tighter tabular-nums pointer-events-none ${
          labelAtBottom ? 'bottom-1' : 'top-1'
        } ${whiteAdv ? 'text-[#262421]' : 'text-white'}`}
      >
        {label}
      </span>
    </div>
  );
};
