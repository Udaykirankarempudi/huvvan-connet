import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { nextEventCode, requireSession, writeAuditLog } from './lib/security';
import {
  isEventTransitionAllowed,
  validateEventCapacityUpdate,
  validateEventDates,
} from './lib/adminValidators';
import {
  notifyScheduleChange,
  scheduleEventRemindersForVersion,
} from './scheduleSync';
import {
  MAX_BANNER_BYTES,
  computeAutomaticCheckInWindow,
  detectImageMimeFromMagicBytes,
  evaluateAutomaticCheckInState,
  formatDateOnlyDDMMYYYY,
  istDateEndMs,
  istDateStartMs,
  timestampToIstDateOnly,
  validateBannerFileMeta,
  validateEventDateOnlyRange,
  validateProgramSessionInput,
} from './lib/eventSchedule';
import type { Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';

async function deleteBannerStorageIfUnreferenced(
  ctx: MutationCtx,
  storageId: Id<'_storage'> | undefined,
  excludeEventId?: Id<'events'>
) {
  if (!storageId) return;
  const allEvents = await ctx.db.query('events').collect();
  const stillReferenced = allEvents.some(
    (e) => e._id !== excludeEventId && e.bannerStorageId === storageId
  );
  if (!stillReferenced) {
    try {
      await ctx.storage.delete(storageId);
    } catch {
      // Ignore missing blob if already cleaned up
    }
    const mediaRows = await ctx.db
      .query('media')
      .withIndex('by_purpose', (q) => q.eq('purpose', 'event_banner'))
      .collect();
    for (const m of mediaRows) {
      if (m.storageId === storageId) {
        await ctx.db.delete(m._id);
      }
    }
  }
}

export async function recalculateEventCheckInWindow(
  ctx: MutationCtx,
  eventId: Id<'events'>
) {
  const event = await ctx.db.get(eventId);
  if (!event) throw new Error('Event not found.');

  const sessions = await ctx.db
    .query('eventPrograms')
    .withIndex('by_event', (q) => q.eq('eventId', eventId))
    .collect();
  const summary = computeAutomaticCheckInWindow(sessions);

  const now = Date.now();
  const patch: Record<string, any> = {
    programStartAt: summary.programStartAt,
    updatedAt: now,
  };

  // Preserve explicit manual check-in overrides until an authorized Admin changes mode
  if (event.checkInMode === 'legacy_manual') {
    await ctx.db.patch(eventId, patch);
    return {
      ...summary,
      checkInOpenAt: event.checkInOpenAt,
      checkInCloseAt: event.checkInCloseAt,
      preservedManualOverride: true,
    };
  }

  patch.checkInMode = 'automatic' as const;
  patch.checkInOpenAt = summary.checkInOpenAt;
  patch.checkInCloseAt = summary.checkInCloseAt;

  // Preserve legacy manual check-in timings for audit purposes when first switching to automatic
  if (
    event.checkInMode !== 'automatic' &&
    (event.checkInOpenAt !== undefined || event.checkInCloseAt !== undefined)
  ) {
    if (event.legacyCheckInOpenAt === undefined) patch.legacyCheckInOpenAt = event.checkInOpenAt;
    if (event.legacyCheckInCloseAt === undefined) patch.legacyCheckInCloseAt = event.checkInCloseAt;
  }

  await ctx.db.patch(eventId, patch);
  return { ...summary, preservedManualOverride: false };
}

export async function enrichEventForDisplay(ctx: QueryCtx, event: any) {
  const resolvedBannerUrl = event.bannerStorageId
    ? await ctx.storage.getUrl(event.bannerStorageId)
    : event.bannerUrl ?? null;

  const startDate = event.startDate ?? timestampToIstDateOnly(event.startAt);
  const endDate = event.endDate ?? timestampToIstDateOnly(event.endAt);
  const registrationOpenDate =
    event.registrationOpenDate ?? timestampToIstDateOnly(event.registrationOpenAt);
  const registrationCloseDate =
    event.registrationCloseDate ?? timestampToIstDateOnly(event.registrationCloseAt);

  const programs = (
    await ctx.db
      .query('eventPrograms')
      .withIndex('by_event', (q) => q.eq('eventId', event._id))
      .collect()
  )
    .filter((p) => !p.deletedAt)
    .sort((a, b) => a.startAt - b.startAt);

  const autoCheckIn = computeAutomaticCheckInWindow(programs);
  const checkInStatus = evaluateAutomaticCheckInState(event);

  const eventPayCfg = await ctx.db
    .query('paymentConfig')
    .withIndex('by_scope', (q) => q.eq('scope', String(event._id)))
    .unique();
  const paymentQrUrl =
    eventPayCfg?.qrStorageId ? await ctx.storage.getUrl(eventPayCfg.qrStorageId) : null;

  return {
    ...event,
    resolvedBannerUrl,
    startDate,
    endDate,
    registrationOpenDate,
    registrationCloseDate,
    scheduleStatus: autoCheckIn.scheduleStatus,
    programStartAt: event.programStartAt ?? autoCheckIn.programStartAt,
    primarySessionTitle: autoCheckIn.primarySessionTitle,
    programCount: programs.filter((p) => p.status === 'active').length,
    checkInStatus: checkInStatus.state,
    checkInStatusMessage: checkInStatus.message,
    programs,
    paymentConfig: eventPayCfg
      ? {
          enabled: eventPayCfg.enabled,
          upiId: eventPayCfg.upiId,
          payeeName: eventPayCfg.payeeName,
          instructions: eventPayCfg.instructions,
          qrStorageId: eventPayCfg.qrStorageId,
          qrUrl: paymentQrUrl,
        }
      : null,
  };
}

// ============ BANNER IMAGE STORAGE ============

export const generateBannerUploadUrl = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    return await ctx.storage.generateUploadUrl();
  },
});

