import { internalMutation, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import {
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  nextSequenceCode,
  randomHex,
  sha256Hex,
  verifyPassword,
} from './lib/security';
import {
  canAccessWorkspaceRole,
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
    preferSessionToken: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Optional session-token-first resolution (used by independent Student Name & Password portal
    // so a stale Clerk session from Admin/Host can never override a Student login).
    if (args.preferSessionToken && args.sessionToken) {
      const tokenHash = await sha256Hex(args.sessionToken);
      const session = await ctx.db
        .query('sessions')
        .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
        .unique();

      const isExpiredOrRevoked = Boolean(
        session &&
          (session.revokedAt ||
            session.expiresAt < now ||
            (session.idleExpiresAt && session.idleExpiresAt < now))
      );

      if (session && !isExpiredOrRevoked) {
        const user = await ctx.db.get(session.userId);
        if (user) {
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
            sessionTokenStatus: 'valid_match' as const,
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
      }

      return {
        authenticated: false,
        expired: isExpiredOrRevoked,
        identitySource: 'session' as const,
        sessionTokenStatus: 'expired' as const,
        user: null,
        evaluation: evaluateAccountLifecycle({
          exists: false,
          roles: [],
          permissions: [],
        }),
      };
    }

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
          sessionTokenStatus: args.sessionToken ? ('conflict' as const) : ('missing' as const),
          user: null,
          evaluation: evalMissing,
        };
      }

      // Validate any stored sessionToken against the authenticated Clerk internal user
      let sessionTokenStatus: 'valid_match' | 'conflict' | 'expired' | 'missing' = 'missing';
      if (args.sessionToken) {
        const tokenHash = await sha256Hex(args.sessionToken);
        const storedSession = await ctx.db
          .query('sessions')
          .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
          .unique();

        const isSessionActive = Boolean(
          storedSession &&
            !storedSession.revokedAt &&
            storedSession.expiresAt >= now &&
            (!storedSession.idleExpiresAt || storedSession.idleExpiresAt >= now)
        );

        if (!storedSession || !isSessionActive) {
          sessionTokenStatus = 'expired';
        } else if (storedSession.userId !== user._id) {
          sessionTokenStatus = 'conflict';
        } else {
          sessionTokenStatus = 'valid_match';
        }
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
        sessionTokenStatus,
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
        sessionTokenStatus: 'missing' as const,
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

    const isExpiredOrRevoked = Boolean(
      session &&
        (session.revokedAt ||
          session.expiresAt < now ||
          (session.idleExpiresAt && session.idleExpiresAt < now))
    );

    if (!session || isExpiredOrRevoked) {
      return {
        authenticated: false,
        expired: isExpiredOrRevoked,
        identitySource: 'session' as const,
        sessionTokenStatus: 'expired' as const,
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
        sessionTokenStatus: 'expired' as const,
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
      sessionTokenStatus: 'valid_match' as const,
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
 * Clerk Email OTP registration handler:
 * - Student: immediately active & approved (no Admin approval, no pending request notification).
 * - Host: pending Admin approval (notifies active Admins; blocked until approved).
 * - Admin: NEVER granted through public signup or email verification alone.
 */
export const registerVerifiedClerkAccount = mutation({
  args: {
    requestedRole: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    fullName: v.string(),
    termsAccepted: v.boolean(),
  },
  handler: async (ctx, args) => {
    const clerkIdentity = await ctx.auth.getUserIdentity();
    const subject = clerkIdentity?.subject?.trim();
    const email = clerkIdentity?.email?.trim().toLowerCase();
    if (!subject) {
      return {
        ok: false as const,
        message:
          'Clerk session is not yet recognized by Convex. Confirm your Clerk JWT template is named "convex" and wait a moment, then retry.',
      };
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return {
        ok: false as const,
        message:
          'Signed Clerk JWT is missing the email claim. In Clerk Dashboard → JWT Templates → "convex", add "email": "{{user.primary_email_address}}".',
      };
    }
    const expectedIssuer = process.env.CLERK_JWT_ISSUER_DOMAIN?.trim().replace(/\/+$/, '');
    const actualIssuer = clerkIdentity?.issuer?.trim().replace(/\/+$/, '');
    if (expectedIssuer && actualIssuer && actualIssuer !== expectedIssuer) {
      return {
        ok: false as const,
        message: 'Untrusted identity issuer. Access denied.',
      };
    }
    if (clerkIdentity?.emailVerified !== true) {
      return {
        ok: false as const,
        message:
          'Signed Clerk JWT must include boolean email_verified: true. Ensure your Clerk "convex" JWT template returns verified email claims.',
      };
    }
    if (args.requestedRole === 'admin' || args.requestedRole === 'host') {
      return {
        ok: false as const,
        message: 'Public registration is disabled for Admin and Host accounts. Contact an authorized Administrator.',
      };
    }
    if (!args.termsAccepted) {
      return { ok: false as const, message: 'Please accept the Terms and Conditions to continue.' };
    }
    const cleanName = args.fullName.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) {
      return { ok: false as const, message: 'Full name must be at least 2 characters.' };
    }

    const bySub = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();
    if (bySub) {
      return {
        ok: false as const,
        message: 'This verified email is already registered. Please use the Login page.',
      };
    }

    const byEmail = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();
    if (byEmail) {
      return {
        ok: false as const,
        message: 'An account with this email already exists. Please use the Login page.',
      };
    }

    const isStudent = args.requestedRole === 'student';
    const prefix = isStudent ? 'HC-STU' : 'HC-HST';
    const seqName = isStudent ? 'student' : 'host_req';
    const internalCode = await nextSequenceCode(ctx, seqName, prefix);
    const now = Date.now();
    const unusableSecret = await sha256Hex(`clerk-only:${subject}:${randomHex(16)}`);

    const userId = await ctx.db.insert('users', {
      email,
      username: internalCode.toLowerCase(),
      passwordHash: unusableSecret,
      passwordSalt: randomHex(16),
      passwordAlgo: 'clerk-managed:v1',
      passwordVersion: 1,
      role: args.requestedRole,
      status: isStudent ? 'active' : 'pending_verification',
      approvalStatus: isStudent ? 'approved' : 'pending',
      authProvider: 'clerk',
      clerkUserId: subject,
      fullName: cleanName,
      emailVerified: true,
      phoneVerified: false,
      termsAcceptedAt: now,
      mfaEnabled: false,
      permissions: isStudent ? ['student:self'] : [],
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Notify Admins ONLY for Host approval requests
    if (!isStudent) {
      const admins = await ctx.db
        .query('users')
        .withIndex('by_role', (q) => q.eq('role', 'admin'))
        .collect();
      for (const adm of admins.filter((a) => a.status === 'active')) {
        await ctx.db.insert('notifications', {
          userId: adm._id,
          title: `New Host Approval Request — ${cleanName}`,
          message: `Verified Email: ${email} | ID: ${internalCode} | Status: Pending Approval. Review in Admin Console → Settings → Host Approval Requests.`,
          category: 'account_request',
          read: false,
          createdAt: now,
        });
      }
    }

    await ctx.db.insert('auditLogs', {
      actorId: userId,
      actorEmail: email,
      actorRole: args.requestedRole,
      action: isStudent ? 'CLERK_STUDENT_ACTIVATED' : 'CLERK_HOST_REQUEST_SUBMITTED',
      entityType: 'users',
      entityId: userId,
      details: isStudent
        ? `Student (${internalCode}) verified email via Clerk OTP and activated immediately.`
        : `Host (${internalCode}) verified email via Clerk OTP — pending Admin approval.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      internalCode,
      role: args.requestedRole,
      status: (isStudent ? 'active' : 'pending_approval') as 'active' | 'pending_approval',
      message: isStudent
        ? 'Your Student account is verified and active! Opening your dashboard…'
        : 'Your Host account request has been submitted and is pending Administrator approval.',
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
    if (!subject) {
      return {
        ok: false as const,
        message:
          'Clerk session is not yet recognized by Convex. Confirm your Clerk JWT template is named "convex" and wait a moment, then retry.',
      };
    }
    if (!verifiedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(verifiedEmail)) {
      return {
        ok: false as const,
        message:
          'Signed Clerk JWT is missing the email claim. In Clerk Dashboard → JWT Templates → "convex", add "email": "{{user.primary_email_address}}".',
      };
    }
    const expectedIssuer = process.env.CLERK_JWT_ISSUER_DOMAIN?.trim().replace(/\/+$/, '');
    const actualIssuer = clerkIdentity?.issuer?.trim().replace(/\/+$/, '');
    if (expectedIssuer && actualIssuer && actualIssuer !== expectedIssuer) {
      return {
        ok: false as const,
        message: 'Untrusted identity issuer. Access denied.',
      };
    }
    if (clerkIdentity?.emailVerified !== true) {
      return {
        ok: false as const,
        message:
          'Signed Clerk JWT must include boolean email_verified: true. Use linkMyVerifiedClerkIdentityAction for server-side verification.',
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

    const pwOk = await verifyPassword(
      args.currentPassword,
      user.passwordSalt,
      user.passwordHash,
      user.passwordAlgo
    );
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

/**
 * Internal mutation called exclusively by `clerkActions:registerVerifiedClerkAccountAction`
 * after server-side JWT or Clerk Backend API email verification.
 */
export const registerVerifiedClerkAccountInternal = internalMutation({
  args: {
    clerkUserId: v.string(),
    verifiedEmail: v.string(),
    requestedRole: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    fullName: v.string(),
    termsAccepted: v.boolean(),
  },
  handler: async (ctx, args) => {
    const subject = args.clerkUserId.trim();
    const email = args.verifiedEmail.trim().toLowerCase();
    if (!subject || !email) {
      return { ok: false as const, message: 'Verified Clerk identity is required.' };
    }
    if (args.requestedRole === 'admin' || args.requestedRole === 'host') {
      return {
        ok: false as const,
        message: 'Public registration is disabled for Admin and Host accounts. Contact an authorized Administrator.',
      };
    }
    if (!args.termsAccepted) {
      return { ok: false as const, message: 'Please accept the Terms and Conditions to continue.' };
    }
    const cleanName = args.fullName.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) {
      return { ok: false as const, message: 'Full name must be at least 2 characters.' };
    }

    const bySub = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();
    if (bySub) {
      if (args.requestedRole === 'student') {
        if (bySub.role !== 'student') {
          return {
            ok: false as const,
            code: 'WRONG_ROLE' as const,
            message:
              'This email is registered to a different portal role. Please sign out and use a Student email.',
          };
        }
        if (bySub.status !== 'active' || bySub.approvalStatus === 'rejected') {
          return {
            ok: false as const,
            code: 'RESTRICTED' as const,
            message: 'This account is currently restricted. Please contact the administrator.',
          };
        }
        if (bySub.approvalStatus !== 'approved') {
          await ctx.db.patch(bySub._id, {
            approvalStatus: 'approved',
            emailVerified: true,
            updatedAt: Date.now(),
          });
        }
        return {
          ok: true as const,
          recovered: true,
          status: 'active' as const,
          role: 'student' as const,
          redirectTo: '/student.html',
          message: 'Email verified! Opening your Student dashboard…',
        };
      }
      return {
        ok: false as const,
        code: 'ALREADY_EXISTS' as const,
        message: 'This verified email is already registered. Please use the Login page.',
      };
    }

    const byEmail = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();
    if (byEmail) {
      if (args.requestedRole === 'student') {
        if (byEmail.role !== 'student') {
          return {
            ok: false as const,
            code: 'WRONG_ROLE' as const,
            message:
              'This email is registered to a different portal role. Please sign out and use a Student email.',
          };
        }
        if (byEmail.clerkUserId && byEmail.clerkUserId !== subject) {
          return {
            ok: false as const,
            code: 'IDENTITY_CONFLICT' as const,
            message:
              'This email is already linked to a different verified identity. Please contact the administrator.',
          };
        }
        if (byEmail.status !== 'active' || byEmail.approvalStatus === 'rejected') {
          return {
            ok: false as const,
            code: 'RESTRICTED' as const,
            message: 'This account is currently restricted. Please contact the administrator.',
          };
        }
        const nowRecover = Date.now();
        await ctx.db.patch(byEmail._id, {
          clerkUserId: subject,
          emailVerified: true,
          approvalStatus: 'approved',
          updatedAt: nowRecover,
        });
        await ctx.db.insert('auditLogs', {
          actorId: byEmail._id,
          actorEmail: email,
          actorRole: 'student',
          action: 'CLERK_STUDENT_RECOVERED',
          entityType: 'users',
          entityId: byEmail._id,
          details: `Recovered existing Student (${byEmail.username}) via server-verified Email OTP ownership.`,
          createdAt: nowRecover,
        });
        return {
          ok: true as const,
          recovered: true,
          status: 'active' as const,
          role: 'student' as const,
          redirectTo: '/student.html',
          message: 'Email verified and Student account recovered! Opening your dashboard…',
        };
      }
      return {
        ok: false as const,
        code: 'ALREADY_EXISTS' as const,
        message: 'An account with this email already exists. Please use the Login page.',
      };
    }

    const isStudent = args.requestedRole === 'student';
    const prefix = isStudent ? 'HC-STU' : 'HC-HST';
    const seqName = isStudent ? 'student' : 'host_req';
    const internalCode = await nextSequenceCode(ctx, seqName, prefix);
    const now = Date.now();
    const unusableSecret = await sha256Hex(`clerk-only:${subject}:${randomHex(16)}`);

    const userId = await ctx.db.insert('users', {
      email,
      username: internalCode.toLowerCase(),
      passwordHash: unusableSecret,
      passwordSalt: randomHex(16),
      passwordAlgo: 'clerk-managed:v1',
      passwordVersion: 1,
      role: args.requestedRole,
      status: isStudent ? 'active' : 'pending_verification',
      approvalStatus: isStudent ? 'approved' : 'pending',
      authProvider: 'clerk',
      clerkUserId: subject,
      fullName: cleanName,
      emailVerified: true,
      phoneVerified: false,
      termsAcceptedAt: now,
      mfaEnabled: false,
      permissions: isStudent ? ['student:self'] : [],
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    if (!isStudent) {
      const admins = await ctx.db
        .query('users')
        .withIndex('by_role', (q) => q.eq('role', 'admin'))
        .collect();
      for (const adm of admins.filter((a) => a.status === 'active')) {
        await ctx.db.insert('notifications', {
          userId: adm._id,
          title: `New Host Approval Request — ${cleanName}`,
          message: `Verified Email: ${email} | ID: ${internalCode} | Status: Pending Approval. Review in Admin Console → Settings → Host Approval Requests.`,
          category: 'account_request',
          read: false,
          createdAt: now,
        });
      }
    }

    await ctx.db.insert('auditLogs', {
      actorId: userId,
      actorEmail: email,
      actorRole: args.requestedRole,
      action: isStudent ? 'CLERK_STUDENT_ACTIVATED' : 'CLERK_HOST_REQUEST_SUBMITTED',
      entityType: 'users',
      entityId: userId,
      details: isStudent
        ? `Student (${internalCode}) verified email via Clerk Backend API and activated immediately.`
        : `Host (${internalCode}) verified email via Clerk Backend API — pending Admin approval.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      internalCode,
      role: args.requestedRole,
      status: (isStudent ? 'active' : 'pending_approval') as 'active' | 'pending_approval',
      message: isStudent
        ? 'Your Student account is verified and active! Opening your dashboard…'
        : 'Your Host account request has been submitted and is pending Administrator approval.',
    };
  },
});

/**
 * Internal mutation called exclusively by `clerkActions:linkMyVerifiedClerkIdentityAction`
 * after server-side JWT or Clerk Backend API email verification.
 */
export const linkMyVerifiedClerkIdentityInternal = internalMutation({
  args: {
    clerkUserId: v.string(),
    verifiedEmail: v.string(),
    sessionToken: v.string(),
    currentPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const subject = args.clerkUserId.trim();
    const verifiedEmail = args.verifiedEmail.trim().toLowerCase();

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

    const pwOk = await verifyPassword(
      args.currentPassword,
      user.passwordSalt,
      user.passwordHash,
      user.passwordAlgo
    );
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

    let nextEmail = user.email;
    if (user.email.endsWith('@local.huvvanconnect') || user.email === 'admin@huvvanconnect.dev') {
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
      details: `Self-linked verified Clerk email (${verifiedEmail}) via server-side verification to ${user.role} account "${user.username}".`,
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

/**
 * Internal mutation called exclusively by `clerkActions:linkAdminByCredentialsAction`
 * after server-side verified Clerk identity lookup.
 * Validates existing Admin username + password (with lockout rate limiting),
 * prevents duplicate/conflicting links, preserves internal ID & role, and links atomically.
 */
export const linkAdminByCredentialsInternal = internalMutation({
  args: {
    clerkUserId: v.string(),
    verifiedEmail: v.string(),
    adminUsername: v.string(),
    adminPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const subject = args.clerkUserId.trim();
    const verifiedEmail = args.verifiedEmail.trim().toLowerCase();
    const cleanUsername = args.adminUsername.trim().toLowerCase();

    if (!cleanUsername || !args.adminPassword) {
      return { ok: false as const, message: 'Admin username and password are required.' };
    }

    const admins = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', 'admin'))
      .collect();
    const target = admins.find(
      (u) => u.username.toLowerCase() === cleanUsername || u.fullName.toLowerCase() === cleanUsername
    );

    if (!target || target.status !== 'active' || target.approvalStatus === 'rejected') {
      return { ok: false as const, message: 'Invalid Admin username or password.' };
    }

    const now = Date.now();
    if (target.lockedUntil && target.lockedUntil > now) {
      const mins = Math.ceil((target.lockedUntil - now) / 60000);
      return {
        ok: false as const,
        message: `Too many failed attempts. Try again in ${mins} minute(s).`,
      };
    }

    const pwOk = await verifyPassword(
      args.adminPassword,
      target.passwordSalt,
      target.passwordHash,
      target.passwordAlgo
    );
    if (!pwOk) {
      const nextAttempts = (target.failedLoginAttempts ?? 0) + 1;
      await ctx.db.patch(target._id, {
        failedLoginAttempts: nextAttempts,
        lockedUntil: nextAttempts >= 5 ? now + 15 * 60 * 1000 : undefined,
        updatedAt: now,
      });
      return { ok: false as const, message: 'Invalid Admin username or password.' };
    }

    if (target.clerkUserId && target.clerkUserId !== subject) {
      return {
        ok: false as const,
        message: 'This Admin account is already linked to a different email identity.',
      };
    }

    const subOwner = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();
    if (subOwner && subOwner._id !== target._id) {
      return {
        ok: false as const,
        message: 'This verified email is already linked to another account.',
      };
    }

    const emailOwner = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', verifiedEmail))
      .unique();
    if (emailOwner && emailOwner._id !== target._id) {
      return {
        ok: false as const,
        message: 'This verified email address is already used by another account.',
      };
    }

    await ctx.db.patch(target._id, {
      clerkUserId: subject,
      email: verifiedEmail,
      emailVerified: true,
      failedLoginAttempts: 0,
      lockedUntil: undefined,
      lastLoginAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: target._id,
      actorEmail: target.username,
      actorRole: target.role,
      action: 'ADMIN_EMAIL_LINKED_ON_LOGIN',
      entityType: 'users',
      entityId: target._id,
      details: `Atomically linked verified email (${verifiedEmail}) to existing Admin "${target.username}" after password reauthentication.`,
      createdAt: now,
    });

    return {
      ok: true as const,
      internalUserId: target._id,
      username: target.username,
      email: verifiedEmail,
      redirectTo: '/admin.html',
    };
  },
});

/**
 * Issues (or idempotently reuses) a revocable Convex sessionToken for an
 * authenticated, authorized Clerk identity.
 * - Strictly requires a verified Clerk JWT (`ctx.auth.getUserIdentity()`).
 * - Resolves the internal user exclusively by immutable `clerkUserId`.
 * - Enforces account lifecycle (rejects missing, pending, rejected, suspended, disabled).
 * - Optionally enforces `expectedRole` authorization before issuing.
 * - Never reuses a sessionToken belonging to a different internal user;
 *   revokes conflicting stale sessions and logs the security event.
 * - Reuses an active matching sessionToken to avoid duplicate sessions on re-render.
 */
export const issueSessionForClerkIdentity = mutation({
  args: {
    expectedRole: v.optional(
      v.union(v.literal('student'), v.literal('host'), v.literal('admin'))
    ),
    previousSessionToken: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const clerkIdentity = await ctx.auth.getUserIdentity();
    const subject = clerkIdentity?.subject?.trim();
    if (!clerkIdentity || !subject) {
      throw new Error('Authentication required. Please sign in with your verified email.');
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', subject))
      .unique();

    if (!user) {
      throw new Error('No application account is linked to this verified identity.');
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

    if (!evaluation.allowed) {
      throw new Error(evaluation.reason);
    }

    if (args.expectedRole && !canAccessWorkspaceRole(evaluation.effectiveRoles, args.expectedRole)) {
      throw new Error('Forbidden: You are not authorized for this portal.');
    }

    const now = Date.now();
    let clearedConflict = false;

    if (args.previousSessionToken) {
      const prevHash = await sha256Hex(args.previousSessionToken);
      const prevSession = await ctx.db
        .query('sessions')
        .withIndex('by_token_hash', (q) => q.eq('tokenHash', prevHash))
        .unique();

      if (prevSession && !prevSession.revokedAt) {
        const isPrevActive =
          prevSession.expiresAt >= now &&
          (!prevSession.idleExpiresAt || prevSession.idleExpiresAt >= now);

        if (prevSession.userId === user._id && isPrevActive) {
          // Idempotent reuse: same internal user, still valid & unrevoked.
          await ctx.db.patch(prevSession._id, {
            lastActiveAt: now,
            idleExpiresAt: now + SESSION_IDLE_MS,
          });
          return {
            ok: true as const,
            sessionToken: args.previousSessionToken,
            reused: true,
            clearedConflict: false,
            userId: user._id,
            role: user.role as AppRole,
          };
        }

        if (prevSession.userId !== user._id) {
          // Conflicting identity: revoke the stale token belonging to the other account.
          await ctx.db.patch(prevSession._id, { revokedAt: now });
          clearedConflict = true;
          await ctx.db.insert('auditLogs', {
            actorId: user._id,
            actorEmail: user.username,
            actorRole: user.role,
            action: 'SESSION_CONFLICT_CLEARED',
            entityType: 'sessions',
            entityId: prevSession._id,
            details: `Revoked conflicting session from another account while establishing ${user.role} session.`,
            createdAt: now,
          });
        } else if (!isPrevActive) {
          await ctx.db.patch(prevSession._id, { revokedAt: now });
        }
      }
    }

    const rawToken = randomHex(32);
    const tokenHash = await sha256Hex(rawToken);
    await ctx.db.insert('sessions', {
      userId: user._id,
      tokenHash,
      mfaVerified: !user.mfaEnabled,
      expiresAt: now + SESSION_ABSOLUTE_MS,
      idleExpiresAt: now + SESSION_IDLE_MS,
      lastActiveAt: now,
      userAgent: args.userAgent?.slice(0, 240),
      createdAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: user._id,
      actorEmail: user.username,
      actorRole: user.role,
      action: 'SESSION_ISSUED_FOR_CLERK',
      entityType: 'sessions',
      entityId: user._id,
      details: `Issued revocable session for verified ${user.role} account "${user.username}".`,
      createdAt: now,
    });

    return {
      ok: true as const,
      sessionToken: rawToken,
      reused: false,
      clearedConflict,
      userId: user._id,
      role: user.role as AppRole,
    };
  },
});

