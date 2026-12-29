import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

describe('Authenticated Payment Screenshot Proxy & Session Cookie Endpoints', () => {
  it('http.ts rejects session tokens in URLs and enforces private no-store headers', () => {
    const src = read('backend/convex/http.ts');
    expect(src).toContain("path: '/api/payments/proof'");
    expect(src).toContain("url.searchParams.has('sessionToken') || url.searchParams.has('token')");
    expect(src).toContain("status: 400");
    expect(src).toContain("'Cache-Control': 'private, no-store, no-cache, must-revalidate'");
    expect(src).toContain("'X-Content-Type-Options': 'nosniff'");
    expect(src).toContain("'X-Frame-Options': 'DENY'");
    expect(src).toContain('internal.payments.authorizePaymentProofAccess');
    expect(src).toContain('ctx.storage.get(auth.storageId)');
    expect(src).not.toContain('Response.redirect');
  });

  it('http.ts provides HttpOnly SameSite=Lax session cookie and CSRF endpoints', () => {
    const src = read('backend/convex/http.ts');
    expect(src).toContain("path: '/api/auth/session-cookie'");
    expect(src).toContain("path: '/api/auth/clear-cookie'");
    expect(src).toContain('HttpOnly; SameSite=Lax; Path=/');
    expect(src).toContain('hc_csrf=');
  });

  it('payments.ts enforces Admin or owning Student only and stops returning raw storage URLs', () => {
    const src = read('backend/convex/payments.ts');
    expect(src).toContain('export const authorizePaymentProofAccess = internalQuery(');
    expect(src).toContain("user.role === 'admin'");
    expect(src).toContain("user.role === 'student' && payment.userId === user._id");
    expect(src).toContain('proofUrl: null');
    expect(src).toContain('proofEndpoint:');
  });

  it('AdminDashboard renders payment proofs through AuthenticatedPaymentProof', () => {
    const src = read('frontend/src/pages/AdminDashboard.tsx');
    expect(src).toContain('AuthenticatedPaymentProof');
    expect(src).not.toContain('src={previewProofPayment.proofUrl}');
  });
});

