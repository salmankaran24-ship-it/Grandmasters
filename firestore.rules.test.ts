/**
 * Security test specification for Firestore Rules (Dirty Dozen attack suite).
 * Documents expected PERMISSION_DENIED outcomes for adversarial payloads against firestore.rules.
 */
export interface RuleTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: RuleTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of user profile',
    operation: 'get',
    path: '/users/alice',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user read of user profile',
    operation: 'get',
    path: '/users/alice',
    auth: { uid: 'bob', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user read of private PII doc',
    operation: 'get',
    path: '/users/alice/private/info',
    auth: { uid: 'bob', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Spoofed ownerId on profile create',
    operation: 'create',
    path: '/users/alice',
    auth: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'bob', playerId: 'GM-12345678', displayName: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field isAdmin on create',
    operation: 'create',
    path: '/users/alice',
    auth: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'alice', playerId: 'GM-12345678', displayName: 'Alice', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field role on update',
    operation: 'update',
    path: '/users/alice',
    auth: { uid: 'alice', emailVerified: true },
    payload: { role: 'superadmin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unverified email write rejected',
    operation: 'create',
    path: '/users/alice',
    auth: { uid: 'alice', emailVerified: false },
    payload: { ownerId: 'alice', playerId: 'GM-12345678', displayName: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized/poisoned document ID',
    operation: 'create',
    path: `/users/alice/games/${'a'.repeat(160)}`,
    auth: { uid: 'alice', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized bio boundary violation',
    operation: 'update',
    path: '/users/alice',
    auth: { uid: 'alice', emailVerified: true },
    payload: { bio: 'x'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/users/alice/posts/p1',
    auth: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'alice', postId: 'p1', title: 'Hello', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable ownerId tamper on update',
    operation: 'update',
    path: '/users/alice',
    auth: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'charlie' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket collection list scraping of /users',
    operation: 'list',
    path: '/users',
    auth: { uid: 'bob', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
];
