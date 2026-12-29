import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireSession, sha256Hex, writeAuditLog } from './lib/security';
import {
  computeAutomaticCheckInWindow,
  evaluateAutomaticCheckInState,
  timestampToIstDateOnly,
} from './lib/eventSchedule';

export const listHostAssignedEvents = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['host', 'admin']);
    let events;
    if (user.role === 'host') {
      const assignments = await ctx.db
        .query('hostAssignments')
        .withIndex('by_host', (q) => q.eq('hostUserId', user._id))
        .collect();
      const activeIds = assignments.filter((a) => a.active).map((a) => a.eventId);
      const loaded = await Promise.all(activeIds.map((id) => ctx.db.get(id)));
      events = (loaded.filter(Boolean) as any[]).filter((e) => !e.deletedAt);
    } else {
      events = (await ctx.db.query('events').collect()).filter((e) => !e.deletedAt);
    }

    return Promise.all(
      events.map(async (event) => {
        const tickets = await ctx.db
          .query('tickets')
          .withIndex('by_event', (q) => q.eq('eventId', event._id))
          .collect();
        const issuedTickets = tickets.filter((t) => t.status === 'issued');
        const records = await ctx.db
          .query('attendance')
          .withIndex('by_event', (q) => q.eq('eventId', event._id))
          .collect();
        const eligibleCount = issuedTickets.length;
        const checkedInCount = records.length;
        const checkInEval = evaluateAutomaticCheckInState(event, Date.now());
        const sessions = (
          await ctx.db
            .query('eventPrograms')
            .withIndex('by_event', (q) => q.eq('eventId', event._id))
            .collect()
        )
          .filter((p) => !p.deletedAt && p.status === 'active')
          .sort((a, b) => a.startAt - b.startAt);
        const primary = sessions[0];
        return {
          _id: event._id,
          eventCode: event.eventCode,
          title: event.title,
          category: event.category,
          startAt: event.startAt,
          endAt: event.endAt,
          venue: event.venue,
          mode: event.mode,
          status: event.status,
          checkInMode: event.checkInMode,
          programStartAt: event.programStartAt,
          programDate: primary?.programDate ?? event.startDate ?? timestampToIstDateOnly(event.startAt),
          programStartTime: primary?.startTime ?? '',
          programEndTime: primary?.endTime ?? '',
          primarySessionTitle: primary?.title ?? '',
          scheduleVersion: event.scheduleVersion ?? 0,
          checkInOpenAt: event.checkInOpenAt,
          checkInCloseAt: event.checkInCloseAt,
          checkInStatus: checkInEval.state,
          checkInAllowed: checkInEval.allowed,
          checkInMessage: checkInEval.message,
          eligibleCount,
          checkedInCount,
          remainingCount: Math.max(0, eligibleCount - checkedInCount),
          attendancePct: eligibleCount > 0 ? Math.round((checkedInCount / eligibleCount) * 100) : 0,
        };
      })
    );
  },
});

export const listHostParticipants = query({
  args: { sessionToken: v.string(), eventId: v.id('events') },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['host', 'admin']);
    if (user.role === 'host') {
      const assignment = await ctx.db
        .query('hostAssignments')
        .withIndex('by_event_host', (q) => q.eq('eventId', args.eventId).eq('hostUserId', user._id))
        .unique();
      if (!assignment || !assignment.active) {
        throw new Error('Forbidden: You are not assigned to this event.');
      }
    }
    const tickets = await ctx.db
      .query('tickets')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .collect();
    // Strict data minimization: hosts do NOT see payment records or private student contact info
    return Promise.all(
      tickets
        .filter((t) => t.status === 'issued')
        .map(async (t) => {
          const student = await ctx.db.get(t.userId);
          const attendance = await ctx.db
            .query('attendance')
            .withIndex('by_ticket', (q) => q.eq('ticketId', t._id))
            .unique();
          return {
            ticketId: t._id,
            ticketCode: t.ticketCode,
            studentName: student?.fullName ?? 'Participant',
            institution: student?.institution ?? '',
            department: student?.department ?? '',
            checkedInAt: attendance?.checkedInAt ?? null,
            method: attendance?.method ?? null,
          };
        })
    );
  },
});

