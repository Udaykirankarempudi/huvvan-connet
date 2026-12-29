import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

type MockNotif = {
  id: string;
  userId: string;
  category: 'ticket' | 'attendance' | 'payment' | 'event' | 'registration';
  read: boolean;
  createdAt: number;
};

function countUnread(list: MockNotif[], userId: string, category: 'ticket' | 'attendance') {
  return list.filter((n) => n.userId === userId && !n.read && n.category === category).length;
}

function formatBadge(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

function markCategorySeen(
  list: MockNotif[],
  userId: string,
  tab: 'digital_tickets' | 'attendance',
  upToCreatedAt: number
): MockNotif[] {
  const allowed = tab === 'digital_tickets' ? 'ticket' : 'attendance';
  return list.map((n) => {
    if (n.userId !== userId) return n;
    if (n.read) return n;
    if (n.createdAt > upToCreatedAt) return n;
    if (n.category !== allowed) return n;
    return { ...n, read: true };
  });
}

describe('Student My Tickets Sub-Tab Persistent Unread Counts', () => {
  it('operations.ts exposes independent digital_tickets and attendance categories with ownership and cutoff guards', () => {
    const ops = read('backend/convex/operations.ts');
    expect(ops).toContain("v.literal('digital_tickets')");
    expect(ops).toContain("digital_tickets: ['ticket']");
    expect(ops).toContain("attendance: ['attendance']");
    expect(ops).toContain('if (item.createdAt > cutoff) continue;');
    expect(ops).toContain("requireSession(ctx, args.sessionToken)");
    expect(ops).toContain("q.eq('userId', user._id)");
  });

  it('ticket issuance and both attendance paths emit unread notifications', () => {
    const regs = read('backend/convex/registrations.ts');
    expect(regs).toContain("category: 'ticket'");

    const att = read('backend/convex/attendance.ts');
    const attendanceNotifMatches = att.match(/category:\s*'attendance'/g) ?? [];
    expect(attendanceNotifMatches.length).toBeGreaterThanOrEqual(2);
  });

  it('FormControls Tabs supports royal-gold badge, hides zero counts, and caps at 99+', () => {
    const src = read('frontend/src/components/FormControls.tsx');
    expect(src).toContain("badgeVariant?: 'default' | 'royal-gold'");
    expect(src).toContain("typeof item.badge === 'number' && item.badge > 0");
    expect(src).toContain("item.badge! > 99 ? '99+' : String(item.badge)");
    expect(src).toContain('bg-[#D4AF37]');
    expect(src).toContain('text-[#080809]');
    expect(src).toContain('data-testid={`tab-unread-badge-${item.id}`}');
  });

  it('StudentDashboard replaces permanent total counts with independent unread sub-tab tracking and visibility gating', () => {
    const src = read('frontend/src/pages/StudentDashboard.tsx');
    expect(src).toContain('badgeVariant="royal-gold"');
    expect(src).toContain("{ id: 'tickets', label: 'My Digital Tickets', badge: unreadDigitalTickets }");
    expect(src).toContain("{ id: 'attendance', label: 'Attendance History', badge: unreadAttendance }");
    expect(src).not.toContain("{ id: 'tickets', label: 'My Digital Tickets', count: (tickets ?? []).length }");
    expect(src).not.toContain("{ id: 'attendance', label: 'Attendance History', count: (attendanceHistory ?? []).length }");
    expect(src).toContain("document.addEventListener('visibilitychange', onVisibilityChange)");
    expect(src).toContain("isTicketsSubTab ? tickets !== undefined : attendanceHistory !== undefined");
    expect(src).toContain("const apiTab = isTicketsSubTab ? 'digital_tickets' : 'attendance'");
    expect(src).toContain('window.requestAnimationFrame');
    expect(src).toContain('window.cancelAnimationFrame(rafId)');
  });

  it('maintains independent counts, hides zeros, caps 99+, protects concurrent updates, and isolates students', () => {
    let store: MockNotif[] = [
      // Historical already-read records
      { id: 'h1', userId: 's1', category: 'ticket', read: true, createdAt: 100 },
      { id: 'h2', userId: 's1', category: 'attendance', read: true, createdAt: 101 },
    ];
    expect(formatBadge(countUnread(store, 's1', 'ticket'))).toBeNull();
    expect(formatBadge(countUnread(store, 's1', 'attendance'))).toBeNull();

    // Two new tickets + one attendance for s1, plus one ticket for s2
    store = [
      ...store,
      { id: 't1', userId: 's1', category: 'ticket', read: false, createdAt: 200 },
      { id: 't2', userId: 's1', category: 'ticket', read: false, createdAt: 300 },
      { id: 'a1', userId: 's1', category: 'attendance', read: false, createdAt: 250 },
      { id: 's2-t1', userId: 's2', category: 'ticket', read: false, createdAt: 220 },
    ];
    expect(formatBadge(countUnread(store, 's1', 'ticket'))).toBe('2');
    expect(formatBadge(countUnread(store, 's1', 'attendance'))).toBe('1');
    expect(formatBadge(countUnread(store, 's2', 'ticket'))).toBe('1');

    // A new ticket arrives at 400 concurrently while student marks upToCreatedAt=300
    store = [...store, { id: 't3', userId: 's1', category: 'ticket', read: false, createdAt: 400 }];
    store = markCategorySeen(store, 's1', 'digital_tickets', 300);

    // Concurrent ticket t3 remains unread, attendance a1 untouched, s2 untouched
    expect(formatBadge(countUnread(store, 's1', 'ticket'))).toBe('1');
    expect(formatBadge(countUnread(store, 's1', 'attendance'))).toBe('1');
    expect(formatBadge(countUnread(store, 's2', 'ticket'))).toBe('1');

    // Student views My Digital Tickets again (upToCreatedAt=400) -> clears tickets only
    store = markCategorySeen(store, 's1', 'digital_tickets', 400);
    expect(formatBadge(countUnread(store, 's1', 'ticket'))).toBeNull();
    expect(formatBadge(countUnread(store, 's1', 'attendance'))).toBe('1');

    // Student opens Attendance History -> clears attendance only
    store = markCategorySeen(store, 's1', 'attendance', 250);
    expect(formatBadge(countUnread(store, 's1', 'attendance'))).toBeNull();

    // 99+ cap
    expect(formatBadge(99)).toBe('99');
    expect(formatBadge(100)).toBe('99+');
  });
});

