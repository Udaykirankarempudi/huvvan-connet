import { internalQuery, query } from './_generated/server';
import { v } from 'convex/values';
import { requireSession } from './lib/security';
import { buildDryRunPreview, buildSafeSheetsSnapshot } from './lib/sheetsExport';

/**
 * INTERNAL-ONLY snapshot query for trusted server-side Google Sheets sync actions.
 * Never directly callable from browsers.
 */
export const getReportingSnapshotInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const [users, events, registrations, payments, refunds, tickets, attendance, cfg] =
      await Promise.all([
        ctx.db.query('users').collect(),
        ctx.db.query('events').collect(),
        ctx.db.query('registrations').collect(),
        ctx.db.query('payments').collect(),
        ctx.db.query('refunds').collect(),
        ctx.db.query('tickets').collect(),
        ctx.db.query('attendance').collect(),
        ctx.db.query('sheetsConfig').withIndex('by_key', (q) => q.eq('key', 'primary')).unique(),
      ]);

    return buildSafeSheetsSnapshot({
      users,
      events,
      registrations,
      payments,
      refunds,
      tickets,
      attendance,
      lastSuccessfulSyncAt: cfg?.lastSyncAt ?? null,
    });
  },
});

/**
 * Authorized DRY-RUN preview for Admin.
 * Does NOT write to Google Sheets and requires NO credentials.
 */
export const previewSheetsSync = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const [users, events, registrations, payments, refunds, tickets, attendance, cfg] =
      await Promise.all([
        ctx.db.query('users').collect(),
        ctx.db.query('events').collect(),
        ctx.db.query('registrations').collect(),
        ctx.db.query('payments').collect(),
        ctx.db.query('refunds').collect(),
        ctx.db.query('tickets').collect(),
        ctx.db.query('attendance').collect(),
        ctx.db.query('sheetsConfig').withIndex('by_key', (q) => q.eq('key', 'primary')).unique(),
      ]);

    const snapshot = buildSafeSheetsSnapshot({
      users,
      events,
      registrations,
      payments,
      refunds,
      tickets,
      attendance,
      lastSuccessfulSyncAt: cfg?.lastSyncAt ?? null,
    });

    const configuredId =
      (typeof process !== 'undefined' && process.env?.GOOGLE_SHEETS_SPREADSHEET_ID?.trim()) ||
      cfg?.spreadsheetId ||
      'UNCONFIGURED';

    const credentialsConfigured = Boolean(
      typeof process !== 'undefined' &&
        process.env?.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
        process.env?.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim()
    );

    return {
      ...buildDryRunPreview(configuredId, snapshot),
      credentialsConfigured,
      syncEnabled: Boolean(cfg?.enabled),
      connectionStatus: credentialsConfigured ? 'credentials_present_unverified' : 'credentials_missing',
    };
  },
});