export const registerUploadedBanner = mutation({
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
    if (!blob) {
      throw new Error('Uploaded banner file could not be found in storage.');
    }
    if (blob.size <= 0 || blob.size > MAX_BANNER_BYTES) {
      await ctx.storage.delete(args.storageId).catch(() => {});
      throw new Error('Banner image must be non-empty and 5 MB or smaller.');
    }

    const headerBytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    const detectedMime = detectImageMimeFromMagicBytes(headerBytes);
    if (!detectedMime) {
      await ctx.storage.delete(args.storageId).catch(() => {});
      throw new Error('Invalid image file content. Upload a valid PNG, JPG, or JPEG image.');
    }

    const now = Date.now();
    await ctx.db.insert('media', {
      storageId: args.storageId,
      fileName: args.fileName.trim().slice(0, 160),
      mimeType: detectedMime,
      purpose: 'event_banner',
      uploadedBy: user._id,
      isPrivate: false,
      createdAt: now,
    });

    const url = await ctx.storage.getUrl(args.storageId);
    await writeAuditLog(
      ctx,
      user,
      'EVENT_BANNER_UPLOADED',
      'media',
      args.storageId,
      `Uploaded ${args.fileName} (${detectedMime}, ${blob.size} bytes)`
    );

    return {
      storageId: args.storageId,
      url,
      fileName: args.fileName,
      mimeType: detectedMime,
      fileSizeBytes: blob.size,
    };
  },
});

export const discardUnusedBanner = mutation({
  args: {
    sessionToken: v.string(),
    storageId: v.id('_storage'),
  },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    await deleteBannerStorageIfUnreferenced(ctx, args.storageId);
    return { ok: true };
  },
});

// ============ PUBLIC QUERIES ============

export const listPublishedEvents = query({
  args: {
    search: v.optional(v.string()),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const events = await ctx.db
      .query('events')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .collect();
    const closed = await ctx.db
      .query('events')
      .withIndex('by_status', (q) => q.eq('status', 'registration_closed'))
      .collect();

    let combined = [...events, ...closed].filter((e) => !e.deletedAt);
    if (args.category && args.category !== 'All') {
      combined = combined.filter((e) => e.category === args.category);
    }
    if (args.search?.trim()) {
      const q = args.search.trim().toLowerCase();
      combined = combined.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.venue.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
      );
    }
    const enriched = await Promise.all(
      combined.sort((a, b) => a.startAt - b.startAt).map((e) => enrichEventForDisplay(ctx, e))
    );
    return enriched;
  },
});

export const getEventWithForm = query({
  args: { eventId: v.id('events') },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event || event.deletedAt) return null;
    if (event.status !== 'published' && event.status !== 'registration_closed') {
      return null;
    }
    const form = await ctx.db
      .query('registrationForms')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .unique();
    const enriched = await enrichEventForDisplay(ctx, event);
    return { event: enriched, form };
  },
});

// ============ ADMIN QUERIES ============

export const listAllEventsAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const [events, assignments, hosts, registrations, payments, tickets, attendance] =
      await Promise.all([
        ctx.db.query('events').collect(),
        ctx.db.query('hostAssignments').collect(),
        ctx.db.query('users').withIndex('by_role', (q) => q.eq('role', 'host')).collect(),
        ctx.db.query('registrations').collect(),
        ctx.db.query('payments').collect(),
        ctx.db.query('tickets').collect(),
        ctx.db.query('attendance').collect(),
      ]);

    const hostMap = new Map(
      hosts.map((h) => [h._id, { _id: h._id, fullName: h.fullName, email: h.email }])
    );

    const enriched = await Promise.all(
      events
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (e) => {
          const base = await enrichEventForDisplay(ctx, e);
          return {
            ...base,
            registrationCount: registrations.filter((r) => r.eventId === e._id).length,
            paymentCount: payments.filter((p) => p.eventId === e._id).length,
            ticketCount: tickets.filter((t) => t.eventId === e._id).length,
            attendanceCount: attendance.filter((a) => a.eventId === e._id).length,
            assignedHosts: assignments
              .filter((a) => a.eventId === e._id && a.active)
              .map((a) => hostMap.get(a.hostUserId))
              .filter(Boolean),
          };
        })
    );
    return enriched;
  },
});

// ============ EVENT CRUD ============

