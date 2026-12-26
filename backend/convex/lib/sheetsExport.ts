import { formatDateOnlyDDMMYYYY, timestampToIstDateOnly } from './eventSchedule';

export const SHEETS_TABS = [
  'Dashboard',
  'Students',
  'Events',
  'Registrations',
  'Payments',
  'Refunds',
  'Tickets',
  'Attendance',
] as const;

export type SheetsTabName = (typeof SHEETS_TABS)[number];

/**
 * Mitigates spreadsheet formula injection on untrusted text values,
 * including leading whitespace followed by =, +, -, @, tab, or CR.
 */
export function sanitizeSheetCell(value: unknown): string | number | boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[\s\t\r]*[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function maskTransactionRef(ref?: string | null): string {
  if (!ref || !ref.trim()) return '—';
  const clean = ref.trim();
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}

export function formatIsoDateTime(ts?: number | null): string {
  if (!ts) return '';
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export const TAB_HEADERS: Record<SheetsTabName, string[]> = {
  Dashboard: ['Metric', 'Value'],
  Students: [
    'Student ID',
    'Full Name',
    'Username',
    'Institution',
    'Department',
    'Academic Year',
    'Email Verified',
    'Mobile Verified',
    'Account Status',
    'Registration Count',
    'Attendance Count',
    'Created At',
    'Updated At',
  ],
  Events: [
    'Event ID',
    'Event Name',
    'Category',
    'Event Start Date',
    'Event End Date',
    'Venue',
    'Event Mode',
    'Registration Opening Date',
    'Registration Closing Date',
    'Program Start Date & Time',
    'Automatic Check-in Opening',
    'Automatic Check-in Closing',
    'Program Schedule Status',
    'Registration Fee INR',
    'Capacity',
    'Total Registrations',
    'Approved Registrations',
    'Verified Revenue INR',
    'Completed Refunds INR',
    'Net Revenue INR',
    'Checked In',
    'Event Status',
    'Deleted At',
    'Created At',
    'Updated At',
  ],
  Registrations: [
    'Registration ID',
    'Event ID',
    'Event Name',
    'Student ID',
    'Student Name',
    'Institution',
    'Registration Date',
    'Form Version',
    'Approved Fee INR',
    'Registration Status',
    'Payment Status',
    'Reviewed At',
    'Updated At',
  ],
  Payments: [
    'Payment ID',
    'Registration ID',
    'Event ID',
    'Event Name',
    'Student ID',
    'Student Name',
    'Approved Fee INR',
    'Submitted Amount INR',
    'Verified Amount INR',
    'Masked Reference',
    'Payment Date',
    'Submission Date',
    'Payment Status',
    'Verified At',
    'Refunded Amount INR',
    'Remaining Refundable INR',
  ],
  Refunds: [
    'Refund ID',
    'Payment ID',
    'Registration ID',
    'Event Name',
    'Student ID',
    'Refund Amount INR',
    'Refund Date',
    'Refund Status',
    'Recorded At',
  ],
  Tickets: [
    'Ticket ID',
    'Registration ID',
    'Event ID',
    'Event Name',
    'Student ID',
    'Student Name',
    'Ticket Status',
    'Issued At',
    'Updated At',
    'Attendance Status',
  ],
  Attendance: [
    'Attendance ID',
    'Event ID',
    'Event Name',
    'Registration ID',
    'Ticket ID',
    'Student ID',
    'Student Name',
    'Institution',
    'Attendance Status',
    'Check-in Timestamp',
    'Check-in Method',
    'Correction Status',
  ],
};

export const EXCLUDED_SENSITIVE_FIELDS = [
  'passwordHash',
  'passwordSalt',
  'passwordResetTokens',
  'otpCode',
  'codeHash',
  'sessionToken',
  'tokenHash',
  'mfaSecret',
  'mfaRecoveryCodeHashes',
  'qrPayloadPreview',
  'ticketToken',
  'hmacSecret',
  'proofStorageId',
  'proofUrl',
  'serviceAccountPrivateKey',
  'rawAnswersJson',
  'email (excluded by default)',
  'phone (excluded by default)',
] as const;

export interface RawSnapshotInput {
  users: any[];
  events: any[];
  registrations: any[];
  payments: any[];
  refunds: any[];
  tickets: any[];
  attendance: any[];
  lastSuccessfulSyncAt?: number | null;
}

/**
 * Pure allowlisted 8-tab snapshot builder.
 * Never serializes raw database documents or secrets.
 */
export function buildSafeSheetsSnapshot(input: RawSnapshotInput) {
  const userMap = new Map(input.users.map((u) => [String(u._id), u]));
  const eventMap = new Map(input.events.map((e) => [String(e._id), e]));
  const regMap = new Map(input.registrations.map((r) => [String(r._id), r]));
  const ticketMap = new Map(input.tickets.map((t) => [String(t._id), t]));
  const attendanceByTicket = new Map(input.attendance.map((a) => [String(a.ticketId), a]));

  const refundByPayment = new Map<string, number>();
  for (const r of input.refunds) {
    const key = String(r.paymentId);
    refundByPayment.set(key, (refundByPayment.get(key) ?? 0) + Math.round(r.amountInr));
  }

  const students = input.users.filter((u) => u.role === 'student');
  const verifiedStudents = students.filter((u) => u.emailVerified && u.phoneVerified).length;
  const publishedEvents = input.events.filter((e) => e.status === 'published').length;
  const pendingRegs = input.registrations.filter((r) => r.status === 'pending').length;
  const approvedRegs = input.registrations.filter((r) => r.status === 'approved').length;
  const rejectedRegs = input.registrations.filter((r) => r.status === 'rejected').length;
  const pendingPayments = input.payments.filter((p) => p.status === 'under_review').length;
  const verifiedGross = input.payments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + Math.round(p.verifiedAmountInr ?? p.reportedAmountInr), 0);
  const completedRefunds = input.refunds.reduce((sum, r) => sum + Math.round(r.amountInr), 0);
  const netRevenue = Math.max(0, verifiedGross - completedRefunds);
  const issuedTickets = input.tickets.filter((t) => t.status === 'issued').length;
  const revokedTickets = input.tickets.filter((t) => t.status === 'revoked').length;
  const checkedInCount = input.attendance.length;
  const attendancePct = issuedTickets > 0 ? Math.round((checkedInCount / issuedTickets) * 100) : 0;

  const dashboardRows: (string | number | boolean)[][] = [
    ['Last Successful Sync', formatIsoDateTime(input.lastSuccessfulSyncAt)],
    ['Total Students', students.length],
    ['Verified Students', verifiedStudents],
    ['Total Events', input.events.length],
    ['Published Events', publishedEvents],
    ['Total Registrations', input.registrations.length],
    ['Pending Registrations', pendingRegs],
    ['Approved Registrations', approvedRegs],
    ['Rejected Registrations', rejectedRegs],
    ['Pending Payment Verification', pendingPayments],
    ['Verified Gross Revenue INR', verifiedGross],
    ['Completed Refunds INR', completedRefunds],
    ['Net Verified Revenue INR', netRevenue],
    ['Issued Tickets', issuedTickets],
    ['Revoked Tickets', revokedTickets],
    ['Checked-in Participants', checkedInCount],
    ['Attendance Percentage', `${attendancePct}%`],
  ];

  const studentRows = students.map((u) => [
    sanitizeSheetCell(String(u._id)),
    sanitizeSheetCell(u.fullName),
    sanitizeSheetCell(u.username),
    sanitizeSheetCell(u.institution ?? ''),
    sanitizeSheetCell(u.department ?? ''),
    sanitizeSheetCell(u.academicYear ?? ''),
    u.emailVerified ? 'Verified' : 'Pending',
    u.phoneVerified ? 'Verified' : 'Pending',
    sanitizeSheetCell(u.status),
    input.registrations.filter((r) => String(r.userId) === String(u._id)).length,
    input.attendance.filter((a) => String(a.userId) === String(u._id)).length,
    formatIsoDateTime(u.createdAt),
    formatIsoDateTime(u.updatedAt),
  ]);

  const eventRows = input.events.map((e) => {
    const eRegs = input.registrations.filter((r) => String(r.eventId) === String(e._id));
    const eVerifiedGross = input.payments
      .filter((p) => String(p.eventId) === String(e._id) && p.status === 'verified')
      .reduce((s, p) => s + Math.round(p.verifiedAmountInr ?? p.reportedAmountInr), 0);
    const eRefunds = input.refunds
      .filter((r) => String(r.eventId) === String(e._id))
      .reduce((s, r) => s + Math.round(r.amountInr), 0);
    const eCheckedIn = input.attendance.filter((a) => String(a.eventId) === String(e._id)).length;
    const startDate = e.startDate ?? timestampToIstDateOnly(e.startAt);
    const endDate = e.endDate ?? timestampToIstDateOnly(e.endAt);
    const regOpenDate = e.registrationOpenDate ?? timestampToIstDateOnly(e.registrationOpenAt);
    const regCloseDate = e.registrationCloseDate ?? timestampToIstDateOnly(e.registrationCloseAt);
    const scheduleStatus = e.programStartAt ? 'Scheduled' : 'Pending Program Schedule';
    return [
      sanitizeSheetCell(e.eventCode),
      sanitizeSheetCell(e.title),
      sanitizeSheetCell(e.category),
      formatDateOnlyDDMMYYYY(startDate),
      formatDateOnlyDDMMYYYY(endDate),
      sanitizeSheetCell(e.venue),
      sanitizeSheetCell(e.mode),
      formatDateOnlyDDMMYYYY(regOpenDate),
      formatDateOnlyDDMMYYYY(regCloseDate),
      formatIsoDateTime(e.programStartAt),
      formatIsoDateTime(e.checkInOpenAt),
      formatIsoDateTime(e.checkInCloseAt),
      scheduleStatus,
      Math.round(e.feeInr),
      Math.round(e.capacity),
      eRegs.length,
      eRegs.filter((r) => r.status === 'approved').length,
      eVerifiedGross,
      eRefunds,
      Math.max(0, eVerifiedGross - eRefunds),
      eCheckedIn,
      sanitizeSheetCell(e.status),
      formatIsoDateTime(e.deletedAt),
      formatIsoDateTime(e.createdAt),
      formatIsoDateTime(e.updatedAt),
    ];
  });

  const registrationRows = input.registrations.map((r) => {
    const student = userMap.get(String(r.userId));
    const event = eventMap.get(String(r.eventId));
    return [
      sanitizeSheetCell(r.registrationCode),
      sanitizeSheetCell(event?.eventCode ?? ''),
      sanitizeSheetCell(event?.title ?? ''),
      sanitizeSheetCell(String(r.userId)),
      sanitizeSheetCell(student?.fullName ?? ''),
      sanitizeSheetCell(student?.institution ?? ''),
      formatIsoDateTime(r.createdAt),
      Math.round(r.formVersion ?? 1),
      Math.round(r.feeSnapshotInr ?? 0),
      sanitizeSheetCell(r.status),
      sanitizeSheetCell(r.paymentStatus),
      formatIsoDateTime(r.reviewedAt),
      formatIsoDateTime(r.updatedAt),
    ];
  });

  const paymentRows = input.payments.map((p) => {
    const student = userMap.get(String(p.userId));
    const event = eventMap.get(String(p.eventId));
    const reg = regMap.get(String(p.registrationId));
    const verifiedAmt = p.status === 'verified' ? Math.round(p.verifiedAmountInr ?? p.reportedAmountInr) : 0;
    const refundedAmt = refundByPayment.get(String(p._id)) ?? 0;
    return [
      sanitizeSheetCell(String(p._id)),
      sanitizeSheetCell(reg?.registrationCode ?? ''),
      sanitizeSheetCell(event?.eventCode ?? ''),
      sanitizeSheetCell(event?.title ?? ''),
      sanitizeSheetCell(String(p.userId)),
      sanitizeSheetCell(student?.fullName ?? ''),
      Math.round(reg?.feeSnapshotInr ?? 0),
      Math.round(p.reportedAmountInr),
      verifiedAmt,
      sanitizeSheetCell(maskTransactionRef(p.utrReference)),
      sanitizeSheetCell(p.paymentDate),
      formatIsoDateTime(p.createdAt),
      sanitizeSheetCell(p.status),
      formatIsoDateTime(p.verifiedAt),
      refundedAmt,
      Math.max(0, verifiedAmt - refundedAmt),
    ];
  });

  const refundRows = input.refunds.map((rf) => {
    const event = eventMap.get(String(rf.eventId));
    const reg = regMap.get(String(rf.registrationId));
    return [
      sanitizeSheetCell(String(rf._id)),
      sanitizeSheetCell(String(rf.paymentId)),
      sanitizeSheetCell(reg?.registrationCode ?? ''),
      sanitizeSheetCell(event?.title ?? ''),
      sanitizeSheetCell(String(reg?.userId ?? '')),
      Math.round(rf.amountInr),
      sanitizeSheetCell(rf.refundDate),
      'completed',
      formatIsoDateTime(rf.createdAt),
    ];
  });

  const ticketRows = input.tickets.map((t) => {
    const student = userMap.get(String(t.userId));
    const event = eventMap.get(String(t.eventId));
    const reg = regMap.get(String(t.registrationId));
    const att = attendanceByTicket.get(String(t._id));
    return [
      sanitizeSheetCell(t.ticketCode),
      sanitizeSheetCell(reg?.registrationCode ?? ''),
      sanitizeSheetCell(event?.eventCode ?? ''),
      sanitizeSheetCell(event?.title ?? ''),
      sanitizeSheetCell(String(t.userId)),
      sanitizeSheetCell(student?.fullName ?? ''),
      sanitizeSheetCell(t.status),
      formatIsoDateTime(t.issuedAt),
      formatIsoDateTime(t.updatedAt),
      att ? 'Checked In' : 'Not Checked In',
    ];
  });

  const attendanceRows = input.attendance.map((a) => {
    const student = userMap.get(String(a.userId));
    const event = eventMap.get(String(a.eventId));
    const reg = regMap.get(String(a.registrationId));
    const ticket = ticketMap.get(String(a.ticketId));
    return [
      sanitizeSheetCell(String(a._id)),
      sanitizeSheetCell(event?.eventCode ?? ''),
      sanitizeSheetCell(event?.title ?? ''),
      sanitizeSheetCell(reg?.registrationCode ?? ''),
      sanitizeSheetCell(ticket?.ticketCode ?? ''),
      sanitizeSheetCell(String(a.userId)),
      sanitizeSheetCell(student?.fullName ?? ''),
      sanitizeSheetCell(student?.institution ?? ''),
      'checked_in',
      formatIsoDateTime(a.checkedInAt),
      sanitizeSheetCell(a.method),
      a.correctionReason ? 'Corrected' : 'Original',
    ];
  });

  return {
    Dashboard: { headers: TAB_HEADERS.Dashboard, rows: dashboardRows },
    Students: { headers: TAB_HEADERS.Students, rows: studentRows },
    Events: { headers: TAB_HEADERS.Events, rows: eventRows },
    Registrations: { headers: TAB_HEADERS.Registrations, rows: registrationRows },
    Payments: { headers: TAB_HEADERS.Payments, rows: paymentRows },
    Refunds: { headers: TAB_HEADERS.Refunds, rows: refundRows },
    Tickets: { headers: TAB_HEADERS.Tickets, rows: ticketRows },
    Attendance: { headers: TAB_HEADERS.Attendance, rows: attendanceRows },
  };
}

export function buildDryRunPreview(
  spreadsheetId: string,
  snapshot: ReturnType<typeof buildSafeSheetsSnapshot>
) {
  const tabs = SHEETS_TABS.map((name) => ({
    tabName: name,
    headers: snapshot[name].headers,
    recordCount: snapshot[name].rows.length,
  }));
  return {
    spreadsheetId,
    dryRun: true,
    totalRecords: tabs.reduce((s, t) => s + t.recordCount, 0),
    tabs,
    excludedSensitiveFields: EXCLUDED_SENSITIVE_FIELDS,
  };
}

