import type { AccountLifecycleState, AppRole } from '../../../../backend/convex/lib/authPolicy';

export type AuthPhase =
  | 'INITIALIZING'
  | 'VERIFYING_IDENTITY'
  | 'RESOLVING_ACCOUNT'
  | 'VALIDATING_ACCESS'
  | 'RESOLVING_WORKSPACE'
  | 'AUTHORIZED'
  | 'UNAUTHENTICATED'
  | 'PENDING_APPROVAL'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'DISABLED'
  | 'MISSING_ACCOUNT'
  | 'MISSING_ROLE'
  | 'UNAUTHORIZED_ROLE'
  | 'EXPIRED'
  | 'ERROR';

export interface AuthStateSnapshot {
  phase: AuthPhase;
  statusMessage: string;
  targetWorkspace?: string;
  activeRole?: AppRole;
  authorizedRoles: AppRole[];
  errorMessage?: string;
}

const PHASE_LABELS: Record<AuthPhase, string> = {
  INITIALIZING: 'Initializing authentication session…',
  VERIFYING_IDENTITY: 'Verifying your identity…',
  RESOLVING_ACCOUNT: 'Resolving your account…',
  VALIDATING_ACCESS: 'Checking account permissions and approval…',
  RESOLVING_WORKSPACE: 'Opening your authorized dashboard…',
  AUTHORIZED: 'Authorized.',
  UNAUTHENTICATED: 'Please sign in to continue.',
  PENDING_APPROVAL: 'Your account is awaiting administrator approval.',
  REJECTED: 'Your account request has not been approved. Please contact the administrator.',
  SUSPENDED: 'Your account is currently restricted. Please contact the administrator.',
  DISABLED: 'Your account access has been disabled. Please contact the administrator.',
  MISSING_ACCOUNT: 'No application account was found for this identity.',
  MISSING_ROLE: 'No authorized role is assigned to this account.',
  UNAUTHORIZED_ROLE: 'You are not authorized to access this portal.',
  EXPIRED: 'Your session has expired. Please log in again.',
  ERROR: 'Unable to verify your session right now. Please try again.',
};

export function getPhaseLabel(phase: AuthPhase): string {
  return PHASE_LABELS[phase];
}

export function lifecycleToAuthPhase(lifecycle: AccountLifecycleState): AuthPhase {
  switch (lifecycle) {
    case 'active':
      return 'VALIDATING_ACCESS';
    case 'pending_approval':
      return 'PENDING_APPROVAL';
    case 'rejected':
      return 'REJECTED';
    case 'suspended':
      return 'SUSPENDED';
    case 'disabled':
      return 'DISABLED';
    case 'missing_account':
      return 'MISSING_ACCOUNT';
    case 'missing_role':
      return 'MISSING_ROLE';
  }
}

