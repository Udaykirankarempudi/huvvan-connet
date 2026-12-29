import { internalMutation, MutationCtx, query } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import {
  buildScheduleUpdatedNotificationMessage,
  DEFAULT_REMINDER_INTERVALS_MINUTES,
  formatTime12hIst,
  formatTimestampIst,
} from './lib/eventSchedule';
import { requireSession } from './lib/security';

const MAX_NOTIFICATIONS_PER_BATCH = 500;

export async function insertNotificationIdempotent(
  ctx: MutationCtx,
  input: {
    userId: Id<'users'>;
    title: string;
    message: string;
    category: string;
    dedupeKey: string;
    createdAt: number;
  }
): Promise<boolean> {
  const existing = await ctx.db
    .query('notifications')
    .withIndex('by_user_dedupe', (q) =>
      q.eq('userId', input.userId).eq('dedupeKey', input.dedupeKey)
    )
    .unique();
  if (existing) return false;
  await ctx.db.insert('notifications', {
    userId: input.userId,
    title: input.title,
    message: input.message,
    category: input.category,
    read: false,
    dedupeKey: input.dedupeKey,
    createdAt: input.createdAt,
  });
  return true;
}

export async function cancelOutdatedEventReminders(
  ctx: MutationCtx,
  eventId: Id<'events'>
): Promise<number> {
  const active = await ctx.db
    .query('eventReminders')
    .withIndex('by_event_status', (q) => q.eq('eventId', eventId).eq('status', 'scheduled'))
    .collect();

  let cancelled = 0;
  for (const row of active) {
    if (row.scheduledFunctionId) {
      try {
        await ctx.scheduler.cancel(row.scheduledFunctionId);
      } catch {
        // Function may have already executed or been cleared
      }
    }
    await ctx.db.patch(row._id, { status: 'invalidated' });
    cancelled++;
  }
  return cancelled;
}

export async function scheduleEventRemindersForVersion(
  ctx: MutationCtx,
  input: {
    eventId: Id<'events'>;
    scheduleVersion: number;
    programStartAt?: number;
    eventStatus: string;
    now: number;
  }
): Promise<{ cancelled: number; scheduled: number }> {
  const cancelled = await cancelOutdatedEventReminders(ctx, input.eventId);
  if (
    !input.programStartAt ||
    input.eventStatus === 'cancelled' ||
    input.eventStatus === 'completed'
  ) {
    return { cancelled, scheduled: 0 };
  }

  let scheduled = 0;
  for (const intervalMinutes of DEFAULT_REMINDER_INTERVALS_MINUTES) {
    const triggerAt = input.programStartAt - intervalMinutes * 60 * 1000;
    if (triggerAt <= input.now) continue;

    const reminderId = await ctx.db.insert('eventReminders', {
      eventId: input.eventId,
      scheduleVersion: input.scheduleVersion,
      intervalMinutes,
      triggerAt,
      status: 'scheduled',
      createdAt: input.now,
    });
    const scheduledFunctionId = await ctx.scheduler.runAt(
      triggerAt,
      internal.scheduleSync.deliverScheduledReminder,
      { reminderId }
    );
    await ctx.db.patch(reminderId, { scheduledFunctionId });
    scheduled++;
  }

  return { cancelled, scheduled };
}

export async function notifyScheduleChange(
  ctx: MutationCtx,
  input: {
    eventId: Id<'events'>;
    eventTitle: string;
    scheduleVersion: number;
    actorUserId: Id<'users'>;
    action: 'added' | 'updated' | 'removed';
    sessionTitle?: string;
    previousDate?: string;
    previousStartTime?: string;
    previousEndTime?: string;
    newDate?: string;
    newStartTime?: string;
    newEndTime?: string;
    checkInOpenAt?: number;
    now: number;
  }
): Promise<{ studentsNotified: number; hostsNotified: number; adminsNotified: number }> {
  const title = 'Program Schedule Updated';
  const studentMessage = buildScheduleUpdatedNotificationMessage({
    eventTitle: input.eventTitle,
    sessionTitle: input.sessionTitle,
    previousDate: input.previousDate,
    previousStartTime: input.previousStartTime,
    previousEndTime: input.previousEndTime,
    newDate: input.newDate,
    newStartTime: input.newStartTime,
    newEndTime: input.newEndTime,
    checkInOpenAt: input.checkInOpenAt,
    action: input.action,
  });

  const hostSummaryParts = [
    `Schedule updated for assigned event ${input.eventTitle}${input.sessionTitle ? ` (${input.sessionTitle})` : ''}.`,
  ];
  if (input.previousStartTime) {
    hostSummaryParts.push(`Previous Start: ${formatTime12hIst(input.previousStartTime)}.`);
  }
  if (input.newStartTime) {
    hostSummaryParts.push(`Updated Start: ${formatTime12hIst(input.newStartTime)}.`);
  }
  hostSummaryParts.push(
    `Check-In Opens: ${input.checkInOpenAt ? formatTimestampIst(input.checkInOpenAt) : 'Pending Program Schedule'}.`
  );
  const hostMessage = hostSummaryParts.join(' ');

  // 1. Collect issued ticket holders for this event (bounded per event)
  const tickets = await ctx.db
    .query('tickets')
    .withIndex('by_event', (q) => q.eq('eventId', input.eventId))
    .collect();
  const ticketUserIds = new Set<string>(
    tickets.filter((t) => t.status === 'issued').map((t) => String(t.userId))
  );

  // 2. Notify eligible registered Students (exclude cancelled & rejected)
  const regs = await ctx.db
    .query('registrations')
    .withIndex('by_event', (q) => q.eq('eventId', input.eventId))
    .collect();
  const eligibleStudentIds = new Set<string>();
  for (const r of regs) {
    if (r.status === 'cancelled' || r.status === 'rejected') continue;
    eligibleStudentIds.add(String(r.userId));
  }
  for (const uid of ticketUserIds) eligibleStudentIds.add(uid);

  let studentsNotified = 0;
  let processed = 0;
  for (const uid of eligibleStudentIds) {
    if (processed >= MAX_NOTIFICATIONS_PER_BATCH) break;
    processed++;
    const userId = uid as Id<'users'>;
    const category = ticketUserIds.has(uid) ? 'ticket' : 'event';
    const created = await insertNotificationIdempotent(ctx, {
      userId,
      title,
      message: studentMessage,
      category,
      dedupeKey: `sched:${input.eventId}:v${input.scheduleVersion}:student:${uid}`,
      createdAt: input.now,
    });
    if (created) studentsNotified++;
  }

  // 3. Notify assigned active Hosts
  const assignments = await ctx.db
    .query('hostAssignments')
    .withIndex('by_event', (q) => q.eq('eventId', input.eventId))
    .collect();
  let hostsNotified = 0;
  for (const a of assignments) {
    if (!a.active) continue;
    const created = await insertNotificationIdempotent(ctx, {
      userId: a.hostUserId,
      title,
      message: hostMessage,
      category: 'event',
      dedupeKey: `sched:${input.eventId}:v${input.scheduleVersion}:host:${a.hostUserId}`,
      createdAt: input.now,
    });
    if (created) hostsNotified++;
  }

  // 4. Notify other authorized active Admins
  const admins = await ctx.db
    .query('users')
    .withIndex('by_role', (q) => q.eq('role', 'admin'))
    .collect();
  let adminsNotified = 0;
  for (const adm of admins) {
    if (adm._id === input.actorUserId || adm.status !== 'active') continue;
    const created = await insertNotificationIdempotent(ctx, {
      userId: adm._id,
      title,
      message: hostMessage,
      category: 'event',
      dedupeKey: `sched:${input.eventId}:v${input.scheduleVersion}:admin:${adm._id}`,
      createdAt: input.now,
    });
    if (created) adminsNotified++;
  }

  return { studentsNotified, hostsNotified, adminsNotified };
}

