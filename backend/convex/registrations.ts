import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import {
  deriveOpaqueTicketToken,
  nextLifetimeCode,
  randomHex,
  requireSession,
  writeAuditLog,
} from './lib/security';
import { getEventRegistrationState, validateDynamicFormAnswers } from './lib/studentValidators';
import type { Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';

export async function issueTicketIdempotent(
  ctx: MutationCtx,
  registrationId: Id<'registrations'>
) {
  const existing = await ctx.db
    .query('tickets')
    .withIndex('by_registration', (q) => q.eq('registrationId', registrationId))
    .unique();
  if (existing && existing.status === 'issued') {
    return existing;
  }
  const reg = await ctx.db.get(registrationId);
  if (!reg) throw new Error('Registration not found.');
  if (reg.status !== 'approved') {
    throw new Error('Only approved registrations are eligible for tickets.');
  }
  if (reg.feeSnapshotInr > 0 && reg.paymentStatus !== 'verified') {
    throw new Error('Paid registration requires manually verified payment before ticket issuance.');
  }

  const now = Date.now();
  const ticketCode = existing?.ticketCode ?? (await nextLifetimeCode(ctx, 'T', now));
  const nonce = randomHex(12);
  const version = (existing?.tokenVersion ?? 0) + 1;
  const { token, tokenHash } = await deriveOpaqueTicketToken(ticketCode, nonce, version);

  if (existing) {
    await ctx.db.patch(existing._id, {
      tokenHash,
      tokenNonce: nonce,
      tokenVersion: version,
      qrPayloadPreview: token,
      status: 'issued',
      revokedReason: undefined,
      updatedAt: now,
    });
    return await ctx.db.get(existing._id);
  }

  const ticketId = await ctx.db.insert('tickets', {
    ticketCode,
    registrationId: reg._id,
    eventId: reg.eventId,
    userId: reg.userId,
    tokenHash,
    tokenNonce: nonce,
    tokenVersion: version,
    qrPayloadPreview: token,
    status: 'issued',
    issuedAt: now,
    updatedAt: now,
  });

  await ctx.db.insert('notifications', {
    userId: reg.userId,
    title: 'Digital Entry Ticket Issued',
    message: `Your ticket ${ticketCode} is ready. Present the QR code at check-in.`,
    category: 'ticket',
    read: false,
    createdAt: now,
  });

  return await ctx.db.get(ticketId);
}

export const submitRegistration = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    answersJson: v.string(),
    participantName: v.optional(v.string()),
    participantMobile: v.optional(v.string()),
    participantCollege: v.optional(v.string()),
    participantEmail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['student']);
    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error('This event is not open for registration.');
    }
    const now = Date.now();
    const dup = await ctx.db
      .query('registrations')
      .withIndex('by_event_user', (q) => q.eq('eventId', args.eventId).eq('userId', user._id))
      .unique();
    const alreadyRegistered = Boolean(dup && dup.status !== 'cancelled');
    const effectiveCloseAt =
      event.programStartAt && event.registrationCloseAt > event.programStartAt
        ? event.programStartAt
        : event.registrationCloseAt;
    const state = getEventRegistrationState(
      { ...event, registrationCloseAt: effectiveCloseAt },
      alreadyRegistered,
      now
    );

    if (state === 'already_registered') throw new Error('You have already registered for this event.');
    if (state === 'cancelled') throw new Error('This event has been cancelled.');
    if (state === 'completed') throw new Error('This event has already completed.');
    if (state === 'not_open') throw new Error('Registration for this event has not opened yet.');
    if (state === 'closed') throw new Error('Registration for this event is closed.');
    if (state === 'full') throw new Error('This event has reached full capacity.');

    const form = await ctx.db
      .query('registrationForms')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .unique();

    const hasFourFieldPayload = Boolean(
      args.participantName !== undefined ||
        args.participantMobile !== undefined ||
        args.participantCollege !== undefined ||
        args.participantEmail !== undefined
    );

    let parsedAnswers: Record<string, unknown> = {};
    try {
      parsedAnswers = JSON.parse(args.answersJson);
    } catch {
      throw new Error('Invalid registration form submission payload.');
    }

    if (hasFourFieldPayload) {
      const pName = (args.participantName ?? '').trim().replace(/\s+/g, ' ');
      const pMobile = (args.participantMobile ?? '').trim();
      const pMobileDigits = pMobile.replace(/\D/g, '');
      const pCollege = (args.participantCollege ?? '').trim().replace(/\s+/g, ' ');
      const pEmail = (args.participantEmail ?? '').trim().toLowerCase();

      if (pName.length < 2) throw new Error('Please enter your full name.');
      if (pMobileDigits.length < 10 || pMobileDigits.length > 15) {
        throw new Error('Please enter a valid mobile number (10 to 15 digits).');
      }
      if (pCollege.length < 2) throw new Error('Please enter your college name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pEmail)) {
        throw new Error('Please enter a valid email address.');
      }

      parsedAnswers = {
        ...parsedAnswers,
        participantName: pName,
        participantMobile: pMobile,
        participantCollege: pCollege,
        participantEmail: pEmail,
      };
    } else if (form?.fields?.length) {
      validateDynamicFormAnswers(form.fields, parsedAnswers);
    }

    const registrationCode = await nextLifetimeCode(ctx, 'R', now);
    const isFree = event.feeInr === 0;

    const regId = await ctx.db.insert('registrations', {
      registrationCode,
      eventId: args.eventId,
      userId: user._id,
      formVersion: form?.version ?? 1,
      answersJson: JSON.stringify(parsedAnswers),
      feeSnapshotInr: event.feeInr,
      status: isFree ? 'approved' : 'pending',
      paymentStatus: isFree ? 'not_required' : 'awaiting_submission',
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(args.eventId, {
      registeredCount: event.registeredCount + 1,
      updatedAt: now,
    });

    let ticketCode: string | undefined;
    if (isFree) {
      const issued = await issueTicketIdempotent(ctx, regId);
      ticketCode = issued?.ticketCode;
    }

    await ctx.db.insert('notifications', {
      userId: user._id,
      title: isFree ? 'Registration Confirmed — Ticket Ready' : 'Registration Submitted — Payment Pending',
      message: isFree
        ? `Your registration ${registrationCode} for ${event.title} is confirmed! Your digital entry ticket ${ticketCode ?? ''} is ready.`
        : `Your registration ${registrationCode} for ${event.title} is saved. Scan the event Payment QR and submit your UTR/screenshot to complete verification.`,
      category: 'registration',
      read: false,
      createdAt: now,
    });

    await writeAuditLog(ctx, user, 'REGISTRATION_SUBMITTED', 'registrations', regId, `${registrationCode} for ${event.eventCode} (free=${isFree})`);
    return { registrationId: regId, registrationCode, ticketCode };
  },
});

