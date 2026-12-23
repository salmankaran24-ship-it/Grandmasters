# Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. PII (`email`) is isolated in `/users/{userId}/private/info` and never stored on `/users/{userId}` or exposed to other users.
3. All document IDs (`userId`, `docId`, `gameId`, `eventId`, `postId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. `ownerId`, `createdAt`, `playerId` (on profile updates), and `gameId`/`eventId`/`postId` are immutable after creation.
5. All `createdAt` and `updatedAt` fields must equal `request.time`.
6. No base64 blobs are stored in Firestore; `photoUrl` is bounded to 512 chars and `pgn` to 16,000 chars.
7. `SavedGame` and `RatingEvent` records are append-only (create/delete by owner, no silent post-hoc tampering).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read** of `/users/alice`.
2. **Cross-user read** of `/users/alice` by `bob`.
3. **Cross-user PII read** of `/users/alice/private/info` by `bob`.
4. **Spoofed ownerId** on `create` of `/users/alice` where `ownerId: "bob"`.
5. **Shadow / ghost field injection** (`isAdmin: true`) on `create` of `/users/alice`.
6. **Shadow / ghost field injection** (`role: "superadmin"`) on `update` of `/users/alice`.
7. **Unverified email write** (`email_verified: false`) on `create` of `/users/alice`.
8. **Poisoned ID string** (200-char junk or slashes) on `/users/{badId}/games/{gameId}`.
9. **Oversized bio / PGN DoW attack** (`bio` > 120 chars or `pgn` > 16,000 chars).
10. **Client-forged timestamp** (`createdAt` != `request.time`) on `create` of `/users/alice/posts/p1`.
11. **Immutable field tampering** (changing `ownerId` or `createdAt`) on `update` of `/users/alice`.
12. **Blanket collection list scraping** (`list` `/users` without owning uid match).
