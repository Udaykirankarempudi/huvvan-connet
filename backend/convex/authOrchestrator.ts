import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { nextSequenceCode, randomHex, sha256Hex, verifyPassword } from './lib/security';
import {
  evaluateAccountLifecycle,
  type AppRole,
} from './lib/authPolicy';

/**
 * Centralized Server-Side Account Resolver & Policy Orchestrator.
 * - Prefers verified Clerk JWT identity (`ctx.auth.getUserIdentity()`) when active.
 * - Seamlessly supports revocable Convex session tokens during migration.
 * - Evaluates explicit lifecycle state, roles, and permissions strictly server-side.
 * - Never exposes password hashes, salts, session tokens, or MFA secrets.
 */
export const resolveCurrentAccess = query({
  args: {
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // 1. Check verified Clerk identity first (strictly by immutable subject ID — never auto-link by email alone)
    const clerkIdentity = await ctx.auth.getUserIdentity();
    if (clerkIdentity) {
      const subject = clerkIdentity.subject?.trim();
      const user = subject
        ? await ctx.db
            .query('users')
            .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
            .unique()
        : null;

      if (!user) {
        const evalMissing = evaluateAccountLifecycle({
          exists: false,
          roles: [],
          permissions: [],
        });
        return {
          authenticated: true,
          expired: false,
          identitySource: 'clerk' as const,
          user: null,
          evaluation: evalMissing,
        };
      }

      const evaluation = evaluateAccountLifecycle({
        exists: true,
        userId: user._id,
        role: user.role as AppRole,
        roles: [user.role as AppRole],
        status: user.status,
        approvalStatus: user.approvalStatus,
        rejectionReason: user.rejectionReason,
        permissions: user.permissions,
      });

      return {
        authenticated: true,
        expired: false,
        identitySource: 'clerk' as const,
        user: {
          _id: user._id,
          username: user.username,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          approvalStatus: user.approvalStatus,
          clerkLinked: Boolean(user.clerkUserId),
        },
        evaluation,
      };
    }

    // 2. Fallback: revocable Convex session token
    if (!args.sessionToken) {
      return {
        authenticated: false,
        expired: false,
        identitySource: 'none' as const,
        user: null,
        evaluation: evaluateAccountLifecycle({
          exists: false,
          roles: [],
          permissions: [],
        }),
      };
    }

    const tokenHash = await sha256Hex(args.sessionToken);
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .unique();

    if (!session || session.revokedAt || session.expiresAt < now) {
      return {
        authenticated: false,
        expired: Boolean(session && (session.revokedAt || session.expiresAt < now)),
        identitySource: 'session' as const,
        user: null,
        evaluation: evaluateAccountLifecycle({
          exists: false,
          roles: [],
          permissions: [],
        }),
      };
    }

    const user = await ctx.db.get(session.userId);
    if (!user) {
      return {
        authenticated: false,
        expired: true,
        identitySource: 'session' as const,
        user: null,
        evaluation: evaluateAccountLifecycle({
          exists: false,
          roles: [],
          permissions: [],
        }),
      };
    }

    const evaluation = evaluateAccountLifecycle({
      exists: true,
      userId: user._id,
      role: user.role as AppRole,
      roles: [user.role as AppRole],
      status: user.status,
      approvalStatus: user.approvalStatus,
      rejectionReason: user.rejectionReason,
      permissions: user.permissions,
    });

    return {
      authenticated: true,
      expired: false,
      identitySource: 'session' as const,
      user: {
        _id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        approvalStatus: user.approvalStatus,
        clerkLinked: Boolean(user.clerkUserId),
      },
      evaluation,
    };
  },
});

export const logAccessDeniedEvent = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    attemptedPath: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    let actorEmail = 'anonymous';
    let actorRole = 'unknown';

    const clerk = await ctx.auth.getUserIdentity();
    if (clerk?.email) {
      actorEmail = clerk.email;
    } else if (args.sessionToken) {
      const tokenHash = await sha256Hex(args.sessionToken);
      const session = await ctx.db
        .query('sessions')
        .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
        .unique();
      if (session && !session.revokedAt) {
        const user = await ctx.db.get(session.userId);
        if (user) {
          actorEmail = user.username;
          actorRole = user.role;
        }
      }
    }

    // Never log raw session tokens, OTP codes, or secrets
    await ctx.db.insert('auditLogs', {
      actorEmail,
      actorRole,
      action: 'WORKSPACE_ACCESS_DENIED',
      entityType: 'routes',
      details: `Denied ${args.attemptedPath.slice(0, 120)} — ${args.reason.slice(0, 200)}`,
      createdAt: now,
    });
    return { ok: true };
  },
});