export const listMyRegistrations = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['student']);
    const regs = await ctx.db
      .query('registrations')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();
    const enriched = await Promise.all(
      regs
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (r) => {
          const event = await ctx.db.get(r.eventId);
          const ticket = await ctx.db
            .query('tickets')
            .withIndex('by_registration', (q) => q.eq('registrationId', r._id))
            .unique();
          const attendance = ticket
            ? await ctx.db
                .query('attendance')
                .withIndex('by_ticket', (q) => q.eq('ticketId', ticket._id))
                .unique()
            : null;
          return { ...r, event, ticketCode: ticket?.ticketCode, ticketStatus: ticket?.status, checkedInAt: attendance?.checkedInAt };
        })
    );
    return enriched;
  },
});

export const listAllRegistrationsAdmin = query({
  args: {
    sessionToken: v.string(),
    status: v.optional(v.string()),
    eventId: v.optional(v.id('events')),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    let regs = args.eventId
      ? await ctx.db
          .query('registrations')
          .withIndex('by_event', (q) => q.eq('eventId', args.eventId!))
          .collect()
      : await ctx.db.query('registrations').collect();
    if (args.status && args.status !== 'all') {
      regs = regs.filter((r) => r.status === args.status);
    }
    const enriched = await Promise.all(
      regs
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (r) => {
          const student = await ctx.db.get(r.userId);
          const event = await ctx.db.get(r.eventId);
          return {
            ...r,
            studentName: student?.fullName ?? 'Unknown',
            studentEmail: student?.email ?? '',
            institution: student?.institution ?? '',
            eventTitle: event?.title ?? 'Unknown Event',
            eventCode: event?.eventCode ?? '',
          };
        })
    );
    return enriched;
  },
});

