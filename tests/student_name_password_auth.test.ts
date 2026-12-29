import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  checkPasswordPolicy,
  normalizeDisplayName,
  normalizeLoginNameKey,
} from '../backend/convex/studentAuth';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

describe('Student Name & Password Authentication & Scalability', () => {
  it('normalizes display names and login keys consistently', () => {
    expect(normalizeDisplayName('  Kiran   Kumar  ')).toBe('Kiran Kumar');
    expect(normalizeLoginNameKey('  Kiran   Kumar  ')).toBe('kiran kumar');
    expect(normalizeLoginNameKey('Aarav.101')).toBe('aarav.101');
  });

  it('enforces password policy (length, confirmation match, weak passwords, no truncation)', () => {
    expect(checkPasswordPolicy('short', 'short')).toContain('at least 8');
    expect(checkPasswordPolicy('ValidPass123!', 'Mismatch123!')).toContain('do not match');
    expect(checkPasswordPolicy('password123', 'password123')).toContain('stronger password');
    expect(checkPasswordPolicy('a'.repeat(129), 'a'.repeat(129))).toContain('128');
    expect(checkPasswordPolicy('CorrectHorseBatteryStaple!42', 'CorrectHorseBatteryStaple!42')).toBeNull();
  });

  it('schema includes scalable Student indexes and independent authRateLimits table', () => {
    const schema = read('backend/convex/schema.ts');
    expect(schema).toContain('studentId: v.optional(v.string())');
    expect(schema).toContain('loginNameKey: v.optional(v.string())');
    expect(schema).toContain(".index('by_student_id', ['studentId'])");
    expect(schema).toContain(".index('by_role_login_key', ['role', 'loginNameKey'])");
    expect(schema).toContain(".index('by_role_status', ['role', 'status'])");
    expect(schema).toContain(".index('by_role_created_at', ['role', 'createdAt'])");
    expect(schema).toContain(".searchIndex('search_students'");
    expect(schema).toContain('authRateLimits: defineTable({');
  });

  it('studentAuth enforces immediate activation, honest verification flags, and session revocation', () => {
    const src = read('backend/convex/studentAuth.ts');
    expect(src).toContain("status: 'active'");
    expect(src).toContain("approvalStatus: 'approved'");
    expect(src).toContain('emailVerified: false');
    expect(src).toContain('phoneVerified: false');
    expect(src).toContain('nextStudentId(ctx, now)');
    expect(src).toContain('authRateLimits');
    expect(src).toContain('Invalid name or password.');
    expect(src).toContain('changeMyPassword');
    expect(src).toContain('migrateExistingStudentCredentials');
    expect(src).toContain('ctx.auth.getUserIdentity()');
  });

  it('studentAdmin provides cursor-based pagination, search, analytics, and session revocation on suspend', () => {
    const src = read('backend/convex/studentAdmin.ts');
    expect(src).toContain('getStudentAnalytics');
    expect(src).toContain('listStudentsPaginated');
    expect(src).toContain('.paginate({');
    expect(src).toContain('search_students');
    expect(src).toContain('setStudentStatusAdmin');
    expect(src).toContain('revokedAt: now');
    expect(src).toContain('exportStudentsCsvAdmin');
    expect(src).not.toContain('passwordHash:');
  });

  it('Student auth pages contain no Clerk/OTP/CAPTCHA requirements and leave Admin/Host unchanged', () => {
    const page = read('frontend/src/components/StudentNamePasswordAuthPage.tsx');
    expect(page).not.toContain('clerk-captcha');
    expect(page).not.toMatch(/\b(Clerk|Convex|JWT|OTP)\b/);
    expect(page).toContain('api.studentAuth.signupStudent');
    expect(page).toContain('api.studentAuth.loginStudent');

    const stuLogin = read('frontend/src/entries/studentLogin.tsx');
    const stuSignup = read('frontend/src/entries/studentSignup.tsx');
    expect(stuLogin).toContain('StudentNamePasswordAuthPage');
    expect(stuSignup).toContain('StudentNamePasswordAuthPage');

    const hostLogin = read('frontend/src/entries/hostLogin.tsx');
    const adminLogin = read('frontend/src/entries/adminLogin.tsx');
    expect(hostLogin).not.toContain('StudentNamePasswordAuthPage');
    expect(adminLogin).not.toContain('StudentNamePasswordAuthPage');
  });

  it('upgrades PBKDF2 hashing to v2 while remaining compatible with v1 hashes', async () => {
    const {
      PASSWORD_ALGO_PBKDF2_V1,
      PASSWORD_ALGO_PBKDF2_V2,
      hashPassword,
      verifyPassword,
    } = await import('../backend/convex/lib/security');

    const v1 = await hashPassword('LegacyPass!2026', undefined, PASSWORD_ALGO_PBKDF2_V1);
    expect(v1.algorithm).toBe(PASSWORD_ALGO_PBKDF2_V1);
    expect(await verifyPassword('LegacyPass!2026', v1.salt, v1.hash, v1.algorithm)).toBe(true);
    expect(await verifyPassword('LegacyPass!2026', v1.salt, v1.hash)).toBe(true);
    expect(await verifyPassword('WrongPass!2026', v1.salt, v1.hash, v1.algorithm)).toBe(false);

    const v2 = await hashPassword('ModernPass!2026');
    expect(v2.algorithm).toBe(PASSWORD_ALGO_PBKDF2_V2);
    expect(await verifyPassword('ModernPass!2026', v2.salt, v2.hash, v2.algorithm)).toBe(true);
    expect(await verifyPassword('WrongPass!2026', v2.salt, v2.hash, v2.algorithm)).toBe(false);
  });

  it('all three dashboard HTML pages include a favicon link to prevent 404 requests', () => {
    for (const file of ['frontend/student.html', 'frontend/host.html', 'frontend/admin.html']) {
      expect(read(file), file).toContain('rel="icon"');
      expect(read(file), file).toContain('/huvvan-logo.png');
    }
  });
});

