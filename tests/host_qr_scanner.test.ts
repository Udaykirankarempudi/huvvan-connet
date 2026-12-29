import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(process.cwd());
const qrScannerSrc = readFileSync(resolve(root, 'frontend/src/components/QrScanner.tsx'), 'utf8');
const hostDashboardSrc = readFileSync(resolve(root, 'frontend/src/pages/HostDashboard.tsx'), 'utf8');

describe('Host Live QR Camera Scanner', () => {
  it('replaces technical HMAC copy with clear Host instructions', () => {
    expect(hostDashboardSrc).not.toContain('Opaque HMAC-SHA256 tokens are verified atomically by Convex.');
    expect(hostDashboardSrc).toContain(
      "Scan the Student's digital ticket to verify entry and record attendance."
    );
  });

  it('uses new Ticket ID format in Manual Ticket Lookup while noting legacy support', () => {
    expect(hostDashboardSrc).toContain('HC-T2026-01');
    expect(hostDashboardSrc).toContain('HC-TKT-*');
  });

  it('renders enriched Student and ticket details plus Scan Next Ticket button', () => {
    for (const field of [
      'scanResult.studentName',
      'scanResult.studentId',
      'scanResult.institution',
      'scanResult.registrationCode',
      'scanResult.ticketCode',
      'scanResult.eventTitle',
      'scanResult.paymentStatus',
      'scanResult.checkedInAt',
    ]) {
      expect(hostDashboardSrc).toContain(field);
    }
    expect(hostDashboardSrc).toContain('Scan Next Ticket');
  });

  it('includes Start, Stop, Switch Camera, Upload QR Image, and lifecycle safety guards', () => {
    expect(qrScannerSrc).toContain('Start Camera');
    expect(qrScannerSrc).toContain('Stop Camera');
    expect(qrScannerSrc).toContain('Switch Camera');
    expect(qrScannerSrc).toContain('Upload QR Image');
    expect(qrScannerSrc).toContain('scanFile');
    expect(qrScannerSrc).toContain('startingRef');
    expect(qrScannerSrc).toContain('initializing');
    expect(qrScannerSrc).toContain("facingMode: 'environment'");
    expect(qrScannerSrc).toContain('processingRef');
    expect(qrScannerSrc).toContain('navigator.mediaDevices?.getUserMedia');
    expect(qrScannerSrc).toContain('image/png,image/jpeg,.png,.jpg,.jpeg');
    expect(qrScannerSrc).toContain(
      "No valid QR code found. Please upload a clear image of the Student's ticket."
    );
    expect(qrScannerSrc).toContain('NotAllowedError');
    expect(qrScannerSrc).toContain('NotFoundError');
    expect(qrScannerSrc).toContain('NotReadableError');
  });

  it('does not permanently disable QrScanner buttons on missing checkInStatus', () => {
    const attendanceSrc = readFileSync(resolve(root, 'backend/convex/attendance.ts'), 'utf8');
    expect(attendanceSrc).toContain('checkInStatus: checkInEval.state');
    expect(hostDashboardSrc).not.toContain('disabled={!isOnline || checkInBlocked}');
    expect(hostDashboardSrc).toContain('<QrScanner onScan={(txt) => void executeCheckIn(txt, \'qr_scan\')} disabled={!isOnline} processing={processing} />');
  });

  it('does not contain literal stray svg text in the Start Camera button', () => {
    expect(qrScannerSrc).not.toMatch(/>\s*svg\s*</i);
    expect(qrScannerSrc).toContain('<Camera className="h-4 w-4 shrink-0" aria-hidden="true" />');
  });
});