export const reviewRegistration = mutation({
  args: {
    sessionToken: v.string(),
    registrationId: v.id('registrations'),
    decision: v.union(v.literal('approved'), v.literal('rejected'), v.literal('cancelled')),
    remarks: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const reg = await ctx.db.get(args.registrationId);
    if (!reg) throw new Error('Registration not found.');
    const event = await ctx.db.get(reg.eventId);
    const now = Date.now();

    if ((args.decision === 'rejected' || args.decision === 'cancelled') && !args.remarks?.trim()) {
      throw new Error('A reason/remark is required when rejecting or cancelling a registration.');
    }

    await ctx.db.patch(reg._id, {
      status: args.decision,
      adminRemarks: args.remarks?.trim(),
      reviewedBy: user._id,
      reviewedAt: now,
      updatedAt: now,
    });

    // Issue an idempotent ticket whenever approved AND (free OR payment already verified)
    let issuedTicketCode: string | undefined;
    const eligibleForTicket =
      args.decision === 'approved' &&
      (reg.feeSnapshotInr === 0 || reg.paymentStatus === 'verified');
    if (eligibleForTicket) {
      const ticket = await issueTicketIdempotent(ctx, reg._id);
      issuedTicketCode = ticket?.ticketCode;
    }

    // Revoke ticket if registration is cancelled or rejected
    if (args.decision === 'cancelled' || args.decision === 'rejected') {
      const ticket = await ctx.db
        .query('tickets')
        .withIndex('by_registration', (q) => q.eq('registrationId', reg._id))
        .unique();
      if (ticket && ticket.status === 'issued') {
        await ctx.db.patch(ticket._id, {
          status: 'revoked',
          revokedReason: `Registration ${args.decision}: ${args.remarks ?? ''}`,
          updatedAt: now,
        });
      }
      if (event && reg.status !== 'cancelled' && args.decision === 'cancelled' && event.registeredCount > 0) {
        await ctx.db.patch(event._id, { registeredCount: event.registeredCount - 1, updatedAt: now });
      }
    }

    await ctx.db.insert('notifications', {
      userId: reg.userId,
      title: `Registration ${args.decision.charAt(0).toUpperCase() + args.decision.slice(1)}`,
      message:
        args.decision === 'approved'
          ? reg.feeSnapshotInr > 0 && reg.paymentStatus !== 'verified'
            ? `Your registration ${reg.registrationCode} is approved. Once your payment is verified by the Admin, your digital ticket will be issued automatically.`
            : `Your registration ${reg.registrationCode} is approved and your digital ticket ${issuedTicketCode ?? ''} has been issued.`
          : `Your registration ${reg.registrationCode} was ${args.decision}. Reason: ${args.remarks ?? '—'}`,
      category: 'registration',
      read: false,
      createdAt: now,
    });

    await writeAuditLog(ctx, user, `REGISTRATION_${args.decision.toUpperCase()}`, 'registrations', reg._id, `${reg.registrationCode} ${args.remarks ?? ''}`);
    return {
      ok: true,
      ticketCode: issuedTicketCode,
      paymentVerificationPending:
        args.decision === 'approved' && reg.feeSnapshotInr > 0 && reg.paymentStatus !== 'verified',
    };
  },
});

export const bulkApproveRegistrations = mutation({
  args: {
    sessionToken: v.string(),
    registrationIds: v.array(v.id('registrations')),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const now = Date.now();
    const succeeded: string[] = [];
    const failed: { id: string; reason: string }[] = [];

    for (const id of args.registrationIds) {
      const reg = await ctx.db.get(id);
      if (!reg) {
        failed.push({ id, reason: 'Registration not found' });
        continue;
      }
      if (reg.status !== 'pending') {
        failed.push({ id: reg.registrationCode, reason: `Status is already ${reg.status}` });
        continue;
      }
      const event = await ctx.db.get(reg.eventId);
      if (!event || event.status === 'cancelled' || event.status === 'archived') {
        failed.push({ id: reg.registrationCode, reason: 'Event is cancelled or archived' });
        continue;
      }
      await ctx.db.patch(id, {
        status: 'approved',
        reviewedBy: user._id,
        reviewedAt: now,
        updatedAt: now,
      });
      if (reg.feeSnapshotInr === 0 || reg.paymentStatus === 'verified') {
        await issueTicketIdempotent(ctx, id);
      }
      succeeded.push(reg.registrationCode);
    }

    await writeAuditLog(
      ctx,
      user,
      'REGISTRATIONS_BULK_APPROVED',
      'registrations',
      undefined,
      `Succeeded: ${succeeded.length}, Failed: ${failed.length}`
    );
    return { approvedCount: succeeded.length, succeeded, failed };
  },
});