export const scanAndCheckIn = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    qrOrTicketCode: v.string(),
    method: v.union(v.literal('qr_scan'), v.literal('manual_lookup')),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['host', 'admin']);

    if (user.role === 'host') {
      const assignment = await ctx.db
        .query('hostAssignments')
        .withIndex('by_event_host', (q) => q.eq('eventId', args.eventId).eq('hostUserId', user._id))
        .unique();
      if (!assignment || !assignment.active) {
        throw new Error('Forbidden: You are not assigned to check in for this event.');
      }
    }

    const event = await ctx.db.get(args.eventId);
    if (!event) {
      return { result: 'INVALID_TICKET', message: 'Selected event not found.' };
    }
    const now = Date.now();
    const checkInEval = evaluateAutomaticCheckInState(event, now);
    if (!checkInEval.allowed) {
      return {
        result: 'CHECK_IN_CLOSED',
        checkInState: checkInEval.state,
        message: checkInEval.message,
      };
    }

    const raw = args.qrOrTicketCode.trim();
    if (!raw) {
      return { result: 'INVALID_TICKET', message: 'Empty ticket code or QR payload.' };
    }

    // Lookup by opaque token hash (QR scan) OR ticketCode (manual lookup)
    let ticket = null;
    if (raw.startsWith('HCT1.')) {
      const tokenHash = await sha256Hex(raw);
      ticket = await ctx.db
        .query('tickets')
        .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
        .unique();
    } else {
      ticket = await ctx.db
        .query('tickets')
        .withIndex('by_ticket_code', (q) => q.eq('ticketCode', raw.toUpperCase()))
        .unique();
    }

    if (!ticket) {
      return { result: 'INVALID_TICKET', message: 'No matching valid ticket found.' };
    }
    if (ticket.eventId !== args.eventId) {
      return { result: 'WRONG_EVENT', message: 'This ticket belongs to a different event.' };
    }
    if (ticket.status === 'revoked') {
      return { result: 'REVOKED_TICKET', message: ticket.revokedReason ?? 'This ticket has been revoked.' };
    }

    const reg = await ctx.db.get(ticket.registrationId);
    if (!reg || reg.status === 'cancelled' || reg.status === 'rejected') {
      return { result: 'REGISTRATION_CANCELLED', message: 'Registration is cancelled or not approved.' };
    }
    if (reg.feeSnapshotInr > 0 && reg.paymentStatus !== 'verified') {
      return { result: 'PAYMENT_NOT_VERIFIED', message: 'Payment has not been manually verified.' };
    }

    const student = await ctx.db.get(ticket.userId);
    const sessions = (
      await ctx.db
        .query('eventPrograms')
        .withIndex('by_event', (q) => q.eq('eventId', event._id))
        .collect()
    )
      .filter((p) => !p.deletedAt && p.status === 'active')
      .sort((a, b) => a.startAt - b.startAt);
    const primary = sessions[0];
    const scheduleInfo = {
      primarySessionTitle: primary?.title ?? '',
      programDate: primary?.programDate ?? event.startDate ?? timestampToIstDateOnly(event.startAt),
      programStartTime: primary?.startTime ?? '',
      programEndTime: primary?.endTime ?? '',
      programStartAt: event.programStartAt ?? primary?.startAt ?? event.startAt,
      programEndAt: primary?.endAt ?? event.endAt,
      checkInOpenAt: event.checkInOpenAt,
      checkInCloseAt: event.checkInCloseAt,
      checkInStatus: checkInEval.state,
      scheduleVersion: event.scheduleVersion ?? 0,
    };
    const existingAttendance = await ctx.db
      .query('attendance')
      .withIndex('by_ticket', (q) => q.eq('ticketId', ticket._id))
      .unique();

    if (existingAttendance) {
      return {
        result: 'ALREADY_CHECKED_IN',
        message: 'Participant has already checked in.',
        ticketCode: ticket.ticketCode,
        registrationCode: reg?.registrationCode ?? '',
        eventTitle: event.title,
        studentName: student?.fullName ?? 'Participant',
        studentId: student?.studentId ?? student?.username?.toUpperCase() ?? '',
        institution: student?.institution ?? '',
        paymentStatus: reg?.paymentStatus ?? 'not_required',
        checkedInAt: existingAttendance.checkedInAt,
        ...scheduleInfo,
      };
    }

    await ctx.db.insert('attendance', {
      ticketId: ticket._id,
      registrationId: ticket.registrationId,
      eventId: ticket.eventId,
      userId: ticket.userId,
      checkedInBy: user._id,
      checkedInAt: now,
      method: args.method,
    });

    await ctx.db.insert('notifications', {
      userId: ticket.userId,
      title: 'Attendance Checked In',
      message: `You have been checked in for ${event.title} (Ticket ${ticket.ticketCode}).`,
      category: 'attendance',
      read: false,
      createdAt: now,
    });

    await writeAuditLog(ctx, user, 'CHECK_IN_RECORDED', 'attendance', ticket._id, `${ticket.ticketCode} via ${args.method}`);

    return {
      result: 'VALID_TICKET',
      message: 'Check-in confirmed!',
      ticketCode: ticket.ticketCode,
      registrationCode: reg?.registrationCode ?? '',
      eventTitle: event.title,
      studentName: student?.fullName ?? 'Participant',
      studentId: student?.studentId ?? student?.username?.toUpperCase() ?? '',
      institution: student?.institution ?? '',
      paymentStatus: reg?.paymentStatus ?? 'not_required',
      checkedInAt: now,
      ...scheduleInfo,
    };
  },
});

export const adminCorrectAttendance = mutation({
  args: {
    sessionToken: v.string(),
    ticketId: v.id('tickets'),
    present: v.boolean(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    if (!args.reason.trim()) throw new Error('Mandatory reason required for attendance correction.');
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) throw new Error('Ticket not found.');
    const existing = await ctx.db
      .query('attendance')
      .withIndex('by_ticket', (q) => q.eq('ticketId', ticket._id))
      .unique();
    const now = Date.now();
    if (args.present && !existing) {
      await ctx.db.insert('attendance', {
        ticketId: ticket._id,
        registrationId: ticket.registrationId,
        eventId: ticket.eventId,
        userId: ticket.userId,
        checkedInBy: user._id,
        checkedInAt: now,
        method: 'admin_correction',
        correctionReason: args.reason.trim(),
        correctedBy: user._id,
        correctedAt: now,
      });
      const event = await ctx.db.get(ticket.eventId);
      await ctx.db.insert('notifications', {
        userId: ticket.userId,
        title: 'Attendance Checked In',
        message: `Your attendance has been recorded for ${event?.title ?? 'Event'} (Ticket ${ticket.ticketCode}).`,
        category: 'attendance',
        read: false,
        createdAt: now,
      });
    } else if (!args.present && existing) {
      await ctx.db.delete(existing._id);
    }
    await writeAuditLog(ctx, user, 'ATTENDANCE_CORRECTED', 'attendance', ticket._id, `present=${args.present}; reason=${args.reason}`);
    return { ok: true };
  },
});