export const deliverScheduledReminder = internalMutation({
  args: { reminderId: v.id('eventReminders') },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder || reminder.status !== 'scheduled') {
      return { delivered: false, reason: 'Reminder is no longer active.' };
    }

    const event = await ctx.db.get(reminder.eventId);
    if (!event || event.deletedAt || event.status === 'cancelled' || event.status === 'completed') {
      await ctx.db.patch(reminder._id, { status: 'cancelled' });
      return { delivered: false, reason: 'Event is cancelled, completed, or deleted.' };
    }

    // Revision guard: invalidate stale reminders whose version no longer matches
    const currentVersion = event.scheduleVersion ?? 0;
    if (reminder.scheduleVersion !== currentVersion) {
      await ctx.db.patch(reminder._id, { status: 'invalidated' });
      return { delivered: false, reason: 'Schedule revision superseded.' };
    }

    const now = Date.now();
    const intervalLabel =
      reminder.intervalMinutes >= 60
        ? `${Math.round(reminder.intervalMinutes / 60)} hour${reminder.intervalMinutes >= 120 ? 's' : ''}`
        : `${reminder.intervalMinutes} minutes`;
    const title = `Event Reminder: ${event.title}`;
    const message = `${event.title} starts in ${intervalLabel} (${formatTimestampIst(event.programStartAt)}). Check-in opens: ${event.checkInOpenAt ? formatTimestampIst(event.checkInOpenAt) : 'Pending Program Schedule'}.`;

    const regs = await ctx.db
      .query('registrations')
      .withIndex('by_event', (q) => q.eq('eventId', event._id))
      .collect();
    let count = 0;
    for (const r of regs) {
      if (r.status === 'cancelled' || r.status === 'rejected') continue;
      if (count >= MAX_NOTIFICATIONS_PER_BATCH) break;
      const created = await insertNotificationIdempotent(ctx, {
        userId: r.userId,
        title,
        message,
        category: 'event',
        dedupeKey: `rem:${event._id}:v${reminder.scheduleVersion}:${reminder.intervalMinutes}:${r.userId}`,
        createdAt: now,
      });
      if (created) count++;
    }

    const assignments = await ctx.db
      .query('hostAssignments')
      .withIndex('by_event', (q) => q.eq('eventId', event._id))
      .collect();
    for (const a of assignments) {
      if (!a.active) continue;
      const created = await insertNotificationIdempotent(ctx, {
        userId: a.hostUserId,
        title,
        message,
        category: 'event',
        dedupeKey: `rem:${event._id}:v${reminder.scheduleVersion}:${reminder.intervalMinutes}:${a.hostUserId}`,
        createdAt: now,
      });
      if (created) count++;
    }

    await ctx.db.patch(reminder._id, {
      status: 'delivered',
      deliveredAt: now,
    });
    return { delivered: true, recipientsNotified: count };
  },
});

export const listEventScheduleHistory = query({
  args: { sessionToken: v.string(), eventId: v.id('events') },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const rows = await ctx.db
      .query('eventScheduleHistory')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .collect();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 25);
  },
});

export const listEventRemindersAdmin = query({
  args: { sessionToken: v.string(), eventId: v.id('events') },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const rows = await ctx.db
      .query('eventReminders')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .collect();
    return rows.sort((a, b) => a.triggerAt - b.triggerAt).slice(0, 25);
  },
});

