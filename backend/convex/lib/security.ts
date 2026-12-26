import type { MutationCtx, QueryCtx } from '../_generated/server';
import type { Id } from '../_generated/dataModel';

export type Role = 'student' | 'admin' | 'host';

export const PASSWORD_ALGO_PBKDF2_V1 = 'pbkdf2-sha256:v1';
export const PASSWORD_ALGO_SCRYPT_V2 = 'scrypt:v2';

export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000; // 12 hours

// Pure Web Crypto SHA-256 helper (works in Convex V8 runtime without Node deps)
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digest));
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomHex(byteLength = 16): string {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

export function normalizePhone(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    throw new Error('Provide a valid mobile number (10 to 15 digits).');
  }
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

export function validatePasswordStrength(password: string): void {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    throw new Error('Password must include uppercase, lowercase, and at least one number.');
  }
}

// Legacy-compatible PBKDF2-SHA256 hashing (100k iterations, Web Crypto native)
// Paired with explicit `passwordAlgo` & `passwordVersion` metadata for scrypt migration.
export async function hashPassword(
  password: string,
  salt?: string
): Promise<{ hash: string; salt: string; algorithm: string; version: number }> {
  const actualSalt = salt ?? randomHex(16);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new TextEncoder().encode(`hc-v2:${actualSalt}`),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    hash: bytesToHex(new Uint8Array(bits)),
    salt: actualSalt,
    algorithm: PASSWORD_ALGO_PBKDF2_V1,
    version: 1,
  };
}

export async function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  const { hash } = await hashPassword(password, salt);
  return constantTimeEqual(hash, expectedHash);
}

export function generateSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

// Standard HMAC-SHA256 via Web Crypto
export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

/**
 * Strictly requires `CONVEX_TICKET_HMAC_SECRET`.
 * Fails closed when missing — NO hardcoded fallback secret is allowed.
 */
export function requireTicketHmacSecret(): string {
  const secret =
    typeof process !== 'undefined' ? process.env?.CONVEX_TICKET_HMAC_SECRET?.trim() : undefined;
  if (!secret || secret.length < 16) {
    throw new Error(
      'Server misconfiguration: CONVEX_TICKET_HMAC_SECRET is missing or shorter than 16 characters.'
    );
  }
  return secret;
}

export async function deriveOpaqueTicketToken(
  ticketCode: string,
  nonce: string,
  version: number
): Promise<{ token: string; tokenHash: string }> {
  const secret = requireTicketHmacSecret();
  const macHex = await hmacSha256Hex(secret, `${ticketCode}|${nonce}|v${version}`);
  const token = `HCT1.${macHex.slice(0, 40)}`;
  const tokenHash = await sha256Hex(token);
  return { token, tokenHash };
}

// ============ STANDARDS-BASED TOTP (RFC 6238) HELPERS ============
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export async function generateTotpCode(secretBase32: string, timestampMs = Date.now(), stepSec = 30): Promise<string> {
  const counter = Math.floor(timestampMs / 1000 / stepSec);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(4, counter >>> 0, false);

  const keyBytes = decodeBase32(secretBase32);
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', key, counterBuf));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(
  secretBase32: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1
): Promise<boolean> {
  const clean = code.trim();
  if (!/^\d{6}$/.test(clean)) return false;
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const candidate = await generateTotpCode(secretBase32, timestampMs + delta * 30_000);
    if (constantTimeEqual(candidate, clean)) return true;
  }
  return false;
}

export function generateRecoveryCodes(count = 6): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    codes.push(`${randomHex(2).toUpperCase()}-${randomHex(2).toUpperCase()}`);
  }
  return codes;
}

// ============ SEQUENCES & AUDIT LOGS ============
export async function nextSequenceCode(
  ctx: MutationCtx,
  name: 'registration' | 'ticket' | 'event' | 'student' | 'host_req' | 'admin_req',
  prefix: 'HC-REG' | 'HC-TKT' | 'HC-EVT' | 'HC-STU' | 'HC-HST' | 'HC-ADM'
): Promise<string> {
  const existing = await ctx.db
    .query('sequences')
    .withIndex('by_name', (q) => q.eq('name', name))
    .unique();
  const nextVal = (existing?.value ?? 1000) + 1;
  if (existing) {
    await ctx.db.patch(existing._id, { value: nextVal });
  } else {
    await ctx.db.insert('sequences', { name, value: nextVal });
  }
  const year = new Date().getUTCFullYear();
  return `${prefix}-${year}-${String(nextVal).padStart(4, '0')}`;
}