export const createEvent = mutation({
  args: {
    sessionToken: v.string(),
    title: v.string(),
    category: v.union(
      v.literal('Hackathon'),
      v.literal('Workshop'),
      v.literal('Competition'),
      v.literal('Summit'),
      v.literal('Innovation')
    ),
    bannerUrl: v.optional(v.string()),
    bannerStorageId: v.optional(v.id('_storage')),
    description: v.string(),
    // Canonical date-only fields (YYYY-MM-DD in IST)
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    registrationOpenDate: v.optional(v.string()),
    registrationCloseDate: v.optional(v.string()),
    // Backward-compatible optional timestamps for legacy callers/tests
    startAt: v.optional(v.number()),
    endAt: v.optional(v.number()),
    registrationOpenAt: v.optional(v.number()),
    registrationCloseAt: v.optional(v.number()),
    mode: v.union(v.literal('in_person'), v.literal('online'), v.literal('hybrid')),
    venue: v.string(),
    feeInr: v.number(),
    capacity: v.number(),
    eligibility: v.string(),
    rules: v.string(),
    prizes: v.optional(v.string()),
    certificateAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    if (!Number.isInteger(args.capacity) || args.capacity < 1) {
      throw new Error('Capacity must be at least 1.');
    }
    if (args.feeInr < 0) throw new Error('Fee cannot be negative.');

    let startDate: string;
    let endDate: string;
    let registrationOpenDate: string;
    let registrationCloseDate: string;
    let startAt: number;
    let endAt: number;
    let registrationOpenAt: number;
    let registrationCloseAt: number;

    if (args.startDate || args.endDate || args.registrationOpenDate || args.registrationCloseDate) {
      const validated = validateEventDateOnlyRange({
        startDate: args.startDate ?? '',
        endDate: args.endDate ?? '',
        registrationOpenDate: args.registrationOpenDate ?? '',
        registrationCloseDate: args.registrationCloseDate ?? '',
      });
      startDate = validated.startDate;
      endDate = validated.endDate;
      registrationOpenDate = validated.registrationOpenDate;
      registrationCloseDate = validated.registrationCloseDate;
      startAt = validated.startAt;
      endAt = validated.endAt;
      registrationOpenAt = validated.registrationOpenAt;
      registrationCloseAt = validated.registrationCloseAt;
    } else if (
      args.startAt !== undefined &&
      args.endAt !== undefined &&
      args.registrationOpenAt !== undefined &&
      args.registrationCloseAt !== undefined
    ) {
      validateEventDates({
        startAt: args.startAt,
        endAt: args.endAt,
        registrationOpenAt: args.registrationOpenAt,
        registrationCloseAt: args.registrationCloseAt,
      });
      startAt = args.startAt;
      endAt = args.endAt;
      registrationOpenAt = args.registrationOpenAt;
      registrationCloseAt = args.registrationCloseAt;
      startDate = timestampToIstDateOnly(startAt);
      endDate = timestampToIstDateOnly(endAt);
      registrationOpenDate = timestampToIstDateOnly(registrationOpenAt);
      registrationCloseDate = timestampToIstDateOnly(registrationCloseAt);
    } else {
      throw new Error('Event Dates and Registration Dates are required.');
    }

    if (args.bannerStorageId) {
      const blob = await ctx.storage.get(args.bannerStorageId);
      if (!blob) throw new Error('Uploaded event banner could not be found.');
    }

    const now = Date.now();
    const eventCode = await nextEventCode(ctx, args.category, now);
    const eventId = await ctx.db.insert('events', {
      eventCode,
      title: args.title.trim(),
      category: args.category,
      bannerUrl: args.bannerUrl?.trim() || undefined,
      bannerStorageId: args.bannerStorageId,
      description: args.description.trim(),
      startDate,
      endDate,
      registrationOpenDate,
      registrationCloseDate,
      startAt,
      endAt,
      mode: args.mode,
      venue: args.venue.trim(),
      registrationOpenAt,
      registrationCloseAt,
      programStartAt: undefined,
      checkInMode: 'automatic',
      checkInOpenAt: undefined,
      checkInCloseAt: undefined,
      feeInr: args.feeInr,
      capacity: args.capacity,
      registeredCount: 0,
      eligibility: args.eligibility.trim(),
      rules: args.rules.trim(),
      prizes: args.prizes?.trim() || undefined,
      certificateAvailable: args.certificateAvailable,
      status: 'draft',
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    await writeAuditLog(
      ctx,
      user,
      'EVENT_CREATED',
      'events',
      eventId,
      `Created draft event ${eventCode} (${formatDateOnlyDDMMYYYY(startDate)} – ${formatDateOnlyDDMMYYYY(endDate)}, check-in pending program schedule)`
    );
    return { eventId, eventCode };
  },
});

export const updateEventStatus = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    status: v.union(
      v.literal('draft'),
      v.literal('published'),
      v.literal('registration_closed'),
      v.literal('completed'),
      v.literal('cancelled'),
      v.literal('archived')
    ),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error('Event not found.');
    if (event.deletedAt) throw new Error('Restore this deleted event before changing its status.');
    if (!isEventTransitionAllowed(event.status, args.status)) {
      throw new Error(`Invalid status transition from "${event.status}" to "${args.status}".`);
    }
    await ctx.db.patch(args.eventId, { status: args.status, updatedAt: Date.now() });
    await writeAuditLog(ctx, user, 'EVENT_STATUS_CHANGED', 'events', args.eventId, `${event.eventCode}: ${event.status} -> ${args.status}`);
    return { ok: true };
  },
});

