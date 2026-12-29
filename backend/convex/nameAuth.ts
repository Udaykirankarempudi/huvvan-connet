import { internalMutation, mutation, query } from './_generated/server';
import { ConvexError, v } from 'convex/values';
import {
  assertLegacyAuthAllowed,
  hashPassword,
  nextSequenceCode,
  randomHex,
  requireSession,
  sha256Hex,
  verifyPassword,
  writeAuditLog,
} from './lib/security';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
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
]);

function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function toNameKey(name: string): string {
  return normalizeName(name).toLowerCase();
}

function validateNewPassword(password: string, confirmPassword: string): void {
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  if (password !== confirmPassword) {
    throw new Error('Password and Confirm Password do not match.');
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    throw new Error('This password is too common or insecure. Please choose a stronger password.');
  }
}

export const signupWithNamePassword = mutation({
  args: {
    role: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    name: v.string(),
    password: v.string(),
    confirmPassword: v.string(),
  },
  handler: async (ctx, args) => {
    assertLegacyAuthAllowed();
    // Strict 3-tier hierarchy: public self-registration is strictly Student-only.
    // Hosts must be invited by an Admin; Admin accounts cannot be publicly registered.
    if (args.role !== 'student') {
      throw new Error(
        args.role === 'host'
          ? 'Host accounts can only be created by an authorized Administrator invitation.'
          : 'Public Administrator registration is disabled.'
      );
    }
    const cleanName = normalizeName(args.name);
    if (cleanName.length < 2) {
      return { ok: false as const, message: 'Name is mandatory and must be at least 2 characters.' };
    }
    if (!args.password || args.password.length < 8) {
      return { ok: false as const, message: 'Password must be at least 8 characters long.' };
    }
    if (args.password !== args.confirmPassword) {
      return { ok: false as const, message: 'Password and Confirm Password do not match.' };
    }
    if (COMMON_WEAK_PASSWORDS.has(args.password.toLowerCase())) {
      return {
        ok: false as const,
        message: 'This password is too common or insecure. Please choose a stronger password.',
      };
    }

    const nameKey = toNameKey(cleanName);
    const sameRoleUsers = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', args.role))
      .collect();

    const duplicate = sameRoleUsers.some(
      (u) => toNameKey(u.fullName) === nameKey || u.username.toLowerCase() === nameKey
    );
    if (duplicate) {
      return {
        ok: false as const,
        message: `This login name is already registered for ${args.role}. Please choose a distinct name or sign in on the Login page.`,
      };
    }

    const prefix =
      args.role === 'student' ? 'HC-STU' : args.role === 'host' ? 'HC-HST' : 'HC-ADM';
    const seqName =
      args.role === 'student' ? 'student' : args.role === 'host' ? 'host_req' : 'admin_req';
    const internalCode = await nextSequenceCode(ctx, seqName, prefix);
    const { hash, salt, algorithm, version } = await hashPassword(args.password);
    const now = Date.now();

    const userId = await ctx.db.insert('users', {
      email: `${internalCode.toLowerCase()}@local.huvvanconnect`,
      username: internalCode.toLowerCase(),
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      role: args.role,
      status: 'pending_verification',
      approvalStatus: 'pending',
      authProvider: 'legacy',
      fullName: cleanName,
      emailVerified: true,
      phoneVerified: true,
      mfaEnabled: false,
      permissions: [],
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Notify all active Admins immediately (in-app only, no duplicates)
    const admins = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', 'admin'))
      .collect();
    const activeAdmins = admins.filter((a) => a.status === 'active');

    const notifTitle =
      args.role === 'student'
        ? `New Student Signup Request — ${cleanName} is waiting for approval.`
        : args.role === 'host'
        ? `New Host Access Request — ${cleanName} is waiting for approval.`
        : `New Admin Signup Request — ${cleanName} is waiting for authorization.`;

    for (const adm of activeAdmins) {
      await ctx.db.insert('notifications', {
        userId: adm._id,
        title: notifTitle,
        message: `Account ID: ${internalCode} | Role: ${args.role} | Status: Pending Approval. Open Admin Console → Settings → Account Requests to review.`,
        category: 'account_request',
        read: false,
        createdAt: now,
      });
    }

    await ctx.db.insert('auditLogs', {
      actorId: userId,
      actorEmail: internalCode,
      actorRole: args.role,
      action: 'SIGNUP_REQUEST_SUBMITTED',
      entityType: 'users',
      entityId: userId,
      details: `Pending ${args.role} signup request (${internalCode}) for "${cleanName}"`,
      createdAt: now,
    });

    return {
      ok: true as const,
      internalCode,
      message: 'Your account request has been submitted and is pending Administrator approval.',
    };
  },
});

export const loginWithNamePassword = mutation({
  args: {
    role: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    name: v.string(),
    password: v.string(),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertLegacyAuthAllowed();
    const cleanName = normalizeName(args.name);
    if (!cleanName || !args.password) {
      throw new ConvexError('Name and password are required.');
    }

    const nameKey = toNameKey(cleanName);
    const sameRoleUsers = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', args.role))
      .collect();

    const user = sameRoleUsers.find(
      (u) => toNameKey(u.fullName) === nameKey || u.username.toLowerCase() === nameKey
    );

    if (!user) {
      throw new ConvexError('Invalid name or password.');
    }

    const now = Date.now();
    if (user.lockedUntil && user.lockedUntil > now) {
      const minsLeft = Math.ceil((user.lockedUntil - now) / 60000);
      throw new ConvexError(`Too many failed login attempts. Try again in ${minsLeft} minute(s).`);
    }

    const valid = await verifyPassword(
      args.password,
      user.passwordSalt,
      user.passwordHash,
      user.passwordAlgo
    );
    if (!valid) {
      const nextAttempts = (user.failedLoginAttempts ?? 0) + 1;
      await ctx.db.patch(user._id, {
        failedLoginAttempts: nextAttempts,
        lockedUntil: nextAttempts >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : undefined,
        updatedAt: now,
      });
      await ctx.db.insert('auditLogs', {
        actorId: user._id,
        actorEmail: user.username,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        entityType: 'sessions',
        entityId: user._id,
        details: `Failed name/password login attempt #${nextAttempts}`,
        createdAt: now,
      });
      throw new ConvexError('Invalid name or password.');
    }

    // Check exact account status messages AFTER verifying password (prevents enumeration!)
    if (user.approvalStatus === 'pending' || user.status === 'pending_verification') {
      throw new ConvexError('Your account is awaiting administrator approval.');
    }
    if (user.approvalStatus === 'rejected') {
      throw new ConvexError('Your account request has been rejected. Please contact the administrator.');
    }
    if (user.status === 'suspended') {
      throw new ConvexError('Your account has been disabled. Please contact the administrator.');
    }

    await ctx.db.patch(user._id, {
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
      expiresAt: now + SESSION_TTL_MS,
      lastActiveAt: now,
      userAgent: args.userAgent,
      createdAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.username,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      entityType: 'sessions',
      entityId: user._id,
      details: `Authenticated via Name & Password on /${args.role}/login`,
      createdAt: now,
    });

    return {
      sessionToken: rawToken,
      role: user.role,
      redirectTo:
        user.role === 'admin'
          ? '/admin.html'
          : user.role === 'host'
          ? '/host.html'
          : '/student.html',
    };
  },
});

export const listAccountRequests = query({
  args: {
    sessionToken: v.string(),
    roleFilter: v.optional(v.string()),
    statusFilter: v.optional(v.string()),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    let users = await ctx.db.query('users').collect();
    // Hide retired legacy superadmin from actionable requests
    users = users.filter((u) => u.username !== 'superadmin');

    if (args.roleFilter && args.roleFilter !== 'all') {
      users = users.filter((u) => u.role === args.roleFilter);
    }
    if (args.statusFilter && args.statusFilter !== 'all') {
      users = users.filter((u) => {
        const eff =
          u.approvalStatus ??
          (u.status === 'pending_verification'
            ? 'pending'
            : u.status === 'suspended'
            ? 'disabled'
            : 'approved');
        return eff === args.statusFilter;
      });
    }
    if (args.search?.trim()) {
      const q = args.search.trim().toLowerCase();
      users = users.filter(
        (u) => u.fullName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
      );
    }

    // Never return password hashes, salts, or MFA secrets!
    return users
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((u) => ({
        _id: u._id,
        fullName: u.fullName,
        email: u.email,
        emailVerified: u.emailVerified,
        clerkLinked: Boolean(u.clerkUserId),
        internalId: u.username.toUpperCase(),
        role: u.role,
        status: u.status,
        approvalStatus:
          u.approvalStatus ??
          (u.status === 'pending_verification'
            ? 'pending'
            : u.status === 'suspended'
            ? 'disabled'
            : 'approved'),
        rejectionReason: u.rejectionReason,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
      }));
  },
});

export const reviewAccountRequest = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id('users'),
    decision: v.union(
      v.literal('approved'),
      v.literal('rejected'),
      v.literal('enabled'),
      v.literal('disabled')
    ),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user: admin } = await requireSession(ctx, args.sessionToken, ['admin']);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error('Account not found.');

    if (
      (args.decision === 'disabled' || args.decision === 'rejected') &&
      (target.username === 'huvvan@adminmain' || target.username === 'huvvan@admin')
    ) {
      throw new Error('The primary Administrator account cannot be disabled or rejected.');
    }

    if (
      target._id === admin._id &&
      (args.decision === 'approved' ||
        args.decision === 'disabled' ||
        args.decision === 'rejected')
    ) {
      throw new Error('Self-approval or self-disable is not permitted.');
    }

    if (
      target.role === 'admin' &&
      args.decision === 'approved' &&
      admin.username !== 'huvvan@adminmain'
    ) {
      throw new Error('Only the primary Administrator (huvvan@adminmain) may approve Admin requests.');
    }

    if (
      (args.decision === 'disabled' || args.decision === 'rejected') &&
      target.role === 'admin' &&
      target.status === 'active'
    ) {
      const activeAdmins = (
        await ctx.db
          .query('users')
          .withIndex('by_role', (q) => q.eq('role', 'admin'))
          .collect()
      ).filter((u) => u.status === 'active' && u.username !== 'superadmin');
      if (activeAdmins.length <= 1) {
        throw new Error('Cannot disable or reject the final active Administrator account.');
      }
    }

    const now = Date.now();
    if (args.decision === 'approved' || args.decision === 'enabled') {
      await ctx.db.patch(target._id, {
        status: 'active',
        approvalStatus: 'approved',
        rejectionReason: undefined,
        permissions:
          target.role === 'admin'
            ? ['*']
            : target.role === 'host'
            ? ['host:checkin']
            : ['student:self'],
        updatedAt: now,
      });
    } else {
      await ctx.db.patch(target._id, {
        status: 'suspended',
        approvalStatus: args.decision === 'rejected' ? 'rejected' : target.approvalStatus,
        rejectionReason: args.reason?.trim() || undefined,
        permissions: [],
        updatedAt: now,
      });
      // Immediately revoke all active sessions on disable/reject
      const sessions = await ctx.db
        .query('sessions')
        .withIndex('by_user', (q) => q.eq('userId', target._id))
        .collect();
      for (const s of sessions) {
        if (!s.revokedAt) await ctx.db.patch(s._id, { revokedAt: now });
      }
    }

    await writeAuditLog(
      ctx,
      admin,
      `ACCOUNT_${args.decision.toUpperCase()}`,
      'users',
      target._id,
      `${target.role} account "${target.fullName}" (${target.username}) marked ${args.decision}${args.reason ? `: ${args.reason}` : ''}`
    );
    return { ok: true };
  },
});

