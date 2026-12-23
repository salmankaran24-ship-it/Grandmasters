import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Flame,
  Link2,
  QrCode,
  Search,
  Share2,
  Shuffle,
  Swords,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { type PlayerProfile } from '../engine/statsEngine';
import { getChess960Fen, randomChess960Index } from '../engine/chess960';
import { STARTING_FEN } from '../engine/chessEngine';

export interface OnlineRoomInfo {
  roomId: string;
  inviteCode: string;
  hostId: string;
  invitedPlayerId?: string;
  whiteId: string | null;
  whiteName: string;
  whiteRating: number;
  blackId: string | null;
  blackName: string;
  blackRating: number;
  variant: 'standard' | 'chess960';
  chess960Index?: number;
  initialFen: string;
  fen: string;
  turn: 'white' | 'black';
  timeLabel: string;
  initialMs: number;
  incrementMs: number;
  whiteMs: number;
  blackMs: number;
  rated: boolean;
  status: 'waiting' | 'playing' | 'finished' | 'aborted';
  winner: 'white' | 'black' | 'draw' | null;
  reason: string | null;
  drawOfferBy: 'white' | 'black' | null;
  moves: Array<{
    from: number;
    to: number;
    promotion?: string;
    san: string;
    uci: string;
    fenAfter: string;
    by: 'white' | 'black';
    timestampMs: number;
  }>;
  chat: Array<{
    id: number;
    senderId: string;
    senderName: string;
    text: string;
    timestampMs: number;
  }>;
}

interface RealPlayerRow {
  playerId: string;
  displayName: string;
  rating: number;
  online: boolean;
  isFriend?: boolean;
}

interface IncomingRequestRow {
  id: string;
  fromId: string;
  fromPlayer: { playerId: string; displayName: string; rating: number };
}

interface IncomingChallengeRow {
  roomId: string;
  inviteCode: string;
  hostId: string;
  hostName: string;
  hostRating: number;
  variant: 'standard' | 'chess960';
  chess960Index?: number;
  timeLabel: string;
  rated: boolean;
}

interface PlayFriendViewProps {
  profile: PlayerProfile;
  userRating: number;
  initialSubView?: 'menu' | 'challenge' | 'qr';
  onClose: () => void;
  onEnterRoom: (room: OnlineRoomInfo, myColor: 'white' | 'black') => void;
  onToast: (msg: string) => void;
}

const CHALLENGE_TIMERS = [
  { label: 'No Timer', initialMs: 0, incrementMs: 0, cat: 'none' },
  { label: '1 min', initialMs: 60_000, incrementMs: 0, cat: 'bullet' },
  { label: '1 + 1', initialMs: 60_000, incrementMs: 1_000, cat: 'bullet' },
  { label: '2 + 1', initialMs: 120_000, incrementMs: 1_000, cat: 'bullet' },
  { label: '3 + 2', initialMs: 180_000, incrementMs: 2_000, cat: 'blitz' },
  { label: '5 min', initialMs: 300_000, incrementMs: 0, cat: 'blitz' },
  { label: '5 + 5', initialMs: 300_000, incrementMs: 5_000, cat: 'blitz' },
  { label: '10 min', initialMs: 600_000, incrementMs: 0, cat: 'rapid' },
  { label: '15 + 10', initialMs: 900_000, incrementMs: 10_000, cat: 'rapid' },
  { label: '30 min', initialMs: 1_800_000, incrementMs: 0, cat: 'rapid' },
];

