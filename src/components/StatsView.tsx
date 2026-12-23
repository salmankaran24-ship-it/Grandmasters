import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Puzzle,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { type HistoryEntry, type PlayerRatings } from './HomeDashboard';
import {
  type AggregatedStats,
  type CachedGameDigest,
  type PhaseSwingBar,
  type PlayerProfile,
  type RatingEvent,
  type RatingPoint,
  type StatsColorFilter,
  type StatsDetailTab,
  type StatsMode,
  type StatsRange,
  aggregateStats,
  analyzeHistoryGames,
  buildRatingSeries,
  estimatePercentile,
  filterHistoryByMode,
  formatFullDate,
  getModeDeltaFromEvents,
  getModeRating,
} from '../engine/statsEngine';

interface StatsViewProps {
  initialMode: StatsMode;
  profile: PlayerProfile;
  ratingEvents: RatingEvent[];
  ratings: PlayerRatings;
  streak: number;
  history: HistoryEntry[];
  onClose: () => void;
  onReviewGame: (entry: HistoryEntry) => void;
  onOpenPuzzles: () => void;
  onRenameProfile: (name: string) => void;
}

const TIME_RANGES: StatsRange[] = ['7D', '30D', '90D', '1Y', 'ALL'];
const DETAIL_TABS: Array<{ id: StatsDetailTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'openings', label: 'Openings' },
  { id: 'tactics', label: 'Tactics' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'endgames', label: 'Endgames' },
];

const MODE_META: Record<
  StatsMode,
  { label: string; color: string; shortLabel: string }
> = {
  all: { label: 'All Stats', color: '#6CA2D6', shortLabel: 'All Stats' },
  rapid: { label: 'Rapid', color: '#81B64C', shortLabel: 'Rapid' },
  daily: { label: 'Daily', color: '#E8B54C', shortLabel: 'Daily' },
  blitz: { label: 'Blitz', color: '#F7C631', shortLabel: 'Blitz' },
  bullet: { label: 'Bullet', color: '#E8882B', shortLabel: 'Bullet' },
  puzzles: { label: 'Puzzles', color: '#E3892B', shortLabel: 'Puzzles' },
  brilliant: { label: 'Brilliant Moves', color: '#1BACA6', shortLabel: 'Brilliant' },
};

function ModeIcon({ mode, className = 'w-5 h-5' }: { mode: StatsMode; className?: string }) {
  switch (mode) {
    case 'rapid':
      return <Clock className={className} style={{ color: '#81B64C' }} />;
    case 'daily':
      return <Sun className={className} style={{ color: '#E8B54C' }} />;
    case 'blitz':
      return <Zap className={`${className} fill-[#F7C631]`} style={{ color: '#F7C631' }} />;
    case 'bullet':
      return <Flame className={`${className} fill-[#E8882B]`} style={{ color: '#E8882B' }} />;
    case 'puzzles':
      return <Puzzle className={className} style={{ color: '#E3892B' }} />;
    case 'brilliant':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-md bg-[#1BACA6] text-[#0D2E2C] font-black text-[11px] leading-none tracking-tight ${className}`}
        >
          !!
        </span>
      );
    case 'all':
    default:
      return <BarChart3 className={className} style={{ color: '#6CA2D6' }} />;
  }
}

const PawnProfileAvatar: React.FC = () => (
  <div className="w-12 h-12 rounded-lg bg-[#D6D4CF] flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
    <svg viewBox="0 0 40 40" className="w-[74%] h-[74%]" aria-hidden="true">
      <path
        d="M20 7c-2.6 0-4.6 2-4.6 4.5 0 1 .3 1.9.9 2.6-2.2 1.2-3.6 3.5-3.6 6.1 0 2.2 1 4.2 2.7 5.5-3.6 1.3-7.9 5.5-7.9 11.3h25c0-5.8-4.3-10-7.9-11.3 1.7-1.3 2.7-3.3 2.7-5.5 0-2.6-1.4-4.9-3.6-6.1.6-.7.9-1.6.9-2.6C24.6 9 22.6 7 20 7z"
        fill="#F4F3EF"
        stroke="#A6A39D"
        strokeWidth="1.4"
      />
    </svg>
  </div>
);

