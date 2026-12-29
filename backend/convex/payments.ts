import { internalQuery, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireSession, writeAuditLog } from './lib/security';
import { validatePaymentProofInput } from './lib/studentValidators';
import { validateRefundRequest } from './lib/adminValidators';
import {
  MAX_BANNER_BYTES,
  detectImageMimeFromMagicBytes,
  validateBannerFileMeta,
} from './lib/eventSchedule';
import { issueTicketIdempotent } from './registrations';

export const generatePaymentQrUploadUrl = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    return await ctx.storage.generateUploadUrl();
  },
});

export const registerPaymentQr = mutation({
  args: {
    sessionToken: v.string(),
    storageId: v.id('_storage'),
    fileName: v.string(),
    mimeType: v.string(),
    fileSizeBytes: v.number(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    try {
      validateBannerFileMeta({
        fileName: args.fileName,
        mimeType: args.mimeType,
        fileSizeBytes: args.fileSizeBytes,
      });
    } catch (err) {
      await ctx.storage.delete(args.storageId).catch(() => {});
      throw err;
    }
    const blob = await ctx.storage.get(args.storageId);
    if (!blob || blob.size <= 0 || blob.size > MAX_BANNER_BYTES) {
      await ctx.storage.delete(args.storageId).catch(() => {});
      throw new Error('Payment QR image must be non-empty and 5 MB or smaller.');
    }
    const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    const detectedMime = detectImageMimeFromMagicBytes(header);
    if (!detectedMime) {
      await ctx.storage.delete(args.storageId).catch(() => {});
      throw new Error('Invalid image file content. Upload a valid PNG, JPG, or JPEG QR code.');
    }
    await ctx.db.insert('media', {
      storageId: args.storageId,
      fileName: args.fileName.trim().slice(0, 160),
      mimeType: detectedMime,
      purpose: 'payment_qr',
      uploadedBy: user._id,
      isPrivate: false,
      createdAt: Date.now(),
    });
    const url = await ctx.storage.getUrl(args.storageId);
    await writeAuditLog(ctx, user, 'PAYMENT_QR_UPLOADED', 'media', args.storageId, `Uploaded ${args.fileName} (${detectedMime})`);
    return { storageId: args.storageId, url, fileName: args.fileName, mimeType: detectedMime, fileSizeBytes: blob.size };
  },
});

export const discardUnusedPaymentQr = mutation({
  args: { sessionToken: v.string(), storageId: v.id('_storage') },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const configs = await ctx.db.query('paymentConfig').collect();
    if (!configs.some((c) => c.qrStorageId === args.storageId)) {
      await ctx.storage.delete(args.storageId).catch(() => {});
    }
    return { ok: true };
  },
});

export const getPaymentConfigForEvent = query({
  args: {
    sessionToken: v.string(),
    eventId: v.optional(v.id('events')),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken);
    if (args.eventId) {
      const scoped = await ctx.db
        .query('paymentConfig')
        .withIndex('by_scope', (q) => q.eq('scope', String(args.eventId)))
        .unique();
      if (scoped) {
        if (!scoped.enabled) return null;
        const qrUrl = scoped.qrStorageId ? await ctx.storage.getUrl(scoped.qrStorageId) : null;
        return { ...scoped, qrUrl };
      }
    }
    const def = await ctx.db
      .query('paymentConfig')
      .withIndex('by_scope', (q) => q.eq('scope', 'default'))
      .unique();
    if (!def) return null;
    const qrUrl = def.qrStorageId ? await ctx.storage.getUrl(def.qrStorageId) : null;
    return { ...def, qrUrl };
  },
});

export const savePaymentConfig = mutation({
  args: {
    sessionToken: v.string(),
    scope: v.string(), // 'default' or eventId
    eventId: v.optional(v.id('events')),
    enabled: v.boolean(),
    upiId: v.string(),
    payeeName: v.string(),
    instructions: v.string(),
    qrStorageId: v.optional(v.id('_storage')),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const now = Date.now();
    const { sessionToken, ...data } = args;
    const existing = await ctx.db
      .query('paymentConfig')
      .withIndex('by_scope', (q) => q.eq('scope', args.scope))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { ...data, updatedBy: user._id, updatedAt: now });
    } else {
      await ctx.db.insert('paymentConfig', { ...data, updatedBy: user._id, updatedAt: now });
    }
    await ctx.db.insert('paymentConfigHistory', {
      scope: args.scope,
      snapshotJson: JSON.stringify(data),
      updatedBy: user._id,
      updatedAt: now,
    });
    await writeAuditLog(ctx, user, 'PAYMENT_CONFIG_UPDATED', 'paymentConfig', args.scope, `UPI ID: ${args.upiId}`);
    return { ok: true };
  },
});

