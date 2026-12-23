import React, { useEffect, useMemo, useState } from 'react';
import {
  type ChessMove,
  applyMove,
  generateLegalMovesWithSan,
  parseFen,
  parsePgn,
} from '../../engine/chessEngine';
import {
  ENDGAME_STUDIES,
  MASTER_GAMES,
  SM2_PUZZLE_DECK,
  type Sm2CardState,
  sm2Update,
} from '../../data/learn/endgamesAndGames';
import { ChessBoard, type BoardTheme } from '../ChessBoard';
import { playChessSound, playMoveAudio, triggerHaptic } from '../../engine/sound';
import { ArrowLeft, ChevronLeft, ChevronRight, CheckCircle2, Lightbulb } from 'lucide-react';

interface SharedLearnProps {
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'modern';
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onBack: () => void;
}

export const EndgamesView: React.FC<SharedLearnProps> = ({
  boardTheme,
  pieceSet,
  soundEnabled,
  hapticsEnabled,
  onBack,
}) => {
  const [idx, setIdx] = useState(0);
  const study = ENDGAME_STUDIES[idx];
  const [pos, setPos] = useState(() => parseFen(study.fen).position!);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setPos(parseFen(study.fen).position!);
    setMsg(null);
  }, [study.fen]);

  const legalMoves = useMemo(() => generateLegalMovesWithSan(pos), [pos]);

  const handleMove = (move: ChessMove) => {
    setPos(applyMove(pos, move));
    playMoveAudio(move, { enabled: soundEnabled, isSelf: true, force: soundEnabled });
    if (move.uci === study.bestMoveUci) {
      triggerHaptic(25, hapticsEnabled);
      setMsg(`Exact tablebase move! ${study.keyRule}`);
    } else {
      setMsg(`Alternative played. Tablebase prefers ${study.bestMoveUci}.`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-300 hover:text-white cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Learn Hub
        </button>
        <div className="flex gap-1.5 overflow-x-auto">
          {ENDGAME_STUDIES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIdx(i)}
              className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                i === idx ? 'bg-[#81B64C] text-white font-medium' : 'bg-[#262421] text-neutral-300'
              }`}
            >
              {s.title.split(' — ')[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,490px)_1fr] gap-6 items-start">
        <div className="w-full max-w-[490px] mx-auto">
          <ChessBoard
            position={pos}
            flipped={study.sideToMove === 'b'}
            theme={boardTheme}
            pieceSet={pieceSet}
            legalMoves={legalMoves}
            onMove={handleMove}
          />
        </div>
        <div className="bg-[#262421] border border-white/8 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className={study.wdlBadge === 'WIN' ? 'text-[#81B64C] font-semibold' : 'text-sky-400 font-semibold'}>
              {study.wdlBadge}
            </span>
            <span className="text-neutral-400">{study.dtzBadge}</span>
            <span className="text-neutral-400">· {study.category}</span>
          </div>
          <h2 className="font-serif text-2xl font-semibold text-white">{study.title}</h2>
          <p className="text-sm text-neutral-300 leading-relaxed">{study.lessonText}</p>
          <p className="text-xs text-[#B6E088] bg-[#81B64C]/10 border border-[#81B64C]/25 p-3 rounded-lg">
            Key Rule: {study.keyRule}
          </p>
          {msg && <p className="text-xs font-medium text-white">{msg}</p>}
          <button
            type="button"
            onClick={() => { setPos(parseFen(study.fen).position!); setMsg(null); }}
            className="px-4 py-2 rounded-lg border border-white/12 text-xs text-neutral-200 hover:bg-white/5 cursor-pointer"
          >
            Reset Study
          </button>
        </div>
      </div>
    </div>
  );
};

export const MasterGamesView: React.FC<SharedLearnProps> = ({
  boardTheme,
  pieceSet,
  soundEnabled,
  onBack,
}) => {
  const [query, setQuery] = useState('');
  const [resultFilter, setResultFilter] = useState('ALL');
  const [gameIdx, setGameIdx] = useState(0);
  const filteredGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MASTER_GAMES.filter((g) => {
      if (resultFilter !== 'ALL' && g.result !== resultFilter) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.white.toLowerCase().includes(q) ||
        g.black.toLowerCase().includes(q) ||
        g.eco.toLowerCase().includes(q) ||
        g.theme.toLowerCase().includes(q)
      );
    });
  }, [query, resultFilter]);
  const game = filteredGames[gameIdx] ?? filteredGames[0] ?? MASTER_GAMES[0];
  const parsed = useMemo(() => parsePgn(game.pgn), [game.pgn]);
  const [ply, setPly] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const atKeyMoment = ply === game.keyMoment.plyIndex;

  useEffect(() => {
    setPly(0);
    setRevealed(false);
  }, [game.id]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-300 hover:text-white cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Learn Hub
        </button>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setGameIdx(0); }}
            placeholder="Filter player, ECO, theme..."
            className="px-2.5 py-1.5 text-xs rounded-lg bg-[#262421] border border-white/10 text-white placeholder:text-neutral-500"
          />
          <select
            value={resultFilter}
            onChange={(e) => { setResultFilter(e.target.value); setGameIdx(0); }}
            className="px-2 py-1.5 text-xs rounded-lg bg-[#262421] border border-white/10 text-white"
            aria-label="Filter game result"
          >
            <option value="ALL">All Results</option>
            <option value="1-0">1-0</option>
            <option value="0-1">0-1</option>
            <option value="1/2-1/2">Draw</option>
          </select>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {filteredGames.map((g, i) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGameIdx(i)}
            className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0 ${
              g.id === game.id ? 'bg-[#81B64C] text-white font-medium' : 'bg-[#262421] text-neutral-300'
            }`}
          >
            {g.title} ({g.year}) · {g.eco}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,490px)_1fr] gap-6 items-start">
        <div className="w-full max-w-[490px] mx-auto space-y-3">
          <ChessBoard
            position={parsed.positions[ply] ?? parsed.positions[0]}
            theme={boardTheme}
            pieceSet={pieceSet}
            interactive={false}
            lastMove={ply > 0 && parsed.moves[ply - 1] ? { from: parsed.moves[ply - 1].from, to: parsed.moves[ply - 1].to } : null}
          />
          <div className="flex items-center justify-between bg-[#262421] border border-white/8 rounded-lg p-2">
            <button
              type="button"
              disabled={ply <= 0}
              onClick={() => {
                const prev = Math.max(0, ply - 1);
                setPly(prev);
                if (prev > 0) playMoveAudio(parsed.moves[prev - 1], { enabled: soundEnabled, force: soundEnabled });
                else playChessSound('move-opponent', soundEnabled);
              }}
              className="p-2 rounded hover:bg-white/8 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPly(game.keyMoment.plyIndex);
                if (game.keyMoment.plyIndex > 0) {
                  playMoveAudio(parsed.moves[game.keyMoment.plyIndex - 1], { enabled: soundEnabled, force: soundEnabled });
                }
              }}
              className="px-3 py-1 rounded bg-amber-500/20 text-amber-300 text-xs font-medium cursor-pointer"
            >
              Jump to Key Moment
            </button>
            <button
              type="button"
              disabled={ply >= parsed.moves.length}
              onClick={() => {
                const next = Math.min(parsed.moves.length, ply + 1);
                setPly(next);
                if (next > ply) playMoveAudio(parsed.moves[next - 1], { enabled: soundEnabled, force: soundEnabled });
              }}
              className="p-2 rounded hover:bg-white/8 disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="bg-[#262421] border border-white/8 rounded-xl p-5 space-y-4">
          <p className="text-xs font-mono text-[#81B64C]">
            {game.eco} · {game.year} · {game.result}
          </p>
          <h2 className="font-serif text-2xl font-semibold text-white">{game.title}</h2>
          <p className="text-xs text-neutral-400">
            {game.white} vs. {game.black} — {game.theme}
          </p>

          <div className={`p-4 rounded-lg border space-y-2.5 ${atKeyMoment ? 'bg-amber-500/10 border-amber-500/40' : 'bg-[#1E1C1A] border-white/6'}`}>
            <p className="text-xs font-semibold text-amber-300">
              Key-Moment Pause (Ply {game.keyMoment.plyIndex})
            </p>
            <p className="text-xs text-neutral-200 leading-relaxed">{game.keyMoment.prompt}</p>
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="px-3 py-1.5 rounded-md bg-[#81B64C] text-white text-xs font-medium cursor-pointer"
            >
              {revealed ? 'Hide Solution' : 'Reveal Move & Swing'}
            </button>
            {revealed && (
              <div className="space-y-1 text-xs pt-2">
                <p className="font-mono text-[#B6E088]">Best: {game.keyMoment.bestSan} ({game.keyMoment.evalSwing})</p>
                <p className="text-neutral-300">{game.keyMoment.explanation}</p>
                <p className="text-rose-300">Rejected: {game.keyMoment.rejectedAlternative}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const SM2_KEY = 'gm_studio_sm2_v1';

export const Sm2TrainerView: React.FC<SharedLearnProps> = ({
  boardTheme,
  pieceSet,
  soundEnabled,
  hapticsEnabled,
  onBack,
}) => {
  const [cards, setCards] = useState<Record<string, Sm2CardState>>(() => {
    try {
      const raw = localStorage.getItem(SM2_KEY);
      if (raw) return JSON.parse(raw) as Record<string, Sm2CardState>;
    } catch {
      // ignore
    }
    const init: Record<string, Sm2CardState> = {};
    for (const p of SM2_PUZZLE_DECK) {
      init[p.id] = { puzzleId: p.id, intervalDays: 0, repetitions: 0, easeFactor: 2.5, dueTimestamp: 0 };
    }
    return init;
  });

  const [idx, setIdx] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [solved, setSolved] = useState(false);
  const [flash, setFlash] = useState<{ sq: number; kind: 'correct' | 'wrong' } | null>(null);

  const card = SM2_PUZZLE_DECK[idx];
  const cardState = cards[card.id];
  const pos = useMemo(() => parseFen(card.fen).position!, [card.fen]);
  const legalMoves = useMemo(() => generateLegalMovesWithSan(pos), [pos]);

  useEffect(() => {
    try {
      localStorage.setItem(SM2_KEY, JSON.stringify(cards));
    } catch {
      // ignore
    }
  }, [cards]);

  const handleMove = (move: ChessMove) => {
    if (solved) return;
    if (move.uci === card.solutionUci) {
      setSolved(true);
      setFlash({ sq: move.to, kind: 'correct' });
      playMoveAudio(move, { enabled: soundEnabled, isSelf: true, force: soundEnabled });
      triggerHaptic(30, hapticsEnabled);
    } else {
      setFlash({ sq: move.to, kind: 'wrong' });
      playChessSound('wrong', soundEnabled, move.to % 8);
      triggerHaptic([35, 35], hapticsEnabled);
      window.setTimeout(() => setFlash(null), 500);
    }
  };

  const gradeCard = (quality: 1 | 3 | 4 | 5) => {
    setCards((prev) => ({ ...prev, [card.id]: sm2Update(prev[card.id], quality) }));
    setSolved(false);
    setShowHint(false);
    setFlash(null);
    setIdx((i) => (i + 1) % SM2_PUZZLE_DECK.length);
  };

  const cardValues = Object.values(cards);
  const dueCount = cardValues.filter((c) => c.dueTimestamp <= Date.now()).length;
  const masteredCount = cardValues.filter((c) => c.repetitions >= 2).length;
  const avgEase = (
    cardValues.reduce((acc, c) => acc + c.easeFactor, 0) / Math.max(1, cardValues.length)
  ).toFixed(2);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-300 hover:text-white cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Learn Hub
        </button>
        <div className="flex items-center gap-3 text-xs font-mono text-neutral-400 tabular-nums">
          <span>Due: {dueCount}</span>
          <span>·</span>
          <span>Mastered: {masteredCount}</span>
          <span>·</span>
          <span>Avg Ease: {avgEase}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,490px)_1fr] gap-6 items-start">
        <div className="w-full max-w-[490px] mx-auto">
          <ChessBoard
            position={pos}
            theme={boardTheme}
            pieceSet={pieceSet}
            legalMoves={legalMoves}
            feedbackFlash={flash}
            onMove={handleMove}
          />
        </div>
        <div className="bg-[#262421] border border-white/8 rounded-xl p-5 space-y-4">
          <p className="text-xs text-[#81B64C] font-mono">
            {card.motif} · {card.rating} Elo
          </p>
          <h2 className="font-serif text-2xl font-semibold text-white">{card.title}</h2>
          <p className="text-xs text-neutral-400 tabular-nums">
            Interval: {cardState.intervalDays}d · Ease: {cardState.easeFactor} · Reps: {cardState.repetitions}
          </p>

          {solved ? (
            <div className="space-y-3 p-4 rounded-lg bg-[#81B64C]/12 border border-[#81B64C]/35">
              <p className="text-sm font-semibold text-[#B6E088] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Solved! Rate your recall to schedule next review:
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    [1, 'Again'],
                    [3, 'Hard'],
                    [4, 'Good'],
                    [5, 'Easy'],
                  ] as const
                ).map(([q, label]) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => gradeCard(q)}
                    className="py-2 rounded-lg bg-[#1E1C1A] hover:bg-[#81B64C] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-xs text-neutral-200 hover:bg-white/5 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-400" /> {showHint ? 'Hide Hint' : 'Show Hint'}
            </button>
          )}
          {showHint && (
            <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/25 p-3 rounded-lg">
              {card.hint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
