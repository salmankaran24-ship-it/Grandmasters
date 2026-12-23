/**
 * Complete TypeScript schema for the "Play vs. Bots" module.
 *
 * HOW TO ADD A NEW BOT:
 * Add a `BotProfile` entry inside `src/data/botRoster.ts` using the
 * `createBot()` factory or a literal object matching `BotProfile`.
 * See the bottom of `src/data/botRoster.ts` for Elo calibration notes.
 */

export type BotTitle =
  | 'none'
  | 'NM'
  | 'FM'
  | 'IM'
  | 'GM'
  | 'WGM'
  | 'World Champion';

export type BotCategory =
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Master'
  | 'Adaptive'
  | 'Top Players & GMs'
  | 'World Champions'
  | 'Coaches'
  | 'Engine'
  | 'Seasonal/Special';

export type BotPlayingStyle =
  | 'aggressive'
  | 'positional'
  | 'tactical'
  | 'queen-heavy'
  | 'balanced'
  | 'solid'
  | 'chaotic'
  | 'endgame-specialist';

export interface BotEngineConfig {
  /** Target playing strength in Elo (any integer E >= 0). */
  targetElo: number;
  /** Unrounded continuous search depth from depthExact(E). */
  depthExact: number;
  /** Rounded nominal search depth from depth(E) = round(1 + 23*(1 - e^(-0.38x))). */
  searchDepth: number;
  /** Tactical horizon in plies from horizon(E). */
  tacticalHorizonPlies: number;
  /** Softmax move-pool randomness temperature T(E) in centipawns. */
  softmaxTemperatureCp: number;
  /** Candidate move pool size K(E). */
  candidatePoolSize: number;
  /** Blunder probability P_blunder(E) in [0..1]. */
  blunderRate: number;
  /** Inaccuracy probability P_inacc(E) in [0..1]. */
  inaccuracyRate: number;
  /** Think-time pacing multiplier pacing(E). */
  thinkPacing: number;
  /** Preferred ECO opening codes/names used in opening-book move weighting. */
  openingBookBias: string[];
  /** UCI Skill Level equivalent (0–20). */
  skillLevel: number;
  /** Nominal base move-thinking time in ms (for untimed reference / previews). */
  moveTimeMs: number;
}

export interface BotChatLines {
  gameStart: string[];
  goodMove: string[];
  blunder: string[];
  capture: string[];
  check: string[];
  checkmateWin: string[];
  checkmateLoss: string[];
  draw: string[];
  idle: string[];
}

export type BotChatTrigger = keyof BotChatLines;

export interface BotProfile {
  id: string;
  name: string;
  title: BotTitle;
  rating: number;
  category: BotCategory;
  /** Optional portrait image URL. Falls back cleanly to styled icon/monogram. */
  avatarUrl?: string;
  /** Stylized icon glyph or short emoji/symbol shown inside the avatar frame. */
  icon: string;
  /** CSS gradient accent for the avatar frame (e.g. "from-emerald-700 to-slate-900"). */
  accentGradient: string;
  /** ISO country code or badge label (e.g. "US", "NO", "CAT", "AI"). */
  flag: string;
  bio: string;
  quote: string;
  playingStyle: BotPlayingStyle;
  engineConfig: BotEngineConfig;
  chatLines: BotChatLines;
  /** Optional free/premium tier flag. */
  isLocked?: boolean;
  /** Persisted crowns earned (0–3). Hydrated from localStorage by BotModuleContext. */
  crownsEarned: 0 | 1 | 2 | 3;
  /** True for Coach bots and the Adjustable Engine where Elo slider is unlocked. */
  configurableElo?: boolean;
  /** True for Adaptive bots that dynamically scale to the player's live accuracy. */
  isAdaptive?: boolean;
}

export type BotPlayMode = 'challenge' | 'friendly' | 'assisted' | 'custom';

export interface AssistanceToggles {
  botChat: boolean;
  evalBar: boolean;
  threatArrows: boolean;
  suggestionArrows: boolean;
  moveFeedback: boolean;
  engineLines: boolean;
}

export type PlayerColorChoice = 'white' | 'random' | 'black';