/**
 * Explicit Admin-controlled binding of an immutable Clerk user ID (`subject`)
 * to an existing Convex account. Prevents identity collisions and unauthorized
 * auto-linking of privileged Admin/Host accounts by email alone.
 */
export const linkClerkIdentity = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    targetUserId: v.id('users'),
    clerkUserId: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanSub = args.clerkUserId.trim();
    if (!cleanSub || cleanSub.length < 4) {
      throw new Error('A valid immutable Clerk user ID (subject) is required.');
    }

    // Authorize caller strictly server-side (Clerk admin or active Convex admin session)
    let actor = null as { _id: any; username: string; role: string } | null;
    const clerkIdentity = await ctx.auth.getUserIdentity();
    if (clerkIdentity?.subject) {
      const found = await ctx.db
        .query('users')
        .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', clerkIdentity.subject))
        .unique();
      if (found && found.role === 'admin' && found.status === 'active') {
        actor = found;
      }
    }
    if (!actor && args.sessionToken) {
      const tokenHash = await sha256Hex(args.sessionToken);
      const session = await ctx.db
        .query('sessions')
        .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
        .unique();
      if (session && !session.revokedAt && session.expiresAt >= Date.now()) {
        const found = await ctx.db.get(session.userId);
        if (found && found.role === 'admin' && found.status === 'active') {
          actor = found;
        }
      }
    }
    if (!actor) {
      throw new Error('Admin authorization required to link a Clerk identity.');
    }

    const target = await ctx.db.get(args.targetUserId);
    if (!target) throw new Error('Target account not found.');

    if (target.clerkUserId && target.clerkUserId !== cleanSub) {
      throw new Error(
        'This account is already linked to a different Clerk identity. Unlink explicitly before reassigning.'
      );
    }

    const existingOwner = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', cleanSub))
      .unique();
    if (existingOwner && existingOwner._id !== target._id) {
      throw new Error('This Clerk identity is already linked to another application account.');
    }

    const now = Date.now();
    await ctx.db.patch(target._id, {
      clerkUserId: cleanSub,
      authProvider: 'clerk',
      updatedAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: actor._id,
      actorEmail: actor.username,
      actorRole: actor.role,
      action: 'CLERK_IDENTITY_LINKED',
      entityType: 'users',
      entityId: target._id,
      details: `Linked immutable Clerk identity to ${target.role} account "${target.username}"`,
      createdAt: now,
    });

    return { ok: true, targetUserId: target._id };
  },
});

const HOST_INVITE_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours

/**
 * Shared server-side Admin resolver supporting either verified Clerk Admin JWT
 * or an active revocable Convex Admin session during migration.
 */
async function requireActiveAdmin(ctx: any, sessionToken?: string) {
  const clerkIdentity = await ctx.auth.getUserIdentity();
  if (clerkIdentity?.subject) {
    const found = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q: any) => q.eq('clerkUserId', clerkIdentity.subject))
      .unique();
    if (found && found.role === 'admin' && found.status === 'active') {
      return found;
    }
  }
  if (sessionToken) {
    const tokenHash = await sha256Hex(sessionToken);
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q: any) => q.eq('tokenHash', tokenHash))
      .unique();
    if (session && !session.revokedAt && session.expiresAt >= Date.now()) {
      const found = await ctx.db.get(session.userId);
      if (found && found.role === 'admin' && found.status === 'active') {
        return found;
      }
    }
  }
  throw new Error('Admin authorization required.');
}

/**
 * Self-service secure migration for an existing Administrator (e.g. huvvan@admin).
 * Requires BOTH an active revocable Admin session AND a verified Clerk JWT identity.
 * Never creates a duplicate Admin, never auto-links by email alone, and prevents
 * identity collisions across independent accounts.
 */
