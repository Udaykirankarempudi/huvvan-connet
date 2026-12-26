import type { AppRole } from '../../../../backend/convex/lib/authPolicy';

export interface WorkspaceDefinition {
  id: AppRole;
  label: string;
  dashboardPath: string;
  loginPath: string;
  signupPath: string;
  requiredRole: AppRole;
}

/**
 * Centralized Workspace Registry — single source of truth for all
 * portal routes. Auth/routing logic never hardcodes dashboard filenames.
 */
export const WORKSPACE_REGISTRY: Record<AppRole, WorkspaceDefinition> = {
  student: {
    id: 'student',
    label: 'Student Portal',
    dashboardPath: '/student.html',
    loginPath: '/student/login/',
    signupPath: '/student/signup/',
    requiredRole: 'student',
  },
  host: {
    id: 'host',
    label: 'Host Operations',
    dashboardPath: '/host.html',
    loginPath: '/host/login/',
    signupPath: '/host/signup/',
    requiredRole: 'host',
  },
  admin: {
    id: 'admin',
    label: 'Admin Console',
    dashboardPath: '/admin.html',
    loginPath: '/admin/login/',
    signupPath: '/admin/signup/',
    requiredRole: 'admin',
  },
};

export const WORKSPACE_PRIORITY_ORDER: AppRole[] = ['admin', 'host', 'student'];

export function getWorkspaceByRole(role: AppRole): WorkspaceDefinition {
  return WORKSPACE_REGISTRY[role];
}

export function getAllWorkspacePaths(): string[] {
  return Object.values(WORKSPACE_REGISTRY).map((w) => w.dashboardPath);
}

export function findWorkspaceByPath(pathname: string): WorkspaceDefinition | null {
  const clean = pathname.split('?')[0].split('#')[0];
  return (
    Object.values(WORKSPACE_REGISTRY).find((w) => clean === w.dashboardPath) ?? null
  );
}

