import { type HistoryEntry, type PlayerRatings } from '../components/HomeDashboard';
import { type PlayerProfile, type RatingEvent } from './statsEngine';

export interface ProfilePrivacy {
  showOnlineStatus: boolean;
  showActivityFeed: boolean;
  allowFriendRequests: boolean;
  showGameHistory: boolean;
}

export interface ExtendedProfile extends PlayerProfile {
  avatarDataUrl: string | null;
  flair: string;
  bio: string;
  firstName: string;
  lastName: string;
  countryCode: string;
  location: string;
  language: string;
  profileViews: number;
  lastUsernameChangeMs: number | null;
  privacy: ProfilePrivacy;
}

export type AwardCategory = 'play' | 'puzzles' | 'learn' | 'activity' | 'passports';

export interface AwardItem {
  id: string;
  category: AwardCategory;
  title: string;
  description: string;
  emblem: string;
  earned: boolean;
  earnedDateLabel?: string;
  progressText?: string;
  flagEmoji?: string;
}

export interface ActivityComment {
  id: string;
  author: string;
  text: string;
  timestampMs: number;
}

export interface ActivityPost {
  id: string;
  kind: 'post' | 'streak' | 'win-streak' | 'game';
  title: string;
  body?: string;
  timestampMs: number;
  category?: string;
  opponentName?: string;
  opponentFlag?: string;
  result?: 'win' | 'loss' | 'draw';
  ratingAfter?: number;
  ratingDelta?: number;
  pgn?: string;
  resultsStrip?: Array<'win' | 'loss' | 'draw'>;
  likedByMe?: boolean;
  likes: number;
  comments: ActivityComment[];
}

export interface CountryEntry {
  code: string;
  name: string;
  flag: string;
}

export const FLAIR_OPTIONS = [
  { id: '', label: 'None', symbol: '' },
  { id: 'crown', label: 'Crown', symbol: '👑' },
  { id: 'flame', label: 'Fire', symbol: '🔥' },
  { id: 'bolt', label: 'Blitz Bolt', symbol: '⚡' },
  { id: 'target', label: 'Tactician', symbol: '🎯' },
  { id: 'trophy', label: 'Champion', symbol: '🏆' },
  { id: 'diamond', label: 'Diamond', symbol: '💎' },
  { id: 'swords', label: 'Fighter', symbol: '⚔️' },
  { id: 'shield', label: 'Defender', symbol: '🛡️' },
  { id: 'star', label: 'Rising Star', symbol: '⭐' },
  { id: 'pawn', label: 'Pawn Storm', symbol: '♟️' },
  { id: 'rocket', label: 'Bullet Rocket', symbol: '🚀' },
];

export const LANGUAGE_OPTIONS = [
  'English',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Arabic',
  'Japanese',
  'Russian',
  'Chinese',
];

