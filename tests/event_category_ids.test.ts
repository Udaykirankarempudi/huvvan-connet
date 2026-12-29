import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  EVENT_CATEGORY_CODES,
  formatEventId,
  getEventCategoryCode,
  getEventCategoryCounterName,
  getIstYear,
  nextEventCode,
  type EventCategory,
} from '../backend/convex/lib/security';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

function createMockEventCtx(existingCodes: string[] = []) {
  const sequences = new Map<string, { _id: string; name: string; value: number }>();
  const eventCodeSet = new Set<string>(existingCodes);
  let seqIdCounter = 0;

  return {
    sequences,
    eventCodeSet,
    db: {
      query: (table: string) => ({
        withIndex: (_index: string, cb: (q: { eq: (f: string, val: string) => void }) => void) => {
          let lookedUp = '';
          cb({
            eq: (_f: string, val: string) => {
              lookedUp = val;
            },
          });
          return {
            unique: async () => {
              if (table === 'sequences') {
                return sequences.get(lookedUp) ?? null;
              }
              if (table === 'events') {
                return eventCodeSet.has(lookedUp) ? { eventCode: lookedUp } : null;
              }
              return null;
            },
          };
        },
      }),
      patch: async (id: string, patch: { value: number }) => {
        for (const [k, v] of sequences.entries()) {
          if (v._id === id) {
            sequences.set(k, { ...v, value: patch.value });
            return;
          }
        }
      },
      insert: async (_table: string, doc: { name: string; value: number }) => {
        const id = `seq_${++seqIdCounter}`;
        sequences.set(doc.name, { _id: id, name: doc.name, value: doc.value });
        return id;
      },
    },
  } as any;
}

