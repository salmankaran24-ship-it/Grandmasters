import { STARTING_FEN, parsePgn } from './chessEngine';
import {
  type ReviewBadgeKind,
  type ReviewCounts,
  analyzeGameForReview,
} from './gameReviewEngine';
import { type HistoryEntry, type PlayerRatings } from '../components/HomeDashboard';

export type StatsMode =
  | 'all'
  | 'rapid'
  | 'daily'
  | 'blitz'
  | 'bullet'
  | 'puzzles'
  | 'brilliant';

export type StatsRange = '7D' | '30D' | '90D' | '1Y' | 'ALL';
export type StatsColorFilter = 'all' | 'white' | 'black';
export type StatsDetailTab = 'overview' | 'openings' | 'tactics' | 'strategy' | 'endgames';

export interface RatingPoint {
  dateMs: number;
  label: string;
  rating: number;
  delta?: number;
  opponent?: string;
}

export interface BrilliantHighlight {
  gameId: string;
  opponentName: string;
  opponentElo: number;
  category: string;
  dateLabel: string;
  openingName: string;
  ply: number;
  moveLabel: string;
  san: string;
  badge: ReviewBadgeKind;
  evalLabel: string;
}

export interface CachedGameDigest {
  cacheKey: string;
  gameId: string;
  openingEco: string;
  openingName: string;
  playerColor: 'white' | 'black';
  playerAccuracy: number;
  playerAcpl: number;
  playerGameRating: number;
  playerCounts: ReviewCounts;
  openingAcc: number | null;
  tacticsAcc: number | null;
  strategyAcc: number | null;
  endgameAcc: number | null;
  openingMoves: number;
  tacticsMoves: number;
  strategyMoves: number;
  endgameMoves: number;
  /** Signed centipawn eval from player perspective at end of opening (around ply 12) */
  openingSwingCp: number;
  /** Best positive or worst negative tactical swing in centipawns from player perspective */
  tacticsSwingCp: number;
  /** Net middlegame / strategy swing from player perspective */
  strategySwingCp: number;
  /** Net endgame swing (null if game never reached endgame) */
  endgameSwingCp: number | null;
  enteredEndgame: boolean;
  /** Average eval entering middlegame to check conversion */
  midEntryCp: number;
  /** Average eval entering endgame to check conversion */
  endEntryCp: number | null;
  openingMistakes: number;
  openingBlunders: number;
  highlights: BrilliantHighlight[];
}

export interface OpeningSummary {
  eco: string;
  name: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  avgAccuracy: number | null;
  avgEvalPawns: number;
  mistakes: number;
  blunders: number;
  gameIds: string[];
}

export interface PhaseSwingBar {
  gameId: string;
  label: string;
  opponentName: string;
  valuePawns: number;
  accuracy: number | null;
  result: 'win' | 'loss' | 'draw';
}

export interface AggregatedStats {
  gamesCount: number;
  analyzedCount: number;
  wins: number;
  draws: number;
  losses: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  avgAccuracy: number | null;
  avgAcpl: number | null;
  openingAccuracy: number | null;
  tacticsAccuracy: number | null;
  strategyAccuracy: number | null;
  endgameAccuracy: number | null;
  openingSwingBars: PhaseSwingBar[];
  tacticsSwingBars: PhaseSwingBar[];
  strategySwingBars: PhaseSwingBar[];
  endgameSwingBars: PhaseSwingBar[];
  midAheadResults: { w: number; d: number; l: number };
  midBehindResults: { w: number; d: number; l: number };
  endAheadResults: { w: number; d: number; l: number };
  endBehindResults: { w: number; d: number; l: number };
  counts: ReviewCounts;
  openings: OpeningSummary[];
  highlights: BrilliantHighlight[];
  brilliantCount: number;
  greatCount: number;
}

const DIGEST_CACHE_KEY = 'gm_stats_digest_cache_v1';
const memCache = new Map<string, CachedGameDigest>();
let diskLoaded = false;