export const updateEvent = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    title: v.string(),
    category: v.optional(
      v.union(
        v.literal('Hackathon'),
        v.literal('Workshop'),
        v.literal('Competition'),
        v.literal('Summit'),
        v.literal('Innovation')
      )
    ),
    mode: v.optional(v.union(v.literal('in_person'), v.literal('online'), v.literal('hybrid'))),
    description: v.string(),
    venue: v.string(),
    bannerStorageId: v.optional(v.id('_storage')),
    clearBanner: v.optional(v.boolean()),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    registrationOpenDate: v.optional(v.string()),
    registrationCloseDate: v.optional(v.string()),
    startAt: v.optional(v.number()),
    endAt: v.optional(v.number()),
    registrationOpenAt: v.optional(v.number()),
    registrationCloseAt: v.optional(v.number()),
    feeInr: v.number(),
    capacity: v.number(),
    eligibility: v.string(),
    rules: v.string(),
    prizes: v.optional(v.string()),
    certificateAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error('Event not found.');
    if (args.feeInr < 0) throw new Error('Fee cannot be negative.');
    validateEventCapacityUpdate(args.capacity, event.registeredCount);

    let startDate = event.startDate ?? timestampToIstDateOnly(event.startAt);
    let endDate = event.endDate ?? timestampToIstDateOnly(event.endAt);
    let registrationOpenDate =
      event.registrationOpenDate ?? timestampToIstDateOnly(event.registrationOpenAt);
    let registrationCloseDate =
      event.registrationCloseDate ?? timestampToIstDateOnly(event.registrationCloseAt);
    let startAt = event.startAt;
    let endAt = event.endAt;
    let registrationOpenAt = event.registrationOpenAt;
    let registrationCloseAt = event.registrationCloseAt;

    if (args.startDate || args.endDate || args.registrationOpenDate || args.registrationCloseDate) {
      const validated = validateEventDateOnlyRange({
        startDate: args.startDate ?? startDate,
        endDate: args.endDate ?? endDate,
        registrationOpenDate: args.registrationOpenDate ?? registrationOpenDate,
        registrationCloseDate: args.registrationCloseDate ?? registrationCloseDate,
      });
      startDate = validated.startDate;
      endDate = validated.endDate;
      registrationOpenDate = validated.registrationOpenDate;
      registrationCloseDate = validated.registrationCloseDate;
      startAt = validated.startAt;
      endAt = validated.endAt;
      registrationOpenAt = validated.registrationOpenAt;
      registrationCloseAt = validated.registrationCloseAt;
    } else if (
      args.startAt !== undefined ||
      args.endAt !== undefined ||
      args.registrationOpenAt !== undefined ||
      args.registrationCloseAt !== undefined
    ) {
      startAt = args.startAt ?? event.startAt;
      endAt = args.endAt ?? event.endAt;
      registrationOpenAt = args.registrationOpenAt ?? event.registrationOpenAt;
      registrationCloseAt = args.registrationCloseAt ?? event.registrationCloseAt;
      validateEventDates({ startAt, endAt, registrationOpenAt, registrationCloseAt });
      startDate = timestampToIstDateOnly(startAt);
      endDate = timestampToIstDateOnly(endAt);
      registrationOpenDate = timestampToIstDateOnly(registrationOpenAt);
      registrationCloseDate = timestampToIstDateOnly(registrationCloseAt);
    }

    // Validate existing active program schedules remain within updated event dates
    const activePrograms = (
      await ctx.db
        .query('eventPrograms')
        .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
        .collect()
    ).filter((p) => !p.deletedAt && p.status === 'active');

    for (const prog of activePrograms) {
      if (prog.programDate < startDate || prog.programDate > endDate) {
        throw new Error(
          `Program session "${prog.title}" on ${formatDateOnlyDDMMYYYY(prog.programDate)} falls outside the updated event dates (${formatDateOnlyDDMMYYYY(startDate)} – ${formatDateOnlyDDMMYYYY(endDate)}). Update or remove the conflicting session first.`
        );
      }
    }

    const oldBannerStorageId = event.bannerStorageId;
    let nextBannerStorageId = oldBannerStorageId;
    let nextBannerUrl = event.bannerUrl;

    if (args.clearBanner) {
      nextBannerStorageId = undefined;
      nextBannerUrl = undefined;
    } else if (args.bannerStorageId) {
      const blob = await ctx.storage.get(args.bannerStorageId);
      if (!blob) throw new Error('Uploaded event banner could not be found.');
      nextBannerStorageId = args.bannerStorageId;
      nextBannerUrl = undefined;
    }

    await ctx.db.patch(args.eventId, {
      title: args.title.trim(),
      category: args.category ?? event.category,
      mode: args.mode ?? event.mode,
      description: args.description.trim(),
      venue: args.venue.trim(),
      bannerStorageId: nextBannerStorageId,
      bannerUrl: nextBannerUrl,
      startDate,
      endDate,
      registrationOpenDate,
      registrationCloseDate,
      startAt,
      endAt,
      registrationOpenAt,
      registrationCloseAt,
      feeInr: args.feeInr,
      capacity: args.capacity,
      eligibility: args.eligibility.trim(),
      rules: args.rules.trim(),
      prizes: args.prizes?.trim() || undefined,
      certificateAvailable: args.certificateAvailable,
      updatedAt: Date.now(),
    });

    if (oldBannerStorageId && oldBannerStorageId !== nextBannerStorageId) {
      await deleteBannerStorageIfUnreferenced(ctx, oldBannerStorageId, args.eventId);
    }

    await writeAuditLog(
      ctx,
      user,
      'EVENT_UPDATED',
      'events',
      args.eventId,
      `Updated ${event.eventCode} (dates: ${formatDateOnlyDDMMYYYY(startDate)} – ${formatDateOnlyDDMMYYYY(endDate)}; historical fee snapshots preserved)`
    );
    return { ok: true };
  },
});

