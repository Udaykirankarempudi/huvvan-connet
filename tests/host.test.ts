import { describe, expect, it } from 'vitest';
import {
  CANONICAL_SCAN_RESULTS,
  calculateAttendanceStats,
  evaluateCheckInWindow,
  redactQrToken,
} from '../backend/convex/lib/hostValidators';

describe('Host Operations & QR Scanner Rules', () => {
  it('defines the exact 8 canonical scan result states', () => {
    expect(CANONICAL_SCAN_RESULTS).toHaveLength(8);
    expect(CANONICAL_SCAN_RESULTS).toEqual([
      'VALID_TICKET',
      'ALREADY_CHECKED_IN',
      'INVALID_TICKET',
      'REVOKED_TICKET',
      'WRONG_EVENT',
      'PAYMENT_NOT_VERIFIED',
      'REGISTRATION_CANCELLED',
      'CHECK_IN_CLOSED',
    ]);
  });

  it('evaluates event check-in window states accurately', () => {
    const base = { status: 'published', checkInOpenAt: 1000, checkInCloseAt: 5000 };
    expect(evaluateCheckInWindow({ ...base, status: 'cancelled' }, 2000)).toBe('cancelled');
    expect(evaluateCheckInWindow({ ...base, status: 'completed' }, 2000)).toBe('completed');
    expect(evaluateCheckInWindow(base, 500)).toBe('not_open');
    expect(evaluateCheckInWindow(base, 2000)).toBe('open');
    expect(evaluateCheckInWindow(base, 6000)).toBe('closed');
  });

  it('calculates attendance stats safely without divide-by-zero or overflow', () => {
    expect(calculateAttendanceStats(0, 0)).toEqual({
      eligibleCount: 0,
      checkedInCount: 0,
      remainingCount: 0,
      attendancePct: 0,
    });
    expect(calculateAttendanceStats(10, 7)).toEqual({
      eligibleCount: 10,
      checkedInCount: 7,
      remainingCount: 3,
      attendancePct: 70,
    });
    expect(calculateAttendanceStats(5, 9)).toEqual({
      eligibleCount: 5,
      checkedInCount: 5,
      remainingCount: 0,
      attendancePct: 100,
    });
  });

  it('redacts raw opaque QR tokens from scan logs', () => {
    expect(redactQrToken('HCT1.abcdef1234567890')).toBe('[REDACTED_QR_TOKEN]');
    expect(redactQrToken('  hct1.lowercase ')).toBe('[REDACTED_QR_TOKEN]');
    expect(redactQrToken('hc-tkt-2026-1001')).toBe('HC-TKT-2026-1001');
    expect(redactQrToken('')).toBe('—');
  });
});

