import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FlipVertical2,
  RotateCcw,
  Search,
  Star,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  type ChessMove,
  type Position,
  STARTING_FEN,
  applyMove,
  generateLegalMovesWithSan,
  parseFen,
} from '../engine/chessEngine';
import { analyzeMultiPv, formatEvalScore } from '../engine/aiEngine';
import {
  type GameReviewReport,
  LOADING_CHESS_FACTS,
  type MinimalReviewMove,
  REVIEW_BADGE_STYLES,
  type ReviewBadgeKind,
  type ReviewPhaseGrade,
  SKILL_STAR_COLOR,
  analyzeGameForReview,
} from '../engine/gameReviewEngine';
import { ChessBoard, type BoardArrow, type BoardTheme } from './ChessBoard';
import { playMoveAudio } from '../engine/soundEngine';
import COACH_AVATAR_URL from '../assets/images/chess_review_coach_1797984279482.jpg';

const FIGURINE_MAP: Record<string, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
};

const ENGINE_LINE_COLORS = ['#6AA043', '#58BFE2', '#E0B437', '#A855F7', '#F97316'];

function fmtFigurine(san: string): string {
  if (!san) return san;
  return FIGURINE_MAP[san[0]] ? FIGURINE_MAP[san[0]] + san.slice(1) : san;
}

function cpToWhitePercent(cp: number): number {
  const clamped = Math.max(-1200, Math.min(1200, cp));
  return Math.max(4, Math.min(96, 50 + 46 * Math.tanh(clamped / 380)));
}

const BookSvg: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M12 6.2C10.5 5 8.4 4.4 6 4.4c-1.2 0-2.3.2-3.2.5A1 1 0 0 0 2 5.8v11.6a1 1 0 0 0 1.3.95c.8-.25 1.75-.35 2.7-.35 2.15 0 4.05.6 5.45 1.7.32.25.78.25 1.1 0 1.4-1.1 3.3-1.7 5.45-1.7.95 0 1.9.1 2.7.35a1 1 0 0 0 1.3-.95V5.8a1 1 0 0 0-.8-.98c-.9-.22-2-.42-3.2-.42-2.4 0-4.5.6-6 1.8Zm-1 10.6c-1.3-.75-3-1.1-5-1.1-.7 0-1.4.06-2 .17V6.65c.6-.15 1.3-.25 2-.25 2.05 0 3.75.55 5 1.5v8.9Zm9-.93c-.6-.11-1.3-.17-2-.17-2 0-3.7.35-5 1.1v-8.9c1.25-.95 2.95-1.5 5-1.5.7 0 1.4.1 2 .25v9.22Z" />
  </svg>
);

const ClassificationBadge: React.FC<{
  kind: ReviewBadgeKind;
  size?: 'xs' | 'sm' | 'md';
  isSkillStar?: boolean;
}> = ({ kind, size = 'sm', isSkillStar = false }) => {
  const style = REVIEW_BADGE_STYLES[kind];
  const bg = isSkillStar ? SKILL_STAR_COLOR : style.color;
  const dims =
    size === 'xs'
      ? 'w-[16px] h-[16px] text-[9px]'
      : size === 'md'
        ? 'w-[24px] h-[24px] text-[11px]'
        : 'w-[21px] h-[21px] text-[10px]';
  const iconCls = size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  return (
    <span
      className={`${dims} rounded-full inline-flex items-center justify-center font-black text-white leading-none shrink-0 select-none`}
      style={{ backgroundColor: bg }}
      title={isSkillStar ? 'Skill Move' : style.label}
    >
      {kind === 'book' ? (
        <BookSvg className={iconCls} />
      ) : kind === 'excellent' ? (
        <ThumbsUp className={`${iconCls} fill-white`} />
      ) : kind === 'good' ? (
        <Check className={`${iconCls} stroke-[3.5]`} />
      ) : (
        style.symbol
      )}
    </span>
  );
};

const PhaseGradeIcon: React.FC<{ grade: 'check' | 'thumbs' | 'neutral' | 'unplayed'; size?: 'sm' | 'md' }> = ({
  grade,
  size = 'md',
}) => {
  const cls = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  if (grade === 'check') {
    return (
      <span className={`${cls} rounded-full bg-[#6AA043] inline-flex items-center justify-center text-white shrink-0`}>
        <Check className={size === 'sm' ? 'w-3 h-3 stroke-[3]' : 'w-3.5 h-3.5 stroke-[3]'} />
      </span>
    );
  }
  if (grade === 'thumbs') {
    return (
      <span className={`${cls} rounded-full bg-[#6AA043] inline-flex items-center justify-center text-white shrink-0`}>
        <ThumbsUp className={size === 'sm' ? 'w-3 h-3 fill-white' : 'w-3.5 h-3.5 fill-white'} />
      </span>
    );
  }
  if (grade === 'unplayed') {
    return (
      <span className={`${cls} rounded-full bg-[#3C3935] inline-flex items-center justify-center text-[#8B8987] text-[12px] font-black shrink-0`}>
        –
      </span>
    );
  }
  return (
    <span className={`${cls} rounded-full bg-[#595651] inline-flex items-center justify-center text-[#DAD7D2] text-[11px] font-black shrink-0`}>
      –
    </span>
  );
};

/** Interactive SVG Evaluation Area Graph matching video 00:08–00:26 */
const ReviewEvalChart: React.FC<{
  report: GameReviewReport;
  onSelectPly: (ply: number) => void;
}> = ({ report, onSelectPly }) => {
  const width = 400;
  const height = 74;
  const midY = height / 2;
  const series = report.evalSeriesCp;
  const count = Math.max(1, series.length - 1);

  const points = series.map((cp, idx) => {
    const x = (idx / count) * width;
    const whitePct = cpToWhitePercent(cp);
    const y = height - (whitePct / 100) * height;
    return { x, y, ply: idx, cp };
  });

  const whiteFillPath = [
    `M 0 ${height}`,
    ...points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
    `L ${width} ${height}`,
    'Z',
  ].join(' ');

  const notableDots = report.moves
    .filter((m) => m.badge !== 'book' && m.badge !== 'good')
    .map((m) => {
      const pt = points[m.ply];
      if (!pt) return null;
      const color = m.skillLabel && m.badge === 'best' ? SKILL_STAR_COLOR : REVIEW_BADGE_STYLES[m.badge].color;
      return { ...pt, color };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  return (
    <div
      className="w-full rounded-[6px] overflow-hidden bg-[#3C3A36] border border-white/[0.06] cursor-pointer"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
        const ply = Math.max(1, Math.min(report.moves.length, Math.round(ratio * report.moves.length)));
        onSelectPly(ply);
      }}
      role="button"
      tabIndex={0}
      aria-label="Evaluation graph — click to jump to a move"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onSelectPly(1);
      }}
    >
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[64px] block" preserveAspectRatio="none">
        <rect x="0" y="0" width={width} height={height} fill="#363430" />
        <path d={whiteFillPath} fill="#F5F5F0" />
        <line x1="0" y1={midY} x2={width} y2={midY} stroke="rgba(128,128,128,0.45)" strokeWidth="1" />
        {notableDots.map((d, i) => (
          <circle
            key={`${d.ply}-${i}`}
            cx={d.x}
            cy={Math.max(4, Math.min(height - 4, d.y))}
            r="3.2"
            fill={d.color}
            stroke="#282422"
            strokeWidth="0.9"
          />
        ))}
      </svg>
    </div>
  );
};

