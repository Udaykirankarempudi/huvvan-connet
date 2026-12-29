import { internalMutation, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { nextStudentId, requireSession, writeAuditLog } from './lib/security';
import {
  recordStudentCreatedAggregate,
  recordStudentStatusChangeAggregate,
  toUtcDateKey,
} from './lib/studentAggregates';

function sanitizeStudentRow(u: any) {
  return {
    _id: u._id,
    studentId: u.studentId ?? u.username.toUpperCase(),
    fullName: u.fullName,
    loginName: u.loginNameKey ?? u.fullName,
    email: u.email.endsWith('.huvvanconnect') ? '' : u.email,
    phone: u.phone ?? '',
    institution: u.institution ?? '',
    department: u.department ?? '',
    academicYear: u.academicYear ?? '',
    status: u.status,
    approvalStatus: u.approvalStatus ?? 'approved',
    emailVerified: u.emailVerified,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

/**
 * O(1) Scalable Admin Student analytics backed by `studentStatsBuckets`.
 * Reads at most ~47 small aggregate documents (~4 KB) regardless of total Student count.
 * Eliminates the 13.72 MB `.collect()` scan observed at 10,000 Students.
 */
export const getStudentAnalytics = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const thirtyDaysAgoKey = toUtcDateKey(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [globalBucket, recentBuckets, topInstBuckets, topDeptBuckets] = await Promise.all([
      ctx.db
        .query('studentStatsBuckets')
        .withIndex('by_kind_key', (q) => q.eq('kind', 'global').eq('bucketKey', 'all'))
        .unique(),
      ctx.db
        .query('studentStatsBuckets')
        .withIndex('by_kind_key', (q) =>
          q.eq('kind', 'daily_signup').gte('bucketKey', thirtyDaysAgoKey)
        )
        .collect(),
      ctx.db
        .query('studentStatsBuckets')
        .withIndex('by_kind_active', (q) => q.eq('kind', 'institution'))
        .order('desc')
        .take(8),
      ctx.db
        .query('studentStatsBuckets')
        .withIndex('by_kind_active', (q) => q.eq('kind', 'department'))
        .order('desc')
        .take(8),
    ]);

    const recent30d = recentBuckets.reduce((sum, b) => sum + b.total, 0);

    return {
      total: globalBucket?.total ?? 0,
      active: globalBucket?.active ?? 0,
      suspended: globalBucket?.suspended ?? 0,
      pending: globalBucket?.pending ?? 0,
      recent30d,
      topColleges: topInstBuckets
        .filter((b) => b.active > 0)
        .map((b) => ({ name: b.displayLabel, count: b.active })),
      topDepartments: topDeptBuckets
        .filter((b) => b.active > 0)
        .map((b) => ({ name: b.displayLabel, count: b.active })),
      aggregateBacked: Boolean(globalBucket),
    };
  },
});

/**
 * Admin-only, bounded, resumable, idempotent aggregate backfill & reconciliation.
 * Pass `reset: true` on the first batch, then pass `continueCursor` until `isDone: true`.
 */
export const reconcileStudentAggregatesAdmin = mutation({
  args: {
    sessionToken: v.string(),
    reset: v.optional(v.boolean()),
    cursor: v.optional(v.union(v.string(), v.null())),
    batchSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user: admin } = await requireSession(ctx, args.sessionToken, ['admin']);
    const numItems = Math.min(Math.max(args.batchSize ?? 250, 10), 500);

    if (args.reset && !args.cursor) {
      const oldBuckets = await ctx.db
        .query('studentStatsBuckets')
        .take(500);
      for (const b of oldBuckets) {
        await ctx.db.delete(b._id);
      }
      if (oldBuckets.length === 500) {
        return {
          processed: 0,
          isDone: false,
          continueCursor: null,
          resetPending: true,
        };
      }
    }

    const page = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', 'student'))
      .paginate({ cursor: args.cursor ?? null, numItems });

    for (const s of page.page) {
      await recordStudentCreatedAggregate(ctx, {
        status: s.status,
        createdAt: s.createdAt,
        institution: s.institution,
        department: s.department,
      });
    }

    if (page.isDone) {
      await writeAuditLog(
        ctx,
        admin,
        'STUDENT_AGGREGATES_RECONCILED',
        'studentStatsBuckets',
        'global:all',
        `Completed bounded aggregate reconciliation batch (${page.page.length} final records).`
      );
    }

    return {
      processed: page.page.length,
      isDone: page.isDone,
      continueCursor: page.isDone ? null : page.continueCursor,
      resetPending: false,
    };
  },
});

