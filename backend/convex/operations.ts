import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { hashPassword, requireSession, writeAuditLog } from './lib/security';
import { recordStudentStatusChangeAggregate } from './lib/studentAggregates';

const SHEET_TABS = [
  'Students',
  'Events',
  'Registrations',
  'Payments',
  'Tickets',
  'Attendance',
  'Hosts',
  'Refunds',
];

export const getAdminDashboardMetrics = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const [events, users, registrations, payments, refunds, tickets, attendance] = await Promise.all([
      ctx.db.query('events').collect(),
      ctx.db.query('users').collect(),
      ctx.db.query('registrations').collect(),
      ctx.db.query('payments').collect(),
      ctx.db.query('refunds').collect(),
      ctx.db.query('tickets').collect(),
      ctx.db.query('attendance').collect(),
    ]);

    const students = users.filter((u) => u.role === 'student');
    const pendingApprovals = registrations.filter((r) => r.status === 'pending').length;
    const awaitingPayments = payments.filter((p) => p.status === 'under_review').length;
    const verifiedGross = payments
      .filter((p) => p.status === 'verified')
      .reduce((s, p) => s + (p.verifiedAmountInr ?? p.reportedAmountInr), 0);
    const completedRefunds = refunds.reduce((s, r) => s + r.amountInr, 0);
    const netRevenue = Math.max(0, Math.round(verifiedGross) - Math.round(completedRefunds));
    const issuedTickets = tickets.filter((t) => t.status === 'issued').length;
    const attendanceRate = issuedTickets > 0 ? Math.round((attendance.length / issuedTickets) * 100) : 0;

    const eventPerformance = events.slice(0, 6).map((e) => ({
      label: e.title,
      value: registrations.filter((r) => r.eventId === e._id && r.status !== 'cancelled').length,
    }));

    const recentLogs = await ctx.db
      .query('auditLogs')
      .withIndex('by_created_at')
      .order('desc')
      .take(6);

    return {
      totalEvents: events.length,
      totalStudents: students.length,
      totalRegistrations: registrations.length,
      pendingApprovals,
      awaitingPayments,
      verifiedGross,
      completedRefunds,
      netRevenue,
      attendanceRate,
      issuedTickets,
      checkedInCount: attendance.length,
      eventPerformance,
      recentActivity: recentLogs,
    };
  },
});

export const listMyNotifications = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken);
    const items = await ctx.db
      .query('notifications')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .order('desc')
      .take(200);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const markNotificationRead = mutation({
  args: { sessionToken: v.string(), notificationId: v.id('notifications') },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken);
    const n = await ctx.db.get(args.notificationId);
    if (!n || n.userId !== user._id) throw new Error('Notification not found.');
    await ctx.db.patch(args.notificationId, { read: true });
    return { ok: true };
  },
});

export const markAllNotificationsRead = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken);
    const items = await ctx.db
      .query('notifications')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();
    let updated = 0;
    for (const item of items) {
      if (!item.read) {
        await ctx.db.patch(item._id, { read: true });
        updated++;
      }
    }
    return { updated };
  },
});

/**
 * Marks unread notifications for a specific Student sidebar category as read
 * up to `upToCreatedAt` so updates arriving concurrently are never cleared.
 * Preserves all notification history and enforces strict per-Student ownership.
 */
export const markNotificationsByCategoryRead = mutation({
  args: {
    sessionToken: v.string(),
    tab: v.union(
      v.literal('events'),
      v.literal('students'),
      v.literal('registrations'),
      v.literal('payments'),
      v.literal('refunds'),
      v.literal('tickets'),
      v.literal('digital_tickets'),
      v.literal('hosts'),
      v.literal('attendance'),
      v.literal('notifications')
    ),
    upToCreatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken);
    const cutoff = args.upToCreatedAt ?? Date.now();
    const categoryMap: Record<string, string[] | null> = {
      events: ['event', 'event_assignment', 'host_assignment'],
      students: ['student_account'],
      registrations: ['registration'],
      payments: ['payment'],
      refunds: ['refund'],
      tickets: ['ticket', 'attendance'],
      digital_tickets: ['ticket'],
      hosts: ['host_assignment', 'account_request'],
      attendance: ['attendance'],
      notifications: null, // All categories
    };
    const allowedCats = categoryMap[args.tab];
    const items = await ctx.db
      .query('notifications')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    let updated = 0;
    for (const item of items) {
      if (item.read) continue;
      if (item.createdAt > cutoff) continue;
      if (allowedCats && !allowedCats.includes(item.category)) continue;
      await ctx.db.patch(item._id, { read: true });
      updated++;
    }
    return { updated };
  },
});

