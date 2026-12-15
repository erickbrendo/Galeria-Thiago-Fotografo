/**
 * Phase 0 Security Rules Verification Specification (Dirty Dozen Test Matrix)
 * Documents the 12 adversarial test cases enforced by firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Album List Scraping by Non-Admin',
    path: '/albums',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Album Create',
    path: '/albums/album-shadow-test',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { title: 'Test', isSuperAdmin: true },
  },
  {
    id: 3,
    name: 'ID Poisoning with Invalid Characters',
    path: '/albums/bad$id!with*symbols',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Client Hijacking Photographer Pick (Camera Icon)',
    path: '/albums/clara-rafael-amostras/photos/photo-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { photographerPick: true },
  },
  {
    id: 5,
    name: 'Client Mutating Delivery Album Photo',
    path: '/albums/clara-rafael-entrega/photos/photo-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { clientSelected: true },
  },
  {
    id: 6,
    name: 'Post-Submission Tampering on Locked Proofing Album',
    path: '/albums/submitted-album/photos/photo-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { clientSelected: false },
  },
  {
    id: 7,
    name: 'Value Poisoning with Oversized Client Comment',
    path: '/albums/clara-rafael-amostras/photos/photo-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { clientComment: 'x'.repeat(2000) },
  },
  {
    id: 8,
    name: 'Nameless Review Submission',
    path: '/reviews/review-nameless',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { clientName: '', rating: 5, comment: 'Excelente trabalho!' },
  },
  {
    id: 9,
    name: 'Spoofed Client Timestamp on Review',
    path: '/reviews/review-backdated',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { clientName: 'Maria', rating: 5, comment: 'Ótimo ensaio!', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 10,
    name: 'Unverified Email Admin Spoofing',
    path: '/studioProfile/main',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { photographerName: 'Hacked' },
  },
  {
    id: 11,
    name: 'Orphaned Photo Under Missing Album',
    path: '/albums/does-not-exist/photos/photo-orphan',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { albumId: 'does-not-exist' },
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Privilege Escalation',
    path: '/admins/attacker-uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'admin' },
  },
];
