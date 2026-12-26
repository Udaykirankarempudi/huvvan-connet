import { describe, expect, it } from 'vitest';
import {
  CHECK_IN_WINDOW_MS,
  computeAutomaticCheckInWindow,
  detectImageMimeFromMagicBytes,
  evaluateAutomaticCheckInState,
  formatDateOnlyDDMMYYYY,
  istDateEndMs,
  istDateStartMs,
  istDateTimeToMs,
  isValidDateOnly,
  timestampToIstDateOnly,
  validateBannerFileMeta,
  validateEventDateOnlyRange,
  validateProgramSessionInput,
} from '../backend/convex/lib/eventSchedule';

describe('Event Banner Validation', () => {
  it('accepts valid PNG/JPG/JPEG metadata up to 5 MB and rejects invalid files', () => {
    expect(() =>
      validateBannerFileMeta({ fileName: 'hero.png', mimeType: 'image/png', fileSizeBytes: 1024 })
    ).not.toThrow();
    expect(() =>
      validateBannerFileMeta({ fileName: 'hero.jpg', mimeType: 'image/jpeg', fileSizeBytes: 5 * 1024 * 1024 })
    ).not.toThrow();
    expect(() =>
      validateBannerFileMeta({ fileName: 'hero.JPEG', mimeType: 'image/jpeg', fileSizeBytes: 2048 })
    ).not.toThrow();

    expect(() =>
      validateBannerFileMeta({ fileName: 'anim.gif', mimeType: 'image/gif', fileSizeBytes: 1024 })
    ).toThrow(/PNG, JPG, or JPEG/i);
    expect(() =>
      validateBannerFileMeta({ fileName: 'big.png', mimeType: 'image/png', fileSizeBytes: 5 * 1024 * 1024 + 1 })
    ).toThrow(/5 MB/i);
    expect(() =>
      validateBannerFileMeta({ fileName: 'empty.jpg', mimeType: 'image/jpeg', fileSizeBytes: 0 })
    ).toThrow(/empty/i);
  });

  it('validates real PNG and JPEG magic bytes and rejects spoofed files', () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const jpgHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const fakeTxt = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x20, 0x77, 0x6f]);

    expect(detectImageMimeFromMagicBytes(pngHeader)).toBe('image/png');
    expect(detectImageMimeFromMagicBytes(jpgHeader)).toBe('image/jpeg');
    expect(detectImageMimeFromMagicBytes(fakeTxt)).toBeNull();
  });
});

describe('Date-Only Validation & IST Formatting (DD/MM/YYYY)', () => {
  it('validates real calendar dates and rejects invalid ones', () => {
    expect(isValidDateOnly('2027-01-15')).toBe(true);
    expect(isValidDateOnly('2026-02-29')).toBe(false); // non-leap year
    expect(isValidDateOnly('2026-04-31')).toBe(false);
    expect(isValidDateOnly('15-01-2027')).toBe(false);
  });

  it('formats YYYY-MM-DD directly as DD/MM/YYYY without timezone shift', () => {
    expect(formatDateOnlyDDMMYYYY('2027-01-15')).toBe('15/01/2027');
    expect(formatDateOnlyDDMMYYYY('2026-12-25')).toBe('25/12/2026');
    expect(formatDateOnlyDDMMYYYY(null)).toBe('—');
  });

  it('converts timestamps to IST calendar date accurately around midnight', () => {
    const istStart = istDateStartMs('2027-01-15');
    const istEnd = istDateEndMs('2027-01-15');
    expect(timestampToIstDateOnly(istStart)).toBe('2027-01-15');
    expect(timestampToIstDateOnly(istEnd)).toBe('2027-01-15');
    expect(istEnd - istStart).toBe(86400000 - 1);
  });

  it('validates single-day, multi-day, and registration date ranges', () => {
    // Single-day event + same-day reg closing on event start date
    const single = validateEventDateOnlyRange({
      startDate: '2027-01-15',
      endDate: '2027-01-15',
      registrationOpenDate: '2027-01-10',
      registrationCloseDate: '2027-01-15',
    });
    expect(single.startDate).toBe('2027-01-15');
    expect(single.endDate).toBe('2027-01-15');

    // End date before start date -> rejected
    expect(() =>
      validateEventDateOnlyRange({
        startDate: '2027-01-15',
        endDate: '2027-01-14',
        registrationOpenDate: '2027-01-10',
        registrationCloseDate: '2027-01-12',
      })
    ).toThrow(/End Date/i);

    // Registration close before opening -> rejected
    expect(() =>
      validateEventDateOnlyRange({
        startDate: '2027-01-15',
        endDate: '2027-01-16',
        registrationOpenDate: '2027-01-12',
        registrationCloseDate: '2027-01-11',
      })
    ).toThrow(/Closing Date/i);

    // Registration close after event start -> rejected
    expect(() =>
      validateEventDateOnlyRange({
        startDate: '2027-01-15',
        endDate: '2027-01-16',
        registrationOpenDate: '2027-01-10',
        registrationCloseDate: '2027-01-16',
      })
    ).toThrow(/on or before/i);
  });
});

