import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildScheduleUpdatedNotificationMessage,
  computeAutomaticCheckInWindow,
  DEFAULT_REMINDER_INTERVALS_MINUTES,
  formatTime12hIst,
  formatTimestampIst,
  istDateTimeToMs,
  validateProgramSessionInput,
} from '../backend/convex/lib/eventSchedule';

const root = resolve(process.cwd());

describe('Real-Time Program Session, Ticket & Notification Synchronization', () => {
  it('formats IST 24h times into clean 12h IST strings', () => {
    expect(formatTime12hIst('09:30')).toBe('9:30 AM IST');
    expect(formatTime12hIst('10:00')).toBe('10:00 AM IST');
    expect(formatTime12hIst('14:15')).toBe('2:15 PM IST');
    expect(formatTime12hIst('00:05')).toBe('12:05 AM IST');
    expect(formatTime12hIst('')).toBe('');
  });

  it('recalculates automatic check-in opening as 15 minutes before earliest active session', () => {
    const before = computeAutomaticCheckInWindow([
      {
        title: 'Opening Keynote',
        programDate: '2026-12-30',
        startTime: '09:30',
        status: 'active',
      },
      {
        title: 'Workshop Track',
        programDate: '2026-12-30',
        startTime: '14:00',
        status: 'active',
      },
    ]);
    expect(before.scheduleStatus).toBe('scheduled');
    expect(before.programStartAt).toBe(istDateTimeToMs('2026-12-30', '09:30'));
    expect(before.checkInOpenAt).toBe(istDateTimeToMs('2026-12-30', '09:15'));

    const after = computeAutomaticCheckInWindow([
      {
        title: 'Opening Keynote',
        programDate: '2026-12-30',
        startTime: '10:00',
        status: 'active',
      },
      {
        title: 'Workshop Track',
        programDate: '2026-12-30',
        startTime: '14:00',
        status: 'active',
      },
    ]);
    expect(after.programStartAt).toBe(istDateTimeToMs('2026-12-30', '10:00'));
    expect(after.checkInOpenAt).toBe(istDateTimeToMs('2026-12-30', '09:45'));
    expect(formatTimestampIst(after.checkInOpenAt)).toContain('9:45 AM IST');
  });

  it('ignores cancelled sessions when computing earliest active session start', () => {
    const summary = computeAutomaticCheckInWindow([
      {
        title: 'Cancelled Early Session',
        programDate: '2026-12-30',
        startTime: '08:00',
        status: 'cancelled',
      },
      {
        title: 'Main Session',
        programDate: '2026-12-30',
        startTime: '11:00',
        status: 'active',
      },
    ]);
    expect(summary.primarySessionTitle).toBe('Main Session');
    expect(summary.checkInOpenAt).toBe(istDateTimeToMs('2026-12-30', '10:45'));
  });

  it('validates optional end time is strictly after start time and allows removal', () => {
    const withoutEnd = validateProgramSessionInput(
      {
        title: 'Keynote',
        programDate: '2026-12-30',
        startTime: '10:00',
        endTime: undefined,
      },
      '2026-12-30',
      '2026-12-31'
    );
    expect(withoutEnd.endTime).toBeUndefined();
    expect(withoutEnd.endAt).toBeUndefined();

    expect(() =>
      validateProgramSessionInput(
        {
          title: 'Bad Session',
          programDate: '2026-12-30',
          startTime: '10:00',
          endTime: '09:30',
        },
        '2026-12-30',
        '2026-12-31'
      )
    ).toThrow(/after Program Start Time/i);
  });

  it('builds the required Schedule Updated notification message with actual event info', () => {
    const checkInOpenAt = istDateTimeToMs('2026-12-30', '09:45');
    const msg = buildScheduleUpdatedNotificationMessage({
      eventTitle: 'AI Summit 2026',
      sessionTitle: 'Opening Keynote',
      previousDate: '2026-12-30',
      previousStartTime: '09:30',
      previousEndTime: '11:00',
      newDate: '2026-12-30',
      newStartTime: '10:00',
      newEndTime: '11:30',
      checkInOpenAt,
      action: 'updated',
    });
    expect(msg).toContain('Dear Student,');
    expect(msg).toContain('AI Summit 2026');
    expect(msg).toContain('Previous Start Time: 30/12/2026, 9:30 AM IST');
    expect(msg).toContain('Updated Start Time: 30/12/2026, 10:00 AM IST');
    expect(msg).toContain('Previous End Time: 11:00 AM IST');
    expect(msg).toContain('Updated End Time: 11:30 AM IST');
    expect(msg).toContain('Check-In Opens: 30/12/2026, 9:45 AM IST');
    expect(msg).toContain('HUVVAN PRIVATE LIMITED');
  });

  it('configures default reminder intervals as 24h, 1h, and 15m before start', () => {
    expect([...DEFAULT_REMINDER_INTERVALS_MINUTES]).toEqual([1440, 60, 15]);
  });

  it('wires revision tracking, idempotent notifications, reminders, and non-destructive ticket reads', () => {
    const eventsSrc = readFileSync(resolve(root, 'backend/convex/events.ts'), 'utf8');
    const syncSrc = readFileSync(resolve(root, 'backend/convex/scheduleSync.ts'), 'utf8');
    const ticketsSrc = readFileSync(resolve(root, 'backend/convex/tickets.ts'), 'utf8');
    const attendanceSrc = readFileSync(resolve(root, 'backend/convex/attendance.ts'), 'utf8');
    const schemaSrc = readFileSync(resolve(root, 'backend/convex/schema.ts'), 'utf8');

    expect(schemaSrc).toContain('eventScheduleHistory');
    expect(schemaSrc).toContain('eventReminders');
    expect(schemaSrc).toContain('dedupeKey');

    expect(eventsSrc).toContain('if (!timingChanged && !metaChanged)');
    expect(eventsSrc).toContain('preservedManualOverride: true');
    expect(eventsSrc).toContain('scheduleEventRemindersForVersion');
    expect(eventsSrc).toContain('notifyScheduleChange');

    expect(syncSrc).toContain('insertNotificationIdempotent');
    expect(syncSrc).toContain('cancelOutdatedEventReminders');
    expect(syncSrc).toContain('ctx.scheduler.cancel');
    expect(syncSrc).toContain('ctx.scheduler.runAt');
    expect(syncSrc).toContain('reminder.scheduleVersion !== currentVersion');

    // Tickets resolve schedule reactively without rewriting QR tokens on schedule change
    expect(ticketsSrc).toContain('resolveAuthoritativeSchedule');
    expect(ticketsSrc).toContain('programStartTime');
    expect(ticketsSrc).toContain('checkInOpenAt');

    // Host scanner returns latest authoritative schedule fields
    expect(attendanceSrc).toContain('programStartTime');
    expect(attendanceSrc).toContain('programEndTime');
    expect(attendanceSrc).toContain('checkInStatus');
  });

  it('renders live schedule fields and confirmation UX across dashboards and PDF', () => {
    const sectionSrc = readFileSync(resolve(root, 'frontend/src/components/ProgramScheduleSection.tsx'), 'utf8');
    const pdfSrc = readFileSync(resolve(root, 'frontend/src/lib/ticketPdf.ts'), 'utf8');
    const studentSrc = readFileSync(resolve(root, 'frontend/src/pages/StudentDashboard.tsx'), 'utf8');
    const hostSrc = readFileSync(resolve(root, 'frontend/src/pages/HostDashboard.tsx'), 'utf8');
    const adminSrc = readFileSync(resolve(root, 'frontend/src/pages/AdminDashboard.tsx'), 'utf8');

    expect(sectionSrc).not.toMatch(/<form[\s>]/);
    expect(sectionSrc).toContain('Confirm &amp; Update Schedule');
    expect(sectionSrc).toContain('No schedule changes detected.');
    expect(pdfSrc).toContain('Program Time');
    expect(pdfSrc).toContain('Check-In Opens');
    expect(studentSrc).toContain('Program Time:');
    expect(studentSrc).toContain('Check-In Opens:');
    expect(hostSrc).toContain('Program Start Time:');
    expect(hostSrc).toContain('Check-In Status:');
    expect(adminSrc).toContain('<th>Schedule</th>');
  });
});