/**
 * Server-side cursor-paginated Student directory for 1,000–10,000+ Students.
 * Never returns password hashes, salts, or session tokens.
 */
export const listStudentsPaginated = query({
  args: {
    sessionToken: v.string(),
    search: v.optional(v.string()),
    status: v.optional(v.union(v.literal('all'), v.literal('active'), v.literal('suspended'))),
    sort: v.optional(v.union(v.literal('newest'), v.literal('oldest'))),
    cursor: v.optional(v.union(v.string(), v.null())),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const pageSize = Math.min(Math.max(args.limit ?? 25, 10), 100);
    const searchTerm = args.search?.trim() ?? '';
    const statusFilter = args.status && args.status !== 'all' ? args.status : undefined;

    // Exact Student ID lookup shortcut (O(log n)) supporting both HC-S2026-01 and legacy HC-STU-...
    const upperSearch = searchTerm.toUpperCase();
    if (upperSearch.startsWith('HC-S') || upperSearch.startsWith('HC-STU-')) {
      const exact = await ctx.db
        .query('users')
        .withIndex('by_student_id', (q) => q.eq('studentId', upperSearch))
        .unique();
      if (exact && exact.role === 'student') {
        return {
          items: [sanitizeStudentRow(exact)],
          continueCursor: null,
          isDone: true,
        };
      }
      // Fallback to legacy username index
      const byUsername = await ctx.db
        .query('users')
        .withIndex('by_username', (q) => q.eq('username', searchTerm.toLowerCase()))
        .unique();
      return {
        items: byUsername && byUsername.role === 'student' ? [sanitizeStudentRow(byUsername)] : [],
        continueCursor: null,
        isDone: true,
      };
    }

    // Server-side full-text search index across fullName
    if (searchTerm.length >= 2) {
      const results = await ctx.db
        .query('users')
        .withSearchIndex('search_students', (q) => {
          let builder = q.search('fullName', searchTerm).eq('role', 'student');
          if (statusFilter) builder = builder.eq('status', statusFilter);
          return builder;
        })
        .paginate({ cursor: args.cursor ?? null, numItems: pageSize });

      return {
        items: results.page.map(sanitizeStudentRow),
        continueCursor: results.isDone ? null : results.continueCursor,
        isDone: results.isDone,
      };
    }

    // Standard indexed cursor pagination sorted by registration date
    const order = args.sort === 'oldest' ? 'asc' : 'desc';
    const baseQuery = statusFilter
      ? ctx.db
          .query('users')
          .withIndex('by_role_status', (q) =>
            q.eq('role', 'student').eq('status', statusFilter)
          )
          .order(order)
      : ctx.db
          .query('users')
          .withIndex('by_role_created_at', (q) => q.eq('role', 'student'))
          .order(order);

    const results = await baseQuery.paginate({
      cursor: args.cursor ?? null,
      numItems: pageSize,
    });

    return {
      items: results.page.map(sanitizeStudentRow),
      continueCursor: results.isDone ? null : results.continueCursor,
      isDone: results.isDone,
    };
  },
});

/**
 * Fetch a single Student's isolated details & activity history (Admin-only).
 */