export interface BotTimeControl {
  id: string;
  category: 'Untimed' | 'Bullet' | 'Blitz' | 'Rapid';
  label: string;
  baseSeconds: number; // 0 = untimed
  incrementSeconds: number;
}

export interface OpeningPracticePreset {
  id: string;
  eco: string;
  name: string;
  fen: string;
}

export type MoveFeedbackBadge =
  | 'Best'
  | 'Excellent'
  | 'Good'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Blunder';

export interface BotGameSettings {
  mode: BotPlayMode;
  assistance: AssistanceToggles;
  colorChoice: PlayerColorChoice;
  timeControlId: string;
  startFen: string;
  customElo: number; // Used by Coach bots & Adjustable Engine
  selectedOpeningId: string;
}

export interface BotMoveAnalysis {
  ply: number;
  san: string;
  uci: string;
  cpLoss: number;
  badge: MoveFeedbackBadge;
  bestSan?: string;
  coachTip?: string;
  evalAfterCp: number;
  mateIn: number | null;
}

export interface SavedBotGameRecord {
  id: string;
  botId: string;
  botName: string;
  botRating: number;
  botTitle: BotTitle;
  botFlag: string;
  result: 'win' | 'loss' | 'draw';
  reason: string;
  mode: BotPlayMode;
  crownsEarned: 0 | 1 | 2 | 3;
  hintsUsed: number;
  undosUsed: number;
  accuracy: number;
  movesCount: number;
  timeControlLabel: string;
  pgn: string;
  playedAt: string;
}

export interface ActiveSavedBotGame {
  botId: string;
  settings: BotGameSettings;
  playerColor: 'white' | 'black';
  initialFen: string;
  uciMoves: string[];
  hintsUsed: number;
  undosUsed: number;
  whiteMs: number;
  blackMs: number;
  savedAt: string;
}

export const BOT_CATEGORIES: BotCategory[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Master',
  'Adaptive',
  'Top Players & GMs',
  'World Champions',
  'Coaches',
  'Engine',
  'Seasonal/Special',
];

export const BOT_TIME_CONTROLS: BotTimeControl[] = [
  { id: 'untimed', category: 'Untimed', label: 'Unlimited', baseSeconds: 0, incrementSeconds: 0 },
  { id: 'bullet-1-0', category: 'Bullet', label: '1 min', baseSeconds: 60, incrementSeconds: 0 },
  { id: 'bullet-1-1', category: 'Bullet', label: '1 + 1', baseSeconds: 60, incrementSeconds: 1 },
  { id: 'bullet-2-1', category: 'Bullet', label: '2 + 1', baseSeconds: 120, incrementSeconds: 1 },
  { id: 'blitz-3-2', category: 'Blitz', label: '3 + 2', baseSeconds: 180, incrementSeconds: 2 },
  { id: 'blitz-5-0', category: 'Blitz', label: '5 min', baseSeconds: 300, incrementSeconds: 0 },
  { id: 'blitz-5-5', category: 'Blitz', label: '5 + 5', baseSeconds: 300, incrementSeconds: 5 },
  { id: 'rapid-10-0', category: 'Rapid', label: '10 min', baseSeconds: 600, incrementSeconds: 0 },
  { id: 'rapid-10-5', category: 'Rapid', label: '10 + 5', baseSeconds: 600, incrementSeconds: 5 },
  { id: 'rapid-15-10', category: 'Rapid', label: '15 + 10', baseSeconds: 900, incrementSeconds: 10 },
  { id: 'rapid-20-0', category: 'Rapid', label: '20 min', baseSeconds: 1200, incrementSeconds: 0 },
  { id: 'rapid-30-0', category: 'Rapid', label: '30 min', baseSeconds: 1800, incrementSeconds: 0 },
  { id: 'rapid-60-0', category: 'Rapid', label: '60 min', baseSeconds: 3600, incrementSeconds: 0 },
];

