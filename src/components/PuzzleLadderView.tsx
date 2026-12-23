import React, { useEffect, useMemo, useState } from 'react';
import {
  type ChessMove,
  algebraicToSquare,
  applyMove,
  generateLegalMovesWithSan,
  getGameStatus,
  parseFen,
} from '../engine/chessEngine';
import { PUZZLE_PACK } from '../data/puzzles';
import { ChessBoard, type BoardTheme } from './ChessBoard';
import { playChessSound, playMoveAudio, triggerHaptic } from '../engine/sound';
import { Lightbulb, RotateCcw, ArrowRight, CheckCircle2, XCircle, Trophy } from 'lucide-react';

interface PuzzleLadderViewProps {
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'modern';
  highContrast: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onPuzzleSolved?: (delta: number, newRating: number, puzzleTitle: string) => void;
}

interface PuzzleStats {
  solvedIds: string[];
  streak: number;
  xp: number;
  rating: number;
}

const STORAGE_KEY = 'gm_studio_puzzle_stats_v1';

function loadStats(): PuzzleStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as PuzzleStats;
  } catch {
    // ignore storage errors
  }
  return { solvedIds: [], streak: 0, xp: 0, rating: 950 };
}

export const PuzzleLadderView: React.FC<PuzzleLadderViewProps> = ({
  boardTheme,
  pieceSet,
  highContrast,
  soundEnabled,
  hapticsEnabled,
  onPuzzleSolved,
}) => {
  const [stats, setStats] = useState<PuzzleStats>(loadStats);
  const [activeIndex, setActiveIndex] = useState(0);
  const puzzle = PUZZLE_PACK[activeIndex];

  const [pos, setPos] = useState(() => parseFen(puzzle.fen).position!);
  const [solutionStep, setSolutionStep] = useState(0);
  const [hintTier, setHintTier] = useState<0 | 1 | 2 | 3>(0);
  const [status, setStatus] = useState<'active' | 'wrong' | 'solved'>('active');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [flash, setFlash] = useState<{ sq: number; kind: 'correct' | 'wrong' } | null>(null);
  const [lastMove, setLastMove] = useState<{ from: number; to: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // ignore storage errors
    }
  }, [stats]);

  useEffect(() => {
    setPos(parseFen(puzzle.fen).position!);
    setSolutionStep(0);
    setHintTier(0);
    setStatus('active');
    setElapsedSec(0);
    setFlash(null);
    setLastMove(null);
  }, [puzzle.fen]);

  useEffect(() => {
    if (status === 'solved') return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [status, activeIndex]);

  const legalMoves = useMemo(() => generateLegalMovesWithSan(pos), [pos]);
  const playerColor = useMemo(() => parseFen(puzzle.fen).position!.turn, [puzzle.fen]);

  const expectedUci = puzzle.solutionUci[solutionStep];
  const hintSquares = useMemo(() => {
    if (hintTier === 0 || !expectedUci) return undefined;
    const fromSq = algebraicToSquare(expectedUci.slice(0, 2)) ?? undefined;
    const toSq = algebraicToSquare(expectedUci.slice(2, 4)) ?? undefined;
    if (hintTier === 1) return { from: fromSq };
    return { from: fromSq, to: toSq };
  }, [hintTier, expectedUci]);

  const handleMove = (move: ChessMove) => {
    if (status === 'solved') return;
    if (move.uci === expectedUci) {
      const nextPos = applyMove(pos, move);
      setPos(nextPos);
      setLastMove({ from: move.from, to: move.to });
      setFlash({ sq: move.to, kind: 'correct' });
      const isMate = getGameStatus(nextPos, []).state === 'checkmate';
      playMoveAudio(move, { enabled: soundEnabled, isSelf: true, isCheckmate: isMate, force: soundEnabled });
      triggerHaptic(35, hapticsEnabled);

      const nextStep = solutionStep + 1;
      if (nextStep >= puzzle.solutionUci.length) {
        setStatus('solved');
        const alreadySolved = stats.solvedIds.includes(puzzle.id);
        if (!alreadySolved) {
          const delta = Math.max(8, Math.round((puzzle.rating - stats.rating) * 0.08 + 14));
          const newRating = stats.rating + delta;
          setStats((prev) => ({
            solvedIds: [...prev.solvedIds, puzzle.id],
            streak: prev.streak + 1,
            xp: prev.xp + puzzle.xpReward,
            rating: newRating,
          }));
          onPuzzleSolved?.(delta, newRating, puzzle.title);
        }
      } else {
        setStatus('active');
        setSolutionStep(nextStep);
        setHintTier(0);
        // Auto-play forced opponent reply after brief pause
        const replyUci = puzzle.solutionUci[nextStep];
        window.setTimeout(() => {
          const replyLegal = generateLegalMovesWithSan(nextPos);
          const reply = replyLegal.find((m) => m.uci === replyUci);
          if (reply) {
            setPos(applyMove(nextPos, reply));
            setLastMove({ from: reply.from, to: reply.to });
            setSolutionStep(nextStep + 1);
            playMoveAudio(reply, { enabled: soundEnabled, isSelf: false, force: soundEnabled });
          }
        }, 420);
      }
    } else {
      setStatus('wrong');
      setFlash({ sq: move.to, kind: 'wrong' });
      playChessSound('wrong', soundEnabled, move.to % 8);
      triggerHaptic([45, 50, 45], hapticsEnabled);
      window.setTimeout(() => setFlash(null), 650);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Progress Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/8">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Daily Puzzle Ladder
          </h1>
          <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span>Streak: {stats.streak}</span>
            <span aria-hidden="true">·</span>
            <span>Rating: {stats.rating}</span>
            <span aria-hidden="true">·</span>
            <span>XP: {stats.xp}</span>
            <span aria-hidden="true">·</span>
            <span>Offline Pack Cached</span>
          </div>
        </div>

        {/* Ladder Stepper */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {PUZZLE_PACK.map((p, idx) => {
            const done = stats.solvedIds.includes(p.id);
            const current = idx === activeIndex;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`w-9 h-9 rounded-lg text-xs font-mono font-semibold cursor-pointer transition-colors border ${
                  current
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : done
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-white dark:bg-[#161C22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-slate-400'
                }`}
                aria-label={`Puzzle ${p.step}: ${p.title}`}
              >
                {p.step}
              </button>
            );
          })}
        </div>
      </div>

      {/* Board & Coaching Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,540px)_1fr] gap-7 items-start">
        <div className="w-full max-w-[540px] mx-auto">
          <ChessBoard
            position={pos}
            flipped={playerColor === 'b'}
            theme={boardTheme}
            highContrast={highContrast}
            pieceSet={pieceSet}
            legalMoves={legalMoves}
            allowColor={status === 'solved' ? undefined : playerColor}
            lastMove={lastMove}
            hintSquares={hintSquares}
            feedbackFlash={flash}
            onMove={handleMove}
          />
        </div>

        <div className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Step {puzzle.step} of {PUZZLE_PACK.length} · {puzzle.difficulty} · {puzzle.rating} Elo
              </p>
              <h2 className="font-serif text-2xl font-semibold text-slate-900 dark:text-slate-50 mt-1">
                {puzzle.title}
              </h2>
            </div>
            <span className="font-mono text-sm tabular-nums text-slate-600 dark:text-slate-300">
              {Math.floor(elapsedSec / 60)}:{(elapsedSec % 60).toString().padStart(2, '0')}
            </span>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300">
            {playerColor === 'w' ? 'White to move.' : 'Black to move.'} Find the strongest tactical sequence to advance the ladder.
          </p>

          {status === 'solved' && (
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                Solved — {puzzle.motif}. Earned +{puzzle.xpReward} XP.
              </span>
            </div>
          )}

          {status === 'wrong' && (
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>Not the best move. Look closely at forcing checks and captures, then try again.</span>
            </div>
          )}

          {/* 3-Tier Hint Box */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/8">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Progressive hints ({hintTier}/3)
              </span>
              <button
                type="button"
                disabled={hintTier >= 3 || status === 'solved'}
                onClick={() => setHintTier((h) => Math.min(3, h + 1) as 0 | 1 | 2 | 3)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-45 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                {hintTier === 0
                  ? 'Highlight piece'
                  : hintTier === 1
                    ? 'Highlight target'
                    : hintTier === 2
                      ? 'Show motif'
                      : 'All hints shown'}
              </button>
            </div>
            {hintTier >= 3 && (
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0F1419] p-3 rounded-lg border border-slate-200 dark:border-white/8">
                {puzzle.hintText}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setPos(parseFen(puzzle.fen).position!);
                setSolutionStep(0);
                setHintTier(0);
                setStatus('active');
                setFlash(null);
                setLastMove(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Retry
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((i) => (i + 1) % PUZZLE_PACK.length)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium cursor-pointer"
            >
              {activeIndex === PUZZLE_PACK.length - 1 ? (
                <>
                  <Trophy className="w-4 h-4" /> Restart Ladder
                </>
              ) : (
                <>
                  Next Puzzle <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
