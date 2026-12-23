import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Send,
  Swords,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { type PlayerProfile } from '../engine/statsEngine';
import { type OnlineRoomInfo } from './PlayFriendView';

export type FriendsHubTab = 'friends' | 'requests' | 'sent';

interface FriendPlayer {
  playerId: string;
  displayName: string;
  rating: number;
  online: boolean;
}

interface IncomingRequest {
  id: string;
  fromId: string;
  createdAtMs: number;
  fromPlayer: { playerId: string; displayName: string; rating: number };
}

interface OutgoingRequestDetail {
  id: string;
  toId: string;
  createdAtMs: number;
  toPlayer: { playerId: string; displayName: string; rating: number };
}

interface IncomingChallenge {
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

interface FriendsHubModalProps {
  open: boolean;
  profile: PlayerProfile;
  userRating: number;
  onClose: () => void;
  onOpenFindFriends: (subView?: 'menu' | 'challenge' | 'qr') => void;
  onEnterRoom: (room: OnlineRoomInfo, myColor: 'white' | 'black') => void;
  onToast: (msg: string) => void;
  onPendingCountChange?: (count: number) => void;
}

function formatShortDate(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const PawnBadgeAvatar: React.FC<{ online?: boolean }> = ({ online }) => (
  <div className="relative w-10 h-10 rounded-lg bg-[#D6D4CF] flex items-center justify-center shrink-0">
    <svg viewBox="0 0 40 40" className="w-[74%] h-[74%]" aria-hidden="true">
      <path
        d="M20 7c-2.6 0-4.6 2-4.6 4.5 0 1 .3 1.9.9 2.6-2.2 1.2-3.6 3.5-3.6 6.1 0 2.2 1 4.2 2.7 5.5-3.6 1.3-7.9 5.5-7.9 11.3h25c0-5.8-4.3-10-7.9-11.3 1.7-1.3 2.7-3.3 2.7-5.5 0-2.6-1.4-4.9-3.6-6.1.6-.7.9-1.6.9-2.6C24.6 9 22.6 7 20 7z"
        fill="#F4F3EF"
        stroke="#A6A39D"
        strokeWidth="1.4"
      />
    </svg>
    {typeof online === 'boolean' && (
      <span
        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#302E2B] ${
          online ? 'bg-[#81B64C]' : 'bg-[#7A7772]'
        }`}
      />
    )}
  </div>
);

export const FriendsHubModal: React.FC<FriendsHubModalProps> = ({
  open,
  profile,
  userRating,
  onClose,
  onOpenFindFriends,
  onEnterRoom,
  onToast,
  onPendingCountChange,
}) => {
  const [tab, setTab] = useState<FriendsHubTab>('friends');
  const [friends, setFriends] = useState<FriendPlayer[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<IncomingRequest[]>([]);
  const [outgoingDetails, setOutgoingDetails] = useState<OutgoingRequestDetail[]>([]);
  const [incomingChallenges, setIncomingChallenges] = useState<IncomingChallenge[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch(`/api/social/state?playerId=${encodeURIComponent(profile.playerId)}`);
      if (!res.ok) return;
      const data = await res.json();
      const nextFriends: FriendPlayer[] = Array.isArray(data.friends) ? data.friends : [];
      const nextIn: IncomingRequest[] = Array.isArray(data.incomingRequests) ? data.incomingRequests : [];
      const nextOut: OutgoingRequestDetail[] = Array.isArray(data.outgoingRequestDetails)
        ? data.outgoingRequestDetails
        : [];
      const nextCh: IncomingChallenge[] = Array.isArray(data.incomingChallenges)
        ? data.incomingChallenges
        : [];
      setFriends(nextFriends);
      setIncomingRequests(nextIn);
      setOutgoingDetails(nextOut);
      setIncomingChallenges(nextCh);
      onPendingCountChange?.(nextIn.length + nextCh.length);
    } catch {
      // ignore transient network failure
    }
  }, [profile.playerId, onPendingCountChange]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    loadState().finally(() => setLoading(false));
    const id = window.setInterval(loadState, 3000);
    return () => window.clearInterval(id);
  }, [open, loadState]);

  if (!open) return null;

  const requestsTotal = incomingRequests.length + incomingChallenges.length;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(profile.playerId);
      setCopied(true);
      onToast('Player ID copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast(profile.playerId);
    }
  };

  const handleRespond = async (requestId: string, action: 'accept' | 'decline') => {
    setBusyId(requestId);
    try {
      const res = await fetch('/api/friends/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          playerId: profile.playerId,
          action,
        }),
      });
      if (res.ok) {
        onToast(action === 'accept' ? 'Friend request accepted!' : 'Friend request declined');
        await loadState();
        if (action === 'accept') {
          setTab('friends');
        }
      } else {
        const data = await res.json().catch(() => ({}));
        onToast(data.error || 'Could not update request');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSent = async (requestId: string) => {
    setBusyId(requestId);
    try {
      const res = await fetch('/api/friends/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          playerId: profile.playerId,
        }),
      });
      if (res.ok) {
        onToast('Friend request cancelled');
        await loadState();
      } else {
        const data = await res.json().catch(() => ({}));
        onToast(data.error || 'Could not cancel request');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleChallengeFriend = async (friend: FriendPlayer) => {
    setBusyId(friend.playerId);
    try {
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostId: profile.playerId,
          hostName: profile.displayName,
          hostRating: userRating,
          invitedPlayerId: friend.playerId,
          variant: 'standard',
          timeLabel: '5 min',
          initialMs: 300_000,
          incrementMs: 0,
          rated: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.room) {
        onClose();
        onEnterRoom(data.room as OnlineRoomInfo, data.myColor === 'black' ? 'black' : 'white');
      } else {
        onToast(data?.error || 'Could not create challenge');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleJoinChallenge = async (ch: IncomingChallenge) => {
    setBusyId(ch.roomId);
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codeOrRoomId: ch.roomId,
          playerId: profile.playerId,
          displayName: profile.displayName,
          rating: userRating,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.room) {
        onClose();
        onEnterRoom(data.room as OnlineRoomInfo, data.myColor === 'black' ? 'black' : 'white');
      } else {
        onToast(data?.error || 'Challenge no longer available');
        await loadState();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-start sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[440px] sm:rounded-2xl bg-[#262421] border border-[#3D3B38] shadow-2xl text-white flex flex-col max-h-[100dvh] sm:max-h-[82vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-4 py-3.5 bg-[#22201E] border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#383531] flex items-center justify-center text-[#81B64C] shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-extrabold leading-tight">Friends</h2>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#BABABA] hover:text-white cursor-pointer"
              >
                <span>ID: {profile.playerId}</span>
                {copied ? <Check className="w-3 h-3 text-[#81B64C]" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close friends"
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-[#BABABA] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Sections: Accepted Friends | Incoming Requests | Sent */}
        <div className="grid grid-cols-3 bg-[#22201E] border-b border-white/[0.07] px-2 pt-1 shrink-0">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`py-2.5 text-[12.5px] font-extrabold border-b-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'friends'
                ? 'border-[#81B64C] text-white'
                : 'border-transparent text-[#9D9A94] hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Friends</span>
            {friends.length > 0 && (
              <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#383531] text-[#D7D4CE]">
                {friends.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`py-2.5 text-[12.5px] font-extrabold border-b-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'requests'
                ? 'border-[#81B64C] text-white'
                : 'border-transparent text-[#9D9A94] hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Requests</span>
            {requestsTotal > 0 && (
              <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#CA3431] text-white">
                {requestsTotal}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('sent')}
            className={`py-2.5 text-[12.5px] font-extrabold border-b-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'sent'
                ? 'border-[#81B64C] text-white'
                : 'border-transparent text-[#9D9A94] hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Sent</span>
            {outgoingDetails.length > 0 && (
              <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#383531] text-[#D7D4CE]">
                {outgoingDetails.length}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-[260px] overflow-y-auto p-3.5 space-y-2.5">
          {loading && friends.length === 0 && incomingRequests.length === 0 && outgoingDetails.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#9D9A94]">Loading friends...</div>
          ) : tab === 'friends' ? (
            friends.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#302E2B] text-[#8B8987] flex items-center justify-center mx-auto">
                  <Users className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-[14.5px] font-bold text-white">No accepted friends yet</p>
                  <p className="text-[12.5px] text-[#9D9A94]">
                    When someone accepts your request or you accept theirs, they will appear here.
                  </p>
                </div>
              </div>
            ) : (
              friends.map((f) => (
                <div
                  key={f.playerId}
                  className="rounded-xl bg-[#302E2B] border border-white/[0.05] px-3 py-2.5 flex items-center gap-3"
                >
                  <PawnBadgeAvatar online={f.online} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] font-extrabold text-white truncate">
                        {f.displayName}
                      </span>
                      <span className="text-[12px] font-bold text-[#9D9A94] tabular-nums">
                        ({f.rating})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[#9D9A94]">
                      <span className="font-mono">{f.playerId}</span>
                      <span>·</span>
                      <span className={f.online ? 'text-[#81B64C] font-semibold' : ''}>
                        {f.online ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === f.playerId}
                    onClick={() => handleChallengeFriend(f)}
                    className="h-9 px-3 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] border-b-2 border-[#45753C] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>Play</span>
                  </button>
                </div>
              ))
            )
          ) : tab === 'requests' ? (
            incomingRequests.length === 0 && incomingChallenges.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#302E2B] text-[#8B8987] flex items-center justify-center mx-auto">
                  <UserPlus className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-[14.5px] font-bold text-white">No incoming requests</p>
                  <p className="text-[12.5px] text-[#9D9A94]">
                    Share your Player ID so other players can send you a friend request or match challenge.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {incomingChallenges.length > 0 && (
                  <div className="space-y-2 pb-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#F7C631] px-1">
                      Game Challenges ({incomingChallenges.length})
                    </div>
                    {incomingChallenges.map((ch) => (
                      <div
                        key={ch.roomId}
                        className="rounded-xl bg-[#302E2B] border border-[#F7C631]/35 px-3 py-2.5 flex items-center gap-3"
                      >
                        <PawnBadgeAvatar online={true} />
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px] font-extrabold text-white truncate">
                            {ch.hostName}{' '}
                            <span className="text-[12px] font-bold text-[#9D9A94]">
                              ({ch.hostRating})
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#F7C631] font-semibold truncate">
                            {ch.timeLabel} · {ch.variant === 'chess960' ? `Chess960 #${ch.chess960Index ?? ''}` : 'Standard'} · {ch.rated ? 'Rated' : 'Unrated'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === ch.roomId}
                          onClick={() => handleJoinChallenge(ch)}
                          className="h-9 px-3 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] border-b-2 border-[#45753C] text-white text-[12px] font-extrabold cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {incomingRequests.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#9D9A94] px-1">
                      Friend Requests ({incomingRequests.length})
                    </div>
                    {incomingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl bg-[#302E2B] border border-white/[0.06] px-3 py-2.5 flex items-center gap-3"
                      >
                        <PawnBadgeAvatar />
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px] font-extrabold text-white truncate">
                            {req.fromPlayer.displayName}{' '}
                            <span className="text-[12px] font-bold text-[#9D9A94]">
                              ({req.fromPlayer.rating})
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[#9D9A94]">
                            <span className="font-mono">{req.fromPlayer.playerId}</span>
                            <span>·</span>
                            <span>{formatShortDate(req.createdAtMs)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleRespond(req.id, 'accept')}
                            className="h-8 px-2.5 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] text-white text-[12px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleRespond(req.id, 'decline')}
                            aria-label="Decline request"
                            className="w-8 h-8 rounded-lg bg-[#3F3C38] hover:bg-[#CA3431]/80 text-[#D7D4CE] hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )
          ) : outgoingDetails.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#302E2B] text-[#8B8987] flex items-center justify-center mx-auto">
                <Send className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-[14.5px] font-bold text-white">No pending sent requests</p>
                <p className="text-[12.5px] text-[#9D9A94]">
                  Friend requests you send to other players will appear here until they accept.
                </p>
              </div>
            </div>
          ) : (
            outgoingDetails.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-[#302E2B] border border-white/[0.05] px-3 py-2.5 flex items-center gap-3"
              >
                <PawnBadgeAvatar />
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-extrabold text-white truncate">
                    {req.toPlayer.displayName}{' '}
                    <span className="text-[12px] font-bold text-[#9D9A94]">
                      ({req.toPlayer.rating})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9D9A94]">
                    <Clock className="w-3 h-3" />
                    <span>Pending · {formatShortDate(req.createdAtMs)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={() => handleCancelSent(req.id)}
                  className="h-8 px-2.5 rounded-lg bg-[#3F3C38] hover:bg-[#524E49] text-[#D7D4CE] text-[12px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            ))
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-3.5 py-3 bg-[#22201E] border-t border-white/[0.06] shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFindFriends('menu');
            }}
            className="w-full h-11 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] text-white text-[13.5px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Find & Add Friends</span>
          </button>
        </div>
      </div>
    </div>
  );
};