describe('Program Schedule & Automatic Check-in Enforcement', () => {
  it('validates session date falls within event date range and end time after start time', () => {
    const valid = validateProgramSessionInput(
      { title: 'Keynote', programDate: '2027-01-15', startTime: '10:00', endTime: '11:30' },
      '2027-01-15',
      '2027-01-16'
    );
    expect(valid.startTime).toBe('10:00');
    expect(valid.endTime).toBe('11:30');

    expect(() =>
      validateProgramSessionInput(
        { title: 'Out of Range', programDate: '2027-01-17', startTime: '10:00' },
        '2027-01-15',
        '2027-01-16'
      )
    ).toThrow(/within the event dates/i);

    expect(() =>
      validateProgramSessionInput(
        { title: 'Bad Times', programDate: '2027-01-15', startTime: '12:00', endTime: '11:00' },
        '2027-01-15',
        '2027-01-16'
      )
    ).toThrow(/after Program Start Time/i);
  });

  it('uses earliest active session, excludes cancelled/deleted, and returns pending_schedule when empty', () => {
    expect(computeAutomaticCheckInWindow([]).scheduleStatus).toBe('pending_schedule');

    const summary = computeAutomaticCheckInWindow([
      { title: 'Cancelled Early', programDate: '2027-01-15', startTime: '08:00', status: 'cancelled' },
      { title: 'Deleted Early', programDate: '2027-01-15', startTime: '08:30', status: 'active', deletedAt: Date.now() },
      { title: 'Afternoon Workshop', programDate: '2027-01-15', startTime: '14:00', status: 'active' },
      { title: 'Opening Keynote', programDate: '2027-01-15', startTime: '10:00', status: 'active' },
    ]);

    expect(summary.scheduleStatus).toBe('scheduled');
    expect(summary.primarySessionTitle).toBe('Opening Keynote');
    expect(summary.programStartAt).toBe(istDateTimeToMs('2027-01-15', '10:00'));
    expect(summary.checkInOpenAt).toBe(istDateTimeToMs('2027-01-15', '09:45'));
    expect(summary.checkInCloseAt).toBe(istDateTimeToMs('2027-01-15', '10:00'));
    expect(summary.checkInCloseAt! - summary.checkInOpenAt!).toBe(CHECK_IN_WINDOW_MS);
  });

  it('enforces exact 15-minute boundary rules (09:44, 09:45, 09:50, 09:59, 10:00, 10:01 IST)', () => {
    const startMs = istDateTimeToMs('2027-01-15', '10:00');
    const event = {
      status: 'published',
      checkInMode: 'automatic',
      programStartAt: startMs,
      checkInOpenAt: startMs - CHECK_IN_WINDOW_MS,
      checkInCloseAt: startMs,
    };

    expect(evaluateAutomaticCheckInState(event, istDateTimeToMs('2027-01-15', '09:44'))).toMatchObject({
      state: 'not_open',
      allowed: false,
      message: 'Check-in has not opened yet.',
    });
    expect(evaluateAutomaticCheckInState(event, istDateTimeToMs('2027-01-15', '09:45'))).toMatchObject({
      state: 'open',
      allowed: true,
    });
    expect(evaluateAutomaticCheckInState(event, istDateTimeToMs('2027-01-15', '09:50'))).toMatchObject({
      state: 'open',
      allowed: true,
    });
    expect(evaluateAutomaticCheckInState(event, istDateTimeToMs('2027-01-15', '09:59'))).toMatchObject({
      state: 'open',
      allowed: true,
    });
    expect(evaluateAutomaticCheckInState(event, istDateTimeToMs('2027-01-15', '10:00'))).toMatchObject({
      state: 'closed',
      allowed: false,
      message: 'Check-in is closed. The program has started.',
    });
    expect(evaluateAutomaticCheckInState(event, istDateTimeToMs('2027-01-15', '10:01'))).toMatchObject({
      state: 'closed',
      allowed: false,
      message: 'Check-in is closed. The program has started.',
    });
  });

  it('handles midnight-crossing check-in windows and pending schedule state', () => {
    const midnight = istDateTimeToMs('2027-01-16', '00:05');
    const summary = computeAutomaticCheckInWindow([
      { title: 'Midnight Launch', programDate: '2027-01-16', startTime: '00:05', status: 'active' },
    ]);
    expect(summary.checkInOpenAt).toBe(istDateTimeToMs('2027-01-15', '23:50'));
    expect(summary.checkInCloseAt).toBe(midnight);

    const pending = evaluateAutomaticCheckInState({
      status: 'published',
      checkInMode: 'automatic',
      programStartAt: undefined,
      checkInOpenAt: undefined,
      checkInCloseAt: undefined,
    });
    expect(pending).toMatchObject({
      state: 'pending_schedule',
      allowed: false,
      message: 'Check-in is unavailable. Pending Program Schedule.',
    });
  });
});

