import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

describe('Student Dashboard & Three-Step Event Registration Modifications', () => {
  it('generates permanent Student IDs in HC-S{IST_YEAR}-{SEQ} format with min 2 digits', () => {
    const sec = read('backend/convex/lib/security.ts');
    expect(sec).toContain('export async function nextStudentId(');
    expect(sec).toContain('5.5 * 60 * 60 * 1000');
    expect(sec).toContain("String(seq).padStart(2, '0')");
    expect(sec).toContain('`HC-${kind}${year}-${String(seq).padStart(2, \'0\')}`');
    expect(sec).toContain("return nextLifetimeCode(ctx, 'S', timestampMs);");
    expect(read('backend/convex/studentAuth.ts')).toContain('nextStudentId(ctx, now)');
    expect(read('backend/convex/studentAdmin.ts')).toContain('migrateStudentIdsToNewFormatAdmin');
  });

  it('removes requireVerifiedStudent blocker from registrations and payment submissions', () => {
    const reg = read('backend/convex/registrations.ts');
    expect(reg).not.toContain('requireVerifiedStudent');
    expect(reg).toContain("requireSession(ctx, args.sessionToken, ['student'])");
    expect(reg).toContain('participantName');
    expect(reg).toContain('participantMobile');
    expect(reg).toContain('participantCollege');
    expect(reg).toContain('participantEmail');

    const pay = read('backend/convex/payments.ts');
    expect(pay).not.toContain('requireVerifiedStudent');
    expect(pay).toContain("requireSession(ctx, args.sessionToken, ['student'])");
  });

  it('simplifies My Profile by removing Password Recovery Codes UI and Email/Mobile Pending badges', () => {
    const secCard = read('frontend/src/components/StudentSecurityCard.tsx');
    expect(secCard).not.toContain('Password Recovery Codes');
    expect(secCard).not.toContain('generateStudentRecoveryCodes');
    // Backend recovery mutations remain intact
    expect(read('backend/convex/studentAuth.ts')).toContain('generateStudentRecoveryCodes');
    expect(read('backend/convex/studentAuth.ts')).toContain('resetStudentPasswordWithRecoveryCode');

    const dash = read('frontend/src/pages/StudentDashboard.tsx');
    expect(dash).not.toContain('Email Pending');
    expect(dash).not.toContain('Mobile Pending');
    expect(dash).not.toContain('Account Verification Required');
    expect(dash).toContain('ThreeStepRegistrationDialog');
  });

  it('ThreeStepRegistrationDialog provides 3-step progress, 4 mandatory fields, Payment QR, and Ticket', () => {
    const dlg = read('frontend/src/components/ThreeStepRegistrationDialog.tsx');
    expect(dlg).toContain("label: 'Registration'");
    expect(dlg).toContain("label: 'Payment'");
    expect(dlg).toContain("label: 'Ticket'");
    expect(dlg).toContain('id="reg-p-name"');
    expect(dlg).toContain('id="reg-p-mobile"');
    expect(dlg).toContain('id="reg-p-college"');
    expect(dlg).toContain('id="reg-p-email"');
    expect(dlg).toContain('Complete Registration');
    expect(dlg).toContain('Continue to Payment');
    expect(dlg).toContain('Payment Verification Pending');
    expect(dlg).toContain('Download Ticket');
    expect(dlg).toContain('Print Ticket');
  });

  it('tickets expose new studentId format and participant college from registration', () => {
    const tkt = read('backend/convex/tickets.ts');
    expect(tkt).toContain('user.studentId ?? user.username.toUpperCase()');
    expect(tkt).toContain('regAnswers.participantCollege');
  });
});

