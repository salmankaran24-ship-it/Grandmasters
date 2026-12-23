import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Eye,
  Filter,
  Flame,
  Globe,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Puzzle,
  QrCode,
  Search,
  Send,
  Share2,
  Shield,
  Star,
  Sun,
  ThumbsUp,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
  Zap,
  Cloud,
  LogOut,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { deleteCloudPost, saveCloudPost } from '../lib/firebase';
import { STARTING_FEN, parseFen, parsePgn, applyMove } from '../engine/chessEngine';
import { type HistoryEntry, type PlayerRatings } from './HomeDashboard';
import { type RatingEvent, type StatsMode } from '../engine/statsEngine';
import {
  type ActivityPost,
  type AwardCategory,
  type AwardItem,
  type ExtendedProfile,
  FLAIR_OPTIONS,
  LANGUAGE_OPTIONS,
  PASSPORT_COUNTRIES,
  buildMergedActivityFeed,
  evaluateAwards,
  formatRelativeTime,
  formatShortDate,
  getCountryByCode,
  getFlairSymbol,
  getLeagueInfo,
  getPuzzleTier,
  loadActivityReactions,
  loadUserActivityPosts,
  saveActivityReactions,
  saveUserActivityPosts,
} from '../engine/profileEngine';
import { AwardEmblem } from './AwardEmblem';

interface ProfileViewProps {
  profile: ExtendedProfile;
  ratings: PlayerRatings;
  ratingEvents: RatingEvent[];
  history: HistoryEntry[];
  streak: number;
  friendsCount: number;
  onUpdateProfile: (next: ExtendedProfile) => void;
  onClose: () => void;
  onOpenRatings: (mode?: StatsMode) => void;
  onOpenFriends: (subView?: 'menu' | 'challenge' | 'qr') => void;
  onReviewGame: (entry: HistoryEntry) => void;
  onToast: (msg: string) => void;
}

type SubView = 'main' | 'awards' | 'history';

const MiniChessPreview: React.FC<{ pgn?: string }> = ({ pgn }) => {
  const squares = useMemo(() => {
    let pos = parseFen(STARTING_FEN).position!;
    if (pgn) {
      try {
        const parsed = parsePgn(pgn);
        for (const m of parsed.moves.slice(0, 40)) {
          pos = applyMove(pos, m);
        }
      } catch {
        // fallback to start position
      }
    }
    return pos.board;
  }, [pgn]);

  const glyph = (type: string, color: string) => {
    const map: Record<string, string> = {
      wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
      bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟',
    };
    return map[`${color}${type}`] ?? '';
  };

  return (
    <div className="w-[96px] h-[96px] rounded-md overflow-hidden grid grid-cols-8 grid-rows-8 shrink-0 border border-white/10 shadow">
      {squares.map((sq, idx) => {
        const r = Math.floor(idx / 8);
        const c = idx % 8;
        const isLight = (r + c) % 2 === 0;
        return (
          <div
            key={idx}
            className="flex items-center justify-center text-[9px] leading-none select-none"
            style={{
              backgroundColor: isLight ? '#EBECD0' : '#739552',
              color: sq?.color === 'w' ? '#FFFFFF' : '#1E1D1A',
              textShadow: sq?.color === 'w' ? '0 0 1px rgba(0,0,0,0.85)' : undefined,
            }}
          >
            {sq ? glyph(sq.type, sq.color) : ''}
          </div>
        );
      })}
    </div>
  );
};

function ModeIcon({ category, className = 'w-4 h-4' }: { category: string; className?: string }) {
  if (category === 'Blitz') return <Zap className={`${className} text-[#F7C631] fill-[#F7C631]`} />;
  if (category === 'Bullet') return <Flame className={`${className} text-[#E3A02B] fill-[#E3A02B]`} />;
  if (category === 'Daily' || category === 'Classical') return <Sun className={`${className} text-[#F7C631] fill-[#F7C631]`} />;
  return <Clock className={`${className} text-[#81B64C]`} />;
}