export async function writeAuditLog(
  ctx: MutationCtx,
  actor: { _id?: Id<'users'>; email: string; role: string } | null,
  action: string,
  entityType: string,
  entityId: string | undefined,
  details: string
): Promise<void> {
  await ctx.db.insert('auditLogs', {
    actorId: actor?._id,
    actorEmail: actor?.email ?? 'system',
    actorRole: actor?.role ?? 'system',
    action,
    entityType,
    entityId,
    details,
    createdAt: Date.now(),
  });
}

// ============ RBAC & SESSION AUTHORIZATION GUARDS ============
export async function requireSession(
  ctx: QueryCtx | MutationCtx,
  sessionToken: string | undefined,
  allowedRoles?: Role[],
  options?: { allowUnverifiedMfa?: boolean }
) {
  if (!sessionToken) {
    throw new Error('Authentication required. Please sign in.');
  }
  const tokenHash = await sha256Hex(sessionToken);
  const session = await ctx.db
    .query('sessions')
    .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
    .unique();
  const now = Date.now();
  if (!session || session.revokedAt || session.expiresAt < now) {
    throw new Error('Session expired or revoked. Please sign in again.');
  }
  if (session.idleExpiresAt && session.idleExpiresAt < now) {
    throw new Error('Session timed out due to inactivity. Please sign in again.');
  }
  const user = await ctx.db.get(session.userId);
  if (!user || user.status === 'suspended') {
    throw new Error('Account is inactive or suspended.');
  }
  if (user.status === 'pending_verification' || user.approvalStatus === 'pending') {
    throw new Error('Your account is awaiting administrator approval.');
  }
  if (user.approvalStatus === 'rejected') {
    throw new Error('Your account request has been rejected.');
  }
  if (!options?.allowUnverifiedMfa && user.mfaEnabled && !session.mfaVerified) {
    throw new Error('Multi-factor verification required.');
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new Error('Forbidden: You do not have permission for this action.');
  }
  return { session, user };
}

export async function requireVerifiedStudent(
  ctx: QueryCtx | MutationCtx,
  sessionToken: string | undefined
) {
  const result = await requireSession(ctx, sessionToken, ['student']);
  if (!result.user.emailVerified || !result.user.phoneVerified) {
    throw new Error('Please verify both your email and mobile number to continue.');
  }
  return result;
}

export function assertHasPermission(
  user: { role: Role; permissions: string[] },
  permission: string
): void {
  if (user.role === 'admin' || user.permissions.includes('*')) return;
  if (!user.permissions.includes(permission)) {
    throw new Error(`Forbidden: Missing required permission (${permission}).`);
  }
}

export function isDevSeedAllowed(): boolean {
  if (typeof process === 'undefined') return false;
  const env = process.env?.APP_ENV?.trim().toLowerCase();
  const isRecognizedDevEnv = env === 'development' || env === 'test';
  return isRecognizedDevEnv && process.env?.ALLOW_DEV_SEED === 'true';
}

/**
 * Centralized server-side policy controlling legacy Name/Password auth.
 * Fails closed when APP_ENV is missing, unrecognized, or production
 * unless ALLOW_LEGACY_AUTH='true' is explicitly set on the Convex server.
 */
export function isLegacyAuthAllowed(): boolean {
  if (typeof process === 'undefined') return false;
  const env = process.env?.APP_ENV?.trim().toLowerCase();
  const flag = process.env?.ALLOW_LEGACY_AUTH?.trim().toLowerCase();

  if (flag === 'false') return false;
  if (env === 'development' || env === 'test') return true;
  if (env === 'production') return flag === 'true';
  return false;
}

export function assertLegacyAuthAllowed(): void {
  if (!isLegacyAuthAllowed()) {
    throw new Error(
      'Legacy password authentication is disabled by server policy. Please sign in with Clerk Email OTP.'
    );
  }
}
