export const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30 (Asia/Kolkata, no DST)
export const CHECK_IN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes before program start
export const DEFAULT_REMINDER_INTERVALS_MINUTES = [1440, 60, 15] as const;

export function formatTime12hIst(hhmm?: string | null): string {
  if (!hhmm || !isValidTimeHHMM(hhmm)) return '';
  const [hStr, mStr] = hhmm.trim().split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${period} IST`;
}

export function formatTimestampIst(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  const shifted = new Date(ts + IST_OFFSET_MS);
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = shifted.getUTCFullYear();
  const h = shifted.getUTCHours();
  const min = String(shifted.getUTCMinutes()).padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${dd}/${mm}/${yyyy}, ${h12}:${min} ${period} IST`;
}

export function buildScheduleUpdatedNotificationMessage(input: {
  eventTitle: string;
  sessionTitle?: string;
  previousDate?: string;
  previousStartTime?: string;
  previousEndTime?: string;
  newDate?: string;
  newStartTime?: string;
  newEndTime?: string;
  checkInOpenAt?: number;
  action: 'added' | 'updated' | 'removed';
}): string {
  const lines: string[] = [
    'Dear Student,',
    '',
    `The program timings for ${input.eventTitle}${input.sessionTitle ? ` (${input.sessionTitle})` : ''} have been updated by the event organizer.`,
    '',
  ];
  if (input.previousStartTime) {
    const prevDatePrefix = input.previousDate ? `${formatDateOnlyDDMMYYYY(input.previousDate)}, ` : '';
    lines.push(`Previous Start Time: ${prevDatePrefix}${formatTime12hIst(input.previousStartTime)}`);
  }
  if (input.newStartTime) {
    const newDatePrefix = input.newDate ? `${formatDateOnlyDDMMYYYY(input.newDate)}, ` : '';
    lines.push(`Updated Start Time: ${newDatePrefix}${formatTime12hIst(input.newStartTime)}`);
  }
  if (input.previousEndTime) {
    lines.push(`Previous End Time: ${formatTime12hIst(input.previousEndTime)}`);
  }
  if (input.newEndTime) {
    lines.push(`Updated End Time: ${formatTime12hIst(input.newEndTime)}`);
  }
  lines.push(
    `Check-In Opens: ${input.checkInOpenAt ? formatTimestampIst(input.checkInOpenAt) : 'Pending Program Schedule'}`
  );
  lines.push(
    '',
    'Your digital ticket has been updated automatically. Please download the latest version before attending the event.',
    '',
    'HUVVAN PRIVATE LIMITED'
  );
  return lines.join('\n');
}

export const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const ALLOWED_BANNER_MIME_TYPES = ['image/png', 'image/jpeg'] as const;
export const MAX_BANNER_BYTES = 5 * 1024 * 1024; // 5 MB

export type BannerMimeType = (typeof ALLOWED_BANNER_MIME_TYPES)[number];

/**
 * Validates actual PNG or JPEG image signatures (magic bytes).
 * Rejects spoofed file extensions or non-image content.
 */
export function detectImageMimeFromMagicBytes(bytes: Uint8Array): BannerMimeType | null {
  if (bytes.length >= 8) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }
  }
  if (bytes.length >= 3) {
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
  }
  return null;
}

export function validateBannerFileMeta(input: {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}): void {
  const lowerName = input.fileName.trim().toLowerCase();
  const hasValidExt =
    lowerName.endsWith('.png') || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg');
  if (!hasValidExt) {
    throw new Error('Only PNG, JPG, or JPEG banner images are allowed.');
  }
  if (!ALLOWED_BANNER_MIME_TYPES.includes(input.mimeType as BannerMimeType)) {
    throw new Error('Banner image must be PNG or JPEG format.');
  }
  if (!Number.isFinite(input.fileSizeBytes) || input.fileSizeBytes <= 0) {
    throw new Error('Selected banner image file is empty.');
  }
  if (input.fileSizeBytes > MAX_BANNER_BYTES) {
    throw new Error('Banner image must not exceed 5 MB.');
  }
}

