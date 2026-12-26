import { describe, expect, it } from 'vitest';
import {
  canAccessWorkspaceRole,
  evaluateAccountLifecycle,
  hasPermission,
  normalizeRoleList,
} from '../backend/convex/lib/authPolicy';
import {
  WORKSPACE_REGISTRY,
  findWorkspaceByPath,
  getAllWorkspacePaths,
} from '../frontend/src/lib/auth/workspaceRegistry';
import {
  resolveAuthorizedWorkspace,
  sanitizeInternalPath,
} from '../frontend/src/lib/auth/routeResolver';
import {
  getPhaseLabel,
  lifecycleToAuthPhase,
} from '../frontend/src/lib/auth/authStateMachine';
import {
  assertLegacyAuthAllowed,
  isLegacyAuthAllowed,
} from '../backend/convex/lib/security';

describe('Authorization Policy Engine & Lifecycle States', () => {
  it('allows active, approved accounts with explicit roles', () => {
    const res = evaluateAccountLifecycle({
      exists: true,
      userId: 'u1',
      role: 'student',
      roles: ['student'],
      status: 'active',
      approvalStatus: 'approved',
      permissions: ['student:self'],
    });
    expect(res.allowed).toBe(true);
    expect(res.lifecycleState).toBe('active');
    expect(res.effectiveRoles).toEqual(['student']);
  });

  it('denies missing, roleless, pending, rejected, and disabled accounts', () => {
    expect(
      evaluateAccountLifecycle({ exists: false, roles: [], permissions: [] })
    ).toMatchObject({ allowed: false, lifecycleState: 'missing_account' });

    expect(
      evaluateAccountLifecycle({ exists: true, status: 'active', roles: [], permissions: [] })
    ).toMatchObject({ allowed: false, lifecycleState: 'missing_role' });

    expect(
      evaluateAccountLifecycle({
        exists: true,
        role: 'host',
        roles: ['host'],
        status: 'pending_verification',
        approvalStatus: 'pending',
        permissions: [],
      })
    ).toMatchObject({ allowed: false, lifecycleState: 'pending_approval' });

    expect(
      evaluateAccountLifecycle({
        exists: true,
        role: 'admin',
        roles: ['admin'],
        status: 'suspended',
        approvalStatus: 'rejected',
        rejectionReason: 'Unverified staff request',
        permissions: [],
      })
    ).toMatchObject({
      allowed: false,
      lifecycleState: 'rejected',
    });

    expect(
      evaluateAccountLifecycle({
        exists: true,
        role: 'student',
        roles: ['student'],
        status: 'suspended',
        approvalStatus: 'approved',
        permissions: [],
      })
    ).toMatchObject({ allowed: false, lifecycleState: 'disabled' });
  });

  it('enforces explicit role checks without hierarchy escalation', () => {
    expect(canAccessWorkspaceRole(['admin'], 'admin')).toBe(true);
    expect(canAccessWorkspaceRole(['admin'], 'host')).toBe(false);
    expect(canAccessWorkspaceRole(['admin'], 'student')).toBe(false);
    expect(canAccessWorkspaceRole(['host'], 'admin')).toBe(false);
    expect(canAccessWorkspaceRole(['host'], 'student')).toBe(false);
    expect(canAccessWorkspaceRole(['student'], 'host')).toBe(false);
    expect(canAccessWorkspaceRole(['student'], 'admin')).toBe(false);
    expect(canAccessWorkspaceRole(['host', 'student'], 'host')).toBe(true);
    expect(hasPermission(['*'], 'payments:verify')).toBe(true);
    expect(hasPermission(['host:checkin'], 'payments:verify')).toBe(false);
    expect(normalizeRoleList('admin', ['host', 'invalid' as any])).toEqual(['admin', 'host']);
  });
});