export const getStudentDetailsAdmin = query({
  args: {
    sessionToken: v.string(),
    userId: v.id('users'),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const user = await ctx.db.get(args.userId);
    if (!user || user.role !== 'student') return null;

    const [registrations, payments, tickets, attendance] = await Promise.all([
      ctx.db
        .query('registrations')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .collect(),
      ctx.db
        .query('payments')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .collect(),
      ctx.db
        .query('tickets')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .collect(),
      ctx.db
        .query('attendance')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .collect(),
    ]);

    return {
      student: sanitizeStudentRow(user),
      registrations: registrations.map((r) => ({
        _id: r._id,
        registrationCode: r.registrationCode,
        status: r.status,
        paymentStatus: r.paymentStatus,
        feeSnapshotInr: r.feeSnapshotInr,
        createdAt: r.createdAt,
      })),
      payments: payments.map((p) => ({
        _id: p._id,
        utrReference: p.utrReference,
        reportedAmountInr: p.reportedAmountInr,
        verifiedAmountInr: p.verifiedAmountInr,
        status: p.status,
        paymentDate: p.paymentDate,
        createdAt: p.createdAt,
      })),
      tickets: tickets.map((t) => ({
        _id: t._id,
        ticketCode: t.ticketCode,
        status: t.status,
        issuedAt: t.issuedAt,
      })),
      attendance: attendance.map((a) => ({
        _id: a._id,
        method: a.method,
        checkedInAt: a.checkedInAt,
      })),
    };
  },
});

/**
 * Suspend or reactivate a Student account.
 * Suspending immediately revokes all active sessions.
 * Reactivating never restores revoked sessions.
 */
export const setStudentStatusAdmin = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id('users'),
    status: v.union(v.literal('active'), v.literal('suspended')),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user: admin } = await requireSession(ctx, args.sessionToken, ['admin']);
    const target = await ctx.db.get(args.userId);
    if (!target || target.role !== 'student') {
      throw new Error('Student account not found.');
    }

    const now = Date.now();
    const oldStatus = target.status;
    await ctx.db.patch(target._id, {
      status: args.status,
      updatedAt: now,
    });
    await recordStudentStatusChangeAggregate(ctx, {
      oldStatus,
      newStatus: args.status,
      institution: target.institution,
      department: target.department,
    });

    let revokedCount = 0;
    if (args.status === 'suspended') {
      const sessions = await ctx.db
        .query('sessions')
        .withIndex('by_user', (q) => q.eq('userId', target._id))
        .collect();
      for (const s of sessions) {
        if (!s.revokedAt) {
          await ctx.db.patch(s._id, { revokedAt: now });
          revokedCount++;
        }
      }
    }

    await writeAuditLog(
      ctx,
      admin,
      args.status === 'suspended' ? 'STUDENT_SUSPENDED' : 'STUDENT_REACTIVATED',
      'users',
      target._id,
      `${target.studentId ?? target.username} set to ${args.status}${revokedCount ? ` (${revokedCount} session(s) revoked)` : ''}${args.reason ? `: ${args.reason}` : ''}`
    );

    return { ok: true as const, status: args.status, revokedSessions: revokedCount };
  },
});

/**
 * Export sanitized Student directory rows for authorized Admin CSV download.
 */
export const exportStudentsCsvAdmin = query({
  args: {
    sessionToken: v.string(),
    status: v.optional(v.union(v.literal('all'), v.literal('active'), v.literal('suspended'))),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const statusFilter = args.status && args.status !== 'all' ? args.status : undefined;

    const rows = statusFilter
      ? await ctx.db
          .query('users')
          .withIndex('by_role_status', (q) =>
            q.eq('role', 'student').eq('status', statusFilter)
          )
          .order('desc')
          .take(5000)
      : await ctx.db
          .query('users')
          .withIndex('by_role_created_at', (q) => q.eq('role', 'student'))
          .order('desc')
          .take(5000);

    return rows.map((u) => ({
      studentId: u.studentId ?? u.username.toUpperCase(),
      fullName: u.fullName,
      loginName: u.loginNameKey ?? u.fullName,
      institution: u.institution ?? '',
      department: u.department ?? '',
      academicYear: u.academicYear ?? '',
      status: u.status,
      registeredAt: new Date(u.createdAt).toISOString(),
    }));
  },
});