function loadDigestCache() {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    const raw = localStorage.getItem(DIGEST_CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, CachedGameDigest>;
    for (const [k, v] of Object.entries(obj)) {
      if (v && v.cacheKey) memCache.set(k, v);
    }
  } catch {
    // ignore corrupted cache
  }
}

function saveDigestCache() {
  try {
    const obj: Record<string, CachedGameDigest> = {};
    const entries = Array.from(memCache.entries()).slice(-80);
    for (const [k, v] of entries) obj[k] = v;
    localStorage.setItem(DIGEST_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore quota issues
  }
}

function makeCacheKey(entry: HistoryEntry): string {
  const pgnLen = entry.pgn?.length ?? 0;
  const pgnTail = entry.pgn ? entry.pgn.slice(-24) : '';
  return `${entry.id}:${pgnLen}:${entry.playerColor ?? 'white'}:${pgnTail}`;
}

export function emptyReviewCounts(): ReviewCounts {
  return {
    brilliant: 0,
    great: 0,
    tricky: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

export function estimatePercentile(rating: number): number {
  // Smooth realistic curve approximating Chess.com player distribution
  const anchors: Array<[number, number]> = [
    [200, 3.2],
    [400, 14.5],
    [600, 31.8],
    [800, 52.4],
    [1000, 74.6],
    [1057, 81.2],
    [1200, 88.9],
    [1400, 94.6],
    [1600, 97.5],
    [1800, 98.9],
    [2000, 99.6],
    [2400, 99.95],
  ];
  if (rating <= anchors[0][0]) return anchors[0][1];
  for (let i = 1; i < anchors.length; i++) {
    const [r1, p1] = anchors[i - 1];
    const [r2, p2] = anchors[i];
    if (rating <= r2) {
      const t = (rating - r1) / (r2 - r1);
      return Number((p1 + t * (p2 - p1)).toFixed(1));
    }
  }
  return 99.9;
}

export interface PlayerProfile {
  playerId: string;
  displayName: string;
  joinedAtMs: number;
}

export interface RatingEvent {
  id: string;
  mode: Exclude<StatsMode, 'all' | 'brilliant'>;
  color: 'white' | 'black' | 'none';
  timestampMs: number;
  ratingAfter: number;
  delta: number;
  opponent?: string;
  result?: 'win' | 'loss' | 'draw';
}

const PROFILE_STORAGE_KEY = 'gm_player_profile_v1';

function generatePlayerId(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `GM-${hex}`;
}

export function loadOrCreatePlayerProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (parsed && typeof parsed.playerId === 'string' && typeof parsed.joinedAtMs === 'number') {
        return {
          playerId: parsed.playerId,
          displayName: parsed.displayName || 'Player',
          joinedAtMs: parsed.joinedAtMs,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const created: PlayerProfile = {
    playerId: generatePlayerId(),
    displayName: 'Player',
    joinedAtMs: Date.now(),
  };
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // ignore quota errors
  }
  return created;
}

export function savePlayerDisplayName(profile: PlayerProfile, displayName: string): PlayerProfile {
  const updated: PlayerProfile = {
    ...profile,
    displayName: displayName.trim() || 'Player',
  };
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return updated;
}

export function ratingEventsStorageKey(playerId: string): string {
  return `gm_rating_events_v1_${playerId}`;
}

export function loadRatingEvents(playerId: string): RatingEvent[] {
  try {
    const raw = localStorage.getItem(ratingEventsStorageKey(playerId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RatingEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveRatingEvents(playerId: string, events: RatingEvent[]): void {
  try {
    localStorage.setItem(ratingEventsStorageKey(playerId), JSON.stringify(events.slice(-1000)));
  } catch {
    // ignore quota errors
  }
}

export function formatShortDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

export function formatFullDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatMonthYear(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatPointLabel(ms: number, spanMs: number): string {
  const d = new Date(ms);
  if (spanMs <= 2 * 86_400_000) {
    return d.toLocaleString('en-US', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  if (spanMs <= 180 * 86_400_000) {
    return formatShortDate(ms);
  }
  return formatMonthYear(ms);
}

function rangeDurationMs(range: StatsRange): number {
  const day = 86_400_000;
  switch (range) {
    case '7D':
      return 7 * day;
    case '30D':
      return 30 * day;
    case '90D':
      return 90 * day;
    case '1Y':
      return 365 * day;
    case 'ALL':
      return 3650 * day;
  }
}

export function getModeDeltaFromEvents(
  events: RatingEvent[],
  mode: Exclude<StatsMode, 'all' | 'brilliant'>,
  range: StatsRange,
  joinedAtMs: number
): { delta: number; count: number } {
  const now = Date.now();
  const minTs =
    range === 'ALL' ? joinedAtMs : Math.max(joinedAtMs, now - rangeDurationMs(range));
  const matching = events
    .filter((e) => e.mode === mode && e.timestampMs >= minTs)
    .sort((a, b) => a.timestampMs - b.timestampMs);
  if (matching.length === 0) return { delta: 0, count: 0 };
  const delta = matching.reduce((acc, e) => acc + e.delta, 0);
  return { delta, count: matching.length };
}

/**
 * Strictly plots ONLY real, timestamped rating events recorded for this player ID.
 * Never fabricates historical dates prior to joinedAtMs and never uses random walks.
 */
export function buildRatingSeries(params: {
  mode: Exclude<StatsMode, 'all' | 'brilliant'>;
  currentRating: number;
  range: StatsRange;
  color: StatsColorFilter;
  joinedAtMs: number;
  events: RatingEvent[];
}): {
  points: RatingPoint[];
  highest: number;
  netDelta: number;
  hasGames: boolean;
  gameCount: number;
  windowStartMs: number;
} {
  const { mode, currentRating, range, color, joinedAtMs, events } = params;
  const now = Math.max(Date.now(), joinedAtMs);
  const windowStartMs =
    range === 'ALL' ? joinedAtMs : Math.max(joinedAtMs, now - rangeDurationMs(range));
  const actualSpanMs = Math.max(60_000, now - windowStartMs);

  const filtered = events
    .filter((e) => {
      if (e.mode !== mode) return false;
      if (e.timestampMs < windowStartMs) return false;
      if (mode !== 'puzzles' && color !== 'all' && e.color !== color) return false;
      return true;
    })
    .sort((a, b) => a.timestampMs - b.timestampMs);

  // If the player has NOT played any games in this mode / color / window yet:
  if (filtered.length === 0) {
    // For White / Black color filter with zero games, show empty state instead of inventing a line
    if (mode !== 'puzzles' && color !== 'all') {
      return {
        points: [],
        highest: currentRating,
        netDelta: 0,
        hasGames: false,
        gameCount: 0,
        windowStartMs,
      };
    }
    // For All / Puzzles, draw a flat honest baseline strictly from joinedAtMs (or window start) to Today
    const points: RatingPoint[] = [
      {
        dateMs: windowStartMs,
        label: formatPointLabel(windowStartMs, actualSpanMs),
        rating: currentRating,
        delta: 0,
      },
      {
        dateMs: now,
        label: formatPointLabel(now, actualSpanMs),
        rating: currentRating,
        delta: 0,
      },
    ];
    return {
      points,
      highest: currentRating,
      netDelta: 0,
      hasGames: false,
      gameCount: 0,
      windowStartMs,
    };
  }

  const first = filtered[0];
  const startingRating = Math.max(100, first.ratingAfter - first.delta);
  const anchorMs = Math.min(first.timestampMs, Math.max(windowStartMs, joinedAtMs));
  const points: RatingPoint[] = [
    {
      dateMs: anchorMs,
      label: formatPointLabel(anchorMs, actualSpanMs),
      rating: startingRating,
      delta: 0,
    },
  ];

  let highest = startingRating;
  for (const ev of filtered) {
    if (ev.ratingAfter > highest) highest = ev.ratingAfter;
    points.push({
      dateMs: ev.timestampMs,
      label: formatPointLabel(ev.timestampMs, actualSpanMs),
      rating: ev.ratingAfter,
      delta: ev.delta,
      opponent: ev.opponent,
    });
  }

  // Carry the latest real rating horizontally to today if the last game was earlier
  const lastEv = filtered[filtered.length - 1];
  if (now - lastEv.timestampMs > 60_000) {
    points.push({
      dateMs: now,
      label: formatPointLabel(now, actualSpanMs),
      rating: lastEv.ratingAfter,
      delta: 0,
    });
  }

  const netDelta = filtered.reduce((acc, e) => acc + e.delta, 0);
  return {
    points,
    highest,
    netDelta,
    hasGames: true,
    gameCount: filtered.length,
    windowStartMs,
  };
}

export function getModeRating(ratings: PlayerRatings, mode: StatsMode): number {
  switch (mode) {
    case 'rapid':
      return ratings.rapid;
    case 'daily':
      return ratings.daily;
    case 'blitz':
      return ratings.blitz;
    case 'bullet':
      return ratings.bullet;
    case 'puzzles':
      return ratings.puzzle;
    default:
      return ratings.rapid;
  }
}

export function filterHistoryByMode(
  history: HistoryEntry[],
  mode: StatsMode,
  color: StatsColorFilter,
  range: StatsRange
): HistoryEntry[] {
  const now = Date.now();
  const minTs = range === 'ALL' ? 0 : now - rangeDurationMs(range);
  return history.filter((h) => {
    if (mode === 'rapid' && h.category !== 'Rapid') return false;
    if (mode === 'daily' && h.category !== 'Classical' && h.category !== 'Daily') return false;
    if (mode === 'blitz' && h.category !== 'Blitz') return false;
    if (mode === 'bullet' && h.category !== 'Bullet') return false;
    if (color !== 'all' && (h.playerColor ?? 'white') !== color) return false;
    if (range !== 'ALL' && h.timestampMs && h.timestampMs < minTs) return false;
    return true;
  });
}

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

/**
 * Runs real Stockfish-style engine analysis for any uncached history games
 * and caches compact digests in memory + localStorage.
 */
export async function analyzeHistoryGames(
  entries: HistoryEntry[],
  userRating: number,
  onProgress?: (done: number, total: number, digests: Map<string, CachedGameDigest>) => void,
  isCancelled?: () => boolean
): Promise<Map<string, CachedGameDigest>> {
  loadDigestCache();
  const result = new Map<string, CachedGameDigest>();
  const playable = entries.filter((e) => Boolean(e.pgn && e.pgn.trim().length > 0));
  let done = 0;

  // Populate already cached items immediately
  const toAnalyze: HistoryEntry[] = [];
  for (const e of playable) {
    const key = makeCacheKey(e);
    const cached = memCache.get(key);
    if (cached) {
      result.set(e.id, cached);
      done++;
    } else {
      toAnalyze.push(e);
    }
  }
  onProgress?.(done, playable.length, new Map(result));

  for (const entry of toAnalyze) {
    if (isCancelled?.()) break;
    const key = makeCacheKey(entry);
    try {
      const parsed = parsePgn(entry.pgn!);
      const moves = parsed.moves ?? [];
      if (moves.length === 0) {
        done++;
        onProgress?.(done, playable.length, new Map(result));
        continue;
      }
      const playerColor = entry.playerColor ?? 'white';
      const baseFen = parsed.headers['FEN'] ?? STARTING_FEN;
      const report = await analyzeGameForReview({
        moves,
        baseFen,
        playerColor,
        whiteBaseRating: playerColor === 'white' ? userRating : entry.opponentElo,
        blackBaseRating: playerColor === 'black' ? userRating : entry.opponentElo,
        winner:
          entry.result === 'draw'
            ? 'draw'
            : entry.result === 'win'
              ? playerColor
              : playerColor === 'white'
                ? 'black'
                : 'white',
        isCancelled,
      });

      if (isCancelled?.()) break;

      const sign = playerColor === 'white' ? 1 : -1;
      const playerChar = playerColor === 'white' ? 'w' : 'b';
      const playerMoves = report.moves.filter((m) => m.color === playerChar);
      const openingPhase = report.phases.find((p) => p.label === 'Opening');
      const tacticsPhase = report.phases.find((p) => p.label === 'Tactics');
      const strategyPhase = report.phases.find((p) => p.label === 'Strategy');
      const endgamePhase = report.phases.find((p) => p.label === 'Endgame');

      const openingSlice = playerMoves.filter((m) => m.moveNumber <= 10);
      const midSlice = playerMoves.filter((m) => m.moveNumber > 10 && m.moveNumber <= 28);
      const openingEndMove = openingSlice[openingSlice.length - 1] ?? playerMoves[0];
      const openingSwingCp = openingEndMove ? Math.max(-700, Math.min(700, openingEndMove.evalAfterCp * sign)) : 0;

      // Biggest tactical swing (positive or negative)
      let tacticsSwingCp = 0;
      for (const m of playerMoves) {
        const delta = (m.evalAfterCp - m.evalBeforeCp) * sign;
        if (Math.abs(delta) > Math.abs(tacticsSwingCp)) {
          tacticsSwingCp = Math.max(-700, Math.min(700, delta));
        }
      }

      const midEntryCp = midSlice[0] ? midSlice[0].evalBeforeCp * sign : openingSwingCp;
      const midLast = midSlice[midSlice.length - 1] ?? openingEndMove;
      const strategySwingCp = midLast ? Math.max(-700, Math.min(700, (midLast.evalAfterCp * sign) - midEntryCp)) : 0;

      const enteredEndgame = Boolean(endgamePhase && (playerColor === 'white' ? endgamePhase.whiteMoves > 0 : endgamePhase.blackMoves > 0));
      const endgameStartMove = enteredEndgame
        ? playerMoves.slice(Math.max(0, playerMoves.length - (playerColor === 'white' ? endgamePhase!.whiteMoves : endgamePhase!.blackMoves)))[0]
        : undefined;
      const endEntryCp = endgameStartMove ? endgameStartMove.evalBeforeCp * sign : null;
      const lastPlayerMove = playerMoves[playerMoves.length - 1];
      const endgameSwingCp =
        enteredEndgame && endEntryCp !== null && lastPlayerMove
          ? Math.max(-700, Math.min(700, lastPlayerMove.evalAfterCp * sign - endEntryCp))
          : null;

      const openingMistakes = openingSlice.filter((m) => m.badge === 'mistake' || m.badge === 'inaccuracy').length;
      const openingBlunders = openingSlice.filter((m) => m.badge === 'blunder').length;

      const highlights: BrilliantHighlight[] = playerMoves
        .filter((m) => m.badge === 'brilliant' || m.badge === 'great')
        .map((m) => ({
          gameId: entry.id,
          opponentName: entry.opponentName,
          opponentElo: entry.opponentElo,
          category: entry.category,
          dateLabel: entry.dateLabel,
          openingName: report.openingName,
          ply: m.ply,
          moveLabel: `${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san}`,
          san: m.san,
          badge: m.badge,
          evalLabel: m.evalLabel,
        }));

      const digest: CachedGameDigest = {
        cacheKey: key,
        gameId: entry.id,
        openingEco: report.openingEco,
        openingName: report.openingName,
        playerColor,
        playerAccuracy: playerColor === 'white' ? report.whiteAccuracy : report.blackAccuracy,
        playerAcpl: playerColor === 'white' ? report.whiteAcpl : report.blackAcpl,
        playerGameRating: playerColor === 'white' ? report.whiteGameRating : report.blackGameRating,
        playerCounts: playerColor === 'white' ? report.whiteCounts : report.blackCounts,
        openingAcc: openingPhase ? (playerColor === 'white' ? openingPhase.whiteAcc : openingPhase.blackAcc) : null,
        tacticsAcc: tacticsPhase ? (playerColor === 'white' ? tacticsPhase.whiteAcc : tacticsPhase.blackAcc) : null,
        strategyAcc: strategyPhase ? (playerColor === 'white' ? strategyPhase.whiteAcc : strategyPhase.blackAcc) : null,
        endgameAcc: endgamePhase ? (playerColor === 'white' ? endgamePhase.whiteAcc : endgamePhase.blackAcc) : null,
        openingMoves: openingPhase ? (playerColor === 'white' ? openingPhase.whiteMoves : openingPhase.blackMoves) : 0,
        tacticsMoves: tacticsPhase ? (playerColor === 'white' ? tacticsPhase.whiteMoves : tacticsPhase.blackMoves) : 0,
        strategyMoves: strategyPhase ? (playerColor === 'white' ? strategyPhase.whiteMoves : strategyPhase.blackMoves) : 0,
        endgameMoves: endgamePhase ? (playerColor === 'white' ? endgamePhase.whiteMoves : endgamePhase.blackMoves) : 0,
        openingSwingCp,
        tacticsSwingCp,
        strategySwingCp,
        endgameSwingCp,
        enteredEndgame,
        midEntryCp,
        endEntryCp,
        openingMistakes,
        openingBlunders,
        highlights,
      };

      memCache.set(key, digest);
      result.set(entry.id, digest);
      saveDigestCache();
    } catch {
      // skip invalid PGNs cleanly
    }

    done++;
    onProgress?.(done, playable.length, new Map(result));
    // Yield briefly so UI remains silky smooth
    await new Promise((r) => setTimeout(r, 12));
  }

  return result;
}

export function aggregateStats(
  filteredHistory: HistoryEntry[],
  digests: Map<string, CachedGameDigest>
): AggregatedStats {
  const gamesCount = filteredHistory.length;
  let wins = 0;
  let draws = 0;
  let losses = 0;
  const counts = emptyReviewCounts();

  const accs: number[] = [];
  const acpls: number[] = [];
  const opAccs: number[] = [];
  const tacAccs: number[] = [];
  const strAccs: number[] = [];
  const endAccs: number[] = [];

  const openingSwingBars: PhaseSwingBar[] = [];
  const tacticsSwingBars: PhaseSwingBar[] = [];
  const strategySwingBars: PhaseSwingBar[] = [];
  const endgameSwingBars: PhaseSwingBar[] = [];

  const midAheadResults = { w: 0, d: 0, l: 0 };
  const midBehindResults = { w: 0, d: 0, l: 0 };
  const endAheadResults = { w: 0, d: 0, l: 0 };
  const endBehindResults = { w: 0, d: 0, l: 0 };

  const openingMap = new Map<
    string,
    {
      eco: string;
      name: string;
      games: number;
      wins: number;
      draws: number;
      losses: number;
      accs: number[];
      evals: number[];
      mistakes: number;
      blunders: number;
      gameIds: string[];
    }
  >();

  const highlights: BrilliantHighlight[] = [];
  let analyzedCount = 0;

  for (const h of filteredHistory) {
    if (h.result === 'win') wins++;
    else if (h.result === 'loss') losses++;
    else draws++;

    const d = digests.get(h.id);
    if (!d) continue;
    analyzedCount++;

    accs.push(d.playerAccuracy);
    acpls.push(d.playerAcpl);
    if (d.openingAcc !== null) opAccs.push(d.openingAcc);
    if (d.tacticsAcc !== null) tacAccs.push(d.tacticsAcc);
    if (d.strategyAcc !== null) strAccs.push(d.strategyAcc);
    if (d.endgameAcc !== null) endAccs.push(d.endgameAcc);

    (Object.keys(counts) as Array<keyof ReviewCounts>).forEach((k) => {
      counts[k] += d.playerCounts[k];
    });

    const shortOpp = h.opponentName.split(' ')[0];
    openingSwingBars.push({
      gameId: h.id,
      label: shortOpp,
      opponentName: h.opponentName,
      valuePawns: Number((d.openingSwingCp / 100).toFixed(2)),
      accuracy: d.openingAcc,
      result: h.result,
    });
    tacticsSwingBars.push({
      gameId: h.id,
      label: shortOpp,
      opponentName: h.opponentName,
      valuePawns: Number((d.tacticsSwingCp / 100).toFixed(2)),
      accuracy: d.tacticsAcc,
      result: h.result,
    });
    strategySwingBars.push({
      gameId: h.id,
      label: shortOpp,
      opponentName: h.opponentName,
      valuePawns: Number((d.strategySwingCp / 100).toFixed(2)),
      accuracy: d.strategyAcc,
      result: h.result,
    });
    if (d.enteredEndgame && d.endgameSwingCp !== null) {
      endgameSwingBars.push({
        gameId: h.id,
        label: shortOpp,
        opponentName: h.opponentName,
        valuePawns: Number((d.endgameSwingCp / 100).toFixed(2)),
        accuracy: d.endgameAcc,
        result: h.result,
      });
    }

    const rKey = h.result === 'win' ? 'w' : h.result === 'loss' ? 'l' : 'd';
    if (d.midEntryCp >= 40) midAheadResults[rKey]++;
    else if (d.midEntryCp <= -40) midBehindResults[rKey]++;

    if (d.enteredEndgame && d.endEntryCp !== null) {
      if (d.endEntryCp >= 40) endAheadResults[rKey]++;
      else if (d.endEntryCp <= -40) endBehindResults[rKey]++;
    }

    const opKey = `${d.openingEco}:${d.openingName}`;
    const existing = openingMap.get(opKey) ?? {
      eco: d.openingEco,
      name: d.openingName,
      games: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      accs: [],
      evals: [],
      mistakes: 0,
      blunders: 0,
      gameIds: [],
    };
    existing.games++;
    if (h.result === 'win') existing.wins++;
    else if (h.result === 'loss') existing.losses++;
    else existing.draws++;
    if (d.openingAcc !== null) existing.accs.push(d.openingAcc);
    existing.evals.push(d.openingSwingCp / 100);
    existing.mistakes += d.openingMistakes;
    existing.blunders += d.openingBlunders;
    existing.gameIds.push(h.id);
    openingMap.set(opKey, existing);

    highlights.push(...d.highlights);
  }

  const openings: OpeningSummary[] = Array.from(openingMap.values())
    .map((o) => ({
      eco: o.eco,
      name: o.name,
      games: o.games,
      wins: o.wins,
      draws: o.draws,
      losses: o.losses,
      winPct: Math.round((o.wins / o.games) * 100),
      drawPct: Math.round((o.draws / o.games) * 100),
      lossPct: Math.round((o.losses / o.games) * 100),
      avgAccuracy: avg(o.accs),
      avgEvalPawns: Number((o.evals.reduce((a, b) => a + b, 0) / o.evals.length).toFixed(2)),
      mistakes: o.mistakes,
      blunders: o.blunders,
      gameIds: o.gameIds,
    }))
    .sort((a, b) => b.games - a.games || (b.avgAccuracy ?? 0) - (a.avgAccuracy ?? 0));

  return {
    gamesCount,
    analyzedCount,
    wins,
    draws,
    losses,
    winPct: gamesCount > 0 ? Math.round((wins / gamesCount) * 100) : 0,
    drawPct: gamesCount > 0 ? Math.round((draws / gamesCount) * 100) : 0,
    lossPct: gamesCount > 0 ? Math.round((losses / gamesCount) * 100) : 0,
    avgAccuracy: avg(accs),
    avgAcpl: acpls.length > 0 ? Math.round(acpls.reduce((a, b) => a + b, 0) / acpls.length) : null,
    openingAccuracy: avg(opAccs),
    tacticsAccuracy: avg(tacAccs),
    strategyAccuracy: avg(strAccs),
    endgameAccuracy: avg(endAccs),
    openingSwingBars: openingSwingBars.reverse().slice(-12),
    tacticsSwingBars: tacticsSwingBars.reverse().slice(-12),
    strategySwingBars: strategySwingBars.reverse().slice(-12),
    endgameSwingBars: endgameSwingBars.reverse().slice(-12),
    midAheadResults,
    midBehindResults,
    endAheadResults,
    endBehindResults,
    counts,
    openings,
    highlights,
    brilliantCount: counts.brilliant,
    greatCount: counts.great,
  };
}