describe('Workspace Registry & Intelligent Route Resolver', () => {
  it('resolves routes centrally without hardcoded auth redirects', () => {
    expect(getAllWorkspacePaths()).toEqual(['/student.html', '/host.html', '/admin.html']);
    expect(findWorkspaceByPath('/admin.html?tab=events')?.id).toBe('admin');
    expect(WORKSPACE_REGISTRY.student.loginPath).toBe('/student/login/');
  });

  it('blocks open-redirect payloads strictly', () => {
    expect(sanitizeInternalPath('https://evil.example/steal')).toBeNull();
    expect(sanitizeInternalPath('//evil.example/steal')).toBeNull();
    expect(sanitizeInternalPath('javascript:alert(1)')).toBeNull();
    expect(sanitizeInternalPath('/student.html?tab=tickets')).toBe('/student.html?tab=tickets');
  });

  it('resolves authorized deep links, preferred roles, and rejects cross-role deep links', () => {
    // Authorized deep link accepted
    expect(
      resolveAuthorizedWorkspace({
        authorizedRoles: ['student'],
        intendedPath: '/student.html?tab=tickets',
      })
    ).toMatchObject({
      allowed: true,
      destination: '/student.html?tab=tickets',
      resolvedRole: 'student',
      usedDeepLink: true,
    });

    // Cross-role deep link ignored -> falls back to authorized workspace
    expect(
      resolveAuthorizedWorkspace({
        authorizedRoles: ['student'],
        intendedPath: '/admin.html',
      })
    ).toMatchObject({
      allowed: true,
      destination: '/student.html',
      resolvedRole: 'student',
      usedDeepLink: false,
    });

    // Multi-role uses verified preferredRole when authorized
    expect(
      resolveAuthorizedWorkspace({
        authorizedRoles: ['student', 'host'],
        preferredRole: 'host',
      })
    ).toMatchObject({
      allowed: true,
      destination: '/host.html',
      resolvedRole: 'host',
    });

    // No roles -> denied safely
    expect(
      resolveAuthorizedWorkspace({ authorizedRoles: [] })
    ).toMatchObject({ allowed: false, destination: '/login.html' });
  });

  it('maps lifecycle states cleanly to state machine phases and messages', () => {
    expect(lifecycleToAuthPhase('pending_approval')).toBe('PENDING_APPROVAL');
    expect(lifecycleToAuthPhase('rejected')).toBe('REJECTED');
    expect(lifecycleToAuthPhase('disabled')).toBe('DISABLED');
    expect(getPhaseLabel('UNAUTHORIZED_ROLE')).toContain('not authorized');
  });

  it('fails closed for legacy auth in missing, unknown, or production environments', () => {
    const origEnv = process.env.APP_ENV;
    const origFlag = process.env.ALLOW_LEGACY_AUTH;
    try {
      delete process.env.APP_ENV;
      delete process.env.ALLOW_LEGACY_AUTH;
      expect(isLegacyAuthAllowed()).toBe(false);
      expect(() => assertLegacyAuthAllowed()).toThrow(/disabled by server policy/i);

      process.env.APP_ENV = 'production';
      delete process.env.ALLOW_LEGACY_AUTH;
      expect(isLegacyAuthAllowed()).toBe(false);

      process.env.APP_ENV = 'production';
      process.env.ALLOW_LEGACY_AUTH = 'true';
      expect(isLegacyAuthAllowed()).toBe(true);

      process.env.APP_ENV = 'development';
      process.env.ALLOW_LEGACY_AUTH = 'false';
      expect(isLegacyAuthAllowed()).toBe(false);

      process.env.APP_ENV = 'development';
      delete process.env.ALLOW_LEGACY_AUTH;
      expect(isLegacyAuthAllowed()).toBe(true);
    } finally {
      if (origEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = origEnv;
      if (origFlag === undefined) delete process.env.ALLOW_LEGACY_AUTH;
      else process.env.ALLOW_LEGACY_AUTH = origFlag;
    }
  });
});