export const listMyAttendanceHistory = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['student']);
    const records = await ctx.db
      .query('attendance')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();
    return Promise.all(
      records
        .sort((a, b) => b.checkedInAt - a.checkedInAt)
        .map(async (rec) => {
          const event = await ctx.db.get(rec.eventId);
          const ticket = await ctx.db.get(rec.ticketId);
          return {
            _id: rec._id,
            eventTitle: event?.title ?? 'Event',
            eventStartAt: event?.startAt ?? 0,
            ticketCode: ticket?.ticketCode ?? '',
            checkedInAt: rec.checkedInAt,
            method: rec.method,
          };
        })
    );
  },
});

export const sendAnnouncement = mutation({
  args: {
    sessionToken: v.string(),
    title: v.string(),
    message: v.string(),
    targetAudience: v.union(
      v.literal('active_students'),
      v.literal('event_participants'),
      v.literal('approved_students'),
      v.literal('pending_payments'),
      v.literal('verified_payments'),
      v.literal('assigned_hosts')
    ),
    eventId: v.optional(v.id('events')),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const now = Date.now();
    const recipientIds = new Set<string>();

    if (args.targetAudience === 'active_students') {
      const students = await ctx.db.query('users').withIndex('by_role', (q) => q.eq('role', 'student')).collect();
      students.filter((s) => s.status === 'active').forEach((s) => recipientIds.add(s._id));
    } else if (args.targetAudience === 'assigned_hosts') {
      const hosts = await ctx.db.query('hostAssignments').collect();
      hosts
        .filter((h) => h.active && (!args.eventId || h.eventId === args.eventId))
        .forEach((h) => recipientIds.add(h.hostUserId));
    } else {
      const regs = args.eventId
        ? await ctx.db.query('registrations').withIndex('by_event', (q) => q.eq('eventId', args.eventId!)).collect()
        : await ctx.db.query('registrations').collect();
      for (const r of regs) {
        if (args.targetAudience === 'event_participants' && r.status !== 'cancelled') recipientIds.add(r.userId);
        if (args.targetAudience === 'approved_students' && r.status === 'approved') recipientIds.add(r.userId);
        if (args.targetAudience === 'pending_payments' && (r.paymentStatus === 'awaiting_submission' || r.paymentStatus === 'under_review')) recipientIds.add(r.userId);
        if (args.targetAudience === 'verified_payments' && r.paymentStatus === 'verified') recipientIds.add(r.userId);
      }
    }

    for (const uid of recipientIds) {
      await ctx.db.insert('notifications', {
        userId: uid as any,
        title: args.title.trim(),
        message: args.message.trim(),
        category: 'announcement',
        read: false,
        createdAt: now,
      });
    }

    await ctx.db.insert('announcements', {
      title: args.title.trim(),
      message: args.message.trim(),
      targetAudience: args.targetAudience,
      eventId: args.eventId,
      recipientCount: recipientIds.size,
      sentBy: user._id,
      createdAt: now,
    });

    await writeAuditLog(ctx, user, 'ANNOUNCEMENT_SENT', 'announcements', undefined, `Sent to ${recipientIds.size} recipients (${args.targetAudience})`);
    return { recipientCount: recipientIds.size };
  },
});

export const listUsersByRole = query({
  args: {
    sessionToken: v.string(),
    role: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const users = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', args.role))
      .collect();
    return users
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((u) => ({
        _id: u._id,
        email: u.email,
        username: u.username,
        fullName: u.fullName,
        phone: u.phone ?? '',
        institution: u.institution ?? '',
        department: u.department ?? '',
        academicYear: u.academicYear ?? '',
        role: u.role,
        status: u.status,
        approvalStatus: u.approvalStatus ?? (u.status === 'pending_verification' ? 'pending' : 'approved'),
        authProvider: u.authProvider ?? 'legacy',
        clerkLinked: Boolean(u.clerkUserId),
        hasPassword: Boolean(u.passwordHash && u.passwordAlgo !== 'clerk-managed:v1'),
        emailVerified: u.emailVerified,
        phoneVerified: u.phoneVerified,
        createdAt: u.createdAt,
      }));
  },
});