export const linkMyClerkIdentity = mutation({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const clerkIdentity = await ctx.auth.getUserIdentity();
    const subject = clerkIdentity?.subject?.trim();
    if (!subject) {
      throw new Error('Verify your email with Clerk first before linking your account.');
    }

    const tokenHash = await sha256Hex(args.sessionToken);
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .unique();
    const now = Date.now();
    if (!session || session.revokedAt || session.expiresAt < now) {
      throw new Error('Valid active Administrator session is required.');
    }
    const user = await ctx.db.get(session.userId);
    if (!user || user.role !== 'admin' || user.status !== 'active') {
      throw new Error('Active Administrator account required.');
    }

    if (user.clerkUserId && user.clerkUserId !== subject) {
      throw new Error('This Administrator account is already linked to a different Clerk identity.');
    }
    const collision = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();
    if (collision && collision._id !== user._id) {
      throw new Error('This Clerk identity is already linked to another application account.');
    }

    await ctx.db.patch(user._id, {
      clerkUserId: subject,
      authProvider: 'clerk',
      emailVerified: true,
      updatedAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.username,
      actorRole: user.role,
      action: 'ADMIN_CLERK_IDENTITY_LINKED',
      entityType: 'users',
      entityId: user._id,
      details: `Linked verified Clerk identity to existing Admin account "${user.username}" (legacy rollback preserved).`,
      createdAt: now,
    });

    return { ok: true, username: user.username, role: user.role };
  },
});

/**
 * Independent public Student registration using a verified Clerk JWT identity.
 * Strictly server-enforces role='student' and pending approval policy.
 * Never grants Host or Admin roles regardless of frontend input.
 */
export const registerVerifiedClerkStudent = mutation({
  args: {
    fullName: v.string(),
    institution: v.optional(v.string()),
    department: v.optional(v.string()),
    academicYear: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const clerkIdentity = await ctx.auth.getUserIdentity();
    const subject = clerkIdentity?.subject?.trim();
    const email = clerkIdentity?.email?.trim().toLowerCase();
    if (!subject || !email) {
      throw new Error('Verified Clerk email identity is required to register.');
    }

    const cleanName = args.fullName.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }

    // Prevent duplicate linking or duplicate account creation
    const bySub = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();
    if (bySub) {
      throw new Error('This Clerk identity is already linked to an existing account.');
    }

    const byEmail = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();
    if (byEmail) {
      throw new Error(
        'An account with this email already exists. Contact an Administrator if you need identity linking.'
      );
    }

    const internalCode = await nextSequenceCode(ctx, 'student', 'HC-STU');
    const now = Date.now();
    // Random non-usable password secret placeholder (auth is strictly Clerk Email OTP)
    const unusableSecret = await sha256Hex(`clerk-only:${subject}:${randomHex(16)}`);

    const userId = await ctx.db.insert('users', {
      email,
      username: internalCode.toLowerCase(),
      passwordHash: unusableSecret,
      passwordSalt: randomHex(16),
      passwordAlgo: 'clerk-managed:v1',
      passwordVersion: 1,
      role: 'student',
      status: 'active',
      approvalStatus: 'approved',
      authProvider: 'clerk',
      clerkUserId: subject,
      fullName: cleanName,
      institution: args.institution?.trim() || undefined,
      department: args.department?.trim() || undefined,
      academicYear: args.academicYear?.trim() || undefined,
      emailVerified: true,
      phoneVerified: false,
      mfaEnabled: false,
      permissions: ['student:self'],
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    const admins = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', 'admin'))
      .collect();
    for (const adm of admins.filter((a) => a.status === 'active')) {
      await ctx.db.insert('notifications', {
        userId: adm._id,
        title: `New Student Registration — ${cleanName} is awaiting approval.`,
        message: `Verified Email: ${email} | Student ID: ${internalCode}. Review in Admin Console → Settings → Account Requests.`,
        category: 'account_request',
        read: false,
        createdAt: now,
      });
    }

    await ctx.db.insert('auditLogs', {
      actorId: userId,
      actorEmail: email,
      actorRole: 'student',
      action: 'CLERK_STUDENT_REGISTERED',
      entityType: 'users',
      entityId: userId,
      details: `Student self-registered with verified Clerk email (${internalCode}) — pending Admin approval.`,
      createdAt: now,
    });

    return {
      ok: true,
      internalCode,
      status: 'active',
      message: 'Your Student account is active! Opening your dashboard…',
    };
  },
});

/**
 * Admin-exclusive Host invitation creation.
 * Creates a single-use, 72-hour expiring invitation bound to the recipient email.
 * Never exposes permanent Admin-generated passwords.
 */
export const inviteHostAccount = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    fullName: v.string(),
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const admin = await requireActiveAdmin(ctx, args.sessionToken);
    const email = args.email.trim().toLowerCase();
    const cleanName = args.fullName.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) throw new Error('Host full name is required.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('A valid Host email address is required.');
    }

    const existingUser = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();
    if (existingUser) {
      throw new Error('An account with this email address already exists.');
    }

    const now = Date.now();
    // Revoke any previous pending invitations for this email
    const prior = await ctx.db
      .query('hostInvitations')
      .withIndex('by_email', (q) => q.eq('email', email))
      .collect();
    for (const inv of prior) {
      if (inv.status === 'pending') {
        await ctx.db.patch(inv._id, { status: 'revoked', revokedAt: now });
      }
    }

    const inviteToken = `HCI-${randomHex(12).toUpperCase()}`;
    const tokenHash = await sha256Hex(inviteToken);
    const expiresAt = now + HOST_INVITE_TTL_MS;

    const invitationId = await ctx.db.insert('hostInvitations', {
      email,
      fullName: cleanName,
      tokenHash,
      permissions: ['host:checkin'],
      invitedBy: admin._id,
      status: 'pending',
      expiresAt,
      createdAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: admin._id,
      actorEmail: admin.username,
      actorRole: admin.role,
      action: 'HOST_INVITATION_CREATED',
      entityType: 'hostInvitations',
      entityId: invitationId,
      details: `Issued 72h Host invitation for "${cleanName}" (${email}).`,
      createdAt: now,
    });

    return {
      ok: true,
      invitationId,
      inviteToken,
      email,
      fullName: cleanName,
      expiresAt,
    };
  },
});