export const generateProofUploadUrl = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['student', 'admin']);
    return await ctx.storage.generateUploadUrl();
  },
});

export const submitPaymentProof = mutation({
  args: {
    sessionToken: v.string(),
    registrationId: v.id('registrations'),
    payerName: v.string(),
    utrReference: v.string(),
    paymentDate: v.string(),
    reportedAmountInr: v.number(),
    proofStorageId: v.optional(v.id('_storage')),
    studentRemarks: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['student']);
    const reg = await ctx.db.get(args.registrationId);
    if (!reg || reg.userId !== user._id) {
      throw new Error('Registration not found or access denied.');
    }
    if (reg.status === 'rejected' || reg.status === 'cancelled') {
      throw new Error('Payment proof cannot be submitted for a rejected or cancelled registration.');
    }
    if (reg.feeSnapshotInr <= 0) {
      throw new Error('This registration is free and does not require payment.');
    }
    if (reg.paymentStatus === 'verified') {
      throw new Error('Payment for this registration has already been verified.');
    }
    if (reg.paymentStatus === 'under_review') {
      throw new Error('A payment proof is already under review for this registration.');
    }

    let uploadedMime: string | undefined;
    let uploadedSize: number | undefined;
    if (args.proofStorageId) {
      const meta = await ctx.db.system.get(args.proofStorageId);
      if (!meta) {
        throw new Error('Uploaded payment proof file could not be verified in storage.');
      }
      uploadedMime = meta.contentType;
      uploadedSize = meta.size;
    }

    const { normalizedUtr: utr } = validatePaymentProofInput({
      payerName: args.payerName,
      utrReference: args.utrReference,
      paymentDate: args.paymentDate,
      reportedAmountInr: args.reportedAmountInr,
      expectedAmountInr: reg.feeSnapshotInr,
      mimeType: uploadedMime,
      fileSizeBytes: uploadedSize,
    });

    const dupUtr = await ctx.db
      .query('payments')
      .withIndex('by_utr', (q) => q.eq('utrReference', utr))
      .unique();
    if (dupUtr) {
      throw new Error('This UTR/reference number has already been submitted.');
    }

    const now = Date.now();
    // Never automatically confirm payment — always enters manual admin review!
    const paymentId = await ctx.db.insert('payments', {
      registrationId: reg._id,
      eventId: reg.eventId,
      userId: user._id,
      payerName: args.payerName.trim(),
      utrReference: utr,
      paymentDate: args.paymentDate,
      reportedAmountInr: args.reportedAmountInr,
      proofStorageId: args.proofStorageId,
      studentRemarks: args.studentRemarks?.trim(),
      status: 'under_review',
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(reg._id, { paymentStatus: 'under_review', updatedAt: now });
    await ctx.db.insert('notifications', {
      userId: user._id,
      title: 'Payment Proof Received',
      message: `Your payment reference ${utr} is awaiting manual bank/UPI verification.`,
      category: 'payment',
      read: false,
      createdAt: now,
    });
    await writeAuditLog(ctx, user, 'PAYMENT_PROOF_SUBMITTED', 'payments', paymentId, `UTR ${utr}, INR ${args.reportedAmountInr}`);
    return { paymentId };
  },
});

export const listMyPayments = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['student']);
    const payments = await ctx.db
      .query('payments')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();
    return Promise.all(
      payments
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (p) => {
          const event = await ctx.db.get(p.eventId);
          const reg = await ctx.db.get(p.registrationId);
          return {
            ...p,
            eventTitle: event?.title ?? '',
            registrationCode: reg?.registrationCode ?? '',
            hasProof: Boolean(p.proofStorageId),
            proofEndpoint: p.proofStorageId ? `/api/payments/proof?paymentId=${p._id}` : null,
            proofUrl: null,
          };
        })
    );
  },
});

