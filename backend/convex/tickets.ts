import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { deriveOpaqueTicketToken, randomHex, requireSession, writeAuditLog } from './lib/security';
import { timestampToIstDateOnly } from './lib/eventSchedule';
import { issueTicketIdempotent } from './registrations';

export const listMyTickets = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['student']);
    const tickets = await ctx.db
      .query('tickets')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();
    return Promise.all(
      tickets
        .sort((a, b) => b.issuedAt - a.issuedAt)
        .map(async (t) => {
          const event = await ctx.db.get(t.eventId);
          const reg = await ctx.db.get(t.registrationId);
          const attendance = await ctx.db
            .query('attendance')
            .withIndex('by_ticket', (q) => q.eq('ticketId', t._id))
            .unique();
          const eventBannerUrl = event?.bannerStorageId
            ? await ctx.storage.getUrl(event.bannerStorageId)
            : event?.bannerUrl ?? null;
          return {
            _id: t._id,
            organizationName: 'HUVVAN CONNECT',
            ticketCode: t.ticketCode,
            token: t.qrPayloadPreview ?? '',
            tokenVersion: t.tokenVersion,
            status: t.status,
            issuedAt: t.issuedAt,
            revokedReason: t.revokedReason,
            paymentStatus: reg?.paymentStatus ?? 'not_required',
            entryFeeInr: reg?.feeSnapshotInr ?? 0,
            registrationCode: reg?.registrationCode ?? '',
            studentId: user.username,
            studentName: user.fullName,
            institution: user.institution ?? '',
            department: user.department ?? '',
            academicYear: user.academicYear ?? '',
            eventTitle: event?.title ?? '',
            eventBannerUrl,
            eventVenue: event?.venue ?? '',
            eventMode: event?.mode ?? 'in_person',
            eventStartDate: event?.startDate ?? (event?.startAt ? timestampToIstDateOnly(event.startAt) : ''),
            eventEndDate: event?.endDate ?? (event?.endAt ? timestampToIstDateOnly(event.endAt) : ''),
            eventStartAt: event?.startAt ?? 0,
            checkedInAt: attendance?.checkedInAt ?? null,
          };
        })
    );
  },
});

export const listTicketsAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const tickets = await ctx.db.query('tickets').collect();
    return Promise.all(
      tickets
        .sort((a, b) => b.issuedAt - a.issuedAt)
        .map(async (t) => {
          const student = await ctx.db.get(t.userId);
          const event = await ctx.db.get(t.eventId);
          const attendance = await ctx.db
            .query('attendance')
            .withIndex('by_ticket', (q) => q.eq('ticketId', t._id))
            .unique();
          // Never expose raw tokenHash or student's private QR token in admin list
          return {
            _id: t._id,
            ticketCode: t.ticketCode,
            tokenVersion: t.tokenVersion,
            status: t.status,
            issuedAt: t.issuedAt,
            revokedReason: t.revokedReason,
            studentName: student?.fullName ?? '',
            studentEmail: student?.email ?? '',
            eventTitle: event?.title ?? '',
            checkedInAt: attendance?.checkedInAt ?? null,
          };
        })
    );
  },
});

export const revokeTicket = mutation({
  args: {
    sessionToken: v.string(),
    ticketId: v.id('tickets'),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) throw new Error('Ticket not found.');
    await ctx.db.patch(ticket._id, {
      status: 'revoked',
      revokedReason: args.reason.trim(),
      updatedAt: Date.now(),
    });
    await writeAuditLog(ctx, user, 'TICKET_REVOKED', 'tickets', ticket._id, `${ticket.ticketCode}: ${args.reason}`);
    return { ok: true };
  },
});

export const reissueTicket = mutation({
  args: {
    sessionToken: v.string(),
    ticketId: v.id('tickets'),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) throw new Error('Ticket not found.');
    const reg = await ctx.db.get(ticket.registrationId);
    if (!reg || reg.status !== 'approved') {
      throw new Error('Cannot reissue ticket for non-approved registration.');
    }
    if (reg.feeSnapshotInr > 0 && reg.paymentStatus !== 'verified') {
      throw new Error('Cannot reissue ticket without verified payment.');
    }
    // Reissue increments version + new nonce (invalidates old QR token) without resetting attendance!
    const nextVersion = ticket.tokenVersion + 1;
    const nonce = randomHex(12);
    const { token, tokenHash } = await deriveOpaqueTicketToken(ticket.ticketCode, nonce, nextVersion);
    await ctx.db.patch(ticket._id, {
      tokenHash,
      tokenNonce: nonce,
      tokenVersion: nextVersion,
      qrPayloadPreview: token,
      status: 'issued',
      revokedReason: undefined,
      updatedAt: Date.now(),
    });
    await writeAuditLog(ctx, user, 'TICKET_REISSUED', 'tickets', ticket._id, `${ticket.ticketCode} rotated to v${nextVersion}`);
    return { ok: true, tokenVersion: nextVersion };
  },
});

export const issueMissingTicket = mutation({
  args: {
    sessionToken: v.string(),
    registrationId: v.id('registrations'),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const ticket = await issueTicketIdempotent(ctx, args.registrationId);
    await writeAuditLog(ctx, user, 'TICKET_ISSUED_ADMIN', 'tickets', ticket?._id, `Issued ${ticket?.ticketCode}`);
    return { ticketCode: ticket?.ticketCode };
  },
});

export const getTicketSettings = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const cfg = await ctx.db
      .query('ticketSettings')
      .withIndex('by_key', (q) => q.eq('key', 'global'))
      .unique();
    return (
      cfg ?? {
        key: 'global',
        brandHeader: 'HUVVAN CONNECT • Digital Entry Pass',
        entryInstructions: 'Present this QR code at the check-in desk. Valid for one-time entry only.',
        supportEmail: 'support@huvvanconnect.example',
        updatedAt: 0,
      }
    );
  },
});

export const saveTicketSettings = mutation({
  args: {
    sessionToken: v.string(),
    brandHeader: v.string(),
    entryInstructions: v.string(),
    supportEmail: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const existing = await ctx.db
      .query('ticketSettings')
      .withIndex('by_key', (q) => q.eq('key', 'global'))
      .unique();
    const payload = {
      key: 'global',
      brandHeader: args.brandHeader.trim(),
      entryInstructions: args.entryInstructions.trim(),
      supportEmail: args.supportEmail.trim(),
      updatedAt: Date.now(),
    };
    if (existing) await ctx.db.patch(existing._id, payload);
    else await ctx.db.insert('ticketSettings', payload);
    await writeAuditLog(ctx, user, 'TICKET_BRANDING_UPDATED', 'ticketSettings', 'global', 'Updated global ticket branding');
    return { ok: true };
  },
});