export const PASSPORT_COUNTRIES: CountryEntry[] = [
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'AF', name: 'Afghanistan', flag: '🇦🇫' },
  { code: 'AL', name: 'Albania', flag: '🇦🇱' },
  { code: 'DZ', name: 'Algeria', flag: '🇩🇿' },
  { code: 'AO', name: 'Angola', flag: '🇦🇴' },
  { code: 'AR', name: 'Argentina', flag: '🇦🇷' },
  { code: 'AM', name: 'Armenia', flag: '🇦🇲' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'AT', name: 'Austria', flag: '🇦🇹' },
  { code: 'AZ', name: 'Azerbaijan', flag: '🇦🇿' },
  { code: 'BD', name: 'Bangladesh', flag: '🇧🇩' },
  { code: 'BY', name: 'Belarus', flag: '🇧🇾' },
  { code: 'BE', name: 'Belgium', flag: '🇧🇪' },
  { code: 'BJ', name: 'Benin', flag: '🇧🇯' },
  { code: 'BO', name: 'Bolivia', flag: '🇧🇴' },
  { code: 'BA', name: 'Bosnia & Herz.', flag: '🇧🇦' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷' },
  { code: 'BG', name: 'Bulgaria', flag: '🇧🇬' },
  { code: 'KH', name: 'Cambodia', flag: '🇰🇭' },
  { code: 'CM', name: 'Cameroon', flag: '🇨🇲' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'CL', name: 'Chile', flag: '🇨🇱' },
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  { code: 'CO', name: 'Colombia', flag: '🇨🇴' },
  { code: 'CR', name: 'Costa Rica', flag: '🇨🇷' },
  { code: 'HR', name: 'Croatia', flag: '🇭🇷' },
  { code: 'CU', name: 'Cuba', flag: '🇨🇺' },
  { code: 'CY', name: 'Cyprus', flag: '🇨🇾' },
  { code: 'CZ', name: 'Czechia', flag: '🇨🇿' },
  { code: 'DK', name: 'Denmark', flag: '🇩🇰' },
  { code: 'DO', name: 'Dominican Rep.', flag: '🇩🇴' },
  { code: 'EC', name: 'Ecuador', flag: '🇪🇨' },
  { code: 'EG', name: 'Egypt', flag: '🇪🇬' },
  { code: 'SV', name: 'El Salvador', flag: '🇸🇻' },
  { code: 'EE', name: 'Estonia', flag: '🇪🇪' },
  { code: 'ET', name: 'Ethiopia', flag: '🇪🇹' },
  { code: 'FI', name: 'Finland', flag: '🇫🇮' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'GE', name: 'Georgia', flag: '🇬🇪' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭' },
  { code: 'GR', name: 'Greece', flag: '🇬🇷' },
  { code: 'GT', name: 'Guatemala', flag: '🇬🇹' },
  { code: 'HN', name: 'Honduras', flag: '🇭🇳' },
  { code: 'HK', name: 'Hong Kong', flag: '🇭🇰' },
  { code: 'HU', name: 'Hungary', flag: '🇭🇺' },
  { code: 'IS', name: 'Iceland', flag: '🇮🇸' },
  { code: 'ID', name: 'Indonesia', flag: '🇮🇩' },
  { code: 'IR', name: 'Iran', flag: '🇮🇷' },
  { code: 'IQ', name: 'Iraq', flag: '🇮🇶' },
  { code: 'IE', name: 'Ireland', flag: '🇮🇪' },
  { code: 'IL', name: 'Israel', flag: '🇮🇱' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹' },
  { code: 'JM', name: 'Jamaica', flag: '🇯🇲' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'JO', name: 'Jordan', flag: '🇯🇴' },
  { code: 'KZ', name: 'Kazakhstan', flag: '🇰🇿' },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪' },
  { code: 'KW', name: 'Kuwait', flag: '🇰🇼' },
  { code: 'KG', name: 'Kyrgyzstan', flag: '🇰🇬' },
  { code: 'LA', name: 'Laos', flag: '🇱🇦' },
  { code: 'LV', name: 'Latvia', flag: '🇱🇻' },
  { code: 'LB', name: 'Lebanon', flag: '🇱🇧' },
  { code: 'LY', name: 'Libya', flag: '🇱🇾' },
  { code: 'LT', name: 'Lithuania', flag: '🇱🇹' },
  { code: 'LU', name: 'Luxembourg', flag: '🇱🇺' },
  { code: 'MG', name: 'Madagascar', flag: '🇲🇬' },
  { code: 'MY', name: 'Malaysia', flag: '🇲🇾' },
  { code: 'MT', name: 'Malta', flag: '🇲🇹' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽' },
  { code: 'MD', name: 'Moldova', flag: '🇲🇩' },
  { code: 'MN', name: 'Mongolia', flag: '🇲🇳' },
  { code: 'ME', name: 'Montenegro', flag: '🇲🇪' },
  { code: 'MA', name: 'Morocco', flag: '🇲🇦' },
  { code: 'MM', name: 'Myanmar', flag: '🇲🇲' },
  { code: 'NA', name: 'Namibia', flag: '🇳🇦' },
  { code: 'NP', name: 'Nepal', flag: '🇳🇵' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱' },
  { code: 'NZ', name: 'New Zealand', flag: '🇳🇿' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'MK', name: 'North Macedonia', flag: '🇲🇰' },
  { code: 'NO', name: 'Norway', flag: '🇳🇴' },
  { code: 'OM', name: 'Oman', flag: '🇴🇲' },
  { code: 'PK', name: 'Pakistan', flag: '🇵🇰' },
  { code: 'PS', name: 'Palestine', flag: '🇵🇸' },
  { code: 'PA', name: 'Panama', flag: '🇵🇦' },
  { code: 'PY', name: 'Paraguay', flag: '🇵🇾' },
  { code: 'PE', name: 'Peru', flag: '🇵🇪' },
  { code: 'PH', name: 'Philippines', flag: '🇵🇭' },
  { code: 'PL', name: 'Poland', flag: '🇵🇱' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹' },
  { code: 'PR', name: 'Puerto Rico', flag: '🇵🇷' },
  { code: 'QA', name: 'Qatar', flag: '🇶🇦' },
  { code: 'RO', name: 'Romania', flag: '🇷🇴' },
  { code: 'RU', name: 'Russia', flag: '🇷🇺' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦' },
  { code: 'RS', name: 'Serbia', flag: '🇷🇸' },
  { code: 'SG', name: 'Singapore', flag: '🇸🇬' },
  { code: 'SK', name: 'Slovakia', flag: '🇸🇰' },
  { code: 'SI', name: 'Slovenia', flag: '🇸🇮' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸' },
  { code: 'LK', name: 'Sri Lanka', flag: '🇱🇰' },
  { code: 'SD', name: 'Sudan', flag: '🇸🇩' },
  { code: 'SE', name: 'Sweden', flag: '🇸🇪' },
  { code: 'CH', name: 'Switzerland', flag: '🇨🇭' },
  { code: 'SY', name: 'Syria', flag: '🇸🇾' },
  { code: 'TW', name: 'Taiwan', flag: '🇹🇼' },
  { code: 'TH', name: 'Thailand', flag: '🇹🇭' },
  { code: 'TN', name: 'Tunisia', flag: '🇹🇳' },
  { code: 'TR', name: 'Türkiye', flag: '🇹🇷' },
  { code: 'UG', name: 'Uganda', flag: '🇺🇬' },
  { code: 'UA', name: 'Ukraine', flag: '🇺🇦' },
  { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪' },
  { code: 'UY', name: 'Uruguay', flag: '🇺🇾' },
  { code: 'UZ', name: 'Uzbekistan', flag: '🇺🇿' },
  { code: 'VE', name: 'Venezuela', flag: '🇻🇪' },
  { code: 'VN', name: 'Vietnam', flag: '🇻🇳' },
  { code: 'YE', name: 'Yemen', flag: '🇾🇪' },
  { code: 'ZM', name: 'Zambia', flag: '🇿🇲' },
  { code: 'ZW', name: 'Zimbabwe', flag: '🇿🇼' },
];

export function getCountryByCode(code: string): CountryEntry {
  const up = code.toUpperCase();
  return PASSPORT_COUNTRIES.find((c) => c.code === up) ?? { code: 'IN', name: 'India', flag: '🇮🇳' };
}

export function getFlairSymbol(flairId: string): string {
  return FLAIR_OPTIONS.find((f) => f.id === flairId)?.symbol ?? '';
}

function extKey(playerId: string) {
  return `gm_ext_profile_v1_${playerId}`;
}

function postsKey(playerId: string) {
  return `gm_activity_posts_v1_${playerId}`;
}

function reactionsKey(playerId: string) {
  return `gm_activity_reactions_v1_${playerId}`;
}

export function loadExtendedProfile(base: PlayerProfile): ExtendedProfile {
  try {
    const raw = localStorage.getItem(extKey(base.playerId));
    if (raw) {
      const p = JSON.parse(raw) as Partial<ExtendedProfile>;
      return {
        ...base,
        avatarDataUrl: typeof p.avatarDataUrl === 'string' ? p.avatarDataUrl : null,
        flair: typeof p.flair === 'string' ? p.flair : '',
        bio: typeof p.bio === 'string' ? p.bio : '',
        firstName: typeof p.firstName === 'string' ? p.firstName : '',
        lastName: typeof p.lastName === 'string' ? p.lastName : '',
        countryCode: typeof p.countryCode === 'string' ? p.countryCode : 'IN',
        location: typeof p.location === 'string' ? p.location : '',
        language: typeof p.language === 'string' ? p.language : 'English',
        profileViews: typeof p.profileViews === 'number' && Number.isFinite(p.profileViews) ? p.profileViews : 1,
        lastUsernameChangeMs: typeof p.lastUsernameChangeMs === 'number' ? p.lastUsernameChangeMs : null,
        privacy: {
          showOnlineStatus: p.privacy?.showOnlineStatus ?? true,
          showActivityFeed: p.privacy?.showActivityFeed ?? true,
          allowFriendRequests: p.privacy?.allowFriendRequests ?? true,
          showGameHistory: p.privacy?.showGameHistory ?? true,
        },
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...base,
    avatarDataUrl: null,
    flair: '',
    bio: '',
    firstName: '',
    lastName: '',
    countryCode: 'IN',
    location: '',
    language: 'English',
    profileViews: 1,
    lastUsernameChangeMs: null,
    privacy: {
      showOnlineStatus: true,
      showActivityFeed: true,
      allowFriendRequests: true,
      showGameHistory: true,
    },
  };
}

export function saveExtendedProfile(ext: ExtendedProfile): void {
  try {
    localStorage.setItem(
      extKey(ext.playerId),
      JSON.stringify({
        avatarDataUrl: ext.avatarDataUrl,
        flair: ext.flair,
        bio: ext.bio,
        firstName: ext.firstName,
        lastName: ext.lastName,
        countryCode: ext.countryCode,
        location: ext.location,
        language: ext.language,
        profileViews: ext.profileViews,
        lastUsernameChangeMs: ext.lastUsernameChangeMs,
        privacy: ext.privacy,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getPuzzleTier(puzzleRating: number): { name: string; color: string } {
  if (puzzleRating >= 2200) return { name: 'Master', color: '#E05249' };
  if (puzzleRating >= 1800) return { name: 'Diamond', color: '#4EC5F1' };
  if (puzzleRating >= 1500) return { name: 'Gold', color: '#F7C631' };
  if (puzzleRating >= 1200) return { name: 'Silver', color: '#C5C9CF' };
  return { name: 'Bronze', color: '#CD8C52' };
}

export function getLeagueInfo(ratings: PlayerRatings): { name: string; bg: string } {
  const best = Math.max(ratings.rapid, ratings.blitz, ratings.bullet);
  if (best >= 2000) return { name: 'Legend', bg: '#4E2A2A' };
  if (best >= 1600) return { name: 'Champion', bg: '#3E2D2F' };
  if (best >= 1200) return { name: 'Elite', bg: '#3D2E2C' };
  if (best >= 900) return { name: 'Crystal', bg: '#2C3745' };
  return { name: 'Stone', bg: '#35322F' };
}

export function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return '1 day ago';
  if (d < 30) return `${d} days ago`;
  const mo = Math.floor(d / 30);
  return mo === 1 ? '1 month ago' : `${mo} months ago`;
}

export function evaluateAwards(params: {
  history: HistoryEntry[];
  ratings: PlayerRatings;
  ratingEvents: RatingEvent[];
  streak: number;
  countryCode: string;
  joinedAtMs: number;
}): AwardItem[] {
  const { history, ratings, ratingEvents, streak, countryCode, joinedAtMs } = params;
  const wins = history.filter((h) => h.result === 'win');
  const draws = history.filter((h) => h.result === 'draw');
  const losses = history.filter((h) => h.result === 'loss');
  const blitzGames = history.filter((h) => h.category === 'Blitz').length;
  const bulletGames = history.filter((h) => h.category === 'Bullet').length;
  const rapidGames = history.filter((h) => h.category === 'Rapid').length;
  const dailyGames = history.filter((h) => h.category === 'Daily').length;
  const puzzleSolved = ratingEvents.filter((e) => e.mode === 'puzzles').length;
  const joinedLabel = formatShortDate(joinedAtMs);

  const hasPromo = wins.some((h) => /=/.test(h.pgn ?? ''));
  const hasMate = wins.some((h) => (h.resultReason ?? '').toLowerCase().includes('checkmate') || /#/.test(h.pgn ?? ''));
  const hasKnightMate = wins.some((h) => /N[^#]*#/.test(h.pgn ?? ''));
  const hasQueenMate = wins.some((h) => /Q[^#]*#/.test(h.pgn ?? ''));
  const hasRookMate = wins.some((h) => /R[^#]*#/.test(h.pgn ?? ''));
  const hasBishopMate = wins.some((h) => /B[^#]*#/.test(h.pgn ?? ''));
  const hasPawnMate = wins.some((h) => /[a-h][18][^#]*#|[a-h]x?[a-h]?[1-8]#/.test(h.pgn ?? ''));

  const awards: AwardItem[] = [
    // Play
    {
      id: 'first-win',
      category: 'play',
      title: 'First Win',
      description: 'Win your first chess game.',
      emblem: 'first-win',
      earned: wins.length >= 1,
      earnedDateLabel: wins[0]?.dateLabel || (wins.length >= 1 ? joinedLabel : undefined),
      progressText: `${Math.min(1, wins.length)} / 1 win`,
    },
    {
      id: 'first-draw',
      category: 'play',
      title: 'First Draw',
      description: 'Finish a game in a draw.',
      emblem: 'first-draw',
      earned: draws.length >= 1,
      earnedDateLabel: draws[0]?.dateLabel,
      progressText: `${Math.min(1, draws.length)} / 1 draw`,
    },
    {
      id: 'first-loss',
      category: 'play',
      title: 'First Loss',
      description: 'Every grandmaster learns from a tough game.',
      emblem: 'first-loss',
      earned: losses.length >= 1,
      earnedDateLabel: losses[0]?.dateLabel,
      progressText: `${Math.min(1, losses.length)} / 1 loss`,
    },
    {
      id: 'back-rank-mate',
      category: 'play',
      title: 'Back Rank Mate',
      description: 'Deliver checkmate in a completed game.',
      emblem: 'back-rank',
      earned: hasMate,
      earnedDateLabel: hasMate ? wins[0]?.dateLabel : undefined,
      progressText: hasMate ? 'Completed' : '0 / 1 checkmate',
    },
    {
      id: 'promotion-mate',
      category: 'play',
      title: 'Promotion Mate',
      description: 'Promote a pawn on the way to victory.',
      emblem: 'promotion',
      earned: hasPromo,
      earnedDateLabel: hasPromo ? wins[0]?.dateLabel : undefined,
      progressText: hasPromo ? 'Completed' : 'Promote a pawn to win',
    },
    {
      id: 'rapid-1000',
      category: 'play',
      title: 'Rapid Rating 1000',
      description: 'Reach a Rapid rating of 1000 or higher.',
      emblem: 'rating-rapid',
      earned: ratings.rapid >= 1000,
      earnedDateLabel: ratings.rapid >= 1000 ? joinedLabel : undefined,
      progressText: `${ratings.rapid} / 1000`,
    },
    {
      id: 'daily-900',
      category: 'play',
      title: 'Daily Rating 900',
      description: 'Reach a Daily rating of 900 or higher.',
      emblem: 'rating-daily',
      earned: ratings.daily >= 900,
      earnedDateLabel: ratings.daily >= 900 ? joinedLabel : undefined,
      progressText: `${ratings.daily} / 900`,
    },
    {
      id: 'blitz-600',
      category: 'play',
      title: 'Blitz Rating 600',
      description: 'Reach a Blitz rating of 600 or higher.',
      emblem: 'rating-blitz',
      earned: ratings.blitz >= 600,
      earnedDateLabel: ratings.blitz >= 600 ? joinedLabel : undefined,
      progressText: `${ratings.blitz} / 600`,
    },
    {
      id: 'bullet-200',
      category: 'play',
      title: 'Bullet Rating 200',
      description: 'Reach a Bullet rating of 200 or higher.',
      emblem: 'rating-bullet',
      earned: ratings.bullet >= 200,
      earnedDateLabel: ratings.bullet >= 200 ? joinedLabel : undefined,
      progressText: `${ratings.bullet} / 200`,
    },
    {
      id: 'blitz-500-games',
      category: 'play',
      title: '500 Blitz Games',
      description: 'Complete 500 Blitz games.',
      emblem: 'games-blitz',
      earned: blitzGames >= 500,
      progressText: `${blitzGames} / 500 games`,
    },
    {
      id: 'bullet-50-games',
      category: 'play',
      title: '50 Bullet Games',
      description: 'Complete 50 Bullet games.',
      emblem: 'games-bullet',
      earned: bulletGames >= 50,
      progressText: `${bulletGames} / 50 games`,
    },
    {
      id: 'rapid-500-games',
      category: 'play',
      title: '500 Rapid Games',
      description: 'Complete 500 Rapid games.',
      emblem: 'games-rapid',
      earned: rapidGames >= 500,
      progressText: `${rapidGames} / 500 games`,
    },
    {
      id: 'daily-25-games',
      category: 'play',
      title: '25 Daily Games',
      description: 'Complete 25 Daily games.',
      emblem: 'games-daily',
      earned: dailyGames >= 25,
      progressText: `${dailyGames} / 25 games`,
    },
    {
      id: 'knight-mate',
      category: 'play',
      title: 'Knight Mate',
      description: 'Win by checkmate with a Knight.',
      emblem: 'knight-mate',
      earned: hasKnightMate,
      progressText: hasKnightMate ? 'Completed' : 'Checkmate with N',
    },
    {
      id: 'queen-mate',
      category: 'play',
      title: 'Queen Mate',
      description: 'Win by checkmate with a Queen.',
      emblem: 'queen-mate',
      earned: hasQueenMate,
      progressText: hasQueenMate ? 'Completed' : 'Checkmate with Q',
    },
    {
      id: 'rook-mate',
      category: 'play',
      title: 'Rook Mate',
      description: 'Win by checkmate with a Rook.',
      emblem: 'rook-mate',
      earned: hasRookMate,
      progressText: hasRookMate ? 'Completed' : 'Checkmate with R',
    },
    {
      id: 'bishop-mate',
      category: 'play',
      title: 'Bishop Mate',
      description: 'Win by checkmate with a Bishop.',
      emblem: 'bishop-mate',
      earned: hasBishopMate,
      progressText: hasBishopMate ? 'Completed' : 'Checkmate with B',
    },
    {
      id: 'pawn-mate',
      category: 'play',
      title: 'Pawn Mate',
      description: 'Win by checkmate with a Pawn.',
      emblem: 'pawn-mate',
      earned: hasPawnMate,
      progressText: hasPawnMate ? 'Completed' : 'Checkmate with pawn',
    },

    // Puzzles
    {
      id: 'silver-lining',
      category: 'puzzles',
      title: 'Silver Lining',
      description: 'Reach Silver puzzle tier (1200+).',
      emblem: 'puzzle-silver',
      earned: ratings.puzzle >= 1200,
      earnedDateLabel: ratings.puzzle >= 1200 ? joinedLabel : undefined,
      progressText: `${ratings.puzzle} / 1200`,
    },
    {
      id: 'daily-100-puzzles',
      category: 'puzzles',
      title: '100 Daily Puzzles',
      description: 'Solve 100 puzzles on your ladder.',
      emblem: 'puzzle-100',
      earned: puzzleSolved >= 100,
      progressText: `${puzzleSolved} / 100 solved`,
    },
    {
      id: 'puzzle-battles-10',
      category: 'puzzles',
      title: '10 Puzzle Battles',
      description: 'Play 10 competitive puzzle runs.',
      emblem: 'puzzle-battle',
      earned: puzzleSolved >= 10,
      progressText: `${Math.min(10, puzzleSolved)} / 10`,
    },
    {
      id: 'puzzle-rush-10',
      category: 'puzzles',
      title: '10 Puzzle Rush',
      description: 'Reach a streak of 10 puzzles solved.',
      emblem: 'puzzle-rush',
      earned: puzzleSolved >= 25,
      progressText: `${Math.min(25, puzzleSolved)} / 25`,
    },

    // Learn
    {
      id: 'all-fundamentals',
      category: 'learn',
      title: 'All Fundamentals Skills',
      description: 'Explore core chess fundamentals in Learn.',
      emblem: 'learn-fund',
      earned: history.length >= 1,
      earnedDateLabel: history.length >= 1 ? joinedLabel : undefined,
      progressText: history.length >= 1 ? 'Completed' : '0 / 1',
    },
    {
      id: 'coach-10',
      category: 'learn',
      title: '10 Coach Games',
      description: 'Play 10 guided games with Coach.',
      emblem: 'learn-coach',
      earned: false,
      progressText: '0 / 10',
    },
    {
      id: 'endgame-3',
      category: 'learn',
      title: '3 Endgame Skills',
      description: 'Master 3 endgame lessons.',
      emblem: 'learn-endgame',
      earned: false,
      progressText: '0 / 3',
    },
    {
      id: 'openings-3',
      category: 'learn',
      title: '3 Openings Skills',
      description: 'Study 3 opening principles.',
      emblem: 'learn-opening',
      earned: false,
      progressText: '0 / 3',
    },
    {
      id: 'strategy-3',
      category: 'learn',
      title: '3 Strategy Skills',
      description: 'Study 3 strategy guides.',
      emblem: 'learn-strategy',
      earned: false,
      progressText: '0 / 3',
    },
    {
      id: 'tactics-3',
      category: 'learn',
      title: '3 Tactics Skills',
      description: 'Complete 3 tactical motifs.',
      emblem: 'learn-tactics',
      earned: false,
      progressText: '0 / 3',
    },

    // Activity
    {
      id: 'streak-1',
      category: 'activity',
      title: '1 Day Streak',
      description: 'Play or solve puzzles for 1 day.',
      emblem: 'streak-1',
      earned: streak >= 1,
      earnedDateLabel: streak >= 1 ? joinedLabel : undefined,
      progressText: `${Math.min(1, streak)} / 1 day`,
    },
    {
      id: 'streak-7',
      category: 'activity',
      title: '7 Day Streak',
      description: 'Keep your chess streak alive for 7 days.',
      emblem: 'streak-7',
      earned: streak >= 7,
      earnedDateLabel: streak >= 7 ? joinedLabel : undefined,
      progressText: `${streak} / 7 days`,
    },
    {
      id: 'streak-30',
      category: 'activity',
      title: '30 Day Streak',
      description: 'Stay consistent for 30 straight days.',
      emblem: 'streak-30',
      earned: streak >= 30,
      progressText: `${streak} / 30 days`,
    },
  ];

  // Passports: unlocked for own country + every opponent country flag played
  const unlockedFlags = new Set<string>([countryCode.toUpperCase()]);
  for (const h of history) {
    if (h.flag) unlockedFlags.add(h.flag.toUpperCase());
  }

  for (const c of PASSPORT_COUNTRIES) {
    const earned = unlockedFlags.has(c.code.toUpperCase());
    awards.push({
      id: `passport-${c.code.toLowerCase()}`,
      category: 'passports',
      title: c.name,
      description: `Play a game with someone from ${c.name}.`,
      emblem: 'passport',
      earned,
      earnedDateLabel: earned ? joinedLabel : undefined,
      progressText: earned ? 'Collected' : 'Play an opponent from here',
      flagEmoji: c.flag,
    });
  }

  return awards;
}

export function loadUserActivityPosts(playerId: string): ActivityPost[] {
  try {
    const raw = localStorage.getItem(postsKey(playerId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserActivityPosts(playerId: string, posts: ActivityPost[]): void {
  try {
    localStorage.setItem(postsKey(playerId), JSON.stringify(posts.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

interface ActivityReactionMap {
  [postId: string]: { liked: boolean; comments: ActivityComment[] };
}

export function loadActivityReactions(playerId: string): ActivityReactionMap {
  try {
    const raw = localStorage.getItem(reactionsKey(playerId));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveActivityReactions(playerId: string, map: ActivityReactionMap): void {
  try {
    localStorage.setItem(reactionsKey(playerId), JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function buildMergedActivityFeed(params: {
  playerId: string;
  history: HistoryEntry[];
  ratings: PlayerRatings;
  streak: number;
  onlyPosts: boolean;
}): ActivityPost[] {
  const { playerId, history, ratings, streak, onlyPosts } = params;
  const userPosts = loadUserActivityPosts(playerId);
  const reactions = loadActivityReactions(playerId);

  const items: ActivityPost[] = userPosts.map((p) => {
    const rx = reactions[p.id];
    return {
      ...p,
      likedByMe: rx?.liked ?? p.likedByMe ?? false,
      likes: (rx?.liked ? 1 : 0),
      comments: rx?.comments ?? p.comments ?? [],
    };
  });

  if (!onlyPosts) {
    if (streak >= 2) {
      const id = `auto-streak-${streak}`;
      const rx = reactions[id];
      items.push({
        id,
        kind: 'streak',
        title: `${streak} Day Streak!`,
        timestampMs: Date.now() - 3_600_000,
        likedByMe: rx?.liked ?? false,
        likes: rx?.liked ? 1 : 0,
        comments: rx?.comments ?? [],
      });
    }

    const recentWins = history.slice(0, 7);
    const winCount = recentWins.filter((g) => g.result === 'win').length;
    if (winCount >= 2) {
      const id = `auto-winstreak-${history.length}-${winCount}`;
      const rx = reactions[id];
      items.push({
        id,
        kind: 'win-streak',
        title: `Won ${winCount} Games!`,
        timestampMs: history[0]?.timestampMs ?? Date.now() - 7_200_000,
        category: history[0]?.category ?? 'Blitz',
        ratingAfter:
          history[0]?.category === 'Bullet'
            ? ratings.bullet
            : history[0]?.category === 'Rapid'
              ? ratings.rapid
              : history[0]?.category === 'Daily'
                ? ratings.daily
                : ratings.blitz,
        ratingDelta: recentWins.reduce((s, g) => s + (g.ratingDelta ?? 0), 0),
        resultsStrip: recentWins.map((g) => g.result).reverse(),
        likedByMe: rx?.liked ?? false,
        likes: rx?.liked ? 1 : 0,
        comments: rx?.comments ?? [],
      });
    }

    for (const h of history.slice(0, 12)) {
      const id = `auto-game-${h.id}`;
      const rx = reactions[id];
      items.push({
        id,
        kind: 'game',
        title:
          h.result === 'win'
            ? 'Won a Game!'
            : h.result === 'draw'
              ? 'Drew a Game!'
              : 'Played a Game',
        timestampMs: h.timestampMs ?? Date.now() - 86_400_000,
        category: h.category,
        opponentName: h.opponentName,
        opponentFlag: h.flag,
        result: h.result,
        ratingDelta: h.ratingDelta,
        ratingAfter:
          h.category === 'Bullet'
            ? ratings.bullet
            : h.category === 'Rapid'
              ? ratings.rapid
              : h.category === 'Daily'
                ? ratings.daily
                : ratings.blitz,
        pgn: h.pgn,
        likedByMe: rx?.liked ?? false,
        likes: rx?.liked ? 1 : 0,
        comments: rx?.comments ?? [],
      });
    }
  }

  return items.sort((a, b) => b.timestampMs - a.timestampMs);
}
