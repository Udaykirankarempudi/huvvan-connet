import { describe, expect, it } from 'vitest';
import {
  EXCLUDED_SENSITIVE_FIELDS,
  SHEETS_TABS,
  buildDryRunPreview,
  buildSafeSheetsSnapshot,
  maskTransactionRef,
  sanitizeSheetCell,
} from '../backend/convex/lib/sheetsExport';

describe('Google Sheets Safe 8-Tab Export & Formula Protection', () => {
  it('defines all 8 required reporting tabs', () => {
    expect(SHEETS_TABS).toEqual([
      'Dashboard',
      'Students',
      'Events',
      'Registrations',
      'Payments',
      'Refunds',
      'Tickets',
      'Attendance',
    ]);
  });

  it('prevents spreadsheet formula injection including leading whitespace', () => {
    expect(sanitizeSheetCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeSheetCell('  =CMD|calc')).toBe("'  =CMD|calc");
    expect(sanitizeSheetCell('+1234')).toBe("'+1234");
    expect(sanitizeSheetCell('-50')).toBe("'-50");
    expect(sanitizeSheetCell('@importxml()')).toBe("'@importxml()");
    expect(sanitizeSheetCell(299)).toBe(299);
    expect(sanitizeSheetCell('Normal Name')).toBe('Normal Name');
  });

  it('masks transaction references safely', () => {
    expect(maskTransactionRef('412345678901')).toBe('********8901');
    expect(maskTransactionRef('123')).toBe('****');
    expect(maskTransactionRef('')).toBe('—');
  });

  it('excludes all secrets, tokens, emails, phones, and raw proof URLs from snapshot', () => {
    const snap = buildSafeSheetsSnapshot({
      users: [
        {
          _id: 'u1',
          role: 'student',
          fullName: 'Ananya',
          username: 'ananya',
          email: 'secret-email@example.com',
          phone: '+919999999999',
          passwordHash: 'SUPER_SECRET_HASH',
          passwordSalt: 'SUPER_SECRET_SALT',
          mfaSecret: 'SUPER_SECRET_MFA',
          mfaRecoveryCodeHashes: ['REC_HASH'],
          emailVerified: true,
          phoneVerified: true,
          status: 'active',
          createdAt: 1766619000000,
          updatedAt: 1766619000000,
        },
      ],
      events: [
        {
          _id: 'e1',
          eventCode: 'HC-EVT-2026-1001',
          title: '=MaliciousTitle',
          category: 'Hackathon',
          startAt: 1766619000000,
          venue: 'Arena',
          mode: 'hybrid',
          registrationOpenAt: 1766619000000,
          registrationCloseAt: 1766619000000,
          feeInr: 299,
          capacity: 100,
          status: 'published',
          createdAt: 1766619000000,
          updatedAt: 1766619000000,
        },
      ],
      registrations: [
        {
          _id: 'r1',
          registrationCode: 'HC-REG-2026-1001',
          eventId: 'e1',
          userId: 'u1',
          formVersion: 1,
          feeSnapshotInr: 299,
          answersJson: '{"secret":"DO_NOT_EXPORT"}',
          status: 'approved',
          paymentStatus: 'verified',
          createdAt: 1766619000000,
          updatedAt: 1766619000000,
        },
      ],
      payments: [
        {
          _id: 'p1',
          registrationId: 'r1',
          eventId: 'e1',
          userId: 'u1',
          utrReference: '412345678901',
          paymentDate: '2026-12-25',
          reportedAmountInr: 299,
          verifiedAmountInr: 299,
          proofStorageId: 'STORAGE_SECRET',
          status: 'verified',
          createdAt: 1766619000000,
          verifiedAt: 1766619000000,
        },
      ],
      refunds: [
        {
          _id: 'rf1',
          paymentId: 'p1',
          registrationId: 'r1',
          eventId: 'e1',
          amountInr: 100,
          refundDate: '2026-12-26',
          createdAt: 1766619000000,
        },
      ],
      tickets: [
        {
          _id: 't1',
          ticketCode: 'HC-TKT-2026-1001',
          registrationId: 'r1',
          eventId: 'e1',
          userId: 'u1',
          tokenHash: 'TICKET_HASH_SECRET',
          qrPayloadPreview: 'HCT1.PRIVATE_TOKEN',
          status: 'issued',
          issuedAt: 1766619000000,
          updatedAt: 1766619000000,
        },
      ],
      attendance: [
        {
          _id: 'a1',
          ticketId: 't1',
          registrationId: 'r1',
          eventId: 'e1',
          userId: 'u1',
          checkedInAt: 1766619000000,
          method: 'qr_scan',
        },
      ],
    });

    const serialized = JSON.stringify(snap);
    expect(serialized).not.toContain('SUPER_SECRET_HASH');
    expect(serialized).not.toContain('SUPER_SECRET_SALT');
    expect(serialized).not.toContain('SUPER_SECRET_MFA');
    expect(serialized).not.toContain('REC_HASH');
    expect(serialized).not.toContain('secret-email@example.com');
    expect(serialized).not.toContain('+919999999999');
    expect(serialized).not.toContain('DO_NOT_EXPORT');
    expect(serialized).not.toContain('STORAGE_SECRET');
    expect(serialized).not.toContain('TICKET_HASH_SECRET');
    expect(serialized).not.toContain('HCT1.PRIVATE_TOKEN');
    expect(serialized).not.toContain('412345678901'); // masked
    expect(snap.Events.rows[0][1]).toBe("'=MaliciousTitle"); // sanitized

    // Verify exact financial reconciliation on Dashboard tab
    const dashboardMap = new Map(snap.Dashboard.rows.map(([k, v]) => [k, v]));
    expect(dashboardMap.get('Verified Gross Revenue INR')).toBe(299);
    expect(dashboardMap.get('Completed Refunds INR')).toBe(100);
    expect(dashboardMap.get('Net Verified Revenue INR')).toBe(199);

    const preview = buildDryRunPreview('sheet-id', snap);
    expect(preview.dryRun).toBe(true);
    expect(preview.excludedSensitiveFields.length).toBe(EXCLUDED_SENSITIVE_FIELDS.length);
  });
});

