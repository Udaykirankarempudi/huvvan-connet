import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  canAccessWorkspaceRole,
  evaluateAccountLifecycle,
} from '../backend/convex/lib/authPolicy';

const rootDir = resolve(__dirname, '..');
const read = (relPath: string) => readFileSync(resolve(rootDir, relPath), 'utf8');

describe('Session Identity Conflict & Lifecycle Security', () => {
  it('enforces explicit role matching for cross-role workspace isolation', () => {
    expect(canAccessWorkspaceRole(['student'], 'student')).toBe(true);
    expect(canAccessWorkspaceRole(['student'], 'host')).toBe(false);
    expect(canAccessWorkspaceRole(['student'], 'admin')).toBe(false);

    expect(canAccessWorkspaceRole(['host'], 'host')).toBe(true);
    expect(canAccessWorkspaceRole(['host'], 'admin')).toBe(false);
    expect(canAccessWorkspaceRole(['host'], 'student')).toBe(false);

    expect(canAccessWorkspaceRole(['admin'], 'admin')).toBe(true);
    expect(canAccessWorkspaceRole(['admin'], 'host')).toBe(false);
    expect(canAccessWorkspaceRole(['admin'], 'student')).toBe(false);
  });

  it('rejects session issuance for pending, rejected, suspended, or missing accounts', () => {
    const missing = evaluateAccountLifecycle({ exists: false, roles: [], permissions: [] });
    expect(missing.allowed).toBe(false);
    expect(missing.lifecycleState).toBe('missing_account');

    const pending = evaluateAccountLifecycle({
      exists: true,
      userId: 'u_host_pending',
      role: 'host',
      roles: ['host'],
      status: 'pending_verification',
      approvalStatus: 'pending',
      permissions: ['host:checkin'],
    });
    expect(pending.allowed).toBe(false);
    expect(pending.lifecycleState).toBe('pending_approval');

    const rejected = evaluateAccountLifecycle({
      exists: true,
      userId: 'u_host_rejected',
      role: 'host',
      roles: ['host'],
      status: 'active',
      approvalStatus: 'rejected',
      permissions: ['host:checkin'],
    });
    expect(rejected.allowed).toBe(false);
    expect(rejected.lifecycleState).toBe('rejected');

    const suspended = evaluateAccountLifecycle({
      exists: true,
      userId: 'u_stu_susp',
      role: 'student',
      roles: ['student'],
      status: 'suspended',
      approvalStatus: 'approved',
      permissions: ['student:self'],
    });
    expect(suspended.allowed).toBe(false);
    expect(suspended.lifecycleState).toBe('disabled');
  });

  it('authOrchestrator validates sessionToken ownership and idle expiry', () => {
    const src = read('backend/convex/authOrchestrator.ts');
    expect(src).toContain('export const issueSessionForClerkIdentity = mutation(');
    expect(src).toContain('storedSession.userId !== user._id');
    expect(src).toContain("sessionTokenStatus = 'conflict'");
    expect(src).toContain("sessionTokenStatus = 'valid_match'");
    expect(src).toContain("sessionTokenStatus = 'expired'");
    expect(src).toContain('SESSION_CONFLICT_CLEARED');
    expect(src).toContain('SESSION_ISSUED_FOR_CLERK');
    expect(src).toContain('idleExpiresAt');
    expect(src).toContain('canAccessWorkspaceRole(evaluation.effectiveRoles, args.expectedRole)');
    expect(src).toContain('mfaVerified: !user.mfaEnabled');
  });

  it('ProtectedWorkspaceGuard prevents duplicate minting and clears conflicting tokens', () => {
    const src = read('frontend/src/components/ProtectedWorkspaceGuard.tsx');
    expect(src).toContain('inFlightKeyRef');
    expect(src).toContain("sessionTokenStatus !== 'valid_match'");
    expect(src).toContain("sessionTokenStatus === 'conflict'");
    expect(src).toContain('hasUnauthorizedConflict');
    expect(src).toContain('expectedRole: requiredRole');
    expect(src).toContain('previousSessionToken');
  });

  it('all dashboards and auth gateways perform full logout cleanup (Student independent of Clerk)', () => {
    const studentSrc = read('frontend/src/pages/StudentDashboard.tsx');
    expect(studentSrc).not.toContain('useClerk');
    expect(studentSrc).toContain('logoutMutation({ sessionToken })');
    expect(studentSrc).toContain('setSessionToken(null)');

    for (const file of [
      'frontend/src/pages/HostDashboard.tsx',
      'frontend/src/pages/AdminDashboard.tsx',
    ]) {
      const src = read(file);
      expect(src, file).toContain('useClerk');
      expect(src, file).toContain('logoutMutation({ sessionToken })');
      expect(src, file).toContain('setSessionToken(null)');
      expect(src, file).toContain('await signOut()');
    }

    for (const file of [
      'frontend/src/components/RoleClerkAuthPage.tsx',
    ]) {
      const src = read(file);
      expect(src, file).toContain('handleFullSignOut');
      expect(src, file).toContain('logoutMutation({ sessionToken: existingToken })');
      expect(src, file).toContain('setSessionToken(null)');
    }
  });

  it('Student signup recovers existing verified Student accounts without auto-linking Admin/Host', () => {
    const backend = read('backend/convex/authOrchestrator.ts');
    expect(backend).toContain('CLERK_STUDENT_RECOVERED');
    expect(backend).toContain("code: 'WRONG_ROLE'");
    expect(backend).toContain("code: 'IDENTITY_CONFLICT'");
    expect(backend).toContain('byEmail.role !== \'student\'');
    expect(backend).toContain("redirectTo: '/student.html'");

    const frontend = read('frontend/src/components/RoleClerkAuthPage.tsx');
    expect(frontend).toContain('Continue with Email Verification');
    expect(frontend).toContain('recoveryNotice');
    expect(frontend).toContain("errorCode === 'WRONG_ROLE'");
  });
});

