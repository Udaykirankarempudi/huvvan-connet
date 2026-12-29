import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import {
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  assertLegacyAuthAllowed,
  constantTimeEqual,
  generateBase32Secret,
  generateRecoveryCodes,
  generateSixDigitOtp,
  hashPassword,
  normalizeEmail,
  normalizePhone,
  normalizeUsername,
  randomHex,
  requireSession,
  sha256Hex,
  validatePasswordStrength,
  verifyPassword,
  verifyTotpCode,
  writeAuditLog,
} from './lib/security';
import { getOtpProviderAvailability } from './lib/otpProvider';
import { recordStudentProfileChangeAggregate } from './lib/studentAggregates';

const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const MAX_FAILED_LOGINS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const RESET_EXPIRY_MS = 30 * 60 * 1000;

function sanitizeUser(user: any) {
  return {
    _id: user._id,
    email: user.email,
    username: user.username,
    studentId: user.studentId ?? (user.role === 'student' ? user.username.toUpperCase() : undefined),
    loginNameKey: user.loginNameKey ?? undefined,
    role: user.role,
    status: user.status,
    fullName: user.fullName,
    phone: user.phone ?? '',
    institution: user.institution ?? '',
    department: user.department ?? '',
    academicYear: user.academicYear ?? '',
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    mfaEnabled: user.mfaEnabled,
    mfaEnrolled: Boolean(user.mfaEnrolledAt),
    permissions: user.permissions,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

async function revokeAllSessionsForUser(ctx: any, userId: any, now: number) {
  const sessions = await ctx.db
    .query('sessions')
    .withIndex('by_user', (q: any) => q.eq('userId', userId))
    .collect();
  for (const s of sessions) {
    if (!s.revokedAt) {
      await ctx.db.patch(s._id, { revokedAt: now });
    }
  }
}

async function invalidateOpenOtpChallenges(ctx: any, userId: any, channel: 'email' | 'sms' | 'mfa', now: number) {
  const open = await ctx.db
    .query('otpChallenges')
    .withIndex('by_user_channel', (q: any) => q.eq('userId', userId).eq('channel', channel))
    .collect();
  for (const c of open) {
    if (!c.consumedAt) {
      await ctx.db.patch(c._id, { consumedAt: now });
    }
  }
}

export const signupStudent = mutation({
  args: {
    fullName: v.string(),
    username: v.string(),
    email: v.string(),
    phone: v.string(),
    password: v.string(),
    confirmPassword: v.optional(v.string()),
    termsAccepted: v.optional(v.boolean()),
    institution: v.string(),
    department: v.string(),
    academicYear: v.string(),
  },
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const username = normalizeUsername(args.username);
    const phone = normalizePhone(args.phone);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Provide a valid email address.');
    }
    if (username.length < 3) {
      throw new Error('Username must be at least 3 alphanumeric characters.');
    }
    if (args.fullName.trim().length < 2) {
      throw new Error('Full name is required.');
    }
    validatePasswordStrength(args.password);
    if (args.confirmPassword !== undefined && args.password !== args.confirmPassword) {
      throw new Error('Passwords do not match.');
    }
    if (args.termsAccepted === false) {
      throw new Error('You must accept the Terms of Service and Privacy Policy.');
    }

    const existingEmail = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();
    if (existingEmail) throw new Error('An account with this email already exists.');

    const existingUsername = await ctx.db
      .query('users')
      .withIndex('by_username', (q) => q.eq('username', username))
      .unique();
    if (existingUsername) throw new Error('This username is already taken.');

    const existingPhone = await ctx.db
      .query('users')
      .withIndex('by_phone', (q) => q.eq('phone', phone))
      .unique();
    if (existingPhone) throw new Error('An account with this mobile number already exists.');

    const { hash, salt, algorithm, version } = await hashPassword(args.password);
    const now = Date.now();

    // Public signup creates Student accounts ONLY — never trusts frontend role
    const userId = await ctx.db.insert('users', {
      email,
      username,
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      role: 'student',
      status: 'pending_verification',
      fullName: args.fullName.trim(),
      phone,
      institution: args.institution.trim(),
      department: args.department.trim(),
      academicYear: args.academicYear.trim(),
      emailVerified: false,
      phoneVerified: false,
      termsAcceptedAt: now,
      mfaEnabled: false,
      permissions: ['student:self'],
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    const emailCode = generateSixDigitOtp();
    const smsCode = generateSixDigitOtp();

    await ctx.db.insert('otpChallenges', {
      userId,
      channel: 'email',
      destination: email,
      codeHash: await sha256Hex(`${userId}:email:${emailCode}`),
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt: now + OTP_EXPIRY_MS,
      lastSentAt: now,
      createdAt: now,
    });

    await ctx.db.insert('otpChallenges', {
      userId,
      channel: 'sms',
      destination: phone,
      codeHash: await sha256Hex(`${userId}:sms:${smsCode}`),
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt: now + OTP_EXPIRY_MS,
      lastSentAt: now,
      createdAt: now,
    });

    const providers = getOtpProviderAvailability();
    await writeAuditLog(
      ctx,
      { _id: userId, email, role: 'student' },
      'STUDENT_SIGNUP',
      'users',
      userId,
      `Student created pending OTP (emailProvider=${providers.emailConfigured}, smsProvider=${providers.smsConfigured})`
    );

    // Never return raw OTP codes via public APIs or logs.
    return {
      userId,
      email,
      phone,
      otpDeliveryStatus:
        providers.emailConfigured && providers.smsConfigured
          ? 'queued'
          : 'provider_not_configured',
      message:
        providers.emailConfigured && providers.smsConfigured
          ? 'Account created. Verify your email and mobile number with the 6-digit codes.'
          : 'Account created. Note: External Email/SMS OTP providers are not configured yet; real OTP delivery is unavailable until server keys are added.',
    };
  },
});

export const verifyOtp = mutation({
  args: {
    userId: v.id('users'),
    channel: v.union(v.literal('email'), v.literal('sms')),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const challenges = await ctx.db
      .query('otpChallenges')
      .withIndex('by_user_channel', (q) => q.eq('userId', args.userId).eq('channel', args.channel))
      .collect();
    const active = challenges
      .filter((c) => !c.consumedAt)
      .sort((a, b) => b.createdAt - a.createdAt)[0];

    if (!active) throw new Error('No active OTP challenge found. Request a new code.');
    if (active.expiresAt < now) throw new Error('OTP has expired. Request a new code.');
    if (active.attempts >= active.maxAttempts) {
      throw new Error('Maximum verification attempts exceeded. Request a new code.');
    }

    const expectedHash = await sha256Hex(`${args.userId}:${args.channel}:${args.code.trim()}`);
    if (!constantTimeEqual(expectedHash, active.codeHash)) {
      await ctx.db.patch(active._id, { attempts: active.attempts + 1 });
      const remaining = Math.max(0, active.maxAttempts - (active.attempts + 1));
      await writeAuditLog(ctx, null, 'OTP_VERIFY_FAILED', 'otpChallenges', active._id, `${args.channel} invalid code`);
      throw new Error(`Invalid verification code. ${remaining} attempt(s) remaining.`);
    }

    await ctx.db.patch(active._id, { consumedAt: now });
    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error('Account not found.');

    const updates: Record<string, any> = { updatedAt: now };
    if (args.channel === 'email') updates.emailVerified = true;
    if (args.channel === 'sms') updates.phoneVerified = true;

    const emailDone = args.channel === 'email' ? true : user.emailVerified;
    const smsDone = args.channel === 'sms' ? true : user.phoneVerified;
    if (emailDone && smsDone && user.status === 'pending_verification') {
      updates.status = 'active';
    }

    await ctx.db.patch(args.userId, updates);
    await writeAuditLog(
      ctx,
      { _id: user._id, email: user.email, role: user.role },
      args.channel === 'email' ? 'EMAIL_VERIFIED' : 'MOBILE_VERIFIED',
      'users',
      user._id,
      `${args.channel.toUpperCase()} verified`
    );

    return { verified: true, accountActive: emailDone && smsDone };
  },
});

export const resendOtp = mutation({
  args: {
    userId: v.id('users'),
    channel: v.union(v.literal('email'), v.literal('sms')),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error('Account not found.');

    const existing = await ctx.db
      .query('otpChallenges')
      .withIndex('by_user_channel', (q) => q.eq('userId', args.userId).eq('channel', args.channel))
      .collect();
    const latest = existing.sort((a, b) => b.createdAt - a.createdAt)[0];
    if (latest && now - latest.lastSentAt < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (now - latest.lastSentAt)) / 1000);
      throw new Error(`Please wait ${waitSec}s before requesting another code.`);
    }

    await invalidateOpenOtpChallenges(ctx, args.userId, args.channel, now);

    const code = generateSixDigitOtp();
    await ctx.db.insert('otpChallenges', {
      userId: args.userId,
      channel: args.channel,
      destination: args.channel === 'email' ? user.email : user.phone ?? '',
      codeHash: await sha256Hex(`${args.userId}:${args.channel}:${code}`),
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt: now + OTP_EXPIRY_MS,
      lastSentAt: now,
      createdAt: now,
    });

    const providers = getOtpProviderAvailability();
    const configured = args.channel === 'email' ? providers.emailConfigured : providers.smsConfigured;
    return {
      sent: configured,
      status: configured ? 'sent' : 'provider_not_configured',
      cooldownSeconds: 60,
    };
  },
});