export const listPaymentsAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const payments = await ctx.db.query('payments').collect();
    return Promise.all(
      payments
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (p) => {
          const student = await ctx.db.get(p.userId);
          const event = await ctx.db.get(p.eventId);
          const reg = await ctx.db.get(p.registrationId);
          const refunds = await ctx.db
            .query('refunds')
            .withIndex('by_payment', (q) => q.eq('paymentId', p._id))
            .collect();
          const refundedTotal = refunds.reduce((s, r) => s + r.amountInr, 0);
          return {
            ...p,
            studentName: student?.fullName ?? '',
            studentUsername: student?.username ?? '',
            studentEmail: student?.email ?? '',
            eventTitle: event?.title ?? '',
            registrationCode: reg?.registrationCode ?? '',
            expectedFeeInr: reg?.feeSnapshotInr ?? 0,
            refundedTotal,
            hasProof: Boolean(p.proofStorageId),
            proofEndpoint: p.proofStorageId ? `/api/payments/proof?paymentId=${p._id}` : null,
            proofUrl: null,
          };
        })
    );
  },
});

/**
 * Internal authorization check used exclusively by `http.ts` GET /api/payments/proof.
 * Validates session, role, and ownership:
 * - Admin: allowed for payment verification.
 * - Student: allowed ONLY for their own payment record.
 * - Host / unauthenticated / cross-Student: strictly rejected.
 */
export const authorizePaymentProofAccess = internalQuery({
  args: {
    sessionToken: v.optional(v.string()),
    paymentId: v.string(),
  },
  handler: async (ctx, args) => {
    let auth;
    try {
      auth = await requireSession(ctx, args.sessionToken);
    } catch {
      return { ok: false as const, status: 401, error: 'Authentication required.' };
    }

    const { user } = auth;
    const normalizedId = ctx.db.normalizeId('payments', args.paymentId);
    if (!normalizedId) {
      return { ok: false as const, status: 400, error: 'Invalid payment reference.' };
    }

    const payment = await ctx.db.get(normalizedId);
    if (!payment || !payment.proofStorageId) {
      return { ok: false as const, status: 404, error: 'Payment proof not found.' };
    }

    const isAdmin = user.role === 'admin';
    const isOwningStudent = user.role === 'student' && payment.userId === user._id;
    if (!isAdmin && !isOwningStudent) {
      return { ok: false as const, status: 403, error: 'Forbidden: Not authorized to access this payment proof.' };
    }

    return {
      ok: true as const,
      storageId: payment.proofStorageId,
      paymentId: payment._id,
    };
  },
});