export const adminResetPassword = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id('users'),
    newPassword: v.string(),
    confirmPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const { user: admin } = await requireSession(ctx, args.sessionToken, ['admin']);
    validateNewPassword(args.newPassword, args.confirmPassword);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error('Account not found.');

    const { hash, salt, algorithm, version } = await hashPassword(args.newPassword);
    const now = Date.now();
    await ctx.db.patch(target._id, {
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      updatedAt: now,
    });

    // Revoke all sessions on password reset
    const sessions = await ctx.db
      .query('sessions')
      .withIndex('by_user', (q) => q.eq('userId', target._id))
      .collect();
    for (const s of sessions) {
      if (!s.revokedAt) await ctx.db.patch(s._id, { revokedAt: now });
    }

    await writeAuditLog(
      ctx,
      admin,
      'ADMIN_ASSISTED_PASSWORD_RESET',
      'users',
      target._id,
      `Admin reset password and revoked active sessions for "${target.fullName}" (${target.username})`
    );
    return { ok: true };
  },
});

/**
 * Protected one-time internal mutation to configure the fixed Primary Admin credentials
 * via secure terminal input. Never stores or logs plaintext passwords.
 */
export const configurePrimaryAdmin = internalMutation({
  args: {
    loginId: v.string(),
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanLoginId = args.loginId.trim().toLowerCase();
    if (cleanLoginId.length < 3) {
      throw new Error('Primary Admin login ID must be at least 3 characters.');
    }
    validateNewPassword(args.newPassword, args.newPassword);

    const admins = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', 'admin'))
      .collect();

    const primary =
      admins.find((u) => u.username === cleanLoginId) ??
      admins.find((u) => u.username === 'huvvan@admin') ??
      admins.find((u) => u.username === 'admin') ??
      admins.find((u) => u.status === 'active' && u.username !== 'superadmin');

    if (!primary) {
      throw new Error('No existing primary Administrator account found to update.');
    }

    const oldUsername = primary.username;
    const { hash, salt, algorithm, version } = await hashPassword(args.newPassword);
    const now = Date.now();

    await ctx.db.patch(primary._id, {
      username: cleanLoginId,
      fullName: primary.fullName === 'Meera Rao (Admin)' ? cleanLoginId : primary.fullName,
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      role: 'admin',
      status: 'active',
      approvalStatus: 'approved',
      permissions: ['*'],
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      updatedAt: now,
    });

    // Revoke ALL previous sessions for the primary Admin account
    const sessions = await ctx.db
      .query('sessions')
      .withIndex('by_user', (q) => q.eq('userId', primary._id))
      .collect();
    let revokedCount = 0;
    for (const s of sessions) {
      if (!s.revokedAt) {
        await ctx.db.patch(s._id, { revokedAt: now });
        revokedCount++;
      }
    }

    await ctx.db.insert('auditLogs', {
      actorId: primary._id,
      actorEmail: cleanLoginId,
      actorRole: 'admin',
      action: 'PRIMARY_ADMIN_CREDENTIALS_CONFIGURED',
      entityType: 'users',
      entityId: primary._id,
      details: `Updated primary Admin login ID from "${oldUsername}" to "${cleanLoginId}", hashed password (PBKDF2-SHA256), and revoked ${revokedCount} prior session(s).`,
      createdAt: now,
    });

    return {
      ok: true,
      internalUserId: primary._id,
      previousLoginId: oldUsername,
      newLoginId: cleanLoginId,
      sessionsRevoked: revokedCount,
    };
  },
});