export const listHostInvitations = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireActiveAdmin(ctx, args.sessionToken);
    const rows = await ctx.db.query('hostInvitations').collect();
    const now = Date.now();
    return rows
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => ({
        _id: r._id,
        email: r.email,
        fullName: r.fullName,
        status: r.status === 'pending' && r.expiresAt < now ? 'expired' : r.status,
        expiresAt: r.expiresAt,
        acceptedAt: r.acceptedAt,
        createdAt: r.createdAt,
      }));
  },
});

export const revokeHostInvitation = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    invitationId: v.id('hostInvitations'),
  },
  handler: async (ctx, args) => {
    const admin = await requireActiveAdmin(ctx, args.sessionToken);
    const inv = await ctx.db.get(args.invitationId);
    if (!inv) throw new Error('Invitation not found.');
    if (inv.status !== 'pending') {
      throw new Error('Only pending invitations can be revoked.');
    }
    const now = Date.now();
    await ctx.db.patch(inv._id, { status: 'revoked', revokedAt: now });
    await ctx.db.insert('auditLogs', {
      actorId: admin._id,
      actorEmail: admin.username,
      actorRole: admin.role,
      action: 'HOST_INVITATION_REVOKED',
      entityType: 'hostInvitations',
      entityId: inv._id,
      details: `Revoked Host invitation for ${inv.email}.`,
      createdAt: now,
    });
    return { ok: true };
  },
});

/**
 * Host accepts their Admin-issued single-use invitation after verifying their
 * email with Clerk OTP. Enforces exact email binding, expiry, collision checks,
 * and single-use consumption.
 */
