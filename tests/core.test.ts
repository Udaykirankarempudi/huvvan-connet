import { describe, expect, it } from 'vitest';
import { csvEscape, formatCurrencyINR } from '../frontend/src/lib/format';
import { getRoleDestination, getRoleLabel } from '../frontend/src/lib/session';

describe('HUVVAN CONNECT core helpers', () => {
  it('maps all 3 active roles to the required multi-page destinations', () => {
    expect(getRoleDestination('student')).toBe('/student.html');
    expect(getRoleDestination('admin')).toBe('/admin.html');
    expect(getRoleDestination('host')).toBe('/host.html');
  });

  it('formats role labels accurately', () => {
    expect(getRoleLabel('student')).toBe('Student');
    expect(getRoleLabel('admin')).toBe('Admin');
    expect(getRoleLabel('host')).toBe('Host');
  });

  it('mitigates CSV formula injection and escapes quotes/commas', () => {
    expect(csvEscape('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvEscape('+1234')).toBe("'+1234");
    expect(csvEscape('hello, "world"')).toBe('"hello, ""world"""');
    expect(csvEscape('normal')).toBe('normal');
  });

  it('formats INR currency consistently', () => {
    expect(formatCurrencyINR(299)).toContain('299');
    expect(formatCurrencyINR(0)).toContain('0');
  });
});

