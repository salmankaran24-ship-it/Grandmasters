import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ChessMove,
  type PieceType,
  STARTING_FEN,
  findKing,
  parsePgn,
} from './engine/chessEngine';
import {
  analyzeMultiPv,
  cpToWdl,
  formatEvalScore,
  isBotColor,
  pickBotMove,
} from './engine/aiEngine';
import {
  type GameState,
  type MultiPvArrow,
  type Side,
  buildPgnExport,
  clearPreMove,
  createInitialGameState,
  flipBoardOrientation,
  onMoveResolved,
  queuePreMove,
  resolveMoveTransition,
  scrubToPly,
  setManualOutcome,
  sideToColor,
  tickGameClock,
  updateEvalState,
} from './engine/gameState';
import {
  applyAudioSettings,
  playMoveAudio,
  playSound,
  warmUpAudioEngine,
} from './engine/soundEngine';
import {
  ARROW_COLORS,
  BOARD_PALETTES,
  THEME_PALETTES,
  type AppThemeMode,
  type BoardPaletteId,
} from './theme/designTokens';
import {
  BOT_ROSTER,
  DEFAULT_ADAPTIVE_PROFILE,
  type AdaptiveProfile,
  type ChessBot,
  botTypingDelayMs,
  pickDialogueLine,
} from './data/bots';
import { TIME_CONTROL_PRESETS, type TimeControlPreset, formatClockMs } from './engine/clock';
import { ChessBoard, type BoardArrow } from './components/ChessBoard';
import { BotAvatar } from './components/BotAvatar';
import { HorizontalWdlEvalBar, VerticalWdlEvalBar } from './components/EvalBars';
import { GameReviewModal } from './components/GameReviewModal';
import { MoveRibbonScrubber } from './components/MoveRibbonScrubber';
import { BlueprintSpecsDrawer } from './components/BlueprintSpecsDrawer';
import { TimeControlModal } from './components/TimeControlModal';
import {
  HomeDashboard,
  type HistoryEntry,
  type PlayerRatings,
} from './components/HomeDashboard';
import {
  MoreMenuView,
  WatchView,
  type FeaturedWatchGame,
} from './components/WatchAndMoreViews';
import { PuzzleLadderView } from './components/PuzzleLadderView';
import { LearnHub } from './components/learn/LearnHub';
import { BotModuleProvider } from './context/BotModuleContext';
import { PlayBotsModule } from './components/bots/PlayBotsModule';
import { AnalysisView } from './components/AnalysisView';
import { StatsView } from './components/StatsView';
import { PlayFriendView, type OnlineRoomInfo } from './components/PlayFriendView';
import { FriendsHubModal } from './components/FriendsHubModal';
import { ProfileView } from './components/ProfileView';
import {
  type ExtendedProfile,
  loadExtendedProfile,
  saveExtendedProfile,
  loadUserActivityPosts,
  saveUserActivityPosts,
} from './engine/profileEngine';
import { useFirebase } from './context/FirebaseContext';
import {
  loadCloudUserBundle,
  saveCloudGame,
  saveCloudPost,
  saveCloudRatingEvent,
  upsertCloudPrivateInfo,
  upsertCloudProfile,
} from './lib/firebase';
import { PlayInPersonView, type InPersonConfig } from './components/PlayInPersonView';
import { LiveMatchView } from './components/LiveMatchView';
import {
  type PlayerProfile,
  type RatingEvent,
  type StatsMode,
  loadOrCreatePlayerProfile,
  loadRatingEvents,
  savePlayerDisplayName,
  saveRatingEvents,
} from './engine/statsEngine';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Flame,
  Flag,
  FlipVertical2,
  Handshake,
  Lightbulb,
  List,
  MessageSquare,
  MoreVertical,
  Send,
  Settings,
  Share2,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';

type TopTab = 'home' | 'puzzles' | 'learn' | 'watch' | 'more';
type ActiveScreen = 'tab' | 'game' | 'bots' | 'analysis';
type EvalBarMode = 'vertical' | 'horizontal' | 'both' | 'off';

interface ChatMessage {
  id: number;
  sender: 'opponent' | 'user';
  text: string;
  time: string;
}

interface UiPrefs {
  themeMode: AppThemeMode;
  boardPalette: BoardPaletteId;
  pieceSet: 'neo' | 'classic';
  evalBarMode: EvalBarMode;
  showMultiPvArrows: boolean;
  soundEnabled: boolean;
  foleyVolume: number;
  alertVolume: number;
  hapticsEnabled: boolean;
  showCoords: boolean;
}

const PREFS_KEY = 'gm_shell_prefs_v3';
const HISTORY_KEY = 'gm_game_history_v1';
const RATINGS_KEY = 'gm_player_ratings_v1';
const STREAK_KEY = 'gm_streak_v1';

const DEFAULT_PREFS: UiPrefs = {
  themeMode: 'dark',
  boardPalette: 'green',
  pieceSet: 'neo',
  evalBarMode: 'vertical',
  showMultiPvArrows: false,
  soundEnabled: true,
  foleyVolume: 0.85,
  alertVolume: 0.72,
  hapticsEnabled: true,
  showCoords: true,
};

const DEFAULT_RATINGS: PlayerRatings = {
  rapid: 1057,
  daily: 995,
  blitz: 638,
  bullet: 582,
  puzzle: 1480,
};

const SEED_HISTORY: HistoryEntry[] = [
  {
    id: 'seed-1',
    opponentName: 'Elena Novak',
    opponentElo: 1550,
    flag: 'PL',
    category: 'Blitz',
    result: 'win',
    dateLabel: 'Today',
    playerColor: 'white',
    resultReason: 'Resignation',
    pgn: '[Event "Blitz Match"]\n[White "You"]\n[Black "Elena Novak"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O 12. Rfe1 c6 13. a4 Qb6 14. a5 Qxb3 15. Nxb3 Nf5 16. Bxd5 cxd5 17. Re5 Be6 18. Nc5 1-0',
  },
  {
    id: 'seed-2',
    opponentName: 'Tariq Hassan',
    opponentElo: 1280,
    flag: 'EG',
    category: 'Rapid',
    result: 'loss',
    dateLabel: 'Yesterday',
    playerColor: 'white',
    resultReason: 'Resignation',
    pgn: '[Event "Rapid Match"]\n[White "You"]\n[Black "Tariq Hassan"]\n[Result "0-1"]\n\n1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5 e6 7. f4 Qb6 8. Qd2 Qxb2 9. Rb1 Qa3 10. e5 dxe5 11. fxe5 Nfd7 12. Ne4 Qxa2 13. Rd1 Qd5 14. Qe3 Qxe5 15. Be2 Bc5 16. O-O O-O 0-1',
  },
  {
    id: 'seed-3',
    opponentName: 'Mira Chen',
    opponentElo: 720,
    flag: 'CA',
    category: 'Blitz',
    result: 'win',
    dateLabel: '2 days ago',
    playerColor: 'white',
    resultReason: 'Checkmate',
    pgn: '[Event "Blitz Match"]\n[White "You"]\n[Black "Mira Chen"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
  },
];

const PIECE_UNICODE: Record<PieceType, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

