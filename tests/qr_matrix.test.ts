import { describe, expect, it } from 'vitest';
import QRCode from 'qrcode';
import { deriveOpaqueTicketToken } from '../backend/convex/lib/security';

describe('QR Ticket Matrix & Opaque Payload Integrity', () => {
  it('encodes an opaque HMAC-SHA256 entry token into a valid scannable QR matrix without PII', async () => {
    process.env.CONVEX_TICKET_HMAC_SECRET = 'stage9-test-secret-key-at-least-32-bytes';
    const { token } = await deriveOpaqueTicketToken('HC-TKT-2026-9001', 'nonce-stage9', 1);

    expect(token.startsWith('HCT1.')).toBe(true);
    expect(token).not.toContain('HC-TKT');
    expect(token).not.toContain('@');

    const qr = QRCode.create(token, { errorCorrectionLevel: 'M' });
    expect(qr.modules.size).toBeGreaterThanOrEqual(21);
    const dataUrl = await QRCode.toDataURL(token, { margin: 4, width: 256, errorCorrectionLevel: 'M' });
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);

    delete process.env.CONVEX_TICKET_HMAC_SECRET;
  });
});