// ============ PROGRAM SCHEDULE CRUD ============

export const listEventPrograms = query({
  args: { eventId: v.id('events') },
  handler: async (ctx, args) => {
    const programs = await ctx.db
      .query('eventPrograms')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .collect();
    return programs
      .filter((p) => !p.deletedAt)
      .sort((a, b) => a.startAt - b.startAt);
  },
});

export const addEventProgram = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    title: v.string(),
    programDate: v.string(),
    startTime: v.string(),
    endTime: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error('Event not found.');

    const eventStartDate = event.startDate ?? timestampToIstDateOnly(event.startAt);
    const eventEndDate = event.endDate ?? timestampToIstDateOnly(event.endAt);
    const validated = validateProgramSessionInput(args, eventStartDate, eventEndDate);

    const now = Date.now();
    const prevCheckInOpenAt = event.checkInOpenAt;
    const nextVersion = (event.scheduleVersion ?? 0) + 1;
    const programId = await ctx.db.insert('eventPrograms', {
      eventId: args.eventId,
      title: validated.title,
      programDate: validated.programDate,
      startTime: validated.startTime,
      endTime: validated.endTime,
      description: validated.description,
      startAt: validated.startAt,
      endAt: validated.endAt,
      status: 'active',
      scheduleVersion: nextVersion,
      updatedBy: user._id,
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });

    const summary = await recalculateEventCheckInWindow(ctx, args.eventId);
    await ctx.db.patch(args.eventId, {
      scheduleVersion: nextVersion,
      scheduleUpdatedBy: user._id,
      scheduleUpdatedAt: now,
    });

    await ctx.db.insert('eventScheduleHistory', {
      eventId: args.eventId,
      programId,
      scheduleVersion: nextVersion,
      action: 'added',
      sessionTitle: validated.title,
      newDate: validated.programDate,
      newStartTime: validated.startTime,
      newEndTime: validated.endTime,
      previousCheckInOpenAt: prevCheckInOpenAt,
      newCheckInOpenAt: summary.checkInOpenAt,
      updatedBy: user._id,
      updatedAt: now,
    });

    const reminders = await scheduleEventRemindersForVersion(ctx, {
      eventId: args.eventId,
      scheduleVersion: nextVersion,
      programStartAt: summary.programStartAt,
      eventStatus: event.status,
      now,
    });

    const notifications = await notifyScheduleChange(ctx, {
      eventId: args.eventId,
      eventTitle: event.title,
      scheduleVersion: nextVersion,
      actorUserId: user._id,
      action: 'added',
      sessionTitle: validated.title,
      newDate: validated.programDate,
      newStartTime: validated.startTime,
      newEndTime: validated.endTime,
      checkInOpenAt: summary.checkInOpenAt,
      now,
    });

    await writeAuditLog(
      ctx,
      user,
      'PROGRAM_SCHEDULE_ADDED',
      'eventPrograms',
      programId,
      `${event.eventCode} (v${nextVersion}): Added "${validated.title}" (${formatDateOnlyDDMMYYYY(validated.programDate)} ${validated.startTime}${validated.endTime ? `–${validated.endTime}` : ''} IST). Check-in recalculated; notified ${notifications.studentsNotified} students, ${notifications.hostsNotified} hosts; scheduled ${reminders.scheduled} reminders.`
    );
    return { programId, scheduleVersion: nextVersion, changed: true, notifications, reminders, ...summary };
  },
});

