import { internalMutation, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import {
  deriveOpaqueTicketToken,
  nextLifetimeCode,
  randomHex,
  requireSession,
  writeAuditLog,
} from './lib/security';
import { evaluateAutomaticCheckInState, timestampToIstDateOnly } from './lib/eventSchedule';
import { issueTicketIdempotent } from './registrations';

async function resolveAuthoritativeSchedule(ctx: any, event: any) {
  if (!event) {
    return {
      primarySessionTitle: '',
      programDate: '',
      programStartTime: '',
      programEndTime: '',
      programStartAt: 0,
      programEndAt: undefined as number | undefined,
      checkInOpenAt: undefined as number | undefined,
      checkInCloseAt: undefined as number | undefined,
      checkInStatus: 'pending_schedule',
      scheduleVersion: 0,
      scheduleUpdatedAt: 0,
      programs: [] as any[],
    };
  }
  const sessions = (
    await ctx.db
      .query('eventPrograms')
      .withIndex('by_event', (q: any) => q.eq('eventId', event._id))
      .collect()
  )
    .filter((p: any) => !p.deletedAt && p.status === 'active')
    .sort((a: any, b: any) => a.startAt - b.startAt);
  const primary = sessions[0];
  const checkInEval = evaluateAutomaticCheckInState(event, Date.now());
  return {
    primarySessionTitle: primary?.title ?? '',
    programDate: primary?.programDate ?? event.startDate ?? timestampToIstDateOnly(event.startAt),
    programStartTime: primary?.startTime ?? '',
    programEndTime: primary?.endTime ?? '',
    programStartAt: event.programStartAt ?? primary?.startAt ?? event.startAt ?? 0,
    programEndAt: primary?.endAt ?? event.endAt ?? undefined,
    checkInOpenAt: event.checkInOpenAt,
    checkInCloseAt: event.checkInCloseAt,
    checkInStatus: checkInEval.state,
    scheduleVersion: event.scheduleVersion ?? 0,
    scheduleUpdatedAt: event.scheduleUpdatedAt ?? 0,
    programs: sessions.map((s: any) => ({
      _id: s._id,
      title: s.title,
      programDate: s.programDate,
      startTime: s.startTime,
      endTime: s.endTime ?? '',
      startAt: s.startAt,
      endAt: s.endAt,
    })),
  };
}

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
          const schedule = await resolveAuthoritativeSchedule(ctx, event);
          const eventBannerUrl = event?.bannerStorageId
            ? await ctx.storage.getUrl(event.bannerStorageId)
            : event?.bannerUrl ?? null;
          let regAnswers: Record<string, any> = {};
          try {
            regAnswers = reg?.answersJson ? JSON.parse(reg.answersJson) : {};
          } catch {
            regAnswers = {};
          }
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
            studentId: user.studentId ?? user.username.toUpperCase(),
            studentName: regAnswers.participantName || user.fullName,
            institution: regAnswers.participantCollege || user.institution || '',
            department: user.department ?? '',
            academicYear: user.academicYear ?? '',
            eventTitle: event?.title ?? '',
            eventBannerUrl,
            eventVenue: event?.venue ?? '',
            eventMode: event?.mode ?? 'in_person',
            eventStartDate: event?.startDate ?? (event?.startAt ? timestampToIstDateOnly(event.startAt) : ''),
            eventEndDate: event?.endDate ?? (event?.endAt ? timestampToIstDateOnly(event.endAt) : ''),
            eventStartAt: event?.startAt ?? 0,
            ...schedule,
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
          const schedule = await resolveAuthoritativeSchedule(ctx, event);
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
            primarySessionTitle: schedule.primarySessionTitle,
            programDate: schedule.programDate,
            programStartTime: schedule.programStartTime,
            programEndTime: schedule.programEndTime,
            checkInOpenAt: schedule.checkInOpenAt,
            scheduleVersion: schedule.scheduleVersion,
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

/**
 * Admin-only idempotent reconciliation for approved registrations that are
 * eligible for a ticket (free OR payment verified) but do not yet have one.
 * Never issues tickets for unpaid, rejected, or cancelled registrations.
 */
export const reconcileMissingTicketsAdmin = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const approvedRegs = await ctx.db
      .query('registrations')
      .withIndex('by_status', (q) => q.eq('status', 'approved'))
      .collect();

    const issued: string[] = [];
    for (const reg of approvedRegs) {
      const eligible = reg.feeSnapshotInr === 0 || reg.paymentStatus === 'verified';
      if (!eligible) continue;
      const existing = await ctx.db
        .query('tickets')
        .withIndex('by_registration', (q) => q.eq('registrationId', reg._id))
        .unique();
      if (existing && existing.status === 'issued') continue;
      const tkt = await issueTicketIdempotent(ctx, reg._id);
      if (tkt?.ticketCode) issued.push(tkt.ticketCode);
    }

    if (issued.length > 0) {
      await writeAuditLog(
        ctx,
        user,
        'TICKETS_RECONCILED',
        'tickets',
        undefined,
        `Reconciled ${issued.length} missing eligible ticket(s): ${issued.join(', ')}`
      );
    }

    return { ok: true as const, issuedCount: issued.length, issued };
  },
});

