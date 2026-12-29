import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { formatLifetimeId, getIstYear } from '../backend/convex/lib/security';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

describe('Dynamic IST Year with Continuous Lifetime ID Sequences', () => {
  it('detects IST year boundary precisely (Jan 1 00:00:00 IST = Dec 31 18:30:00 UTC)', () => {
    const dec31LateIst = Date.UTC(2026, 11, 31, 18, 29, 59); // 2026-12-31 23:59:59 IST
    const jan01StartIst = Date.UTC(2026, 11, 31, 18, 30, 0); // 2027-01-01 00:00:00 IST
    const dec31NextYear = Date.UTC(2027, 11, 31, 18, 29, 59); // 2027-12-31 23:59:59 IST
    const jan01_2028Ist = Date.UTC(2027, 11, 31, 18, 30, 0); // 2028-01-01 00:00:00 IST

    expect(getIstYear(dec31LateIst)).toBe(2026);
    expect(getIstYear(jan01StartIst)).toBe(2027);
    expect(getIstYear(dec31NextYear)).toBe(2027);
    expect(getIstYear(jan01_2028Ist)).toBe(2028);
  });

  it('continues sequences across year boundaries with no annual reset', () => {
    // Dec 31, 2026 -> 15
    expect(formatLifetimeId('S', 2026, 15)).toBe('HC-S2026-15');
    expect(formatLifetimeId('R', 2026, 15)).toBe('HC-R2026-15');
    expect(formatLifetimeId('T', 2026, 15)).toBe('HC-T2026-15');

    // Jan 1, 2027 -> 16 (NOT 01)
    expect(formatLifetimeId('S', 2027, 16)).toBe('HC-S2027-16');
    expect(formatLifetimeId('R', 2027, 16)).toBe('HC-R2027-16');
    expect(formatLifetimeId('T', 2027, 16)).toBe('HC-T2027-16');

    // 2027 -> 2028 transition
    expect(formatLifetimeId('R', 2027, 250)).toBe('HC-R2027-250');
    expect(formatLifetimeId('R', 2028, 251)).toBe('HC-R2028-251');
  });

  it('pads to minimum 2 digits and grows without truncation', () => {
    expect(formatLifetimeId('S', 2026, 1)).toBe('HC-S2026-01');
    expect(formatLifetimeId('S', 2026, 9)).toBe('HC-S2026-09');
    expect(formatLifetimeId('S', 2026, 99)).toBe('HC-S2026-99');
    expect(formatLifetimeId('S', 2026, 100)).toBe('HC-S2026-100');
    expect(formatLifetimeId('S', 2026, 1000)).toBe('HC-S2026-1000');
    expect(formatLifetimeId('S', 2026, 10000)).toBe('HC-S2026-10000');
  });

  it('uses global lifetime counters (never per-year keys) for S, R, and T', () => {
    const sec = read('backend/convex/lib/security.ts');
    expect(sec).toContain("S: 'lifetime_student'");
    expect(sec).toContain("R: 'lifetime_registration'");
    expect(sec).toContain("T: 'lifetime_ticket'");
    expect(sec).not.toContain('student_id_${istYear}');

    const reg = read('backend/convex/registrations.ts');
    expect(reg).toContain("nextLifetimeCode(ctx, 'R', now)");
    expect(reg).toContain("nextLifetimeCode(ctx, 'T', now)");
  });
});