export interface GameReviewModalProps {
  open: boolean;
  moves: MinimalReviewMove[];
  baseFen?: string;
  playerColor: 'white' | 'black';
  whiteName: string;
  blackName: string;
  whiteRating: number;
  blackRating: number;
  whiteAvatar?: React.ReactNode;
  blackAvatar?: React.ReactNode;
  winner?: 'white' | 'black' | 'draw';
  resultReason?: string;
  boardTheme?: BoardTheme;
  pieceSet?: 'neo' | 'classic' | 'staunton' | 'modern';
  showCoords?: boolean;
  onClose: () => void;
  onNewGame: () => void;
}

const TOP_CLASS_ROWS: Array<{ kind: ReviewBadgeKind; label: string }> = [
  { kind: 'brilliant', label: 'Brilliant' },
  { kind: 'great', label: 'Great' },
  { kind: 'tricky', label: 'Tricky' },
  { kind: 'best', label: 'Best' },
];

const EXPAND_CLASS_ROWS: Array<{ kind: ReviewBadgeKind; label: string }> = [
  { kind: 'excellent', label: 'Excellent' },
  { kind: 'good', label: 'Good' },
  { kind: 'book', label: 'Book' },
  { kind: 'inaccuracy', label: 'Inaccuracy' },
];

const BOTTOM_CLASS_ROWS: Array<{ kind: ReviewBadgeKind; label: string }> = [
  { kind: 'mistake', label: 'Mistake' },
  { kind: 'miss', label: 'Miss' },
  { kind: 'blunder', label: 'Blunder' },
];