export function isValidDateOnly(dateStr?: string | null): dateStr is string {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const m = DATE_ONLY_RE.exec(dateStr.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  // Verify real calendar date without timezone shift
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function isValidTimeHHMM(timeStr?: string | null): timeStr is string {
  if (!timeStr || typeof timeStr !== 'string') return false;
  return TIME_HHMM_RE.test(timeStr.trim());
}

/**
 * Pure string conversion YYYY-MM-DD -> DD/MM/YYYY.
 * Never depends on browser locale or UTC timezone conversions.
 */
export function formatDateOnlyDDMMYYYY(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const m = DATE_ONLY_RE.exec(dateStr.trim());
  if (!m) return '—';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function timestampToIstDateOnly(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const shifted = new Date(ts + IST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns start of day (00:00:00.000) in Asia/Kolkata (IST) for a YYYY-MM-DD string. */
export function istDateStartMs(dateStr: string): number {
  if (!isValidDateOnly(dateStr)) {
    throw new Error(`Invalid date format: "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  return Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS;
}

/** Returns end of day (23:59:59.999) in Asia/Kolkata (IST) for a YYYY-MM-DD string. */
export function istDateEndMs(dateStr: string): number {
  if (!isValidDateOnly(dateStr)) {
    throw new Error(`Invalid date format: "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  return Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS;
}

/** Converts YYYY-MM-DD + HH:MM (in Asia/Kolkata IST) to UTC epoch milliseconds. */
export function istDateTimeToMs(dateStr: string, timeHHMM: string): number {
  if (!isValidDateOnly(dateStr)) {
    throw new Error(`Invalid program date: "${dateStr}".`);
  }
  if (!isValidTimeHHMM(timeHHMM)) {
    throw new Error(`Invalid time: "${timeHHMM}". Expected HH:MM (24-hour).`);
  }
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  const [hh, mm] = timeHHMM.trim().split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm, 0, 0) - IST_OFFSET_MS;
}

export function validateEventDateOnlyRange(input: {
  startDate: string;
  endDate: string;
  registrationOpenDate: string;
  registrationCloseDate: string;
}): {
  startDate: string;
  endDate: string;
  registrationOpenDate: string;
  registrationCloseDate: string;
  startAt: number;
  endAt: number;
  registrationOpenAt: number;
  registrationCloseAt: number;
} {
  const startDate = input.startDate?.trim();
  const endDate = input.endDate?.trim();
  const registrationOpenDate = input.registrationOpenDate?.trim();
  const registrationCloseDate = input.registrationCloseDate?.trim();

  if (!isValidDateOnly(startDate)) throw new Error('A valid Event Start Date is required.');
  if (!isValidDateOnly(endDate)) throw new Error('A valid Event End Date is required.');
  if (!isValidDateOnly(registrationOpenDate)) {
    throw new Error('A valid Registration Opening Date is required.');
  }
  if (!isValidDateOnly(registrationCloseDate)) {
    throw new Error('A valid Registration Closing Date is required.');
  }
  if (endDate < startDate) {
    throw new Error('Event End Date cannot be earlier than Event Start Date.');
  }
  if (registrationCloseDate < registrationOpenDate) {
    throw new Error('Registration Closing Date cannot be earlier than Registration Opening Date.');
  }
  if (registrationCloseDate > startDate) {
    throw new Error('Registration Closing Date must be on or before the Event Start Date.');
  }

  return {
    startDate,
    endDate,
    registrationOpenDate,
    registrationCloseDate,
    startAt: istDateStartMs(startDate),
    endAt: istDateEndMs(endDate),
    registrationOpenAt: istDateStartMs(registrationOpenDate),
    registrationCloseAt: istDateEndMs(registrationCloseDate),
  };
}

export function validateProgramSessionInput(
  input: {
    title: string;
    programDate: string;
    startTime: string;
    endTime?: string;
    description?: string;
  },
  eventStartDate: string,
  eventEndDate: string
): {
  title: string;
  programDate: string;
  startTime: string;
  endTime?: string;
  description?: string;
  startAt: number;
  endAt?: number;
} {
  const title = input.title.trim();
  if (title.length < 2) {
    throw new Error('Program or session name must be at least 2 characters.');
  }
  const programDate = input.programDate.trim();
  if (!isValidDateOnly(programDate)) {
    throw new Error('A valid Program Date is required.');
  }
  if (programDate < eventStartDate || programDate > eventEndDate) {
    throw new Error(
      `Program Date (${formatDateOnlyDDMMYYYY(programDate)}) must fall within the event dates (${formatDateOnlyDDMMYYYY(eventStartDate)} – ${formatDateOnlyDDMMYYYY(eventEndDate)}).`
    );
  }
  const startTime = input.startTime.trim();
  if (!isValidTimeHHMM(startTime)) {
    throw new Error('A valid Program Start Time (HH:MM) is required.');
  }
  const startAt = istDateTimeToMs(programDate, startTime);

  let endTime: string | undefined;
  let endAt: number | undefined;
  if (input.endTime && input.endTime.trim()) {
    endTime = input.endTime.trim();
    if (!isValidTimeHHMM(endTime)) {
      throw new Error('Program End Time must be in HH:MM format.');
    }
    endAt = istDateTimeToMs(programDate, endTime);
    if (endAt <= startAt) {
      throw new Error('Program End Time must be after Program Start Time.');
    }
  }

  return {
    title,
    programDate,
    startTime,
    endTime,
    description: input.description?.trim() || undefined,
    startAt,
    endAt,
  };
}

export interface ProgramSessionLike {
  title: string;
  programDate: string;
  startTime: string;
  status: 'active' | 'cancelled';
  deletedAt?: number;
}

export interface AutomaticCheckInSummary {
  scheduleStatus: 'pending_schedule' | 'scheduled';
  programStartAt?: number;
  checkInOpenAt?: number;
  checkInCloseAt?: number;
  primarySessionTitle?: string;
}

export function computeAutomaticCheckInWindow(
  sessions: ProgramSessionLike[]
): AutomaticCheckInSummary {
  const active = sessions
    .filter((s) => s.status === 'active' && !s.deletedAt && isValidDateOnly(s.programDate) && isValidTimeHHMM(s.startTime))
    .map((s) => ({
      title: s.title,
      startAt: istDateTimeToMs(s.programDate, s.startTime),
    }))
    .sort((a, b) => a.startAt - b.startAt);

  if (active.length === 0) {
    return {
      scheduleStatus: 'pending_schedule',
      programStartAt: undefined,
      checkInOpenAt: undefined,
      checkInCloseAt: undefined,
      primarySessionTitle: undefined,
    };
  }

  const earliest = active[0];
  return {
    scheduleStatus: 'scheduled',
    programStartAt: earliest.startAt,
    checkInOpenAt: earliest.startAt - CHECK_IN_WINDOW_MS,
    checkInCloseAt: earliest.startAt,
    primarySessionTitle: earliest.title,
  };
}

export type AutomaticCheckInState =
  | 'pending_schedule'
  | 'not_open'
  | 'open'
  | 'closed'
  | 'cancelled'
  | 'completed';

export function evaluateAutomaticCheckInState(
  event: {
    status: string;
    checkInMode?: string;
    programStartAt?: number;
    checkInOpenAt?: number;
    checkInCloseAt?: number;
  },
  now = Date.now()
): { state: AutomaticCheckInState; allowed: boolean; message: string } {
  if (event.status === 'cancelled') {
    return { state: 'cancelled', allowed: false, message: 'This event has been cancelled.' };
  }
  if (event.status === 'completed') {
    return { state: 'completed', allowed: false, message: 'This event has already completed.' };
  }

  const hasAutoWindow =
    typeof event.checkInOpenAt === 'number' && typeof event.checkInCloseAt === 'number';

  if (event.checkInMode === 'automatic' || !hasAutoWindow) {
    if (!hasAutoWindow || event.programStartAt === undefined) {
      return {
        state: 'pending_schedule',
        allowed: false,
        message: 'Check-in is unavailable. Pending Program Schedule.',
      };
    }
  }

  if (typeof event.checkInOpenAt === 'number' && now < event.checkInOpenAt) {
    return {
      state: 'not_open',
      allowed: false,
      message: 'Check-in has not opened yet.',
    };
  }

  // Exact boundary rule: AT or AFTER program start timestamp -> CLOSED
  if (typeof event.checkInCloseAt === 'number' && now >= event.checkInCloseAt) {
    return {
      state: 'closed',
      allowed: false,
      message: 'Check-in is closed. The program has started.',
    };
  }

  return {
    state: 'open',
    allowed: true,
    message: 'Check-in is currently open.',
  };
}