const MiniPawnAvatar: React.FC = () => (
  <div className="w-10 h-10 rounded-md bg-[#D6D4CF] flex items-center justify-center overflow-hidden shrink-0">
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

export const PlayFriendView: React.FC<PlayFriendViewProps> = ({
  profile,
  userRating,
  initialSubView = 'menu',
  onClose,
  onEnterRoom,
  onToast,
}) => {
  const [subView, setSubView] = useState<'menu' | 'challenge'>(
    initialSubView === 'challenge' ? 'challenge' : 'menu'
  );
  const [qrOpen, setQrOpen] = useState(initialSubView === 'qr');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<RealPlayerRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [friends, setFriends] = useState<RealPlayerRow[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<IncomingRequestRow[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<string[]>([]);
  const [incomingChallenges, setIncomingChallenges] = useState<IncomingChallengeRow[]>([]);
  const [activeRooms, setActiveRooms] = useState<Array<{
    roomId: string;
    inviteCode: string;
    status: string;
    opponentName: string;
    timeLabel: string;
    variant: string;
  }>>([]);

  // Challenge link setup state (matches frame 0:17!)
  const [selectedTimer, setSelectedTimer] = useState(CHALLENGE_TIMERS[1]); // 1 min default matching video
  const [timerPickerOpen, setTimerPickerOpen] = useState(false);
  const [variant, setVariant] = useState<'standard' | 'chess960'>('standard');
  const [chess960Index, setChess960Index] = useState<number>(() => randomChess960Index());
  const [rated, setRated] = useState(true);
  const [targetFriendId, setTargetFriendId] = useState<string | null>(null);
  const [targetFriendName, setTargetFriendName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [contactsModalOpen, setContactsModalOpen] = useState(false);
  const [directCode, setDirectCode] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const profileShareUrl = `${window.location.origin}/?addFriend=${encodeURIComponent(profile.playerId)}`;

  // Register player & poll real social state
  const refreshSocial = useCallback(async () => {
    try {
      const res = await fetch(`/api/social/state?playerId=${encodeURIComponent(profile.playerId)}`);
      if (!res.ok) return;
      const data = await res.json();
      setFriends(Array.isArray(data.friends) ? data.friends : []);
      setIncomingRequests(Array.isArray(data.incomingRequests) ? data.incomingRequests : []);
      setOutgoingRequests(Array.isArray(data.outgoingRequests) ? data.outgoingRequests : []);
      setIncomingChallenges(Array.isArray(data.incomingChallenges) ? data.incomingChallenges : []);
      setActiveRooms(Array.isArray(data.activeRooms) ? data.activeRooms : []);
    } catch {
      // ignore transient network glitches
    }
  }, [profile.playerId]);

  useEffect(() => {
    void fetch('/api/players/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: profile.playerId,
        displayName: profile.displayName,
        rating: userRating,
        joinedAtMs: profile.joinedAtMs,
      }),
    }).then(() => refreshSocial());

    const iv = window.setInterval(refreshSocial, 2500);
    return () => window.clearInterval(iv);
  }, [profile.playerId, profile.displayName, profile.joinedAtMs, userRating, refreshSocial]);

  // Real player search (zero bots!)
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/players/search?q=${encodeURIComponent(q)}&exclude=${encodeURIComponent(profile.playerId)}`
        );
        if (res.ok) {
          const data = await res.json();
          setSearchResults(Array.isArray(data.players) ? data.players : []);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, profile.playerId]);

  // Generate real scannable QR code
  useEffect(() => {
    if (!qrOpen) return;
    let alive = true;
    QRCode.toDataURL(profileShareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#1E1C1A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [qrOpen, profileShareUrl]);

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(msg);
    } catch {
      onToast(msg);
    }
  };

  const handleShareInvite = async (customText?: string) => {
    const text =
      customText ??
      `Add me on Chess (${profile.displayName} · ID: ${profile.playerId}) and play a live game: ${profileShareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Play Chess with me', text, url: profileShareUrl });
        return;
      } catch {
        // user cancelled or unsupported — fall through to copy
      }
    }
    await copyText(text, 'Invite link & ID copied');
  };

  const handleAddFriendById = async (targetId: string) => {
    const cleaned = targetId.trim().toUpperCase();
    if (!cleaned) return;
    setBusy(true);
    try {
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromId: profile.playerId, toId: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || 'Could not send friend request');
      } else if (data.alreadyFriends) {
        onToast('Already friends');
      } else if (data.accepted) {
        onToast('You are now friends!');
      } else {
        onToast('Friend request sent');
      }
      await refreshSocial();
    } catch {
      onToast('Network error sending request');
    } finally {
      setBusy(false);
    }
  };

  const handleRespondRequest = async (requestId: string, action: 'accept' | 'decline') => {
    try {
      const res = await fetch('/api/friends/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, playerId: profile.playerId, action }),
      });
      if (res.ok) {
        onToast(action === 'accept' ? 'Friend added!' : 'Request declined');
        await refreshSocial();
      }
    } catch {
      onToast('Network error');
    }
  };

  const handleCreateChallengeRoom = async () => {
    setBusy(true);
    try {
      const initialFen =
        variant === 'chess960' ? getChess960Fen(chess960Index) : STARTING_FEN;
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostId: profile.playerId,
          hostName: profile.displayName,
          hostRating: userRating,
          invitedPlayerId: targetFriendId ?? undefined,
          variant,
          chess960Index: variant === 'chess960' ? chess960Index : undefined,
          initialFen,
          timeLabel: selectedTimer.label,
          initialMs: selectedTimer.initialMs,
          incrementMs: selectedTimer.incrementMs,
          rated,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.room) {
        onToast(data.error || 'Could not create challenge');
        return;
      }
      const room = data.room as OnlineRoomInfo;
      const link = `${window.location.origin}/?challenge=${encodeURIComponent(room.roomId)}`;
      await copyText(link, `Challenge link copied · Code ${room.roomId}`);
      onEnterRoom(room, 'white');
    } catch {
      onToast('Failed to create challenge room');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoomByCode = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    // Allow pasting full invite URL or raw code
    let code = trimmed;
    const challengeMatch = trimmed.match(/challenge=([A-Za-z0-9]+)/i);
    if (challengeMatch) code = challengeMatch[1];
    const friendMatch = trimmed.match(/addFriend=(GM-[A-Za-z0-9]+)/i);
    if (friendMatch) {
      await handleAddFriendById(friendMatch[1]);
      setDirectCode('');
      return;
    }
    if (/^GM-[A-Za-z0-9]+$/i.test(code)) {
      await handleAddFriendById(code);
      setDirectCode('');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: code.toUpperCase(),
          playerId: profile.playerId,
          displayName: profile.displayName,
          rating: userRating,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.room) {
        onToast(data.error || 'Room not found');
        return;
      }
      onEnterRoom(data.room as OnlineRoomInfo, data.color);
    } catch {
      onToast('Failed to join challenge');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#262421] text-white flex flex-col overflow-hidden">
      {/* Slim Header matching frames 0:02 & 0:17 */}
      <header className="h-12 bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => {
            if (subView === 'challenge') {
              setSubView('menu');
              setTargetFriendId(null);
              setTargetFriendName(null);
            } else {
              onClose();
            }
          }}
          aria-label="Back"
          className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <span className="text-[15.5px] font-extrabold text-white tracking-tight">
          Play a Friend
        </span>

        <div className="w-9 h-9 shrink-0" aria-hidden="true" />
      </header>

      {/* === SUBVIEW 1: FRIENDS MENU (exact match to frames 0:02–0:15) === */}
      {subView === 'menu' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-12">
          <div className="w-full max-w-[560px] mx-auto space-y-5">
            {/* 5 Stacked Dark Action Buttons matching video */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setContactsModalOpen(true)}
                className="w-full h-14 px-4 rounded-xl bg-[#383531] hover:bg-[#43403B] border border-white/[0.06] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              >
                <span className="w-9 h-9 rounded-full bg-[#DCE6F0] flex items-center justify-center shrink-0">
                  <Search className="w-5 h-5 text-[#2C4762]" />
                </span>
                <span className="text-[15px] font-extrabold text-white">Search Contacts</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleShareInvite(
                    `Find me on Chess! My Player ID is ${profile.playerId} (${profile.displayName}). Open here to add me & play: ${profileShareUrl}`
                  )
                }
                className="w-full h-14 px-4 rounded-xl bg-[#383531] hover:bg-[#43403B] border border-white/[0.06] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              >
                <span className="w-9 h-9 rounded-full bg-[#1877F2] flex items-center justify-center shrink-0 text-white font-black text-[22px] leading-none">
                  f
                </span>
                <span className="text-[15px] font-extrabold text-white">Facebook Friends</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareInvite()}
                className="w-full h-14 px-4 rounded-xl bg-[#383531] hover:bg-[#43403B] border border-white/[0.06] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#EAE8E4] flex items-center justify-center shrink-0">
                  <Share2 className="w-5 h-5 text-[#3B3935]" />
                </span>
                <span className="text-[15px] font-extrabold text-white">Invite Friends</span>
              </button>

              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="w-full h-14 px-4 rounded-xl bg-[#383531] hover:bg-[#43403B] border border-white/[0.06] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#2B2825] border border-white/10 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5 text-white" />
                </span>
                <span className="text-[15px] font-extrabold text-white">Share QR Code</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTargetFriendId(null);
                  setTargetFriendName(null);
                  setSubView('challenge');
                }}
                className="w-full h-14 px-4 rounded-xl bg-[#383531] hover:bg-[#43403B] border border-white/[0.06] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#81B64C]/20 flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5 text-[#81B64C]" />
                </span>
                <span className="text-[15px] font-extrabold text-white">Send Challenge Link</span>
              </button>
            </div>

            {/* Search Bar (real registered players + Player ID lookup) */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8B8987] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, username, or ID (GM-...)"
                  className="w-full h-11 pl-10 pr-4 rounded-lg bg-[#383531] border border-white/[0.08] text-[14px] text-white placeholder-[#8B8987] outline-none focus:border-[#81B64C]"
                />
              </div>

              {/* Paste Player ID or Room Code directly */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleJoinRoomByCode(directCode);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={directCode}
                  onChange={(e) => setDirectCode(e.target.value)}
                  placeholder="Paste friend ID, invite link, or room code"
                  className="flex-1 h-10 px-3 rounded-lg bg-[#2F2D29] border border-white/[0.06] text-[12.5px] font-mono text-white placeholder-[#7F7C77] outline-none focus:border-[#81B64C]"
                />
                <button
                  type="submit"
                  disabled={busy || !directCode.trim()}
                  className="h-10 px-3.5 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] disabled:opacity-40 text-white text-[12.5px] font-extrabold cursor-pointer shrink-0"
                >
                  Invite / Join
                </button>
              </form>

              <div className="flex items-center justify-between text-[11.5px] text-[#9E9B95] px-0.5">
                <span>
                  Your ID: <span className="font-mono font-bold text-[#EAE8E4]">{profile.playerId}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void copyText(profile.playerId, 'Your Player ID copied')}
                  className="inline-flex items-center gap-1 text-[#81B64C] hover:text-[#98CC64] font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy ID
                </button>
              </div>
            </div>

            {/* Live Search Results (ONLY real registered players — ZERO bots!) */}
            {searchQuery.trim().length > 0 && (
              <div className="rounded-xl bg-[#33302C] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                {searching ? (
                  <div className="p-4 text-center text-[12.5px] text-[#9E9B95]">Searching players...</div>
                ) : searchResults.length === 0 ? (
                  <div className="p-4 text-center space-y-2">
                    <div className="text-[13px] font-bold text-[#DAD7D2]">No player found matching "{searchQuery.trim()}"</div>
                    {/^GM-[A-Za-z0-9]+$/i.test(searchQuery.trim()) && (
                      <div className="text-[11.5px] text-[#9E9B95]">
                        Ask your friend to open this app once so their ID is registered, then search again.
                      </div>
                    )}
                  </div>
                ) : (
                  searchResults.map((p) => {
                    const pendingOut = outgoingRequests.includes(p.playerId);
                    return (
                      <div key={p.playerId} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <MiniPawnAvatar />
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-bold text-white truncate">
                              {p.displayName} <span className="text-[11.5px] text-[#9E9B95] font-mono">({p.rating})</span>
                            </div>
                            <div className="text-[11px] font-mono text-[#8B8987] flex items-center gap-1.5">
                              <span>{p.playerId}</span>
                              <span>·</span>
                              <span className={p.online ? 'text-[#81B64C]' : 'text-[#8B8987]'}>
                                {p.online ? 'Online' : 'Offline'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {p.isFriend ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTargetFriendId(p.playerId);
                                setTargetFriendName(p.displayName);
                                setSubView('challenge');
                              }}
                              className="h-8 px-3 rounded-md bg-[#81B64C] hover:bg-[#95BB4A] text-white text-[11.5px] font-extrabold cursor-pointer"
                            >
                              Challenge
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={pendingOut || busy}
                              onClick={() => void handleAddFriendById(p.playerId)}
                              className="h-8 px-3 rounded-md bg-[#4A4742] hover:bg-[#5B5751] disabled:opacity-50 text-white text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              {pendingOut ? 'Sent' : 'Add'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Incoming Live Challenges */}
            {incomingChallenges.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12.5px] font-bold text-[#81B64C]">Incoming Challenges</div>
                <div className="rounded-xl bg-[#33302C] border border-[#81B64C]/40 divide-y divide-white/[0.06] overflow-hidden">
                  {incomingChallenges.map((ch) => (
                    <div key={ch.roomId} className="px-3.5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-extrabold text-white truncate">
                          {ch.hostName} ({ch.hostRating})
                        </div>
                        <div className="text-[11.5px] text-[#9E9B95]">
                          {ch.timeLabel} · {ch.variant === 'chess960' ? `Chess960 #${ch.chess960Index}` : 'Standard'} · {ch.rated ? 'Rated' : 'Unrated'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleJoinRoomByCode(ch.roomId)}
                        className="h-9 px-3.5 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] text-white text-[12px] font-extrabold cursor-pointer shrink-0"
                      >
                        Accept
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Incoming Friend Requests */}
            {incomingRequests.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12.5px] font-bold text-[#DAD7D2]">Friend Requests</div>
                <div className="rounded-xl bg-[#33302C] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                  {incomingRequests.map((req) => (
                    <div key={req.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MiniPawnAvatar />
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-bold text-white truncate">
                            {req.fromPlayer.displayName}
                          </div>
                          <div className="text-[11px] font-mono text-[#8B8987]">{req.fromId}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRespondRequest(req.id, 'accept')}
                          className="h-8 px-3 rounded-md bg-[#81B64C] text-white text-[11.5px] font-extrabold cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRespondRequest(req.id, 'decline')}
                          className="h-8 px-2.5 rounded-md bg-[#4A4742] text-[#DAD7D2] text-[11.5px] font-bold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active / Waiting Live Matches */}
            {activeRooms.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12.5px] font-bold text-[#DAD7D2]">Active Friend Matches</div>
                <div className="rounded-xl bg-[#33302C] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                  {activeRooms.map((rm) => (
                    <button
                      key={rm.roomId}
                      type="button"
                      onClick={() => void handleJoinRoomByCode(rm.roomId)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.05] text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-white truncate">
                          {rm.opponentName}
                        </div>
                        <div className="text-[11.5px] text-[#9E9B95] font-mono">
                          Code {rm.inviteCode} · {rm.timeLabel} · {rm.status === 'waiting' ? 'Waiting' : 'Live'}
                        </div>
                      </div>
                      <span className="h-8 px-3 rounded-md bg-[#81B64C] text-white text-[11.5px] font-extrabold inline-flex items-center shrink-0">
                        Open
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Friends List (exact empty state from frame 0:03 — ZERO fake bots!) */}
            {friends.length === 0 ? (
              <div className="py-10 text-center">
                <div className="text-[14.5px] font-extrabold text-white">
                  You haven&apos;t added any Friends yet
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-[12.5px] font-bold text-[#DAD7D2]">
                  Friends ({friends.length})
                </div>
                <div className="rounded-xl bg-[#33302C] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                  {friends.map((f) => (
                    <div key={f.playerId} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MiniPawnAvatar />
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-bold text-white truncate">
                            {f.displayName} <span className="text-[11.5px] font-mono text-[#9E9B95]">({f.rating})</span>
                          </div>
                          <div className="text-[11px] font-mono text-[#8B8987]">
                            {f.playerId} ·{' '}
                            <span className={f.online ? 'text-[#81B64C]' : 'text-[#8B8987]'}>
                              {f.online ? 'Online' : 'Offline'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetFriendId(f.playerId);
                          setTargetFriendName(f.displayName);
                          setSubView('challenge');
                        }}
                        className="h-8 px-3 rounded-md bg-[#81B64C] hover:bg-[#95BB4A] text-white text-[11.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        Challenge
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* === SUBVIEW 2: SEND CHALLENGE LINK (exact match to frame 0:17!) === */}
      {subView === 'challenge' && (
        <div className="flex-1 min-h-0 flex flex-col justify-between p-4 sm:p-6">
          <div className="w-full max-w-[680px] mx-auto space-y-5">
            {targetFriendName && (
              <div className="text-[13px] font-semibold text-[#DAD7D2]">
                Challenging <span className="font-extrabold text-white">{targetFriendName}</span> ({targetFriendId})
              </div>
            )}

            {/* Time Control Selector */}
            <button
              type="button"
              onClick={() => setTimerPickerOpen(true)}
              className="w-full h-12 px-4 rounded-xl bg-[#383531] hover:bg-[#43403B] border border-white/[0.06] flex items-center justify-between cursor-pointer"
            >
              <span className="w-5" aria-hidden="true" />
              <span className="inline-flex items-center gap-2 text-[14.5px] font-extrabold text-white">
                {selectedTimer.cat === 'bullet' ? (
                  <Flame className="w-4 h-4 text-[#E8882B] fill-[#E8882B]" />
                ) : selectedTimer.cat === 'blitz' ? (
                  <Zap className="w-4 h-4 text-[#F7C631] fill-[#F7C631]" />
                ) : (
                  <Clock className="w-4 h-4 text-[#81B64C]" />
                )}
                <span>{selectedTimer.label}</span>
              </span>
              <ChevronDown className="w-4 h-4 text-[#9E9B95]" />
            </button>

            {/* Type Row (Standard / Chess960) */}
            <div className="flex items-center justify-between px-1 py-2">
              <span className="text-[15px] font-semibold text-[#DAD7D2]">Type</span>
              <div className="flex items-center gap-2">
                {(['standard', 'chess960'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVariant(v)}
                    className={`h-9 px-4 rounded-lg text-[13.5px] font-extrabold cursor-pointer transition-colors ${
                      variant === v
                        ? 'bg-[#46433E] text-white border border-white/15'
                        : 'bg-[#2F2D29] text-[#9E9B95] hover:text-white'
                    }`}
                  >
                    {v === 'standard' ? 'Standard' : 'Chess960'}
                  </button>
                ))}
              </div>
            </div>

            {variant === 'chess960' && (
              <div className="rounded-xl bg-[#33302C] border border-white/[0.06] px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[13px] font-bold text-white">
                  <span>Position #</span>
                  <input
                    type="number"
                    min={0}
                    max={959}
                    value={chess960Index}
                    onChange={(e) => setChess960Index(Math.max(0, Math.min(959, Number(e.target.value) || 0)))}
                    className="w-20 h-8 px-2 rounded-md bg-[#22201D] border border-white/15 font-mono text-white text-center outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setChess960Index(randomChess960Index())}
                  className="h-8 px-3 rounded-md bg-[#46433E] hover:bg-[#54504A] text-[12px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Random
                </button>
              </div>
            )}

            {/* Rated Switch Row (exact match to frame 0:17) */}
            <div className="flex items-center justify-between px-1 py-2">
              <span className="text-[15px] font-semibold text-[#DAD7D2]">Rated</span>
              <button
                type="button"
                role="switch"
                aria-checked={rated}
                onClick={() => setRated((r) => !r)}
                className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer ${
                  rated ? 'bg-[#81B64C]' : 'bg-[#46433E]'
                }`}
              >
                <span
                  className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                    rated ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Big Beveled Green Bottom CTA */}
          <div className="w-full max-w-[920px] mx-auto pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateChallengeRoom()}
              className="w-full h-14 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] active:translate-y-[1px] border-b-[4px] border-[#45753C] text-white font-extrabold text-[17px] inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 shadow-md"
            >
              <Link2 className="w-5 h-5" />
              <span>{targetFriendName ? `Send Challenge to ${targetFriendName}` : 'Send Challenge Link'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Time Picker Modal inside Challenge Setup */}
      {timerPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setTimerPickerOpen(false)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl bg-[#2B2825] border border-white/10 p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setTimerPickerOpen(false)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
              <span className="text-[14.5px] font-extrabold">Time Control</span>
              <span className="w-8" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CHALLENGE_TIMERS.map((t) => {
                const active = selectedTimer.label === t.label;
                return (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => {
                      setSelectedTimer(t);
                      setTimerPickerOpen(false);
                    }}
                    className={`h-11 rounded-lg text-[13.5px] font-extrabold cursor-pointer border transition-colors ${
                      t.label === 'No Timer' ? 'col-span-3' : ''
                    } ${
                      active
                        ? 'bg-[#3B3935] border-[#81B64C] text-white'
                        : 'bg-[#383531] border-transparent text-[#DAD7D2] hover:bg-[#46433E]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Real Scannable QR Code Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl bg-[#2B2825] border border-white/10 p-5 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-extrabold">Share Profile & QR</span>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white rounded-xl p-3 inline-flex items-center justify-center mx-auto shadow">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Friend invite QR code" className="w-48 h-48 block" />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-xs text-black/60">
                  Generating QR...
                </div>
              )}
            </div>
            <div>
              <div className="text-[16px] font-extrabold text-white">{profile.displayName}</div>
              <div className="font-mono text-[13px] text-[#81B64C] font-bold mt-0.5">
                ID: {profile.playerId}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void copyText(profile.playerId, 'Player ID copied')}
                className="h-10 rounded-lg bg-[#383531] hover:bg-[#46433E] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                Copy ID
              </button>
              <button
                type="button"
                onClick={() => void handleShareInvite()}
                className="h-10 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search Contacts helper dialog (honest browser permissions alternative) */}
      {contactsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setContactsModalOpen(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl bg-[#383531] border border-white/10 p-5 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-[#DCE6F0] flex items-center justify-center mx-auto">
              <Users className="w-6 h-6 text-[#2C4762]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-[16px] font-extrabold text-white">Find Friends by ID</h3>
              <p className="text-[12.5px] text-[#B8B4AE] leading-relaxed">
                Web browsers don&apos;t share phone contacts directly. Paste your friend&apos;s <span className="font-mono text-white">GM-</span> Player ID or invite link to connect right away.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setContactsModalOpen(false)}
                className="h-10 rounded-lg bg-[#4A4742] hover:bg-[#5A5650] text-[13px] font-bold text-white cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setContactsModalOpen(false);
                  searchInputRef.current?.focus();
                }}
                className="h-10 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] text-[13px] font-extrabold text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Search ID
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
