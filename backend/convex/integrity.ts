import { query } from './_generated/server';
import { v } from 'convex/values';
import { requireSession } from './lib/security';

/**
 * READ-ONLY data integrity audit query (Admin only).
 * Never mutates, deletes, or rewrites existing database records.
 */
export const runReadOnlyIntegrityAudit = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);

    const [users, registrations, payments, refunds, tickets, attendance] = await Promise.all([
      ctx.db.query('users').collect(),
      ctx.db.query('registrations').collect(),
      ctx.db.query('payments').collect(),
      ctx.db.query('refunds').collect(),
      ctx.db.query('tickets').collect(),
      ctx.db.query('attendance').collect(),
    ]);

    const findDupes = (values: string[]) => {
      const seen = new Set<string>();
      const dupes = new Set<string>();
      for (const val of values) {
        if (!val) continue;
        if (seen.has(val)) dupes.add(val);
        seen.add(val);
      }
      return Array.from(dupes);
    };

    const duplicateEmails = findDupes(users.map((u) => u.email));
    const duplicateUsernames = findDupes(users.map((u) => u.username));
    const duplicatePhones = findDupes(users.map((u) => u.phone ?? '').filter(Boolean));
    const duplicateUtrs = findDupes(payments.map((p) => p.utrReference));
    const duplicateTicketAttendance = findDupes(attendance.map((a) => String(a.ticketId)));

    const activeRegKeys = registrations
      .filter((r) => r.status !== 'cancelled')
      .map((r) => `${r.eventId}:${r.userId}`);
    const duplicateActiveRegistrations = findDupes(activeRegKeys);

    // Check refunds exceeding verified payment amount
    const refundTotals = new Map<string, number>();
    for (const r of refunds) {
      const key = String(r.paymentId);
      refundTotals.set(key, (refundTotals.get(key) ?? 0) + r.amountInr);
    }
    const overRefundedPaymentIds: string[] = [];
    for (const p of payments) {
      const gross = p.verifiedAmountInr ?? p.reportedAmountInr;
      if ((refundTotals.get(String(p._id)) ?? 0) > gross) {
        overRefundedPaymentIds.push(String(p._id));
      }
    }

    // Check issued tickets belonging to non-approved or unverified paid registrations
    const regMap = new Map(registrations.map((r) => [String(r._id), r]));
    const ineligibleIssuedTickets: string[] = [];
    for (const t of tickets) {
      if (t.status !== 'issued') continue;
      const reg = regMap.get(String(t.registrationId));
      if (!reg || reg.status !== 'approved' || (reg.feeSnapshotInr > 0 && reg.paymentStatus !== 'verified')) {
        ineligibleIssuedTickets.push(t.ticketCode);
      }
    }

    const totalIssues =
      duplicateEmails.length +
      duplicateUsernames.length +
      duplicatePhones.length +
      duplicateUtrs.length +
      duplicateTicketAttendance.length +
      duplicateActiveRegistrations.length +
      overRefundedPaymentIds.length +
      ineligibleIssuedTickets.length;

    return {
      checkedAt: Date.now(),
      healthy: totalIssues === 0,
      totalIssues,
      counts: {
        users: users.length,
        registrations: registrations.length,
        payments: payments.length,
        refunds: refunds.length,
        tickets: tickets.length,
        attendance: attendance.length,
      },
      findings: {
        duplicateEmails,
        duplicateUsernames,
        duplicatePhones,
        duplicateUtrs,
        duplicateTicketAttendance,
        duplicateActiveRegistrations,
        overRefundedPaymentIds,
        ineligibleIssuedTickets,
      },
    };
  },
});

