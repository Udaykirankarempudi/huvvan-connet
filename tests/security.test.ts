import { afterEach, describe, expect, it } from 'vitest';
import {
  PASSWORD_ALGO_PBKDF2_V1,
  PASSWORD_ALGO_PBKDF2_V2,
  assertHasPermission,
  constantTimeEqual,
  deriveOpaqueTicketToken,
  generateBase32Secret,
  generateRecoveryCodes,
  generateSixDigitOtp,
  generateTotpCode,
  hashPassword,
  hmacSha256Hex,
  isDevSeedAllowed,
  normalizeEmail,
  normalizePhone,
  normalizeUsername,
  requireTicketHmacSecret,
  validatePasswordStrength,
  verifyPassword,
  verifyTotpCode,
} from '../backend/convex/lib/security';

const originalSecret = process.env.CONVEX_TICKET_HMAC_SECRET;
const originalAllowSeed = process.env.ALLOW_DEV_SEED;
const originalAppEnv = process.env.APP_ENV;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.CONVEX_TICKET_HMAC_SECRET;
  else process.env.CONVEX_TICKET_HMAC_SECRET = originalSecret;

  if (originalAllowSeed === undefined) delete process.env.ALLOW_DEV_SEED;
  else process.env.ALLOW_DEV_SEED = originalAllowSeed;

  if (originalAppEnv === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = originalAppEnv;
});

describe('HUVVAN CONNECT Security & Auth Primitives', () => {
  it('fails closed when CONVEX_TICKET_HMAC_SECRET is missing or too short', async () => {
    delete process.env.CONVEX_TICKET_HMAC_SECRET;
    expect(() => requireTicketHmacSecret()).toThrow(/CONVEX_TICKET_HMAC_SECRET/);
    await expect(deriveOpaqueTicketToken('HC-TKT-2026-1001', 'nonce1', 1)).rejects.toThrow();

    process.env.CONVEX_TICKET_HMAC_SECRET = 'too-short';
    expect(() => requireTicketHmacSecret()).toThrow(/CONVEX_TICKET_HMAC_SECRET/);
  });

  it('derives deterministic HMAC-SHA256 opaque ticket tokens with no PII', async () => {
    process.env.CONVEX_TICKET_HMAC_SECRET = 'test-secret-key-at-least-32-chars-long';
    const t1 = await deriveOpaqueTicketToken('HC-TKT-2026-1001', 'abc123', 1);
    const t2 = await deriveOpaqueTicketToken('HC-TKT-2026-1001', 'abc123', 2);
    expect(t1.token.startsWith('HCT1.')).toBe(true);
    expect(t1.token).not.toEqual(t2.token);
    expect(t1.tokenHash).not.toEqual(t1.token);
    expect(t1.token).not.toContain('HC-TKT');
  });

  it('computes standard HMAC-SHA256 consistently', async () => {
    const a = await hmacSha256Hex('secret', 'message');
    const b = await hmacSha256Hex('secret', 'message');
    const c = await hmacSha256Hex('other-secret', 'message');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toHaveLength(64);
  });

  it('hashes and verifies passwords with explicit algorithm & version metadata', async () => {
    const { hash, salt, algorithm, version } = await hashPassword('StrongPass123');
    expect(algorithm).toBe(PASSWORD_ALGO_PBKDF2_V2);
    expect(version).toBe(2);
    expect(hash).not.toContain('StrongPass123');
    expect(await verifyPassword('StrongPass123', salt, hash, algorithm)).toBe(true);
    expect(await verifyPassword('WrongPass123', salt, hash, algorithm)).toBe(false);

    // Confirm backward compatibility with existing v1 hashes
    const legacy = await hashPassword('StrongPass123', undefined, PASSWORD_ALGO_PBKDF2_V1);
    expect(legacy.algorithm).toBe(PASSWORD_ALGO_PBKDF2_V1);
    expect(await verifyPassword('StrongPass123', legacy.salt, legacy.hash)).toBe(true);
  });

  it('validates password strength rules', () => {
    expect(() => validatePasswordStrength('short1A')).toThrow();
    expect(() => validatePasswordStrength('alllowercase123')).toThrow();
    expect(() => validatePasswordStrength('ALLUPPERCASE123')).toThrow();
    expect(() => validatePasswordStrength('NoDigitsHere')).toThrow();
    expect(() => validatePasswordStrength('ValidPass123')).not.toThrow();
  });

  it('normalizes email, username, and phone securely', () => {
    expect(normalizeEmail('  User@Example.COM ')).toBe('user@example.com');
    expect(normalizeUsername(' User Name! ')).toBe('username');
    expect(normalizePhone('+91 98765-43210')).toBe('+919876543210');
    expect(() => normalizePhone('12345')).toThrow();
  });

  it('generates 6-digit OTPs and constant-time equality checks', () => {
    const otp = generateSixDigitOtp();
    expect(otp).toMatch(/^\d{6}$/);
    expect(constantTimeEqual('abcdef', 'abcdef')).toBe(true);
    expect(constantTimeEqual('abcdef', 'abcdeg')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });

  it('generates and verifies RFC 6238 TOTP codes and recovery codes', async () => {
    const secret = generateBase32Secret(20);
    expect(secret.length).toBeGreaterThanOrEqual(32);
    const now = 1766619000000;
    const code = await generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(await verifyTotpCode(secret, code, now)).toBe(true);
    expect(await verifyTotpCode(secret, '000000', now)).toBe(false);

    const recovery = generateRecoveryCodes(6);
    expect(recovery).toHaveLength(6);
    expect(new Set(recovery).size).toBe(6);
    expect(recovery[0]).toMatch(/^[A-F0-9]{4}-[A-F0-9]{4}$/);
  });

  it('enforces RBAC permission assertions across the 3 active roles', () => {
    expect(() => assertHasPermission({ role: 'admin', permissions: ['*'] }, 'anything')).not.toThrow();
    expect(() => assertHasPermission({ role: 'admin', permissions: ['admin:ops'] }, 'staff:manage')).not.toThrow();
    expect(() => assertHasPermission({ role: 'student', permissions: ['student:self'] }, 'admin:ops')).toThrow(/Forbidden/);
    expect(() => assertHasPermission({ role: 'host', permissions: ['host:checkin'] }, 'payments:verify')).toThrow(/Forbidden/);
  });

  it('blocks dev seeding in production or without explicit ALLOW_DEV_SEED=true', () => {
    delete process.env.ALLOW_DEV_SEED;
    delete process.env.APP_ENV;
    expect(isDevSeedAllowed()).toBe(false);

    process.env.ALLOW_DEV_SEED = 'true';
    process.env.APP_ENV = 'production';
    expect(isDevSeedAllowed()).toBe(false);

    process.env.APP_ENV = 'development';
    expect(isDevSeedAllowed()).toBe(true);
  });
});

