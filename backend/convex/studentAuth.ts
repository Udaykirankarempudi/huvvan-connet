import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import {
  PASSWORD_ALGO_PBKDF2_V2,
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  constantTimeEqual,
  generateRecoveryCodes,
  hashPassword,
  nextStudentId,
  randomHex,
  requireSession,
  sha256Hex,
  verifyPassword,
} from './lib/security';
import { recordStudentCreatedAggregate } from './lib/studentAggregates';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const SIGNUP_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const SIGNUP_MAX_PER_KEY = 10;
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_PER_KEY = 15;
const MAX_PASSWORD_LENGTH = 128;

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password1234',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'admin123',
  'admin@123',
  'welcome1',
  'welcome123',
  'letmein123',
  'abc12345',
  'iloveyou',
  'student123',
  'huvvan123',
]);

export function normalizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function normalizeLoginNameKey(raw: string): string {
  return normalizeDisplayName(raw).toLowerCase();
}

export function checkPasswordPolicy(password: string, confirmPassword?: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must not exceed ${MAX_PASSWORD_LENGTH} characters.`;
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return 'Passwords do not match.';
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return 'Please choose a stronger password.';
  }
  return null;
}

async function consumeRateLimit(
  ctx: any,
  key: string,
  maxAttempts: number,
  windowMs: number,
  now: number
): Promise<boolean> {
  const existing = await ctx.db
    .query('authRateLimits')
    .withIndex('by_key', (q: any) => q.eq('key', key))
    .unique();

  if (!existing) {
    await ctx.db.insert('authRateLimits', {
      key,
      count: 1,
      windowStart: now,
      updatedAt: now,
    });
    return true;
  }

  if (existing.blockedUntil && existing.blockedUntil > now) {
    return false;
  }

  if (now - existing.windowStart > windowMs) {
    await ctx.db.patch(existing._id, {
      count: 1,
      windowStart: now,
      blockedUntil: undefined,
      updatedAt: now,
    });
    return true;
  }

  const nextCount = existing.count + 1;
  await ctx.db.patch(existing._id, {
    count: nextCount,
    blockedUntil: nextCount > maxAttempts ? now + windowMs : undefined,
    updatedAt: now,
  });
  return nextCount <= maxAttempts;
}

function buildSuggestedLoginName(baseName: string): string {
  const cleaned = normalizeDisplayName(baseName);
  const rand = Math.floor(100 + Math.random() * 900);
  return `${cleaned} ${rand}`;
}

async function findStudentByLoginInput(ctx: any, rawName: string) {
  const key = normalizeLoginNameKey(rawName);
  if (!key) return null;

  // 1. Primary O(log n) indexed lookup on (role, loginNameKey)
  const byLoginKey = await ctx.db
    .query('users')
    .withIndex('by_role_login_key', (q: any) =>
      q.eq('role', 'student').eq('loginNameKey', key)
    )
    .unique();
  if (byLoginKey) return byLoginKey;

  // 2. Indexed lookup by permanent public Student ID (e.g. HC-STU-2026-1007)
  const upperCode = key.toUpperCase();
  const byStudentId = await ctx.db
    .query('users')
    .withIndex('by_student_id', (q: any) => q.eq('studentId', upperCode))
    .unique();
  if (byStudentId && byStudentId.role === 'student') return byStudentId;

  // 3. Indexed lookup by legacy username (for pre-migration Students)
  const byUsername = await ctx.db
    .query('users')
    .withIndex('by_username', (q: any) => q.eq('username', key))
    .unique();
  if (byUsername && byUsername.role === 'student') return byUsername;

  return null;
}

/**
 * Checks whether a login name is available for Student registration (O(log n)).
 * Returns a suggested variation if already taken without disclosing private details.
 */
export const checkStudentLoginNameAvailability = query({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const cleanName = normalizeDisplayName(args.name);
    if (cleanName.length < 2) {
      return { available: false, reason: 'Please enter at least 2 characters.' };
    }
    const key = normalizeLoginNameKey(cleanName);
    const existing = await ctx.db
      .query('users')
      .withIndex('by_role_login_key', (q) => q.eq('role', 'student').eq('loginNameKey', key))
      .unique();

    if (!existing) {
      return { available: true, loginName: cleanName };
    }

    // Generate up to 3 candidate suggestions and verify availability
    for (let i = 0; i < 3; i++) {
      const candidate = buildSuggestedLoginName(cleanName);
      const candidateKey = normalizeLoginNameKey(candidate);
      const clash = await ctx.db
        .query('users')
        .withIndex('by_role_login_key', (q) =>
          q.eq('role', 'student').eq('loginNameKey', candidateKey)
        )
        .unique();
      if (!clash) {
        return {
          available: false,
          suggestedName: candidate,
          reason: 'This login name is already taken. Try the suggested name below.',
        };
      }
    }

    return {
      available: false,
      suggestedName: `${cleanName} ${String(Date.now()).slice(-4)}`,
      reason: 'This login name is already taken. Please choose a different name.',
    };
  },
});

/**
 * Independent Student Signup (Name + Password + Confirm Password).
 * - No Clerk, no Email OTP, no Admin approval required.
 * - Immediately activates account (`status: 'active'`, `approvalStatus: 'approved'`).
 * - Generates permanent unique Student ID (`HC-STU-YYYY-NNNN`).
 * - Establishes a revocable hashed Convex session so the Student goes straight to /student.html.
 * - Does NOT falsely mark email or phone as verified.
 */
export const signupStudent = mutation({
  args: {
    name: v.string(),
    password: v.string(),
    confirmPassword: v.string(),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const cleanName = normalizeDisplayName(args.name);
    if (cleanName.length < 2 || cleanName.length > 100) {
      return {
        ok: false as const,
        code: 'INVALID_NAME' as const,
        message: 'Please enter your name (between 2 and 100 characters).',
      };
    }

    const pwError = checkPasswordPolicy(args.password, args.confirmPassword);
    if (pwError) {
      return {
        ok: false as const,
        code: 'WEAK_PASSWORD' as const,
        message: pwError,
      };
    }

    const now = Date.now();
    const loginKey = normalizeLoginNameKey(cleanName);

    // Rate limiting (independent of Clerk)
    const allowedByRate = await consumeRateLimit(
      ctx,
      `student_signup:${loginKey.slice(0, 24)}`,
      SIGNUP_MAX_PER_KEY,
      SIGNUP_RATE_WINDOW_MS,
      now
    );
    if (!allowedByRate) {
      return {
        ok: false as const,
        code: 'RATE_LIMITED' as const,
        message: 'Too many attempts. Please try again later.',
      };
    }

    // Concurrency-safe unique login-name check using indexed lookup
    const existing = await ctx.db
      .query('users')
      .withIndex('by_role_login_key', (q) => q.eq('role', 'student').eq('loginNameKey', loginKey))
      .unique();

    if (existing) {
      const suggestion = buildSuggestedLoginName(cleanName);
      return {
        ok: false as const,
        code: 'NAME_TAKEN' as const,
        suggestedName: suggestion,
        message: 'Please choose a different login name.',
      };
    }

    const studentId = await nextStudentId(ctx, now);
    const { hash, salt, algorithm, version } = await hashPassword(args.password);

    const userId = await ctx.db.insert('users', {
      email: `${studentId.toLowerCase()}@student.local.huvvanconnect`,
      username: studentId.toLowerCase(),
      studentId,
      loginNameKey: loginKey,
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      role: 'student',
      status: 'active',
      approvalStatus: 'approved',
      authProvider: 'legacy',
      fullName: cleanName,
      emailVerified: false,
      phoneVerified: false,
      mfaEnabled: false,
      permissions: ['student:self'],
      failedLoginAttempts: 0,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await recordStudentCreatedAggregate(ctx, {
      status: 'active',
      createdAt: now,
    });

    const rawToken = randomHex(32);
    const tokenHash = await sha256Hex(rawToken);
    await ctx.db.insert('sessions', {
      userId,
      tokenHash,
      mfaVerified: true,
      expiresAt: now + SESSION_ABSOLUTE_MS,
      idleExpiresAt: now + SESSION_IDLE_MS,
      lastActiveAt: now,
      userAgent: args.userAgent?.slice(0, 240),
      createdAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: userId,
      actorEmail: studentId,
      actorRole: 'student',
      action: 'STUDENT_SIGNUP_COMPLETED',
      entityType: 'users',
      entityId: userId,
      details: `New Student account created (${studentId}) with Name & Password authentication.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      sessionToken: rawToken,
      redirectTo: '/student.html',
      student: {
        _id: userId,
        studentId,
        fullName: cleanName,
        loginName: cleanName,
        role: 'student' as const,
        createdAt: now,
      },
    };
  },
});