/**
 * Admin-only count of Students whose public Student ID is not yet formatted as `HC-S{YYYY}-{NN+}`.
 */
export const countLegacyStudentIdsAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const newFormatRe = /^HC-S\d{4}-\d{2,}$/;
    const students = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', 'student'))
      .take(1000);
    const eligible = students.filter((s) => !newFormatRe.test(s.studentId ?? '')).length;
    return { eligible };
  },
});

/**
 * Admin-only in-place migration of existing Student IDs to `HC-S{YEAR}-{SEQ}`.
 * Preserves internal `_id`, `username` (backward-compatible lookup), and all related records.
 * Skips any Student already formatted as `HC-S{YYYY}-{NN+}`.
 */
export const migrateStudentIdsToNewFormatAdmin = mutation({
  args: {
    sessionToken: v.string(),
    batchSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user: admin } = await requireSession(ctx, args.sessionToken, ['admin']);
    const limit = Math.min(Math.max(args.batchSize ?? 100, 1), 500);
    const students = await ctx.db
      .query('users')
      .withIndex('by_role_created_at', (q) => q.eq('role', 'student'))
      .order('asc')
      .take(limit);

    const newFormatRe = /^HC-S\d{4}-\d{2,}$/;
    const migrated: Array<{ oldId: string; newId: string }> = [];

    for (const s of students) {
      const current = s.studentId ?? '';
      if (newFormatRe.test(current)) continue;
      const newId = await nextStudentId(ctx, s.createdAt);
      await ctx.db.patch(s._id, {
        studentId: newId,
        updatedAt: Date.now(),
      });
      migrated.push({ oldId: current || s.username.toUpperCase(), newId });
    }

    if (migrated.length > 0) {
      await writeAuditLog(
        ctx,
        admin,
        'STUDENT_IDS_MIGRATED',
        'users',
        undefined,
        `Migrated ${migrated.length} Student ID(s) to HC-S{YEAR}-{SEQ} format.`
      );
    }

    return { ok: true as const, migratedCount: migrated.length, migrated };
  },
});

/**
 * CLI-only internal migration helper (never callable by public clients).
 * Used exclusively by authorized deployment administrators via `npx convex run`.
 */
export const migrateStudentIdsInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const students = await ctx.db
      .query('users')
      .withIndex('by_role_created_at', (q) => q.eq('role', 'student'))
      .order('asc')
      .take(500);

    const newFormatRe = /^HC-S\d{4}-\d{2,}$/;
    const migrated: Array<{ fullName: string; oldId: string; newId: string }> = [];

    for (const s of students) {
      const current = s.studentId ?? '';
      if (newFormatRe.test(current)) continue;
      const newId = await nextStudentId(ctx, s.createdAt);
      await ctx.db.patch(s._id, {
        studentId: newId,
        updatedAt: Date.now(),
      });
      migrated.push({ fullName: s.fullName, oldId: current || s.username.toUpperCase(), newId });
    }

    if (migrated.length > 0) {
      await ctx.db.insert('auditLogs', {
        actorEmail: 'authorized-cli-migration',
        actorRole: 'admin',
        action: 'STUDENT_IDS_MIGRATED',
        entityType: 'users',
        details: `Migrated ${migrated.length} Student ID(s) in creation order to HC-S{YEAR}-{SEQ}.`,
        createdAt: Date.now(),
      });
    }

    return { ok: true as const, migratedCount: migrated.length, migrated };
  },
});

