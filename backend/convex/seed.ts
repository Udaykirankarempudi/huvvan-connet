import { internalMutation } from './_generated/server';
import { v } from 'convex/values';
import { hashPassword, isDevSeedAllowed, validatePasswordStrength } from './lib/security';

/**
 * RESTRICTED DEVELOPMENT-ONLY seed helper.
 * - Refuses to run unless APP_ENV is 'development' or 'test' AND ALLOW_DEV_SEED === 'true'.
 * - Contains NO hardcoded passwords; caller must explicitly supply `seedPassword`.
 * - Idempotent: creates or updates ONLY the four confirmed `.dev` test accounts.
 */
export const seedDevData = internalMutation({
  args: {
    seedPassword: v.string(),
    includeSampleEvents: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!isDevSeedAllowed()) {
      throw new Error(
        'Development seeding is disabled. Set ALLOW_DEV_SEED=true and APP_ENV=development in a non-production Convex deployment.'
      );
    }
    validatePasswordStrength(args.seedPassword);

    const now = Date.now();

    const ensureDevUser = async (
      email: string,
      username: string,
      role: 'student' | 'admin' | 'host',
      fullName: string,
      institution = 'HUVVAN Tech Institute'
    ) => {
      const { hash, salt, algorithm, version } = await hashPassword(args.seedPassword);
      const existing = await ctx.db
        .query('users')
        .withIndex('by_email', (q) => q.eq('email', email))
        .unique();

      if (existing) {
        await ctx.db.patch(existing._id, {
          username,
          passwordHash: hash,
          passwordSalt: salt,
          passwordAlgo: algorithm,
          passwordVersion: version,
          role,
          status: 'active',
          emailVerified: true,
          phoneVerified: true,
          failedLoginAttempts: 0,
          lockedUntil: undefined,
          updatedAt: now,
        });
        return existing._id;
      }

      return await ctx.db.insert('users', {
        email,
        username,
        passwordHash: hash,
        passwordSalt: salt,
        passwordAlgo: algorithm,
        passwordVersion: version,
        role,
        status: 'active',
        fullName,
        institution,
        department: 'Computer Science',
        academicYear: role === 'student' ? '3rd Year' : undefined,
        emailVerified: true,
        phoneVerified: true,
        mfaEnabled: false,
        permissions:
          role === 'admin'
            ? ['*']
            : role === 'host'
            ? ['host:checkin']
            : ['student:self'],
        failedLoginAttempts: 0,
        createdAt: now,
        updatedAt: now,
      });
    };

    const adminId = await ensureDevUser('admin@huvvanconnect.dev', 'admin', 'admin', 'Meera Rao (Admin)');
    const hostId = await ensureDevUser('host@huvvanconnect.dev', 'host', 'host', 'Rohan Verma (Host)');
    await ensureDevUser('student@huvvanconnect.dev', 'student', 'student', 'Ananya Iyer', 'BMS Institute of Technology');

    // Separate account initialization from sample event generation.
    // Sample events are NEVER created unless explicitly requested with includeSampleEvents=true.
    if (!args.includeSampleEvents) {
      return { ok: true, accounts: ['admin', 'host', 'student'], sampleEventsCreated: false };
    }

    const ensureEvent = async (
      eventCode: string,
      data: {
        title: string;
        category: 'Hackathon' | 'Workshop' | 'Competition' | 'Summit' | 'Innovation';
        description: string;
        feeInr: number;
        capacity: number;
        mode: 'in_person' | 'online' | 'hybrid';
        venue: string;
      }
    ) => {
      const existing = await ctx.db
        .query('events')
        .withIndex('by_event_code', (q) => q.eq('eventCode', eventCode))
        .unique();
      if (existing) return existing._id;

      const id = await ctx.db.insert('events', {
        eventCode,
        ...data,
        startAt: now + 7 * 24 * 60 * 60 * 1000,
        endAt: now + 8 * 24 * 60 * 60 * 1000,
        registrationOpenAt: now - 24 * 60 * 60 * 1000,
        registrationCloseAt: now + 6 * 24 * 60 * 60 * 1000,
        checkInOpenAt: now - 60 * 60 * 1000,
        checkInCloseAt: now + 10 * 24 * 60 * 60 * 1000,
        registeredCount: 0,
        eligibility: 'Development test fixture — open to verified test students.',
        rules: 'Development test event only.',
        prizes: data.feeInr === 0 ? 'DEV Certificate' : 'DEV Workshop Kit',
        certificateAvailable: true,
        status: 'published',
        createdBy: adminId,
        createdAt: now,
        updatedAt: now,
      });

      await ctx.db.insert('hostAssignments', {
        eventId: id,
        hostUserId: hostId,
        assignedBy: adminId,
        active: true,
        createdAt: now,
      });
      return id;
    };

    const freeId = await ensureEvent('HC-EVT-DEV-FREE', {
      title: 'HUVVAN CONNECT — DEV Free Hackathon',
      category: 'Hackathon',
      description: 'Isolated development test event (Free, offline, capacity 50).',
      feeInr: 0,
      capacity: 50,
      mode: 'in_person',
      venue: 'Innovation Arena (DEV)',
    });

    const paidId = await ensureEvent('HC-EVT-DEV-PAID', {
      title: 'HUVVAN CONNECT — DEV Paid Workshop',
      category: 'Workshop',
      description: 'Isolated development test event (₹499 DEV ONLY, offline, capacity 30). Do NOT send real money.',
      feeInr: 499,
      capacity: 30,
      mode: 'in_person',
      venue: 'Tech Lab 2 (DEV)',
    });

    const existingPayCfg = await ctx.db
      .query('paymentConfig')
      .withIndex('by_scope', (q) => q.eq('scope', 'default'))
      .unique();
    if (!existingPayCfg) {
      await ctx.db.insert('paymentConfig', {
        scope: 'default',
        enabled: true,
        upiId: 'dev-only@upi',
        payeeName: 'HUVVAN CONNECT (DEV TEST ONLY)',
        instructions: 'DEVELOPMENT ONLY — Do NOT send real money. Use synthetic proof fixtures.',
        updatedBy: adminId,
        updatedAt: now,
      });
    }

    return { ok: true, accounts: ['admin', 'host', 'student'], freeEventId: freeId, paidEventId: paidId };
  },
});

