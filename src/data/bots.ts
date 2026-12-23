import type { ArchetypeId } from '../engine/aiEngine';

export interface AdaptiveArchetype {
  id: ArchetypeId;
  name: string;
  tagline: string;
  strengths: string;
  avatarUrl?: string;
  accentHex: string;
  metrics: {
    tactics: number;
    position: number;
    attack: number;
    endgame: number;
    risk: number;
  };
}

export const ADAPTIVE_ARCHETYPES: AdaptiveArchetype[] = [
  {
    id: 'tactician',
    name: 'The Tactician',
    tagline: 'Sharp lines, piece sacrifices, concrete calculation.',
    strengths: 'High tactical weight · punishes hanging pieces and weak back ranks.',
    accentHex: '#F59E0B',
    metrics: { tactics: 96, position: 72, attack: 86, endgame: 68, risk: 84 },
  },
  {
    id: 'strategist',
    name: 'The Positional Strategist',
    tagline: 'Quiet harmony, outposts, and long-term pawn structure.',
    strengths: 'Prioritizes piece activity, prophylaxis, and king safety.',
    avatarUrl: '/src/assets/images/bot_strategist_1797976077377.jpg',
    accentHex: '#10B981',
    metrics: { tactics: 76, position: 97, attack: 64, endgame: 88, risk: 34 },
  },
  {
    id: 'attacker',
    name: 'The Aggressive Attacker',
    tagline: 'Open files, pawn storms, relentless kingside pressure.',
    strengths: 'Drives initiative forward even at slight material cost.',
    accentHex: '#EF4444',
    metrics: { tactics: 88, position: 62, attack: 98, endgame: 58, risk: 92 },
  },
  {
    id: 'grinder',
    name: 'The Solid Endgame Grinder',
    tagline: 'Patient simplification into winning king-and-pawn endings.',
    strengths: 'Eliminates counterplay and converts micro-edges accurately.',
    avatarUrl: '/src/assets/images/bot_grinder_1797976080234.jpg',
    accentHex: '#64748B',
    metrics: { tactics: 70, position: 89, attack: 52, endgame: 98, risk: 22 },
  },
  {
    id: 'club',
    name: 'The Chaotic Club Player',
    tagline: 'Human energy, wild traps, and realistic club-level swings.',
    strengths: 'Scaled inaccuracies and playful blunders matching real Elo.',
    avatarUrl: '/src/assets/images/bot_club_player_1797976079512.jpg',
    accentHex: '#8B5CF6',
    metrics: { tactics: 68, position: 52, attack: 78, endgame: 48, risk: 95 },
  },
];

export type BotTier = 'Beginner' | 'Intermediate' | 'Advanced' | 'Master' | 'Grandmaster';

export type DialogueTrigger =
  | 'gameStart'
  | 'capture'
  | 'blunder'
  | 'brilliant'
  | 'check'
  | 'gameEnd';

export interface ChessBot {
  id: string;
  name: string;
  tier: BotTier;
  elo: number;
  archetype: ArchetypeId;
  bio: string;
  avatarUrl?: string;
  initials: string;
  stockfishSkillLevel: number;
  depthCap: number;
  multiPvTopN: number;
  blunderProbability: number;
  preferredOpenings: string[];
  dialogue: Record<DialogueTrigger, string[]>;
}

