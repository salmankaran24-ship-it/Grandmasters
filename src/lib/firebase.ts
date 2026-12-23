import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { type HistoryEntry, type PlayerRatings } from '../components/HomeDashboard';
import { type RatingEvent } from '../engine/statsEngine';
import { type ActivityPost, type ExtendedProfile, type ProfilePrivacy } from '../engine/profileEngine';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export { app };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// Sanitizers matching firebase-blueprint.json maxLength & pattern constraints
function cleanId(raw: string, fallbackPrefix = 'id'): string {
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return safe.length > 0 ? safe : `${fallbackPrefix}-${Date.now()}`;
}

function clampStr(raw: string | undefined | null, maxLen: number): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

function clampInt(raw: number | undefined, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.round(Number(raw))));
}

function cleanCountry(raw: string | undefined): string {
  const up = (raw ?? 'IN').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  return up.length >= 2 ? up : 'IN';
}

export interface CloudUserBundle {
  exists: boolean;
  profile?: Partial<ExtendedProfile>;
  ratings?: PlayerRatings;
  streak?: number;
  privacy?: ProfilePrivacy;
  games: HistoryEntry[];
  ratingEvents: RatingEvent[];
  posts: ActivityPost[];
}

export async function loadCloudUserBundle(uid: string): Promise<CloudUserBundle> {
  const safeUid = cleanId(uid, 'u');
  const userPath = `users/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) {
      return { exists: false, games: [], ratingEvents: [], posts: [] };
    }
    const d = snap.data();

    let privacy: ProfilePrivacy | undefined;
    try {
      const privSnap = await getDoc(doc(db, 'users', safeUid, 'private', 'info'));
      if (privSnap.exists()) {
        const pv = privSnap.data();
        privacy = {
          showOnlineStatus: Boolean(pv.showOnlineStatus),
          showActivityFeed: Boolean(pv.showActivityFeed),
          allowFriendRequests: Boolean(pv.allowFriendRequests),
          showGameHistory: Boolean(pv.showGameHistory),
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `${userPath}/private/info`);
    }

    const gamesPath = `${userPath}/games`;
    let games: HistoryEntry[] = [];
    try {
      const gq = query(
        collection(db, 'users', safeUid, 'games'),
        where('ownerId', '==', safeUid),
        orderBy('timestampMs', 'desc'),
        limit(50)
      );
      const gs = await getDocs(gq);
      games = gs.docs.map((gDoc) => {
        const g = gDoc.data();
        return {
          id: String(g.gameId || gDoc.id),
          opponentName: String(g.opponentName || 'Opponent'),
          opponentElo: Number(g.opponentElo || 1000),
          flag: String(g.flag || 'IN'),
          category: (g.category || 'Blitz') as HistoryEntry['category'],
          result: (g.result || 'draw') as HistoryEntry['result'],
          dateLabel: String(g.dateLabel || 'Today'),
          playerColor: (g.playerColor === 'black' ? 'black' : 'white'),
          resultReason: g.resultReason ? String(g.resultReason) : undefined,
          pgn: g.pgn ? String(g.pgn) : undefined,
          timestampMs: Number(g.timestampMs || Date.now()),
          ratingDelta: typeof g.ratingDelta === 'number' ? g.ratingDelta : undefined,
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, gamesPath);
    }

    const eventsPath = `${userPath}/ratingEvents`;
    let ratingEvents: RatingEvent[] = [];
    try {
      const eq = query(
        collection(db, 'users', safeUid, 'ratingEvents'),
        where('ownerId', '==', safeUid),
        orderBy('timestampMs', 'desc'),
        limit(200)
      );
      const es = await getDocs(eq);
      ratingEvents = es.docs
        .map((eDoc) => {
          const e = eDoc.data();
          return {
            id: String(e.eventId || eDoc.id),
            mode: e.mode as RatingEvent['mode'],
            color: (e.color || 'none') as RatingEvent['color'],
            timestampMs: Number(e.timestampMs || Date.now()),
            ratingAfter: Number(e.ratingAfter || 1000),
            delta: Number(e.delta || 0),
            opponent: e.opponent ? String(e.opponent) : undefined,
            result: e.result as RatingEvent['result'],
          };
        })
        .reverse();
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, eventsPath);
    }

    const postsPath = `${userPath}/posts`;
    let posts: ActivityPost[] = [];
    try {
      const pq = query(
        collection(db, 'users', safeUid, 'posts'),
        where('ownerId', '==', safeUid),
        orderBy('timestampMs', 'desc'),
        limit(50)
      );
      const ps = await getDocs(pq);
      posts = ps.docs.map((pDoc) => {
        const p = pDoc.data();
        return {
          id: String(p.postId || pDoc.id),
          kind: 'post',
          title: String(p.title || ''),
          timestampMs: Number(p.timestampMs || Date.now()),
          likedByMe: Boolean(p.likedByMe),
          likes: p.likedByMe ? 1 : 0,
          comments: [],
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, postsPath);
    }

    return {
      exists: true,
      profile: {
        playerId: String(d.playerId || ''),
        displayName: String(d.displayName || 'Player'),
        flair: String(d.flair || ''),
        bio: String(d.bio || ''),
        firstName: String(d.firstName || ''),
        lastName: String(d.lastName || ''),
        countryCode: String(d.countryCode || 'IN'),
        location: String(d.location || ''),
        language: String(d.language || 'English'),
        profileViews: Number(d.profileViews || 1),
        joinedAtMs: Number(d.joinedAtMs || Date.now()),
      },
      ratings: {
        rapid: Number(d.rapidRating || 1057),
        daily: Number(d.dailyRating || 995),
        blitz: Number(d.blitzRating || 638),
        bullet: Number(d.bulletRating || 582),
        puzzle: Number(d.puzzleRating || 1480),
      },
      streak: Number(d.streak || 0),
      privacy,
      games,
      ratingEvents,
      posts,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }
}

export async function upsertCloudProfile(params: {
  uid: string;
  profile: ExtendedProfile;
  ratings: PlayerRatings;
  streak: number;
  photoUrl?: string | null;
}) {
  const safeUid = cleanId(params.uid, 'u');
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  const safePhoto =
    params.photoUrl && params.photoUrl.startsWith('https://')
      ? params.photoUrl.slice(0, 512)
      : '';
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: safeUid,
        playerId: cleanId(params.profile.playerId, 'GM'),
        displayName: clampStr(params.profile.displayName, 32) || 'Player',
        photoUrl: safePhoto,
        flair: clampStr(params.profile.flair, 24),
        bio: clampStr(params.profile.bio, 120),
        firstName: clampStr(params.profile.firstName, 30),
        lastName: clampStr(params.profile.lastName, 30),
        countryCode: cleanCountry(params.profile.countryCode),
        location: clampStr(params.profile.location, 48),
        language: clampStr(params.profile.language, 24) || 'English',
        streak: clampInt(params.streak, 0, 10000, 0),
        profileViews: clampInt(params.profile.profileViews, 0, 10000000, 1),
        rapidRating: clampInt(params.ratings.rapid, 100, 4000, 1000),
        dailyRating: clampInt(params.ratings.daily, 100, 4000, 1000),
        blitzRating: clampInt(params.ratings.blitz, 100, 4000, 1000),
        bulletRating: clampInt(params.ratings.bullet, 100, 4000, 1000),
        puzzleRating: clampInt(params.ratings.puzzle, 100, 4000, 1200),
        joinedAtMs: clampInt(params.profile.joinedAtMs, 1, Date.now() + 86_400_000, Date.now()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampStr(params.profile.displayName, 32) || 'Player',
        photoUrl: safePhoto,
        flair: clampStr(params.profile.flair, 24),
        bio: clampStr(params.profile.bio, 120),
        firstName: clampStr(params.profile.firstName, 30),
        lastName: clampStr(params.profile.lastName, 30),
        countryCode: cleanCountry(params.profile.countryCode),
        location: clampStr(params.profile.location, 48),
        language: clampStr(params.profile.language, 24) || 'English',
        streak: clampInt(params.streak, 0, 10000, 0),
        profileViews: clampInt(params.profile.profileViews, 0, 10000000, 1),
        rapidRating: clampInt(params.ratings.rapid, 100, 4000, 1000),
        dailyRating: clampInt(params.ratings.daily, 100, 4000, 1000),
        blitzRating: clampInt(params.ratings.blitz, 100, 4000, 1000),
        bulletRating: clampInt(params.ratings.bullet, 100, 4000, 1000),
        puzzleRating: clampInt(params.ratings.puzzle, 100, 4000, 1200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCloudPrivateInfo(params: {
  uid: string;
  email: string;
  privacy: ProfilePrivacy;
}) {
  const safeUid = cleanId(params.uid, 'u');
  const path = `users/${safeUid}/private/info`;
  const ref = doc(db, 'users', safeUid, 'private', 'info');
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: safeUid,
        email: clampStr(params.email, 254),
        showOnlineStatus: Boolean(params.privacy.showOnlineStatus),
        showActivityFeed: Boolean(params.privacy.showActivityFeed),
        allowFriendRequests: Boolean(params.privacy.allowFriendRequests),
        showGameHistory: Boolean(params.privacy.showGameHistory),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: clampStr(params.email, 254),
        showOnlineStatus: Boolean(params.privacy.showOnlineStatus),
        showActivityFeed: Boolean(params.privacy.showActivityFeed),
        allowFriendRequests: Boolean(params.privacy.allowFriendRequests),
        showGameHistory: Boolean(params.privacy.showGameHistory),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudGame(uid: string, entry: HistoryEntry) {
  const safeUid = cleanId(uid, 'u');
  const safeGameId = cleanId(entry.id, 'game');
  const path = `users/${safeUid}/games/${safeGameId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'games', safeGameId), {
      ownerId: safeUid,
      gameId: safeGameId,
      opponentName: clampStr(entry.opponentName, 48) || 'Opponent',
      opponentElo: clampInt(entry.opponentElo, 100, 4000, 1000),
      flag: clampStr(entry.flag, 8) || 'IN',
      category: entry.category,
      result: entry.result,
      dateLabel: clampStr(entry.dateLabel, 32) || 'Today',
      playerColor: entry.playerColor === 'black' ? 'black' : 'white',
      resultReason: clampStr(entry.resultReason, 48),
      pgn: clampStr(entry.pgn, 16000),
      timestampMs: clampInt(entry.timestampMs, 1, Date.now() + 86_400_000, Date.now()),
      ratingDelta: clampInt(entry.ratingDelta, -500, 500, 0),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCloudRatingEvent(uid: string, ev: RatingEvent) {
  const safeUid = cleanId(uid, 'u');
  const safeEventId = cleanId(ev.id, 'ev');
  const path = `users/${safeUid}/ratingEvents/${safeEventId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'ratingEvents', safeEventId), {
      ownerId: safeUid,
      eventId: safeEventId,
      mode: ev.mode,
      color: ev.color,
      timestampMs: clampInt(ev.timestampMs, 1, Date.now() + 86_400_000, Date.now()),
      ratingAfter: clampInt(ev.ratingAfter, 100, 4000, 1000),
      delta: clampInt(ev.delta, -500, 500, 0),
      opponent: clampStr(ev.opponent, 48),
      ...(ev.result ? { result: ev.result } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCloudPost(uid: string, post: ActivityPost) {
  const safeUid = cleanId(uid, 'u');
  const safePostId = cleanId(post.id, 'post');
  const path = `users/${safeUid}/posts/${safePostId}`;
  const ref = doc(db, 'users', safeUid, 'posts', safePostId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: safeUid,
        postId: safePostId,
        title: clampStr(post.title, 500) || 'Post',
        timestampMs: clampInt(post.timestampMs, 1, Date.now() + 86_400_000, Date.now()),
        likedByMe: Boolean(post.likedByMe),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(post.title, 500) || 'Post',
        likedByMe: Boolean(post.likedByMe),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudPost(uid: string, postId: string) {
  const safeUid = cleanId(uid, 'u');
  const safePostId = cleanId(postId, 'post');
  const path = `users/${safeUid}/posts/${safePostId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'posts', safePostId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
