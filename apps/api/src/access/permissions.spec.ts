import type { RoleAssignment } from '@dpms/contracts';
import { hasPermission, permissionsFor, practiceScope, ROLE_PERMISSIONS } from './permissions';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const owner: RoleAssignment[] = [{ role: 'ORGANISATION_OWNER', practiceId: null }];
const recepA: RoleAssignment[] = [{ role: 'RECEPTIONIST', practiceId: A }];

describe('permission policy', () => {
  it('grants nothing without assignments (deny by default)', () => {
    expect(hasPermission([], 'practice.read')).toBe(false);
    expect(permissionsFor([])).toEqual([]);
  });

  it('owner has org-wide management and audit access', () => {
    expect(hasPermission(owner, 'practice.manage', { orgWide: true })).toBe(true);
    expect(hasPermission(owner, 'audit.read', { orgWide: true })).toBe(true);
    expect(hasPermission(owner, 'practice.read', { practiceId: B })).toBe(true);
  });

  it('practice-scoped roles apply only to their practice', () => {
    expect(hasPermission(recepA, 'practice.read', { practiceId: A })).toBe(true);
    expect(hasPermission(recepA, 'practice.read', { practiceId: B })).toBe(false);
    expect(hasPermission(recepA, 'practice.read')).toBe(true); // "somewhere"
  });

  it('a practice-scoped grant never satisfies an org-wide requirement', () => {
    const adminA: RoleAssignment[] = [{ role: 'PRACTICE_ADMINISTRATOR', practiceId: A }];
    expect(hasPermission(adminA, 'practice.read', { orgWide: true })).toBe(false);
  });

  it('non-owner roles cannot manage practices or read audit', () => {
    for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) {
      if (role === 'ORGANISATION_OWNER' || role === 'PLATFORM_OWNER') continue;
      expect(perms).not.toContain('practice.manage');
      expect(perms).not.toContain('audit.read');
    }
  });

  it('computes practice scope', () => {
    expect(practiceScope(owner, 'practice.read')).toEqual({ orgWide: true, practiceIds: [] });
    expect(practiceScope(recepA, 'practice.read')).toEqual({ orgWide: false, practiceIds: [A] });
    expect(practiceScope(recepA, 'audit.read')).toEqual({ orgWide: false, practiceIds: [] });
  });
});

describe('role boundaries (least privilege)', () => {
  const lacks = (role: keyof typeof ROLE_PERMISSIONS, ...perms: string[]) =>
    perms.forEach((p) => expect(ROLE_PERMISSIONS[role]).not.toContain(p));

  it('reception has no medical, clinical, imaging or billing access', () => {
    lacks(
      'RECEPTIONIST',
      'medical_history.read',
      'clinical_record.read',
      'imaging.view',
      'billing.read',
      'user.manage',
    );
  });
  it('billing has no clinical or imaging access', () => {
    lacks(
      'BILLING_ADMINISTRATOR',
      'clinical_record.read',
      'medical_history.read',
      'imaging.view',
      'patient.update',
    );
  });
  it('only dentists finalise or amend clinical records (besides the owner)', () => {
    for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) {
      if (role === 'DENTIST' || role === 'ORGANISATION_OWNER' || role === 'PLATFORM_OWNER')
        continue;
      expect(perms).not.toContain('clinical_record.finalise');
      expect(perms).not.toContain('clinical_record.amend');
    }
  });
  it('practice administrators cannot access clinical content', () => {
    lacks('PRACTICE_ADMINISTRATOR', 'clinical_record.read', 'medical_history.read', 'imaging.view');
  });
});

describe('platform owner', () => {
  const platform: RoleAssignment[] = [{ role: 'PLATFORM_OWNER', practiceId: null }];
  it('holds every permission, org-wide, including platform.manage', () => {
    for (const p of ROLE_PERMISSIONS.ORGANISATION_OWNER)
      expect(ROLE_PERMISSIONS.PLATFORM_OWNER).toContain(p);
    expect(hasPermission(platform, 'platform.manage', { orgWide: true })).toBe(true);
    expect(hasPermission(platform, 'clinical_record.read', { orgWide: true })).toBe(true);
  });
  it('platform.manage belongs to the platform owner alone', () => {
    for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) {
      if (role === 'PLATFORM_OWNER') continue;
      expect(perms).not.toContain('platform.manage');
    }
  });
});