export const createStaffAccount = mutation({
  args: {
    sessionToken: v.string(),
    fullName: v.string(),
    email: v.string(),
    username: v.string(),
    password: v.string(),
    role: v.union(v.literal('host'), v.literal('admin')),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const email = args.email.trim().toLowerCase();
    const exists = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', email)).unique();
    if (exists) throw new Error('Account with this email already exists.');
    const { hash, salt } = await hashPassword(args.password);
    const now = Date.now();
    const id = await ctx.db.insert('users', {
      email,
      username: args.username.trim().toLowerCase(),
      passwordHash: hash,
      passwordSalt: salt,
      role: args.role,
      status: 'active',
      fullName: args.fullName.trim(),
      emailVerified: true,
      phoneVerified: true,
      mfaEnabled: false,
      permissions: args.role === 'admin' ? ['*'] : ['host:checkin'],
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });
    await writeAuditLog(ctx, user, 'STAFF_CREATED', 'users', id, `Created ${args.role} account ${email}`);
    return { userId: id };
  },
});

export const toggleUserSuspension = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id('users'),
    suspend: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error('User not found.');
    // Protect final active Admin account
    if (target.role === 'admin' && args.suspend) {
      const admins = await ctx.db.query('users').withIndex('by_role', (q) => q.eq('role', 'admin')).collect();
      const activeAdmins = admins.filter((a) => a.status === 'active');
      if (activeAdmins.length <= 1) {
        throw new Error('Cannot suspend the final active Admin account.');
      }
    }
    const oldStatus = target.status;
    const newStatus = args.suspend ? 'suspended' : 'active';
    await ctx.db.patch(target._id, {
      status: newStatus,
      updatedAt: Date.now(),
    });
    if (target.role === 'student') {
      await recordStudentStatusChangeAggregate(ctx, {
        oldStatus,
        newStatus,
        institution: target.institution,
        department: target.department,
      });
    }
    if (args.suspend) {
      const sessions = await ctx.db.query('sessions').withIndex('by_user', (q) => q.eq('userId', target._id)).collect();
      for (const s of sessions) {
        await ctx.db.patch(s._id, { revokedAt: Date.now() });
      }
    }
    await writeAuditLog(ctx, user, args.suspend ? 'USER_SUSPENDED' : 'USER_REACTIVATED', 'users', target._id, target.email);
    return { ok: true };
  },
});

export const listAuditLogs = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const logs = await ctx.db.query('auditLogs').withIndex('by_created_at').order('desc').take(100);
    return logs;
  },
});

export const getSheetsIntegration = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const config = await ctx.db.query('sheetsConfig').withIndex('by_key', (q) => q.eq('key', 'primary')).unique();
    const jobs = await ctx.db.query('syncJobs').order('desc').take(24);
    return { config, jobs, tabs: SHEET_TABS };
  },
});

export const saveSheetsConfig = mutation({
  args: {
    sessionToken: v.string(),
    spreadsheetId: v.string(),
    enabled: v.boolean(),
    autoSync: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const existing = await ctx.db.query('sheetsConfig').withIndex('by_key', (q) => q.eq('key', 'primary')).unique();
    const payload = {
      key: 'primary',
      spreadsheetId: args.spreadsheetId.trim(),
      enabled: args.enabled,
      autoSync: args.autoSync,
      updatedBy: user._id,
      updatedAt: Date.now(),
    };
    if (existing) await ctx.db.patch(existing._id, payload);
    else await ctx.db.insert('sheetsConfig', payload);
    await writeAuditLog(ctx, user, 'SHEETS_CONFIG_UPDATED', 'sheetsConfig', 'primary', `enabled=${args.enabled}`);
    return { ok: true };
  },
});

export const queueSheetsSync = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const config = await ctx.db.query('sheetsConfig').withIndex('by_key', (q) => q.eq('key', 'primary')).unique();
    if (!config || !config.spreadsheetId) {
      throw new Error('Configure a private Spreadsheet ID before running sync.');
    }
    const now = Date.now();
    // Safe reporting snapshot only — never exports passwords, OTPs, sessions, ticket tokens or private URLs
    for (const tabName of SHEET_TABS) {
      await ctx.db.insert('syncJobs', {
        tabName,
        status: 'queued',
        triggeredBy: user._id,
        createdAt: now,
      });
    }
    await ctx.db.patch(config._id, { lastSyncAt: now, lastSyncStatus: 'queued', updatedAt: now });
    await writeAuditLog(ctx, user, 'SHEETS_SYNC_QUEUED', 'sheetsConfig', 'primary', `Queued ${SHEET_TABS.length} reporting tabs`);
    return { queuedTabs: SHEET_TABS.length };
  },
});