export const updateEventProgram = mutation({
  args: {
    sessionToken: v.string(),
    programId: v.id('eventPrograms'),
    title: v.string(),
    programDate: v.string(),
    startTime: v.string(),
    endTime: v.optional(v.string()),
    description: v.optional(v.string()),
    status: v.optional(v.union(v.literal('active'), v.literal('cancelled'))),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const program = await ctx.db.get(args.programId);
    if (!program || program.deletedAt) throw new Error('Program session not found.');
    const event = await ctx.db.get(program.eventId);
    if (!event) throw new Error('Parent event not found.');

    const eventStartDate = event.startDate ?? timestampToIstDateOnly(event.startAt);
    const eventEndDate = event.endDate ?? timestampToIstDateOnly(event.endAt);
    const validated = validateProgramSessionInput(args, eventStartDate, eventEndDate);
    const nextStatus = args.status ?? program.status;

    const timingChanged =
      program.programDate !== validated.programDate ||
      program.startTime !== validated.startTime ||
      (program.endTime ?? undefined) !== (validated.endTime ?? undefined) ||
      program.status !== nextStatus;
    const metaChanged =
      program.title !== validated.title ||
      (program.description ?? undefined) !== (validated.description ?? undefined);

    if (!timingChanged && !metaChanged) {
      return {
        ok: true,
        changed: false,
        scheduleVersion: event.scheduleVersion ?? 0,
        scheduleStatus: event.programStartAt ? 'scheduled' : 'pending_schedule',
        programStartAt: event.programStartAt,
        checkInOpenAt: event.checkInOpenAt,
        checkInCloseAt: event.checkInCloseAt,
      };
    }

    const now = Date.now();
    const prevCheckInOpenAt = event.checkInOpenAt;
    const nextVersion = timingChanged ? (event.scheduleVersion ?? 0) + 1 : event.scheduleVersion ?? 0;

    await ctx.db.patch(args.programId, {
      title: validated.title,
      programDate: validated.programDate,
      startTime: validated.startTime,
      endTime: validated.endTime,
      description: validated.description,
      startAt: validated.startAt,
      endAt: validated.endAt,
      status: nextStatus,
      scheduleVersion: nextVersion,
      updatedBy: user._id,
      updatedAt: now,
    });

    const summary = await recalculateEventCheckInWindow(ctx, program.eventId);

    let notifications = { studentsNotified: 0, hostsNotified: 0, adminsNotified: 0 };
    let reminders = { cancelled: 0, scheduled: 0 };

    if (timingChanged) {
      await ctx.db.patch(program.eventId, {
        scheduleVersion: nextVersion,
        scheduleUpdatedBy: user._id,
        scheduleUpdatedAt: now,
      });

      await ctx.db.insert('eventScheduleHistory', {
        eventId: program.eventId,
        programId: args.programId,
        scheduleVersion: nextVersion,
        action: 'updated',
        sessionTitle: validated.title,
        previousDate: program.programDate,
        previousStartTime: program.startTime,
        previousEndTime: program.endTime,
        newDate: validated.programDate,
        newStartTime: validated.startTime,
        newEndTime: validated.endTime,
        previousCheckInOpenAt: prevCheckInOpenAt,
        newCheckInOpenAt: summary.checkInOpenAt,
        updatedBy: user._id,
        updatedAt: now,
      });

      reminders = await scheduleEventRemindersForVersion(ctx, {
        eventId: program.eventId,
        scheduleVersion: nextVersion,
        programStartAt: summary.programStartAt,
        eventStatus: event.status,
        now,
      });

      notifications = await notifyScheduleChange(ctx, {
        eventId: program.eventId,
        eventTitle: event.title,
        scheduleVersion: nextVersion,
        actorUserId: user._id,
        action: 'updated',
        sessionTitle: validated.title,
        previousDate: program.programDate,
        previousStartTime: program.startTime,
        previousEndTime: program.endTime,
        newDate: validated.programDate,
        newStartTime: validated.startTime,
        newEndTime: validated.endTime,
        checkInOpenAt: summary.checkInOpenAt,
        now,
      });
    }

    await writeAuditLog(
      ctx,
      user,
      'PROGRAM_SCHEDULE_UPDATED',
      'eventPrograms',
      args.programId,
      `${event.eventCode} (v${nextVersion}): Updated "${validated.title}" (${formatDateOnlyDDMMYYYY(validated.programDate)} ${validated.startTime}${validated.endTime ? `–${validated.endTime}` : ''} IST, timingChanged=${timingChanged}). Notified ${notifications.studentsNotified} students, ${notifications.hostsNotified} hosts; rescheduled ${reminders.scheduled} reminders (cancelled ${reminders.cancelled}).`
    );
    return { ok: true, changed: true, timingChanged, scheduleVersion: nextVersion, notifications, reminders, ...summary };
  },
});

export const removeEventProgram = mutation({
  args: {
    sessionToken: v.string(),
    programId: v.id('eventPrograms'),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const program = await ctx.db.get(args.programId);
    if (!program || program.deletedAt) throw new Error('Program session not found.');
    const event = await ctx.db.get(program.eventId);
    if (!event) throw new Error('Parent event not found.');

    const now = Date.now();
    const prevCheckInOpenAt = event.checkInOpenAt;
    const nextVersion = (event.scheduleVersion ?? 0) + 1;

    await ctx.db.patch(args.programId, {
      status: 'cancelled',
      deletedAt: now,
      scheduleVersion: nextVersion,
      updatedBy: user._id,
      updatedAt: now,
    });

    const summary = await recalculateEventCheckInWindow(ctx, program.eventId);
    await ctx.db.patch(program.eventId, {
      scheduleVersion: nextVersion,
      scheduleUpdatedBy: user._id,
      scheduleUpdatedAt: now,
    });

    await ctx.db.insert('eventScheduleHistory', {
      eventId: program.eventId,
      programId: args.programId,
      scheduleVersion: nextVersion,
      action: 'removed',
      sessionTitle: program.title,
      previousDate: program.programDate,
      previousStartTime: program.startTime,
      previousEndTime: program.endTime,
      previousCheckInOpenAt: prevCheckInOpenAt,
      newCheckInOpenAt: summary.checkInOpenAt,
      updatedBy: user._id,
      updatedAt: now,
    });

    const reminders = await scheduleEventRemindersForVersion(ctx, {
      eventId: program.eventId,
      scheduleVersion: nextVersion,
      programStartAt: summary.programStartAt,
      eventStatus: event.status,
      now,
    });

    const notifications = await notifyScheduleChange(ctx, {
      eventId: program.eventId,
      eventTitle: event.title,
      scheduleVersion: nextVersion,
      actorUserId: user._id,
      action: 'removed',
      sessionTitle: program.title,
      previousDate: program.programDate,
      previousStartTime: program.startTime,
      previousEndTime: program.endTime,
      checkInOpenAt: summary.checkInOpenAt,
      now,
    });

    await writeAuditLog(
      ctx,
      user,
      'PROGRAM_SCHEDULE_REMOVED',
      'eventPrograms',
      args.programId,
      `${event.eventCode} (v${nextVersion}): Removed "${program.title}". Schedule status is now ${summary.scheduleStatus}; notified ${notifications.studentsNotified} students, ${notifications.hostsNotified} hosts.`
    );
    return { ok: true, scheduleVersion: nextVersion, notifications, reminders, ...summary };
  },
});

