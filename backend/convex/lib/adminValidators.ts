export type EventStatus =
  | 'draft'
  | 'published'
  | 'registration_closed'
  | 'completed'
  | 'cancelled'
  | 'archived';

export const ALLOWED_EVENT_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  draft: ['published', 'archived', 'cancelled'],
  published: ['registration_closed', 'completed', 'cancelled', 'draft', 'archived'],
  registration_closed: ['published', 'completed', 'cancelled', 'archived'],
  completed: ['archived'],
  cancelled: ['archived', 'draft'],
  archived: ['draft'],
};

export function isEventTransitionAllowed(from: EventStatus, to: EventStatus): boolean {
  if (from === to) return true;
  return (ALLOWED_EVENT_TRANSITIONS[from] ?? []).includes(to);
}

export function isSafeCmsUrl(url?: string): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function calculateNetVerifiedRevenue(
  verifiedGrossInr: number,
  completedRefundsInr: number
): number {
  const gross = Math.round(verifiedGrossInr);
  const refunds = Math.round(completedRefundsInr);
  return Math.max(0, gross - refunds);
}

export function validateRefundRequest(input: {
  verifiedAmountInr: number;
  alreadyRefundedInr: number;
  requestedRefundInr: number;
  externalReference: string;
  reason: string;
}): { normalizedReference: string; remainingAfterInr: number; isFullRefund: boolean } {
  const gross = Math.round(input.verifiedAmountInr);
  const refunded = Math.round(input.alreadyRefundedInr);
  const requested = Math.round(input.requestedRefundInr);

  if (gross <= 0) {
    throw new Error('Verified payment amount must be positive.');
  }
  if (!Number.isInteger(requested) || requested <= 0) {
    throw new Error('Refund amount must be a positive whole INR amount.');
  }
  if (refunded + requested > gross) {
    throw new Error(`Refund exceeds remaining refundable balance (₹${Math.max(0, gross - refunded)}).`);
  }
  const normalizedReference = input.externalReference.trim().toUpperCase();
  if (normalizedReference.length < 4) {
    throw new Error('External refund reference must be at least 4 characters.');
  }
  if (input.reason.trim().length < 3) {
    throw new Error('A refund reason is required.');
  }
  const remainingAfterInr = gross - (refunded + requested);
  return {
    normalizedReference,
    remainingAfterInr,
    isFullRefund: remainingAfterInr === 0,
  };
}

export function validateEventCapacityUpdate(newCapacity: number, registeredCount: number): void {
  if (!Number.isInteger(newCapacity) || newCapacity < 1) {
    throw new Error('Capacity must be a positive integer.');
  }
  if (newCapacity < registeredCount) {
    throw new Error(`Capacity cannot be reduced below current registrations (${registeredCount}).`);
  }
}

export function validateEventDates(dates: {
  startAt: number;
  endAt: number;
  registrationOpenAt: number;
  registrationCloseAt: number;
  checkInOpenAt?: number;
  checkInCloseAt?: number;
}): void {
  const fields = [dates.startAt, dates.endAt, dates.registrationOpenAt, dates.registrationCloseAt];
  if (fields.some((v) => !Number.isFinite(v) || v <= 0)) {
    throw new Error('All event and registration date/time fields are required.');
  }
  if (dates.endAt <= dates.startAt) {
    throw new Error('Event end date/time must be after the event start date/time.');
  }
  if (dates.registrationCloseAt <= dates.registrationOpenAt) {
    throw new Error('Registration closing date/time must be after registration opening date/time.');
  }
  if (dates.registrationCloseAt > dates.startAt) {
    throw new Error('Registration must close on or before the event start date/time.');
  }
  if (dates.checkInOpenAt !== undefined && dates.checkInCloseAt !== undefined) {
    if (dates.checkInCloseAt <= dates.checkInOpenAt) {
      throw new Error('Check-in closing date/time must be after check-in opening date/time.');
    }
  }
}

