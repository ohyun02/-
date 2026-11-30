/**
 * Security Rule Verification Harness ("Dirty Dozen" Adversarial Payloads)
 * Intended for validation against Firebase Rules Emulator (@firebase/rules-unit-testing).
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  auth: { uid?: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Unauthenticated create on /lessons/{lessonId}',
    path: '/lessons/evil-lesson',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: null,
    payload: { id: 'evil-lesson', title: 'Hacked', status: 'published' },
  },
  {
    id: 'DD-02',
    description: 'Non-admin verified user create on /lessons/{lessonId}',
    path: '/lessons/evil-lesson-2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-123', email: 'attacker@example.com', email_verified: true },
    payload: { id: 'evil-lesson-2', title: 'Hacked', authorUid: 'user-123' },
  },
  {
    id: 'DD-03',
    description: 'Spoofed admin email with email_verified=false',
    path: '/lessons/spoof-lesson',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'spoof-uid', email: 'ohyun9302@gmail.com', email_verified: false },
    payload: { id: 'spoof-lesson', title: 'Spoofed', authorUid: 'spoof-uid' },
  },
  {
    id: 'DD-04',
    description: 'Admin create with ghost shadow field',
    path: '/lessons/shadow-field',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'admin-uid', email: 'ohyun9302@gmail.com', email_verified: true },
    payload: { id: 'shadow-field', title: 'Shadow', isSuperUser: true },
  },
  {
    id: 'DD-05',
    description: 'Invalid document ID poisoning with path traversal or oversized ID',
    path: `/lessons/${'a'.repeat(140)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'admin-uid', email: 'ohyun9302@gmail.com', email_verified: true },
    payload: { id: 'a'.repeat(140), title: 'Poison' },
  },
  {
    id: 'DD-06',
    description: 'Client-forged serverCreatedAt timestamp on create',
    path: '/lessons/forged-time',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'admin-uid', email: 'ohyun9302@gmail.com', email_verified: true },
    payload: { id: 'forged-time', title: 'Time', serverCreatedAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-07',
    description: 'Update attempting to mutate immutable authorUid',
    path: '/lessons/lesson-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'admin-uid', email: 'ohyun9302@gmail.com', email_verified: true },
    payload: { authorUid: 'different-uid' },
  },
  {
    id: 'DD-08',
    description: 'Unauthenticated unrestricted list query on /lessons (missing status==published)',
    path: '/lessons',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    auth: null,
  },
  {
    id: 'DD-09',
    description: 'Unauthenticated get on draft lesson',
    path: '/lessons/draft-lesson-1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: null,
  },
  {
    id: 'DD-10',
    description: 'Non-admin write to /settings/site',
    path: '/settings/site',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-123', email: 'attacker@example.com', email_verified: true },
    payload: { brandName: 'Defaced' },
  },
  {
    id: 'DD-11',
    description: 'Cross-user read/write on /userProgress/{otherUid}',
    path: '/userProgress/victim-uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
  },
  {
    id: 'DD-12',
    description: 'Privilege escalation: non-admin creating /admins/{self}',
    path: '/admins/attacker-uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { email: 'attacker@example.com', addedByUid: 'attacker-uid' },
  },
];