export const OPENING_PRACTICE_PRESETS: OpeningPracticePreset[] = [
  {
    id: 'standard',
    eco: 'START',
    name: 'Standard Starting Position',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  },
  {
    id: 'italian',
    eco: 'C50',
    name: 'Italian Game (1.e4 e5 2.Nf3 Nc6 3.Bc4)',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  },
  {
    id: 'sicilian',
    eco: 'B20',
    name: 'Sicilian Defense (1.e4 c5 2.Nf3)',
    fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
  },
  {
    id: 'qgd',
    eco: 'D30',
    name: "Queen's Gambit Declined (1.d4 d5 2.c4 e6)",
    fen: 'rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3',
  },
  {
    id: 'london',
    eco: 'D02',
    name: 'London System (1.d4 d5 2.Bf4)',
    fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR b KQkq - 1 2',
  },
  {
    id: 'ruy-lopez',
    eco: 'C65',
    name: 'Ruy Lopez (1.e4 e5 2.Nf3 Nc6 3.Bb5)',
    fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  },
  {
    id: 'french',
    eco: 'C00',
    name: 'French Defense (1.e4 e6 2.d4 d5)',
    fen: 'rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3',
  },
  {
    id: 'caro-kann',
    eco: 'B10',
    name: 'Caro-Kann Defense (1.e4 c6 2.d4 d5)',
    fen: 'rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3',
  },
];

export const MODE_PRESETS: Record<
  BotPlayMode,
  {
    label: string;
    subtitle: string;
    maxCrowns: 1 | 2 | 3;
    hintLimit: number | null; // null = unlimited
    undoLimit: number | null;
    assistance: AssistanceToggles;
  }
> = {
  challenge: {
    label: 'Challenge',
    subtitle: 'No hints, no undos, no eval bar, no arrows.',
    maxCrowns: 3,
    hintLimit: 0,
    undoLimit: 0,
    assistance: {
      botChat: true,
      evalBar: false,
      threatArrows: false,
      suggestionArrows: false,
      moveFeedback: false,
      engineLines: false,
    },
  },
  friendly: {
    label: 'Friendly',
    subtitle: 'Up to 3 hints & 3 takebacks allowed.',
    maxCrowns: 2,
    hintLimit: 3,
    undoLimit: 3,
    assistance: {
      botChat: true,
      evalBar: false,
      threatArrows: false,
      suggestionArrows: false,
      moveFeedback: true,
      engineLines: false,
    },
  },
  assisted: {
    label: 'Assisted',
    subtitle: 'Unlimited hints, undos, arrows & coaching tips.',
    maxCrowns: 1,
    hintLimit: null,
    undoLimit: null,
    assistance: {
      botChat: true,
      evalBar: false,
      threatArrows: true,
      suggestionArrows: true,
      moveFeedback: true,
      engineLines: true,
    },
  },
  custom: {
    label: 'Custom',
    subtitle: 'Choose any combination of aids — crowns scale dynamically.',
    maxCrowns: 3,
    hintLimit: null,
    undoLimit: null,
    assistance: {
      botChat: true,
      evalBar: false,
      threatArrows: true,
      suggestionArrows: false,
      moveFeedback: true,
      engineLines: false,
    },
  },
};

/**
 * Calculates live crown eligibility (1–3) following the Chess.com rule:
 * - Winning with 0 help = 3 crowns
 * - 1–3 hints/undos (or light custom aids) = 2 crowns
 * - 4+ hints/undos or Assisted mode (or heavy engine aids) = 1 crown
 */
export function calculateCrownPotential(
  mode: BotPlayMode,
  hintsUsed: number,
  undosUsed: number,
  assistance: AssistanceToggles
): 1 | 2 | 3 {
  if (mode === 'assisted') return 1;
  const totalHelps = hintsUsed + undosUsed;

  const heavyAidOn =
    assistance.suggestionArrows || assistance.engineLines;
  const lightAidOn =
    assistance.evalBar || assistance.threatArrows || assistance.moveFeedback;

  if (mode === 'challenge' && totalHelps === 0 && !heavyAidOn && !lightAidOn) {
    return 3;
  }

  if (mode === 'friendly') {
    if (totalHelps === 0 && !heavyAidOn) return 2;
    if (totalHelps <= 3) return 2;
    return 1;
  }

  // Custom mode dynamic rule
  if (heavyAidOn || totalHelps >= 4) return 1;
  if (lightAidOn || totalHelps >= 1) return 2;
  return 3;
}
