import React, { useMemo, useState } from 'react';
import {
  type Color,
  type Piece,
  type PieceType,
  type Position,
  STARTING_FEN,
  clonePosition,
  parseFen,
  toFen,
  validatePositionLegality,
} from '../engine/chessEngine';
import { ChessBoard, type BoardTheme } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieces';
import { playSound } from '../engine/soundEngine';
import { Trash2, RotateCcw, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';

interface BoardEditorProps {
  initialFen: string;
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'modern';
  onLaunchPlay: (fen: string) => void;
  onLaunchAnalysis: (fen: string) => void;
}

const PALETTE_PIECES: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export const BoardEditor: React.FC<BoardEditorProps> = ({
  initialFen,
  boardTheme,
  pieceSet,
  onLaunchPlay,
  onLaunchAnalysis,
}) => {
  const [pos, setPos] = useState<Position>(() => {
    return parseFen(initialFen).position ?? parseFen(STARTING_FEN).position!;
  });
  const [brush, setBrush] = useState<Piece | 'erase'>({ color: 'w', type: 'q' });
  const [fenDraft, setFenDraft] = useState(() => toFen(pos));

  const validationError = useMemo(() => validatePositionLegality(pos), [pos]);
  const currentFen = useMemo(() => toFen(pos), [pos]);

  const updatePos = (updater: (draft: Position) => void) => {
    setPos((prev) => {
      const next = clonePosition(prev);
      updater(next);
      setFenDraft(toFen(next));
      return next;
    });
  };

  const handleSquareClick = (sq: number) => {
    playSound(brush === 'erase' ? 'move-opponent' : 'move-self', { fileIndex: sq % 8 });
    updatePos((draft) => {
      draft.board[sq] = brush === 'erase' ? null : { ...brush };
    });
  };

  const applyFenInput = () => {
    const parsed = parseFen(fenDraft);
    if (parsed.position) {
      setPos(parsed.position);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,520px)_1fr] gap-6 items-start">
      <div className="w-full max-w-[520px] mx-auto">
        <ChessBoard
          position={pos}
          theme={boardTheme}
          pieceSet={pieceSet}
          onEditorClick={handleSquareClick}
        />
      </div>

      <div className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-serif text-lg font-semibold text-slate-900 dark:text-slate-100">
            Position Editor
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const start = parseFen(STARTING_FEN).position!;
                setPos(start);
                setFenDraft(STARTING_FEN);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Start
            </button>
            <button
              type="button"
              onClick={() =>
                updatePos((d) => {
                  d.board = new Array(64).fill(null);
                  d.board[60] = { color: 'w', type: 'k' };
                  d.board[4] = { color: 'b', type: 'k' };
                  d.castling = { wK: false, wQ: false, bK: false, bQ: false };
                  d.epSquare = null;
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
        </div>

        {/* Piece Brush Palette */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Select a piece, then click any square to place it
          </p>
          {(['w', 'b'] as Color[]).map((c) => (
            <div key={c} className="flex items-center gap-2 flex-wrap">
              <span className="w-12 text-xs text-slate-500 dark:text-slate-400">
                {c === 'w' ? 'White' : 'Black'}
              </span>
              {PALETTE_PIECES.map((t) => {
                const active = brush !== 'erase' && brush.color === c && brush.type === t;
                return (
                  <button
                    key={`${c}-${t}`}
                    type="button"
                    onClick={() => setBrush({ color: c, type: t })}
                    className={`w-10 h-10 p-1 rounded-lg border cursor-pointer transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D242C] hover:border-slate-400'
                    }`}
                    aria-label={`${c === 'w' ? 'White' : 'Black'} ${t}`}
                  >
                    <ChessPieceSvg color={c} type={t} pieceSet={pieceSet} />
                  </button>
                );
              })}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setBrush('erase')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
              brush === 'erase'
                ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" /> Eraser tool
          </button>
        </div>

        {/* Turn, Castling & Counters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-white/8">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Side to move</label>
            <div className="flex gap-1 p-1 bg-slate-100 dark:bg-[#1D242C] rounded-lg">
              {(['w', 'b'] as Color[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updatePos((d) => { d.turn = c; })}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    pos.turn === c
                      ? 'bg-white dark:bg-[#2B3440] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {c === 'w' ? 'White' : 'Black'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Castling rights</label>
            <div className="flex items-center gap-2">
              {(
                [
                  ['wK', 'K'],
                  ['wQ', 'Q'],
                  ['bK', 'k'],
                  ['bQ', 'q'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => updatePos((d) => { d.castling[key] = !d.castling[key]; })}
                  className={`flex-1 py-1.5 text-xs font-mono font-medium rounded-md border cursor-pointer ${
                    pos.castling[key]
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Halfmove clock</label>
            <input
              type="number"
              min={0}
              max={150}
              value={pos.halfMoveClock}
              onChange={(e) =>
                updatePos((d) => {
                  d.halfMoveClock = Math.max(0, parseInt(e.target.value || '0', 10));
                })
              }
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1216] text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">Fullmove number</label>
            <input
              type="number"
              min={1}
              value={pos.fullMoveNumber}
              onChange={(e) =>
                updatePos((d) => {
                  d.fullMoveNumber = Math.max(1, parseInt(e.target.value || '1', 10));
                })
              }
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1216] text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Live FEN field */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400">FEN string</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={fenDraft}
              onChange={(e) => setFenDraft(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1216] text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={applyFenInput}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
            >
              Load
            </button>
          </div>
          {validationError ? (
            <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {validationError}
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Legal position ready to launch
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            disabled={Boolean(validationError)}
            onClick={() => onLaunchPlay(currentFen)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-sm font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            Play position <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={Boolean(validationError)}
            onClick={() => onLaunchAnalysis(currentFen)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-45 text-slate-800 dark:text-slate-100 text-sm font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            Analyze position
          </button>
        </div>
      </div>
    </div>
  );
};
