import { describe, expect, it } from 'vitest';
import {
  calculateNetVerifiedRevenue,
  isEventTransitionAllowed,
  isSafeCmsUrl,
  validateEventCapacityUpdate,
  validateEventDates,
  validateRefundRequest,
} from '../backend/convex/lib/adminValidators';

describe('Admin Business Rules', () => {
  it('validates event, registration, and check-in date ranges', () => {
    expect(() =>
      validateEventDates({
        startAt: 2000,
        endAt: 1000,
        registrationOpenAt: 100,
        registrationCloseAt: 500,
      })
    ).toThrow(/after the event start/);

    expect(() =>
      validateEventDates({
        startAt: 2000,
        endAt: 3000,
        registrationOpenAt: 600,
        registrationCloseAt: 500,
      })
    ).toThrow(/after registration opening/);

    expect(() =>
      validateEventDates({
        startAt: 2000,
        endAt: 3000,
        registrationOpenAt: 100,
        registrationCloseAt: 2500,
      })
    ).toThrow(/on or before the event start/);

    expect(() =>
      validateEventDates({
        startAt: 2000,
        endAt: 3000,
        registrationOpenAt: 100,
        registrationCloseAt: 1500,
        checkInOpenAt: 2500,
        checkInCloseAt: 2000,
      })
    ).toThrow(/after check-in opening/);

    expect(() =>
      validateEventDates({
        startAt: 2000,
        endAt: 3000,
        registrationOpenAt: 100,
        registrationCloseAt: 1500,
        checkInOpenAt: 1900,
        checkInCloseAt: 3000,
      })
    ).not.toThrow();
  });
  it('enforces allowed event lifecycle status transitions', () => {
    expect(isEventTransitionAllowed('draft', 'published')).toBe(true);
    expect(isEventTransitionAllowed('published', 'registration_closed')).toBe(true);
    expect(isEventTransitionAllowed('registration_closed', 'completed')).toBe(true);
    expect(isEventTransitionAllowed('completed', 'published')).toBe(false);
    expect(isEventTransitionAllowed('archived', 'published')).toBe(false);
    expect(isEventTransitionAllowed('archived', 'draft')).toBe(true);
  });

  it('prevents reducing event capacity below existing registrations', () => {
    expect(() => validateEventCapacityUpdate(0, 0)).toThrow();
    expect(() => validateEventCapacityUpdate(5, 10)).toThrow(/below current registrations/);
    expect(() => validateEventCapacityUpdate(10, 10)).not.toThrow();
    expect(() => validateEventCapacityUpdate(25, 10)).not.toThrow();
  });

  it('sanitizes CMS external URLs against executable schemes', () => {
    expect(isSafeCmsUrl('https://huvvanconnect.example/docs')).toBe(true);
    expect(isSafeCmsUrl('/signup.html')).toBe(true);
    expect(isSafeCmsUrl('#events')).toBe(true);
    expect(isSafeCmsUrl('')).toBe(true);
    expect(isSafeCmsUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeCmsUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
  });

  it('calculates net verified revenue strictly without floating-point drift', () => {
    expect(calculateNetVerifiedRevenue(1000, 250)).toBe(750);
    expect(calculateNetVerifiedRevenue(500, 600)).toBe(0);
    expect(calculateNetVerifiedRevenue(0, 0)).toBe(0);
  });

  it('enforces exact integer refund limits and detects full refunds', () => {
    const partial = validateRefundRequest({
      verifiedAmountInr: 500,
      alreadyRefundedInr: 100,
      requestedRefundInr: 150,
      externalReference: 'rfd-2026-001',
      reason: 'Partial adjustment',
    });
    expect(partial.normalizedReference).toBe('RFD-2026-001');
    expect(partial.remainingAfterInr).toBe(250);
    expect(partial.isFullRefund).toBe(false);

    const full = validateRefundRequest({
      verifiedAmountInr: 500,
      alreadyRefundedInr: 250,
      requestedRefundInr: 250,
      externalReference: 'RFD-2026-002',
      reason: 'Event cancellation',
    });
    expect(full.isFullRefund).toBe(true);
    expect(full.remainingAfterInr).toBe(0);

    expect(() =>
      validateRefundRequest({
        verifiedAmountInr: 500,
        alreadyRefundedInr: 400,
        requestedRefundInr: 150,
        externalReference: 'RFD-2026-003',
        reason: 'Over-refund attempt',
      })
    ).toThrow(/exceeds remaining refundable balance/);

    expect(() =>
      validateRefundRequest({
        verifiedAmountInr: 500,
        alreadyRefundedInr: 0,
        requestedRefundInr: -50,
        externalReference: 'RFD-2026-004',
        reason: 'Negative test',
      })
    ).toThrow(/positive whole INR/);
  });
});

