export type UserRole = 'student' | 'admin' | 'host';

const SESSION_KEY = 'hc_session_token';

export function getSessionToken(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(SESSION_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getRoleDestination(role: UserRole): string {
  switch (role) {
    case 'student':
      return '/student.html';
    case 'admin':
      return '/admin.html';
    case 'host':
      return '/host.html';
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'student':
      return 'Student';
    case 'admin':
      return 'Admin';
    case 'host':
      return 'Host';
  }
}