const ProfileAvatarBox: React.FC<{
  avatarDataUrl: string | null;
  sizeClass?: string;
  onClick?: () => void;
}> = ({ avatarDataUrl, sizeClass = 'w-[76px] h-[76px]', onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`${sizeClass} rounded-xl bg-[#D6D4CF] border-[3px] border-[#262421] shadow-lg overflow-hidden flex items-center justify-center shrink-0 relative group cursor-pointer`}
    aria-label="Change profile photo"
  >
    {avatarDataUrl ? (
      <img src={avatarDataUrl} alt="Profile avatar" className="w-full h-full object-cover" />
    ) : (
      <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" aria-hidden="true">
        <path
          d="M20 7c-2.6 0-4.6 2-4.6 4.5 0 1 .3 1.9.9 2.6-2.2 1.2-3.6 3.5-3.6 6.1 0 2.2 1 4.2 2.7 5.5-3.6 1.3-7.9 5.5-7.9 11.3h25c0-5.8-4.3-10-7.9-11.3 1.7-1.3 2.7-3.3 2.7-5.5 0-2.6-1.4-4.9-3.6-6.1.6-.7.9-1.6.9-2.6C24.6 9 22.6 7 20 7z"
          fill="#F4F3EF"
          stroke="#A6A39D"
          strokeWidth="1.4"
        />
      </svg>
    )}
  </button>
);

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  ratings,
  ratingEvents,
  history,
  streak,
  friendsCount,
  onUpdateProfile,
  onClose,
  onOpenRatings,
  onOpenFriends,
  onReviewGame,
  onToast,
}) => {
  const { user, authBusy, signInWithGoogle, signOutUser } = useFirebase();
  const [subView, setSubView] = useState<SubView>('main');

  // Edit Profile White Sheet + nested modals (video 2:06–2:18)
  const [editOpen, setEditOpen] = useState(false);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [usernameModalOpen, setUsernameModalOpen] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState(profile.displayName);
  const [flairOpen, setFlairOpen] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  const [countryQuery, setCountryQuery] = useState('');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [bioDraft, setBioDraft] = useState(profile.bio);
  const [firstDraft, setFirstDraft] = useState(profile.firstName);
  const [lastDraft, setLastDraft] = useState(profile.lastName);
  const [locationDraft, setLocationDraft] = useState(profile.location);
  const [editingField, setEditingField] = useState<'bio' | 'first' | 'last' | 'location' | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Awards subview state
  const [awardTab, setAwardTab] = useState<AwardCategory>('play');
  const [awardFilter, setAwardFilter] = useState<'all' | 'earned' | 'locked'>('all');
  const [awardSearchOpen, setAwardSearchOpen] = useState(false);
  const [awardQuery, setAwardQuery] = useState('');
  const [selectedAward, setSelectedAward] = useState<AwardItem | null>(null);

  // History subview state
  const [historySearchOpen, setHistorySearchOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');

  // Activity feed state
  const [onlyPosts, setOnlyPosts] = useState(false);
  const [activityMenuOpen, setActivityMenuOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [postText, setPostText] = useState('');
  const [feedVersion, setFeedVersion] = useState(0);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const country = getCountryByCode(profile.countryCode);
  const flairSymbol = getFlairSymbol(profile.flair);
  const puzzleTier = getPuzzleTier(ratings.puzzle);
  const league = getLeagueInfo(ratings);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();

  // Increment real profile view count once per mount
  const bumpedRef = useRef(false);
  useEffect(() => {
    if (bumpedRef.current) return;
    bumpedRef.current = true;
    onUpdateProfile({ ...profile, profileViews: (profile.profileViews || 0) + 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allAwards = useMemo(
    () =>
      evaluateAwards({
        history,
        ratings,
        ratingEvents,
        streak,
        countryCode: profile.countryCode,
        joinedAtMs: profile.joinedAtMs,
      }),
    [history, ratings, ratingEvents, streak, profile.countryCode, profile.joinedAtMs]
  );

  const earnedAwards = useMemo(
    () => allAwards.filter((a) => a.earned),
    [allAwards]
  );

  const awardCounts = useMemo(() => {
    const map: Record<AwardCategory, number> = {
      play: 0,
      puzzles: 0,
      learn: 0,
      activity: 0,
      passports: 0,
    };
    for (const a of allAwards) {
      if (a.earned) map[a.category] += 1;
    }
    return map;
  }, [allAwards]);

  const filteredAwardsByCategory = useMemo(() => {
    const q = awardQuery.trim().toLowerCase();
    const list = allAwards.filter((a) => {
      if (awardFilter === 'earned' && !a.earned) return false;
      if (awardFilter === 'locked' && a.earned) return false;
      if (q && !a.title.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q)) return false;
      return true;
    });
    const grouped: Record<AwardCategory, AwardItem[]> = {
      play: [],
      puzzles: [],
      learn: [],
      activity: [],
      passports: [],
    };
    for (const a of list) grouped[a.category].push(a);
    return grouped;
  }, [allAwards, awardFilter, awardQuery]);

  const feedItems = useMemo(
    () =>
      buildMergedActivityFeed({
        playerId: profile.playerId,
        history,
        ratings,
        streak,
        onlyPosts,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile.playerId, history, ratings, streak, onlyPosts, feedVersion]
  );

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('Please choose an image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          onUpdateProfile({ ...profile, avatarDataUrl: dataUrl });
          setPhotoMenuOpen(false);
          onToast('Profile photo updated!');
        }
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveUsername = () => {
    const clean = usernameDraft.trim().slice(0, 24);
    if (!clean) {
      onToast('Username cannot be empty.');
      return;
    }
    onUpdateProfile({
      ...profile,
      displayName: clean,
      lastUsernameChangeMs: Date.now(),
    });
    setUsernameModalOpen(false);
    onToast('Username updated!');
  };

  const handleCreatePost = () => {
    const text = postText.trim();
    if (!text) return;
    const existing = loadUserActivityPosts(profile.playerId);
    const nextPost: ActivityPost = {
      id: `post-${Date.now()}`,
      kind: 'post',
      title: text,
      timestampMs: Date.now(),
      likes: 0,
      likedByMe: false,
      comments: [],
    };
    saveUserActivityPosts(profile.playerId, [nextPost, ...existing]);
    if (user?.uid) {
      saveCloudPost(user.uid, nextPost).catch(() => {});
    }
    setPostText('');
    setCreatePostOpen(false);
    setFeedVersion((v) => v + 1);
    onToast('Post published!');
  };

  const handleDeletePost = (id: string) => {
    const existing = loadUserActivityPosts(profile.playerId).filter((p) => p.id !== id);
    saveUserActivityPosts(profile.playerId, existing);
    if (user?.uid) {
      deleteCloudPost(user.uid, id).catch(() => {});
    }
    setFeedVersion((v) => v + 1);
    onToast('Post deleted');
  };

  const handleToggleLike = (id: string) => {
    const map = loadActivityReactions(profile.playerId);
    const cur = map[id] ?? { liked: false, comments: [] };
    map[id] = { ...cur, liked: !cur.liked };
    saveActivityReactions(profile.playerId, map);
    setFeedVersion((v) => v + 1);
  };

  const handleAddComment = (id: string) => {
    const text = commentDraft.trim();
    if (!text) return;
    const map = loadActivityReactions(profile.playerId);
    const cur = map[id] ?? { liked: false, comments: [] };
    map[id] = {
      ...cur,
      comments: [
        ...cur.comments,
        {
          id: `c-${Date.now()}`,
          author: profile.displayName,
          text,
          timestampMs: Date.now(),
        },
      ],
    };
    saveActivityReactions(profile.playerId, map);
    setCommentDraft('');
    setFeedVersion((v) => v + 1);
  };

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.opponentName.toLowerCase().includes(q) ||
        h.category.toLowerCase().includes(q) ||
        h.result.toLowerCase().includes(q)
    );
  }, [history, historyQuery]);

  // === SUBVIEW: FULL AWARDS (matches video 0:23–1:20) ===
  if (subView === 'awards') {
    const categories: Array<{ id: AwardCategory; label: string }> = [
      { id: 'play', label: 'Play' },
      { id: 'puzzles', label: 'Puzzles' },
      { id: 'learn', label: 'Learn' },
      { id: 'activity', label: 'Activity' },
      { id: 'passports', label: 'Passports' },
    ];
    const sectionOrder = [
      awardTab,
      ...categories.map((c) => c.id).filter((id) => id !== awardTab),
    ];

    return (
      <div className="fixed inset-0 z-50 bg-[#2C2A27] text-white flex flex-col overflow-hidden">
        <header className="h-12 bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setSubView('main')}
            aria-label="Back to profile"
            className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-[15px] font-extrabold">Awards</span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() =>
                setAwardFilter((f) => (f === 'all' ? 'earned' : f === 'earned' ? 'locked' : 'all'))
              }
              title={`Filter: ${awardFilter}`}
              className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
                awardFilter === 'all'
                  ? 'text-[#BABABA] hover:bg-white/10'
                  : 'text-[#81B64C] bg-[#81B64C]/15'
              }`}
            >
              <Filter className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAwardSearchOpen((v) => !v)}
              aria-label="Search awards"
              className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#BABABA] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </header>

        {awardSearchOpen && (
          <div className="px-3 py-2 bg-[#262421] border-b border-white/[0.06] shrink-0">
            <input
              type="text"
              value={awardQuery}
              onChange={(e) => setAwardQuery(e.target.value)}
              placeholder="Search awards or country passports..."
              className="w-full h-9 px-3 rounded-lg bg-[#383531] text-sm text-white placeholder-[#8B8987] outline-none"
            />
          </div>
        )}

        {/* Sticky Category Bar matching 0:23 */}
        <div className="bg-[#262421] border-b border-white/[0.07] px-3 py-2 flex items-center gap-4 overflow-x-auto no-scrollbar shrink-0">
          {categories.map((c) => {
            const active = awardTab === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setAwardTab(c.id)}
                className={`inline-flex items-center gap-1.5 text-[13px] font-extrabold whitespace-nowrap cursor-pointer pb-1 border-b-2 transition-colors ${
                  active ? 'text-white border-[#81B64C]' : 'text-[#9D9A94] border-transparent hover:text-white'
                }`}
              >
                <span>{c.label}</span>
                <span className="text-[11px] font-bold text-[#8E8B86] tabular-nums">
                  {awardCounts[c.id]}
                </span>
              </button>
            );
          })}
          {awardFilter !== 'all' && (
            <span className="ml-auto text-[11px] font-bold text-[#81B64C] capitalize whitespace-nowrap">
              {awardFilter}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-6">
          {sectionOrder.map((cat) => {
            const items = filteredAwardsByCategory[cat];
            if (items.length === 0) return null;
            const label = categories.find((c) => c.id === cat)?.label ?? cat;
            return (
              <section key={cat} className="space-y-2.5">
                <div className="flex items-center gap-2 px-0.5">
                  <h3 className="text-[14px] font-extrabold text-white">{label}</h3>
                  <span className="text-[11.5px] font-bold text-[#9D9A94] tabular-nums">
                    {awardCounts[cat]}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                  {items.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAward(a)}
                      className="rounded-xl bg-[#383531] hover:bg-[#423F3A] px-2 py-3 flex flex-col items-center justify-between gap-2 text-center cursor-pointer transition-colors relative"
                    >
                      {a.earned && (
                        <span className="absolute -top-1 right-1 text-[9px] font-black text-white bg-[#CA3431] px-1 rounded">
                          New
                        </span>
                      )}
                      <AwardEmblem emblem={a.emblem} earned={a.earned} flagEmoji={a.flagEmoji} size="sm" />
                      <span className={`text-[10.5px] font-bold leading-tight line-clamp-2 ${a.earned ? 'text-white' : 'text-[#8E8B86]'}`}>
                        {a.title}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {selectedAward && (
          <div
            className="fixed inset-0 z-[60] bg-black/65 flex items-center justify-center p-4"
            onClick={() => setSelectedAward(null)}
          >
            <div
              className="w-full max-w-xs rounded-2xl bg-[#262421] border border-[#3D3B38] p-5 text-center space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center">
                <AwardEmblem
                  emblem={selectedAward.emblem}
                  earned={selectedAward.earned}
                  flagEmoji={selectedAward.flagEmoji}
                  size="lg"
                />
              </div>
              <div className="space-y-1">
                <h4 className="text-[17px] font-extrabold text-white">{selectedAward.title}</h4>
                <p className="text-[12.5px] text-[#BABABA]">{selectedAward.description}</p>
              </div>
              <div className="text-[12px] font-bold tabular-nums">
                {selectedAward.earned ? (
                  <span className="text-[#81B64C]">
                    Unlocked{selectedAward.earnedDateLabel ? ` · ${selectedAward.earnedDateLabel}` : ''}
                  </span>
                ) : (
                  <span className="text-[#9D9A94]">{selectedAward.progressText || 'Locked'}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedAward(null)}
                className="w-full h-10 rounded-xl bg-[#383531] hover:bg-[#46433E] text-white text-sm font-extrabold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // === SUBVIEW: FULL GAME HISTORY (matches video 1:31–1:35) ===
  if (subView === 'history') {
    return (
      <div className="fixed inset-0 z-50 bg-[#2C2A27] text-white flex flex-col overflow-hidden">
        <header className="h-12 bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setSubView('main')}
            aria-label="Back to profile"
            className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-[15px] font-extrabold">Game History</span>
          <button
            type="button"
            onClick={() => setHistorySearchOpen((v) => !v)}
            aria-label="Search games"
            className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#BABABA] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </header>

        {historySearchOpen && (
          <div className="px-3 py-2 bg-[#262421] border-b border-white/[0.06] shrink-0">
            <input
              type="text"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Search opponent, mode, or result..."
              className="w-full h-9 px-3 rounded-lg bg-[#383531] text-sm text-white placeholder-[#8B8987] outline-none"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06] max-w-[920px] w-full mx-auto">
          {filteredHistory.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#9D9A94]">No games found.</div>
          ) : (
            filteredHistory.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onReviewGame(g)}
                className="w-full px-4 py-3 flex items-center gap-3 hover:bg-white/[0.04] text-left cursor-pointer"
              >
                <ModeIcon category={g.category} />
                <div className="w-7 h-7 rounded bg-[#D6D4CF] flex items-center justify-center text-[#5A5753] text-xs font-black shrink-0">
                  ♟
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-bold text-white truncate">
                    {g.opponentName}{' '}
                    <span className="text-[#9D9A94] font-semibold">({g.opponentElo})</span>
                  </div>
                  <div className="text-[11px] text-[#9D9A94]">{g.dateLabel} · {g.category}</div>
                </div>
                <span
                  className={`w-5 h-5 rounded flex items-center justify-center text-[11px] font-black text-white shrink-0 ${
                    g.result === 'win'
                      ? 'bg-[#81B64C]'
                      : g.result === 'loss'
                        ? 'bg-[#CA3431]'
                        : 'bg-[#7A7772]'
                  }`}
                >
                  {g.result === 'win' ? '+' : g.result === 'loss' ? '−' : '='}
                </span>
                <span className="w-7 h-7 rounded-md bg-[#81B64C] flex items-center justify-center text-white shrink-0">
                  <Star className="w-3.5 h-3.5 fill-white" />
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    );
  }

  // === MAIN PROFILE SCREEN (matches video 0:07–1:58) ===
  return (
    <div className="fixed inset-0 z-50 bg-[#2C2A27] text-white flex flex-col overflow-hidden">
      {/* Hidden real file inputs for Choose Photo / Take Photo */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFilePicked}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={handleFilePicked}
      />

      <div className="flex-1 overflow-y-auto pb-10">
        {/* Green Checkerboard Hero Banner matching 0:07 */}
        <div
          className="relative w-full h-[126px] sm:h-[148px] overflow-hidden"
          style={{
            backgroundImage:
              'linear-gradient(45deg, #739552 25%, #EBECD0 25%, #EBECD0 50%, #739552 50%, #739552 75%, #EBECD0 75%, #EBECD0)',
            backgroundSize: '64px 64px',
          }}
        >
          {/* Subtle bottom fade and silhouette row like 0:07 */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/15 to-[#2C2A27]" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-center gap-6 sm:gap-10 opacity-20 pointer-events-none select-none text-[54px] sm:text-[66px] leading-none text-black">
            <span>♜</span><span>♞</span><span>♝</span><span>♛</span><span>♚</span><span>♝</span><span>♞</span><span>♜</span>
          </div>

          {/* Overlay controls: Close left, QR + Edit Pencil right */}
          <div className="absolute top-0 inset-x-0 px-3 pt-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile"
              className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenFriends('qr')}
                aria-label="Share QR Code"
                className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setBioDraft(profile.bio);
                  setFirstDraft(profile.firstName);
                  setLastDraft(profile.lastName);
                  setLocationDraft(profile.location);
                  setUsernameDraft(profile.displayName);
                  setEditOpen(true);
                }}
                aria-label="Edit profile"
                className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Content Column matching exact centered card proportions */}
        <div className="max-w-[760px] mx-auto px-4 -mt-9 relative z-10 space-y-5">
          {/* Avatar + Name + Flair + Flag */}
          <div className="flex items-end gap-3.5">
            <ProfileAvatarBox
              avatarDataUrl={profile.avatarDataUrl}
              onClick={() => setPhotoMenuOpen(true)}
            />
            <div className="pb-1 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-[20px] font-black text-white leading-tight truncate">
                  {profile.displayName}
                </h1>
                <span className="text-base leading-none" title={country.name}>
                  {country.flag}
                </span>
                {flairSymbol && (
                  <span className="text-base leading-none" aria-label="flair">
                    {flairSymbol}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setFirstDraft(profile.firstName);
                  setLastDraft(profile.lastName);
                  setEditOpen(true);
                }}
                className="text-[12.5px] font-semibold text-[#BABABA] hover:text-white cursor-pointer mt-0.5 block truncate"
              >
                {fullName || '+ Add your name'}
              </button>
              {(profile.bio || profile.location) && (
                <div className="text-[11.5px] text-[#9D9A94] mt-0.5 truncate">
                  {profile.bio}
                  {profile.bio && profile.location ? ' · ' : ''}
                  {profile.location}
                </div>
              )}
            </div>
          </div>

          {/* 3-Column Metadata Strip: Joined | Friends | Views */}
          <div className="grid grid-cols-3 text-center py-2 border-b border-white/[0.06]">
            <div>
              <div className="text-[13.5px] font-extrabold text-white tabular-nums">
                {formatShortDate(profile.joinedAtMs)}
              </div>
              <div className="text-[11px] text-[#9D9A94]">Joined</div>
            </div>
            <div>
              <div className="text-[13.5px] font-extrabold text-white tabular-nums">
                {friendsCount}
              </div>
              <div className="text-[11px] text-[#9D9A94]">Friends</div>
            </div>
            <div>
              <div className="text-[13.5px] font-extrabold text-white tabular-nums">
                {profile.profileViews}
              </div>
              <div className="text-[11px] text-[#9D9A94]">Views</div>
            </div>
          </div>

          {/* Full-width Add Friends Button */}
          <button
            type="button"
            onClick={() => onOpenFriends('menu')}
            className="w-full h-11 rounded-xl bg-[#3B3835] hover:bg-[#46433F] border border-white/[0.06] text-white text-[14px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Friends</span>
          </button>

          {/* 3-Column Highlight Strip: Streak | Puzzle Tier | League (0:07 exact colors) */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-[#3C332B] border border-white/[0.04] py-4 px-2 flex flex-col items-center justify-center gap-1 text-center">
              <Flame className="w-7 h-7 text-[#FFA459] fill-[#F7C631]" />
              <div className="text-[14px] font-extrabold text-white tabular-nums">
                {streak} {streak === 1 ? 'day' : 'days'}
              </div>
              <div className="text-[11px] text-[#C8B9AA]">Streak</div>
            </div>
            <div className="rounded-xl bg-[#2C3A48] border border-white/[0.04] py-4 px-2 flex flex-col items-center justify-center gap-1 text-center">
              <Puzzle className="w-7 h-7" style={{ color: puzzleTier.color }} />
              <div className="text-[14px] font-extrabold text-white">{puzzleTier.name}</div>
              <div className="text-[11px] text-[#B4C3D1]">Puzzles</div>
            </div>
            <div
              className="rounded-xl border border-white/[0.04] py-4 px-2 flex flex-col items-center justify-center gap-1 text-center"
              style={{ backgroundColor: league.bg }}
            >
              <Trophy className="w-7 h-7 text-[#E8B84B]" />
              <div className="text-[14px] font-extrabold text-white">{league.name}</div>
              <div className="text-[11px] text-[#D3B9B5]">League</div>
            </div>
          </div>

          {/* Ratings Horizontal Strip */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-extrabold text-white">Ratings</h2>
              <button
                type="button"
                onClick={() => onOpenRatings('all')}
                className="text-[12px] font-bold text-[#BABABA] hover:text-white cursor-pointer"
              >
                View All
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  { id: 'rapid', label: 'Rapid', val: ratings.rapid, icon: <Clock className="w-6 h-6 text-[#81B64C]" /> },
                  { id: 'daily', label: 'Daily', val: ratings.daily, icon: <Sun className="w-6 h-6 text-[#F7C631] fill-[#F7C631]" /> },
                  { id: 'blitz', label: 'Blitz', val: ratings.blitz, icon: <Zap className="w-6 h-6 text-[#F7C631] fill-[#F7C631]" /> },
                  { id: 'bullet', label: 'Bullet', val: ratings.bullet, icon: <Flame className="w-6 h-6 text-[#E3A02B] fill-[#E3A02B]" /> },
                  { id: 'puzzles', label: 'Puzzles', val: ratings.puzzle, icon: <Puzzle className="w-6 h-6 text-[#F7C631]" /> },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenRatings(r.id)}
                  className="min-w-[88px] rounded-xl bg-[#383531] hover:bg-[#43403B] py-3.5 px-2 flex flex-col items-center gap-1 cursor-pointer transition-colors"
                >
                  {r.icon}
                  <div className="text-[15px] font-black text-white tabular-nums">{r.val}</div>
                  <div className="text-[11px] font-semibold text-[#BABABA]">{r.label}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Awards Horizontal Preview */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-extrabold text-white">Awards</h2>
              <button
                type="button"
                onClick={() => setSubView('awards')}
                className="text-[12px] font-bold text-[#BABABA] hover:text-white cursor-pointer"
              >
                View All
              </button>
            </div>
            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {(earnedAwards.length > 0 ? earnedAwards : allAwards.slice(0, 6)).slice(0, 8).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAward(a)}
                  className="min-w-[104px] rounded-xl bg-[#383531] hover:bg-[#43403B] px-2.5 py-3 flex flex-col items-center text-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <AwardEmblem emblem={a.emblem} earned={a.earned} flagEmoji={a.flagEmoji} size="sm" />
                  <span className="text-[11.5px] font-extrabold text-white leading-tight line-clamp-2">
                    {a.title}
                  </span>
                  <span className="text-[10px] text-[#9D9A94] tabular-nums">
                    {a.earned ? a.earnedDateLabel || 'Earned' : 'Locked'}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Friends Card Strip matching 1:23 */}
          <section className="space-y-2.5">
            <h2 className="text-[15px] font-extrabold text-white">Friends</h2>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onOpenFriends('menu')}
                className="rounded-xl bg-[#383531] hover:bg-[#43403B] py-4 px-2 flex flex-col items-center gap-2 cursor-pointer transition-colors"
              >
                <div className="w-11 h-11 rounded-full bg-[#4A4742] flex items-center justify-center text-white">
                  <Search className="w-5 h-5" />
                </div>
                <span className="text-[12px] font-extrabold text-white">Find Friends</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenFriends('challenge')}
                className="rounded-xl bg-[#383531] hover:bg-[#43403B] py-4 px-2 flex flex-col items-center gap-2 cursor-pointer transition-colors"
              >
                <div className="w-11 h-11 rounded-full bg-[#4A4742] flex items-center justify-center text-[#F7C631]">
                  <Send className="w-5 h-5" />
                </div>
                <span className="text-[12px] font-extrabold text-white">Challenge</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenFriends('qr')}
                className="rounded-xl bg-[#383531] hover:bg-[#43403B] py-4 px-2 flex flex-col items-center gap-2 cursor-pointer transition-colors"
              >
                <div className="w-11 h-11 rounded-full bg-[#4A4742] flex items-center justify-center text-white">
                  <QrCode className="w-5 h-5" />
                </div>
                <span className="text-[12px] font-extrabold text-white">Share Profile</span>
              </button>
            </div>
          </section>

          {/* Game History Preview matching 1:26 */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-extrabold text-white">Game History</h2>
                <span className="text-[12px] font-bold text-[#9D9A94] tabular-nums">{history.length}</span>
              </div>
              <span className="text-[12px] font-bold text-[#BABABA]">Accuracy</span>
            </div>
            <div className="rounded-xl bg-[#383531] overflow-hidden divide-y divide-white/[0.06]">
              {history.slice(0, 6).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onReviewGame(g)}
                  className="w-full px-3 py-2.5 flex items-center gap-3 hover:bg-white/[0.04] text-left cursor-pointer"
                >
                  <ModeIcon category={g.category} />
                  <div className="w-6 h-6 rounded bg-[#D6D4CF] flex items-center justify-center text-[#5A5753] text-xs font-black shrink-0">
                    ♟
                  </div>
                  <div className="flex-1 min-w-0 text-[13px] font-bold text-white truncate">
                    {g.opponentName}{' '}
                    <span className="text-[#9D9A94] font-semibold">({g.opponentElo})</span>
                  </div>
                  <span
                    className={`w-4 h-4 rounded-sm flex items-center justify-center text-[10px] font-black text-white shrink-0 ${
                      g.result === 'win'
                        ? 'bg-[#81B64C]'
                        : g.result === 'loss'
                          ? 'bg-[#CA3431]'
                          : 'bg-[#7A7772]'
                    }`}
                  >
                    {g.result === 'win' ? '+' : g.result === 'loss' ? '−' : '='}
                  </span>
                  <span className="w-6 h-6 rounded bg-[#81B64C] flex items-center justify-center text-white shrink-0">
                    <Star className="w-3.5 h-3.5 fill-white" />
                  </span>
                </button>
              ))}
              {history.length === 0 && (
                <div className="py-8 text-center text-xs text-[#9D9A94]">No games played yet.</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSubView('history')}
              className="w-full h-10 rounded-xl bg-[#383531] hover:bg-[#43403B] text-[13px] font-extrabold text-white cursor-pointer"
            >
              View All Games
            </button>
          </section>

          {/* Activity Feed Section matching 1:36–1:55 */}
          <section className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between relative">
              <h2 className="text-[15px] font-extrabold text-white">Activity</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCreatePostOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg hover:bg-white/10 text-[12.5px] font-extrabold text-[#DAD7D2] hover:text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Post</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivityMenuOpen((v) => !v)}
                  aria-label="Activity options"
                  className="w-8 h-8 rounded-lg hover:bg-white/10 text-[#BABABA] hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
              {activityMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setActivityMenuOpen(false)} />
                  <div className="absolute right-0 top-9 z-30 w-48 rounded-xl bg-[#3B3835] border border-white/10 shadow-2xl overflow-hidden py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyPosts((v) => !v);
                        setActivityMenuOpen(false);
                      }}
                      className="w-full px-3 py-2.5 text-left text-[12.5px] font-bold text-white hover:bg-white/10 flex items-center justify-between cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Filter className="w-3.5 h-3.5 text-[#BABABA]" />
                        Only Show Posts
                      </span>
                      {onlyPosts && <Check className="w-3.5 h-3.5 text-[#81B64C]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivityMenuOpen(false);
                        setPrivacyOpen(true);
                      }}
                      className="w-full px-3 py-2.5 text-left text-[12.5px] font-bold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5 text-[#BABABA]" />
                      Privacy Settings
                    </button>
                  </div>
                </>
              )}
            </div>

            {feedItems.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#383531] border border-white/[0.04] p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProfileAvatarBox
                      avatarDataUrl={profile.avatarDataUrl}
                      sizeClass="w-9 h-9"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-extrabold text-white truncate flex items-center gap-1">
                        <span>{profile.displayName}</span>
                        <span className="text-xs">{country.flag}</span>
                      </div>
                      <div className="text-[11px] text-[#9D9A94]">
                        {formatRelativeTime(item.timestampMs)}
                      </div>
                    </div>
                  </div>
                  {item.kind === 'post' && (
                    <button
                      type="button"
                      onClick={() => handleDeletePost(item.id)}
                      aria-label="Delete post"
                      className="w-7 h-7 rounded-lg hover:bg-white/10 text-[#9D9A94] hover:text-[#E05249] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {item.kind === 'post' && (
                  <p className="text-[14px] font-medium text-white whitespace-pre-wrap">{item.title}</p>
                )}

                {item.kind === 'streak' && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[17px] font-black text-white">{item.title}</div>
                    <div className="w-16 h-16 rounded-2xl bg-[#3C332B] flex items-center justify-center">
                      <Flame className="w-10 h-10 text-[#FFA459] fill-[#F7C631]" />
                    </div>
                  </div>
                )}

                {item.kind === 'win-streak' && (
                  <div className="space-y-2">
                    <div className="text-[16px] font-black text-white">{item.title}</div>
                    {item.resultsStrip && (
                      <div className="flex items-center gap-1.5">
                        {item.resultsStrip.map((r, i) => (
                          <span
                            key={i}
                            className={`w-3.5 h-3.5 rounded-sm ${
                              r === 'win' ? 'bg-[#81B64C]' : r === 'loss' ? 'bg-[#CA3431]' : 'bg-[#7A7772]'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-[14px] font-black tabular-nums">
                      <ModeIcon category={item.category ?? 'Blitz'} />
                      <span>{item.ratingAfter}</span>
                      {typeof item.ratingDelta === 'number' && item.ratingDelta !== 0 && (
                        <span className={item.ratingDelta > 0 ? 'text-[#81B64C] text-xs' : 'text-[#CA3431] text-xs'}>
                          {item.ratingDelta > 0 ? `+${item.ratingDelta}` : item.ratingDelta}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {item.kind === 'game' && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="text-[15.5px] font-black text-white">{item.title}</div>
                      {item.opponentName && (
                        <div className="text-[12px] font-semibold text-[#BABABA] truncate">
                          vs {item.opponentName}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-[14px] font-black tabular-nums">
                        <ModeIcon category={item.category ?? 'Blitz'} />
                        <span>{item.ratingAfter}</span>
                        {typeof item.ratingDelta === 'number' && item.ratingDelta !== 0 && (
                          <span className={item.ratingDelta > 0 ? 'text-[#81B64C] text-xs' : 'text-[#CA3431] text-xs'}>
                            {item.ratingDelta > 0 ? `+${item.ratingDelta}` : item.ratingDelta}
                          </span>
                        )}
                      </div>
                    </div>
                    <MiniChessPreview pgn={item.pgn} />
                  </div>
                )}

                {/* Actions row: Like | Comment | Share */}
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(item.id)}
                      className={`inline-flex items-center gap-1.5 text-[12px] font-bold cursor-pointer ${
                        item.likedByMe ? 'text-[#81B64C]' : 'text-[#BABABA] hover:text-white'
                      }`}
                    >
                      <ThumbsUp className={`w-4 h-4 ${item.likedByMe ? 'fill-[#81B64C]' : ''}`} />
                      {item.likes > 0 && <span className="tabular-nums">{item.likes}</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenCommentsId((cur) => (cur === item.id ? null : item.id))}
                      className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#BABABA] hover:text-white cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4" />
                      {item.comments.length > 0 && <span className="tabular-nums">{item.comments.length}</span>}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${profile.displayName}: ${item.title}`).catch(() => {});
                      onToast('Copied to clipboard');
                    }}
                    aria-label="Share activity"
                    className="text-[#BABABA] hover:text-white cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>

                {openCommentsId === item.id && (
                  <div className="pt-2 space-y-2 border-t border-white/[0.05]">
                    {item.comments.map((c) => (
                      <div key={c.id} className="text-[12px] bg-[#2C2A27] rounded-lg px-2.5 py-1.5">
                        <span className="font-extrabold text-white">{c.author}: </span>
                        <span className="text-[#DAD7D2]">{c.text}</span>
                      </div>
                    ))}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddComment(item.id)}
                        placeholder="Add a comment..."
                        className="flex-1 h-8 px-2.5 rounded-lg bg-[#2C2A27] text-xs text-white placeholder-[#8B8987] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(item.id)}
                        className="px-3 h-8 rounded-lg bg-[#81B64C] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Post
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            <div className="py-6 text-center text-[12px] font-bold text-[#9D9A94]">
              You&apos;re All Caught Up
            </div>
          </section>
        </div>
      </div>

      {/* Award Detail Modal from main profile preview */}
      {selectedAward && (
        <div
          className="fixed inset-0 z-[60] bg-black/65 flex items-center justify-center p-4"
          onClick={() => setSelectedAward(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-[#262421] border border-[#3D3B38] p-5 text-center space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center">
              <AwardEmblem
                emblem={selectedAward.emblem}
                earned={selectedAward.earned}
                flagEmoji={selectedAward.flagEmoji}
                size="lg"
              />
            </div>
            <h4 className="text-[17px] font-extrabold text-white">{selectedAward.title}</h4>
            <p className="text-[12.5px] text-[#BABABA]">{selectedAward.description}</p>
            <div className="text-[12px] font-bold">
              {selectedAward.earned ? (
                <span className="text-[#81B64C]">
                  Unlocked{selectedAward.earnedDateLabel ? ` · ${selectedAward.earnedDateLabel}` : ''}
                </span>
              ) : (
                <span className="text-[#9D9A94]">{selectedAward.progressText}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedAward(null)}
              className="w-full h-10 rounded-xl bg-[#383531] text-white text-sm font-extrabold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* === WHITE EDIT PROFILE SHEET (EXACT MATCH TO VIDEO 2:06–2:18) === */}
      {editOpen && (
        <div
          className="fixed inset-0 z-[55] bg-black/65 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => {
            setEditOpen(false);
            setEditingField(null);
          }}
        >
          <div
            className="w-full sm:max-w-[540px] max-h-[92vh] sm:rounded-xl overflow-hidden shadow-2xl flex flex-col bg-white text-[#262421]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Dark Top Bar matching video 2:06 */}
            <div className="h-12 bg-[#262421] text-white px-3 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditOpen(false);
                  setEditingField(null);
                }}
                aria-label="Close editor"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <span className="text-[15px] font-extrabold">Profile</span>
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile({
                    ...profile,
                    bio: bioDraft.trim(),
                    firstName: firstDraft.trim(),
                    lastName: lastDraft.trim(),
                    location: locationDraft.trim(),
                  });
                  setEditingField(null);
                  setEditOpen(false);
                  onToast('Profile saved!');
                }}
                aria-label="Save profile"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#81B64C] cursor-pointer"
              >
                <Check className="w-5 h-5" />
              </button>
            </div>

            {/* White Fields List matching video 2:06 */}
            <div className="overflow-y-auto divide-y divide-[#E6E4DF]">
              {/* Profile Picture */}
              <button
                type="button"
                onClick={() => setPhotoMenuOpen(true)}
                className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-[#F6F5F2] cursor-pointer"
              >
                <span className="text-[14px] font-semibold text-[#262421]">Profile Picture</span>
                <div className="w-12 h-12 rounded-md overflow-hidden bg-[#D6D4CF] flex items-center justify-center border border-[#D4D2CC]">
                  {profile.avatarDataUrl ? (
                    <img src={profile.avatarDataUrl} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xl text-[#5A5753]">♟</span>
                  )}
                </div>
              </button>

              {/* Flair */}
              <button
                type="button"
                onClick={() => setFlairOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#F6F5F2] cursor-pointer"
              >
                <span className="text-[14px] font-semibold text-[#262421]">Flair</span>
                <span className="inline-flex items-center gap-1.5 text-[14px] text-[#666563]">
                  {flairSymbol && <span className="text-lg">{flairSymbol}</span>}
                  <ChevronRight className="w-4 h-4 text-[#999]" />
                </span>
              </button>

              {/* Short Bio */}
              <div className="px-5 py-3.5">
                {editingField === 'bio' ? (
                  <div className="space-y-2">
                    <label className="text-[12px] font-bold text-[#666563]">Short Bio</label>
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        type="text"
                        maxLength={120}
                        value={bioDraft}
                        onChange={(e) => setBioDraft(e.target.value)}
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D4D2CC] text-sm outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateProfile({ ...profile, bio: bioDraft.trim() });
                          setEditingField(null);
                        }}
                        className="px-3 h-9 rounded-lg bg-[#81B64C] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingField('bio')}
                    className="w-full flex items-center justify-between text-left cursor-pointer"
                  >
                    <span className="text-[14px] font-semibold text-[#262421]">Short Bio</span>
                    <span className="text-[13px] text-[#666563] truncate max-w-[55%]">
                      {bioDraft || 'Add bio'}
                    </span>
                  </button>
                )}
              </div>

              {/* Username (opens exact dark 90-day modal matching video 2:11) */}
              <button
                type="button"
                onClick={() => {
                  setUsernameDraft(profile.displayName);
                  setUsernameModalOpen(true);
                }}
                className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#F6F5F2] cursor-pointer"
              >
                <span className="text-[14px] font-semibold text-[#262421]">Username</span>
                <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#262421]">
                  <span>{profile.displayName}</span>
                  <ChevronRight className="w-4 h-4 text-[#999]" />
                </span>
              </button>

              {/* First Name */}
              <div className="px-5 py-3.5">
                {editingField === 'first' ? (
                  <div className="flex gap-2 items-center">
                    <input
                      autoFocus
                      type="text"
                      maxLength={30}
                      placeholder="First Name"
                      value={firstDraft}
                      onChange={(e) => setFirstDraft(e.target.value)}
                      className="flex-1 h-9 px-3 rounded-lg border border-[#D4D2CC] text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateProfile({ ...profile, firstName: firstDraft.trim() });
                        setEditingField(null);
                      }}
                      className="px-3 h-9 rounded-lg bg-[#81B64C] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingField('first')}
                    className="w-full flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-[14px] font-semibold text-[#262421]">First Name</span>
                    <span className="text-[13px] text-[#666563]">{firstDraft || 'Add'}</span>
                  </button>
                )}
              </div>

              {/* Last Name */}
              <div className="px-5 py-3.5">
                {editingField === 'last' ? (
                  <div className="flex gap-2 items-center">
                    <input
                      autoFocus
                      type="text"
                      maxLength={30}
                      placeholder="Last Name"
                      value={lastDraft}
                      onChange={(e) => setLastDraft(e.target.value)}
                      className="flex-1 h-9 px-3 rounded-lg border border-[#D4D2CC] text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateProfile({ ...profile, lastName: lastDraft.trim() });
                        setEditingField(null);
                      }}
                      className="px-3 h-9 rounded-lg bg-[#81B64C] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingField('last')}
                    className="w-full flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-[14px] font-semibold text-[#262421]">Last Name</span>
                    <span className="text-[13px] text-[#666563]">{lastDraft || 'Add'}</span>
                  </button>
                )}
              </div>

              {/* Country */}
              <button
                type="button"
                onClick={() => {
                  setCountryQuery('');
                  setCountryOpen(true);
                }}
                className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#F6F5F2] cursor-pointer"
              >
                <span className="text-[14px] font-semibold text-[#262421]">Country</span>
                <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#262421]">
                  <span>{country.name}</span>
                  <span className="text-lg leading-none">{country.flag}</span>
                </span>
              </button>

              {/* Location */}
              <div className="px-5 py-3.5">
                {editingField === 'location' ? (
                  <div className="flex gap-2 items-center">
                    <input
                      autoFocus
                      type="text"
                      maxLength={48}
                      placeholder="City, State"
                      value={locationDraft}
                      onChange={(e) => setLocationDraft(e.target.value)}
                      className="flex-1 h-9 px-3 rounded-lg border border-[#D4D2CC] text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateProfile({ ...profile, location: locationDraft.trim() });
                        setEditingField(null);
                      }}
                      className="px-3 h-9 rounded-lg bg-[#81B64C] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingField('location')}
                    className="w-full flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-[14px] font-semibold text-[#262421]">Location</span>
                    <span className="text-[13px] text-[#666563]">{locationDraft || 'Add'}</span>
                  </button>
                )}
              </div>

              {/* Language */}
              <button
                type="button"
                onClick={() => setLanguageOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#F6F5F2] cursor-pointer"
              >
                <span className="text-[14px] font-semibold text-[#262421]">Language</span>
                <span className="inline-flex items-center gap-1.5 text-[14px] text-[#666563]">
                  <Globe className="w-4 h-4" />
                  <span>{profile.language}</span>
                  <ChevronRight className="w-4 h-4 text-[#999]" />
                </span>
              </button>

              {/* Cloud Sync / Google Sign-In */}
              <div className="w-full px-5 py-4 flex items-center justify-between gap-3 bg-[#FAFAF8]">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#262421] flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-[#81B64C]" />
                    <span>Cloud Sync</span>
                  </div>
                  <div className="text-[11.5px] text-[#666563] truncate">
                    {user ? user.email || user.displayName || 'Synced' : 'Sign in with Google to back up your profile & games'}
                  </div>
                </div>
                {user ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      await signOutUser();
                      onToast('Signed out');
                    }}
                    className="h-9 px-3 rounded-lg border border-[#D4D2CC] hover:bg-[#ECEAE4] text-[#262421] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      const signed = await signInWithGoogle();
                      if (signed) onToast('Signed in & syncing to cloud!');
                    }}
                    className="h-9 px-3 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] border-b-2 border-[#45753C] text-white text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === PHOTO ACTION SHEET (EXACT MATCH TO VIDEO 2:15) === */}
      {photoMenuOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPhotoMenuOpen(false)}
        >
          <div
            className="w-full max-w-[260px] rounded-2xl bg-[#4A4744]/95 backdrop-blur-md text-white overflow-hidden shadow-2xl divide-y divide-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-12 text-[14.5px] font-bold hover:bg-white/10 flex items-center justify-center gap-2 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
              <span>Choose Photo</span>
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="w-full h-12 text-[14.5px] font-bold hover:bg-white/10 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Take Photo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateProfile({ ...profile, avatarDataUrl: null });
                setPhotoMenuOpen(false);
                onToast('Avatar removed');
              }}
              className="w-full h-12 text-[14.5px] font-bold text-[#FF5E57] hover:bg-white/10 cursor-pointer"
            >
              Remove avatar
            </button>
          </div>
        </div>
      )}

      {/* === USERNAME MODAL (EXACT MATCH TO VIDEO 2:11) === */}
      {usernameModalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setUsernameModalOpen(false)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl bg-[#2C2A27] border border-white/10 overflow-hidden shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-12 px-3 bg-[#262421] flex items-center justify-between border-b border-white/[0.06]">
              <button
                type="button"
                onClick={() => setUsernameModalOpen(false)}
                aria-label="Back"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <span className="text-[15px] font-black tracking-tight">
                <span className="text-[#81B64C]">♚</span> Chess Studio
              </span>
              <div className="w-8" />
            </div>
            <div className="p-6 space-y-5">
              <p className="text-[13px] font-semibold text-[#DAD7D2] text-center">
                Please note: Usernames can be changed no more than once every 90 days.
              </p>
              <input
                type="text"
                maxLength={24}
                value={usernameDraft}
                onChange={(e) => setUsernameDraft(e.target.value)}
                placeholder="Username..."
                className="w-full h-11 px-3.5 rounded-lg bg-[#3B3835] border border-white/10 text-white placeholder-[#8E8B86] text-[14px] font-semibold outline-none focus:border-[#81B64C]"
              />
              <button
                type="button"
                onClick={handleSaveUsername}
                className="w-full h-12 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] text-white text-[15px] font-extrabold cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === FLAIR PICKER === */}
      {flairOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-4"
          onClick={() => setFlairOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#262421] border border-[#3D3B38] p-4 space-y-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-extrabold">Choose Flair</h3>
              <button type="button" onClick={() => setFlairOpen(false)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {FLAIR_OPTIONS.map((f) => (
                <button
                  key={f.id || 'none'}
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ ...profile, flair: f.id });
                    setFlairOpen(false);
                  }}
                  className={`py-2.5 px-1 rounded-xl flex flex-col items-center gap-1 cursor-pointer border ${
                    profile.flair === f.id
                      ? 'bg-[#81B64C]/20 border-[#81B64C]'
                      : 'bg-[#383531] border-transparent hover:bg-[#44403B]'
                  }`}
                >
                  <span className="text-xl leading-none h-6 flex items-center">{f.symbol || '—'}</span>
                  <span className="text-[10px] font-bold text-[#DAD7D2] truncate w-full text-center">{f.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* === COUNTRY PICKER === */}
      {countryOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-4"
          onClick={() => setCountryOpen(false)}
        >
          <div
            className="w-full max-w-sm max-h-[80vh] rounded-2xl bg-[#262421] border border-[#3D3B38] overflow-hidden flex flex-col text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-white/[0.06] flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-extrabold">Select Country</h3>
              <button type="button" onClick={() => setCountryOpen(false)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2.5 border-b border-white/[0.06]">
              <input
                type="text"
                value={countryQuery}
                onChange={(e) => setCountryQuery(e.target.value)}
                placeholder="Search country..."
                className="w-full h-9 px-3 rounded-lg bg-[#383531] text-sm text-white placeholder-[#8B8987] outline-none"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
              {PASSPORT_COUNTRIES.filter((c) =>
                c.name.toLowerCase().includes(countryQuery.trim().toLowerCase())
              ).map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ ...profile, countryCode: c.code });
                    setCountryOpen(false);
                    onToast(`Country set to ${c.name}`);
                  }}
                  className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/10 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
                    <span className="text-lg">{c.flag}</span>
                    <span>{c.name}</span>
                  </span>
                  {profile.countryCode === c.code && <Check className="w-4 h-4 text-[#81B64C]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* === LANGUAGE PICKER === */}
      {languageOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-4"
          onClick={() => setLanguageOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-[#262421] border border-[#3D3B38] overflow-hidden text-white shadow-2xl divide-y divide-white/[0.06]"
            onClick={(e) => e.stopPropagation()}
          >
            {LANGUAGE_OPTIONS.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  onUpdateProfile({ ...profile, language: lang });
                  setLanguageOpen(false);
                }}
                className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/10 text-sm font-semibold cursor-pointer"
              >
                <span>{lang}</span>
                {profile.language === lang && <Check className="w-4 h-4 text-[#81B64C]" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* === CREATE POST MODAL === */}
      {createPostOpen && (
        <div
          className="fixed inset-0 z-[65] bg-black/65 flex items-center justify-center p-4"
          onClick={() => setCreatePostOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#262421] border border-[#3D3B38] p-4 space-y-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-extrabold">Create Post</h3>
              <button type="button" onClick={() => setCreatePostOpen(false)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              placeholder="Share a chess thought, favorite opening, or milestone..."
              className="w-full rounded-xl bg-[#383531] border border-white/10 p-3 text-sm text-white placeholder-[#8B8987] outline-none resize-none"
            />
            <button
              type="button"
              disabled={!postText.trim()}
              onClick={handleCreatePost}
              className="w-full h-11 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] disabled:opacity-45 text-white text-sm font-extrabold cursor-pointer"
            >
              Publish Post
            </button>
          </div>
        </div>
      )}

      {/* === PRIVACY SETTINGS MODAL === */}
      {privacyOpen && (
        <div
          className="fixed inset-0 z-[65] bg-black/65 flex items-center justify-center p-4"
          onClick={() => setPrivacyOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#262421] border border-[#3D3B38] p-4 space-y-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-extrabold flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#81B64C]" />
                <span>Privacy Settings</span>
              </h3>
              <button type="button" onClick={() => setPrivacyOpen(false)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {(
              [
                ['showOnlineStatus', 'Show online status to friends'],
                ['showActivityFeed', 'Show activity feed on profile'],
                ['allowFriendRequests', 'Allow incoming friend requests'],
                ['showGameHistory', 'Allow friends to view game history'],
              ] as const
            ).map(([key, label]) => {
              const on = profile.privacy[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      privacy: { ...profile.privacy, [key]: !on },
                    })
                  }
                  className="w-full py-2 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-[#DAD7D2] text-left">{label}</span>
                  <span
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                      on ? 'bg-[#81B64C] justify-end' : 'bg-[#4A4742] justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow" />
                  </span>
                </button>
              );
            })}
            <div className="text-[11px] text-[#9D9A94] flex items-center gap-1.5 pt-1">
              <Eye className="w-3.5 h-3.5" />
              <span>Changes save automatically to your profile.</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
