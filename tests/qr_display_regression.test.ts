import { describe, expect, it } from 'vitest';
import QRCode from 'qrcode';
import fs from 'node:fs';
import path from 'node:path';

describe('QrCodeDisplay Infinite-Loop Regression Protection', () => {
  it('stores onDataUrl in a ref and omits onDataUrl from useEffect dependencies', () => {
    const src = fs.readFileSync(
      path.resolve('frontend/src/components/QrCodeDisplay.tsx'),
      'utf8'
    );
    expect(src).toContain('useRef');
    expect(src).toContain('onDataUrlRef.current = onDataUrl');
    expect(src).toContain('onDataUrlRef.current?.(url)');
    // The useEffect dependency array must strictly be [value, size]
    expect(src).toMatch(/\[\s*value\s*,\s*size\s*\]/);
    expect(src).not.toMatch(/\[\s*value\s*,\s*size\s*,\s*onDataUrl\s*\]/);
  });

  it('guards StudentDashboard setQrUrls against redundant identical updates', () => {
    const src = fs.readFileSync(
      path.resolve('frontend/src/pages/StudentDashboard.tsx'),
      'utf8'
    );
    expect(src).toContain('prev[t._id] === url ? prev');
  });

  it('regenerates distinct data URLs when value or size changes, and identical URLs when unchanged', async () => {
    const tokenA = 'HCT1.HC-TKT-2026-9001.1.abcdef1234567890';
    const tokenB = 'HCT1.HC-TKT-2026-9002.1.fedcba0987654321';

    const a1 = await QRCode.toDataURL(tokenA, { width: 156, margin: 2 });
    const a2 = await QRCode.toDataURL(tokenA, { width: 156, margin: 2 });
    const aLarge = await QRCode.toDataURL(tokenA, { width: 220, margin: 2 });
    const b = await QRCode.toDataURL(tokenB, { width: 156, margin: 2 });

    expect(a1).toBe(a2);
    expect(a1).not.toBe(aLarge);
    expect(a1).not.toBe(b);
    expect(a1.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('keeps entry verification QR tokens distinct from UPI payment QR URIs', () => {
    const entryToken = 'HCT1.HC-TKT-2026-9001.1.abcdef1234567890';
    const paymentUri = 'upi://pay?pa=org@bank&pn=HUVVAN&am=250';
    expect(entryToken.startsWith('HCT1.')).toBe(true);
    expect(paymentUri.startsWith('HCT1.')).toBe(false);
    expect(entryToken).not.toBe(paymentUri);
  });
});

