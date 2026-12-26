import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_PROOF_BYTES,
  formatDeadlineLabel,
  getEventRegistrationState,
  validateDynamicFormAnswers,
  validatePaymentProofInput,
} from '../backend/convex/lib/studentValidators';
import { isDevSeedAllowed } from '../backend/convex/lib/security';

const origEnv = process.env.APP_ENV;
const origSeed = process.env.ALLOW_DEV_SEED;

afterEach(() => {
  if (origEnv === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = origEnv;
  if (origSeed === undefined) delete process.env.ALLOW_DEV_SEED;
  else process.env.ALLOW_DEV_SEED = origSeed;
});

describe('Student Application Validators & Eligibility', () => {
  const baseEvent = {
    status: 'published',
    registrationOpenAt: 1000,
    registrationCloseAt: 5000,
    capacity: 10,
    registeredCount: 2,
  };

  it('classifies all event registration lifecycle states accurately', () => {
    expect(getEventRegistrationState(baseEvent, true, 2000)).toBe('already_registered');
    expect(getEventRegistrationState({ ...baseEvent, status: 'cancelled' }, false, 2000)).toBe('cancelled');
    expect(getEventRegistrationState({ ...baseEvent, status: 'completed' }, false, 2000)).toBe('completed');
    expect(getEventRegistrationState({ ...baseEvent, status: 'draft' }, false, 2000)).toBe('closed');
    expect(getEventRegistrationState(baseEvent, false, 500)).toBe('not_open');
    expect(getEventRegistrationState(baseEvent, false, 6000)).toBe('closed');
    expect(getEventRegistrationState({ ...baseEvent, registeredCount: 10 }, false, 2000)).toBe('full');
    expect(getEventRegistrationState(baseEvent, false, 2000)).toBe('open');
  });

  it('formats live registration deadline labels', () => {
    expect(formatDeadlineLabel(1000, 2000)).toBe('Registration closed');
    expect(formatDeadlineLabel(1000 + 2 * 86400000 + 3 * 3600000, 1000)).toContain('2d 3h');
  });

  it('validates dynamic form answers across text, dropdown, checkbox, and radio fields', () => {
    const fields = [
      { id: 'f1', label: 'GitHub URL', type: 'text', required: true },
      { id: 'f2', label: 'Track', type: 'dropdown', required: true, options: ['AI', 'Cloud'] },
      { id: 'f3', label: 'Agree', type: 'checkbox', required: true },
      { id: 'f4', label: 'Level', type: 'radio', required: false, options: ['Beginner', 'Pro'] },
    ];
    expect(() => validateDynamicFormAnswers(fields, { f1: '', f2: 'AI', f3: true })).toThrow(/GitHub URL/);
    expect(() => validateDynamicFormAnswers(fields, { f1: 'https://github.com/a', f2: 'Invalid', f3: true })).toThrow(/Invalid option/);
    expect(() => validateDynamicFormAnswers(fields, { f1: 'https://github.com/a', f2: 'AI', f3: false })).toThrow(/Agree/);
    expect(() => validateDynamicFormAnswers(fields, { f1: 'https://github.com/a', f2: 'AI', f3: true })).not.toThrow();
  });

  it('validates manual UPI payment proof inputs and file constraints', () => {
    const valid = validatePaymentProofInput({
      payerName: 'Ananya Iyer',
      utrReference: ' ut r12345 '.replace(/\s/g, ''),
      paymentDate: '2026-12-25',
      reportedAmountInr: 299,
      expectedAmountInr: 299,
      mimeType: 'image/png',
      fileSizeBytes: 512000,
    });
    expect(valid.normalizedUtr).toBe('UTR12345');

    expect(() =>
      validatePaymentProofInput({
        payerName: 'Ananya',
        utrReference: 'UTR12345',
        paymentDate: '2026-12-25',
        reportedAmountInr: 200,
        expectedAmountInr: 299,
      })
    ).toThrow(/approved fee/);

    expect(() =>
      validatePaymentProofInput({
        payerName: 'Ananya',
        utrReference: 'UTR12345',
        paymentDate: '2026-12-25',
        reportedAmountInr: 299,
        expectedAmountInr: 299,
        mimeType: 'application/pdf',
      })
    ).toThrow(/PNG, JPEG, or WEBP/);

    expect(() =>
      validatePaymentProofInput({
        payerName: 'Ananya',
        utrReference: 'UTR12345',
        paymentDate: '2026-12-25',
        reportedAmountInr: 299,
        expectedAmountInr: 299,
        fileSizeBytes: MAX_PROOF_BYTES + 1,
      })
    ).toThrow(/5 MB/);
  });

  it('restricts dev seed strictly to explicitly named development or test environments', () => {
    process.env.ALLOW_DEV_SEED = 'true';
    process.env.APP_ENV = 'staging';
    expect(isDevSeedAllowed()).toBe(false);

    delete process.env.APP_ENV;
    expect(isDevSeedAllowed()).toBe(false);

    process.env.APP_ENV = 'production';
    expect(isDevSeedAllowed()).toBe(false);

    process.env.APP_ENV = 'test';
    expect(isDevSeedAllowed()).toBe(true);

    process.env.APP_ENV = 'development';
    expect(isDevSeedAllowed()).toBe(true);
  });
});

