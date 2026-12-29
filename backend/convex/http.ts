import { httpRouter } from 'convex/server';
import { httpAction } from './_generated/server';
import { internal } from './_generated/api';
import { randomHex } from './lib/security';

const http = httpRouter();

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  Vary: 'Authorization, Cookie',
};

function getCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowedOrigin =
    origin &&
    (/^http:\/\/localhost:\d+$/.test(origin) ||
      /^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
      (typeof process !== 'undefined' &&
        process.env?.APP_ORIGIN &&
        origin === process.env.APP_ORIGIN))
      ? origin
      : '';

  if (!allowedOrigin) return {};
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-CSRF-Token',
  };
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

function extractSessionToken(request: Request): string | undefined {
  const authHeader = request.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return parseCookieHeader(request.headers.get('Cookie'), 'hc_session');
}

http.route({
  path: '/api/payments/proof',
  method: 'OPTIONS',
  handler: httpAction(async (_ctx, request) => {
    return new Response(null, { status: 204, headers: getCorsHeaders(request) });
  }),
});

/**
 * Authenticated payment screenshot proxy.
 * - Never exposes reusable raw storage URLs.
 * - Never redirects to public storage URLs.
 * - Never accepts session tokens in URL query parameters.
 * - Strictly enforces session validity, role, and ownership (Admin OR owning Student; Host rejected).
 */
http.route({
  path: '/api/payments/proof',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const cors = getCorsHeaders(request);
    const url = new URL(request.url);

    // Explicitly forbid passing session tokens in URLs
    if (url.searchParams.has('sessionToken') || url.searchParams.has('token')) {
      return new Response(
        JSON.stringify({ error: 'Session tokens are not permitted in URL query parameters.' }),
        {
          status: 400,
          headers: { ...PRIVATE_NO_STORE_HEADERS, ...cors, 'Content-Type': 'application/json' },
        }
      );
    }

    const paymentId = url.searchParams.get('paymentId')?.trim() ?? '';
    if (!paymentId) {
      return new Response(JSON.stringify({ error: 'Missing paymentId parameter.' }), {
        status: 400,
        headers: { ...PRIVATE_NO_STORE_HEADERS, ...cors, 'Content-Type': 'application/json' },
      });
    }

    const sessionToken = extractSessionToken(request);
    const auth = await ctx.runQuery(internal.payments.authorizePaymentProofAccess, {
      sessionToken,
      paymentId,
    });

    if (!auth.ok) {
      return new Response(JSON.stringify({ error: auth.error }), {
        status: auth.status,
        headers: { ...PRIVATE_NO_STORE_HEADERS, ...cors, 'Content-Type': 'application/json' },
      });
    }

    const blob = await ctx.storage.get(auth.storageId);
    if (!blob) {
      return new Response(JSON.stringify({ error: 'Payment proof file not found.' }), {
        status: 404,
        headers: { ...PRIVATE_NO_STORE_HEADERS, ...cors, 'Content-Type': 'application/json' },
      });
    }

    return new Response(blob, {
      status: 200,
      headers: {
        ...PRIVATE_NO_STORE_HEADERS,
        ...cors,
        'Content-Type': blob.type || 'image/png',
      },
    });
  }),
});

http.route({
  path: '/api/auth/session-cookie',
  method: 'OPTIONS',
  handler: httpAction(async (_ctx, request) => {
    return new Response(null, { status: 204, headers: getCorsHeaders(request) });
  }),
});

/**
 * Sets HttpOnly, SameSite=Lax (+ Secure in HTTPS production) session cookie
 * alongside a CSRF double-submit token cookie for same-origin deployments.
 */
http.route({
  path: '/api/auth/session-cookie',
  method: 'POST',
  handler: httpAction(async (_ctx, request) => {
    const cors = getCorsHeaders(request);
    const authHeader = request.headers.get('Authorization');
    const sessionToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!sessionToken || sessionToken.length < 32) {
      return new Response(JSON.stringify({ error: 'Valid Bearer session required.' }), {
        status: 401,
        headers: { ...PRIVATE_NO_STORE_HEADERS, ...cors, 'Content-Type': 'application/json' },
      });
    }

    const isHttps = request.url.startsWith('https://');
    const secureFlag = isHttps ? '; Secure' : '';
    const csrfToken = randomHex(24);
    const headers = new Headers({
      ...PRIVATE_NO_STORE_HEADERS,
      ...cors,
      'Content-Type': 'application/json',
    });
    headers.append(
      'Set-Cookie',
      `hc_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}${secureFlag}`
    );
    headers.append(
      'Set-Cookie',
      `hc_csrf=${encodeURIComponent(csrfToken)}; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}${secureFlag}`
    );

    return new Response(JSON.stringify({ ok: true, csrfToken }), { status: 200, headers });
  }),
});

http.route({
  path: '/api/auth/clear-cookie',
  method: 'POST',
  handler: httpAction(async (_ctx, request) => {
    const cors = getCorsHeaders(request);
    const isHttps = request.url.startsWith('https://');
    const secureFlag = isHttps ? '; Secure' : '';
    const headers = new Headers({
      ...PRIVATE_NO_STORE_HEADERS,
      ...cors,
      'Content-Type': 'application/json',
    });
    headers.append('Set-Cookie', `hc_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`);
    headers.append('Set-Cookie', `hc_csrf=; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }),
});

export default http;