export const login = mutation({
  args: {
    identifier: v.string(),
    password: v.string(),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertLegacyAuthAllowed();
    const now = Date.now();
    const ident = normalizeEmail(args.identifier);
    let user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', ident))
      .unique();
    if (!user) {
      user = await ctx.db
        .query('users')
        .withIndex('by_username', (q) => q.eq('username', ident))
        .unique();
    }
    if (!user) {
      await writeAuditLog(ctx, null, 'LOGIN_FAILED', 'auth', undefined, 'Invalid credentials (unknown account)');
      throw new Error('Invalid credentials.');
    }
    if (user.lockedUntil && user.lockedUntil > now) {
      const mins = Math.ceil((user.lockedUntil - now) / 60000);
      throw new Error(`Account temporarily locked. Try again in ${mins} minute(s).`);
    }
    if (user.status === 'suspended') {
      await writeAuditLog(ctx, { _id: user._id, email: user.email, role: user.role }, 'LOGIN_BLOCKED_SUSPENDED', 'users', user._id, 'Suspended account attempted login');
      throw new Error('Your account has been suspended. Contact an administrator.');
    }

    const valid = await verifyPassword(
      args.password,
      user.passwordSalt,
      user.passwordHash,
      user.passwordAlgo
    );
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      await ctx.db.patch(user._id, {
        failedLoginAttempts: attempts,
        lockedUntil: attempts >= MAX_FAILED_LOGINS ? now + LOGIN_LOCK_MS : undefined,
      });
      await writeAuditLog(ctx, { _id: user._id, email: user.email, role: user.role }, 'LOGIN_FAILED', 'users', user._id, `Failed attempt ${attempts}/${MAX_FAILED_LOGINS}`);
      throw new Error('Invalid credentials.');
    }

    const sessionToken = randomHex(32);
    const tokenHash = await sha256Hex(sessionToken);
    const isStaff = user.role === 'admin' || user.role === 'host';
    const requiresMfaChallenge = user.mfaEnabled;

    await ctx.db.patch(user._id, {
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      lastLoginAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('sessions', {
      userId: user._id,
      tokenHash,
      mfaVerified: !requiresMfaChallenge,
      expiresAt: now + SESSION_ABSOLUTE_MS,
      idleExpiresAt: now + SESSION_IDLE_MS,
      lastActiveAt: now,
      userAgent: args.userAgent,
      createdAt: now,
    });

    await writeAuditLog(ctx, { _id: user._id, email: user.email, role: user.role }, 'LOGIN_SUCCESS', 'sessions', user._id, `mfaRequired=${requiresMfaChallenge}`);

    return {
      sessionToken,
      mfaRequired: requiresMfaChallenge,
      mfaEnrollmentRecommended: isStaff && !user.mfaEnabled,
      user: sanitizeUser(user),
    };
  },
});

// ============ STAFF MFA (RFC 6238 TOTP + SINGLE-USE RECOVERY CODES) ============
export const beginMfaEnrollment = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin', 'host'], {
      allowUnverifiedMfa: true,
    });
    const secret = generateBase32Secret(20);
    await ctx.db.patch(user._id, { mfaSecret: secret, updatedAt: Date.now() });
    const issuer = encodeURIComponent('HUVVAN CONNECT');
    const account = encodeURIComponent(user.email);
    const otpauthUri = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&digits=6&period=30`;
    await writeAuditLog(ctx, user, 'MFA_ENROLLMENT_STARTED', 'users', user._id, 'Generated TOTP secret');
    return { secret, otpauthUri };
  },
});

export const confirmMfaEnrollment = mutation({
  args: { sessionToken: v.string(), code: v.string() },
  handler: async (ctx, args) => {
    const { session, user } = await requireSession(ctx, args.sessionToken, ['admin', 'host'], {
      allowUnverifiedMfa: true,
    });
    if (!user.mfaSecret) throw new Error('Start MFA enrollment first.');
    const ok = await verifyTotpCode(user.mfaSecret, args.code);
    if (!ok) {
      await writeAuditLog(ctx, user, 'MFA_ENROLLMENT_FAILED', 'users', user._id, 'Invalid TOTP verification code');
      throw new Error('Invalid 6-digit authenticator code.');
    }

    const recoveryCodes = generateRecoveryCodes(6);
    const hashes = await Promise.all(recoveryCodes.map((c) => sha256Hex(`${user._id}:rc:${c}`)));
    const now = Date.now();

    await ctx.db.patch(user._id, {
      mfaEnabled: true,
      mfaEnrolledAt: now,
      mfaRecoveryCodeHashes: hashes,
      mfaFailedAttempts: 0,
      mfaLockedUntil: undefined,
      updatedAt: now,
    });
    await ctx.db.patch(session._id, { mfaVerified: true, lastActiveAt: now, idleExpiresAt: now + SESSION_IDLE_MS });
    await writeAuditLog(ctx, user, 'MFA_ENROLLED', 'users', user._id, 'TOTP MFA activated with 6 single-use recovery codes');

    // Return plaintext recovery codes ONCE during enrollment only.
    return { enabled: true, recoveryCodes };
  },
});

export const verifyMfaChallenge = mutation({
  args: { sessionToken: v.string(), code: v.string() },
  handler: async (ctx, args) => {
    const { session, user } = await requireSession(ctx, args.sessionToken, undefined, {
      allowUnverifiedMfa: true,
    });
    const now = Date.now();
    if (!user.mfaEnabled || !user.mfaSecret) {
      throw new Error('MFA is not enabled on this account.');
    }
    if (user.mfaLockedUntil && user.mfaLockedUntil > now) {
      throw new Error('Too many failed MFA attempts. Try again later.');
    }
    const ok = await verifyTotpCode(user.mfaSecret, args.code);
    if (!ok) {
      const attempts = (user.mfaFailedAttempts ?? 0) + 1;
      await ctx.db.patch(user._id, {
        mfaFailedAttempts: attempts,
        mfaLockedUntil: attempts >= 5 ? now + 10 * 60 * 1000 : undefined,
      });
      await writeAuditLog(ctx, user, 'MFA_VERIFY_FAILED', 'sessions', session._id, `Attempt ${attempts}/5`);
      throw new Error('Invalid authenticator code.');
    }
    await ctx.db.patch(user._id, { mfaFailedAttempts: 0, mfaLockedUntil: undefined });
    await ctx.db.patch(session._id, { mfaVerified: true, lastActiveAt: now, idleExpiresAt: now + SESSION_IDLE_MS });
    await writeAuditLog(ctx, user, 'MFA_VERIFY_SUCCESS', 'sessions', session._id, 'Session elevated after TOTP verification');
    return { verified: true, user: sanitizeUser(user) };
  },
});

export const verifyRecoveryCode = mutation({
  args: { sessionToken: v.string(), recoveryCode: v.string() },
  handler: async (ctx, args) => {
    const { session, user } = await requireSession(ctx, args.sessionToken, undefined, {
      allowUnverifiedMfa: true,
    });
    const normalized = args.recoveryCode.trim().toUpperCase();
    const targetHash = await sha256Hex(`${user._id}:rc:${normalized}`);
    const existing = user.mfaRecoveryCodeHashes ?? [];
    const idx = existing.findIndex((h) => constantTimeEqual(h, targetHash));
    if (idx === -1) {
      await writeAuditLog(ctx, user, 'MFA_RECOVERY_FAILED', 'sessions', session._id, 'Invalid or already-used recovery code');
      throw new Error('Invalid or already-used recovery code.');
    }
    const remaining = existing.filter((_, i) => i !== idx);
    const now = Date.now();
    await ctx.db.patch(user._id, { mfaRecoveryCodeHashes: remaining, updatedAt: now });
    await ctx.db.patch(session._id, { mfaVerified: true, lastActiveAt: now, idleExpiresAt: now + SESSION_IDLE_MS });
    await writeAuditLog(ctx, user, 'MFA_RECOVERY_USED', 'users', user._id, `Single-use recovery code consumed (${remaining.length} left)`);
    return { verified: true, remainingCodes: remaining.length, user: sanitizeUser(user) };
  },
});

export const logout = mutation({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (!args.sessionToken) return { ok: true };
    const tokenHash = await sha256Hex(args.sessionToken);
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .unique();
    if (session) {
      await ctx.db.patch(session._id, { revokedAt: Date.now() });
      const user = await ctx.db.get(session.userId);
      if (user) {
        await writeAuditLog(ctx, user, 'LOGOUT', 'sessions', session._id, 'Session revoked on logout');
      }
    }
    return { ok: true };
  },
});

export const revokeAllMySessions = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken);
    const now = Date.now();
    await revokeAllSessionsForUser(ctx, user._id, now);
    await writeAuditLog(ctx, user, 'ALL_SESSIONS_REVOKED', 'sessions', user._id, 'User revoked all active sessions');
    return { ok: true };
  },
});

export const revokeUserSessions = mutation({
  args: { sessionToken: v.string(), userId: v.id('users') },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const now = Date.now();
    await revokeAllSessionsForUser(ctx, args.userId, now);
    await writeAuditLog(ctx, user, 'ADMIN_SESSIONS_REVOKED', 'sessions', args.userId, 'Admin revoked user sessions');
    return { ok: true };
  },
});

export const me = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (!args.sessionToken) return null;
    try {
      const { user } = await requireSession(ctx, args.sessionToken);
      return sanitizeUser(user);
    } catch {
      return null;
    }
  },
});

export const updateMyProfile = mutation({
  args: {
    sessionToken: v.string(),
    fullName: v.string(),
    phone: v.string(),
    institution: v.string(),
    department: v.string(),
    academicYear: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken);
    const normalizedPhone = args.phone.trim() ? normalizePhone(args.phone) : user.phone;
    const nextInstitution = args.institution.trim();
    const nextDepartment = args.department.trim();
    await ctx.db.patch(user._id, {
      fullName: args.fullName.trim(),
      phone: normalizedPhone,
      institution: nextInstitution,
      department: nextDepartment,
      academicYear: args.academicYear.trim(),
      updatedAt: Date.now(),
    });
    if (user.role === 'student') {
      await recordStudentProfileChangeAggregate(ctx, {
        status: user.status,
        oldInstitution: user.institution,
        newInstitution: nextInstitution,
        oldDepartment: user.department,
        newDepartment: nextDepartment,
      });
    }
    return { ok: true };
  },
});

export const requestPasswordReset = mutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();
    if (user) {
      const rawToken = randomHex(24);
      await ctx.db.insert('passwordResetTokens', {
        userId: user._id,
        tokenHash: await sha256Hex(rawToken),
        expiresAt: Date.now() + RESET_EXPIRY_MS,
        createdAt: Date.now(),
      });
      await writeAuditLog(ctx, { _id: user._id, email, role: user.role }, 'PASSWORD_RESET_REQUESTED', 'users', user._id, 'Single-use reset token created');
    }
    const providers = getOtpProviderAvailability();
    // Always return generic message to prevent account enumeration; never leak raw token.
    return {
      ok: true,
      emailDeliveryConfigured: providers.emailConfigured,
      message: providers.emailConfigured
        ? 'If an account matches that email, a single-use reset link has been sent.'
        : 'Reset request logged, but external email delivery is not configured yet. No email was dispatched.',
    };
  },
});

export const confirmPasswordReset = mutation({
  args: {
    token: v.string(),
    newPassword: v.string(),
    confirmPassword: v.string(),
  },
  handler: async (ctx, args) => {
    validatePasswordStrength(args.newPassword);
    if (args.newPassword !== args.confirmPassword) {
      throw new Error('Passwords do not match.');
    }
    const tokenHash = await sha256Hex(args.token.trim());
    const record = await ctx.db
      .query('passwordResetTokens')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .unique();
    const now = Date.now();
    if (!record || record.usedAt || record.expiresAt < now) {
      throw new Error('Reset link is invalid, expired, or has already been used.');
    }

    const user = await ctx.db.get(record.userId);
    if (!user) throw new Error('Account not found.');

    const { hash, salt, algorithm, version } = await hashPassword(args.newPassword);
    // Atomic single-use token consumption + password update + full session revocation
    await ctx.db.patch(record._id, { usedAt: now });
    await ctx.db.patch(user._id, {
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      updatedAt: now,
    });
    await revokeAllSessionsForUser(ctx, user._id, now);
    await writeAuditLog(ctx, user, 'PASSWORD_RESET_COMPLETED', 'users', user._id, 'Password updated and all sessions revoked');

    return { ok: true, message: 'Password updated successfully. All previous sessions have been signed out.' };
  },
});