/**
 * Safe one-time migration: retires any legacy `super_admin` account by revoking
 * all active sessions, suspending login, and converting role to `admin` so
 * historical audit/event references remain intact.
 */
export const retireLegacySuperAdmin = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const allUsers = await ctx.db.query('users').collect();
    let retired = 0;
    let sessionsRevoked = 0;

    for (const u of allUsers) {
      if ((u.role as string) === 'super_admin' || u.username === 'superadmin') {
        const sessions = await ctx.db
          .query('sessions')
          .withIndex('by_user', (q) => q.eq('userId', u._id))
          .collect();
        for (const s of sessions) {
          if (!s.revokedAt) {
            await ctx.db.patch(s._id, { revokedAt: now });
            sessionsRevoked++;
          }
        }
        await ctx.db.patch(u._id, {
          role: 'admin',
          status: 'suspended',
          permissions: [],
          updatedAt: now,
        });
        retired++;
      } else if (u.role === 'admin') {
        await ctx.db.patch(u._id, {
          permissions: ['*'],
          updatedAt: now,
        });
      }
    }

    if (retired > 0) {
      await ctx.db.insert('auditLogs', {
        actorEmail: 'system',
        actorRole: 'system',
        action: 'LEGACY_SUPER_ADMIN_RETIRED',
        entityType: 'users',
        details: `Retired ${retired} legacy superadmin account(s), revoked ${sessionsRevoked} session(s). Historical records preserved.`,
        createdAt: now,
      });
    }
    return { ok: true, retired, sessionsRevoked };
  },
});