describe('Dynamic Category-Based Event ID Generation', () => {
  it('maps all five event categories to the required codes', () => {
    expect(EVENT_CATEGORY_CODES).toEqual({
      Hackathon: 'HK',
      Workshop: 'WS',
      Innovation: 'IV',
      Summit: 'SM',
      Competition: 'CP',
    });
    expect(getEventCategoryCode('Hackathon')).toBe('HK');
    expect(getEventCategoryCode('Workshop')).toBe('WS');
    expect(getEventCategoryCode('Innovation')).toBe('IV');
    expect(getEventCategoryCode('Summit')).toBe('SM');
    expect(getEventCategoryCode('Competition')).toBe('CP');
  });

  it('uses independent permanent counters starting at 01 per category', async () => {
    const ctx = createMockEventCtx();
    const ts2026 = Date.UTC(2026, 5, 15, 6, 0, 0);

    expect(await nextEventCode(ctx, 'Hackathon', ts2026)).toBe('HC-HK2026-01');
    expect(await nextEventCode(ctx, 'Workshop', ts2026)).toBe('HC-WS2026-01');
    expect(await nextEventCode(ctx, 'Innovation', ts2026)).toBe('HC-IV2026-01');
    expect(await nextEventCode(ctx, 'Summit', ts2026)).toBe('HC-SM2026-01');
    expect(await nextEventCode(ctx, 'Competition', ts2026)).toBe('HC-CP2026-01');

    // Second event in Hackathon increments only Hackathon
    expect(await nextEventCode(ctx, 'Hackathon', ts2026)).toBe('HC-HK2026-02');
    expect(await nextEventCode(ctx, 'Workshop', ts2026)).toBe('HC-WS2026-02');
  });

  it('uses IST calendar year and never resets sequences across year transitions', async () => {
    const ctx = createMockEventCtx();
    // 2026-12-31 18:29:59 UTC == 2026-12-31 23:59:59 IST -> 2026
    const beforeMidnightIst = Date.UTC(2026, 11, 31, 18, 29, 59);
    // 2026-12-31 18:30:00 UTC == 2027-01-01 00:00:00 IST -> 2027
    const afterMidnightIst = Date.UTC(2026, 11, 31, 18, 30, 0);
    const in2028Ist = Date.UTC(2028, 0, 10, 6, 0, 0);

    expect(getIstYear(beforeMidnightIst)).toBe(2026);
    expect(getIstYear(afterMidnightIst)).toBe(2027);

    expect(await nextEventCode(ctx, 'Hackathon', beforeMidnightIst)).toBe('HC-HK2026-01');
    expect(await nextEventCode(ctx, 'Hackathon', beforeMidnightIst)).toBe('HC-HK2026-02');
    // Year rolls to 2027, sequence continues at 03 (never resets to 01)
    expect(await nextEventCode(ctx, 'Hackathon', afterMidnightIst)).toBe('HC-HK2027-03');
    // Year rolls to 2028, sequence continues at 04
    expect(await nextEventCode(ctx, 'Hackathon', in2028Ist)).toBe('HC-HK2028-04');
  });

  it('expands sequence numbers naturally beyond 99 without truncation', () => {
    expect(formatEventId('Workshop', 2026, 9)).toBe('HC-WS2026-09');
    expect(formatEventId('Workshop', 2026, 99)).toBe('HC-WS2026-99');
    expect(formatEventId('Workshop', 2026, 100)).toBe('HC-WS2026-100');
    expect(formatEventId('Competition', 2027, 1000)).toBe('HC-CP2027-1000');
  });

  it('skips colliding existing Event IDs and never reuses deleted IDs', async () => {
    const ctx = createMockEventCtx(['HC-HK2026-01', 'HC-HK2026-02']);
    const ts2026 = Date.UTC(2026, 3, 1, 6, 0, 0);

    // Defensive collision guard jumps past existing IDs
    expect(await nextEventCode(ctx, 'Hackathon', ts2026)).toBe('HC-HK2026-03');
    // Even if HC-HK2026-03 were deleted, counter stays at 3 -> next is 04
    ctx.eventCodeSet.delete('HC-HK2026-03');
    expect(await nextEventCode(ctx, 'Hackathon', ts2026)).toBe('HC-HK2026-04');
  });

  it('uses distinct counter keys for every category', () => {
    const categories: EventCategory[] = ['Hackathon', 'Workshop', 'Innovation', 'Summit', 'Competition'];
    const keys = categories.map((c) => getEventCategoryCounterName(c));
    expect(new Set(keys).size).toBe(5);
  });

  it('events.ts uses nextEventCode on create and duplicate and preserves eventCode on edit/delete', () => {
    const src = read('backend/convex/events.ts');
    const calls = src.match(/nextEventCode\(ctx,/g) ?? [];
    expect(calls.length).toBe(2);
    expect(src).not.toContain("nextSequenceCode(ctx, 'event', 'HC-EVT')");
  });
});

describe('Admin Dashboard Module Removal & Event Search', () => {
  it('removes Recent Activity, Website & Branding, Registration Forms, Google Sheets, and Audit Logs from AdminDashboard', () => {
    const src = read('frontend/src/pages/AdminDashboard.tsx');
    expect(src).not.toContain("label: 'Website & Branding'");
    expect(src).not.toContain("label: 'Registration Forms'");
    expect(src).not.toContain("label: 'Google Sheets'");
    expect(src).not.toContain("label: 'Audit Logs'");
    expect(src).not.toContain('Recent Activity');
    expect(src).not.toContain('Google Sheets Sync');
    expect(src).not.toContain("tab === 'cms'");
    expect(src).not.toContain("tab === 'forms'");
    expect(src).not.toContain("tab === 'sheets'");
    expect(src).not.toContain("tab === 'audit'");
    expect(src).not.toContain('RegistrationFormBuilder');
    expect(src).not.toContain('CmsDraftForm');
  });

  it('preserves remaining Admin navigation modules and supports Event ID, name, and category search', () => {
    const src = read('frontend/src/pages/AdminDashboard.tsx');
    expect(src).toContain("id: 'dashboard', label: 'Dashboard'");
    expect(src).toContain("id: 'events', label: 'Events'");
    expect(src).toContain("id: 'students', label: 'Students'");
    expect(src).toContain("id: 'registrations', label: 'Registrations'");
    expect(src).toContain("id: 'payments', label: 'Payment Verification'");
    expect(src).toContain("id: 'refunds', label: 'Refunds'");
    expect(src).toContain("id: 'tickets', label: 'Tickets & Attendance'");
    expect(src).toContain("id: 'hosts', label: 'Hosts'");
    expect(src).toContain("id: 'notifications', label: 'Notifications'");
    expect(src).toContain("id: 'reports', label: 'Reports'");
    expect(src).toContain("id: 'settings', label: 'Settings'");
    expect(src).toContain('e.category.toLowerCase().includes(q)');
    expect(src).toContain('e.eventCode.toLowerCase().includes(q)');
    expect(src).toContain('e.title.toLowerCase().includes(q)');
    expect(src).toContain('Search Event ID, name, or category…');
  });
});

