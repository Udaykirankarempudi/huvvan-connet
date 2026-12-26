import React, { useEffect, useState } from 'react';
import { useQuery } from 'convex/react';
import { api } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { canAccessWorkspaceRole, type AppRole } from '../../../backend/convex/lib/authPolicy';
import { WORKSPACE_REGISTRY } from '../lib/auth/workspaceRegistry';
import { resolveAuthorizedWorkspace } from '../lib/auth/routeResolver';
import { lifecycleToAuthPhase } from '../lib/auth/authStateMachine';
import { AccountStatusView } from './AccountStatusView';

interface ProtectedWorkspaceGuardProps {
  requiredRole: AppRole;
  children: React.ReactNode;
}

/**
 * Reusable Protected Route Guard implementing the deterministic auth state machine.
 * Never renders protected workspace content while identity or role access is loading.
 * Synchronizes sign-out across browser tabs via the `storage` event.
 */
export const ProtectedWorkspaceGuard: React.FC<ProtectedWorkspaceGuardProps> = ({
  requiredRole,
  children,
}) => {
  const [sessionToken, setToken] = useState<string | undefined>(() => getSessionToken() ?? undefined);

  useEffect(() => {
    const onStorage = () => setToken(getSessionToken() ?? undefined);
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const resolved = useQuery(api.authOrchestrator.resolveCurrentAccess, { sessionToken }) as any;
  const workspace = WORKSPACE_REGISTRY[requiredRole];

  if (resolved === undefined) {
    return <AccountStatusView phase="VALIDATING_ACCESS" />;
  }

  if (!resolved.authenticated) {
    return (
      <AccountStatusView
        phase={resolved.expired ? 'EXPIRED' : 'UNAUTHENTICATED'}
        actionLabel={`Go to ${workspace.label} Login`}
        actionHref={workspace.loginPath}
      />
    );
  }

  if (!resolved.evaluation?.allowed) {
    const phase = lifecycleToAuthPhase(resolved.evaluation?.lifecycleState ?? 'missing_account');
    return (
      <AccountStatusView
        phase={phase}
        message={resolved.evaluation?.reason}
        actionLabel="Return to Login"
        actionHref={workspace.loginPath}
      />
    );
  }

  const effectiveRoles: AppRole[] = resolved.evaluation.effectiveRoles ?? [];
  if (!canAccessWorkspaceRole(effectiveRoles, requiredRole)) {
    const home = resolveAuthorizedWorkspace({ authorizedRoles: effectiveRoles });
    return (
      <AccountStatusView
        phase="UNAUTHORIZED_ROLE"
        message={`You are not authorized to access ${workspace.label}.`}
        actionLabel="Open Your Authorized Workspace"
        actionHref={home.destination}
      />
    );
  }

  return <>{children}</>;
};