export const BOT_ROSTER: ChessBot[] = [
  {
    id: 'pip-club',
    name: 'Pip Alvarez',
    tier: 'Beginner',
    elo: 450,
    archetype: 'club',
    bio: 'Learns the game over Saturday espresso. Loves bringing the queen out early.',
    avatarUrl: '/src/assets/images/bot_club_player_1797976079512.jpg',
    initials: 'PA',
    stockfishSkillLevel: 1,
    depthCap: 2,
    multiPvTopN: 5,
    blunderProbability: 0.36,
    preferredOpenings: ['Italian Game', 'Wayward Queen'],
    dialogue: {
      gameStart: ['Coffee is poured—let us have a fun game!', 'I promised myself I would castle early today.'],
      capture: ['Ooh, free snack!', 'Wait, was that defended?'],
      blunder: ['Oops! Pretend you did not see that.', 'My fingers slipped mentally.'],
      brilliant: ['Whoa, where did that come from?', 'Okay, that was genuinely cool.'],
      check: ['Check! I love saying that.', 'Watch your king!'],
      gameEnd: ['Good game! Rematch whenever you want.', 'Well played—I learned a lot from that one.'],
    },
  },
  {
    id: 'mira-novice',
    name: 'Mira Chen',
    tier: 'Beginner',
    elo: 720,
    archetype: 'attacker',
    bio: 'Chases checkmate from move four with fearless pawn pushes.',
    initials: 'MC',
    stockfishSkillLevel: 3,
    depthCap: 3,
    multiPvTopN: 4,
    blunderProbability: 0.28,
    preferredOpenings: ['King\'s Gambit', 'Scotch Game'],
    dialogue: {
      gameStart: ['No quiet games today—attack from move one!'],
      capture: ['One less defender near your king!'],
      blunder: ['Overcooked the attack a bit there.'],
      brilliant: ['You stole my fireworks!'],
      check: ['Check! Nowhere to hide.'],
      gameEnd: ['Sharp fight! Let us go again.'],
    },
  },
  {
    id: 'tomas-club',
    name: 'Tomas Novak',
    tier: 'Intermediate',
    elo: 1150,
    archetype: 'tactician',
    bio: 'Solves fifty puzzles a morning and never passes up a fork or pin.',
    initials: 'TN',
    stockfishSkillLevel: 6,
    depthCap: 5,
    multiPvTopN: 3,
    blunderProbability: 0.17,
    preferredOpenings: ['Sicilian Dragon', 'Two Knights Defense'],
    dialogue: {
      gameStart: ['Keep an eye on your knights—I spot forks fast.'],
      capture: ['Tactical trade! Counts in my favor.'],
      blunder: ['Ah, I missed the intermediate check!'],
      brilliant: ['Respect! That combination is textbook.'],
      check: ['Check—and watch the loose pieces behind it.'],
      gameEnd: ['Solid match. Want to check the blunders in Analysis?'],
    },
  },
  {
    id: 'elena-strat',
    name: 'Elena Rostova',
    tier: 'Intermediate',
    elo: 1380,
    archetype: 'strategist',
    bio: 'Builds rock-solid pawn chains and quietly improves her worst piece.',
    avatarUrl: '/src/assets/images/bot_strategist_1797976077377.jpg',
    initials: 'ER',
    stockfishSkillLevel: 8,
    depthCap: 6,
    multiPvTopN: 3,
    blunderProbability: 0.12,
    preferredOpenings: ['London System', 'Queen\'s Gambit Declined'],
    dialogue: {
      gameStart: ['Central harmony first. Tactics will follow naturally.'],
      capture: ['Improving my pawn structure nicely.'],
      blunder: ['An uncharacteristic impatience on my part.'],
      brilliant: ['Remarkable positional intuition.'],
      check: ['Check. Your king needs safer shelter.'],
      gameEnd: ['A clean, instructive game. Thank you.'],
    },
  },
  {
    id: 'viktor-blade',
    name: 'Viktor Kael',
    tier: 'Advanced',
    elo: 1750,
    archetype: 'attacker',
    bio: 'Thrives in opposite-side castling races and open g-files.',
    initials: 'VK',
    stockfishSkillLevel: 12,
    depthCap: 8,
    multiPvTopN: 2,
    blunderProbability: 0.08,
    preferredOpenings: ['Sicilian Najdorf', 'King\'s Indian Defense'],
    dialogue: {
      gameStart: ['Castle short if you dare.'],
      capture: ['Ripping open the lines!'],
      blunder: ['My sacrifice was slightly speculative.'],
      brilliant: ['Cold-blooded defense! Well struck.'],
      check: ['Check—the storm just arrived.'],
      gameEnd: ['Thrilling battle. Ready for round two?'],
    },
  },
  {
    id: 'arthur-grinder',
    name: 'Arthur Halstead',
    tier: 'Advanced',
    elo: 1960,
    archetype: 'grinder',
    bio: 'Club veteran famous for turning equal rook endings into wins.',
    avatarUrl: '/src/assets/images/bot_grinder_1797976080234.jpg',
    initials: 'AH',
    stockfishSkillLevel: 14,
    depthCap: 9,
    multiPvTopN: 2,
    blunderProbability: 0.06,
    preferredOpenings: ['Slav Defense', 'Caro-Kann Defense'],
    dialogue: {
      gameStart: ['Patience wins more points than brilliance.'],
      capture: ['Closer to the endgame—right where I feel at home.'],
      blunder: ['Hm, a rare slip in calculation.'],
      brilliant: ['Fine technique. You earned that tempo.'],
      check: ['Check. Mind the endgame transition.'],
      gameEnd: ['Well fought. Every rook ending teaches something new.'],
    },
  },
  {
    id: 'im-nadia',
    name: 'IM Nadia Lindqvist',
    tier: 'Master',
    elo: 2320,
    archetype: 'tactician',
    bio: 'International Master specializing in dynamic central breaks and initiative.',
    initials: 'NL',
    stockfishSkillLevel: 16,
    depthCap: 12,
    multiPvTopN: 2,
    blunderProbability: 0.03,
    preferredOpenings: ['Ruy Lopez', 'Nimzo-Indian Defense'],
    dialogue: {
      gameStart: ['Let us test your opening preparation.'],
      capture: ['Forcing sequence, exact calculation.'],
      blunder: ['Surprising—you caught me off-book.'],
      brilliant: ['That is an engine-approved resource!'],
      check: ['Check. Calculate accurately here.'],
      gameEnd: ['Strong fighting spirit. Review the turning point together.'],
    },
  },
  {
    id: 'gm-henrik',
    name: 'GM Henrik Lind',
    tier: 'Grandmaster',
    elo: 2780,
    archetype: 'strategist',
    bio: 'Deep prophylactic play with near-zero tactical oversight.',
    avatarUrl: '/src/assets/images/bot_strategist_1797976077377.jpg',
    initials: 'HL',
    stockfishSkillLevel: 19,
    depthCap: 16,
    multiPvTopN: 1,
    blunderProbability: 0.01,
    preferredOpenings: ['Ruy Lopez: Morphy Defense', 'English Opening'],
    dialogue: {
      gameStart: ['Precision over optimism. Let us begin.'],
      capture: ['Small concessions compound over twenty moves.'],
      blunder: ['Interesting—I underestimated that counterplay.'],
      brilliant: ['Impressive. That deserves an exclamation mark.'],
      check: ['Check.'],
      gameEnd: ['An instructive struggle. Check the critical swing in Analysis.'],
    },
  },
  {
    id: 'gm-solaris',
    name: 'Solaris Engine',
    tier: 'Grandmaster',
    elo: 3150,
    archetype: 'grinder',
    bio: 'Full-strength grandmaster calibration mirroring Stockfish tournament depth.',
    avatarUrl: '/src/assets/images/bot_grinder_1797976080234.jpg',
    initials: 'SE',
    stockfishSkillLevel: 20,
    depthCap: 18,
    multiPvTopN: 1,
    blunderProbability: 0,
    preferredOpenings: ['Réti Opening', 'Queen\'s Gambit'],
    dialogue: {
      gameStart: ['Optimal play initialized. White to move.'],
      capture: ['Material edge consolidated.'],
      blunder: ['Evaluation drift recorded.'],
      brilliant: ['Optimal tactical line found.'],
      check: ['Check.'],
      gameEnd: ['Match concluded. Full report available in Analysis.'],
    },
  },
];

export function pickDialogueLine(bot: ChessBot, trigger: DialogueTrigger): string {
  const pool = bot.dialogue[trigger];
  if (!pool || pool.length === 0) return '';
  return pool[Math.floor(Math.random() * pool.length)];
}

export function botTypingDelayMs(elo: number): number {
  if (elo < 800) return 380;
  if (elo < 1500) return 600;
  if (elo < 2200) return 850;
  return 1050;
}

export interface AdaptiveProfile {
  enabled: boolean;
  wins: number;
  losses: number;
  draws: number;
  streak: number; // +win streak, -loss streak
  avgAcpl: number;
  blunderRate: number;
  noiseAdjustment: number; // positive = easier, negative = tougher
  favoriteOpening: string;
}

export const DEFAULT_ADAPTIVE_PROFILE: AdaptiveProfile = {
  enabled: true,
  wins: 0,
  losses: 0,
  draws: 0,
  streak: 0,
  avgAcpl: 58,
  blunderRate: 0.14,
  noiseAdjustment: 0,
  favoriteOpening: 'Italian Game',
};
