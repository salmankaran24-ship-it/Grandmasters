import React, { useMemo, useState } from 'react';
import {
  type ChessMove,
  algebraicToSquare,
  applyMove,
  generateLegalMovesWithSan,
  parseFen,
} from '../../engine/chessEngine';
import {
  MIDDLEGAME_MODULES,
  type MiddlegameCategory,
} from '../../data/learn/middlegame';
import { ChessBoard, type BoardArrow, type BoardTheme } from '../ChessBoard';
import { playChessSound, playMoveAudio, triggerHaptic } from '../../engine/sound';
import { ArrowLeft, Lightbulb, Code2, CheckCircle2, AlertCircle } from 'lucide-react';

interface MiddlegameStrategyViewProps {
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'modern';
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onBack: () => void;
}

const ARROW_COLOR_MAP = {
  green: '#81B64C',
  amber: '#F59E0B',
  red: '#EF4444',
  blue: '#38BDF8',
};

export const MiddlegameStrategyView: React.FC<MiddlegameStrategyViewProps> = ({
  boardTheme,
  pieceSet,
  soundEnabled,
  hapticsEnabled,
  onBack,
}) => {
  const [category, setCategory] = useState<MiddlegameCategory>('tactical_motif');
  const [moduleIndex, setModuleIndex] = useState(0);
  const [hintIdx, setHintIdx] = useState(0);
  const [showOverlay, setShowOverlay] = useState(true);
  const [showSchema, setShowSchema] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [evalGuessCp, setEvalGuessCp] = useState(0);
  const [evalChecked, setEvalChecked] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);

  const items = useMemo(
    () => MIDDLEGAME_MODULES.filter((m) => m.middlegameModule.category === category),
    [category]
  );

  const activeEnvelope = items[moduleIndex] ?? items[0];
  const mod = activeEnvelope.middlegameModule;

  const [pos, setPos] = useState(() => parseFen(mod.fen).position!);
  const [lastMove, setLastMove] = useState<{ from: number; to: number } | null>(null);

  const switchItem = (cat: MiddlegameCategory, idx: number) => {
    const list = MIDDLEGAME_MODULES.filter((m) => m.middlegameModule.category === cat);
    const target = (list[idx] ?? list[0]).middlegameModule;
    setCategory(cat);
    setModuleIndex(idx);
    setPos(parseFen(target.fen).position!);
    setLastMove(null);
    setHintIdx(0);
    setFeedback(null);
    setEvalGuessCp(0);
    setEvalChecked(false);
    setSelectedPlanId(null);
  };

  const legalMoves = useMemo(() => generateLegalMovesWithSan(pos), [pos]);

  const highlightSquares = useMemo(
    () =>
      showOverlay
        ? mod.overlays.highlightSquares.map(algebraicToSquare).filter((n): n is number => n !== null)
        : [],
    [showOverlay, mod.overlays.highlightSquares]
  );

  const threatZones = useMemo(
    () =>
      showOverlay
        ? mod.overlays.threatZones.map(algebraicToSquare).filter((n): n is number => n !== null)
        : [],
    [showOverlay, mod.overlays.threatZones]
  );

  const arrows: BoardArrow[] = useMemo(() => {
    if (!showOverlay) return [];
    const list: BoardArrow[] = [];
    for (const a of mod.overlays.arrows) {
      const f = algebraicToSquare(a.from);
      const t = algebraicToSquare(a.to);
      if (f !== null && t !== null) {
        list.push({ from: f, to: t, color: ARROW_COLOR_MAP[a.color], opacity: 0.85 });
      }
    }
    return list;
  }, [showOverlay, mod.overlays.arrows]);

  const handleMove = (move: ChessMove) => {
    if (mod.interactive.bestMoves.includes(move.uci)) {
      setPos(applyMove(pos, move));
      setLastMove({ from: move.from, to: move.to });
      playMoveAudio(move, { enabled: soundEnabled, isSelf: true, force: soundEnabled });
      triggerHaptic(30, hapticsEnabled);
      setFeedback({ ok: true, text: `Strong move! ${mod.concepts.summary}` });
    } else {
      playChessSound('wrong', soundEnabled, move.to % 8);
      triggerHaptic([35, 35], hapticsEnabled);
      const ref = mod.interactive.refutationLines[0];
      setFeedback({
        ok: false,
        text: ref
          ? `Not ideal. Why better moves exist: ${ref.explanation}`
          : 'Not the target move for this theme. Toggle a hint or study the board overlay.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-300 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Learn Hub
        </button>

        {/* 3 Interactive Sub-Tabs */}
        <div className="flex gap-1 p-1 bg-[#1E1C1A] rounded-lg">
          {(
            [
              ['tactical_motif', 'Tactical Motifs'],
              ['positional_concept', 'Positional Concepts'],
              ['planning', 'Planning'],
            ] as const
          ).map(([cat, label]) => (
            <button
              key={cat}
              type="button"
              onClick={() => switchItem(cat, 0)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                category === cat ? 'bg-[#81B64C] text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Lesson picker */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {items.map((env, idx) => (
          <button
            key={env.middlegameModule.id}
            type="button"
            onClick={() => switchItem(category, idx)}
            className={`px-3 py-2 rounded-lg text-xs border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              idx === moduleIndex
                ? 'bg-[#34312C] border-[#81B64C] text-white font-medium'
                : 'bg-[#262421] border-white/8 text-neutral-300 hover:border-white/20'
            }`}
          >
            {env.middlegameModule.title}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,490px)_1fr] gap-6 items-start">
        <div className="w-full max-w-[490px] mx-auto space-y-2.5">
          <ChessBoard
            position={pos}
            flipped={mod.sideToMove === 'b'}
            theme={boardTheme}
            pieceSet={pieceSet}
            legalMoves={legalMoves}
            lastMove={lastMove}
            highlightSquares={highlightSquares}
            threatZones={threatZones}
            arrows={arrows}
            onMove={handleMove}
          />
          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-neutral-400">
              {mod.sideToMove === 'w' ? 'White to move' : 'Black to move'} · ECO {mod.ecoLinks.join(', ')}
            </span>
            <button
              type="button"
              onClick={() => setShowOverlay((s) => !s)}
              className="text-[#81B64C] font-medium hover:underline cursor-pointer"
            >
              {showOverlay ? 'Hide Overlay' : 'Show Overlay'}
            </button>
          </div>
        </div>

        {/* Interactive Strategy Panel */}
        <div className="bg-[#262421] border border-white/8 rounded-xl p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-neutral-400 capitalize">
                {mod.difficulty} · {mod.concepts.motifTags.join(' · ').replace(/_/g, ' ')}
              </p>
              <h2 className="font-serif text-2xl font-semibold text-white mt-0.5">
                {mod.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowSchema((s) => !s)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-white/10 text-xs text-neutral-300 hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" /> JSON
            </button>
          </div>

          <p className="text-sm text-neutral-200 leading-relaxed">{mod.interactive.prompt}</p>

          {feedback && (
            <div
              className={`p-3 rounded-lg text-xs flex items-start gap-2 border ${
                feedback.ok
                  ? 'bg-[#81B64C]/12 border-[#81B64C]/35 text-[#B6E088]'
                  : 'bg-rose-500/12 border-rose-500/35 text-rose-200'
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Positional Eval Self-Assessment Slider */}
          {category === 'positional_concept' && typeof mod.targetEvalCp === 'number' && (
            <div className="p-4 rounded-lg bg-[#1E1C1A] border border-white/6 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-white">Self-Assess Evaluation</span>
                <span className="font-mono text-[#81B64C] tabular-nums">
                  {(evalGuessCp / 100 >= 0 ? '+' : '') + (evalGuessCp / 100).toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={-300}
                max={300}
                step={15}
                value={evalGuessCp}
                onChange={(e) => { setEvalGuessCp(Number(e.target.value)); setEvalChecked(false); }}
                className="w-full accent-[#81B64C]"
              />
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setEvalChecked(true)}
                  className="px-3 py-1.5 rounded-md bg-[#81B64C] text-white text-xs font-medium cursor-pointer"
                >
                  Check Estimate
                </button>
                {evalChecked && (
                  <span className="text-xs font-mono text-neutral-300 tabular-nums">
                    Engine target: {(mod.targetEvalCp / 100 >= 0 ? '+' : '') + (mod.targetEvalCp / 100).toFixed(2)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Planning Quiz Multiple Choice */}
          {category === 'planning' && mod.interactive.planChoices.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-neutral-400">Choose the optimal strategic plan:</p>
              {mod.interactive.planChoices.map((choice) => {
                const picked = selectedPlanId === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(choice.id);
                      playChessSound(choice.isCorrect ? 'correct' : 'wrong', soundEnabled);
                    }}
                    className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                      picked
                        ? choice.isCorrect
                          ? 'bg-[#81B64C]/15 border-[#81B64C] text-white'
                          : 'bg-rose-500/15 border-rose-500 text-rose-100'
                        : 'bg-[#1E1C1A] border-white/8 text-neutral-200 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">
                      {choice.id}. {choice.label}
                    </div>
                    {picked && (
                      <p className="text-[11px] text-neutral-300 leading-relaxed">
                        {choice.consequence}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Progressive Hint */}
          <div className="flex items-center justify-between pt-2 border-t border-white/8">
            <button
              type="button"
              disabled={hintIdx >= mod.interactive.hints.length}
              onClick={() => setHintIdx((h) => Math.min(mod.interactive.hints.length, h + 1))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-xs text-neutral-200 hover:bg-white/5 disabled:opacity-45 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
              Hint ({hintIdx}/{mod.interactive.hints.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setPos(parseFen(mod.fen).position!);
                setLastMove(null);
                setFeedback(null);
              }}
              className="text-xs text-neutral-400 hover:text-white cursor-pointer"
            >
              Reset Position
            </button>
          </div>
          {hintIdx > 0 && (
            <p className="text-xs text-amber-200/95 bg-amber-500/10 border border-amber-500/25 rounded-lg p-3">
              {mod.interactive.hints[hintIdx - 1]}
            </p>
          )}

          {/* Summary & Common Mistakes */}
          <div className="text-xs text-neutral-400 space-y-1.5 pt-2 border-t border-white/8">
            <p><strong className="text-neutral-200">Core takeaway:</strong> {mod.concepts.summary}</p>
            <p><strong className="text-neutral-200">Common mistake:</strong> {mod.concepts.commonMistakes[0]}</p>
          </div>

          {showSchema && (
            <pre className="p-3.5 rounded-lg bg-[#161513] text-[11px] font-mono text-emerald-300 overflow-auto max-h-60 border border-white/8">
              {JSON.stringify(activeEnvelope, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