export const verifyPayment = mutation({
  args: {
    sessionToken: v.string(),
    paymentId: v.id('payments'),
    decision: v.union(v.literal('verified'), v.literal('rejected'), v.literal('resubmission_requested')),
    verifiedAmountInr: v.optional(v.number()),
    remarks: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const payment = await ctx.db.get(args.paymentId);
    if (!payment) throw new Error('Payment record not found.');
    if (payment.status === 'verified' && args.decision === 'verified') {
      // Idempotently ensure ticket exists if payment was already verified
      const regExisting = await ctx.db.get(payment.registrationId);
      if (regExisting && regExisting.status === 'approved') {
        const t = await issueTicketIdempotent(ctx, regExisting._id);
        return { ok: true, alreadyVerified: true, ticketCode: t?.ticketCode };
      }
      throw new Error('This payment has already been verified.');
    }
    const reg = await ctx.db.get(payment.registrationId);
    if (!reg) throw new Error('Associated registration not found.');
    const now = Date.now();

    const verifiedAmount = args.decision === 'verified' ? args.verifiedAmountInr ?? payment.reportedAmountInr : undefined;
    if (args.decision === 'verified' && (!verifiedAmount || verifiedAmount <= 0)) {
      throw new Error('Verified amount must be greater than zero.');
    }

    await ctx.db.patch(payment._id, {
      status: args.decision,
      verifiedAmountInr: verifiedAmount,
      verificationRemarks: args.remarks.trim(),
      verifiedBy: user._id,
      verifiedAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(reg._id, {
      status: args.decision === 'verified' ? 'approved' : reg.status,
      paymentStatus: args.decision,
      reviewedBy: args.decision === 'verified' ? user._id : reg.reviewedBy,
      reviewedAt: args.decision === 'verified' ? now : reg.reviewedAt,
      updatedAt: now,
    });

    let issuedTicketCode: string | undefined;
    if (args.decision === 'verified') {
      const issued = await issueTicketIdempotent(ctx, reg._id);
      issuedTicketCode = issued?.ticketCode;
    }

    await ctx.db.insert('notifications', {
      userId: payment.userId,
      title: `Payment ${args.decision.replace(/_/g, ' ')}`,
      message:
        args.decision === 'verified'
          ? `Your payment (UTR ${payment.utrReference}) was manually verified. Your entry ticket ${issuedTicketCode ?? ''} is issued.`
          : `Payment update for UTR ${payment.utrReference}: ${args.remarks}`,
      category: 'payment',
      read: false,
      createdAt: now,
    });

    await writeAuditLog(ctx, user, `PAYMENT_${args.decision.toUpperCase()}`, 'payments', payment._id, `UTR ${payment.utrReference} — ${args.remarks}`);
    return { ok: true, ticketCode: issuedTicketCode };
  },
});
export const recordRefund = mutation({
  args: {
    sessionToken: v.string(),
    paymentId: v.id('payments'),
    amountInr: v.number(),
    refundDate: v.string(),
    externalReference: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const payment = await ctx.db.get(args.paymentId);
    if (!payment || payment.status !== 'verified') {
      throw new Error('Refunds can only be recorded against manually verified payments.');
    }
    const ref = args.externalReference.trim().toUpperCase();
    const dupRef = await ctx.db
      .query('refunds')
      .withIndex('by_external_ref', (q) => q.eq('externalReference', ref))
      .unique();
    if (dupRef) {
      throw new Error('Duplicate refund external reference.');
    }

    const existing = await ctx.db
      .query('refunds')
      .withIndex('by_payment', (q) => q.eq('paymentId', payment._id))
      .collect();
    const alreadyRefunded = existing.reduce((sum, r) => sum + r.amountInr, 0);
    const verifiedGross = payment.verifiedAmountInr ?? payment.reportedAmountInr;

    const { isFullRefund } = validateRefundRequest({
      verifiedAmountInr: verifiedGross,
      alreadyRefundedInr: alreadyRefunded,
      requestedRefundInr: args.amountInr,
      externalReference: ref,
      reason: args.reason,
    });

    const now = Date.now();
    const refundId = await ctx.db.insert('refunds', {
      paymentId: payment._id,
      registrationId: payment.registrationId,
      eventId: payment.eventId,
      amountInr: Math.round(args.amountInr),
      refundDate: args.refundDate,
      externalReference: ref,
      reason: args.reason.trim(),
      recordedBy: user._id,
      createdAt: now,
    });

    // Full refund revokes ticket eligibility while preserving attendance history
    if (isFullRefund) {
      await ctx.db.patch(payment.registrationId, { paymentStatus: 'refunded', updatedAt: now });
      const ticket = await ctx.db
        .query('tickets')
        .withIndex('by_registration', (q) => q.eq('registrationId', payment.registrationId))
        .unique();
      if (ticket && ticket.status === 'issued') {
        await ctx.db.patch(ticket._id, {
          status: 'revoked',
          revokedReason: `Full refund recorded (${ref})`,
          updatedAt: now,
        });
      }
    }

    await writeAuditLog(ctx, user, 'REFUND_RECORDED', 'refunds', refundId, `INR ${args.amountInr}, ref ${ref}`);
    return { refundId };
  },
});

export const listRefundsAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const refunds = await ctx.db.query('refunds').collect();
    return Promise.all(
      refunds
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (r) => {
          const event = await ctx.db.get(r.eventId);
          const reg = await ctx.db.get(r.registrationId);
          const actor = await ctx.db.get(r.recordedBy);
          return {
            ...r,
            eventTitle: event?.title ?? '',
            registrationCode: reg?.registrationCode ?? '',
            recordedByName: actor?.fullName ?? '',
          };
        })
    );
  },
});

