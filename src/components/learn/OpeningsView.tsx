import React, { useMemo, useState } from 'react';
import {
  type ChessMove,
  STARTING_FEN,
  applyMove,
  findMoveBySan,
  generateLegalMovesWithSan,
  parseFen,
} from '../../engine/chessEngine';
import {
  ECO_FAMILIES,
  OPENING_ENCYCLOPEDIA,
  type EcoFamily,
  type OpeningEntry,
} from '../../data/learn/openings';
import { ChessBoard, type BoardTheme } from '../ChessBoard';
import { playChessSound, playMoveAudio, triggerHaptic } from '../../engine/sound';
import { ChevronLeft, ChevronRight, ArrowLeft, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';

interface OpeningsViewProps {
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'modern';
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onBack: () => void;
}

type DrillMode = 'walkthrough' | 'recall' | 'sparring';

export const OpeningsView: React.FC<OpeningsViewProps> = ({
  boardTheme,
  pieceSet,
  soundEnabled,
  hapticsEnabled,
  onBack,
}) => {
  const [ecoFilter, setEcoFilter] = useState<EcoFamily | 'ALL'>('ALL');
  const [selected, setSelected] = useState<OpeningEntry>(OPENING_ENCYCLOPEDIA[4]); // Italian Game
  const [drillMode, setDrillMode] = useState<DrillMode>('walkthrough');
  const [step, setStep] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const visibleOpenings = useMemo(
    () =>
      ecoFilter === 'ALL'
        ? OPENING_ENCYCLOPEDIA
        : OPENING_ENCYCLOPEDIA.filter((o) => o.ecoFamily === ecoFilter),
    [ecoFilter]
  );

  // Build position list from mainline SAN moves
  const replay = useMemo(() => {
    const start = parseFen(STARTING_FEN).position!;
    const positions = [start];
    const moves: ChessMove[] = [];
    let curr = start;
    for (const node of selected.mainline) {
      const m = findMoveBySan(curr, node.san);
      if (!m) break;
      moves.push(m);
      curr = applyMove(curr, m);
      positions.push(curr);
    }
    return { positions, moves };
  }, [selected]);

  const activePos = replay.positions[Math.min(step, replay.positions.length - 1)];
  const legalMoves = useMemo(() => generateLegalMovesWithSan(activePos), [activePos]);
  const expectedMove = replay.moves[step];
  const currentNode = step > 0 ? selected.mainline[step - 1] : null;
  const nextNode = selected.mainline[step] ?? null;

  const chooseOpening = (entry: OpeningEntry) => {
    setSelected(entry);
    setStep(0);
    setFeedback(null);
  };

  const handleDrillMove = (move: ChessMove) => {
    if (!expectedMove) return;
    if (move.uci === expectedMove.uci) {
      playMoveAudio(move, { enabled: soundEnabled, isSelf: true, force: soundEnabled });
      triggerHaptic(20, hapticsEnabled);
      setFeedback({ ok: true, text: `Correct! ${selected.mainline[step]?.rationale ?? ''}` });
      const nextStep = step + 1;
      setStep(nextStep);

      // In Sparring mode, auto-play the opponent reply immediately
      if (drillMode === 'sparring' && replay.moves[nextStep]) {
        const replyMove = replay.moves[nextStep];
        window.setTimeout(() => {
          setStep(nextStep + 1);
          playMoveAudio(replyMove, { enabled: soundEnabled, isSelf: false, force: soundEnabled });
        }, 420);
      }
    } else {
      playChessSound('wrong', soundEnabled, move.to % 8);
      triggerHaptic([35, 35], hapticsEnabled);
      setFeedback({
        ok: false,
        text:
          drillMode === 'recall'
            ? 'Not the mainline move — try recalling the thematic idea.'
            : `Expected ${expectedMove.san}. ${selected.mainline[step]?.rationale ?? ''}`,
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

        {/* ECO A-E filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setEcoFilter('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
              ecoFilter === 'ALL' ? 'bg-[#81B64C] text-white' : 'bg-[#262421] text-neutral-300 hover:bg-[#34312C]'
            }`}
          >
            All A00–E99
          </button>
          {ECO_FAMILIES.map((fam) => (
            <button
              key={fam.id}
              type="button"
              onClick={() => setEcoFilter(fam.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                ecoFilter === fam.id ? 'bg-[#81B64C] text-white' : 'bg-[#262421] text-neutral-300 hover:bg-[#34312C]'
              }`}
            >
              {fam.range}
            </button>
          ))}
        </div>
      </div>

      {/* Opening selector strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {visibleOpenings.map((op) => (
          <button
            key={op.id}
            type="button"
            onClick={() => chooseOpening(op)}
            className={`px-3 py-2 rounded-lg text-left border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              op.id === selected.id
                ? 'bg-[#34312C] border-[#81B64C] text-white'
                : 'bg-[#262421] border-white/8 text-neutral-300 hover:border-white/20'
            }`}
          >
            <span className="text-[11px] font-mono text-[#81B64C] mr-1.5">{op.eco}</span>
            <span className="text-xs font-medium">{op.name}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,490px)_1fr] gap-6 items-start">
        {/* Left: Board + Controls */}
        <div className="space-y-3 w-full max-w-[490px] mx-auto">
          <ChessBoard
            position={activePos}
            theme={boardTheme}
            pieceSet={pieceSet}
            legalMoves={legalMoves}
            lastMove={step > 0 && replay.moves[step - 1] ? { from: replay.moves[step - 1].from, to: replay.moves[step - 1].to } : null}
            hintSquares={
              drillMode === 'walkthrough' && expectedMove
                ? { from: expectedMove.from, to: expectedMove.to }
                : undefined
            }
            onMove={handleDrillMove}
          />

          <div className="flex items-center justify-between gap-2 bg-[#262421] border border-white/8 rounded-lg p-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => { setStep(0); setFeedback(null); }}
                className="p-2 rounded-md hover:bg-white/8 text-neutral-300 cursor-pointer"
                aria-label="Reset opening"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={step <= 0}
                onClick={() => {
                  const prev = Math.max(0, step - 1);
                  setStep(prev);
                  setFeedback(null);
                  if (prev > 0) playMoveAudio(replay.moves[prev - 1], { enabled: soundEnabled, force: soundEnabled });
                  else playChessSound('move-opponent', soundEnabled);
                }}
                className="p-2 rounded-md hover:bg-white/8 text-neutral-200 disabled:opacity-35 cursor-pointer"
                aria-label="Previous move"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={step >= replay.moves.length}
                onClick={() => {
                  const next = Math.min(replay.moves.length, step + 1);
                  setStep(next);
                  if (next > step) playMoveAudio(replay.moves[next - 1], { enabled: soundEnabled, force: soundEnabled });
                }}
                className="p-2 rounded-md hover:bg-white/8 text-neutral-200 disabled:opacity-35 cursor-pointer"
                aria-label="Next move"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <span className="text-xs font-mono tabular-nums text-neutral-400 pr-2">
              Move {step}/{replay.moves.length}
            </span>
          </div>
        </div>

        {/* Right: Branching Tree, Play vs Avoid, Drill Modes */}
        <div className="space-y-4">
          <div className="bg-[#262421] border border-white/8 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-[#81B64C]">
                  {selected.eco} · {selected.difficulty}
                </p>
                <h2 className="font-serif text-2xl font-semibold text-white mt-0.5">
                  {selected.name}
                </h2>
                <p className="text-xs text-neutral-400 mt-1">{selected.summary}</p>
              </div>
              <div className="flex gap-1 p-1 bg-[#1E1C1A] rounded-lg">
                {(
                  [
                    ['walkthrough', 'Walkthrough'],
                    ['recall', 'Blind Recall'],
                    ['sparring', 'Sparring'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { setDrillMode(m); setStep(0); setFeedback(null); }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      drillMode === m ? 'bg-[#81B64C] text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-lg text-xs flex items-start gap-2 border ${
                  feedback.ok
                    ? 'bg-[#81B64C]/12 border-[#81B64C]/35 text-[#B6E088]'
                    : 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                }`}
              >
                {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Move rationale card */}
            <div className="p-3.5 rounded-lg bg-[#1E1C1A] border border-white/6 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  {currentNode
                    ? `Played: ${currentNode.san}`
                    : drillMode === 'recall'
                      ? 'Play the opening from memory'
                      : `Next move: ${nextNode?.san ?? 'Line complete'}`}
                </span>
                {currentNode?.evaluation && (
                  <span className="font-mono text-[#81B64C]">{currentNode.evaluation}</span>
                )}
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                {currentNode?.rationale ??
                  (drillMode === 'recall'
                    ? 'No highlight hints are shown in Blind Recall mode. Move directly on the board.'
                    : nextNode?.rationale ?? 'Line complete! Switch to Blind Recall or Sparring to lock it in.')}
              </p>
              {currentNode?.sideline && (
                <p className="text-[11px] text-amber-300 pt-1">
                  Sideline {currentNode.sideline.name} ({currentNode.sideline.san}): {currentNode.sideline.rationale}
                </p>
              )}
            </div>

            {/* Interactive move chips */}
            <div className="flex flex-wrap gap-1.5">
              {selected.mainline.map((node, idx) => (
                <button
                  key={`${node.san}-${idx}`}
                  type="button"
                  onClick={() => { setStep(idx + 1); setFeedback(null); }}
                  className={`px-2 py-1 rounded text-xs font-mono cursor-pointer ${
                    idx + 1 === step
                      ? 'bg-[#81B64C] text-white font-semibold'
                      : drillMode === 'recall' && idx >= step
                        ? 'bg-[#1E1C1A] text-neutral-600'
                        : 'bg-[#34312C] text-neutral-200 hover:bg-[#433F38]'
                  }`}
                >
                  {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : ''}{' '}
                  {drillMode === 'recall' && idx >= step ? '??' : node.san}
                </button>
              ))}
            </div>
          </div>

          {/* Play vs Avoid comparison cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#262421] border border-[#81B64C]/35 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-[#81B64C]">Play This Line</div>
              <p className="font-mono text-[11px] text-neutral-200">{selected.playMoves}</p>
              <p className="text-xs text-neutral-400 leading-relaxed">{selected.playReason}</p>
            </div>
            <div className="bg-[#262421] border border-rose-500/30 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-rose-400">Avoid This Trap</div>
              <p className="font-mono text-[11px] text-neutral-200">{selected.avoidMoves}</p>
              <p className="text-xs text-neutral-400 leading-relaxed">{selected.avoidReason}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