const BOT_FLAGS: Record<string, string> = {
  'pip-club': 'ES',
  'mira-novice': 'CA',
  'tariq-attacker': 'EG',
  'elena-strategist': 'PL',
  'soren-grinder': 'SE',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function nowTimeLabel(): string {
  const d = new Date();
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export default function App() {
  const { authReady, user } = useFirebase();
  const [activeTab, setActiveTab] = useState<TopTab>('home');
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('tab');

  const [prefs, setPrefs] = useState<UiPrefs>(() => ({
    ...DEFAULT_PREFS,
    ...loadJson<Partial<UiPrefs>>(PREFS_KEY, {}),
  }));
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile>(() => loadOrCreatePlayerProfile());
  const [ratingEvents, setRatingEvents] = useState<RatingEvent[]>(() =>
    loadRatingEvents(loadOrCreatePlayerProfile().playerId)
  );
  const [ratings, setRatings] = useState<PlayerRatings>(() => loadJson(RATINGS_KEY, DEFAULT_RATINGS));
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadJson(HISTORY_KEY, SEED_HISTORY));
  const [streak, setStreak] = useState<number>(() => loadJson(STREAK_KEY, 4));
  const [adaptiveProfile, setAdaptiveProfile] = useState<AdaptiveProfile>(DEFAULT_ADAPTIVE_PROFILE);

  const [selectedBot, setSelectedBot] = useState<ChessBot>(BOT_ROSTER[3]);
  const [selectedPreset, setSelectedPreset] = useState<TimeControlPreset>(
    TIME_CONTROL_PRESETS.find((t) => t.id === 'blitz-5-3') ?? TIME_CONTROL_PRESETS[6]
  );
  const [coachMode, setCoachMode] = useState(false);
  const [botsLaunchOpts, setBotsLaunchOpts] = useState<{
    botId?: string;
    mode?: 'challenge' | 'friendly' | 'assisted' | 'custom';
  }>({});

  // Live Game State Machine
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialGameState({
      fen: STARTING_FEN,
      baseSeconds: 300,
      incrementSeconds: 3,
      timeControlLabel: 'Blitz 5+3',
      playerColor: 'white',
    })
  );

  // Analysis seed (for Watch replays, Game Review, or Analysis Board)
  const [analysisSeed, setAnalysisSeed] = useState<{ fen: string; moves: ChessMove[] }>({
    fen: STARTING_FEN,
    moves: [],
  });

  // Modals & Drawers
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [specsOpen, setSpecsOpen] = useState(false);
  const [yearRecapOpen, setYearRecapOpen] = useState(false);
  const [ratingsOpen, setRatingsOpen] = useState(false);
  const [statsInitialMode, setStatsInitialMode] = useState<StatsMode>('all');
  const [playFriendOpen, setPlayFriendOpen] = useState(false);
  const [playFriendSubView, setPlayFriendSubView] = useState<'menu' | 'challenge' | 'qr'>('menu');
  const [friendsHubOpen, setFriendsHubOpen] = useState(false);
  const [pendingFriendsCount, setPendingFriendsCount] = useState(0);
  const [friendsCount, setFriendsCount] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [extProfile, setExtProfile] = useState<ExtendedProfile>(() =>
    loadExtendedProfile(loadOrCreatePlayerProfile())
  );
  const [playInPersonOpen, setPlayInPersonOpen] = useState(false);
  const [liveMatch, setLiveMatch] = useState<
    | { mode: 'online'; room: OnlineRoomInfo; myColor: 'white' | 'black' }
    | { mode: 'in-person'; config: InPersonConfig }
    | null
  >(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [gameMenuOpen, setGameMenuOpen] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<'notation' | 'chat'>('notation');
  const [resignArmed, setResignArmed] = useState(false);
  const [gameOverDismissed, setGameOverDismissed] = useState(false);
  const [historyReview, setHistoryReview] = useState<{
    entry: HistoryEntry;
    moves: ChessMove[];
    baseFen: string;
  } | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [hintMove, setHintMove] = useState<{ from: number; to: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lastAnnouncement, setLastAnnouncement] = useState('');

  // Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    { id: 1, sender: 'opponent', text: pickDialogueLine(BOT_ROSTER[3], 'gameStart'), time: nowTimeLabel() },
  ]);
  const [unreadChat, setUnreadChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const chatSeqRef = useRef(2);
  const lowTimeWarnedRef = useRef<{ white: boolean; black: boolean }>({ white: false, black: false });
  const recordedGameRef = useRef(false);
  const clockAnchorRef = useRef<number>(performance.now());
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const botsBackActionRef = useRef<(() => void) | null>(null);
  const handleRegisterBotsBack = useCallback((fn: (() => void) | null) => {
    botsBackActionRef.current = fn;
  }, []);

  const palette = THEME_PALETTES[prefs.themeMode];
  const isLiveTip = gameState.currentPly === gameState.moves.length;
  const isPlaying = gameState.status === 'playing';
  const showGameOverModal =
    activeScreen === 'game' &&
    !isPlaying &&
    gameState.status !== 'idle' &&
    gameState.status !== 'loading' &&
    !gameOverDismissed;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      localStorage.setItem(RATINGS_KEY, JSON.stringify(ratings));
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 40)));
      localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
    } catch {
      // ignore storage quota errors
    }
    document.documentElement.classList.toggle('dark', prefs.themeMode === 'dark');
    applyAudioSettings({
      muted: !prefs.soundEnabled,
      foleyVolume: prefs.foleyVolume,
      alertVolume: prefs.alertVolume,
    });
  }, [prefs, ratings, history, streak]);

  useEffect(() => {
    const unlock = () => warmUpAudioEngine();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  // Register real player profile with server & keep online presence warm
  useEffect(() => {
    const register = () => {
      fetch('/api/players/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: playerProfile.playerId,
          displayName: playerProfile.displayName,
          rating: ratings.rapid,
        }),
      }).catch(() => {});
    };
    register();
    const id = window.setInterval(register, 30_000);
    return () => window.clearInterval(id);
  }, [playerProfile.playerId, playerProfile.displayName, ratings.rapid]);

  // Poll pending friend requests & incoming challenges for top-right Friends badge
  useEffect(() => {
    let active = true;
    const poll = () => {
      fetch(`/api/social/state?playerId=${encodeURIComponent(playerProfile.playerId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data) return;
          const reqs = Array.isArray(data.incomingRequests) ? data.incomingRequests.length : 0;
          const chs = Array.isArray(data.incomingChallenges) ? data.incomingChallenges.length : 0;
          const fList = Array.isArray(data.friends) ? data.friends.length : 0;
          setPendingFriendsCount(reqs + chs);
          setFriendsCount(fList);
        })
        .catch(() => {});
    };
    poll();
    const id = window.setInterval(poll, 8_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [playerProfile.playerId]);

  // Cloud Sync: hydrate from Firestore on Google sign-in, or seed once on first sign-in
  const syncedUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authReady || !user) {
      syncedUidRef.current = null;
      return;
    }
    if (syncedUidRef.current === user.uid) return;
    syncedUidRef.current = user.uid;

    const uid = user.uid;
    let cancelled = false;
    loadCloudUserBundle(uid)
      .then(async (bundle) => {
        if (cancelled) return;
        if (bundle.exists && bundle.profile) {
          const mergedExt: ExtendedProfile = {
            ...extProfile,
            ...bundle.profile,
            displayName: bundle.profile.displayName || playerProfile.displayName,
            privacy: bundle.privacy ?? extProfile.privacy,
          };
          setExtProfile(mergedExt);
          saveExtendedProfile(mergedExt);
          if (bundle.profile.displayName && bundle.profile.displayName !== playerProfile.displayName) {
            setPlayerProfile((prev) => savePlayerDisplayName(prev, bundle.profile!.displayName!));
          }
          if (bundle.ratings) setRatings(bundle.ratings);
          if (typeof bundle.streak === 'number') setStreak(bundle.streak);
          if (bundle.games.length > 0) setHistory(bundle.games);
          if (bundle.ratingEvents.length > 0) {
            setRatingEvents(bundle.ratingEvents);
            saveRatingEvents(mergedExt.playerId, bundle.ratingEvents);
          }
          if (bundle.posts.length > 0) {
            saveUserActivityPosts(mergedExt.playerId, bundle.posts);
          }
        } else {
          await upsertCloudProfile({
            uid,
            profile: { ...extProfile, displayName: playerProfile.displayName },
            ratings,
            streak,
            photoUrl: user.photoURL,
          });
          await upsertCloudPrivateInfo({
            uid,
            email: user.email || '',
            privacy: extProfile.privacy,
          });
          for (const g of history.slice(0, 10)) {
            await saveCloudGame(uid, g);
          }
          for (const ev of ratingEvents.slice(-20)) {
            await saveCloudRatingEvent(uid, ev);
          }
          const localPosts = loadUserActivityPosts(playerProfile.playerId);
          for (const p of localPosts.slice(0, 10)) {
            await saveCloudPost(uid, p);
          }
        }
      })
      .catch(() => {
        // Structured error already logged by handleFirestoreError
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  // Auto-handle ?challenge=CODE or ?addFriend=GM-XXXX deep links once on load
  const inviteHandledRef = useRef(false);
  useEffect(() => {
    if (inviteHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const challengeCode = params.get('challenge')?.trim();
    const addFriendId = params.get('addFriend')?.trim();
    if (!challengeCode && !addFriendId) return;
    inviteHandledRef.current = true;

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    fetch('/api/players/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: playerProfile.playerId,
        displayName: playerProfile.displayName,
        rating: ratings.rapid,
      }),
    })
      .catch(() => {})
      .finally(async () => {
        if (challengeCode) {
          try {
            const res = await fetch('/api/rooms/join', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                codeOrRoomId: challengeCode,
                playerId: playerProfile.playerId,
                displayName: playerProfile.displayName,
                rating: ratings.rapid,
              }),
            });
            const data = await res.json();
            if (res.ok && data?.room) {
              setLiveMatch({
                mode: 'online',
                room: data.room as OnlineRoomInfo,
                myColor: data.myColor === 'black' ? 'black' : 'white',
              });
              showToast('Joined friend challenge!');
              return;
            }
            showToast(data?.error || 'Could not join challenge link.');
          } catch {
            showToast('Could not join challenge link.');
          }
          setPlayFriendSubView('menu');
          setPlayFriendOpen(true);
        } else if (addFriendId && addFriendId !== playerProfile.playerId) {
          try {
            const res = await fetch('/api/friends/request', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                fromId: playerProfile.playerId,
                toId: addFriendId,
              }),
            });
            const data = await res.json();
            showToast(res.ok ? (data?.status === 'friends' ? 'You are now friends!' : 'Friend request sent!') : data?.error || 'Could not send request.');
          } catch {
            showToast('Could not send friend request.');
          }
          setPlayFriendSubView('menu');
          setPlayFriendOpen(true);
        }
      });
  }, [playerProfile.playerId, playerProfile.displayName, ratings.rapid, showToast]);

  const recordFinishedGame = useCallback(
    (gs: GameState) => {
      if (recordedGameRef.current || gs.status === 'playing' || gs.status === 'aborted') return;
      recordedGameRef.current = true;
      const result: 'win' | 'loss' | 'draw' =
        gs.result?.winner === 'draw'
          ? 'draw'
          : gs.result?.winner === gs.playerColor
            ? 'win'
            : 'loss';

      const catKey =
        selectedPreset.category === 'Bullet'
          ? 'bullet'
          : selectedPreset.category === 'Blitz'
            ? 'blitz'
            : selectedPreset.category === 'Rapid'
              ? 'rapid'
              : 'daily';

      const delta = gs.result?.ratingDelta ?? 0;
      const nowMs = Date.now();
      const newRating = Math.max(100, ratings[catKey] + delta);
      setRatings((prev) => ({
        ...prev,
        [catKey]: Math.max(100, prev[catKey] + delta),
      }));
      const ev: RatingEvent = {
        id: `re-${nowMs}`,
        mode: catKey,
        color: gs.playerColor,
        timestampMs: nowMs,
        ratingAfter: newRating,
        delta,
        opponent: selectedBot.name,
        result,
      };
      setRatingEvents((prevEvs) => {
        const next = [...prevEvs, ev];
        saveRatingEvents(playerProfile.playerId, next);
        return next;
      });
      if (result === 'win') setStreak((s) => s + 1);
      else if (result === 'loss') setStreak(0);

      const whiteName = gs.playerColor === 'white' ? 'You' : selectedBot.name;
      const blackName = gs.playerColor === 'black' ? 'You' : selectedBot.name;
      const pgn = buildPgnExport(gs, whiteName, blackName);

      const newEntry: HistoryEntry = {
        id: `g-${nowMs}`,
        opponentName: selectedBot.name,
        opponentElo: selectedBot.elo,
        flag: BOT_FLAGS[selectedBot.id] ?? 'INT',
        category: selectedPreset.category === 'Custom' ? 'Rapid' : selectedPreset.category,
        result,
        dateLabel: 'Just now',
        pgn,
        playerColor: gs.playerColor,
        resultReason: gs.result?.reason,
        timestampMs: nowMs,
        ratingDelta: delta,
      };
      setHistory((prev) => [newEntry, ...prev]);

      if (user?.uid) {
        const nextRatings = { ...ratings, [catKey]: newRating };
        const nextStreak = result === 'win' ? streak + 1 : result === 'loss' ? 0 : streak;
        saveCloudGame(user.uid, newEntry).catch(() => {});
        saveCloudRatingEvent(user.uid, ev).catch(() => {});
        upsertCloudProfile({
          uid: user.uid,
          profile: { ...extProfile, displayName: playerProfile.displayName },
          ratings: nextRatings,
          streak: nextStreak,
          photoUrl: user.photoURL,
        }).catch(() => {});
      }
    },
    [selectedBot, selectedPreset.category, playerProfile.playerId, playerProfile.displayName, ratings, streak, extProfile, user]
  );

  const pushOpponentChat = useCallback(
    (text: string) => {
      setChatMessages((prev) => [
        ...prev,
        { id: chatSeqRef.current++, sender: 'opponent', text, time: nowTimeLabel() },
      ]);
      if (!chatOpen) setUnreadChat(true);
    },
    [chatOpen]
  );

  const startLiveGame = useCallback(
    (opts?: { bot?: ChessBot; coachMode?: boolean; preset?: TimeControlPreset; playerSide?: Side; fen?: string }) => {
      const bot = opts?.bot ?? selectedBot;
      const tc = opts?.preset ?? selectedPreset;
      const side = opts?.playerSide ?? 'white';
      const isCoach = Boolean(opts?.coachMode);
      const fen = opts?.fen ?? STARTING_FEN;

      setSelectedBot(bot);
      setSelectedPreset(tc);
      setCoachMode(isCoach);
      if (isCoach) {
        setPrefs((p) => ({ ...p, showMultiPvArrows: true, evalBarMode: 'vertical' }));
      }
      setGameState(
        createInitialGameState({
          fen,
          baseSeconds: tc.baseSeconds,
          incrementSeconds: tc.incrementSeconds,
          timeControlLabel: `${tc.category} ${tc.label}`,
          playerColor: side,
          status: 'playing',
        })
      );
      setActiveScreen('game');
      setGameOverDismissed(false);
      setIsAutoPlaying(false);
      setHintMove(null);
      setResignArmed(false);
      setOptionsOpen(false);
      setLeaveConfirmOpen(false);
      recordedGameRef.current = false;
      lowTimeWarnedRef.current = { white: false, black: false };
      clockAnchorRef.current = performance.now();
      setChatMessages([
        {
          id: chatSeqRef.current++,
          sender: 'opponent',
          text: isCoach
            ? 'Coach mode active — Multi-PV arrows and hints are ready whenever you need them.'
            : pickDialogueLine(bot, 'gameStart'),
          time: nowTimeLabel(),
        },
      ]);
      setUnreadChat(false);
    },
    [selectedBot, selectedPreset]
  );

  const commitResolvedMove = useCallback(
    (move: ChessMove) => {
      const cur = gameStateRef.current;
      if (cur.status !== 'playing') return;
      const { nextState, record, soundEvent, hapticEvent } = resolveMoveTransition(cur, move);

      setHintMove(null);
      setResignArmed(false);
      clockAnchorRef.current = performance.now();

      onMoveResolved(
        {
          nextState,
          move: record,
          soundEvent,
          hapticEvent,
          hapticsEnabled: prefs.hapticsEnabled,
          fileIndex: move.to % 8,
        },
        (committed, rec) => {
          setGameState(committed);
          setLastAnnouncement(
            `${cur.turn === 'white' ? 'White' : 'Black'} plays ${rec.san}${
              rec.flags.checkmate ? ', checkmate' : rec.flags.check ? ', check' : ''
            }`
          );
          if (committed.status !== 'playing') recordFinishedGame(committed);
        }
      );

      if (record.flags.checkmate) {
        pushOpponentChat(pickDialogueLine(selectedBot, 'gameEnd'));
      } else if (record.flags.check) {
        pushOpponentChat(pickDialogueLine(selectedBot, 'check'));
      } else if (record.flags.capture && Math.random() < 0.45) {
        pushOpponentChat(pickDialogueLine(selectedBot, 'capture'));
      }
    },
    [prefs.hapticsEnabled, selectedBot, pushOpponentChat, recordFinishedGame]
  );

  // Asynchronous Multi-PV / WDL eval when inside live game
  useEffect(() => {
    if (activeScreen !== 'game') return;
    const pos = gameState.position;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const result = analyzeMultiPv(pos, 2, 2);
      if (cancelled) return;
      const topLine = result.lines[0];
      const topScoreCp = topLine?.scoreCp ?? 0;
      const topMateIn = topLine?.mateIn ?? null;
      const wdlObj = result.wdl ?? cpToWdl(topScoreCp);
      const arrows: MultiPvArrow[] = result.lines.slice(0, 2).map((line, idx) => ({
        from: line.move.from,
        to: line.move.to,
        rank: idx + 1,
        color: idx === 0 ? ARROW_COLORS.best : ARROW_COLORS.altLine,
        evalBadge: formatEvalScore(line.scoreCp, line.mateIn),
      }));
      setGameState((prev) =>
        prev.fen !== gameState.fen
          ? prev
          : updateEvalState(prev, {
              scoreCp: topScoreCp,
              mateIn: topMateIn,
              wdl: [wdlObj.win, wdlObj.draw, wdlObj.loss],
              multiPvArrows: arrows,
              isComputing: false,
            })
      );
    }, 65);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeScreen, gameState.fen, gameState.position]);

  // Monotonic clock tick (<20s low-time warning)
  useEffect(() => {
    if (activeScreen !== 'game' || gameState.status !== 'playing' || !gameState.clocks.activeSide) return;
    clockAnchorRef.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, now - clockAnchorRef.current);
      clockAnchorRef.current = now;

      setGameState((prev) => {
        const next = tickGameClock(prev, delta);
        if (next.clocks.isLowTimeWhite && !lowTimeWarnedRef.current.white && prev.clocks.activeSide === 'white') {
          lowTimeWarnedRef.current.white = true;
          playSound('lowtime');
        }
        if (next.clocks.isLowTimeBlack && !lowTimeWarnedRef.current.black && prev.clocks.activeSide === 'black') {
          lowTimeWarnedRef.current.black = true;
          playSound('lowtime');
        }
        if (prev.status === 'playing' && next.status !== 'playing') {
          playSound(
            next.result?.winner === 'draw'
              ? 'draw'
              : next.result?.winner === next.playerColor
                ? 'victory'
                : 'defeat'
          );
          recordFinishedGame(next);
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [activeScreen, gameState.status, gameState.clocks.activeSide, recordFinishedGame]);

  // Execute pre-move automatically
  useEffect(() => {
    if (activeScreen !== 'game' || !gameState.preMoveQueue || gameState.status !== 'playing' || gameState.turn !== gameState.playerColor) return;
    const queued = gameState.preMoveQueue;
    const hit = gameState.legalMoves.find((m) => m.from === queued.from && m.to === queued.to);
    setGameState((prev) => clearPreMove(prev));
    if (hit) window.setTimeout(() => commitResolvedMove(hit), 75);
  }, [activeScreen, gameState.turn, gameState.playerColor, gameState.preMoveQueue, gameState.status, gameState.legalMoves, commitResolvedMove]);

  // Bot turn response
  useEffect(() => {
    if (activeScreen !== 'game' || gameState.status !== 'playing' || !isLiveTip) return;
    const liveTurn = sideToColor(gameState.turn);
    const userColor = sideToColor(gameState.playerColor);
    if (!isBotColor(liveTurn, userColor)) return;

    const timer = window.setTimeout(() => {
      const livePos = gameStateRef.current.positions[gameStateRef.current.positions.length - 1];
      const botMove = pickBotMove(livePos, selectedBot.elo, selectedBot.archetype, selectedBot.blunderProbability, 0);
      if (botMove) commitResolvedMove(botMove);
    }, botTypingDelayMs(selectedBot.elo));

    return () => window.clearTimeout(timer);
  }, [activeScreen, gameState.status, gameState.turn, gameState.playerColor, isLiveTip, selectedBot, commitResolvedMove]);

  // Auto-replay scrubber loop
  useEffect(() => {
    if (!isAutoPlaying) return;
    if (gameState.currentPly >= gameState.moves.length) {
      setIsAutoPlaying(false);
      return;
    }
    const id = window.setInterval(() => {
      const prev = gameStateRef.current;
      if (prev.currentPly >= prev.moves.length) {
        setIsAutoPlaying(false);
        return;
      }
      playMoveAudio(prev.moves[prev.currentPly], { playerColor: prev.playerColor });
      setGameState((cur) => scrubToPly(cur, cur.currentPly + 1));
    }, 650);
    return () => window.clearInterval(id);
  }, [isAutoPlaying, gameState.currentPly, gameState.moves.length]);

  const handleScrub = useCallback((ply: number) => {
    setIsAutoPlaying(false);
    setHintMove(null);
    const prev = gameStateRef.current;
    const clamped = Math.max(0, Math.min(prev.moves.length, ply));
    if (clamped !== prev.currentPly) {
      if (clamped > 0) playMoveAudio(prev.moves[clamped - 1], { playerColor: prev.playerColor });
      else playSound('move-opponent');
    }
    setGameState((cur) => scrubToPly(cur, clamped));
  }, []);

  const handleHint = () => {
    if (!gameState.eval.multiPvArrows[0]) return;
    const best = gameState.eval.multiPvArrows[0];
    setHintMove({ from: best.from, to: best.to });
    playSound('grab', { fileIndex: best.to % 8 });
  };

  const handleSharePgn = async () => {
    const whiteName = gameState.playerColor === 'white' ? 'You' : selectedBot.name;
    const blackName = gameState.playerColor === 'black' ? 'You' : selectedBot.name;
    const pgn = buildPgnExport(gameState, whiteName, blackName);
    try {
      await navigator.clipboard.writeText(pgn);
      showToast('PGN copied to clipboard');
    } catch {
      showToast('PGN ready');
    }
  };

  const openPgnInAnalysis = (pgn?: string) => {
    if (pgn) {
      const parsed = parsePgn(pgn);
      setAnalysisSeed({ fen: parsed.headers['FEN'] ?? STARTING_FEN, moves: parsed.moves ?? [] });
    } else {
      setAnalysisSeed({ fen: STARTING_FEN, moves: [] });
    }
    setActiveScreen('analysis');
  };

  const openHistoryInReview = (entry: HistoryEntry) => {
    const seedMatch = SEED_HISTORY.find((s) => s.id === entry.id);
    const pgn = entry.pgn || seedMatch?.pgn;
    if (!pgn) {
      showToast('No move list saved for this game');
      return;
    }
    const parsed = parsePgn(pgn);
    if (!parsed.moves || parsed.moves.length === 0) {
      showToast('Could not load moves for Game Review');
      return;
    }
    setHistoryReview({
      entry: {
        ...entry,
        playerColor: entry.playerColor ?? seedMatch?.playerColor ?? 'white',
        resultReason: entry.resultReason ?? seedMatch?.resultReason,
      },
      moves: parsed.moves,
      baseFen: parsed.headers['FEN'] ?? STARTING_FEN,
    });
  };

  const boardArrows = useMemo<BoardArrow[]>(() => {
    const list: BoardArrow[] = [];
    if (prefs.showMultiPvArrows || coachMode) {
      for (const a of gameState.eval.multiPvArrows) {
        list.push({
          from: a.from,
          to: a.to,
          color: a.color,
          opacity: a.rank === 1 ? 0.85 : 0.72,
          evalBadge: a.evalBadge,
        });
      }
    }
    if (hintMove) {
      list.push({ from: hintMove.from, to: hintMove.to, color: ARROW_COLORS.best, opacity: 0.92 });
    }
    return list;
  }, [prefs.showMultiPvArrows, coachMode, gameState.eval.multiPvArrows, hintMove]);

  const liveBoardBadges = useMemo<
    Array<{ sq: number; kind: 'winner' | 'resign' | 'checkmate' | 'draw' }>
  >(() => {
    if (
      gameState.status === 'playing' ||
      gameState.status === 'loading' ||
      gameState.status === 'aborted' ||
      !gameState.result
    ) {
      return [];
    }
    const wKing = findKing(gameState.position, 'w');
    const bKing = findKing(gameState.position, 'b');
    const isLossFlag = gameState.status === 'resigned' || gameState.status === 'timeout';
    const loserKind: 'resign' | 'checkmate' = isLossFlag ? 'resign' : 'checkmate';
    const list: Array<{ sq: number; kind: 'winner' | 'resign' | 'checkmate' | 'draw' }> = [];
    if (gameState.result.winner === 'white') {
      if (wKing >= 0) list.push({ sq: wKing, kind: 'winner' });
      if (bKing >= 0) list.push({ sq: bKing, kind: loserKind });
    } else if (gameState.result.winner === 'black') {
      if (bKing >= 0) list.push({ sq: bKing, kind: 'winner' });
      if (wKing >= 0) list.push({ sq: wKing, kind: loserKind });
    } else if (gameState.result.winner === 'draw') {
      if (wKing >= 0) list.push({ sq: wKing, kind: 'draw' });
      if (bKing >= 0) list.push({ sq: bKing, kind: 'draw' });
    }
    return list;
  }, [gameState.status, gameState.result, gameState.position]);

  const flipped = gameState.orientation === 'black';
  const topSide: Side = flipped ? 'white' : 'black';
  const bottomSide: Side = flipped ? 'black' : 'white';
  const canAbort = isPlaying && gameState.moves.length < 2;
  const userWon = gameState.result?.winner === gameState.playerColor;

  const userDisplayRating =
    selectedPreset.category === 'Bullet'
      ? ratings.bullet
      : selectedPreset.category === 'Blitz'
        ? ratings.blitz
        : selectedPreset.category === 'Rapid'
          ? ratings.rapid
          : ratings.daily;

  const renderPlayerHeader = (side: Side) => {
    const isUser = side === gameState.playerColor;
    const clockMs = side === 'white' ? gameState.clocks.whiteMs : gameState.clocks.blackMs;
    const isActive = gameState.status === 'playing' && gameState.clocks.activeSide === side;
    const isLow = side === 'white' ? gameState.clocks.isLowTimeWhite : gameState.clocks.isLowTimeBlack;
    const capturedList =
      side === 'white' ? gameState.capturedPieces.whiteCaptured : gameState.capturedPieces.blackCaptured;
    const matLead =
      side === 'white'
        ? gameState.capturedPieces.netMaterialAdvantage
        : -gameState.capturedPieces.netMaterialAdvantage;

    return (
      <div className="h-16 px-3 flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-10 h-10 shrink-0">
            {isUser ? (
              <div
                style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider, color: palette.textPrimary }}
                className="w-10 h-10 rounded-[6px] border flex items-center justify-center font-bold text-lg"
              >
                {side === 'white' ? '♔' : '♚'}
              </div>
            ) : (
              <div className="w-10 h-10 rounded-[6px] overflow-hidden">
                <BotAvatar
                  name={selectedBot.name}
                  avatarUrl={selectedBot.avatarUrl}
                  archetype={selectedBot.archetype}
                  initials={selectedBot.initials}
                  size="sm"
                />
              </div>
            )}
            <span
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2"
              style={{ backgroundColor: palette.accentGreen, borderColor: palette.bgPrimary }}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 leading-tight truncate">
              <span className="text-[15px] font-bold truncate" style={{ color: palette.textPrimary }}>
                {isUser ? 'You' : selectedBot.name}
              </span>
              <span className="text-[13px] tabular-nums shrink-0" style={{ color: palette.textSecondary }}>
                ({isUser ? userDisplayRating : selectedBot.elo})
              </span>
              <span
                className="text-[10px] font-mono font-bold px-1 rounded-[3px] shrink-0"
                style={{ backgroundColor: palette.surfaceRecessed, color: palette.textSecondary }}
              >
                {isUser ? 'US' : BOT_FLAGS[selectedBot.id] ?? 'INT'}
              </span>
            </div>
            <div className="flex items-center gap-1 h-[18px] mt-0.5 overflow-hidden">
              {capturedList.length > 0 && (
                <span className="text-xs leading-none tracking-[-0.18em] pr-1.5 opacity-90" style={{ color: palette.textSecondary }}>
                  {capturedList.slice(0, 10).map((p) => PIECE_UNICODE[p]).join('')}
                </span>
              )}
              {matLead > 0 && (
                <span className="text-[11px] font-mono font-semibold tabular-nums" style={{ color: palette.textSecondary }}>
                  +{matLead}
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          className={`min-w-[82px] h-[38px] px-2.5 rounded-[6px] flex items-center justify-end gap-1.5 font-mono text-[17px] font-extrabold tabular-nums shrink-0 transition-colors ${
            isLow && isActive ? 'clock-lowtime-pulse' : ''
          }`}
          style={{
            backgroundColor: isLow ? palette.danger : isActive ? '#FFFFFF' : '#161413',
            color: isLow ? '#FFFFFF' : isActive ? '#262421' : '#8B8987',
          }}
        >
          {isActive && !isLow && <Clock className="w-3.5 h-3.5 opacity-75 shrink-0" />}
          <span>{formatClockMs(clockMs)}</span>
        </div>
      </div>
    );
  };

  // === ACTIVE LIVE GAME SCREEN ===
  if (activeScreen === 'game') {
    const pairCount = Math.ceil(gameState.moves.length / 2);
    const fmtFig = (san: string) => {
      const m: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
      return san && m[san[0]] ? m[san[0]] + san.slice(1) : san;
    };

    return (
      <div
        style={{ backgroundColor: '#2B2825', color: palette.textPrimary }}
        className="min-h-[100dvh] landscape:h-[100dvh] lg:h-[100dvh] w-full flex flex-col overflow-x-hidden landscape:overflow-hidden lg:overflow-hidden"
      >
        {/* Separate Slim Top Bar — icon-only Back button in top-left corner, never on the board */}
        <header className="h-12 landscape:h-10 lg:h-11 w-full bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0 sticky top-0 z-30">
          <button
            type="button"
            onClick={() => {
              setGameMenuOpen(false);
              if (isPlaying) setLeaveConfirmOpen(true);
              else setActiveScreen('tab');
            }}
            aria-label="Back"
            className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[13px] font-extrabold text-white truncate">
              {coachMode ? `Coach · ${gameState.timeControlLabel}` : gameState.timeControlLabel}
            </span>
            {!isPlaying && (
              <span className="text-[11px] font-mono text-[#9E9B95] truncate">
                · {gameState.result?.reason ?? 'Game over'}
              </span>
            )}
          </div>

          <div className="w-9 h-9 shrink-0" aria-hidden="true" />
        </header>

        {/* Main Responsive Arena (Portrait stacked matches IMG_0434; Landscape split matches IMG_0432 / IMG_0433) */}
        <div className="w-full max-w-[540px] landscape:max-w-[1440px] lg:max-w-[1440px] mx-auto flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-[minmax(0,1fr)_minmax(290px,35vw)] lg:grid lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px] relative">
          {/* Portrait-only compact single-line Move Ribbon ABOVE Opponent Bar (exact match to IMG_0434) */}
          <div className="landscape:hidden lg:hidden h-9 bg-[#22201D] border-b border-white/[0.06] px-2.5 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
            {pairCount === 0 ? (
              <span className="text-[12px] text-[#7F7C77] font-medium whitespace-nowrap">
                Make your first move
              </span>
            ) : (
              Array.from({ length: pairCount }).map((_, idx) => {
                const wMove = gameState.moves[idx * 2];
                const bMove = gameState.moves[idx * 2 + 1];
                return (
                  <div key={idx} className="inline-flex items-center gap-1 shrink-0 mr-1">
                    <span className="text-[11.5px] font-mono text-[#8B8987] tabular-nums">{idx + 1}.</span>
                    {wMove && (
                      <button
                        type="button"
                        onClick={() => handleScrub(wMove.ply)}
                        className={`px-1.5 py-0.5 rounded-[4px] text-[12.5px] font-extrabold whitespace-nowrap cursor-pointer ${
                          gameState.currentPly === wMove.ply
                            ? 'bg-[#3D3A35] border border-[#6E6B66] text-white'
                            : 'text-[#E5E3DF]'
                        }`}
                      >
                        {fmtFig(wMove.san ?? wMove.uci)}
                      </button>
                    )}
                    {bMove && (
                      <button
                        type="button"
                        onClick={() => handleScrub(bMove.ply)}
                        className={`px-1.5 py-0.5 rounded-[4px] text-[12.5px] font-extrabold whitespace-nowrap cursor-pointer ${
                          gameState.currentPly === bMove.ply
                            ? 'bg-[#3D3A35] border border-[#6E6B66] text-white'
                            : 'text-[#E5E3DF]'
                        }`}
                      >
                        {fmtFig(bMove.san ?? bMove.uci)}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* LEFT: Chessboard (with portrait player bars directly above/below) */}
          <main className="flex-1 flex flex-col justify-center items-center min-h-0 min-w-0 landscape:p-2 lg:p-3 bg-[#2B2825]">
            <div className="w-full landscape:hidden lg:hidden bg-[#2B2825]">
              {renderPlayerHeader(topSide)}
            </div>

            {!isPlaying && (prefs.evalBarMode === 'horizontal' || prefs.evalBarMode === 'both') && (
              <div className="w-full px-2 pb-1.5 landscape:hidden lg:hidden">
                <HorizontalWdlEvalBar scoreCp={gameState.eval.scoreCp} mateIn={gameState.eval.mateIn} wdl={gameState.eval.wdl} />
              </div>
            )}

            <div className="w-full landscape:max-w-[calc(100dvh-56px)] lg:max-w-[calc(100dvh-68px)] aspect-square flex items-stretch gap-1.5 min-h-0">
              {!isPlaying && (prefs.evalBarMode === 'vertical' || prefs.evalBarMode === 'both') && (
                <VerticalWdlEvalBar
                  scoreCp={gameState.eval.scoreCp}
                  mateIn={gameState.eval.mateIn}
                  wdl={gameState.eval.wdl}
                  flipped={flipped}
                  showFullWdl
                />
              )}
              <div className="flex-1 min-w-0 aspect-square">
                <ChessBoard
                  position={gameState.position}
                  flipped={flipped}
                  theme={prefs.boardPalette}
                  pieceSet={prefs.pieceSet}
                  showCoords={prefs.showCoords}
                  interactive={isPlaying && isLiveTip}
                  allowColor={sideToColor(gameState.playerColor)}
                  legalMoves={gameState.legalMoves}
                  lastMove={gameState.lastMove}
                  premove={gameState.preMoveQueue}
                  arrows={boardArrows}
                  boardBadges={liveBoardBadges}
                  lastMoveAnnouncement={lastAnnouncement}
                  hapticsEnabled={prefs.hapticsEnabled}
                  onMove={commitResolvedMove}
                  onPremove={(from, to) => {
                    playSound('premove', { fileIndex: to % 8 });
                    setGameState((prev) => queuePreMove(prev, from, to));
                  }}
                  onCancelPremove={() => setGameState((prev) => clearPreMove(prev))}
                />
              </div>
            </div>

            <div className="w-full landscape:hidden lg:hidden bg-[#2B2825]">
              {renderPlayerHeader(bottomSide)}
            </div>
          </main>

          {/* RIGHT: Landscape Panel (Opponent -> Notation/Chat Tabs -> Content -> 3 Pill Buttons -> Player) & Portrait 4-button Bottom Bar */}
          <footer className="sticky bottom-0 z-40 shrink-0 bg-[#23211E] landscape:relative landscape:z-40 landscape:h-full landscape:bg-[#1E1C1A] landscape:border-l landscape:border-white/[0.06] landscape:flex landscape:flex-col lg:relative lg:z-40 lg:h-full lg:bg-[#1E1C1A] lg:border-l lg:border-white/[0.06] lg:flex lg:flex-col">
            {/* Landscape/Desktop Top Opponent Header */}
            <div className="hidden landscape:block lg:block shrink-0 bg-[#22201D] border-b border-white/[0.06]">
              {renderPlayerHeader(topSide)}
            </div>

            {/* Landscape/Desktop Notation | Chat Tab Strip (exact match to IMG_0432 / IMG_0433) */}
            <div className="hidden landscape:grid lg:grid grid-cols-2 shrink-0 bg-[#22201D] border-b border-white/[0.08]">
              <button
                type="button"
                onClick={() => setRightPanelTab('notation')}
                className={`h-11 flex items-center justify-center gap-2 text-[13px] font-bold cursor-pointer border-b-2 transition-colors ${
                  rightPanelTab === 'notation'
                    ? 'text-white border-white'
                    : 'text-[#8B8987] border-transparent hover:text-[#DAD7D2]'
                }`}
              >
                <List className="w-4 h-4" />
                <span>Notation</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightPanelTab('chat');
                  setUnreadChat(false);
                }}
                className={`relative h-11 flex items-center justify-center gap-2 text-[13px] font-bold cursor-pointer border-b-2 transition-colors ${
                  rightPanelTab === 'chat'
                    ? 'text-white border-white'
                    : 'text-[#8B8987] border-transparent hover:text-[#DAD7D2]'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Chat</span>
                {unreadChat && rightPanelTab !== 'chat' && (
                  <span className="w-2 h-2 rounded-full bg-[#81B64C]" />
                )}
              </button>
            </div>

            {/* Landscape/Desktop Tab Content Area */}
            <div className="hidden landscape:flex lg:flex flex-col flex-1 min-h-0 overflow-hidden bg-[#1E1C1A]">
              {rightPanelTab === 'notation' ? (
                <div className="flex-1 min-h-0 overflow-y-auto text-[13px]">
                  {pairCount === 0 && (
                    <div className="py-12 px-4 text-center text-[12px] text-[#7F7C77]">
                      Make your opening move on the board.
                    </div>
                  )}
                  {Array.from({ length: pairCount }).map((_, idx) => {
                    const wPly = idx * 2 + 1;
                    const bPly = idx * 2 + 2;
                    const wMove = gameState.moves[idx * 2];
                    const bMove = gameState.moves[idx * 2 + 1];
                    return (
                      <div
                        key={idx}
                        className={`grid grid-cols-[44px_1fr_1fr] items-center px-3 py-1.5 ${
                          idx % 2 === 1 ? 'bg-[#262421]' : 'bg-[#1E1C1A]'
                        }`}
                      >
                        <span className="text-[#8B8987] text-[12px] font-mono tabular-nums">{idx + 1}.</span>
                        {[
                          { mv: wMove, ply: wPly },
                          { mv: bMove, ply: bPly },
                        ].map(({ mv, ply }) =>
                          mv ? (
                            <button
                              key={ply}
                              type="button"
                              onClick={() => handleScrub(ply)}
                              className="text-left cursor-pointer"
                            >
                              <span
                                className={`inline-block px-2 py-0.5 rounded-[4px] font-extrabold text-[13.5px] leading-tight transition-colors ${
                                  gameState.currentPly === ply
                                    ? 'bg-[#3D3A35] border border-[#6E6B66] text-white'
                                    : 'text-[#E5E3DF] hover:bg-white/[0.06]'
                                }`}
                              >
                                {fmtFig(mv.san ?? mv.uci)}
                              </span>
                            </button>
                          ) : (
                            <span key={ply} />
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {chatMessages.map((msg) => (
                      <div key={msg.id} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[84%] px-3 py-2 rounded-xl text-[12.5px] leading-snug ${
                            msg.sender === 'user'
                              ? 'bg-[#6AA043] text-white'
                              : 'bg-[#2F2D29] text-[#EAE8E4]'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <span className="text-[10px] font-mono mt-0.5 px-1 text-[#7F7C77]">
                          {msg.time}
                        </span>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const t = chatInput.trim();
                      if (!t) return;
                      setChatMessages((p) => [...p, { id: chatSeqRef.current++, sender: 'user', text: t, time: nowTimeLabel() }]);
                      setChatInput('');
                    }}
                    className="p-2 border-t border-white/[0.06] flex items-center gap-2 shrink-0 bg-[#22201D]"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send a message..."
                      className="flex-1 h-9 px-3 rounded-lg bg-[#1A1816] border border-white/10 text-[12px] text-white placeholder-[#7F7C77] outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="w-9 h-9 rounded-lg bg-[#6AA043] hover:bg-[#78B34C] flex items-center justify-center text-white cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Landscape/Desktop EXACT 3 Pill Buttons (≡ | < | >) matching IMG_0432 / IMG_0433 */}
            <div className="hidden landscape:block lg:block relative shrink-0 px-2.5 pt-2.5 pb-1.5 bg-[#1E1C1A] border-t border-white/[0.06]">
              {/* Floating Frosted Popover above the ≡ button (exact match to IMG_0433) */}
              {gameMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => {
                      setGameMenuOpen(false);
                      setResignArmed(false);
                    }}
                  />
                  <div
                    role="menu"
                    className="absolute bottom-[calc(100%+6px)] left-[-110px] z-50 w-[238px] max-w-[calc(100vw-24px)] max-h-[75dvh] overflow-y-auto rounded-[18px] bg-[#3C3936]/95 backdrop-blur-md border border-white/15 shadow-[0_14px_42px_rgba(0,0,0,0.68)] p-1.5 flex flex-col"
                  >
                    <button
                      type="button"
                      disabled={!isPlaying || gameState.moves.length === 0}
                      onClick={() => {
                        setGameState((prev) => {
                          const next = setManualOutcome(prev, 'draw_agreed', 'Draw Agreed');
                          recordFinishedGame(next);
                          return next;
                        });
                        playSound('draw');
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer text-left"
                    >
                      <Handshake className="w-5 h-5 shrink-0" />
                      <span>Draw</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isPlaying}
                      onClick={() => {
                        if (gameState.moves.length === 0) {
                          setGameState((prev) => setManualOutcome(prev, 'aborted', 'Game Aborted'));
                          setGameMenuOpen(false);
                          return;
                        }
                        if (!resignArmed) {
                          setResignArmed(true);
                          window.setTimeout(() => setResignArmed(false), 3200);
                          return;
                        }
                        setGameState((prev) => {
                          const next = setManualOutcome(prev, 'resigned', 'Resignation');
                          recordFinishedGame(next);
                          return next;
                        });
                        playSound('defeat');
                        setResignArmed(false);
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-[#E05249] hover:bg-[#E05249]/15 disabled:opacity-40 cursor-pointer text-left"
                    >
                      <Flag className="w-5 h-5 shrink-0 fill-[#E05249]/25" />
                      <span>
                        {gameState.moves.length === 0
                          ? 'Abort'
                          : resignArmed
                            ? 'Tap to Confirm'
                            : 'Resign'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void handleSharePgn();
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      <Share2 className="w-5 h-5 shrink-0" />
                      <span>Share Game</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGameMenuOpen(false);
                        setOptionsOpen(true);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      <Settings className="w-5 h-5 shrink-0" />
                      <span>Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGameState((prev) => flipBoardOrientation(prev));
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      <FlipVertical2 className="w-5 h-5 shrink-0" />
                      <span>Flip Board</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }));
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      {prefs.soundEnabled ? (
                        <VolumeX className="w-5 h-5 shrink-0" />
                      ) : (
                        <Volume2 className="w-5 h-5 shrink-0" />
                      )}
                      <span>{prefs.soundEnabled ? 'Disable Sounds' : 'Enable Sounds'}</span>
                    </button>
                  </div>
                </>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setGameMenuOpen((o) => !o);
                    setResignArmed(false);
                  }}
                  aria-label="Options"
                  className={`h-[44px] rounded-[8px] flex items-center justify-center cursor-pointer transition-colors ${
                    gameMenuOpen
                      ? 'bg-[#4E4A45] text-white'
                      : 'bg-[#383532] hover:bg-[#46423E] text-[#EAE8E4]'
                  }`}
                >
                  <List className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={gameState.currentPly <= 0}
                  onClick={() => handleScrub(gameState.currentPly - 1)}
                  aria-label="Previous move"
                  className="h-[44px] rounded-[8px] bg-[#383532] hover:bg-[#46423E] disabled:opacity-35 text-[#EAE8E4] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={gameState.currentPly >= gameState.moves.length}
                  onClick={() => handleScrub(gameState.currentPly + 1)}
                  aria-label="Next move"
                  className="h-[44px] rounded-[8px] bg-[#383532] hover:bg-[#46423E] disabled:opacity-35 text-[#EAE8E4] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Portrait-only EXACT 4-Button Bottom Bar (Options | Chat | Back | Forward) matching IMG_0434 */}
            <div className="landscape:hidden lg:hidden relative">
              {gameMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => {
                      setGameMenuOpen(false);
                      setResignArmed(false);
                    }}
                  />
                  <div
                    role="menu"
                    className="absolute bottom-[calc(100%+8px)] left-3 z-50 w-[232px] max-w-[calc(100vw-24px)] max-h-[75dvh] overflow-y-auto rounded-[18px] bg-[#3C3936]/95 backdrop-blur-md border border-white/15 shadow-[0_14px_42px_rgba(0,0,0,0.68)] p-1.5 flex flex-col"
                  >
                    <button
                      type="button"
                      disabled={!isPlaying || gameState.moves.length === 0}
                      onClick={() => {
                        setGameState((prev) => {
                          const next = setManualOutcome(prev, 'draw_agreed', 'Draw Agreed');
                          recordFinishedGame(next);
                          return next;
                        });
                        playSound('draw');
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer text-left"
                    >
                      <Handshake className="w-5 h-5 shrink-0" />
                      <span>Draw</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isPlaying}
                      onClick={() => {
                        if (gameState.moves.length === 0) {
                          setGameState((prev) => setManualOutcome(prev, 'aborted', 'Game Aborted'));
                          setGameMenuOpen(false);
                          return;
                        }
                        if (!resignArmed) {
                          setResignArmed(true);
                          window.setTimeout(() => setResignArmed(false), 3200);
                          return;
                        }
                        setGameState((prev) => {
                          const next = setManualOutcome(prev, 'resigned', 'Resignation');
                          recordFinishedGame(next);
                          return next;
                        });
                        playSound('defeat');
                        setResignArmed(false);
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-[#E05249] hover:bg-[#E05249]/15 disabled:opacity-40 cursor-pointer text-left"
                    >
                      <Flag className="w-5 h-5 shrink-0 fill-[#E05249]/25" />
                      <span>
                        {gameState.moves.length === 0
                          ? 'Abort'
                          : resignArmed
                            ? 'Tap to Confirm'
                            : 'Resign'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void handleSharePgn();
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      <Share2 className="w-5 h-5 shrink-0" />
                      <span>Share Game</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGameMenuOpen(false);
                        setOptionsOpen(true);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      <Settings className="w-5 h-5 shrink-0" />
                      <span>Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGameState((prev) => flipBoardOrientation(prev));
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      <FlipVertical2 className="w-5 h-5 shrink-0" />
                      <span>Flip Board</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }));
                        setGameMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3.5 text-[14.5px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      {prefs.soundEnabled ? (
                        <VolumeX className="w-5 h-5 shrink-0" />
                      ) : (
                        <Volume2 className="w-5 h-5 shrink-0" />
                      )}
                      <span>{prefs.soundEnabled ? 'Disable Sounds' : 'Enable Sounds'}</span>
                    </button>
                  </div>
                </>
              )}

              <nav
                aria-label="In-game actions"
                className="h-[62px] grid grid-cols-4 items-center bg-[#23211E] border-t border-white/[0.06]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setGameMenuOpen((o) => !o);
                    setResignArmed(false);
                  }}
                  className={`h-full flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                    gameMenuOpen ? 'text-white' : 'text-[#9E9B95] hover:text-white'
                  }`}
                >
                  <List className="w-5 h-5" />
                  <span className="text-[11px] font-bold leading-none">Options</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGameMenuOpen(false);
                    setChatOpen(true);
                    setUnreadChat(false);
                  }}
                  className="relative h-full flex flex-col items-center justify-center gap-1 cursor-pointer text-[#9E9B95] hover:text-white transition-colors"
                >
                  <div className="relative">
                    <MessageSquare className="w-5 h-5" />
                    {unreadChat && (
                      <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#81B64C]" />
                    )}
                  </div>
                  <span className="text-[11px] font-bold leading-none">Chat</span>
                </button>
                <button
                  type="button"
                  disabled={gameState.currentPly <= 0}
                  onClick={() => handleScrub(gameState.currentPly - 1)}
                  className="h-full flex flex-col items-center justify-center gap-1 disabled:opacity-35 cursor-pointer text-[#9E9B95] hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                  <span className="text-[11px] font-bold leading-none">Back</span>
                </button>
                <button
                  type="button"
                  disabled={gameState.currentPly >= gameState.moves.length}
                  onClick={() => handleScrub(gameState.currentPly + 1)}
                  className="h-full flex flex-col items-center justify-center gap-1 disabled:opacity-35 cursor-pointer text-[#9E9B95] hover:text-white transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                  <span className="text-[11px] font-bold leading-none">Forward</span>
                </button>
              </nav>
            </div>

            {/* Landscape/Desktop Bottom Player Header */}
            <div className="hidden landscape:block lg:block shrink-0 bg-[#22201D] border-t border-white/[0.06]">
              {renderPlayerHeader(bottomSide)}
            </div>
          </footer>

          {/* Toast */}
          {toast && (
            <div
              className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg text-xs font-semibold shadow-xl pointer-events-none"
              style={{ backgroundColor: palette.surfaceElevated, color: palette.textPrimary, border: `1px solid ${palette.divider}` }}
            >
              {toast}
            </div>
          )}

          {/* Automatic Post-Game Review Screen (exact Chess.com Game Review layout) */}
          {showGameOverModal && (
            <GameReviewModal
              open={showGameOverModal}
              moves={gameState.moves}
              baseFen={gameState.positions[0] ? undefined : STARTING_FEN}
              playerColor={gameState.playerColor}
              whiteName={gameState.playerColor === 'white' ? 'You' : selectedBot.name}
              blackName={gameState.playerColor === 'black' ? 'You' : selectedBot.name}
              whiteRating={gameState.playerColor === 'white' ? userDisplayRating : selectedBot.elo}
              blackRating={gameState.playerColor === 'black' ? userDisplayRating : selectedBot.elo}
              blackAvatar={
                gameState.playerColor === 'white' ? (
                  <BotAvatar name={selectedBot.name} archetype={selectedBot.archetype} initials={selectedBot.initials} size="md" />
                ) : undefined
              }
              whiteAvatar={
                gameState.playerColor === 'black' ? (
                  <BotAvatar name={selectedBot.name} archetype={selectedBot.archetype} initials={selectedBot.initials} size="md" />
                ) : undefined
              }
              winner={
                gameState.result?.winner === 'draw'
                  ? 'draw'
                  : gameState.result?.winner === 'white'
                    ? 'white'
                    : gameState.result?.winner === 'black'
                      ? 'black'
                      : undefined
              }
              resultReason={gameState.result?.reason}
              boardTheme={prefs.boardPalette}
              pieceSet={prefs.pieceSet}
              showCoords={prefs.showCoords}
              onClose={() => {
                setGameOverDismissed(true);
                setPrefs((p) => ({ ...p, evalBarMode: p.evalBarMode === 'off' ? 'vertical' : p.evalBarMode }));
              }}
              onNewGame={() => startLiveGame({ bot: selectedBot, preset: selectedPreset, playerSide: gameState.playerColor })}
            />
          )}

          {/* Leave Confirm */}
          {leaveConfirmOpen && (
            <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4" onClick={() => setLeaveConfirmOpen(false)}>
              <div
                style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider }}
                className="w-full max-w-xs rounded-2xl border p-5 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="text-base font-bold">Leave current match?</h2>
                <p className="text-xs leading-relaxed" style={{ color: palette.textSecondary }}>
                  You are still in a match against {selectedBot.name}. Do you want to forfeit the match or open game options?
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (gameState.moves.length > 0) {
                        setGameState((prev) => {
                          const next = setManualOutcome(prev, 'resigned', 'Forfeit');
                          recordFinishedGame(next);
                          return next;
                        });
                        playSound('defeat');
                      } else {
                        setGameState((prev) => setManualOutcome(prev, 'aborted', 'Game Aborted'));
                      }
                      setLeaveConfirmOpen(false);
                      setActiveScreen('tab');
                    }}
                    className="h-11 rounded-lg text-xs font-extrabold text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: palette.danger }}
                  >
                    <Flag className="w-4 h-4" />
                    {gameState.moves.length > 0 ? 'Forfeit Match' : 'Leave Match'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveConfirmOpen(false);
                      setOptionsOpen(true);
                    }}
                    className="h-11 rounded-lg text-xs font-bold border cursor-pointer inline-flex items-center justify-center gap-1.5 hover:bg-white/5"
                    style={{ borderColor: palette.divider, color: palette.textPrimary }}
                  >
                    <Settings className="w-4 h-4" />
                    Game Options
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeaveConfirmOpen(false)}
                    className="h-10 rounded-lg text-xs font-semibold cursor-pointer hover:bg-white/5"
                    style={{ color: palette.textSecondary }}
                  >
                    Keep Playing
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Options Sheet */}
          {optionsOpen && (
            <div className="fixed inset-0 z-40 bg-black/60 flex items-end justify-center" onClick={() => { setOptionsOpen(false); setResignArmed(false); }}>
              <div
                style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider, color: palette.textPrimary }}
                className="w-full max-w-[520px] rounded-t-2xl border-t max-h-[84dvh] flex flex-col shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="h-14 px-4 border-b flex items-center justify-between shrink-0" style={{ borderColor: palette.divider }}>
                  <span className="text-sm font-bold">Game Options & Audio</span>
                  <button type="button" onClick={() => setOptionsOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-black/15 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="overflow-y-auto p-4 space-y-4">
                  {!isPlaying && gameState.moves.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setOptionsOpen(false);
                        setGameOverDismissed(false);
                      }}
                      className="w-full h-11 rounded-lg text-xs font-extrabold text-white cursor-pointer border-b-[3px]"
                      style={{ backgroundColor: palette.accentGreen, borderBottomColor: palette.accentGreenBevel }}
                    >
                      Open Game Review
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {canAbort ? (
                      <button
                        type="button"
                        onClick={() => {
                          setGameState((prev) => setManualOutcome(prev, 'aborted', 'Game Aborted'));
                          setOptionsOpen(false);
                        }}
                        className="h-11 rounded-lg text-xs font-bold text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
                        style={{ backgroundColor: palette.accentSecondary }}
                      >
                        <X className="w-4 h-4" /> Abort Game
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!isPlaying}
                        onClick={() => {
                          if (!resignArmed) {
                            setResignArmed(true);
                            window.setTimeout(() => setResignArmed(false), 3200);
                            return;
                          }
                          setGameState((prev) => {
                            const next = setManualOutcome(prev, 'resigned', 'Resignation');
                            recordFinishedGame(next);
                            return next;
                          });
                          playSound('defeat');
                          setOptionsOpen(false);
                        }}
                        className="h-11 rounded-lg text-xs font-bold text-white disabled:opacity-40 cursor-pointer inline-flex items-center justify-center gap-1.5"
                        style={{ backgroundColor: resignArmed ? palette.dangerAlt : palette.danger }}
                      >
                        <Flag className="w-4 h-4" /> {resignArmed ? 'Tap to Confirm' : 'Resign'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!isPlaying || gameState.moves.length === 0}
                      onClick={() => {
                        setGameState((prev) => {
                          const next = setManualOutcome(prev, 'draw_agreed', 'Draw Agreed');
                          recordFinishedGame(next);
                          return next;
                        });
                        playSound('draw');
                        setOptionsOpen(false);
                      }}
                      className="h-11 rounded-lg text-xs font-semibold border disabled:opacity-40 cursor-pointer inline-flex items-center justify-center gap-1.5"
                      style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider }}
                    >
                      <Handshake className="w-4 h-4" /> Offer Draw
                    </button>
                    <button
                      type="button"
                      onClick={() => { setGameState((prev) => flipBoardOrientation(prev)); setOptionsOpen(false); }}
                      className="h-11 rounded-lg text-xs font-semibold border cursor-pointer inline-flex items-center justify-center gap-1.5"
                      style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider }}
                    >
                      <FlipVertical2 className="w-4 h-4" /> Flip Board
                    </button>
                    <button
                      type="button"
                      onClick={handleSharePgn}
                      className="h-11 rounded-lg text-xs font-semibold border cursor-pointer inline-flex items-center justify-center gap-1.5"
                      style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider }}
                    >
                      <Share2 className="w-4 h-4" /> Share PGN
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={prefs.boardPalette}
                      onChange={(e) => setPrefs((p) => ({ ...p, boardPalette: e.target.value as BoardPaletteId }))}
                      className="h-11 px-2.5 rounded-lg border text-xs"
                      style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
                    >
                      {(Object.keys(BOARD_PALETTES) as BoardPaletteId[]).map((id) => (
                        <option key={id} value={id}>{BOARD_PALETTES[id].name}</option>
                      ))}
                    </select>
                    <select
                      value={prefs.evalBarMode}
                      onChange={(e) => setPrefs((p) => ({ ...p, evalBarMode: e.target.value as EvalBarMode }))}
                      className="h-11 px-2.5 rounded-lg border text-xs"
                      style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
                    >
                      <option value="vertical">Eval: Vertical</option>
                      <option value="horizontal">Eval: Horizontal</option>
                      <option value="both">Eval: Both</option>
                      <option value="off">Eval: Off</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, themeMode: p.themeMode === 'dark' ? 'light' : 'dark' }))}
                      className="h-10 rounded-lg border text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider }}
                    >
                      Theme: {prefs.themeMode === 'dark' ? 'Dark' : 'Light'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, hapticsEnabled: !p.hapticsEnabled }))}
                      className="h-10 rounded-lg border text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider }}
                    >
                      Haptics: {prefs.hapticsEnabled ? 'On' : 'Off'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => { setOptionsOpen(false); setSpecsOpen(true); }}
                    className="w-full h-11 rounded-lg border text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
                    style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider }}
                  >
                    <Code2 className="w-4 h-4" style={{ color: palette.accentGreen }} /> View Compose Specs
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Chat Drawer */}
          {chatOpen && (
            <div className="fixed inset-0 z-40 bg-black/55 flex items-end justify-center" onClick={() => setChatOpen(false)}>
              <div
                style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider, color: palette.textPrimary }}
                className="w-full max-w-[520px] rounded-t-2xl border-t h-[54dvh] flex flex-col shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="h-14 px-4 border-b flex items-center justify-between shrink-0" style={{ borderColor: palette.divider }}>
                  <span className="text-sm font-bold">Chat with {selectedBot.name}</span>
                  <button type="button" onClick={() => setChatOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-black/15 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {chatMessages.map((msg) => (
                    <div key={msg.id} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                      <div
                        className="max-w-[82%] px-3 py-2 rounded-xl text-xs"
                        style={{
                          backgroundColor: msg.sender === 'user' ? palette.accentGreen : palette.surfaceRecessed,
                          color: msg.sender === 'user' ? '#FFFFFF' : palette.textPrimary,
                        }}
                      >
                        {msg.text}
                      </div>
                      <span className="text-[10px] font-mono mt-0.5 px-1" style={{ color: palette.textTertiary }}>
                        {msg.time}
                      </span>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const t = chatInput.trim();
                    if (!t) return;
                    setChatMessages((p) => [...p, { id: chatSeqRef.current++, sender: 'user', text: t, time: nowTimeLabel() }]);
                    setChatInput('');
                  }}
                  className="p-2.5 border-t flex items-center gap-2"
                  style={{ borderColor: palette.divider }}
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Say good game..."
                    className="flex-1 h-11 px-3 rounded-lg border text-xs outline-none"
                    style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
                  />
                  <button type="submit" className="w-11 h-11 rounded-lg flex items-center justify-center text-white cursor-pointer" style={{ backgroundColor: palette.accentGreen }}>
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}

          <BlueprintSpecsDrawer open={specsOpen} palette={palette} onClose={() => setSpecsOpen(false)} />
        </div>
      </div>
    );
  }

  // === MAIN DASHBOARD & TAB SHELL (EXACT MATCH TO USER SCREENSHOT) ===
  return (
    <div
      style={{ backgroundColor: palette.bgPrimary, color: palette.textPrimary }}
      className="min-h-[100dvh] w-full flex flex-col transition-colors duration-200"
    >
      {/* Top Pill Navigation Header matching screenshot exactly */}
      <header className="sticky top-0 z-30 h-[58px] bg-[#262421] border-b border-white/6 px-2.5 sm:px-4 flex items-center justify-between gap-2">
        {/* Left: Back button on every secondary screen; Avatar + Streak only on Home */}
        {activeScreen === 'tab' && activeTab === 'home' ? (
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Open profile"
            className="inline-flex items-center gap-2 shrink-0 cursor-pointer hover:opacity-90"
          >
            <div className="w-8 h-8 rounded-[6px] bg-[#44403B] border border-white/10 flex items-center justify-center text-sm font-bold text-white overflow-hidden">
              {extProfile.avatarDataUrl ? (
                <img
                  src={extProfile.avatarDataUrl}
                  alt={extProfile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                '♔'
              )}
            </div>
            <span className="inline-flex items-center gap-0.5 text-sm font-extrabold text-white tabular-nums">
              <Flame className="w-4 h-4 text-[#FFA459] fill-[#F7C631]" />
              {streak}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (activeScreen === 'bots' && botsBackActionRef.current) {
                botsBackActionRef.current();
                return;
              }
              setActiveScreen('tab');
              setActiveTab('home');
            }}
            aria-label="Back"
            className="w-9 h-9 rounded-lg bg-[#3A3835] hover:bg-[#4A4743] text-white inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}

        {/* Center: Rounded Pill Nav Bar (Home | Puzzles | Learn | Watch | More) */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center bg-[#3A3835] rounded-full p-1 gap-0.5 overflow-x-auto no-scrollbar max-w-[66vw] sm:max-w-none"
        >
          {(
            [
              ['home', 'Home'],
              ['puzzles', 'Puzzles'],
              ['learn', 'Learn'],
              ['watch', 'Watch'],
              ['more', 'More'],
            ] as const
          ).map(([id, label]) => {
            const active = activeScreen === 'tab' && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveScreen('tab');
                  setActiveTab(id);
                }}
                className={`px-3 sm:px-4 h-8 rounded-full text-[12px] sm:text-[13px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#54514C] text-white shadow-sm'
                    : 'text-[#BABABA] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Right: Friends hub (Accepted Friends, Requests, Sent) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setFriendsHubOpen(true)}
            aria-label="Friends & Requests"
            className="relative w-9 h-9 rounded-lg hover:bg-white/8 flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
          >
            <Users className="w-5 h-5" />
            {pendingFriendsCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#CA3431] text-white text-[10px] font-extrabold leading-none flex items-center justify-center">
                {pendingFriendsCount > 9 ? '9+' : pendingFriendsCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full">
        {activeScreen === 'bots' && (
          <BotModuleProvider>
            <PlayBotsModule
              boardTheme={prefs.boardPalette}
              pieceSet={prefs.pieceSet}
              showCoords={prefs.showCoords}
              hapticsEnabled={prefs.hapticsEnabled}
              initialBotId={botsLaunchOpts.botId}
              initialMode={botsLaunchOpts.mode}
              onExitToHome={() => {
                setBotsLaunchOpts({});
                setActiveScreen('tab');
                setActiveTab('home');
              }}
              onRegisterBackAction={handleRegisterBotsBack}
            />
          </BotModuleProvider>
        )}

        {activeScreen === 'analysis' && (
          <div className="max-w-[1140px] mx-auto px-4 py-4">
            <AnalysisView
              key={`${analysisSeed.fen}-${analysisSeed.moves.length}`}
              initialFen={analysisSeed.fen}
              initialMoves={analysisSeed.moves}
              boardTheme={prefs.boardPalette}
              pieceSet={prefs.pieceSet === 'neo' ? 'modern' : 'staunton'}
              highContrast={false}
              onLaunchPlayFromEditor={(fen) => startLiveGame({ fen, preset: selectedPreset })}
            />
          </div>
        )}

        {activeScreen === 'tab' && activeTab === 'home' && (
          <HomeDashboard
            ratings={ratings}
            streak={streak}
            selectedPreset={selectedPreset}
            recommendedBot={BOT_ROSTER[3]}
            history={history}
            onOpenTimePicker={() => setTimePickerOpen(true)}
            onStartGame={(opts) => {
              if (opts?.coachMode) {
                setBotsLaunchOpts({ botId: 'coach-david', mode: 'assisted' });
                setActiveScreen('bots');
                return;
              }
              startLiveGame(opts);
            }}
            onOpenPuzzles={() => setActiveTab('puzzles')}
            onOpenBots={() => {
              setBotsLaunchOpts({});
              setActiveScreen('bots');
            }}
            onOpenTournaments={() => startLiveGame({ bot: BOT_ROSTER[2], preset: TIME_CONTROL_PRESETS[4] })}
            onOpenFriendMatch={(sub) => {
              setPlayFriendSubView(sub ?? 'menu');
              setPlayFriendOpen(true);
            }}
            onOpenPlayInPerson={() => setPlayInPersonOpen(true)}
            onOpenYearRecap={() => setYearRecapOpen(true)}
            onOpenAnalysis={() => openPgnInAnalysis()}
            onOpenSettings={() => setActiveTab('more')}
            onReviewHistory={(entry) => openHistoryInReview(entry)}
            onOpenRatingsModal={(mode) => {
              setStatsInitialMode(mode ?? 'all');
              setRatingsOpen(true);
            }}
          />
        )}

        {activeScreen === 'tab' && activeTab === 'puzzles' && (
          <div className="max-w-[1120px] mx-auto px-3 sm:px-5 py-4">
            <PuzzleLadderView
              boardTheme={prefs.boardPalette}
              pieceSet={prefs.pieceSet === 'neo' ? 'modern' : 'staunton'}
              highContrast={false}
              soundEnabled={prefs.soundEnabled}
              hapticsEnabled={prefs.hapticsEnabled}
              onPuzzleSolved={(delta, newRating, title) => {
                const nowMs = Date.now();
                setRatings((prev) => ({ ...prev, puzzle: newRating }));
                setRatingEvents((prevEvs) => {
                  const ev: RatingEvent = {
                    id: `pz-${nowMs}`,
                    mode: 'puzzles',
                    color: 'none',
                    timestampMs: nowMs,
                    ratingAfter: newRating,
                    delta,
                    opponent: title,
                    result: 'win',
                  };
                  const next: RatingEvent[] = [...prevEvs, ev];
                  saveRatingEvents(playerProfile.playerId, next);
                  if (user?.uid) {
                    saveCloudRatingEvent(user.uid, ev).catch(() => {});
                    upsertCloudProfile({
                      uid: user.uid,
                      profile: { ...extProfile, displayName: playerProfile.displayName },
                      ratings: { ...ratings, puzzle: newRating },
                      streak,
                      photoUrl: user.photoURL,
                    }).catch(() => {});
                  }
                  return next;
                });
              }}
            />
          </div>
        )}

        {activeScreen === 'tab' && activeTab === 'learn' && (
          <div className="max-w-[1120px] mx-auto px-3 sm:px-5 py-4">
            <LearnHub
              boardTheme={prefs.boardPalette}
              pieceSet={prefs.pieceSet === 'neo' ? 'modern' : 'staunton'}
              soundEnabled={prefs.soundEnabled}
              hapticsEnabled={prefs.hapticsEnabled}
            />
          </div>
        )}

        {activeScreen === 'tab' && activeTab === 'watch' && (
          <WatchView
            onWatchGame={(g: FeaturedWatchGame) => openPgnInAnalysis(g.pgn)}
          />
        )}

        {activeScreen === 'tab' && activeTab === 'more' && (
          <MoreMenuView
            palette={palette}
            themeMode={prefs.themeMode}
            boardPalette={prefs.boardPalette}
            pieceSet={prefs.pieceSet}
            evalBarMode={prefs.evalBarMode}
            soundEnabled={prefs.soundEnabled}
            foleyVolume={prefs.foleyVolume}
            alertVolume={prefs.alertVolume}
            hapticsEnabled={prefs.hapticsEnabled}
            onChangeTheme={(themeMode) => setPrefs((p) => ({ ...p, themeMode }))}
            onChangeBoardPalette={(boardPalette) => setPrefs((p) => ({ ...p, boardPalette }))}
            onChangePieceSet={(pieceSet) => setPrefs((p) => ({ ...p, pieceSet }))}
            onChangeEvalBarMode={(evalBarMode) => setPrefs((p) => ({ ...p, evalBarMode }))}
            onToggleSound={() => setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
            onChangeFoley={(foleyVolume) => setPrefs((p) => ({ ...p, foleyVolume }))}
            onChangeAlert={(alertVolume) => setPrefs((p) => ({ ...p, alertVolume }))}
            onToggleHaptics={() => setPrefs((p) => ({ ...p, hapticsEnabled: !p.hapticsEnabled }))}
            onOpenAnalysis={() => openPgnInAnalysis()}
            onOpenBots={() => setActiveScreen('bots')}
            onOpenSpecs={() => setSpecsOpen(true)}
          />
        )}
      </main>

      {/* Time Control Selector Modal */}
      <TimeControlModal
        open={timePickerOpen}
        selectedPreset={selectedPreset}
        onSelect={(tc) => setSelectedPreset(tc)}
        onClose={() => setTimePickerOpen(false)}
      />

      {/* Year in Chess Recap Modal */}
      {yearRecapOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4" onClick={() => setYearRecapOpen(false)}>
          <div
            className="w-full max-w-sm rounded-2xl bg-[#262421] border border-[#3D3B38] p-5 space-y-4 shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Your 2026 in Chess</h2>
              <button type="button" onClick={() => setYearRecapOpen(false)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#383531] p-3 text-center">
                <div className="font-mono text-2xl font-black text-[#81B64C]">{history.length}</div>
                <div className="text-[11px] text-[#BABABA]">Games Played</div>
              </div>
              <div className="rounded-xl bg-[#383531] p-3 text-center">
                <div className="font-mono text-2xl font-black text-[#F7C631]">{streak}</div>
                <div className="text-[11px] text-[#BABABA]">Current Streak</div>
              </div>
              <div className="rounded-xl bg-[#383531] p-3 text-center">
                <div className="font-mono text-2xl font-black text-white">{ratings.rapid}</div>
                <div className="text-[11px] text-[#BABABA]">Peak Rapid</div>
              </div>
              <div className="rounded-xl bg-[#383531] p-3 text-center">
                <div className="font-mono text-2xl font-black text-[#1BACA6]">{ratings.puzzle}</div>
                <div className="text-[11px] text-[#BABABA]">Puzzle Rating</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setYearRecapOpen(false); startLiveGame({ preset: selectedPreset }); }}
              className="w-full h-11 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] font-extrabold text-sm cursor-pointer"
            >
              Play Another Match
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Stats & Ratings Analytics View (matches video layout, powered by real engine evaluation) */}
      {ratingsOpen && (
        <StatsView
          initialMode={statsInitialMode}
          profile={playerProfile}
          ratingEvents={ratingEvents}
          ratings={ratings}
          streak={streak}
          history={history}
          onClose={() => setRatingsOpen(false)}
          onReviewGame={(entry) => {
            setRatingsOpen(false);
            openHistoryInReview(entry);
          }}
          onOpenPuzzles={() => setActiveTab('puzzles')}
          onRenameProfile={(name) => {
            setPlayerProfile((prev) => savePlayerDisplayName(prev, name));
          }}
        />
      )}

      {profileOpen && (
        <ProfileView
          profile={{ ...extProfile, displayName: playerProfile.displayName }}
          ratings={ratings}
          ratingEvents={ratingEvents}
          history={history}
          streak={streak}
          friendsCount={friendsCount}
          onUpdateProfile={(next) => {
            setExtProfile(next);
            saveExtendedProfile(next);
            if (next.displayName !== playerProfile.displayName) {
              setPlayerProfile((prev) => savePlayerDisplayName(prev, next.displayName));
            }
            if (user?.uid) {
              upsertCloudProfile({
                uid: user.uid,
                profile: next,
                ratings,
                streak,
                photoUrl: user.photoURL,
              }).catch(() => {});
              upsertCloudPrivateInfo({
                uid: user.uid,
                email: user.email || '',
                privacy: next.privacy,
              }).catch(() => {});
            }
          }}
          onClose={() => setProfileOpen(false)}
          onOpenRatings={(mode) => {
            setProfileOpen(false);
            setStatsInitialMode(mode ?? 'all');
            setRatingsOpen(true);
          }}
          onOpenFriends={(sub) => {
            setProfileOpen(false);
            setPlayFriendSubView(sub ?? 'menu');
            setPlayFriendOpen(true);
          }}
          onReviewGame={(entry) => {
            setProfileOpen(false);
            openHistoryInReview(entry);
          }}
          onToast={showToast}
        />
      )}

      <FriendsHubModal
        open={friendsHubOpen}
        profile={playerProfile}
        userRating={ratings.rapid}
        onClose={() => setFriendsHubOpen(false)}
        onOpenFindFriends={(sub) => {
          setPlayFriendSubView(sub ?? 'menu');
          setPlayFriendOpen(true);
        }}
        onEnterRoom={(room, myColor) => {
          setFriendsHubOpen(false);
          setLiveMatch({ mode: 'online', room, myColor });
        }}
        onToast={showToast}
        onPendingCountChange={setPendingFriendsCount}
      />

      {playFriendOpen && (
        <PlayFriendView
          profile={playerProfile}
          userRating={ratings.rapid}
          initialSubView={playFriendSubView}
          onClose={() => setPlayFriendOpen(false)}
          onEnterRoom={(room, myColor) => {
            setPlayFriendOpen(false);
            setLiveMatch({ mode: 'online', room, myColor });
          }}
          onToast={showToast}
        />
      )}

      {playInPersonOpen && (
        <PlayInPersonView
          onClose={() => setPlayInPersonOpen(false)}
          onStart={(config) => {
            setPlayInPersonOpen(false);
            setLiveMatch({ mode: 'in-person', config });
          }}
        />
      )}

      {liveMatch && (
        <LiveMatchView
          mode={liveMatch.mode}
          profile={playerProfile}
          boardTheme={prefs.boardPalette}
          pieceSet={prefs.pieceSet}
          showCoords={prefs.showCoords}
          soundEnabled={prefs.soundEnabled}
          hapticsEnabled={prefs.hapticsEnabled}
          onToggleSound={() => setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
          onToast={showToast}
          onExit={() => setLiveMatch(null)}
          initialRoom={liveMatch.mode === 'online' ? liveMatch.room : undefined}
          myColor={liveMatch.mode === 'online' ? liveMatch.myColor : undefined}
          inPersonConfig={liveMatch.mode === 'in-person' ? liveMatch.config : undefined}
        />
      )}

      <BlueprintSpecsDrawer open={specsOpen} palette={palette} onClose={() => setSpecsOpen(false)} />

      {/* Game Review opened from Home -> Game History */}
      {historyReview && (() => {
        const { entry, moves, baseFen } = historyReview;
        const playerSide: Side = entry.playerColor ?? 'white';
        const opponentBot = BOT_ROSTER.find((b) => b.name === entry.opponentName);
        const catRating =
          entry.category === 'Bullet'
            ? ratings.bullet
            : entry.category === 'Blitz'
              ? ratings.blitz
              : entry.category === 'Rapid'
                ? ratings.rapid
                : ratings.daily;
        const winner: 'white' | 'black' | 'draw' =
          entry.result === 'draw'
            ? 'draw'
            : entry.result === 'win'
              ? playerSide
              : playerSide === 'white'
                ? 'black'
                : 'white';
        const oppAvatar = opponentBot ? (
          <BotAvatar name={opponentBot.name} archetype={opponentBot.archetype} initials={opponentBot.initials} size="md" />
        ) : undefined;

        return (
          <GameReviewModal
            open={true}
            moves={moves}
            baseFen={baseFen}
            playerColor={playerSide}
            whiteName={playerSide === 'white' ? 'You' : entry.opponentName}
            blackName={playerSide === 'black' ? 'You' : entry.opponentName}
            whiteRating={playerSide === 'white' ? catRating : entry.opponentElo}
            blackRating={playerSide === 'black' ? catRating : entry.opponentElo}
            whiteAvatar={playerSide === 'black' ? oppAvatar : undefined}
            blackAvatar={playerSide === 'white' ? oppAvatar : undefined}
            winner={winner}
            resultReason={entry.resultReason}
            boardTheme={prefs.boardPalette}
            pieceSet={prefs.pieceSet}
            showCoords={prefs.showCoords}
            onClose={() => setHistoryReview(null)}
            onNewGame={() => {
              setHistoryReview(null);
              startLiveGame({ bot: opponentBot ?? selectedBot, preset: selectedPreset, playerSide });
            }}
          />
        );
      })()}
    </div>
  );
}