// ============ SAFE LEGACY MIGRATION ============

export const migrateLegacyEventsDates = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const events = await ctx.db.query('events').collect();
    let migrated = 0;

    for (const event of events) {
      const patch: Record<string, any> = {};
      if (!event.startDate) patch.startDate = timestampToIstDateOnly(event.startAt);
      if (!event.endDate) patch.endDate = timestampToIstDateOnly(event.endAt);
      if (!event.registrationOpenDate) {
        patch.registrationOpenDate = timestampToIstDateOnly(event.registrationOpenAt);
      }
      if (!event.registrationCloseDate) {
        patch.registrationCloseDate = timestampToIstDateOnly(event.registrationCloseAt);
      }
      if (!event.checkInMode) {
        if (event.checkInOpenAt !== undefined || event.checkInCloseAt !== undefined) {
          patch.checkInMode = 'legacy_manual';
          if (event.legacyCheckInOpenAt === undefined) patch.legacyCheckInOpenAt = event.checkInOpenAt;
          if (event.legacyCheckInCloseAt === undefined) patch.legacyCheckInCloseAt = event.checkInCloseAt;
        } else {
          patch.checkInMode = 'automatic';
        }
      }
      if (Object.keys(patch).length > 0) {
        patch.updatedAt = Date.now();
        await ctx.db.patch(event._id, patch);
        migrated++;
      }
    }

    await writeAuditLog(
      ctx,
      user,
      'EVENTS_DATE_MIGRATION_COMPLETED',
      'events',
      'all',
      `Migrated ${migrated} of ${events.length} event(s) to canonical IST date-only fields without modifying historical timestamps or inventing program schedules.`
    );
    return { totalEvents: events.length, migrated };
  },
});

// ============ DELETE / RESTORE / DUPLICATE ============

export const deleteEvent = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error('Event not found.');
    const reason = args.reason.trim();
    if (reason.length < 3) {
      throw new Error('A deletion reason is required.');
    }

    const [regs, payments, tickets, attendance] = await Promise.all([
      ctx.db.query('registrations').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
      ctx.db.query('payments').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
      ctx.db.query('tickets').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
      ctx.db.query('attendance').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
    ]);

    const hasHistory =
      regs.length > 0 || payments.length > 0 || tickets.length > 0 || attendance.length > 0;
    const now = Date.now();

    if (!hasHistory) {
      const [assignments, forms, formHistory, programs] = await Promise.all([
        ctx.db.query('hostAssignments').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
        ctx.db.query('registrationForms').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
        ctx.db.query('registrationFormHistory').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
        ctx.db.query('eventPrograms').withIndex('by_event', (q) => q.eq('eventId', args.eventId)).collect(),
      ]);
      for (const a of assignments) await ctx.db.delete(a._id);
      for (const f of forms) await ctx.db.delete(f._id);
      for (const fh of formHistory) await ctx.db.delete(fh._id);
      for (const p of programs) await ctx.db.delete(p._id);
      if (event.bannerStorageId) {
        await deleteBannerStorageIfUnreferenced(ctx, event.bannerStorageId, args.eventId);
      }
      await ctx.db.delete(args.eventId);

      await writeAuditLog(
        ctx,
        user,
        'EVENT_DELETED_PERMANENT',
        'events',
        args.eventId,
        `Permanently deleted unused event ${event.eventCode} (${event.title}). Previous status: ${event.status}. Reason: ${reason}`
      );
      return { deletionType: 'permanent' as const, eventCode: event.eventCode };
    }

    await ctx.db.patch(args.eventId, {
      previousStatus: event.status,
      status: 'archived',
      deletedAt: now,
      deletedBy: user._id,
      deletionReason: reason,
      updatedAt: now,
    });
    await writeAuditLog(
      ctx,
      user,
      'EVENT_SOFT_DELETED',
      'events',
      args.eventId,
      `Soft-deleted event ${event.eventCode} (${event.title}) preserving ${regs.length} reg(s), ${payments.length} payment(s), ${tickets.length} ticket(s), ${attendance.length} attendance record(s). Reason: ${reason}`
    );
    return {
      deletionType: 'soft' as const,
      eventCode: event.eventCode,
      preservedRecords: {
        registrations: regs.length,
        payments: payments.length,
        tickets: tickets.length,
        attendance: attendance.length,
      },
    };
  },
});