export const acceptHostInvitation = mutation({
  args: {
    inviteToken: v.string(),
  },
  handler: async (ctx, args) => {
    const clerkIdentity = await ctx.auth.getUserIdentity();
    const subject = clerkIdentity?.subject?.trim();
    const email = clerkIdentity?.email?.trim().toLowerCase();
    if (!subject || !email) {
      throw new Error('Verify your email with Clerk Email OTP before accepting this invitation.');
    }

    const tokenHash = await sha256Hex(args.inviteToken.trim());
    const inv = await ctx.db
      .query('hostInvitations')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .unique();

    const now = Date.now();
    if (!inv || inv.status !== 'pending') {
      throw new Error('This Host invitation is invalid or has already been used.');
    }
    if (inv.expiresAt < now) {
      await ctx.db.patch(inv._id, { status: 'expired' });
      throw new Error('This Host invitation has expired. Request a new one from your Administrator.');
    }
    if (inv.email !== email) {
      throw new Error('This invitation is bound to a different email address.');
    }

    const bySub = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();
    if (bySub) {
      throw new Error('This Clerk identity is already linked to another account.');
    }
    const byEmail = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();
    if (byEmail) {
      throw new Error('An account with this email already exists.');
    }

    const internalCode = await nextSequenceCode(ctx, 'host_req', 'HC-HST');
    const unusableSecret = await sha256Hex(`clerk-only:${subject}:${randomHex(16)}`);
    const userId = await ctx.db.insert('users', {
      email,
      username: internalCode.toLowerCase(),
      passwordHash: unusableSecret,
      passwordSalt: randomHex(16),
      passwordAlgo: 'clerk-managed:v1',
      passwordVersion: 1,
      role: 'host',
      status: 'active',
      approvalStatus: 'approved',
      authProvider: 'clerk',
      clerkUserId: subject,
      fullName: inv.fullName,
      emailVerified: true,
      phoneVerified: false,
      mfaEnabled: false,
      permissions: inv.permissions,
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(inv._id, {
      status: 'accepted',
      acceptedByUserId: userId,
      acceptedAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: userId,
      actorEmail: email,
      actorRole: 'host',
      action: 'HOST_INVITATION_ACCEPTED',
      entityType: 'hostInvitations',
      entityId: inv._id,
      details: `Host "${inv.fullName}" (${internalCode}) verified Clerk email and activated account.`,
      createdAt: now,
    });

    return { ok: true, internalCode, role: 'host', redirectTo: '/host.html' };
  },
});

/**
 * Self-service website-based Clerk Email OTP identity linking for ANY active
 * authenticated account (Admin, Host, or Student).
 * - Requires active revocable Convex sessionToken.
 * - Requires current password reauthentication (prevents session hijack linking).
 * - Reads verified Clerk identity strictly from backend JWT (`ctx.auth.getUserIdentity()`).
 * - Never trusts any client-supplied Clerk User ID.
 * - Prevents duplicate/collision linking across accounts and preserves account ID & password.
 */
export const linkMyVerifiedClerkIdentity = mutation({
  args: {
    sessionToken: v.string(),
    currentPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const clerkIdentity = await ctx.auth.getUserIdentity();
    const subject = clerkIdentity?.subject?.trim();
    const verifiedEmail = clerkIdentity?.email?.trim().toLowerCase();
    if (!subject || !verifiedEmail) {
      return {
        ok: false as const,
        message: 'Verify your email with the 6-digit Clerk OTP first.',
      };
    }

    const tokenHash = await sha256Hex(args.sessionToken);
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .unique();
    const now = Date.now();
    if (!session || session.revokedAt || session.expiresAt < now) {
      return { ok: false as const, message: 'Active session required. Please sign in again.' };
    }

    const user = await ctx.db.get(session.userId);
    if (!user || user.status !== 'active') {
      return { ok: false as const, message: 'Your account must be active to link Email Authentication.' };
    }
    if (user.approvalStatus === 'pending' || user.approvalStatus === 'rejected') {
      return { ok: false as const, message: 'Your account must be approved before linking Email Authentication.' };
    }

    const pwOk = await verifyPassword(args.currentPassword, user.passwordSalt, user.passwordHash);
    if (!pwOk) {
      return { ok: false as const, message: 'Current password is incorrect. Reauthentication failed.' };
    }

    if (user.clerkUserId && user.clerkUserId !== subject) {
      return {
        ok: false as const,
        message: 'This account is already linked to a different verified email identity.',
      };
    }

    const collision = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();
    if (collision && collision._id !== user._id) {
      return {
        ok: false as const,
        message: 'This verified email identity is already linked to another HUVVAN CONNECT account.',
      };
    }

    // Safely replace placeholder @local.huvvanconnect email if verifiedEmail isn't used elsewhere
    let nextEmail = user.email;
    if (user.email.endsWith('@local.huvvanconnect')) {
      const emailOwner = await ctx.db
        .query('users')
        .withIndex('by_email', (q) => q.eq('email', verifiedEmail))
        .unique();
      if (!emailOwner || emailOwner._id === user._id) {
        nextEmail = verifiedEmail;
      }
    }

    await ctx.db.patch(user._id, {
      clerkUserId: subject,
      email: nextEmail,
      emailVerified: true,
      updatedAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.username,
      actorRole: user.role,
      action: 'CLERK_IDENTITY_LINKED_SELF',
      entityType: 'users',
      entityId: user._id,
      details: `Self-linked verified Clerk email (${verifiedEmail}) to ${user.role} account "${user.username}" after password reauthentication.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      email: nextEmail,
      role: user.role,
      username: user.username,
      message: `Verified email (${verifiedEmail}) is now connected to your ${user.role} account. You can sign in using either username/password or Email OTP.`,
    };
  },
});

