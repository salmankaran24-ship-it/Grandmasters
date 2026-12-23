import React, { useEffect, useRef } from 'react';
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Play,
  Pause,
} from 'lucide-react';
import type { MoveRecord } from '../engine/gameState';
import type { ThemePalette } from '../theme/designTokens';

interface MoveRibbonScrubberProps {
  moves: MoveRecord[];
  currentPly: number;
  isAutoPlaying: boolean;
  palette: ThemePalette;
  onScrubToPly: (ply: number) => void;
  onToggleAutoPlay: () => void;
}

/**
 * Compact 52px Move List Ribbon & Navigation Scrubber:
 * - Horizontal scrollable move-pair ribbon ("1. e4 e5  2. Nf3 Nc6")
 * - Active ply pill (#454340) + 2px bottom green indicator (#81B64C)
 * - |<<, <, Play/Pause, >, >>| step controls
 * - Thin draggable progress scrubber (#3D3B38 track, #81B64C thumb)
 */
export const MoveRibbonScrubber: React.FC<MoveRibbonScrubberProps> = ({
  moves,
  currentPly,
  isAutoPlaying,
  palette,
  onScrubToPly,
  onToggleAutoPlay,
}) => {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const totalPlies = moves.length;

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [currentPly]);

  return (
    <div
      style={{
        backgroundColor: palette.surfaceElevated,
        borderTopColor: palette.divider,
        borderBottomColor: palette.divider,
      }}
      className="w-full border-t border-b flex flex-col justify-center shrink-0"
    >
      {/* Thin draggable progress scrubber track */}
      {totalPlies > 0 && (
        <div className="px-3 pt-1 flex items-center">
          <input
            type="range"
            min={0}
            max={totalPlies}
            value={currentPly}
            onChange={(e) => onScrubToPly(Number(e.target.value))}
            aria-label="Move history scrubber"
            className="w-full h-1 rounded-full appearance-none cursor-pointer accent-[#81B64C]"
            style={{
              backgroundColor: palette.divider,
              accentColor: palette.accentGreen,
            }}
          />
        </div>
      )}

      {/* Horizontal move-pair ribbon + compact step controls */}
      <div className="h-[46px] flex items-center gap-1 px-1.5">
        <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar px-1 min-w-0">
          {totalPlies === 0 ? (
            <span
              className="text-xs font-mono whitespace-nowrap"
              style={{ color: palette.textTertiary }}
            >
              No moves yet — tap or drag to play
            </span>
          ) : (
            Array.from({ length: Math.ceil(totalPlies / 2) }).map((_, pairIdx) => {
              const wMove = moves[pairIdx * 2];
              const bMove = moves[pairIdx * 2 + 1];
              return (
                <div key={pairIdx} className="inline-flex items-center gap-0.5 shrink-0">
                  <span
                    className="text-[11px] font-mono tabular-nums pl-1 pr-0.5"
                    style={{ color: palette.textTertiary }}
                  >
                    {pairIdx + 1}.
                  </span>
                  {wMove && (
                    <button
                      ref={currentPly === wMove.ply ? activeRef : undefined}
                      type="button"
                      onClick={() => onScrubToPly(wMove.ply)}
                      style={{
                        backgroundColor:
                          currentPly === wMove.ply ? palette.activePlyBg : 'transparent',
                        color:
                          currentPly === wMove.ply ? palette.textPrimary : palette.textSecondary,
                        borderBottomColor:
                          currentPly === wMove.ply ? palette.accentGreen : 'transparent',
                      }}
                      className="px-1.5 py-1 rounded-[4px] border-b-2 text-xs font-mono font-semibold tabular-nums cursor-pointer whitespace-nowrap transition-colors"
                    >
                      {wMove.san}
                    </button>
                  )}
                  {bMove && (
                    <button
                      ref={currentPly === bMove.ply ? activeRef : undefined}
                      type="button"
                      onClick={() => onScrubToPly(bMove.ply)}
                      style={{
                        backgroundColor:
                          currentPly === bMove.ply ? palette.activePlyBg : 'transparent',
                        color:
                          currentPly === bMove.ply ? palette.textPrimary : palette.textSecondary,
                        borderBottomColor:
                          currentPly === bMove.ply ? palette.accentGreen : 'transparent',
                      }}
                      className="px-1.5 py-1 rounded-[4px] border-b-2 text-xs font-mono font-semibold tabular-nums cursor-pointer whitespace-nowrap transition-colors"
                    >
                      {bMove.san}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Step Navigation Controls */}
        <div
          className="flex items-center shrink-0 pl-1 border-l"
          style={{ borderColor: palette.divider }}
        >
          <button
            type="button"
            disabled={currentPly <= 0}
            onClick={() => onScrubToPly(0)}
            aria-label="First move"
            className="w-8 h-9 flex items-center justify-center rounded-md disabled:opacity-30 cursor-pointer hover:bg-black/10"
            style={{ color: palette.textSecondary }}
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={currentPly <= 0}
            onClick={() => onScrubToPly(currentPly - 1)}
            aria-label="Step back"
            className="w-8 h-9 flex items-center justify-center rounded-md disabled:opacity-30 cursor-pointer hover:bg-black/10"
            style={{ color: palette.textSecondary }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={totalPlies === 0}
            onClick={onToggleAutoPlay}
            aria-label={isAutoPlaying ? 'Pause auto-replay' : 'Play auto-replay'}
            className="w-8 h-9 flex items-center justify-center rounded-md disabled:opacity-30 cursor-pointer hover:bg-black/10"
            style={{ color: isAutoPlaying ? palette.accentGreen : palette.textSecondary }}
          >
            {isAutoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            disabled={currentPly >= totalPlies}
            onClick={() => onScrubToPly(currentPly + 1)}
            aria-label="Step forward"
            className="w-8 h-9 flex items-center justify-center rounded-md disabled:opacity-30 cursor-pointer hover:bg-black/10"
            style={{ color: palette.textSecondary }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={currentPly >= totalPlies}
            onClick={() => onScrubToPly(totalPlies)}
            aria-label="Latest move"
            className="w-8 h-9 flex items-center justify-center rounded-md disabled:opacity-30 cursor-pointer hover:bg-black/10"
            style={{ color: palette.textSecondary }}
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
