export const ALLOWED_PROOF_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB

export type RegistrationEligibilityState =
  | 'already_registered'
  | 'cancelled'
  | 'completed'
  | 'closed'
  | 'not_open'
  | 'full'
  | 'open';

export function getEventRegistrationState(
  event: {
    status: string;
    registrationOpenAt: number;
    registrationCloseAt: number;
    capacity: number;
    registeredCount: number;
  },
  alreadyRegistered: boolean,
  now = Date.now()
): RegistrationEligibilityState {
  if (alreadyRegistered) return 'already_registered';
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'completed') return 'completed';
  if (event.status !== 'published') return 'closed';
  if (now < event.registrationOpenAt) return 'not_open';
  if (now > event.registrationCloseAt) return 'closed';
  if (event.registeredCount >= event.capacity) return 'full';
  return 'open';
}

export function formatDeadlineLabel(closeAt: number, now = Date.now()): string {
  const diff = closeAt - now;
  if (diff <= 0) return 'Registration closed';
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  if (days > 0) return `Closes in ${days}d ${hours}h`;
  const mins = totalMinutes % 60;
  return `Closes in ${hours}h ${mins}m`;
}

export function validateDynamicFormAnswers(
  fields: { id: string; label: string; required: boolean; type: string; options?: string[] }[],
  answers: Record<string, unknown>
): void {
  for (const field of fields) {
    const raw = answers[field.id];
    const isEmpty =
      raw === undefined ||
      raw === null ||
      (typeof raw === 'string' && raw.trim() === '') ||
      (typeof raw === 'boolean' && raw === false && field.type === 'checkbox');
    if (field.required && isEmpty) {
      throw new Error(`Required field missing: ${field.label}`);
    }
    if (
      !isEmpty &&
      (field.type === 'dropdown' || field.type === 'radio') &&
      field.options &&
      field.options.length > 0 &&
      !field.options.includes(String(raw))
    ) {
      throw new Error(`Invalid option selected for: ${field.label}`);
    }
  }
}

export function validatePaymentProofInput(input: {
  payerName: string;
  utrReference: string;
  paymentDate: string;
  reportedAmountInr: number;
  expectedAmountInr: number;
  mimeType?: string;
  fileSizeBytes?: number;
}): { normalizedUtr: string } {
  if (input.payerName.trim().length < 2) {
    throw new Error('Payer name is required.');
  }
  const normalizedUtr = input.utrReference.trim().toUpperCase();
  if (!/^[A-Z0-9-]{6,40}$/.test(normalizedUtr)) {
    throw new Error('Enter a valid UTR/UPI reference number (6–40 alphanumeric characters).');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate)) {
    throw new Error('Payment date must be in YYYY-MM-DD format.');
  }
  if (!Number.isFinite(input.reportedAmountInr) || input.reportedAmountInr <= 0) {
    throw new Error('Reported payment amount must be greater than zero.');
  }
  if (input.reportedAmountInr !== input.expectedAmountInr) {
    throw new Error(`Reported amount must match the approved fee (₹${input.expectedAmountInr}).`);
  }
  if (input.mimeType && !ALLOWED_PROOF_MIME_TYPES.includes(input.mimeType as any)) {
    throw new Error('Payment screenshot must be a PNG, JPEG, or WEBP image.');
  }
  if (typeof input.fileSizeBytes === 'number' && input.fileSizeBytes > MAX_PROOF_BYTES) {
    throw new Error('Payment screenshot must be 5 MB or smaller.');
  }
  return { normalizedUtr };
}