export const GameReviewModal: React.FC<GameReviewModalProps> = ({
  open,
  moves,
  baseFen = STARTING_FEN,
  playerColor,
  whiteName,
  blackName,
  whiteRating,
  blackRating,
  whiteAvatar,
  blackAvatar,
  winner,
  boardTheme = 'green',
  pieceSet = 'neo',
  showCoords = true,
  onClose,
  onNewGame,
}) => {
  const [mode, setMode] = useState<'overview' | 'moves'>('overview');
  const [flipped, setFlipped] = useState(playerColor === 'black');
  const [reviewPly, setReviewPly] = useState<number>(0);
  const [loadingPly, setLoadingPly] = useState<number>(0);
  const [showBestArrow, setShowBestArrow] = useState<boolean>(false);
  const [retryActive, setRetryActive] = useState<boolean>(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [showExtraRows, setShowExtraRows] = useState<boolean>(true);
  const [showAllPhaseStats, setShowAllPhaseStats] = useState<boolean>(false);
  const [showMoveArrow, setShowMoveArrow] = useState<boolean>(true);
  const [showEngineLines, setShowEngineLines] = useState<boolean>(true);
  const [showEngineArrows, setShowEngineArrows] = useState<boolean>(true);
  const [selectedEngineIdx, setSelectedEngineIdx] = useState<number | null>(null);
  const [exploreState, setExploreState] = useState<{
    mode: 'explore' | 'best';
    moves: ChessMove[];
    positions: Position[];
    replacedSan?: string;
    bestSan?: string;
  } | null>(null);
  const [selectedPhase, setSelectedPhase] = useState<ReviewPhaseGrade | null>(null);
  const [report, setReport] = useState<GameReviewReport | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [factIdx, setFactIdx] = useState<number>(0);
  const activeMoveBtnRef = useRef<HTMLButtonElement | null>(null);
  const reviewPlyRef = useRef<number>(reviewPly);
  reviewPlyRef.current = reviewPly;

  // Precompute positions quickly so the board animates live during analysis (video 00:02–00:07)
  const previewPositions = useMemo(() => {
    const startPos = parseFen(baseFen).position ?? parseFen(STARTING_FEN).position!;
    const posList = [startPos];
    let cur = startPos;
    for (const raw of moves) {
      const legals = generateLegalMovesWithSan(cur);
      const hit = legals.find((m) => m.from === raw.from && m.to === raw.to);
      if (!hit) break;
      cur = applyMove(cur, hit);
      posList.push(cur);
    }
    return posList;
  }, [moves, baseFen]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setMode('overview');
    setFlipped(playerColor === 'black');
    setReviewPly(0);
    setLoadingPly(0);
    setShowBestArrow(false);
    setRetryActive(false);
    setRetryStatus(null);
    setShowExtraRows(true);
    setShowAllPhaseStats(false);
    setExploreState(null);
    setSelectedPhase(null);
    setProgress(0);
    setAnalyzing(true);
    setReport(null);
    setFactIdx(Math.floor(Math.random() * LOADING_CHESS_FACTS.length));

    void analyzeGameForReview({
      moves,
      baseFen,
      playerColor,
      whiteBaseRating: whiteRating,
      blackBaseRating: blackRating,
      winner,
      onProgress: (pct, ply) => {
        if (!cancelled) {
          setProgress(pct);
          setLoadingPly(ply);
        }
      },
      isCancelled: () => cancelled,
    }).then((res) => {
      if (cancelled) return;
      setReport(res);
      setAnalyzing(false);
      setProgress(100);
    });

    return () => {
      cancelled = true;
    };
  }, [open, moves, baseFen, playerColor, whiteRating, blackRating, winner]);

  useEffect(() => {
    if (mode === 'moves' && !selectedPhase) {
      activeMoveBtnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [reviewPly, mode, selectedPhase]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mode === 'moves') setMode('overview');
        else onClose();
      } else if (mode === 'moves' && report && !retryActive) {
        if (e.key === 'ArrowLeft') {
          setSelectedPhase(null);
          setExploreState(null);
          const cur = reviewPlyRef.current;
          const next = Math.max(1, cur - 1);
          if (next !== cur) {
            setReviewPly(next);
            playMoveAudio(report.moves[next - 1], { playerColor });
          }
          setShowBestArrow(false);
        }
        if (e.key === 'ArrowRight') {
          setSelectedPhase(null);
          setExploreState(null);
          const cur = reviewPlyRef.current;
          const next = Math.min(report.moves.length, cur + 1);
          if (next !== cur) {
            setReviewPly(next);
            playMoveAudio(report.moves[next - 1], { playerColor });
          }
          setShowBestArrow(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mode, report, retryActive, onClose, playerColor]);

  const fallbackStartPos = useMemo(
    () => parseFen(baseFen).position ?? parseFen(STARTING_FEN).position!,
    [baseFen]
  );

  const activeEntry =
    mode === 'moves' && report && reviewPly >= 1 && reviewPly <= report.moves.length
      ? report.moves[reviewPly - 1]
      : null;

  const isExploring = Boolean(exploreState && exploreState.moves.length > 0 && !retryActive);
  const lastExploreMove = isExploring ? exploreState!.moves[exploreState!.moves.length - 1] : null;
  const isShowingBestFirstMove = Boolean(
    exploreState?.mode === 'best' && exploreState.moves.length === 1 && !retryActive
  );

  const boardPosition = useMemo(() => {
    if (analyzing) {
      const idx = Math.min(previewPositions.length - 1, Math.max(0, loadingPly));
      return previewPositions[idx] ?? fallbackStartPos;
    }
    if (mode === 'overview') return fallbackStartPos;
    if (retryActive && activeEntry) return activeEntry.positionBefore;
    if (isExploring && exploreState) {
      return exploreState.positions[exploreState.positions.length - 1];
    }
    if (activeEntry) return activeEntry.positionAfter;
    return report?.positions[0] ?? fallbackStartPos;
  }, [analyzing, previewPositions, loadingPly, mode, retryActive, isExploring, exploreState, activeEntry, report, fallbackStartPos]);

  const activeLegalMoves = useMemo<ChessMove[]>(() => {
    if (analyzing || mode !== 'moves' || !activeEntry) return [];
    return generateLegalMovesWithSan(boardPosition);
  }, [analyzing, mode, activeEntry, boardPosition]);

  // Top-5 live engine lines for the active board position (only when Engine Lines toggle is ON)
  const engineLines = useMemo(() => {
    if (!showEngineLines || analyzing || mode !== 'moves' || !activeEntry || retryActive) return [];
    const res = analyzeMultiPv(boardPosition, 2, 5, 'strategist', true);
    return res.lines;
  }, [showEngineLines, analyzing, mode, activeEntry, retryActive, boardPosition]);

  useEffect(() => {
    setSelectedEngineIdx(null);
  }, [reviewPly, showEngineLines, mode, retryActive, exploreState?.moves.length]);

  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (analyzing || mode !== 'moves' || !activeEntry || retryActive) return [];
    if (!showEngineArrows) return [];
    const list: BoardArrow[] = [];

    // When Engine Lines & Arrows are both ON, draw color-coded arrows matching the top 5 lines
    if (showEngineLines && engineLines.length > 0) {
      engineLines.forEach((line, idx) => {
        const isFocused = selectedEngineIdx === idx;
        const opacity =
          selectedEngineIdx !== null
            ? isFocused
              ? 0.96
              : 0.22
            : idx === 0
              ? 0.92
              : idx === 1
                ? 0.72
                : 0.45;
        list.push({
          from: line.move.from,
          to: line.move.to,
          color: ENGINE_LINE_COLORS[idx % ENGINE_LINE_COLORS.length],
          opacity,
        });
      });
      return list;
    }

    if (isExploring) return list;

    const style = REVIEW_BADGE_STYLES[activeEntry.badge];
    // On inaccuracy/mistake/miss/blunder, show the best/counter arrow in the video's exact color
    if (
      showBestArrow ||
      activeEntry.badge === 'inaccuracy' ||
      activeEntry.badge === 'mistake' ||
      activeEntry.badge === 'miss' ||
      activeEntry.badge === 'blunder'
    ) {
      if (activeEntry.bestMove) {
        const bm = activeEntry.bestMove;
        if (bm.from !== activeEntry.from || bm.to !== activeEntry.to) {
          list.push({
            from: bm.from,
            to: bm.to,
            color: style.bestArrowColor,
            opacity: 0.92,
          });
        }
      }
    } else if (showMoveArrow && activeEntry.badge !== 'book') {
      list.push({
        from: activeEntry.from,
        to: activeEntry.to,
        color: style.arrowColor,
        opacity: 0.9,
      });
    }
    return list;
  }, [
    analyzing,
    mode,
    activeEntry,
    retryActive,
    showEngineArrows,
    showEngineLines,
    engineLines,
    selectedEngineIdx,
    isExploring,
    showMoveArrow,
    showBestArrow,
  ]);

  const lastMoveOverride = useMemo(() => {
    if (analyzing || !activeEntry || retryActive) return null;
    if (isExploring) {
      if (isShowingBestFirstMove) {
        const bestStyle = REVIEW_BADGE_STYLES.best;
        return {
          fromLight: bestStyle.fromLight,
          fromDark: bestStyle.fromDark,
          toLight: bestStyle.squareLight,
          toDark: bestStyle.squareDark,
        };
      }
      return null;
    }
    const s = REVIEW_BADGE_STYLES[activeEntry.badge];
    return {
      fromLight: s.fromLight,
      fromDark: s.fromDark,
      toLight: s.squareLight,
      toDark: s.squareDark,
    };
  }, [analyzing, activeEntry, retryActive, isExploring, isShowingBestFirstMove]);

  const moveBadge = useMemo(() => {
    if (analyzing || !activeEntry || retryActive) return null;
    if (isExploring) {
      if (isShowingBestFirstMove && lastExploreMove) {
        const bestStyle = REVIEW_BADGE_STYLES.best;
        return {
          sq: lastExploreMove.to,
          symbol: bestStyle.symbol,
          bg: bestStyle.color,
          iconKind: 'star' as const,
        };
      }
      return null;
    }
    const s = REVIEW_BADGE_STYLES[activeEntry.badge];
    const isSkillStar = Boolean(activeEntry.skillLabel && activeEntry.badge === 'best');
    return {
      sq: activeEntry.to,
      symbol: s.symbol,
      bg: isSkillStar ? SKILL_STAR_COLOR : s.color,
      iconKind:
        activeEntry.badge === 'book'
          ? ('book' as const)
          : activeEntry.badge === 'excellent'
            ? ('thumbs' as const)
            : activeEntry.badge === 'good'
              ? ('check' as const)
              : isSkillStar || activeEntry.badge === 'best'
                ? ('star' as const)
                : undefined,
    };
  }, [analyzing, activeEntry, retryActive, isExploring, isShowingBestFirstMove, lastExploreMove]);

  const movePairs = useMemo(() => {
    if (!report) return [];
    const pairs: Array<{
      num: number;
      white?: (typeof report.moves)[number];
      black?: (typeof report.moves)[number];
    }> = [];
    for (let i = 0; i < report.moves.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        white: report.moves[i],
        black: report.moves[i + 1],
      });
    }
    return pairs;
  }, [report]);

  if (!open) return null;

  const startMoveReviewAt = (ply = 1) => {
    if (!report || report.moves.length === 0) return;
    const clamped = Math.max(1, Math.min(report.moves.length, ply));
    setSelectedPhase(null);
    setRetryActive(false);
    setRetryStatus(null);
    setExploreState(null);
    setReviewPly(clamped);
    setShowBestArrow(false);
    setMode('moves');
    playMoveAudio(report.moves[clamped - 1], { playerColor });
  };

  /** Plays a single move onto the active exploration branch (or starts one from the current review move). */
  const handlePlayExploreMove = (mv: ChessMove) => {
    if (!activeEntry) return;
    setSelectedPhase(null);
    const basePos =
      exploreState && exploreState.positions.length > 0
        ? exploreState.positions[exploreState.positions.length - 1]
        : activeEntry.positionAfter;
    const nextPos = applyMove(basePos, mv);
    setExploreState((prev) =>
      prev && prev.moves.length > 0
        ? {
            ...prev,
            moves: [...prev.moves, mv],
            positions: [...prev.positions, nextPos],
          }
        : {
            mode: 'explore',
            moves: [mv],
            positions: [nextPos],
          }
    );
    playMoveAudio(mv, { playerColor });
  };

  /** Plays moves 0..tokenIdx of an engine line starting from the current boardPosition. */
  const handlePlayEngineSequence = (pvUci: string[], upToIdx: number) => {
    if (!activeEntry || pvUci.length === 0) return;
    setSelectedPhase(null);
    setRetryActive(false);
    setRetryStatus(null);
    let curPos = boardPosition;
    const addedMoves: ChessMove[] = [];
    const addedPositions: Position[] = [];
    const limit = Math.min(pvUci.length - 1, Math.max(0, upToIdx));
    for (let i = 0; i <= limit; i++) {
      const targetUci = pvUci[i];
      const legals = generateLegalMovesWithSan(curPos);
      const found = legals.find((m) => m.uci === targetUci);
      if (!found) break;
      curPos = applyMove(curPos, found);
      addedMoves.push(found);
      addedPositions.push(curPos);
    }
    if (addedMoves.length === 0) return;
    setExploreState((prev) =>
      prev && prev.moves.length > 0
        ? {
            ...prev,
            moves: [...prev.moves, ...addedMoves],
            positions: [...prev.positions, ...addedPositions],
          }
        : {
            mode: 'explore',
            moves: addedMoves,
            positions: addedPositions,
          }
    );
    playMoveAudio(addedMoves[addedMoves.length - 1], { playerColor });
  };

  const renderClassificationRow = (kind: ReviewBadgeKind, label: string) => {
    if (!report) return null;
    const style = REVIEW_BADGE_STYLES[kind];
    return (
      <div
        key={kind}
        className="grid grid-cols-[110px_1fr_40px_1fr] items-center gap-2"
      >
        <span className="text-[13px] font-semibold text-[#D6D3CD]">{label}</span>
        <span
          className="text-center text-[15px] font-extrabold tabular-nums"
          style={{ color: style.color }}
        >
          {report.whiteCounts[kind]}
        </span>
        <div className="flex justify-center">
          <ClassificationBadge kind={kind} size="md" />
        </div>
        <span
          className="text-center text-[15px] font-extrabold tabular-nums"
          style={{ color: style.color }}
        >
          {report.blackCounts[kind]}
        </span>
      </div>
    );
  };

  const liveTopLine = showEngineLines && engineLines.length > 0 ? engineLines[0] : null;
  const activeEvalCp =
    isExploring && liveTopLine
      ? liveTopLine.scoreCp
      : activeEntry
        ? activeEntry.evalAfterCp
        : report?.evalSeriesCp[0] ?? 18;
  const activeEvalLabel =
    isExploring && liveTopLine
      ? formatEvalScore(liveTopLine.scoreCp, liveTopLine.mateIn)
      : activeEntry
        ? activeEntry.evalLabel
        : report?.evalSeriesLabels[0] ?? '+0.20';
  const whiteBarPct = cpToWhitePercent(activeEvalCp);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#282422] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Game Review"
    >
      {/* Top App Bar (#201E1C from video) */}
      <header className="h-[52px] shrink-0 bg-[#201E1C] border-b border-white/[0.06] px-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            if (mode === 'moves') {
              setRetryActive(false);
              setSelectedPhase(null);
              setMode('overview');
            } else {
              onClose();
            }
          }}
          aria-label={mode === 'moves' ? 'Back to overview' : 'Back'}
          className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h1 className="text-[17px] font-extrabold tracking-tight text-white">Game Review</h1>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setShowMoveArrow((a) => !a)}
            aria-label="Toggle review arrow"
            title={showMoveArrow ? 'Hide arrows' : 'Show arrows'}
            className={`w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer ${
              showMoveArrow ? 'text-white' : 'text-[#7F7C77]'
            }`}
          >
            <Search className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="Flip board"
            title="Flip board"
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
          >
            <FlipVertical2 className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* Main Split-Screen Body */}
      <div className="flex-1 min-h-0 overflow-y-auto landscape:overflow-hidden lg:overflow-hidden">
        <div className="w-full max-w-[1380px] mx-auto h-full flex flex-col landscape:grid landscape:grid-cols-[minmax(0,1fr)_minmax(300px,42vw)] lg:grid lg:grid-cols-[minmax(0,1fr)_440px] xl:grid-cols-[minmax(0,1fr)_480px] landscape:gap-4 lg:gap-6 px-2.5 sm:px-4 py-2.5 landscape:py-3 lg:py-4">
          {/* LEFT: Vertical Evaluation Bar + Flush Square Chessboard */}
          <div className="flex items-center justify-center min-h-0 min-w-0 shrink-0">
            <div className="flex items-stretch gap-2 sm:gap-2.5 w-full max-w-[554px] landscape:max-w-[calc(100dvh-76px+34px)] lg:max-w-[calc(100dvh-84px+36px)]">
              {/* Vertical Evaluation Bar standing on the complete left side of the board */}
              {(() => {
                const whiteAdv = activeEvalLabel.startsWith('1-0') || activeEvalLabel.startsWith('+M')
                  ? true
                  : activeEvalLabel.startsWith('0-1') || activeEvalLabel.startsWith('-M')
                    ? false
                    : activeEvalCp >= 0;
                const whiteOnBottom = !flipped;
                const labelAtBottom = (whiteAdv && whiteOnBottom) || (!whiteAdv && !whiteOnBottom);
                const shortEvalLabel = activeEvalLabel.replace(/^\+/, '');
                return (
                  <div
                    className="relative w-[22px] sm:w-[26px] self-stretch rounded-[4px] overflow-hidden shrink-0 select-none bg-[#3D3B37] border border-white/[0.12]"
                    role="img"
                    aria-label={`Evaluation ${activeEvalLabel}`}
                  >
                    <div
                      className={`absolute inset-x-0 bg-[#F4F4F0] transition-all duration-300 ease-out ${
                        whiteOnBottom ? 'bottom-0' : 'top-0'
                      }`}
                      style={{ height: `${whiteBarPct}%` }}
                    />
                    <span
                      className={`absolute inset-x-0 text-center font-mono text-[9px] font-extrabold leading-none tracking-tighter tabular-nums pointer-events-none ${
                        labelAtBottom ? 'bottom-1.5' : 'top-1.5'
                      } ${whiteAdv ? 'text-[#262421]' : 'text-[#F4F4F0]'}`}
                    >
                      {shortEvalLabel}
                    </span>
                  </div>
                );
              })()}

              <div className="flex-1 min-w-0 aspect-square">
                <ChessBoard
                  position={boardPosition}
                  flipped={flipped}
                  theme={boardTheme}
                  pieceSet={pieceSet}
                  showCoords={showCoords}
                  interactive={mode === 'moves' && !analyzing && Boolean(activeEntry)}
                  allowColor={retryActive && activeEntry ? activeEntry.color : 'both'}
                  legalMoves={activeLegalMoves}
                  lastMove={
                    analyzing && loadingPly > 0 && moves[loadingPly - 1]
                      ? { from: moves[loadingPly - 1].from, to: moves[loadingPly - 1].to }
                      : isExploring && lastExploreMove
                        ? { from: lastExploreMove.from, to: lastExploreMove.to }
                        : activeEntry && !retryActive
                          ? { from: activeEntry.from, to: activeEntry.to }
                          : null
                  }
                  lastMoveOverride={lastMoveOverride}
                  moveBadge={moveBadge}
                  arrows={boardArrows}
                  onMove={(mv) => {
                    if (retryActive && activeEntry?.bestMove) {
                      playMoveAudio(mv, { playerColor, isSelf: true });
                      if (mv.from === activeEntry.bestMove.from && mv.to === activeEntry.bestMove.to) {
                        setRetryStatus(`Nice! ${activeEntry.bestMove.san} was the best move.`);
                        setRetryActive(false);
                        setShowBestArrow(true);
                      } else {
                        setRetryStatus(`Not quite — try ${activeEntry.bestMove.san} instead.`);
                      }
                      return;
                    }
                    handlePlayExploreMove(mv);
                  }}
                />
              </div>
            </div>
          </div>

          {/* RIGHT: Game Review Panel (#282422 from video) */}
          <aside className="flex-1 min-h-0 flex flex-col bg-[#282422] landscape:h-full lg:h-full overflow-hidden mt-3 landscape:mt-0 lg:mt-0">
            {analyzing || !report ? (
              /* === ANIMATED LOADING STATE (matches video 00:02–00:07) === */
              <div className="flex-1 flex flex-col space-y-4 py-1">
                <div className="flex items-center gap-3">
                  <div className="w-[58px] h-[58px] rounded-xl overflow-hidden bg-[#201E1C] shrink-0">
                    <img
                      src={COACH_AVATAR_URL}
                      alt="Coach"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="relative flex-1 bg-white text-[#262421] rounded-[12px] px-4 py-3 shadow-md">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 bg-white absolute left-[-5px] top-1/2 -translate-y-1/2 rotate-45"
                    />
                    <p className="text-[13px] font-bold leading-snug">
                      {LOADING_CHESS_FACTS[factIdx % LOADING_CHESS_FACTS.length]}
                    </p>
                  </div>
                </div>

                <div className="relative h-[30px] w-full rounded-[6px] overflow-hidden bg-[#3C3936] border border-white/[0.06]">
                  <div
                    className="h-full bg-[#6AA043] transition-all duration-150"
                    style={{ width: `${Math.max(4, progress)}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[13px] font-extrabold text-white tabular-nums">
                    {progress}%
                  </span>
                </div>

                <div className="grid grid-cols-[110px_1fr_1fr] items-center gap-3 pt-2">
                  <span className="text-[13px] font-semibold text-[#C8C5BF]">Players</span>
                  {[
                    { name: whiteName, avatar: whiteAvatar, isPlayer: playerColor === 'white', glyph: '♔' },
                    { name: blackName, avatar: blackAvatar, isPlayer: playerColor === 'black', glyph: '♙' },
                  ].map((p, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-1.5 min-w-0">
                      <span className="text-[12.5px] font-bold text-white truncate max-w-full">{p.name}</span>
                      <div
                        className={`w-[58px] h-[58px] rounded-[6px] overflow-hidden flex items-center justify-center ${
                          p.isPlayer ? 'border-[2px] border-[#6AA043] bg-[#363430]' : 'border border-white/10 bg-[#E6E4E0]'
                        }`}
                      >
                        {p.avatar ? p.avatar : <span className="text-3xl leading-none text-[#8D8A85]">{p.glyph}</span>}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-4 pt-3 opacity-35">
                  <div className="grid grid-cols-[110px_1fr_1fr] items-center gap-3">
                    <div className="h-3.5 w-16 rounded bg-white/30" />
                    <div className="h-10 w-20 mx-auto rounded-lg bg-white/40" />
                    <div className="h-10 w-20 mx-auto rounded-lg bg-white/25" />
                  </div>
                  {[0, 1, 2, 3].map((r) => (
                    <div key={r} className="grid grid-cols-[110px_1fr_40px_1fr] items-center gap-2">
                      <div className="h-3 w-20 rounded bg-white/25" />
                      <div className="h-3 w-6 mx-auto rounded bg-white/20" />
                      <div className="w-6 h-6 mx-auto rounded-full bg-white/25" />
                      <div className="h-3 w-6 mx-auto rounded bg-white/20" />
                    </div>
                  ))}
                </div>
              </div>
            ) : mode === 'overview' ? (
              /* === OVERVIEW SUMMARY VIEW (video 00:08–00:26) === */
              <>
                <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4 pb-4">
                  {/* Coach Speech Bubble */}
                  <div className="flex items-center gap-3">
                    <div className="w-[58px] h-[58px] rounded-xl overflow-hidden bg-[#201E1C] shrink-0">
                      <img
                        src={COACH_AVATAR_URL}
                        alt="Coach"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="relative flex-1 bg-white text-[#262421] rounded-[12px] px-4 py-3 shadow-md">
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 bg-white absolute left-[-5px] top-1/2 -translate-y-1/2 rotate-45"
                      />
                      <p className="text-[13.5px] font-bold leading-snug">
                        {report.summaryHeadline}
                      </p>
                    </div>
                  </div>

                  {/* Evaluation Area Chart */}
                  <ReviewEvalChart report={report} onSelectPly={startMoveReviewAt} />

                  {/* Players Row */}
                  <div className="grid grid-cols-[110px_1fr_1fr] items-center gap-3 pt-1">
                    <span className="text-[13px] font-semibold text-[#C8C5BF]">Players</span>
                    {[
                      { name: whiteName, avatar: whiteAvatar, isPlayer: playerColor === 'white', glyph: '♔' },
                      { name: blackName, avatar: blackAvatar, isPlayer: playerColor === 'black', glyph: '♙' },
                    ].map((p, idx) => (
                      <div key={idx} className="flex flex-col items-center gap-1.5 min-w-0">
                        <span className="text-[12.5px] font-bold text-white truncate max-w-full">{p.name}</span>
                        <div
                          className={`w-[58px] h-[58px] rounded-[6px] overflow-hidden flex items-center justify-center ${
                            p.isPlayer ? 'border-[2px] border-[#6AA043] bg-[#363430]' : 'border border-white/10 bg-[#E6E4E0]'
                          }`}
                        >
                          {p.avatar ? (
                            p.avatar
                          ) : (
                            <span className={`text-3xl leading-none ${p.isPlayer ? 'text-white' : 'text-[#8D8A85]'}`}>
                              {p.glyph}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Accuracy Row */}
                  <div className="grid grid-cols-[110px_1fr_1fr] items-center gap-3">
                    <span className="text-[13px] font-semibold text-[#C8C5BF]">Accuracy</span>
                    <div className="flex justify-center">
                      <div className="min-w-[82px] h-[44px] px-4 rounded-[8px] bg-white text-[#262421] font-extrabold text-[19px] tabular-nums flex items-center justify-center shadow-sm">
                        {report.whiteAccuracy.toFixed(1)}
                      </div>
                    </div>
                    <div className="flex justify-center">
                      <div className="min-w-[82px] h-[44px] px-4 rounded-[8px] bg-[#383632] text-white font-extrabold text-[19px] tabular-nums flex items-center justify-center">
                        {report.blackAccuracy.toFixed(1)}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-white/[0.08]" />

                  {/* Skills Row */}
                  <div className="grid grid-cols-[110px_1fr_40px_1fr] items-center gap-2">
                    <span className="text-[13px] font-semibold text-[#C8C5BF]">Skills</span>
                    <span className="text-center text-[15px] font-extrabold tabular-nums" style={{ color: SKILL_STAR_COLOR }}>
                      +{report.skillsDelta}
                    </span>
                    <div className="flex justify-center">
                      <span
                        className="w-[24px] h-[24px] rounded-full inline-flex items-center justify-center"
                        style={{ backgroundColor: SKILL_STAR_COLOR }}
                      >
                        <Star className="w-3.5 h-3.5 text-white fill-white" />
                      </span>
                    </div>
                    <span />
                  </div>

                  <div className="border-t border-white/[0.08]" />

                  {/* ALL 11 Video Move Classification Rows */}
                  <div className="space-y-3">
                    {TOP_CLASS_ROWS.map((r) => renderClassificationRow(r.kind, r.label))}

                    {showExtraRows && (
                      <>
                        {EXPAND_CLASS_ROWS.map((r) => renderClassificationRow(r.kind, r.label))}
                      </>
                    )}

                    {BOTTOM_CLASS_ROWS.map((r) => renderClassificationRow(r.kind, r.label))}

                    <button
                      type="button"
                      onClick={() => setShowExtraRows((v) => !v)}
                      aria-label={showExtraRows ? 'Collapse middle rows' : 'Show Excellent, Good, Book & Inaccuracy'}
                      className="w-full py-1 flex items-center justify-center text-[#9E9B95] hover:text-white cursor-pointer"
                    >
                      {showExtraRows ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="border-t border-white/[0.08]" />

                  {/* Game Rating Row */}
                  <div className="grid grid-cols-[110px_1fr_1fr] items-center gap-3">
                    <span className="text-[13px] font-semibold text-[#C8C5BF]">Game Rating</span>
                    <div className="flex justify-center">
                      <div className="min-w-[82px] h-[44px] px-4 rounded-[8px] bg-white text-[#262421] font-extrabold text-[19px] tabular-nums flex items-center justify-center shadow-sm">
                        {report.whiteGameRating}
                      </div>
                    </div>
                    <div className="flex justify-center">
                      <div className="min-w-[82px] h-[44px] px-4 rounded-[8px] bg-[#383632] text-white font-extrabold text-[19px] tabular-nums flex items-center justify-center">
                        {report.blackGameRating}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-white/[0.08]" />

                  {/* Advanced Stats Section */}
                  <div className="space-y-3 pt-1">
                    <h2 className="text-center text-[15px] font-extrabold text-white">Advanced Stats</h2>
                    <div className="space-y-3">
                      {report.phases.map((ph) => (
                        <div key={ph.label} className="grid grid-cols-[110px_1fr_1fr] items-center gap-3">
                          <span className="text-[13px] font-semibold text-[#C8C5BF]">{ph.label}</span>
                          <div className="flex items-center justify-center gap-2">
                            <PhaseGradeIcon grade={ph.whiteGrade} />
                            {showAllPhaseStats && (
                              <span className="text-[12px] font-bold text-[#E5E3DF] tabular-nums">
                                {ph.whiteAcc === null ? '—' : `${ph.whiteAcc}%`}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-center gap-2">
                            <PhaseGradeIcon grade={ph.blackGrade} />
                            {showAllPhaseStats && (
                              <span className="text-[12px] font-bold text-[#9E9B95] tabular-nums">
                                {ph.blackAcc === null ? '—' : `${ph.blackAcc}%`}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAllPhaseStats((v) => !v)}
                      className="w-full py-2 flex items-center justify-center gap-1.5 text-[13px] font-bold text-[#C8C5BF] hover:text-white cursor-pointer"
                    >
                      <BarChart2 className="w-4 h-4" />
                      <span>{showAllPhaseStats ? 'Hide Percentages' : 'View All Stats'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onNewGame}
                      className="w-full h-[46px] rounded-[8px] bg-[#363430] hover:bg-[#43403B] text-white font-extrabold text-[15px] cursor-pointer transition-colors"
                    >
                      New Game
                    </button>
                  </div>
                </div>

                {/* Pinned Green Start Review Button */}
                <div className="shrink-0 pt-3 border-t border-white/[0.06] bg-[#282422]">
                  <button
                    type="button"
                    onClick={() => startMoveReviewAt(1)}
                    disabled={report.moves.length === 0}
                    className="w-full h-[50px] rounded-[8px] bg-[#6AA043] hover:bg-[#78B34C] border-b-[4px] border-[#4B752E] active:translate-y-[1px] text-white font-extrabold text-[17px] cursor-pointer disabled:opacity-50 transition-all shadow-md"
                  >
                    Start Review
                  </button>
                </div>
              </>
            ) : (
              /* === MOVE-BY-MOVE REVIEW VIEW (video 00:28–01:35) === */
              <div className="flex-1 min-h-0 flex flex-col">
                {/* Coach Speech Bubble */}
                <div className="shrink-0 flex items-center gap-3 pb-3">
                  <div className="w-[54px] h-[54px] rounded-xl overflow-hidden bg-[#201E1C] shrink-0">
                    <img
                      src={COACH_AVATAR_URL}
                      alt="Coach"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="relative flex-1 bg-white text-[#262421] rounded-[12px] px-3.5 py-2.5 shadow-md min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 bg-white absolute left-[-5px] top-1/2 -translate-y-1/2 rotate-45"
                    />
                    {selectedPhase ? (
                      <>
                        <div className="flex items-center gap-2 mb-1">
                          <PhaseGradeIcon
                            grade={playerColor === 'white' ? selectedPhase.whiteGrade : selectedPhase.blackGrade}
                            size="sm"
                          />
                          <span className="text-[13px] font-extrabold text-[#262421]">
                            {selectedPhase.label}
                          </span>
                          <span className="ml-auto px-1.5 py-0.5 rounded-[4px] border border-[#D4D2CC] bg-[#F7F7F4] font-mono text-[11px] font-extrabold text-[#262421] tabular-nums">
                            {(() => {
                              const acc = playerColor === 'white' ? selectedPhase.whiteAcc : selectedPhase.blackAcc;
                              return acc === null ? '—' : `${acc}%`;
                            })()}
                          </span>
                        </div>
                        <p className="text-[12.5px] font-semibold text-[#302E2B] leading-snug">
                          {selectedPhase.coachNote}
                        </p>
                      </>
                    ) : retryActive && activeEntry ? (
                      <>
                        <div className="text-[13px] font-extrabold text-[#262421] mb-0.5">
                          Find a better move!
                        </div>
                        <p className="text-[12.5px] font-semibold text-[#302E2B] leading-snug">
                          {retryStatus ?? 'Make your move directly on the chessboard.'}
                        </p>
                      </>
                    ) : isExploring && lastExploreMove && exploreState ? (
                      <>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ClassificationBadge
                              kind={exploreState.mode === 'best' ? 'best' : 'good'}
                              size="sm"
                            />
                            <span className="text-[13px] font-extrabold text-[#262421] truncate">
                              {fmtFigurine(lastExploreMove.san ?? lastExploreMove.uci)}{' '}
                              {exploreState.mode === 'best' && exploreState.moves.length === 1
                                ? 'Best Move'
                                : 'Engine Line'}
                            </span>
                          </div>
                          <span className="px-1.5 py-0.5 rounded-[4px] border border-[#D4D2CC] bg-[#F7F7F4] font-mono text-[11px] font-extrabold text-[#262421] tabular-nums shrink-0">
                            {activeEvalLabel}
                          </span>
                        </div>
                        <p className="text-[12.5px] font-semibold text-[#302E2B] leading-snug">
                          {exploreState.mode === 'best' && exploreState.moves.length === 1
                            ? `Took back ${exploreState.replacedSan} and played ${exploreState.bestSan}. Tap any engine move or drag pieces to continue.`
                            : `Playing line: ${exploreState.moves.map((m) => fmtFigurine(m.san ?? m.uci)).join(' ')}`}
                        </p>
                      </>
                    ) : activeEntry ? (
                      <>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ClassificationBadge
                              kind={activeEntry.badge}
                              size="sm"
                              isSkillStar={Boolean(activeEntry.skillLabel && activeEntry.badge === 'best')}
                            />
                            <span className="text-[13px] font-extrabold text-[#262421] truncate">
                              {activeEntry.san} {REVIEW_BADGE_STYLES[activeEntry.badge].headline}
                            </span>
                          </div>
                          <span className="px-1.5 py-0.5 rounded-[4px] border border-[#D4D2CC] bg-[#F7F7F4] font-mono text-[11px] font-extrabold text-[#262421] tabular-nums shrink-0">
                            {activeEntry.evalLabel}
                          </span>
                        </div>
                        <p className="text-[12.5px] font-semibold text-[#302E2B] leading-snug">
                          {retryStatus ?? activeEntry.coachText}
                        </p>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* Scrollable Figurine Move Table + Phase Rows at Bottom (video 00:33, 01:28–01:34) */}
                <div className="flex-1 min-h-0 overflow-y-auto bg-[#22201E] rounded-[6px] border border-white/[0.06] text-[13px]">
                  {movePairs.map((pair, idx) => (
                    <div
                      key={pair.num}
                      className={`grid grid-cols-[44px_1fr_1fr] items-center px-2 py-1 ${
                        idx % 2 === 1 ? 'bg-[#2B2826]' : 'bg-[#22201E]'
                      }`}
                    >
                      <span className="text-[#8B8987] text-[11.5px] font-mono tabular-nums pl-1.5">
                        {pair.num}.
                      </span>
                      {[pair.white, pair.black].map((mv, colIdx) => {
                        if (!mv) return <span key={colIdx} />;
                        const isActive = !selectedPhase && mv.ply === reviewPly;
                        const style = REVIEW_BADGE_STYLES[mv.badge];
                        const isSkillStar = Boolean(mv.skillLabel && mv.badge === 'best');
                        const showInlineIcon = mv.badge !== 'good';
                        const coloredText = mv.badge !== 'book' && mv.badge !== 'good';

                        return (
                          <button
                            key={mv.ply}
                            ref={isActive ? activeMoveBtnRef : undefined}
                            type="button"
                            onClick={() => {
                              setSelectedPhase(null);
                              setRetryActive(false);
                              setRetryStatus(null);
                              setExploreState(null);
                              setReviewPly(mv.ply);
                              setShowBestArrow(false);
                              playMoveAudio(mv, { playerColor });
                            }}
                            className={`flex items-center gap-2 px-2 py-1 rounded-[5px] text-left cursor-pointer transition-colors min-w-0 ${
                              isActive
                                ? 'bg-[#3D3A35] ring-1 ring-[#A8A59E]/80'
                                : 'hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="w-[16px] flex items-center justify-center shrink-0">
                              {showInlineIcon && (
                                <ClassificationBadge
                                  kind={mv.badge}
                                  size="xs"
                                  isSkillStar={isSkillStar}
                                />
                              )}
                            </span>
                            <span
                              className="font-extrabold truncate"
                              style={{
                                color: isSkillStar
                                  ? '#4BA0E8'
                                  : coloredText
                                    ? style.textColor
                                    : '#E8E6E1',
                              }}
                            >
                              {fmtFigurine(mv.san)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}

                  {/* Phase Summary Rows inside Move Table */}
                  <div className="border-t border-white/[0.08] mt-1">
                    {report.phases.map((ph) => {
                      const active = selectedPhase?.label === ph.label;
                      return (
                        <button
                          key={ph.label}
                          type="button"
                          onClick={() => {
                            setRetryActive(false);
                            setSelectedPhase(ph);
                          }}
                          className={`w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left border-b border-white/[0.04] cursor-pointer transition-colors ${
                            active ? 'bg-[#3D3A35]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <PhaseGradeIcon
                            grade={playerColor === 'white' ? ph.whiteGrade : ph.blackGrade}
                            size="sm"
                          />
                          <span className="text-[13px] font-bold text-white">{ph.label}</span>
                          <span className="ml-auto text-[11.5px] font-mono text-[#9E9B95] tabular-nums">
                            {(() => {
                              const acc = playerColor === 'white' ? ph.whiteAcc : ph.blackAcc;
                              return acc === null ? '—' : `${acc}%`;
                            })()}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Separate Engine Lines Strip (2 flat visible lines, scrollable up to top 5) with Lines & Arrows toggles */}
                <div className="shrink-0 mt-2 rounded-[6px] overflow-hidden bg-[#22201E] border border-white/[0.07]">
                  <div className="px-2.5 py-1 flex items-center justify-between gap-2 bg-[#2B2826] border-b border-white/[0.05]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-bold text-[#C8C5BF] truncate">
                        Engine Lines{showEngineLines && engineLines.length > 0 ? ` (${engineLines.length})` : ''}
                      </span>
                      {isExploring && (
                        <button
                          type="button"
                          onClick={() => {
                            setExploreState(null);
                            setShowBestArrow(false);
                          }}
                          className="px-1.5 py-0.5 rounded-[4px] bg-[#3D3A35] hover:bg-[#4F4B45] text-[10px] font-bold text-white cursor-pointer shrink-0"
                        >
                          Back
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowEngineArrows((v) => !v)}
                        aria-label={showEngineArrows ? 'Turn off arrows' : 'Turn on arrows'}
                        className={`px-2 py-0.5 rounded-[4px] text-[10px] font-extrabold tracking-wide cursor-pointer transition-colors ${
                          showEngineArrows
                            ? 'bg-[#3592C7] text-white'
                            : 'bg-[#3D3A35] text-[#9E9B95] hover:text-white'
                        }`}
                      >
                        Arrows {showEngineArrows ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowEngineLines((v) => !v)}
                        aria-label={showEngineLines ? 'Turn off engine lines' : 'Turn on engine lines'}
                        className={`px-2 py-0.5 rounded-[4px] text-[10px] font-extrabold tracking-wide cursor-pointer transition-colors ${
                          showEngineLines
                            ? 'bg-[#6AA043] text-white'
                            : 'bg-[#3D3A35] text-[#9E9B95] hover:text-white'
                        }`}
                      >
                        {showEngineLines ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>

                  {showEngineLines && (
                    <div className="max-h-[68px] overflow-y-auto divide-y divide-white/[0.06]">
                      {engineLines.length > 0 ? (
                        engineLines.map((line, idx) => {
                          const color = ENGINE_LINE_COLORS[idx % ENGINE_LINE_COLORS.length];
                          const isSelected = selectedEngineIdx === idx;
                          const isWhiteBetter = line.mateIn !== null ? line.mateIn > 0 : line.scoreCp >= 0;
                          return (
                            <div
                              key={line.move.uci}
                              onMouseEnter={() => setSelectedEngineIdx(idx)}
                              onMouseLeave={() => setSelectedEngineIdx(null)}
                              className={`w-full h-[33px] px-2.5 flex items-center gap-2 transition-colors ${
                                isSelected ? 'bg-[#3D3A35]' : 'hover:bg-white/[0.05]'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                                aria-hidden="true"
                              />
                              <span
                                className={`min-w-[44px] text-center px-1.5 py-0.5 rounded-[3px] font-mono text-[10.5px] font-extrabold tabular-nums shrink-0 ${
                                  isWhiteBetter
                                    ? 'bg-[#F4F4F0] text-[#262421]'
                                    : 'bg-[#3C3935] text-white'
                                }`}
                              >
                                {formatEvalScore(line.scoreCp, line.mateIn)}
                              </span>
                              <div className="flex items-center gap-1 overflow-x-auto min-w-0 flex-1 no-scrollbar">
                                {line.pvSan.map((sanTok, tokIdx) => (
                                  <button
                                    key={`${line.move.uci}-${tokIdx}`}
                                    type="button"
                                    onClick={() => handlePlayEngineSequence(line.pvUci, tokIdx)}
                                    title={`Play up to ${sanTok}`}
                                    className="px-1.5 py-0.5 rounded-[3px] hover:bg-[#6AA043]/35 hover:text-white text-[12px] font-mono font-bold text-[#E8E6E1] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                                  >
                                    {fmtFigurine(sanTok)}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="px-2.5 py-2 text-[11px] text-[#8B8987]">
                          No legal engine moves in this position.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Prev / Next Chevrons */}
                <div className="shrink-0 grid grid-cols-2 gap-2 pt-3">
                  <button
                    type="button"
                    disabled={reviewPly <= 1 && !isExploring}
                    onClick={() => {
                      if (isExploring && exploreState) {
                        if (exploreState.moves.length > 1) {
                          const keptMoves = exploreState.moves.slice(0, -1);
                          const keptPositions = exploreState.positions.slice(0, -1);
                          setExploreState({ ...exploreState, moves: keptMoves, positions: keptPositions });
                          playMoveAudio(keptMoves[keptMoves.length - 1], { playerColor });
                        } else {
                          setExploreState(null);
                          setShowBestArrow(false);
                          if (activeEntry) playMoveAudio(activeEntry, { playerColor });
                        }
                        return;
                      }
                      setSelectedPhase(null);
                      setRetryActive(false);
                      setRetryStatus(null);
                      const next = Math.max(1, reviewPly - 1);
                      setReviewPly(next);
                      setShowBestArrow(false);
                      if (next !== reviewPly) playMoveAudio(report.moves[next - 1], { playerColor });
                    }}
                    aria-label="Previous move"
                    className="h-[42px] rounded-[6px] bg-[#2F2D29] hover:bg-[#3A3833] disabled:opacity-30 flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    disabled={reviewPly >= report.moves.length && !isExploring}
                    onClick={() => {
                      if (isExploring) {
                        setExploreState(null);
                        setShowBestArrow(false);
                      }
                      setSelectedPhase(null);
                      setRetryActive(false);
                      setRetryStatus(null);
                      const next = Math.min(report.moves.length, reviewPly + 1);
                      setReviewPly(next);
                      setShowBestArrow(false);
                      if (next !== reviewPly || isExploring) {
                        playMoveAudio(report.moves[next - 1], { playerColor });
                      }
                    }}
                    aria-label="Next move"
                    className="h-[42px] rounded-[6px] bg-[#2F2D29] hover:bg-[#3A3833] disabled:opacity-30 flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Bottom Action Toolbar: Retry (on retryable moves) | Next */}
                <div className="shrink-0 flex items-center gap-2 pt-3 border-t border-white/[0.06] mt-3">
                  {activeEntry && REVIEW_BADGE_STYLES[activeEntry.badge].isRetryable && !selectedPhase && (
                    <button
                      type="button"
                      onClick={() => {
                        setRetryActive((r) => !r);
                        setRetryStatus(null);
                        setShowBestArrow(false);
                      }}
                      className={`flex flex-col items-center justify-center gap-0.5 px-3.5 h-[48px] rounded-[6px] cursor-pointer ${
                        retryActive
                          ? 'text-[#6AA043] bg-[#6AA043]/14'
                          : 'text-[#BABABA] hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <RotateCcw className="w-[18px] h-[18px]" />
                      <span className="text-[11px] font-bold">Retry</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setExploreState(null);
                      setSelectedPhase(null);
                      setRetryActive(false);
                      setRetryStatus(null);
                      if (reviewPly >= report.moves.length) setMode('overview');
                      else {
                        const next = reviewPly + 1;
                        setReviewPly(next);
                        setShowBestArrow(false);
                        playMoveAudio(report.moves[next - 1], { playerColor });
                      }
                    }}
                    className="flex-1 h-[48px] rounded-[8px] bg-[#6AA043] hover:bg-[#78B34C] border-b-[4px] border-[#4B752E] active:translate-y-[1px] text-white font-extrabold text-[16px] cursor-pointer shadow-md"
                  >
                    {reviewPly >= report.moves.length ? 'Summary' : 'Next'}
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};
