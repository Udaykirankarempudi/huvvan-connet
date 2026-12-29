import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../lib/api';
import { getSessionToken, setSessionToken } from '../lib/session';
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
 * Automatically validates and exchanges a verified Clerk JWT for a revocable Convex
 * sessionToken scoped strictly to the same internal user and authorized role.
 * Detects and clears conflicting sessionTokens belonging to another account.
 * Synchronizes sign-out across browser tabs via the `storage` event.
 */
export const ProtectedWorkspaceGuard: React.FC<ProtectedWorkspaceGuardProps> = ({
  requiredRole,
  children,
}) => {
  const [sessionToken, setToken] = useState<string | undefined>(() => getSessionToken() ?? undefined);
  const [minting, setMinting] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const inFlightKeyRef = useRef<string | null>(null);

  const issueSession = useMutation(api.authOrchestrator.issueSessionForClerkIdentity);

  useEffect(() => {
    const onStorage = () => {
      setBridgeError(null);
      inFlightKeyRef.current = null;
      setToken(getSessionToken() ?? undefined);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const resolved = useQuery(api.authOrchestrator.resolveCurrentAccess, {
    sessionToken,
    preferSessionToken: requiredRole === 'student',
  }) as any;
  const workspace = WORKSPACE_REGISTRY[requiredRole];

  const isStudentUnauthenticated =
    requiredRole === 'student' && resolved !== undefined && !resolved.authenticated;

  useEffect(() => {
    if (!isStudentUnauthenticated) return;
    if (resolved?.expired) {
      setSessionToken(null);
    }
    window.location.href = workspace.loginPath;
  }, [isStudentUnauthenticated, resolved?.expired, workspace.loginPath]);

  const isClerkAllowed =
    resolved?.authenticated &&
    resolved?.identitySource === 'clerk' &&
    resolved?.evaluation?.allowed;

  const effectiveRoles: AppRole[] = resolved?.evaluation?.effectiveRoles ?? [];
  const roleMatches = canAccessWorkspaceRole(effectiveRoles, requiredRole);
  const sessionTokenStatus: string = resolved?.sessionTokenStatus ?? 'missing';

  // Bridge whenever Clerk is authenticated & authorized for this role, AND the
  // stored sessionToken is missing, expired/revoked, OR belongs to a different user.
  const needsSessionBridge = Boolean(
    isClerkAllowed &&
      roleMatches &&
      sessionTokenStatus !== 'valid_match' &&
      !bridgeError
  );

  // If Clerk is active but NOT authorized (e.g. pending/suspended/wrong role) and a
  // conflicting localStorage sessionToken exists from a previous user, clear it immediately.
  const hasUnauthorizedConflict = Boolean(
    resolved?.authenticated &&
      resolved?.identitySource === 'clerk' &&
      (!resolved?.evaluation?.allowed || !roleMatches) &&
      sessionTokenStatus === 'conflict'
  );

  useEffect(() => {
    if (!hasUnauthorizedConflict) return;
    setSessionToken(null);
    setToken(undefined);
  }, [hasUnauthorizedConflict]);

  useEffect(() => {
    if (!needsSessionBridge) return;
    const bridgeKey = `${resolved?.user?._id ?? 'unknown'}:${requiredRole}:${sessionTokenStatus}:${sessionToken ?? 'none'}`;
    if (inFlightKeyRef.current === bridgeKey) return;

    let active = true;
    inFlightKeyRef.current = bridgeKey;
    setMinting(true);
    setBridgeError(null);

    const previousSessionToken = sessionToken;
    if (sessionTokenStatus === 'conflict') {
      // Never leave a conflicting token readable while replacing it.
      setSessionToken(null);
    }

    (async () => {
      try {
        const res = await issueSession({
          expectedRole: requiredRole,
          previousSessionToken,
          userAgent: navigator.userAgent,
        });
        if (!active) return;
        setSessionToken(res.sessionToken);
        setToken(res.sessionToken);
      } catch (err: any) {
        if (!active) return;
        setSessionToken(null);
        setToken(undefined);
        const msg = String(err?.message ?? '')
          .replace(/^.*Server Error:\s*/is, '')
          .split('\n')[0]
          .trim();
        setBridgeError(msg || 'Could not establish a secure session. Please sign in again.');
      } finally {
        if (active) {
          setMinting(false);
        }
        if (inFlightKeyRef.current === bridgeKey) {
          inFlightKeyRef.current = null;
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [needsSessionBridge, resolved?.user?._id, requiredRole, sessionTokenStatus, sessionToken, issueSession]);

  if (bridgeError) {
    return (
      <AccountStatusView
        phase="ERROR"
        role={requiredRole}
        message={bridgeError}
        actionLabel={`Go to ${workspace.label} Login`}
        actionHref={workspace.loginPath}
      />
    );
  }

  if (resolved === undefined || needsSessionBridge || minting) {
    return <AccountStatusView phase="VALIDATING_ACCESS" role={requiredRole} />;
  }

  if (!resolved.authenticated) {
    if (requiredRole === 'student') {
      return (
        <AccountStatusView
          phase="VALIDATING_ACCESS"
          role="student"
          message="Preparing your student workspace..."
        />
      );
    }
    return (
      <AccountStatusView
        phase={resolved.expired ? 'EXPIRED' : 'UNAUTHENTICATED'}
        role={requiredRole}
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
        role={requiredRole}
        message={resolved.evaluation?.reason}
        actionLabel="Return to Login"
        actionHref={workspace.loginPath}
      />
    );
  }

  if (!roleMatches) {
    const home = resolveAuthorizedWorkspace({ authorizedRoles: effectiveRoles });
    return (
      <AccountStatusView
        phase="UNAUTHORIZED_ROLE"
        role={requiredRole}
        message={`You are not authorized to access ${workspace.label}.`}
        actionLabel="Open Your Authorized Workspace"
        actionHref={home.destination}
      />
    );
  }

  return <>{children}</>;
};
