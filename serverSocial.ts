import type { Express } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface ServerPlayer {
  playerId: string;
  displayName: string;
  rating: number;
  joinedAtMs: number;
  lastSeenMs: number;
}

export interface ServerFriendRequest {
  id: string;
  fromId: string;
  toId: string;
  createdAtMs: number;
  status: 'pending' | 'accepted' | 'declined';
}

export interface ServerRoomMove {
  from: number;
  to: number;
  promotion?: string;
  san: string;
  uci: string;
  fenAfter: string;
  by: 'white' | 'black';
  timestampMs: number;
}

export interface ServerRoomChat {
  id: number;
  senderId: string;
  senderName: string;
  text: string;
  timestampMs: number;
}

export interface ServerRoom {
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
  lastTickMs: number;
  rated: boolean;
  status: 'waiting' | 'playing' | 'finished' | 'aborted';
  winner: 'white' | 'black' | 'draw' | null;
  reason: string | null;
  drawOfferBy: 'white' | 'black' | null;
  moves: ServerRoomMove[];
  chat: ServerRoomChat[];
  createdAtMs: number;
  updatedAtMs: number;
}

interface StoreShape {
  players: Record<string, ServerPlayer>;
  friendships: Array<[string, string]>; // sorted [idA, idB]
  requests: ServerFriendRequest[];
  rooms: Record<string, ServerRoom>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'social_store.json');

const DEFAULT_STORE: StoreShape = {
  players: {},
  friendships: [],
  requests: [],
  rooms: {},
};

let store: StoreShape = loadStore();

function loadStore(): StoreShape {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreShape>;
      return {
        players: parsed.players ?? {},
        friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
        rooms: parsed.rooms ?? {},
      };
    }
  } catch {
    // ignore corrupt disk store
  }
  return { ...DEFAULT_STORE };
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STORE_FILE, JSON.stringify(store), 'utf8');
    } catch {
      // ignore disk errors
    }
  }, 250);
}

function normId(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase().slice(0, 32) : '';
}

function cleanText(raw: unknown, maxLen = 120): string {
  return typeof raw === 'string' ? raw.trim().slice(0, maxLen) : '';
}

function friendPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function areFriends(a: string, b: string): boolean {
  const [x, y] = friendPair(a, b);
  return store.friendships.some(([p, q]) => p === x && q === y);
}

function addFriendship(a: string, b: string) {
  if (!a || !b || a === b) return;
  if (areFriends(a, b)) return;
  store.friendships.push(friendPair(a, b));
  schedulePersist();
}

function syncRoomClocks(room: ServerRoom) {
  if (room.status !== 'playing' || room.initialMs <= 0) return;
  const now = Date.now();
  const elapsed = Math.max(0, now - room.lastTickMs);
  if (room.moves.length === 0) {
    room.lastTickMs = now;
    return;
  }
  if (room.turn === 'white') {
    room.whiteMs = Math.max(0, room.whiteMs - elapsed);
    if (room.whiteMs === 0) {
      room.status = 'finished';
      room.winner = 'black';
      room.reason = 'Timeout';
    }
  } else {
    room.blackMs = Math.max(0, room.blackMs - elapsed);
    if (room.blackMs === 0) {
      room.status = 'finished';
      room.winner = 'white';
      room.reason = 'Timeout';
    }
  }
  room.lastTickMs = now;
}

