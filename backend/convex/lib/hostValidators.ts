export const CANONICAL_SCAN_RESULTS = [
  'VALID_TICKET',
  'ALREADY_CHECKED_IN',
  'INVALID_TICKET',
  'REVOKED_TICKET',
  'WRONG_EVENT',
  'PAYMENT_NOT_VERIFIED',
  'REGISTRATION_CANCELLED',
  'CHECK_IN_CLOSED',
] as const;

export type ScanResultCode = (typeof CANONICAL_SCAN_RESULTS)[number];

export type CheckInWindowState = 'not_open' | 'open' | 'closed' | 'cancelled' | 'completed';

export function evaluateCheckInWindow(
  event: {
    status: string;
    checkInOpenAt?: number;
    checkInCloseAt?: number;
  },
  now = Date.now()
): CheckInWindowState {
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'completed') return 'completed';
  if (event.checkInOpenAt && now < event.checkInOpenAt) return 'not_open';
  if (event.checkInCloseAt && now > event.checkInCloseAt) return 'closed';
  return 'open';
}

export function calculateAttendanceStats(eligibleCount: number, checkedInCount: number) {
  const safeEligible = Math.max(0, Math.floor(eligibleCount));
  const safeChecked = Math.max(0, Math.min(safeEligible, Math.floor(checkedInCount)));
  const remainingCount = safeEligible - safeChecked;
  const attendancePct = safeEligible > 0 ? Math.round((safeChecked / safeEligible) * 100) : 0;
  return {
    eligibleCount: safeEligible,
    checkedInCount: safeChecked,
    remainingCount,
    attendancePct,
  };
}

/**
 * Strips raw opaque QR entry tokens (`HCT1.*`) so they are NEVER persisted
 * in scan logs, browser storage, analytics, or error messages.
 */
export function redactQrToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  if (trimmed.toUpperCase().startsWith('HCT1.')) {
    return '[REDACTED_QR_TOKEN]';
  }
  return trimmed.slice(0, 32).toUpperCase();
}

