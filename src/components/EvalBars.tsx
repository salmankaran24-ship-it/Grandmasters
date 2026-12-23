import React from 'react';
import { formatEvalScore } from '../engine/aiEngine';

interface EvalBarProps {
  scoreCp: number;
  mateIn: number | null;
  wdl: [number, number, number]; // [winPct, drawPct, lossPct] from White's perspective
  flipped?: boolean;
  showFullWdl?: boolean;
}

/**
 * Vertical Stockfish-style WDL Evaluation Bar (20px wide, 4px radius).
 * - White segment fills from bottom (#FFFFFF)
 * - Draw segment in #8B8987 (full WDL 3-segment mode)
 * - Black segment fills from top (#2B2927 / #403D39)
 * - Smooth 300ms ease-out transitions
 * - Numeric eval (10px ExtraBold) anchored at winning side
 */
export const VerticalWdlEvalBar: React.FC<EvalBarProps> = ({
  scoreCp,
  mateIn,
  wdl,
  flipped = false,
  showFullWdl = true,
}) => {
  const [winPct, drawPct, lossPct] = wdl;
  const whiteAdv = mateIn !== null ? mateIn > 0 : scoreCp >= 0;
  const label = formatEvalScore(scoreCp, mateIn);

  const bottomIsWhite = !flipped;
  const whiteHeight = showFullWdl ? winPct : Math.max(4, Math.min(96, winPct + drawPct * 0.5));
  const drawHeight = showFullWdl ? drawPct : 0;
  const blackHeight = Math.max(0, 100 - whiteHeight - drawHeight);

  const whiteOnBottom = bottomIsWhite;
  const labelAtBottom = (whiteAdv && whiteOnBottom) || (!whiteAdv && !whiteOnBottom);

  return (
    <div
      className="relative w-[20px] h-full rounded-[4px] overflow-hidden shrink-0 select-none bg-[#403D39] border border-black/25"
      role="img"
      aria-label={`Evaluation ${label}. White win ${Math.round(winPct)}%, draw ${Math.round(drawPct)}%, black win ${Math.round(lossPct)}%`}
    >
      <div className="flex flex-col w-full h-full">
        {whiteOnBottom ? (
          <>
            <div
              className="w-full bg-[#2B2927] transition-[height] duration-300 ease-out"
              style={{ height: `${blackHeight}%` }}
            />
            {showFullWdl && (
              <div
                className="w-full bg-[#8B8987] transition-[height] duration-300 ease-out"
                style={{ height: `${drawHeight}%` }}
              />
            )}
            <div
              className="w-full bg-[#FFFFFF] transition-[height] duration-300 ease-out"
              style={{ height: `${whiteHeight}%` }}
            />
          </>
        ) : (
          <>
            <div
              className="w-full bg-[#FFFFFF] transition-[height] duration-300 ease-out"
              style={{ height: `${whiteHeight}%` }}
            />
            {showFullWdl && (
              <div
                className="w-full bg-[#8B8987] transition-[height] duration-300 ease-out"
                style={{ height: `${drawHeight}%` }}
              />
            )}
            <div
              className="w-full bg-[#2B2927] transition-[height] duration-300 ease-out"
              style={{ height: `${blackHeight}%` }}
            />
          </>
        )}
      </div>

      {/* Numeric eval anchored at dominant side */}
      <span
        className={`absolute inset-x-0 text-center font-mono text-[8.5px] font-extrabold leading-none tracking-tighter tabular-nums pointer-events-none ${
          labelAtBottom ? 'bottom-1' : 'top-1'
        } ${whiteAdv ? 'text-[#262421]' : 'text-[#FFFFFF]'}`}
      >
        {label.replace('+', '')}
      </span>
    </div>
  );
};

/**
 * Horizontal Stockfish-style WDL Bar (18px height, 3-segment left-to-right).
 * Shows exact Win% | Draw% | Loss% percentages with a mini chevron pointer
 * indicating the dominant side.
 */
export const HorizontalWdlEvalBar: React.FC<EvalBarProps> = ({
  scoreCp,
  mateIn,
  wdl,
}) => {
  const [rawW, rawD, rawL] = wdl;
  const winPct = Math.round(rawW);
  const drawPct = Math.round(rawD);
  const lossPct = Math.max(0, 100 - winPct - drawPct);
  const whiteAdv = mateIn !== null ? mateIn > 0 : scoreCp >= 0;
  const label = formatEvalScore(scoreCp, mateIn);

  return (
    <div
      className="relative w-full h-[18px] rounded-[4px] overflow-hidden flex items-center text-[10px] font-mono font-extrabold tabular-nums select-none border border-black/20"
      aria-label={`WDL evaluation ${label}: ${winPct}% White, ${drawPct}% Draw, ${lossPct}% Black`}
    >
      <div
        className="h-full bg-[#FFFFFF] text-[#262421] flex items-center justify-start px-1.5 transition-[width] duration-300 ease-out overflow-hidden whitespace-nowrap"
        style={{ width: `${Math.max(0, winPct)}%` }}
      >
        {winPct >= 14 && (
          <span className="inline-flex items-center gap-0.5 leading-none">
            {whiteAdv && <span aria-hidden="true">▸</span>}
            {winPct}%
          </span>
        )}
      </div>

      <div
        className="h-full bg-[#8B8987] text-white flex items-center justify-center transition-[width] duration-300 ease-out overflow-hidden whitespace-nowrap"
        style={{ width: `${Math.max(0, drawPct)}%` }}
      >
        {drawPct >= 14 && <span className="leading-none">{drawPct}%</span>}
      </div>

      <div
        className="h-full bg-[#2B2927] text-white flex items-center justify-end px-1.5 transition-[width] duration-300 ease-out overflow-hidden whitespace-nowrap"
        style={{ width: `${Math.max(0, lossPct)}%` }}
      >
        {lossPct >= 14 && (
          <span className="inline-flex items-center gap-0.5 leading-none">
            {lossPct}%
            {!whiteAdv && <span aria-hidden="true">◂</span>}
          </span>
        )}
      </div>
    </div>
  );
};
