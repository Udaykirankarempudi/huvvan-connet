export type AppRole = 'student' | 'host' | 'admin';

export type AccountLifecycleState =
  | 'active'
  | 'pending_approval'
  | 'rejected'
  | 'suspended'
  | 'disabled'
  | 'missing_account'
  | 'missing_role';

export type PermissionKey =
  | '*'
  | 'student:self'
  | 'host:checkin'
  | 'events:manage'
  | 'payments:verify'
  | 'accounts:approve'
  | 'reports:view'
  | 'settings:manage';

export const ROLE_DEFAULT_PERMISSIONS: Record<AppRole, PermissionKey[]> = {
  student: ['student:self'],
  host: ['host:checkin'],
  admin: [
    '*',
    'events:manage',
    'payments:verify',
    'accounts:approve',
    'reports:view',
    'settings:manage',
  ],
};

export interface AccountAccessSnapshot {
  exists: boolean;
  userId?: string;
  role?: AppRole;
  roles: AppRole[];
  status?: 'active' | 'suspended' | 'pending_verification';
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  rejectionReason?: string;
  permissions: string[];
}

export interface AccessEvaluation {
  allowed: boolean;
  lifecycleState: AccountLifecycleState;
  effectiveRoles: AppRole[];
  effectivePermissions: string[];
  reason: string;
}

const VALID_ROLES = new Set<AppRole>(['student', 'host', 'admin']);

export function normalizeRoleList(
  primaryRole?: string | null,
  extraRoles?: string[] | null
): AppRole[] {
  const out = new Set<AppRole>();
  if (primaryRole && VALID_ROLES.has(primaryRole as AppRole)) {
    out.add(primaryRole as AppRole);
  }
  for (const r of extraRoles ?? []) {
    if (VALID_ROLES.has(r as AppRole)) out.add(r as AppRole);
  }
  return Array.from(out);
}

/**
 * Authorization Policy Engine:
 * Evaluates explicit account lifecycle state & permissions strictly from
 * verified server-side account data. Never relies on client-side state.
 */
export function evaluateAccountLifecycle(snapshot: AccountAccessSnapshot): AccessEvaluation {
  if (!snapshot.exists) {
    return {
      allowed: false,
      lifecycleState: 'missing_account',
      effectiveRoles: [],
      effectivePermissions: [],
      reason: 'No application account is associated with this identity.',
    };
  }

  const effectiveRoles = normalizeRoleList(snapshot.role, snapshot.roles);
  if (effectiveRoles.length === 0) {
    return {
      allowed: false,
      lifecycleState: 'missing_role',
      effectiveRoles: [],
      effectivePermissions: [],
      reason: 'Your account does not have an assigned role or permissions.',
    };
  }

  if (snapshot.approvalStatus === 'pending' || snapshot.status === 'pending_verification') {
    return {
      allowed: false,
      lifecycleState: 'pending_approval',
      effectiveRoles,
      effectivePermissions: [],
      reason: 'Your account is awaiting administrator approval.',
    };
  }

  if (snapshot.approvalStatus === 'rejected') {
    return {
      allowed: false,
      lifecycleState: 'rejected',
      effectiveRoles,
      effectivePermissions: [],
      reason: snapshot.rejectionReason
        ? `Your account request has not been approved: ${snapshot.rejectionReason}`
        : 'Your account request has not been approved. Please contact the administrator.',
    };
  }

  if (snapshot.status === 'suspended') {
    return {
      allowed: false,
      lifecycleState: 'disabled',
      effectiveRoles,
      effectivePermissions: [],
      reason: 'Your account access has been disabled. Please contact the administrator.',
    };
  }

  if (snapshot.status !== 'active') {
    return {
      allowed: false,
      lifecycleState: 'suspended',
      effectiveRoles,
      effectivePermissions: [],
      reason: 'Your account is currently restricted. Please contact the administrator.',
    };
  }

  return {
    allowed: true,
    lifecycleState: 'active',
    effectiveRoles,
    effectivePermissions: Array.from(new Set(snapshot.permissions)),
    reason: 'Authorized.',
  };
}

export function hasPermission(
  grantedPermissions: string[],
  required: PermissionKey
): boolean {
  if (grantedPermissions.includes('*')) return true;
  return grantedPermissions.includes(required);
}

/**
 * Does NOT use role hierarchy alone to grant additional permissions.
 * A user must explicitly hold the required role to access its workspace.
 */
export function canAccessWorkspaceRole(
  effectiveRoles: AppRole[],
  targetRole: AppRole
): boolean {
  return effectiveRoles.includes(targetRole);
}