/**
 * CLI-only internal migration for legacy Registration & Ticket IDs to compact
 * continuous lifetime formats (`HC-R{YEAR}-{SEQ}` and `HC-T{YEAR}-{SEQ}`).
 * Preserves `tokenHash`, `tokenNonce`, `tokenVersion`, `qrPayloadPreview`, and
 * `CONVEX_TICKET_HMAC_SECRET` so all previously downloaded QR tickets remain valid.
 */
export const migrateLegacyIdsAndSyncCountersInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const regRe = /^HC-R\d{4}-\d{2,}$/;
    const tktRe = /^HC-T\d{4}-\d{2,}$/;

    const regs = (await ctx.db.query('registrations').collect()).sort(
      (a, b) => a.createdAt - b.createdAt
    );
    const tkts = (await ctx.db.query('tickets').collect()).sort(
      (a, b) => a.issuedAt - b.issuedAt
    );

    const regMappings: Array<{ oldId: string; newId: string }> = [];
    for (const r of regs) {
      if (regRe.test(r.registrationCode)) continue;
      const newCode = await nextLifetimeCode(ctx, 'R', r.createdAt);
      await ctx.db.patch(r._id, {
        registrationCode: newCode,
        updatedAt: Date.now(),
      });
      regMappings.push({ oldId: r.registrationCode, newId: newCode });
    }

    const tktMappings: Array<{ oldId: string; newId: string }> = [];
    for (const t of tkts) {
      if (tktRe.test(t.ticketCode)) continue;
      const newCode = await nextLifetimeCode(ctx, 'T', t.issuedAt);
      await ctx.db.patch(t._id, {
        ticketCode: newCode,
        updatedAt: Date.now(),
      });
      tktMappings.push({ oldId: t.ticketCode, newId: newCode });
    }

    // Ensure `lifetime_student` exists and matches highest assigned Student ID sequence
    const stuSeq = await ctx.db
      .query('sequences')
      .withIndex('by_name', (q) => q.eq('name', 'lifetime_student'))
      .unique();
    if (!stuSeq) {
      const legacyStu = await ctx.db
        .query('sequences')
        .withIndex('by_name', (q) => q.eq('name', 'student_id_2026'))
        .unique();
      await ctx.db.insert('sequences', {
        name: 'lifetime_student',
        value: legacyStu?.value ?? 0,
      });
    }

    if (regMappings.length > 0 || tktMappings.length > 0) {
      await ctx.db.insert('auditLogs', {
        actorEmail: 'authorized-cli-migration',
        actorRole: 'admin',
        action: 'LEGACY_REG_TICKET_IDS_MIGRATED',
        entityType: 'sequences',
        details: `Migrated ${regMappings.length} registration ID(s) and ${tktMappings.length} ticket ID(s) to continuous lifetime format.`,
        createdAt: Date.now(),
      });
    }

    const finalCounters: Record<string, number> = {};
    for (const name of ['lifetime_student', 'lifetime_registration', 'lifetime_ticket']) {
      const row = await ctx.db
        .query('sequences')
        .withIndex('by_name', (q) => q.eq('name', name))
        .unique();
      finalCounters[name] = row?.value ?? 0;
    }

    return {
      ok: true as const,
      regMappings,
      tktMappings,
      finalCounters,
    };
  },
});