/** Smooth sky-blue interactive rating area chart matching the Chess.com Stats video */
const RatingAreaChart: React.FC<{
  points: RatingPoint[];
  accentColor?: string;
}> = ({ points, accentColor = '#4C9FD1' }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  if (points.length === 0) {
    return (
      <div className="h-[220px] flex items-center justify-center text-xs text-[#8B8987]">
        Play a game to start plotting your rating curve.
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padLeft = 46;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const vals = points.map((p) => p.rating);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(40, rawMax - rawMin);
  const yMin = Math.floor((rawMin - span * 0.18) / 10) * 10;
  const yMax = Math.ceil((rawMax + span * 0.18) / 10) * 10;
  const yRange = Math.max(20, yMax - yMin);

  const coords = points.map((p, i) => ({
    x: padLeft + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW),
    y: padTop + (1 - (p.rating - yMin) / yRange) * innerH,
    point: p,
  }));

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;

  const gridTicks = [0, 0.5, 1].map((t) => Math.round(yMin + t * yRange));
  const xTickIndices =
    coords.length >= 3
      ? [0, Math.floor((coords.length - 1) / 2), coords.length - 1]
      : [0, coords.length - 1];

  const active = hoverIdx !== null ? coords[hoverIdx] : null;
  const gradId = `rating-area-grad-${accentColor.replace('#', '')}`;

  const handlePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * width;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const d = Math.abs(coords[i].x - relX);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    setHoverIdx(best);
  };

  return (
    <div className="relative w-full select-none">
      {active && (
        <div
          className="absolute top-0 z-10 pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#1E1C1A]/95 border border-white/15 shadow-lg text-left"
          style={{
            left: `${Math.min(76, Math.max(8, (active.x / width) * 100))}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <div className="font-mono text-[13px] font-black text-white tabular-nums leading-tight">
            {active.point.rating}
            {typeof active.point.delta === 'number' && active.point.delta !== 0 && (
              <span
                className={`ml-1.5 text-[11px] font-bold ${
                  active.point.delta > 0 ? 'text-[#81B64C]' : 'text-[#E05249]'
                }`}
              >
                {active.point.delta > 0 ? `+${active.point.delta}` : active.point.delta}
              </span>
            )}
          </div>
          <div className="text-[10.5px] text-[#9E9B95] whitespace-nowrap">
            {active.point.label}
            {active.point.opponent ? ` · vs ${active.point.opponent}` : ''}
          </div>
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[210px] sm:h-[240px] touch-none cursor-crosshair"
        onPointerMove={(e) => handlePointer(e.clientX)}
        onPointerDown={(e) => handlePointer(e.clientX)}
        onPointerLeave={() => setHoverIdx(null)}
        aria-label="Rating progression chart"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridTicks.map((tick) => {
          const y = padTop + (1 - (tick - yMin) / yRange) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill="#8B8987"
                fontSize="11"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={accentColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {xTickIndices.map((idx, i) => {
          const c = coords[idx];
          if (!c) return null;
          return (
            <text
              key={`${idx}-${i}`}
              x={c.x}
              y={height - 8}
              textAnchor={i === 0 ? 'start' : i === xTickIndices.length - 1 ? 'end' : 'middle'}
              fill="#8B8987"
              fontSize="11"
            >
              {c.point.label}
            </text>
          );
        })}

        {active && (
          <g>
            <line
              x1={active.x}
              y1={padTop}
              x2={active.x}
              y2={padTop + innerH}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={active.x}
              cy={active.y}
              r="5"
              fill={accentColor}
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>
    </div>
  );
};

/** Up/Down evaluation swing bar chart for Openings, Tactics, Strategy, and Endgames */
const SwingBarChart: React.FC<{
  bars: PhaseSwingBar[];
  title: string;
  emptyText: string;
  onSelectGame: (gameId: string) => void;
}> = ({ bars, title, emptyText, onSelectGame }) => {
  if (bars.length === 0) {
    return (
      <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4 space-y-2">
        <div className="text-[12.5px] font-bold text-[#DAD7D2]">{title}</div>
        <div className="h-[110px] flex items-center justify-center text-xs text-[#8B8987]">
          {emptyText}
        </div>
      </div>
    );
  }

  const maxAbs = Math.max(1.5, ...bars.map((b) => Math.abs(b.valuePawns)));

  return (
    <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-bold text-[#DAD7D2]">{title}</span>
        <span className="text-[11px] text-[#8B8987] tabular-nums">Eval swing (pawns)</span>
      </div>

      <div className="relative h-[132px] flex items-stretch gap-2 px-1">
        {/* Zero baseline */}
        <div
          className="absolute left-0 right-0 top-1/2 h-px bg-white/20 pointer-events-none"
          aria-hidden="true"
        />

        {bars.map((bar) => {
          const pct = Math.min(100, Math.max(8, (Math.abs(bar.valuePawns) / maxAbs) * 100));
          const positive = bar.valuePawns >= 0;
          return (
            <button
              key={bar.gameId}
              type="button"
              onClick={() => onSelectGame(bar.gameId)}
              title={`${bar.opponentName}: ${positive ? '+' : ''}${bar.valuePawns.toFixed(2)} pawns${bar.accuracy !== null ? ` · ${bar.accuracy}% acc` : ''}`}
              className="relative flex-1 min-w-[20px] flex flex-col cursor-pointer group"
            >
              {/* Positive upper half */}
              <div className="flex-1 flex items-end justify-center pb-[1px]">
                {positive && (
                  <div
                    className="w-full max-w-[26px] rounded-t-[4px] bg-[#81B64C] group-hover:bg-[#95CC5C] transition-transform group-hover:scale-x-105"
                    style={{ height: `${pct}%` }}
                  />
                )}
              </div>
              {/* Negative lower half */}
              <div className="flex-1 flex items-start justify-center pt-[1px]">
                {!positive && (
                  <div
                    className="w-full max-w-[26px] rounded-b-[4px] bg-[#CA3431] group-hover:bg-[#DF4743] transition-transform group-hover:scale-x-105"
                    style={{ height: `${pct}%` }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[10.5px] text-[#8B8987] gap-2 overflow-hidden">
        {bars.map((bar) => (
          <span key={bar.gameId} className="flex-1 text-center truncate tabular-nums">
            {bar.valuePawns >= 0 ? `+${bar.valuePawns.toFixed(1)}` : bar.valuePawns.toFixed(1)}
          </span>
        ))}
      </div>
    </div>
  );
};

const WdlBar: React.FC<{ w: number; d: number; l: number; label?: string }> = ({ w, d, l, label }) => {
  const total = w + d + l;
  const wp = total > 0 ? Math.round((w / total) * 100) : 0;
  const dp = total > 0 ? Math.round((d / total) * 100) : 0;
  const lp = total > 0 ? Math.max(0, 100 - wp - dp) : 0;

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-semibold text-[#DAD7D2]">{label}</span>
          <span className="text-[#8B8987] font-mono tabular-nums">{total} games</span>
        </div>
      )}
      <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#22201D] flex">
        {wp > 0 && <div style={{ width: `${wp}%` }} className="bg-[#81B64C]" />}
        {dp > 0 && <div style={{ width: `${dp}%` }} className="bg-[#8B8987]" />}
        {lp > 0 && <div style={{ width: `${lp}%` }} className="bg-[#CA3431]" />}
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
        <span className="text-[#81B64C] font-bold">{wp}% Won ({w})</span>
        <span className="text-[#A3A09A]">{dp}% Draw ({d})</span>
        <span className="text-[#E05249] font-bold">{lp}% Lost ({l})</span>
      </div>
    </div>
  );
};

const MetricTile: React.FC<{ label: string; value: string; sub?: string; valueColor?: string }> = ({
  label,
  value,
  sub,
  valueColor = '#FFFFFF',
}) => (
  <div className="rounded-xl bg-[#33302C] border border-white/[0.06] px-3.5 py-3 flex flex-col gap-0.5">
    <span className="text-[11px] font-semibold text-[#9E9B95]">{label}</span>
    <span className="font-mono text-[22px] font-black tabular-nums leading-tight" style={{ color: valueColor }}>
      {value}
    </span>
    {sub && <span className="text-[11px] text-[#8B8987] tabular-nums">{sub}</span>}
  </div>
);

export const StatsView: React.FC<StatsViewProps> = ({
  initialMode,
  profile,
  ratingEvents,
  ratings,
  streak,
  history,
  onClose,
  onReviewGame,
  onOpenPuzzles,
  onRenameProfile,
}) => {
  const [mode, setMode] = useState<StatsMode>(initialMode);
  const [range, setRange] = useState<StatsRange>('ALL');
  const [colorFilter, setColorFilter] = useState<StatsColorFilter>('all');
  const [detailTab, setDetailTab] = useState<StatsDetailTab>('overview');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [expandedOpening, setExpandedOpening] = useState<string | null>(null);
  const [showAllModes, setShowAllModes] = useState(true);

  const [digests, setDigests] = useState<Map<string, CachedGameDigest>>(() => new Map());
  const [analysisProgress, setAnalysisProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  useEffect(() => {
    setMode(initialMode);
    setDetailTab('overview');
  }, [initialMode]);

  // Run genuine engine analysis across saved history games so Openings/Tactics/Strategy/Endgames are real
  useEffect(() => {
    let cancelled = false;
    void analyzeHistoryGames(
      history,
      ratings.rapid,
      (done, total, nextMap) => {
        if (cancelled) return;
        setAnalysisProgress({ done, total });
        setDigests(nextMap);
      },
      () => cancelled
    );
    return () => {
      cancelled = true;
    };
  }, [history, ratings.rapid]);

  const filteredHistory = useMemo(
    () => filterHistoryByMode(history, mode, colorFilter, range),
    [history, mode, colorFilter, range]
  );

  // If a specific mode has 0 games in that bucket (e.g. Bullet/Daily fresh profile), also compute overall stats for transparent note
  const stats: AggregatedStats = useMemo(
    () => aggregateStats(filteredHistory, digests),
    [filteredHistory, digests]
  );
  const allStatsAgg: AggregatedStats = useMemo(
    () => aggregateStats(filterHistoryByMode(history, 'all', colorFilter, range), digests),
    [history, colorFilter, range, digests]
  );

  const activeAgg =
    mode === 'all' || mode === 'brilliant' || stats.analyzedCount > 0 ? stats : stats;

  const isTimeControlMode =
    mode === 'rapid' || mode === 'daily' || mode === 'blitz' || mode === 'bullet';

  const ratingSeries = useMemo(() => {
    if (mode === 'all' || mode === 'brilliant') return null;
    return buildRatingSeries({
      mode,
      currentRating: getModeRating(ratings, mode),
      range,
      color: colorFilter,
      joinedAtMs: profile.joinedAtMs,
      events: ratingEvents,
    });
  }, [mode, ratings, range, colorFilter, profile.joinedAtMs, ratingEvents]);

  const currentRating =
    mode === 'all' || mode === 'brilliant'
      ? ratings.rapid
      : getModeRating(ratings, mode);
  const percentile = estimatePercentile(currentRating);

  const isAnalyzing =
    analysisProgress.total > 0 && analysisProgress.done < analysisProgress.total;

  const handleOpenGameById = (gameId: string) => {
    const entry = history.find((h) => h.id === gameId);
    if (entry) onReviewGame(entry);
  };

  const renderClassificationGrid = (agg: AggregatedStats) => {
    const items: Array<{ label: string; symbol: string; count: number; color: string }> = [
      { label: 'Brilliant', symbol: '!!', count: agg.counts.brilliant, color: '#1BACA6' },
      { label: 'Great', symbol: '!', count: agg.counts.great, color: '#5C8BB0' },
      { label: 'Best', symbol: '★', count: agg.counts.best, color: '#81B64C' },
      { label: 'Excellent', symbol: '✓', count: agg.counts.excellent, color: '#95BB4A' },
      { label: 'Good', symbol: '•', count: agg.counts.good, color: '#9EB37E' },
      { label: 'Inaccuracy', symbol: '?!', count: agg.counts.inaccuracy, color: '#F7C631' },
      { label: 'Mistake', symbol: '?', count: agg.counts.mistake, color: '#FFA459' },
      { label: 'Miss', symbol: '×', count: agg.counts.miss, color: '#FF7769' },
      { label: 'Blunder', symbol: '??', count: agg.counts.blunder, color: '#CA3431' },
    ];
    const totalMoves = Math.max(
      1,
      items.reduce((acc, it) => acc + it.count, 0)
    );

    return (
      <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-bold text-white">Move Quality Breakdown</span>
          <span className="text-[11px] font-mono text-[#8B8987] tabular-nums">
            {agg.analyzedCount} game{agg.analyzedCount === 1 ? '' : 's'} evaluated
          </span>
        </div>
        <div className="space-y-2.5">
          {items.map((it) => {
            const pct = agg.analyzedCount > 0 ? Math.round((it.count / totalMoves) * 100) : 0;
            return (
              <div key={it.label} className="grid grid-cols-[106px_1fr_54px] items-center gap-2.5">
                <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[#DAD7D2] truncate">
                  <span
                    className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-black text-white shrink-0"
                    style={{ backgroundColor: it.color }}
                  >
                    {it.symbol}
                  </span>
                  <span className="truncate">{it.label}</span>
                </span>
                <div className="h-2 rounded-full bg-[#22201D] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-transform"
                    style={{ width: `${pct}%`, backgroundColor: it.color }}
                  />
                </div>
                <span className="text-right font-mono text-[12px] font-bold text-white tabular-nums">
                  {it.count} <span className="text-[#8B8987] font-normal">({pct}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const fmtPct = (val: number | null) => (val === null ? '—' : `${val.toFixed(1)}%`);

  return (
    <div className="fixed inset-0 z-50 bg-[#2B2825] text-white flex flex-col overflow-hidden">
      {/* Slim Top Header matching video */}
      <header className="h-12 bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="inline-flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#6CA2D6]" />
          <span className="text-[15px] font-extrabold text-white tracking-tight">Stats</span>
        </div>

        <div className="w-9 h-9 shrink-0" aria-hidden="true" />
      </header>

      {/* Main Scrollable Area */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="w-full max-w-[780px] mx-auto px-4 sm:px-6 pt-5 pb-24 space-y-4">
          {/* Profile Row (matching video top profile header) */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <PawnProfileAvatar />
              <div className="min-w-0">
                {editingName ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onRenameProfile(nameDraft);
                      setEditingName(false);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      autoFocus
                      type="text"
                      value={nameDraft}
                      maxLength={24}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={() => {
                        onRenameProfile(nameDraft);
                        setEditingName(false);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-[#22201D] border border-white/20 text-[15px] font-bold text-white outline-none w-[180px]"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(profile.displayName);
                      setEditingName(true);
                    }}
                    className="text-[18px] font-extrabold text-white truncate leading-tight hover:text-[#D9D6D0] cursor-pointer text-left"
                    title="Tap to edit player name"
                  >
                    {profile.displayName}
                  </button>
                )}
                <div className="text-[12px] text-[#9E9B95] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5">
                  <span>Joined {formatFullDate(profile.joinedAtMs)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#B8B4AE]">ID: {profile.playerId}</span>
                  {isAnalyzing && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Analyzing {analysisProgress.done}/{analysisProgress.total}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Mode Selector Dropdown Button (exact warm dark rounded bar with chevron) */}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="w-full h-12 px-4 rounded-xl bg-[#33302C] hover:bg-[#3C3934] border border-white/[0.06] flex items-center justify-between gap-3 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <ModeIcon mode={mode} className="w-5 h-5 shrink-0" />
              <span className="text-[15px] font-extrabold text-white truncate">
                {MODE_META[mode].label}
              </span>
            </span>
            <ChevronDown className="w-5 h-5 text-[#9E9B95] shrink-0" />
          </button>

          {/* Detail Underline Tabs for Time Control Modes (Overview | Openings | Tactics | Strategy | Endgames) */}
          {isTimeControlMode && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-white/[0.08]">
              {DETAIL_TABS.map((t) => {
                const active = detailTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`px-3.5 py-2.5 text-[13.5px] font-bold whitespace-nowrap shrink-0 border-b-2 cursor-pointer transition-colors ${
                      active
                        ? 'text-white border-white'
                        : 'text-[#8B8987] border-transparent hover:text-[#DAD7D2]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Time-Range Selector (7D | 30D | 90D | 1Y | ALL) */}
          {mode !== 'brilliant' && (
            <div className="grid grid-cols-5 border-b border-white/[0.06]">
              {TIME_RANGES.map((r) => {
                const active = range === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={`py-2.5 text-[12.5px] font-extrabold tracking-wide cursor-pointer border-b-2 transition-colors ${
                      active
                        ? 'text-white border-white'
                        : 'text-[#8B8987] border-transparent hover:text-[#DAD7D2]'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          )}

          {/* === ALL STATS VIEW (matches frames 0:22–0:26) === */}
          {mode === 'all' && (
            <div className="space-y-5 pt-1">
              <div className="flex items-center justify-between gap-4 px-1">
                <div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-[42px] font-black text-white leading-none tabular-nums">
                      {allStatsAgg.gamesCount}
                    </span>
                    <span className="text-[15px] font-semibold text-[#9E9B95]">Games</span>
                  </div>
                  <div className="text-[12.5px] text-[#9E9B95] mt-1 tabular-nums">
                    {allStatsAgg.wins}W · {allStatsAgg.draws}D · {allStatsAgg.losses}L
                    {allStatsAgg.avgAccuracy !== null ? ` · ${allStatsAgg.avgAccuracy}% avg accuracy` : ''}
                  </div>
                </div>
                <Trophy className="w-10 h-10 text-[#F7C631]/80 shrink-0" />
              </div>

              <div className="rounded-xl bg-[#33302C] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                {(
                  [
                    ...(['rapid', 'daily', 'blitz', 'bullet'] as const).map((m) => {
                      const info = getModeDeltaFromEvents(ratingEvents, m, range, profile.joinedAtMs);
                      return {
                        target: m as StatsMode,
                        label: MODE_META[m].label,
                        val: String(getModeRating(ratings, m)),
                        deltaText:
                          info.count === 0
                            ? '—'
                            : info.delta > 0
                              ? `▲ +${info.delta}`
                              : info.delta < 0
                                ? `▼ ${info.delta}`
                                : '0',
                        tone:
                          info.count === 0 || info.delta === 0
                            ? 'muted'
                            : info.delta > 0
                              ? 'up'
                              : 'down',
                      };
                    }),
                    ...(showAllModes
                      ? [
                          {
                            target: 'brilliant' as StatsMode,
                            label: 'Brilliant Moves',
                            val: String(allStatsAgg.brilliantCount),
                            deltaText: `${allStatsAgg.greatCount} Great`,
                            tone: 'muted',
                          },
                          {
                            target: 'puzzles' as StatsMode,
                            label: 'Puzzles',
                            val: String(ratings.puzzle),
                            deltaText: `Streak ${streak}`,
                            tone: 'muted',
                          },
                        ]
                      : []),
                  ]
                ).map((row) => (
                  <button
                    key={row.target}
                    type="button"
                    onClick={() => {
                      setMode(row.target);
                      setDetailTab('overview');
                    }}
                    className="w-full h-14 px-4 flex items-center justify-between gap-3 hover:bg-white/[0.05] cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-3.5 text-[15px] font-bold text-white">
                      <ModeIcon mode={row.target} className="w-6 h-6 shrink-0" />
                      <span>{row.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-3">
                      <span className="font-mono text-[16px] font-black text-white tabular-nums">
                        {row.val}
                      </span>
                      <span
                        className={`font-mono text-[12px] font-bold tabular-nums min-w-[56px] text-right ${
                          row.tone === 'up'
                            ? 'text-[#81B64C]'
                            : row.tone === 'down'
                              ? 'text-[#E05249]'
                              : 'text-[#9E9B95]'
                        }`}
                      >
                        {row.deltaText}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#7F7C77]" />
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowAllModes((v) => !v)}
                className="w-full text-center text-[12.5px] font-bold text-[#9E9B95] hover:text-white cursor-pointer"
              >
                {showAllModes ? 'Show Less Stats ▲' : 'Show More Stats ▼'}
              </button>

              {/* Engine Performance Insights — replaces paywall diamond card with REAL engine stats! */}
              <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-extrabold text-white">Engine Performance Breakdown</span>
                  <span className="text-[11px] font-bold text-[#81B64C]">Free · Engine Analyzed</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      { label: 'Openings', val: allStatsAgg.openingAccuracy, tab: 'openings' as StatsDetailTab },
                      { label: 'Tactics', val: allStatsAgg.tacticsAccuracy, tab: 'tactics' as StatsDetailTab },
                      { label: 'Strategy', val: allStatsAgg.strategyAccuracy, tab: 'strategy' as StatsDetailTab },
                      { label: 'Endgames', val: allStatsAgg.endgameAccuracy, tab: 'endgames' as StatsDetailTab },
                    ]
                  ).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setMode('rapid');
                        setDetailTab(item.tab);
                      }}
                      className="rounded-lg bg-[#262421] hover:bg-[#3A3733] border border-white/[0.06] p-3 text-left cursor-pointer transition-colors"
                    >
                      <div className="text-[11.5px] font-semibold text-[#9E9B95]">{item.label}</div>
                      <div className="font-mono text-[20px] font-black text-white tabular-nums mt-0.5">
                        {fmtPct(item.val)}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="pt-1">
                  <WdlBar
                    w={allStatsAgg.wins}
                    d={allStatsAgg.draws}
                    l={allStatsAgg.losses}
                    label="Overall Record"
                  />
                </div>
              </div>
            </div>
          )}

          {/* === PUZZLES STATS VIEW (matches frames 0:32–0:40) === */}
          {mode === 'puzzles' && ratingSeries && (
            <div className="space-y-5 pt-1">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[40px] font-black text-white tabular-nums leading-none">
                  {ratings.puzzle}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-mono text-[15px] font-extrabold tabular-nums ${
                    ratingSeries.netDelta >= 0 ? 'text-[#81B64C]' : 'text-[#E05249]'
                  }`}
                >
                  {ratingSeries.netDelta >= 0 ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                  {ratingSeries.netDelta >= 0 ? `+${ratingSeries.netDelta}` : ratingSeries.netDelta}
                </span>
              </div>

              <div className="rounded-xl bg-[#262421] border border-white/[0.06] p-3">
                <RatingAreaChart points={ratingSeries.points} accentColor="#4C9FD1" />
                {!ratingSeries.hasGames && (
                  <div className="text-[11.5px] text-[#9E9B95] text-center pt-1 pb-0.5">
                    No rated puzzles solved since {formatFullDate(ratingSeries.windowStartMs)} — graph starts strictly from your join date.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <MetricTile
                  label="Highest Rating"
                  value={String(ratingSeries.highest)}
                  sub={`Top ${Math.max(0.1, Number((100 - percentile).toFixed(1)))}%`}
                />
                <MetricTile
                  label="Current Streak"
                  value={String(streak)}
                  sub="Consecutive wins"
                  valueColor="#81B64C"
                />
              </div>

              <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4 space-y-2.5">
                <div className="text-[13px] font-bold text-white">Highlights</div>
                <div className="divide-y divide-white/[0.06] text-[13px]">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-[#DAD7D2]">Highest Rating</span>
                    <span className="font-mono font-bold text-white tabular-nums">{ratingSeries.highest}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-[#DAD7D2]">Percentile</span>
                    <span className="font-mono font-bold text-white tabular-nums">{percentile}%</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-[#DAD7D2]">Active Streak</span>
                    <span className="font-mono font-bold text-[#81B64C] tabular-nums">{streak}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPuzzles();
                }}
                className="w-full h-12 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] text-white font-extrabold text-[15px] cursor-pointer transition-colors"
              >
                Solve More Puzzles
              </button>
            </div>
          )}

          {/* === BRILLIANT MOVES VIEW (free real engine highlights replacing diamond paywall) === */}
          {mode === 'brilliant' && (
            <div className="space-y-4 pt-2">
              <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-5 flex items-center gap-4">
                <span className="w-14 h-14 rounded-2xl bg-[#1BACA6] text-[#0D2E2C] font-black text-[22px] flex items-center justify-center shrink-0 shadow">
                  !!
                </span>
                <div className="min-w-0">
                  <div className="text-[22px] font-black text-white leading-tight tabular-nums">
                    {allStatsAgg.brilliantCount} Brilliant · {allStatsAgg.greatCount} Great
                  </div>
                  <div className="text-[12.5px] text-[#9E9B95] mt-0.5">
                    Detected automatically by the engine across all your analyzed games.
                  </div>
                </div>
              </div>

              {allStatsAgg.highlights.length === 0 ? (
                <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-6 text-center space-y-2">
                  <Sparkles className="w-7 h-7 text-[#1BACA6] mx-auto" />
                  <div className="text-[14px] font-bold text-white">No brilliant moves yet</div>
                  <div className="text-[12.5px] text-[#9E9B95] max-w-sm mx-auto">
                    Keep playing sacrifices and sharp tactical lines—every finished game is automatically checked here with zero paywall.
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#33302C] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                  {allStatsAgg.highlights.map((hl, idx) => (
                    <button
                      key={`${hl.gameId}-${hl.ply}-${idx}`}
                      type="button"
                      onClick={() => handleOpenGameById(hl.gameId)}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.05] text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-black text-white shrink-0 ${
                            hl.badge === 'brilliant' ? 'bg-[#1BACA6]' : 'bg-[#5C8BB0]'
                          }`}
                        >
                          {hl.badge === 'brilliant' ? '!!' : '!'}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[14px] font-extrabold text-white truncate">
                            {hl.moveLabel}
                            <span className="ml-2 text-[11.5px] font-mono text-[#81B64C]">
                              {hl.evalLabel}
                            </span>
                          </div>
                          <div className="text-[12px] text-[#9E9B95] truncate">
                            vs {hl.opponentName} ({hl.opponentElo}) · {hl.openingName}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#7F7C77] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* === TIME CONTROL MODES (Rapid / Daily / Blitz / Bullet) === */}
          {isTimeControlMode && detailTab === 'overview' && ratingSeries && (
            <div className="space-y-4 pt-1">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[42px] font-black text-white tabular-nums leading-none">
                  {ratingSeries.hasGames
                    ? (ratingSeries.points[ratingSeries.points.length - 1]?.rating ?? currentRating)
                    : currentRating}
                </span>
                {ratingSeries.hasGames ? (
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[15px] font-extrabold tabular-nums ${
                      ratingSeries.netDelta > 0
                        ? 'text-[#81B64C]'
                        : ratingSeries.netDelta < 0
                          ? 'text-[#E05249]'
                          : 'text-[#9E9B95]'
                    }`}
                  >
                    {ratingSeries.netDelta > 0 ? '▲' : ratingSeries.netDelta < 0 ? '▼' : ''}{' '}
                    {ratingSeries.netDelta > 0
                      ? `+${ratingSeries.netDelta}`
                      : ratingSeries.netDelta}
                  </span>
                ) : (
                  <span className="text-[12.5px] font-semibold text-[#9E9B95]">
                    No games recorded yet
                  </span>
                )}
              </div>

              <div className="rounded-xl bg-[#262421] border border-white/[0.06] p-3">
                {ratingSeries.points.length > 0 ? (
                  <>
                    <RatingAreaChart points={ratingSeries.points} accentColor="#4C9FD1" />
                    {!ratingSeries.hasGames && (
                      <div className="text-[11.5px] text-[#9E9B95] text-center pt-1 pb-0.5">
                        Showing flat baseline from {formatFullDate(ratingSeries.windowStartMs)} — no {MODE_META[mode].label} games played yet.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-[210px] flex flex-col items-center justify-center gap-1.5 text-center px-4">
                    <div className="text-[13.5px] font-bold text-white">
                      No {MODE_META[mode].label} games played as {colorFilter === 'white' ? 'White' : 'Black'} yet
                    </div>
                    <div className="text-[12px] text-[#9E9B95]">
                      Tracking started {formatFullDate(profile.joinedAtMs)}. Your exact results will plot here as soon as you finish a game.
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <MetricTile label="Highest Rating" value={String(ratingSeries.highest)} />
                <MetricTile label="Percentile" value={`${percentile}%`} />
                <MetricTile
                  label="Avg Accuracy"
                  value={fmtPct(activeAgg.avgAccuracy ?? allStatsAgg.avgAccuracy)}
                  sub={
                    activeAgg.analyzedCount > 0
                      ? `${activeAgg.analyzedCount} ${MODE_META[mode].label} games`
                      : `From ${allStatsAgg.analyzedCount} total games`
                  }
                  valueColor="#81B64C"
                />
              </div>

              <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4">
                <WdlBar
                  w={activeAgg.gamesCount > 0 ? activeAgg.wins : allStatsAgg.wins}
                  d={activeAgg.gamesCount > 0 ? activeAgg.draws : allStatsAgg.draws}
                  l={activeAgg.gamesCount > 0 ? activeAgg.losses : allStatsAgg.losses}
                  label={
                    activeAgg.gamesCount > 0
                      ? `${MODE_META[mode].label} Results (${colorFilter === 'all' ? 'All Colors' : colorFilter === 'white' ? 'As White' : 'As Black'})`
                      : `Overall Results (no ${MODE_META[mode].label} games yet)`
                  }
                />
              </div>
            </div>
          )}

          {isTimeControlMode && detailTab === 'openings' && (() => {
            const scope = activeAgg.analyzedCount > 0 ? activeAgg : allStatsAgg;
            const showingFallback = activeAgg.analyzedCount === 0 && allStatsAgg.analyzedCount > 0;
            return (
              <div className="space-y-4 pt-1">
                {showingFallback && (
                  <div className="text-[12px] text-[#B8B4AE] px-1">
                    Showing all {allStatsAgg.analyzedCount} analyzed games until you record {MODE_META[mode].label} games.
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <MetricTile label="Opening Accuracy" value={fmtPct(scope.openingAccuracy)} valueColor="#81B64C" />
                  <MetricTile label="Unique Openings" value={String(scope.openings.length)} />
                  <MetricTile
                    label="Opening Errors"
                    value={String(scope.openings.reduce((a, o) => a + o.mistakes + o.blunders, 0))}
                    sub="Mistakes & blunders"
                    valueColor="#FFA459"
                  />
                </div>

                <SwingBarChart
                  bars={scope.openingSwingBars}
                  title="Opening Evaluation After Move 10"
                  emptyText="Play a game to see how your openings evaluate."
                  onSelectGame={handleOpenGameById}
                />

                <div className="rounded-xl bg-[#33302C] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                  <div className="px-4 py-3 flex items-center justify-between text-[13px] font-bold text-white">
                    <span>Openings Played</span>
                    <span className="text-[11px] font-mono text-[#8B8987]">Accuracy · W / D / L</span>
                  </div>
                  {scope.openings.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-[#8B8987]">
                      {isAnalyzing ? 'Evaluating your games with the engine...' : 'No opening data recorded yet.'}
                    </div>
                  ) : (
                    scope.openings.map((op) => {
                      const key = `${op.eco}:${op.name}`;
                      const isOpen = expandedOpening === key;
                      return (
                        <div key={key} className="px-4 py-3 space-y-2">
                          <button
                            type="button"
                            onClick={() => setExpandedOpening(isOpen ? null : key)}
                            className="w-full text-left cursor-pointer space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[14px] font-bold text-white truncate">
                                  {op.name}
                                </div>
                                <div className="text-[11.5px] text-[#9E9B95] font-mono tabular-nums">
                                  {op.eco} · {op.games} game{op.games === 1 ? '' : 's'} ·{' '}
                                  <span className={op.avgEvalPawns >= 0 ? 'text-[#81B64C]' : 'text-[#E05249]'}>
                                    {op.avgEvalPawns >= 0 ? `+${op.avgEvalPawns.toFixed(2)}` : op.avgEvalPawns.toFixed(2)} avg eval
                                  </span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-mono text-[15px] font-black text-white tabular-nums">
                                  {fmtPct(op.avgAccuracy)}
                                </div>
                                <div className="text-[10.5px] text-[#FFA459] tabular-nums">
                                  {op.mistakes + op.blunders} err
                                </div>
                              </div>
                            </div>
                            <WdlBar w={op.wins} d={op.draws} l={op.losses} />
                          </button>

                          {isOpen && (
                            <div className="pt-1 space-y-1.5">
                              {op.gameIds.map((gid) => {
                                const g = history.find((h) => h.id === gid);
                                if (!g) return null;
                                return (
                                  <button
                                    key={gid}
                                    type="button"
                                    onClick={() => onReviewGame(g)}
                                    className="w-full px-3 py-2 rounded-lg bg-[#262421] hover:bg-[#3B3833] flex items-center justify-between text-[12px] cursor-pointer"
                                  >
                                    <span className="text-[#DAD7D2] truncate">
                                      vs <span className="font-bold text-white">{g.opponentName}</span> ({g.opponentElo}) · {g.dateLabel}
                                    </span>
                                    <span className="text-[#81B64C] font-bold shrink-0 ml-2">Review →</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })()}

          {isTimeControlMode && detailTab === 'tactics' && (() => {
            const scope = activeAgg.analyzedCount > 0 ? activeAgg : allStatsAgg;
            const showingFallback = activeAgg.analyzedCount === 0 && allStatsAgg.analyzedCount > 0;
            return (
              <div className="space-y-4 pt-1">
                {showingFallback && (
                  <div className="text-[12px] text-[#B8B4AE] px-1">
                    Showing all {allStatsAgg.analyzedCount} analyzed games until you record {MODE_META[mode].label} games.
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <MetricTile label="Tactics Accuracy" value={fmtPct(scope.tacticsAccuracy)} valueColor="#81B64C" />
                  <MetricTile label="Missed Wins" value={String(scope.counts.miss)} valueColor="#FF7769" />
                  <MetricTile label="Blunders" value={String(scope.counts.blunder)} valueColor="#E05249" />
                </div>

                <SwingBarChart
                  bars={scope.tacticsSwingBars}
                  title="Biggest Tactical Swing per Game"
                  emptyText="Play a game to track tactical swings."
                  onSelectGame={handleOpenGameById}
                />

                {renderClassificationGrid(scope)}
              </div>
            );
          })()}

          {isTimeControlMode && detailTab === 'strategy' && (() => {
            const scope = activeAgg.analyzedCount > 0 ? activeAgg : allStatsAgg;
            const showingFallback = activeAgg.analyzedCount === 0 && allStatsAgg.analyzedCount > 0;
            return (
              <div className="space-y-4 pt-1">
                {showingFallback && (
                  <div className="text-[12px] text-[#B8B4AE] px-1">
                    Showing all {allStatsAgg.analyzedCount} analyzed games until you record {MODE_META[mode].label} games.
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <MetricTile label="Strategy Accuracy" value={fmtPct(scope.strategyAccuracy)} valueColor="#81B64C" />
                  <MetricTile
                    label="Avg Centipawn Loss"
                    value={scope.avgAcpl !== null ? `${scope.avgAcpl}` : '—'}
                    sub="Lower is sharper"
                  />
                  <MetricTile
                    label="Inaccuracies"
                    value={String(scope.counts.inaccuracy)}
                    valueColor="#F7C631"
                  />
                </div>

                <SwingBarChart
                  bars={scope.strategySwingBars}
                  title="Middlegame Positional Pressure"
                  emptyText="Play a game to track middlegame swings."
                  onSelectGame={handleOpenGameById}
                />

                <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4 space-y-4">
                  <div className="text-[13px] font-bold text-white">Conversion From Middlegame</div>
                  <WdlBar
                    w={scope.midAheadResults.w}
                    d={scope.midAheadResults.d}
                    l={scope.midAheadResults.l}
                    label="When Entering Ahead (+0.4 or better)"
                  />
                  <WdlBar
                    w={scope.midBehindResults.w}
                    d={scope.midBehindResults.d}
                    l={scope.midBehindResults.l}
                    label="When Entering Behind (−0.4 or worse)"
                  />
                </div>
              </div>
            );
          })()}

          {isTimeControlMode && detailTab === 'endgames' && (() => {
            const scope = activeAgg.analyzedCount > 0 ? activeAgg : allStatsAgg;
            const showingFallback = activeAgg.analyzedCount === 0 && allStatsAgg.analyzedCount > 0;
            return (
              <div className="space-y-4 pt-1">
                {showingFallback && (
                  <div className="text-[12px] text-[#B8B4AE] px-1">
                    Showing all {allStatsAgg.analyzedCount} analyzed games until you record {MODE_META[mode].label} games.
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <MetricTile
                    label="Endgame Accuracy"
                    value={fmtPct(scope.endgameAccuracy)}
                    sub={scope.endgameSwingBars.length === 0 ? 'No endgames reached yet' : `${scope.endgameSwingBars.length} endgames`}
                    valueColor={scope.endgameAccuracy === null ? '#8B8987' : '#81B64C'}
                  />
                  <MetricTile
                    label="Endgames Reached"
                    value={String(scope.endgameSwingBars.length)}
                  />
                  <MetricTile
                    label="Games Analyzed"
                    value={String(scope.analyzedCount)}
                  />
                </div>

                <SwingBarChart
                  bars={scope.endgameSwingBars}
                  title="Endgame Conversion Swing"
                  emptyText="None of your filtered games reached an endgame yet."
                  onSelectGame={handleOpenGameById}
                />

                {scope.endgameSwingBars.length > 0 && (
                  <div className="rounded-xl bg-[#33302C] border border-white/[0.06] p-4 space-y-4">
                    <div className="text-[13px] font-bold text-white">Endgame Results</div>
                    <WdlBar
                      w={scope.endAheadResults.w}
                      d={scope.endAheadResults.d}
                      l={scope.endAheadResults.l}
                      label="Entered Ahead (+0.4 or better)"
                    />
                    <WdlBar
                      w={scope.endBehindResults.w}
                      d={scope.endBehindResults.d}
                      l={scope.endBehindResults.l}
                      label="Entered Behind (−0.4 or worse)"
                    />
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Bottom Segmented Perspective Control (All | White | Black) matching frames 0:10–0:20 */}
      {isTimeControlMode && (
        <div className="shrink-0 bg-[#262421] border-t border-white/[0.06] px-4 py-2.5">
          <div className="max-w-[780px] mx-auto grid grid-cols-3 gap-2">
            {(['all', 'white', 'black'] as StatsColorFilter[]).map((c) => {
              const active = colorFilter === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColorFilter(c)}
                  className={`h-10 rounded-lg text-[13.5px] font-extrabold capitalize cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFFFFF] text-[#262421] shadow-sm'
                      : 'bg-[#383531] text-[#DAD7D2] hover:bg-[#45413C]'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mode Picker Bottom Sheet (exact match to frames 0:22, 0:27, 0:30) */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-end justify-center"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-[540px] rounded-t-2xl bg-[#262421] border-t border-white/10 p-3 pb-6 space-y-1 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />
            {(
              [
                { id: 'all' as StatsMode, label: 'All Stats', value: `${history.length} games` },
                { id: 'rapid' as StatsMode, label: 'Rapid', value: String(ratings.rapid) },
                { id: 'daily' as StatsMode, label: 'Daily', value: String(ratings.daily) },
                { id: 'blitz' as StatsMode, label: 'Blitz', value: String(ratings.blitz) },
                { id: 'bullet' as StatsMode, label: 'Bullet', value: String(ratings.bullet) },
                { id: 'puzzles' as StatsMode, label: 'Puzzles', value: String(ratings.puzzle) },
                { id: 'brilliant' as StatsMode, label: 'Brilliant Moves', value: String(allStatsAgg.brilliantCount) },
              ]
            ).map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMode(opt.id);
                    setDetailTab('overview');
                    setPickerOpen(false);
                  }}
                  className={`w-full h-12 px-4 rounded-xl flex items-center justify-between cursor-pointer transition-colors ${
                    active ? 'bg-[#383531] text-white' : 'text-[#DAD7D2] hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="inline-flex items-center gap-3 text-[15px] font-bold">
                    <ModeIcon mode={opt.id} className="w-5 h-5 shrink-0" />
                    <span>{opt.label}</span>
                  </span>
                  <span className="font-mono text-[14px] font-extrabold text-white tabular-nums">
                    {opt.value}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
