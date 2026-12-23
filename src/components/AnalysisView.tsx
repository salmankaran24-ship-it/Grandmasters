import React, { useMemo, useRef, useState } from 'react';
import {
  type ChessMove,
  type Position,
  STARTING_FEN,
  applyMove,
  detectOpening,
  exportPgn,
  generateLegalMovesWithSan,
  parseFen,
  parsePgn,
  toFen,
} from '../engine/chessEngine';
import { analyzeMultiPv, formatEvalScore } from '../engine/aiEngine';
import { playMoveAudio, playSound } from '../engine/soundEngine';
import {
  type CommentaryTone,
  type MatchCommentaryReport,
  buildMoveEvalTrace,
  generateOfflineCommentary,
} from '../engine/commentary';
import { ChessBoard, type BoardArrow, type BoardTheme } from './ChessBoard';
import { BoardEditor } from './BoardEditor';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Upload,
  Link2,
  FlipVertical2,
  AlertCircle,
  Loader2,
  BookOpen,
} from 'lucide-react';

interface AnalysisViewProps {
  initialMoves: ChessMove[];
  initialFen?: string;
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'modern';
  highContrast: boolean;
  onLaunchPlayFromEditor: (fen: string) => void;
}

const ARROW_COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#A855F7', '#EC4899'];

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  initialMoves,
  initialFen = STARTING_FEN,
  boardTheme,
  pieceSet,
  highContrast,
  onLaunchPlayFromEditor,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [subMode, setSubMode] = useState<'analyze' | 'editor'>('analyze');
  const [flipped, setFlipped] = useState(false);
  const [multiPvCount, setMultiPvCount] = useState(5);
  const [searchDepth, setSearchDepth] = useState(2);
  const [showEngineLines, setShowEngineLines] = useState(true);
  const [showEngineArrows, setShowEngineArrows] = useState(true);
  const [selectedLineIdx, setSelectedLineIdx] = useState<number | null>(null);

  // Move tree state
  const [baseFen, setBaseFen] = useState(initialFen);
  const [moves, setMoves] = useState<ChessMove[]>(initialMoves);
  const [positions, setPositions] = useState<Position[]>(() => {
    const start = parseFen(initialFen).position ?? parseFen(STARTING_FEN).position!;
    const list: Position[] = [start];
    let curr = start;
    for (const m of initialMoves) {
      curr = applyMove(curr, m);
      list.push(curr);
    }
    return list;
  });
  const [cursor, setCursor] = useState<number>(initialMoves.length);

  // Import / Link loader state
  const [importInput, setImportInput] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);

  // Narrative Commentary state
  const [tone, setTone] = useState<CommentaryTone>('Coach');
  const [commentary, setCommentary] = useState<MatchCommentaryReport | null>(null);
  const [commentaryLoading, setCommentaryLoading] = useState(false);
  const [commentaryError, setCommentaryError] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const activePos = positions[cursor] ?? positions[0];
  const activeFen = useMemo(() => toFen(activePos), [activePos]);
  const legalMoves = useMemo(() => generateLegalMovesWithSan(activePos), [activePos]);
  const opening = useMemo(() => detectOpening(moves.slice(0, Math.max(cursor, 0))), [moves, cursor]);

  const analysis = useMemo(
    () => analyzeMultiPv(activePos, searchDepth, multiPvCount, 'strategist'),
    [activePos, searchDepth, multiPvCount]
  );

  const arrows: BoardArrow[] = useMemo(() => {
    if (!showEngineLines || !showEngineArrows) return [];
    return analysis.lines.map((line, i) => ({
      from: line.move.from,
      to: line.move.to,
      color: ARROW_COLORS[i % ARROW_COLORS.length],
      opacity:
        selectedLineIdx !== null
          ? selectedLineIdx === i
            ? 0.96
            : 0.22
          : i === 0
            ? 0.9
            : i === 1
              ? 0.68
              : 0.42,
    }));
  }, [analysis.lines, showEngineLines, showEngineArrows, selectedLineIdx]);

  const loadPositionFen = (fen: string) => {
    const parsed = parseFen(fen);
    if (!parsed.position) {
      setLinkError(parsed.error ?? 'Invalid FEN.');
      return;
    }
    setLinkError(null);
    setBaseFen(fen);
    setMoves([]);
    setPositions([parsed.position]);
    setCursor(0);
    setCommentary(null);
    setSubMode('analyze');
  };

  const loadPgnText = (pgnText: string) => {
    const parsed = parsePgn(pgnText);
    if (parsed.error) {
      setLinkError(parsed.error);
      return;
    }
    setLinkError(null);
    setBaseFen(parsed.headers['FEN'] || STARTING_FEN);
    setMoves(parsed.moves);
    setPositions(parsed.positions);
    setCursor(parsed.moves.length);
    setCommentary(null);
    setSubMode('analyze');
  };

  const handleImportSubmit = () => {
    const trimmed = importInput.trim();
    if (!trimmed) return;
    if (trimmed.includes('[') || /^\d+\./.test(trimmed)) {
      loadPgnText(trimmed);
    } else if (trimmed.split(/\s+/).length === 6) {
      loadPositionFen(trimmed);
    } else {
      loadPgnText(trimmed);
    }
  };

  const handleFetchLink = async () => {
    setLinkError(null);
    if (!linkInput.trim()) {
      setLinkError('Paste a Lichess or Chess.com game URL first.');
      return;
    }
    setLinkLoading(true);
    try {
      const res = await fetch('/api/fetch-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: linkInput.trim() }),
      });
      const data = (await res.json()) as { pgn?: string; error?: string; warning?: string };
      if (!res.ok) {
        setLinkError(data.error ?? `Request failed (${res.status}).`);
        return;
      }
      if (data.pgn) {
        loadPgnText(data.pgn);
      } else if (data.warning) {
        setLinkError(data.warning);
      }
    } catch {
      setLinkError('Unable to reach game link proxy. Paste raw PGN/FEN below.');
    } finally {
      setLinkLoading(false);
    }
  };

  const handleBoardMove = (move: ChessMove) => {
    const slicedMoves = moves.slice(0, cursor);
    const slicedPos = positions.slice(0, cursor + 1);
    const nextPos = applyMove(activePos, move);
    setMoves([...slicedMoves, move]);
    setPositions([...slicedPos, nextPos]);
    setCursor(cursor + 1);
    setCommentary(null);
    playMoveAudio(move);
  };

  const handlePlayEngineSequence = (pvUci: string[], upToIdx: number) => {
    const slicedMoves = moves.slice(0, cursor);
    const slicedPos = positions.slice(0, cursor + 1);
    let curPos = activePos;
    const addedMoves: ChessMove[] = [];
    const addedPositions: Position[] = [];
    const limit = Math.min(pvUci.length - 1, Math.max(0, upToIdx));
    for (let i = 0; i <= limit; i++) {
      const legals = generateLegalMovesWithSan(curPos);
      const found = legals.find((m) => m.uci === pvUci[i]);
      if (!found) break;
      curPos = applyMove(curPos, found);
      addedMoves.push(found);
      addedPositions.push(curPos);
    }
    if (addedMoves.length === 0) return;
    setMoves([...slicedMoves, ...addedMoves]);
    setPositions([...slicedPos, ...addedPositions]);
    setCursor(cursor + addedMoves.length);
    setCommentary(null);
    playMoveAudio(addedMoves[addedMoves.length - 1]);
  };

  const handleGenerateGeminiReport = async () => {
    setCommentaryError(null);
    setCommentaryLoading(true);
    try {
      const trace = buildMoveEvalTrace(moves, baseFen);
      const wLosses = trace.filter((t) => t.color === 'w').map((t) => t.cpLoss);
      const bLosses = trace.filter((t) => t.color === 'b').map((t) => t.cpLoss);
      const whiteAcpl = wLosses.length ? Math.round(wLosses.reduce((a, b) => a + b, 0) / wLosses.length) : 0;
      const blackAcpl = bLosses.length ? Math.round(bLosses.reduce((a, b) => a + b, 0) / bLosses.length) : 0;
      const whiteAccuracy = Math.max(0, Math.min(100, Math.round((103.1668 * Math.exp(-0.004354 * whiteAcpl) - 3.1669) * 10) / 10));
      const blackAccuracy = Math.max(0, Math.min(100, Math.round((103.1668 * Math.exp(-0.004354 * blackAcpl) - 3.1669) * 10) / 10));
      const pgn = exportPgn(moves, baseFen !== STARTING_FEN ? { FEN: baseFen } : {});

      const res = await fetch('/api/commentary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pgn,
          tone,
          openingEco: opening.eco,
          openingName: opening.name,
          whiteAccuracy,
          blackAccuracy,
          whiteAcpl,
          blackAcpl,
          keyMoments: trace.slice(0, 12),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        openingEco: string;
        openingName: string;
        strategicTheme: string;
        executiveSummary: string;
        turningPointNote: string;
        actionItems: [string, string, string];
      };
      if (!res.ok) {
        setCommentaryError(data.error ?? `Commentary service returned HTTP ${res.status}.`);
        return;
      }
      setCommentary({
        source: 'gemini',
        tone,
        openingEco: data.openingEco,
        openingName: data.openingName,
        strategicTheme: data.strategicTheme,
        whiteAccuracy,
        blackAccuracy,
        whiteAcpl,
        blackAcpl,
        executiveSummary: data.executiveSummary,
        turningPointNote: data.turningPointNote,
        actionItems: data.actionItems,
        keyMoments: trace.filter((t) => t.classification !== 'Good').slice(0, 8),
      });
    } catch {
      setCommentaryError('Could not reach Gemini commentary endpoint. You can use the offline report below.');
    } finally {
      setCommentaryLoading(false);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedMsg(label);
    setTimeout(() => setCopiedMsg(null), 1500);
  };

  const handleDownloadPgn = () => {
    const pgn = exportPgn(moves, baseFen !== STARTING_FEN ? { FEN: baseFen } : {});
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grandmaster-studio-game.pgn';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => loadPgnText(txt));
    e.target.value = '';
  };

  const evalLabel = analysis.lines[0]
    ? formatEvalScore(analysis.lines[0].scoreCp, analysis.lines[0].mateIn)
    : '0.00';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/8">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Analysis Board & Match Commentary
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {opening.eco} · {opening.name} · MultiPV candidate lines, WDL probability bar, direct link import, and Gemini match reports.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#192027] rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setSubMode('analyze')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              subMode === 'analyze'
                ? 'bg-white dark:bg-[#2A333E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Analysis
          </button>
          <button
            type="button"
            onClick={() => setSubMode('editor')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              subMode === 'editor'
                ? 'bg-white dark:bg-[#2A333E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Board Editor
          </button>
        </div>
      </div>

      {subMode === 'editor' ? (
        <BoardEditor
          initialFen={activeFen}
          boardTheme={boardTheme}
          pieceSet={pieceSet}
          onLaunchPlay={onLaunchPlayFromEditor}
          onLaunchAnalysis={(fen) => loadPositionFen(fen)}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,540px)_1fr] gap-6 items-start">
            {/* Left: Board + WDL Bar + Step Controls */}
            <div className="space-y-3 w-full max-w-[540px] mx-auto">
              {/* WDL Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  <span>W {analysis.wdl.win}% · D {analysis.wdl.draw}% · B {analysis.wdl.loss}%</span>
                  <span className="font-semibold text-slate-900 dark:text-white">Eval {evalLabel}</span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#1E252D]">
                  <div className="h-full bg-slate-100 transition-transform" style={{ width: `${analysis.wdl.win}%` }} />
                  <div className="h-full bg-slate-400" style={{ width: `${analysis.wdl.draw}%` }} />
                  <div className="h-full bg-slate-800" style={{ width: `${analysis.wdl.loss}%` }} />
                </div>
              </div>

              <ChessBoard
                position={activePos}
                flipped={flipped}
                theme={boardTheme}
                highContrast={highContrast}
                pieceSet={pieceSet}
                legalMoves={legalMoves}
                lastMove={cursor > 0 ? { from: moves[cursor - 1].from, to: moves[cursor - 1].to } : null}
                arrows={arrows}
                onMove={handleBoardMove}
              />

              {/* Nav Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={cursor <= 0}
                    onClick={() => {
                      const next = Math.max(0, cursor - 1);
                      setCursor(next);
                      if (next > 0) playMoveAudio(moves[next - 1]);
                      else playSound('move-opponent');
                    }}
                    className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                    aria-label="Previous move"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={cursor >= moves.length}
                    onClick={() => {
                      const next = Math.min(moves.length, cursor + 1);
                      setCursor(next);
                      if (next > cursor) playMoveAudio(moves[next - 1]);
                    }}
                    className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                    aria-label="Next move"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 pl-2">
                    Ply {cursor}/{moves.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" /> Flip
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeFen, 'FEN')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> {copiedMsg === 'FEN' ? 'Copied' : 'FEN'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPgn}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> PGN
                  </button>
                </div>
              </div>
            </div>

            {/* Right: MultiPV Panel + Direct Link + PGN/FEN */}
            <div className="space-y-5">
              {/* MultiPV */}
              <section className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-slate-900 dark:text-slate-100">
                      MultiPV Engine Lines
                    </h2>
                    <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Depth {analysis.depth} · {analysis.nodes.toLocaleString()} nodes · {analysis.nps.toLocaleString()} nps
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowEngineArrows((v) => !v)}
                      aria-label={showEngineArrows ? 'Turn off arrows' : 'Turn on arrows'}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        showEngineArrows
                          ? 'bg-sky-600 text-white hover:bg-sky-500'
                          : 'bg-slate-200 dark:bg-[#2A333E] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {showEngineArrows ? 'Arrows ON' : 'Arrows OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEngineLines((v) => !v)}
                      aria-label={showEngineLines ? 'Turn off engine lines' : 'Turn on engine lines'}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        showEngineLines
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-slate-200 dark:bg-[#2A333E] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {showEngineLines ? 'Lines ON' : 'Lines OFF'}
                    </button>
                    <select
                      value={multiPvCount}
                      onChange={(e) => setMultiPvCount(Number(e.target.value))}
                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1419]"
                      aria-label="MultiPV lines count"
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n} lines</option>
                      ))}
                    </select>
                    <select
                      value={searchDepth}
                      onChange={(e) => setSearchDepth(Number(e.target.value))}
                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1419]"
                      aria-label="Search depth"
                    >
                      {[1, 2, 3].map((d) => (
                        <option key={d} value={d}>Depth {d}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {showEngineLines && (
                  <div className="max-h-[78px] overflow-y-auto rounded-lg border border-slate-200 dark:border-white/8 divide-y divide-slate-200 dark:divide-white/6 bg-slate-50 dark:bg-[#0F1419]">
                    {analysis.lines.map((line, i) => (
                      <div
                        key={line.move.uci}
                        onMouseEnter={() => setSelectedLineIdx(i)}
                        onMouseLeave={() => setSelectedLineIdx(null)}
                        className="w-full h-[38px] flex items-center gap-3 px-3 hover:bg-emerald-500/5 transition-colors"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: ARROW_COLORS[i % ARROW_COLORS.length] }}
                        />
                        <span className="font-mono text-xs font-semibold tabular-nums w-12 shrink-0 text-slate-900 dark:text-white">
                          {formatEvalScore(line.scoreCp, line.mateIn)}
                        </span>
                        <div className="flex items-center gap-1 overflow-x-auto min-w-0 flex-1">
                          {line.pvSan.map((sanTok, tokIdx) => (
                            <button
                              key={`${line.move.uci}-${tokIdx}`}
                              type="button"
                              onClick={() => handlePlayEngineSequence(line.pvUci, tokIdx)}
                              title={`Play up to ${sanTok}`}
                              className="px-1.5 py-0.5 rounded hover:bg-emerald-500/20 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                            >
                              {sanTok}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    {analysis.lines.length === 0 && (
                      <p className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                        Position is terminal — no further legal moves.
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Direct Match Link & PGN/FEN Import */}
              <section className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-5 space-y-4">
                <h2 className="font-serif text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Import Match URL, PGN, or FEN
                </h2>
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={linkInput}
                      onChange={(e) => setLinkInput(e.target.value)}
                      placeholder="https://lichess.org/AbCdEfGh or chess.com/game/live/..."
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1419]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={linkLoading}
                    onClick={handleFetchLink}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-emerald-600 text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {linkLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Load Link'}
                  </button>
                </div>
                {linkError && (
                  <p className="flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400">
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{linkError}</span>
                  </p>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/8">
                  <textarea
                    rows={3}
                    value={importInput}
                    onChange={(e) => setImportInput(e.target.value)}
                    placeholder="Paste raw PGN or 6-field FEN string here..."
                    className="w-full p-2.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1419]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleImportSubmit}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                    >
                      Parse PGN / FEN
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pgn,.txt"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Open .pgn
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Narrative Match Commentary */}
          <section className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Narrative Match Commentary
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Structured report powered by Gemini with an instant offline accuracy breakdown.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value as CommentaryTone)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1419]"
                  aria-label="Commentary tone"
                >
                  <option value="Coach">Coach</option>
                  <option value="Grandmaster Analyst">Grandmaster Analyst</option>
                  <option value="Play-by-Play Commentator">Play-by-Play Commentator</option>
                </select>
                <button
                  type="button"
                  disabled={commentaryLoading}
                  onClick={handleGenerateGeminiReport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  {commentaryLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
                  Generate Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCommentaryError(null);
                    setCommentary(generateOfflineCommentary(moves, tone, baseFen));
                  }}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Offline Summary
                </button>
              </div>
            </div>

            {commentaryError && (
              <p className="flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{commentaryError}</span>
              </p>
            )}

            {commentary && (
              <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-white/8">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="font-medium text-slate-900 dark:text-white">
                    {commentary.openingEco} · {commentary.openingName}
                  </span>
                  <span>White Accuracy: {commentary.whiteAccuracy}% (ACPL {commentary.whiteAcpl})</span>
                  <span>Black Accuracy: {commentary.blackAccuracy}% (ACPL {commentary.blackAcpl})</span>
                  <span>Tone: {commentary.tone}</span>
                </div>

                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {commentary.executiveSummary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {commentary.actionItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1419] border border-slate-200 dark:border-white/6 text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                    >
                      <div className="font-medium text-slate-900 dark:text-white mb-1">
                        0{idx + 1}. Focus Area
                      </div>
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