/**
 * Protected internal mutation to create or update the primary Host account
 * (e.g. huvvan@hostmain) via private masked terminal input.
 * Never overwrites existing unrelated Hosts (such as vijay) and never logs passwords.
 */
export const configurePrimaryHost = internalMutation({
  args: {
    loginId: v.string(),
    newPassword: v.string(),
    fullName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const cleanLoginId = args.loginId.trim().toLowerCase();
    if (cleanLoginId.length < 3) {
      throw new Error('Primary Host login ID must be at least 3 characters.');
    }
    validateNewPassword(args.newPassword, args.newPassword);

    const { hash, salt, algorithm, version } = await hashPassword(args.newPassword);
    const now = Date.now();
    const existing = await ctx.db
      .query('users')
      .withIndex('by_username', (q) => q.eq('username', cleanLoginId))
      .unique();

    if (existing) {
      if (existing.role !== 'host') {
        throw new Error(
          `Cannot repurpose existing ${existing.role} account "${cleanLoginId}" as a Host.`
        );
      }
      await ctx.db.patch(existing._id, {
        passwordHash: hash,
        passwordSalt: salt,
        passwordAlgo: algorithm,
        passwordVersion: version,
        status: 'active',
        approvalStatus: 'approved',
        permissions: ['host:checkin'],
        failedLoginAttempts: 0,
        lockedUntil: undefined,
        updatedAt: now,
      });

      const sessions = await ctx.db
        .query('sessions')
        .withIndex('by_user', (q) => q.eq('userId', existing._id))
        .collect();
      let revokedCount = 0;
      for (const s of sessions) {
        if (!s.revokedAt) {
          await ctx.db.patch(s._id, { revokedAt: now });
          revokedCount++;
        }
      }

      await ctx.db.insert('auditLogs', {
        actorId: existing._id,
        actorEmail: cleanLoginId,
        actorRole: 'host',
        action: 'PRIMARY_HOST_CREDENTIALS_CONFIGURED',
        entityType: 'users',
        entityId: existing._id,
        details: `Updated primary Host credentials for "${cleanLoginId}" and revoked ${revokedCount} prior session(s).`,
        createdAt: now,
      });

      return {
        ok: true,
        action: 'updated',
        internalUserId: existing._id,
        loginId: cleanLoginId,
        sessionsRevoked: revokedCount,
      };
    }

    const emailSlug = cleanLoginId.replace(/[^a-z0-9._-]/g, '.');
    const hostId = await ctx.db.insert('users', {
      email: `${emailSlug}@local.huvvanconnect`,
      username: cleanLoginId,
      passwordHash: hash,
      passwordSalt: salt,
      passwordAlgo: algorithm,
      passwordVersion: version,
      role: 'host',
      status: 'active',
      approvalStatus: 'approved',
      authProvider: 'legacy',
      fullName: args.fullName?.trim() || cleanLoginId,
      emailVerified: true,
      phoneVerified: true,
      mfaEnabled: false,
      permissions: ['host:checkin'],
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: hostId,
      actorEmail: cleanLoginId,
      actorRole: 'host',
      action: 'PRIMARY_HOST_CREATED',
      entityType: 'users',
      entityId: hostId,
      details: `Provisioned primary Host account "${cleanLoginId}" with hashed password (PBKDF2-SHA256).`,
      createdAt: now,
    });

    return {
      ok: true,
      action: 'created',
      internalUserId: hostId,
      loginId: cleanLoginId,
      sessionsRevoked: 0,
    };
  },
});