/**
 * Independent Student Login (Name + Password).
 * - Uses O(log n) indexed lookup (never full-table scan).
 * - Generic error messages prevent account enumeration.
 * - Enforces failed-login lockout & rate limiting.
 */
export const loginStudent = mutation({
  args: {
    name: v.string(),
    password: v.string(),
    previousSessionToken: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const cleanName = normalizeDisplayName(args.name);
    if (!cleanName) {
      return { ok: false as const, message: 'Please enter your name.' };
    }
    if (!args.password) {
      return { ok: false as const, message: 'Please enter your password.' };
    }

    const now = Date.now();
    const loginKey = normalizeLoginNameKey(cleanName);

    const allowedByRate = await consumeRateLimit(
      ctx,
      `student_login:${loginKey.slice(0, 32)}`,
      LOGIN_MAX_PER_KEY,
      LOGIN_RATE_WINDOW_MS,
      now
    );
    if (!allowedByRate) {
      return {
        ok: false as const,
        message: 'Too many attempts. Please try again later.',
      };
    }

    const user = await findStudentByLoginInput(ctx, cleanName);
    if (!user || user.role !== 'student') {
      return { ok: false as const, message: 'Invalid name or password.' };
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      return {
        ok: false as const,
        message: 'Too many attempts. Please try again later.',
      };
    }

    const pwValid = await verifyPassword(
      args.password,
      user.passwordSalt,
      user.passwordHash,
      user.passwordAlgo
    );
    if (!pwValid) {
      const nextAttempts = (user.failedLoginAttempts ?? 0) + 1;
      await ctx.db.patch(user._id, {
        failedLoginAttempts: nextAttempts,
        lockedUntil: nextAttempts >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : undefined,
        updatedAt: now,
      });
      await ctx.db.insert('auditLogs', {
        actorId: user._id,
        actorEmail: user.studentId ?? user.username,
        actorRole: 'student',
        action: 'STUDENT_LOGIN_FAILED',
        entityType: 'sessions',
        entityId: user._id,
        details: `Failed Student login attempt #${nextAttempts}`,
        createdAt: now,
      });
      return { ok: false as const, message: 'Invalid name or password.' };
    }

    if (user.status === 'suspended' || user.approvalStatus === 'rejected') {
      return {
        ok: false as const,
        message: 'Your account is currently unavailable. Please contact support.',
      };
    }

    // Revoke any stale conflicting previousSessionToken from another account
    if (args.previousSessionToken) {
      const prevHash = await sha256Hex(args.previousSessionToken);
      const prevSession = await ctx.db
        .query('sessions')
        .withIndex('by_token_hash', (q) => q.eq('tokenHash', prevHash))
        .unique();
      if (prevSession && !prevSession.revokedAt) {
        await ctx.db.patch(prevSession._id, { revokedAt: now });
      }
    }

    const patch: Record<string, any> = {
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      lastLoginAt: now,
      updatedAt: now,
    };
    // Transparently upgrade legacy v1 password hashes to v2 (310k iterations) on successful login
    if (user.passwordAlgo !== PASSWORD_ALGO_PBKDF2_V2) {
      const upgraded = await hashPassword(args.password);
      patch.passwordHash = upgraded.hash;
      patch.passwordSalt = upgraded.salt;
      patch.passwordAlgo = upgraded.algorithm;
      patch.passwordVersion = upgraded.version;
    }
    await ctx.db.patch(user._id, patch);

    const rawToken = randomHex(32);
    const tokenHash = await sha256Hex(rawToken);
    await ctx.db.insert('sessions', {
      userId: user._id,
      tokenHash,
      mfaVerified: true,
      expiresAt: now + SESSION_ABSOLUTE_MS,
      idleExpiresAt: now + SESSION_IDLE_MS,
      lastActiveAt: now,
      userAgent: args.userAgent?.slice(0, 240),
      createdAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.studentId ?? user.username,
      actorRole: 'student',
      action: 'STUDENT_LOGIN_SUCCESS',
      entityType: 'sessions',
      entityId: user._id,
      details: `Student signed in via Name & Password.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      sessionToken: rawToken,
      redirectTo: '/student.html',
      student: {
        _id: user._id,
        studentId: user.studentId ?? user.username.toUpperCase(),
        fullName: user.fullName,
        loginName: user.loginNameKey ?? user.fullName,
        role: 'student' as const,
        createdAt: user.createdAt,
      },
    };
  },
});

/**
 * Authenticated Student password change with current-password reauthentication.
 * Revokes all other active sessions for this Student.
 */
export const changeMyPassword = mutation({
  args: {
    sessionToken: v.string(),
    currentPassword: v.string(),
    newPassword: v.string(),
    confirmPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const { session, user } = await requireSession(ctx, args.sessionToken, ['student']);

    if (!args.currentPassword) {
      return { ok: false as const, message: 'Please enter your current password.' };
    }

    const currentValid = await verifyPassword(
      args.currentPassword,
      user.passwordSalt,
      user.passwordHash,
      user.passwordAlgo
    );
    if (!currentValid) {
      return { ok: false as const, message: 'Current password is incorrect.' };
    }

    const pwError = checkPasswordPolicy(args.newPassword, args.confirmPassword);
    if (pwError) {
      return { ok: false as const, message: pwError };
    }

    const now = Date.now();
    const { hash, salt, algorithm, version } = await hashPassword(args.newPassword);
    await ctx.db.patch(user._id, {
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      updatedAt: now,
    });

    // Revoke all other active sessions for this Student
    const sessions = await ctx.db
      .query('sessions')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();
    for (const s of sessions) {
      if (s._id !== session._id && !s.revokedAt) {
        await ctx.db.patch(s._id, { revokedAt: now });
      }
    }

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.studentId ?? user.username,
      actorRole: 'student',
      action: 'STUDENT_PASSWORD_CHANGED',
      entityType: 'users',
      entityId: user._id,
      details: 'Student updated password and revoked other active sessions.',
      createdAt: now,
    });

    return { ok: true as const, message: 'Password updated successfully.' };
  },
});

/**
 * Migration helper for existing Students who previously registered with Email OTP.
 * Requires verified ownership (`ctx.auth.getUserIdentity()`) matching `by_clerk_user_id`.
 * Preserves the exact internal ID, public Student ID, and all related records.
 */
export const migrateExistingStudentCredentials = mutation({
  args: {
    loginName: v.string(),
    password: v.string(),
    confirmPassword: v.string(),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const subject = identity?.subject?.trim();
    if (!identity || !subject) {
      return {
        ok: false as const,
        message: 'Please verify ownership of your existing account first.',
      };
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();

    if (!user || user.role !== 'student') {
      return {
        ok: false as const,
        message: 'No eligible Student account found for this identity.',
      };
    }

    if (user.status === 'suspended' || user.approvalStatus === 'rejected') {
      return {
        ok: false as const,
        message: 'Your account is currently unavailable. Please contact support.',
      };
    }

    const cleanName = normalizeDisplayName(args.loginName);
    if (cleanName.length < 2 || cleanName.length > 100) {
      return { ok: false as const, message: 'Please enter a valid login name.' };
    }

    const pwError = checkPasswordPolicy(args.password, args.confirmPassword);
    if (pwError) {
      return { ok: false as const, message: pwError };
    }

    const loginKey = normalizeLoginNameKey(cleanName);
    const conflict = await ctx.db
      .query('users')
      .withIndex('by_role_login_key', (q) => q.eq('role', 'student').eq('loginNameKey', loginKey))
      .unique();
    if (conflict && conflict._id !== user._id) {
      return { ok: false as const, message: 'Please choose a different login name.' };
    }

    const now = Date.now();
    const preservedStudentId = user.studentId ?? user.username.toUpperCase();
    const { hash, salt, algorithm, version } = await hashPassword(args.password);

    await ctx.db.patch(user._id, {
      studentId: preservedStudentId,
      loginNameKey: loginKey,
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      status: 'active',
      approvalStatus: 'approved',
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      lastLoginAt: now,
      updatedAt: now,
    });

    const rawToken = randomHex(32);
    const tokenHash = await sha256Hex(rawToken);
    await ctx.db.insert('sessions', {
      userId: user._id,
      tokenHash,
      mfaVerified: true,
      expiresAt: now + SESSION_ABSOLUTE_MS,
      idleExpiresAt: now + SESSION_IDLE_MS,
      lastActiveAt: now,
      userAgent: args.userAgent?.slice(0, 240),
      createdAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: preservedStudentId,
      actorRole: 'student',
      action: 'STUDENT_MIGRATED_TO_NAME_PASSWORD',
      entityType: 'users',
      entityId: user._id,
      details: `Migrated existing Student (${preservedStudentId}) to Name & Password credentials.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      sessionToken: rawToken,
      studentId: preservedStudentId,
      redirectTo: '/student.html',
    };
  },
});

/**
 * Generates 8 single-use hashed recovery codes for an authenticated Student.
 * Requires current-password reauthentication. Plaintext codes are returned ONCE.
 */
export const generateStudentRecoveryCodes = mutation({
  args: {
    sessionToken: v.string(),
    currentPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['student']);
    const valid = await verifyPassword(
      args.currentPassword,
      user.passwordSalt,
      user.passwordHash,
      user.passwordAlgo
    );
    if (!valid) {
      return { ok: false as const, message: 'Current password is incorrect.' };
    }

    const codes = generateRecoveryCodes(8);
    const hashes = await Promise.all(
      codes.map((c) => sha256Hex(`${user._id}:prc:${c.toUpperCase()}`))
    );
    const now = Date.now();
    await ctx.db.patch(user._id, {
      passwordRecoveryCodeHashes: hashes,
      updatedAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.studentId ?? user.username,
      actorRole: 'student',
      action: 'STUDENT_RECOVERY_CODES_GENERATED',
      entityType: 'users',
      entityId: user._id,
      details: 'Generated 8 single-use password recovery codes.',
      createdAt: now,
    });

    return { ok: true as const, codes };
  },
});

