import type { AppRole } from '../../../../backend/convex/lib/authPolicy';
import {
  WORKSPACE_PRIORITY_ORDER,
  WORKSPACE_REGISTRY,
  findWorkspaceByPath,
} from './workspaceRegistry';

export interface RouteResolutionInput {
  authorizedRoles: AppRole[];
  preferredRole?: AppRole | null;
  intendedPath?: string | null;
}

export interface RouteResolutionResult {
  allowed: boolean;
  destination: string;
  resolvedRole: AppRole | null;
  usedDeepLink: boolean;
}

/**
 * Strictly validates that a candidate redirect path is a safe same-origin
 * relative path (blocks open redirects like `https://evil.com` or `//evil.com`).
 */
export function sanitizeInternalPath(candidate?: string | null): string | null {
  if (!candidate || typeof candidate !== 'string') return null;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
  return trimmed;
}

/**
 * Intelligent Route Resolver:
 * - Eliminates manual role selection after authentication.
 * - Restores a verified deep link only if the user explicitly holds its required role.
 * - Supports multi-role accounts via verified preferredRole or deterministic priority order.
 * - Prevents open redirects and cross-role navigation.
 */
export function resolveAuthorizedWorkspace(
  input: RouteResolutionInput
): RouteResolutionResult {
  if (!input.authorizedRoles || input.authorizedRoles.length === 0) {
    return {
      allowed: false,
      destination: '/login.html',
      resolvedRole: null,
      usedDeepLink: false,
    };
  }

  // 1. Validate optional intended deep link against explicit role permissions
  const safePath = sanitizeInternalPath(input.intendedPath);
  if (safePath) {
    const matched = findWorkspaceByPath(safePath);
    if (matched && input.authorizedRoles.includes(matched.requiredRole)) {
      return {
        allowed: true,
        destination: safePath,
        resolvedRole: matched.requiredRole,
        usedDeepLink: true,
      };
    }
  }

  // 2. Use verified preferred role if explicitly authorized
  if (input.preferredRole && input.authorizedRoles.includes(input.preferredRole)) {
    return {
      allowed: true,
      destination: WORKSPACE_REGISTRY[input.preferredRole].dashboardPath,
      resolvedRole: input.preferredRole,
      usedDeepLink: false,
    };
  }

  // 3. Deterministic default access policy
  const chosenRole =
    WORKSPACE_PRIORITY_ORDER.find((r) => input.authorizedRoles.includes(r)) ??
    input.authorizedRoles[0];

  return {
    allowed: true,
    destination: WORKSPACE_REGISTRY[chosenRole].dashboardPath,
    resolvedRole: chosenRole,
    usedDeepLink: false,
  };
}