export const restoreDeletedEvent = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error('Event not found.');
    if (!event.deletedAt) throw new Error('Event is not deleted.');

    await ctx.db.patch(args.eventId, {
      status: 'draft',
      deletedAt: undefined,
      deletedBy: undefined,
      deletionReason: undefined,
      previousStatus: undefined,
      updatedAt: Date.now(),
    });
    await writeAuditLog(
      ctx,
      user,
      'EVENT_RESTORED',
      'events',
      args.eventId,
      `Restored soft-deleted event ${event.eventCode} to draft`
    );
    return { ok: true, status: 'draft' };
  },
});

export const duplicateEventDraft = mutation({
  args: { sessionToken: v.string(), eventId: v.id('events') },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const src = await ctx.db.get(args.eventId);
    if (!src) throw new Error('Event not found.');
    const now = Date.now();
    const eventCode = await nextEventCode(ctx, src.category, now);
    const startDate = src.startDate ?? timestampToIstDateOnly(src.startAt);
    const endDate = src.endDate ?? timestampToIstDateOnly(src.endAt);
    const registrationOpenDate =
      src.registrationOpenDate ?? timestampToIstDateOnly(src.registrationOpenAt);
    const registrationCloseDate =
      src.registrationCloseDate ?? timestampToIstDateOnly(src.registrationCloseAt);

    const newId = await ctx.db.insert('events', {
      eventCode,
      title: `${src.title} (Copy)`,
      category: src.category,
      bannerUrl: src.bannerUrl,
      bannerStorageId: src.bannerStorageId,
      description: src.description,
      startDate,
      endDate,
      registrationOpenDate,
      registrationCloseDate,
      startAt: src.startDate ? istDateStartMs(startDate) : src.startAt,
      endAt: src.endDate ? istDateEndMs(endDate) : src.endAt,
      mode: src.mode,
      venue: src.venue,
      registrationOpenAt: src.registrationOpenDate ? istDateStartMs(registrationOpenDate) : src.registrationOpenAt,
      registrationCloseAt: src.registrationCloseDate ? istDateEndMs(registrationCloseDate) : src.registrationCloseAt,
      programStartAt: undefined,
      checkInMode: 'automatic',
      checkInOpenAt: undefined,
      checkInCloseAt: undefined,
      feeInr: src.feeInr,
      capacity: src.capacity,
      registeredCount: 0,
      eligibility: src.eligibility,
      rules: src.rules,
      prizes: src.prizes,
      certificateAvailable: src.certificateAvailable,
      status: 'draft',
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    await writeAuditLog(ctx, user, 'EVENT_DUPLICATED', 'events', newId, `Duplicated from ${src.eventCode}`);
    return { eventId: newId, eventCode };
  },
});

export const saveRegistrationForm = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    fields: v.array(
      v.object({
        id: v.string(),
        label: v.string(),
        type: v.union(v.literal('text'), v.literal('dropdown'), v.literal('checkbox'), v.literal('radio')),
        required: v.boolean(),
        options: v.optional(v.array(v.string())),
        placeholder: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const existing = await ctx.db
      .query('registrationForms')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .unique();
    const nextVersion = (existing?.version ?? 0) + 1;
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        version: nextVersion,
        fields: args.fields,
        updatedBy: user._id,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('registrationForms', {
        eventId: args.eventId,
        version: nextVersion,
        fields: args.fields,
        updatedBy: user._id,
        updatedAt: now,
      });
    }
    await ctx.db.insert('registrationFormHistory', {
      eventId: args.eventId,
      version: nextVersion,
      fieldsJson: JSON.stringify(args.fields),
      savedBy: user._id,
      savedAt: now,
    });
    await writeAuditLog(ctx, user, 'FORM_VERSION_SAVED', 'registrationForms', args.eventId, `Saved version v${nextVersion}`);
    return { version: nextVersion };
  },
});

export const getRegistrationFormAdmin = query({
  args: { sessionToken: v.string(), eventId: v.id('events') },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const current = await ctx.db
      .query('registrationForms')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .unique();
    const history = await ctx.db
      .query('registrationFormHistory')
      .withIndex('by_event', (q) => q.eq('eventId', args.eventId))
      .collect();
    return { current, history: history.sort((a, b) => b.version - a.version) };
  },
});

export const assignHostToEvent = mutation({
  args: {
    sessionToken: v.string(),
    eventId: v.id('events'),
    hostUserId: v.id('users'),
    active: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const host = await ctx.db.get(args.hostUserId);
    if (!host || host.role !== 'host') {
      throw new Error('Target user must be an active host account.');
    }
    const existing = await ctx.db
      .query('hostAssignments')
      .withIndex('by_event_host', (q) => q.eq('eventId', args.eventId).eq('hostUserId', args.hostUserId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { active: args.active });
    } else {
      await ctx.db.insert('hostAssignments', {
        eventId: args.eventId,
        hostUserId: args.hostUserId,
        assignedBy: user._id,
        active: args.active,
        createdAt: Date.now(),
      });
    }
    await writeAuditLog(ctx, user, 'HOST_ASSIGNMENT_UPDATED', 'hostAssignments', args.eventId, `Host ${host.email} active=${args.active}`);
    return { ok: true };
  },
});