/**
 * Resets a Student's password using a valid single-use recovery code.
 * NEVER allows password resets based solely on name or Student ID.
 * Rate-limited and revokes ALL existing sessions on success.
 */
export const resetStudentPasswordWithRecoveryCode = mutation({
  args: {
    name: v.string(),
    recoveryCode: v.string(),
    newPassword: v.string(),
    confirmPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanName = normalizeDisplayName(args.name);
    const cleanCode = args.recoveryCode.trim().toUpperCase();
    if (!cleanName || !cleanCode) {
      return { ok: false as const, message: 'Please enter your name and recovery code.' };
    }

    const pwError = checkPasswordPolicy(args.newPassword, args.confirmPassword);
    if (pwError) {
      return { ok: false as const, message: pwError };
    }

    const now = Date.now();
    const loginKey = normalizeLoginNameKey(cleanName);
    const allowedByRate = await consumeRateLimit(
      ctx,
      `student_recovery:${loginKey.slice(0, 32)}`,
      8,
      LOGIN_RATE_WINDOW_MS,
      now
    );
    if (!allowedByRate) {
      return { ok: false as const, message: 'Too many attempts. Please try again later.' };
    }

    const user = await findStudentByLoginInput(ctx, cleanName);
    if (!user || user.role !== 'student' || user.status === 'suspended') {
      return { ok: false as const, message: 'Invalid name or recovery code.' };
    }

    const existingHashes: string[] = user.passwordRecoveryCodeHashes ?? [];
    const targetHash = await sha256Hex(`${user._id}:prc:${cleanCode}`);
    const matchIdx = existingHashes.findIndex((h: string) => constantTimeEqual(h, targetHash));
    if (matchIdx === -1) {
      return { ok: false as const, message: 'Invalid name or recovery code.' };
    }

    const remainingHashes = existingHashes.filter((_: string, i: number) => i !== matchIdx);
    const { hash, salt, algorithm, version } = await hashPassword(args.newPassword);
    await ctx.db.patch(user._id, {
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      passwordRecoveryCodeHashes: remainingHashes,
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      updatedAt: now,
    });

    // Revoke ALL existing sessions after recovery reset
    const sessions = await ctx.db
      .query('sessions')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();
    for (const s of sessions) {
      if (!s.revokedAt) {
        await ctx.db.patch(s._id, { revokedAt: now });
      }
    }

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.studentId ?? user.username,
      actorRole: 'student',
      action: 'STUDENT_PASSWORD_RESET_WITH_RECOVERY',
      entityType: 'users',
      entityId: user._id,
      details: `Password reset via single-use recovery code (${remainingHashes.length} remaining). All sessions revoked.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      remainingCodes: remainingHashes.length,
      message: 'Password reset successfully. Please log in with your new password.',
    };
  },
});