export function registerSocialRoutes(app: Express) {
  // Register / heartbeat a real player ID
  app.post('/api/players/register', (req, res) => {
    const playerId = normId(req.body?.playerId);
    if (!playerId) {
      return res.status(400).json({ error: 'Valid playerId is required.' });
    }
    const now = Date.now();
    const displayName = cleanText(req.body?.displayName, 28) || 'Player';
    const rating = Number.isFinite(Number(req.body?.rating))
      ? Math.max(100, Math.min(3500, Math.round(Number(req.body.rating))))
      : 1000;
    const joinedAtMs =
      Number.isFinite(Number(req.body?.joinedAtMs)) && Number(req.body.joinedAtMs) > 0
        ? Number(req.body.joinedAtMs)
        : now;

    const existing = store.players[playerId];
    store.players[playerId] = {
      playerId,
      displayName,
      rating,
      joinedAtMs: existing ? existing.joinedAtMs : joinedAtMs,
      lastSeenMs: now,
    };
    schedulePersist();
    return res.json({ player: store.players[playerId] });
  });

  // Search REAL registered players by exact ID or displayName (ZERO bots)
  app.get('/api/players/search', (req, res) => {
    const qRaw = cleanText(req.query.q, 48);
    const exclude = normId(req.query.exclude);
    if (!qRaw) return res.json({ players: [] });
    const qUpper = qRaw.toUpperCase();
    const qLower = qRaw.toLowerCase();
    const now = Date.now();

    const matches = Object.values(store.players)
      .filter((p) => {
        if (p.playerId === exclude) return false;
        return (
          p.playerId.toUpperCase().includes(qUpper) ||
          p.displayName.toLowerCase().includes(qLower)
        );
      })
      .slice(0, 20)
      .map((p) => ({
        ...p,
        online: now - p.lastSeenMs < 45_000,
        isFriend: exclude ? areFriends(exclude, p.playerId) : false,
      }));

    return res.json({ players: matches });
  });

  // Full live social state for a player (friends, pending requests, live challenges)
  app.get('/api/social/state', (req, res) => {
    const playerId = normId(req.query.playerId);
    if (!playerId) return res.status(400).json({ error: 'playerId is required.' });
    const now = Date.now();
    if (store.players[playerId]) {
      store.players[playerId].lastSeenMs = now;
    }

    const friendIds = store.friendships
      .filter(([a, b]) => a === playerId || b === playerId)
      .map(([a, b]) => (a === playerId ? b : a));

    const friends = friendIds
      .map((fid) => store.players[fid])
      .filter((p): p is ServerPlayer => Boolean(p))
      .map((p) => ({
        ...p,
        online: now - p.lastSeenMs < 45_000,
      }))
      .sort((a, b) => Number(b.online) - Number(a.online) || a.displayName.localeCompare(b.displayName));

    const incomingRequests = store.requests
      .filter((r) => r.toId === playerId && r.status === 'pending')
      .map((r) => ({
        ...r,
        fromPlayer: store.players[r.fromId] ?? {
          playerId: r.fromId,
          displayName: r.fromId,
          rating: 1000,
          joinedAtMs: r.createdAtMs,
          lastSeenMs: r.createdAtMs,
        },
      }));

    const outgoingRequests = store.requests
      .filter((r) => r.fromId === playerId && r.status === 'pending')
      .map((r) => r.toId);

    const outgoingRequestDetails = store.requests
      .filter((r) => r.fromId === playerId && r.status === 'pending')
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((r) => ({
        id: r.id,
        toId: r.toId,
        createdAtMs: r.createdAtMs,
        toPlayer: store.players[r.toId] ?? {
          playerId: r.toId,
          displayName: r.toId,
          rating: 1000,
          joinedAtMs: r.createdAtMs,
          lastSeenMs: r.createdAtMs,
        },
      }));

    const incomingChallenges = Object.values(store.rooms)
      .filter(
        (rm) =>
          rm.status === 'waiting' &&
          rm.invitedPlayerId === playerId &&
          rm.hostId !== playerId &&
          now - rm.createdAtMs < 3_600_000
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((rm) => ({
        roomId: rm.roomId,
        inviteCode: rm.inviteCode,
        hostId: rm.hostId,
        hostName: rm.whiteId === rm.hostId ? rm.whiteName : rm.blackName,
        hostRating: rm.whiteId === rm.hostId ? rm.whiteRating : rm.blackRating,
        variant: rm.variant,
        chess960Index: rm.chess960Index,
        timeLabel: rm.timeLabel,
        rated: rm.rated,
        createdAtMs: rm.createdAtMs,
      }));

    const activeRooms = Object.values(store.rooms)
      .filter(
        (rm) =>
          (rm.status === 'waiting' || rm.status === 'playing') &&
          (rm.whiteId === playerId || rm.blackId === playerId) &&
          now - rm.updatedAtMs < 3_600_000
      )
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, 6)
      .map((rm) => ({
        roomId: rm.roomId,
        inviteCode: rm.inviteCode,
        status: rm.status,
        opponentName:
          rm.whiteId === playerId
            ? rm.blackId
              ? rm.blackName
              : 'Waiting for opponent...'
            : rm.whiteName,
        timeLabel: rm.timeLabel,
        variant: rm.variant,
        turn: rm.turn,
      }));

    return res.json({
      friends,
      incomingRequests,
      outgoingRequests,
      outgoingRequestDetails,
      incomingChallenges,
      activeRooms,
    });
  });

  // Send a real friend request by Player ID
  app.post('/api/friends/request', (req, res) => {
    const fromId = normId(req.body?.fromId);
    const toId = normId(req.body?.toId);
    if (!fromId || !toId) {
      return res.status(400).json({ error: 'Both player IDs are required.' });
    }
    if (fromId === toId) {
      return res.status(400).json({ error: 'You cannot add your own Player ID.' });
    }
    if (!store.players[toId]) {
      return res.status(404).json({
        error: 'No player found with that ID yet. Ask your friend to open the app once so their ID is registered.',
      });
    }
    if (areFriends(fromId, toId)) {
      return res.json({ ok: true, alreadyFriends: true });
    }
    // If reverse pending request exists, auto-accept both as friends!
    const reverse = store.requests.find(
      (r) => r.fromId === toId && r.toId === fromId && r.status === 'pending'
    );
    if (reverse) {
      reverse.status = 'accepted';
      addFriendship(fromId, toId);
      return res.json({ ok: true, accepted: true });
    }
    const existing = store.requests.find(
      (r) => r.fromId === fromId && r.toId === toId && r.status === 'pending'
    );
    if (existing) {
      return res.json({ ok: true, request: existing, alreadyPending: true });
    }
    const reqObj: ServerFriendRequest = {
      id: `fr-${crypto.randomBytes(4).toString('hex')}`,
      fromId,
      toId,
      createdAtMs: Date.now(),
      status: 'pending',
    };
    store.requests.push(reqObj);
    schedulePersist();
    return res.json({ ok: true, request: reqObj });
  });

  // Accept / decline a real friend request
  app.post('/api/friends/respond', (req, res) => {
    const requestId = cleanText(req.body?.requestId, 48);
    const playerId = normId(req.body?.playerId);
    const action = req.body?.action === 'accept' ? 'accept' : 'decline';
    const found = store.requests.find((r) => r.id === requestId && r.toId === playerId);
    if (!found) {
      return res.status(404).json({ error: 'Friend request not found.' });
    }
    found.status = action === 'accept' ? 'accepted' : 'declined';
    if (action === 'accept') {
      addFriendship(found.fromId, found.toId);
    }
    schedulePersist();
    return res.json({ ok: true, status: found.status });
  });

  // Cancel an outgoing pending friend request
  app.post('/api/friends/cancel', (req, res) => {
    const requestId = cleanText(req.body?.requestId, 48);
    const playerId = normId(req.body?.playerId);
    const idx = store.requests.findIndex(
      (r) => r.id === requestId && r.fromId === playerId && r.status === 'pending'
    );
    if (idx === -1) {
      return res.status(404).json({ error: 'Pending request not found.' });
    }
    store.requests.splice(idx, 1);
    schedulePersist();
    return res.json({ ok: true });
  });

  // Create a real live multiplayer room / challenge link
  app.post('/api/rooms/create', (req, res) => {
    const hostId = normId(req.body?.hostId);
    if (!hostId) return res.status(400).json({ error: 'hostId is required.' });
    const hostName = cleanText(req.body?.hostName, 28) || 'Player';
    const hostRating = Number.isFinite(Number(req.body?.hostRating))
      ? Math.max(100, Math.min(3500, Math.round(Number(req.body.hostRating))))
      : 1000;
    const invitedPlayerId = normId(req.body?.invitedPlayerId) || undefined;
    const variant: 'standard' | 'chess960' = req.body?.variant === 'chess960' ? 'chess960' : 'standard';
    const chess960Index =
      variant === 'chess960' && Number.isFinite(Number(req.body?.chess960Index))
        ? Math.max(0, Math.min(959, Math.round(Number(req.body.chess960Index))))
        : undefined;
    const initialFen =
      cleanText(req.body?.initialFen, 140) ||
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const timeLabel = cleanText(req.body?.timeLabel, 32) || '5 min';
    const initialMs = Math.max(0, Number(req.body?.initialMs) || 0);
    const incrementMs = Math.max(0, Number(req.body?.incrementMs) || 0);
    const rated = Boolean(req.body?.rated);

    const roomId = crypto.randomBytes(4).toString('hex').toUpperCase();
    const inviteCode = roomId;
    const now = Date.now();

    const room: ServerRoom = {
      roomId,
      inviteCode,
      hostId,
      invitedPlayerId,
      whiteId: hostId,
      whiteName: hostName,
      whiteRating: hostRating,
      blackId: null,
      blackName: invitedPlayerId && store.players[invitedPlayerId] ? store.players[invitedPlayerId].displayName : 'Waiting...',
      blackRating: invitedPlayerId && store.players[invitedPlayerId] ? store.players[invitedPlayerId].rating : 1000,
      variant,
      chess960Index,
      initialFen,
      fen: initialFen,
      turn: initialFen.split(' ')[1] === 'b' ? 'black' : 'white',
      timeLabel,
      initialMs,
      incrementMs,
      whiteMs: initialMs,
      blackMs: initialMs,
      lastTickMs: now,
      rated,
      status: 'waiting',
      winner: null,
      reason: null,
      drawOfferBy: null,
      moves: [],
      chat: [],
      createdAtMs: now,
      updatedAtMs: now,
    };

    store.rooms[roomId] = room;
    schedulePersist();
    return res.json({ room });
  });

  // Join a real room by roomId / invite code (auto-adds mutual friendship!)
  app.post('/api/rooms/join', (req, res) => {
    const code = normId(req.body?.roomId || req.body?.code);
    const playerId = normId(req.body?.playerId);
    const displayName = cleanText(req.body?.displayName, 28) || 'Player';
    const rating = Number.isFinite(Number(req.body?.rating))
      ? Math.max(100, Math.min(3500, Math.round(Number(req.body.rating))))
      : 1000;

    if (!code || !playerId) {
      return res.status(400).json({ error: 'Room code and playerId are required.' });
    }
    const room = store.rooms[code];
    if (!room) {
      return res.status(404).json({ error: 'Challenge room not found or expired.' });
    }

    if (room.whiteId === playerId || room.blackId === playerId) {
      syncRoomClocks(room);
      return res.json({ room, color: room.whiteId === playerId ? 'white' : 'black' });
    }

    if (room.status !== 'waiting' || room.blackId) {
      return res.status(409).json({ error: 'This challenge room is already full.' });
    }

    const now = Date.now();
    room.blackId = playerId;
    room.blackName = displayName;
    room.blackRating = rating;
    room.status = 'playing';
    room.lastTickMs = now;
    room.updatedAtMs = now;

    // Automatically link players as mutual friends when joining a direct challenge invite!
    if (room.whiteId && room.whiteId !== playerId) {
      addFriendship(room.whiteId, playerId);
    }
    schedulePersist();
    return res.json({ room, color: 'black' });
  });

  // Fetch authoritative room state
  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = normId(req.params.roomId);
    const room = store.rooms[roomId];
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    syncRoomClocks(room);
    return res.json({ room });
  });

  // Submit a move to an active room (authoritative turn check + idempotency by ply)
  app.post('/api/rooms/:roomId/move', (req, res) => {
    const roomId = normId(req.params.roomId);
    const room = store.rooms[roomId];
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    syncRoomClocks(room);
    if (room.status !== 'playing') {
      return res.status(409).json({ error: 'Game is no longer active.', room });
    }
    const playerId = normId(req.body?.playerId);
    const playerSide: 'white' | 'black' | null =
      room.whiteId === playerId ? 'white' : room.blackId === playerId ? 'black' : null;
    if (!playerSide) {
      return res.status(403).json({ error: 'You are not a player in this match.' });
    }
    if (room.turn !== playerSide) {
      return res.status(409).json({ error: 'It is not your turn.', room });
    }
    const from = Number(req.body?.from);
    const to = Number(req.body?.to);
    const fenAfter = cleanText(req.body?.fenAfter, 140);
    const san = cleanText(req.body?.san, 24);
    const uci = cleanText(req.body?.uci, 10);
    const promotion = cleanText(req.body?.promotion, 2) || undefined;
    if (!Number.isInteger(from) || !Number.isInteger(to) || !fenAfter) {
      return res.status(400).json({ error: 'Invalid move payload.' });
    }

    const now = Date.now();
    if (room.initialMs > 0) {
      if (playerSide === 'white') room.whiteMs += room.incrementMs;
      else room.blackMs += room.incrementMs;
    }

    room.moves.push({
      from,
      to,
      promotion,
      san,
      uci,
      fenAfter,
      by: playerSide,
      timestampMs: now,
    });
    room.fen = fenAfter;
    room.turn = playerSide === 'white' ? 'black' : 'white';
    room.drawOfferBy = null;
    room.lastTickMs = now;
    room.updatedAtMs = now;

    if (req.body?.gameOverStatus) {
      const winner = req.body?.winner === 'white' || req.body?.winner === 'black' || req.body?.winner === 'draw'
        ? req.body.winner
        : null;
      room.status = 'finished';
      room.winner = winner;
      room.reason = cleanText(req.body?.reason, 48) || String(req.body.gameOverStatus);
    }

    schedulePersist();
    return res.json({ room });
  });

  // Room actions: resign, abort, draw offer/accept/decline, chat
  app.post('/api/rooms/:roomId/action', (req, res) => {
    const roomId = normId(req.params.roomId);
    const room = store.rooms[roomId];
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    syncRoomClocks(room);
    const playerId = normId(req.body?.playerId);
    const playerSide: 'white' | 'black' | null =
      room.whiteId === playerId ? 'white' : room.blackId === playerId ? 'black' : null;
    if (!playerSide) {
      return res.status(403).json({ error: 'You are not a player in this match.' });
    }
    const action = cleanText(req.body?.action, 24);
    const now = Date.now();

    if (action === 'resign' && room.status === 'playing') {
      room.status = 'finished';
      room.winner = playerSide === 'white' ? 'black' : 'white';
      room.reason = 'Resignation';
    } else if (action === 'abort' && (room.status === 'waiting' || (room.status === 'playing' && room.moves.length === 0))) {
      room.status = 'aborted';
      room.winner = null;
      room.reason = 'Game Aborted';
    } else if (action === 'draw_offer' && room.status === 'playing') {
      room.drawOfferBy = playerSide;
    } else if (action === 'draw_accept' && room.status === 'playing' && room.drawOfferBy && room.drawOfferBy !== playerSide) {
      room.status = 'finished';
      room.winner = 'draw';
      room.reason = 'Draw Agreed';
      room.drawOfferBy = null;
    } else if (action === 'draw_decline') {
      room.drawOfferBy = null;
    } else if (action === 'chat') {
      const text = cleanText(req.body?.text, 240);
      if (text) {
        room.chat.push({
          id: room.chat.length + 1,
          senderId: playerId,
          senderName: playerSide === 'white' ? room.whiteName : room.blackName,
          text,
          timestampMs: now,
        });
      }
    }

    room.updatedAtMs = now;
    schedulePersist();
    return res.json({ room });
  });
}
