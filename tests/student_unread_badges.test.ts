import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

describe('Student Sidebar Real-Time Unread Notification Badges', () => {
  it('operations.ts exposes markNotificationsByCategoryRead with cutoff & ownership checks', () => {
    const src = read('backend/convex/operations.ts');
    expect(src).toContain('export const markNotificationsByCategoryRead = mutation(');
    expect(src).toContain('upToCreatedAt');
    expect(src).toContain('if (item.createdAt > cutoff) continue;');
    expect(src).toContain("events: ['event', 'event_assignment', 'host_assignment']");
    expect(src).toContain("registrations: ['registration']");
    expect(src).toContain("payments: ['payment']");
    expect(src).toContain("refunds: ['refund']");
    expect(src).toContain("tickets: ['ticket', 'attendance']");
    expect(src).toContain("requireSession(ctx, args.sessionToken)");
  });

  it('AppShell formats unread counts > 99 as 99+ and hides zero badges', () => {
    const src = read('frontend/src/components/AppShell.tsx');
    expect(src).toContain('item.badge > 0');
    expect(src).toContain("item.badge > 99 ? '99+' : item.badge");
  });

  it('StudentDashboard uses dynamic unread counts instead of permanent total record counts', () => {
    const src = read('frontend/src/pages/StudentDashboard.tsx');
    expect(src).toContain('badge: unreadEvents');
    expect(src).toContain('badge: unreadRegistrations');
    expect(src).toContain('badge: unreadPayments');
    expect(src).toContain('badge: unreadTickets');
    expect(src).toContain('badge: unreadCount');
    expect(src).toContain('markCategoryRead');
    expect(src).not.toContain('badge: (registrations ?? []).length');
    expect(src).not.toContain('badge: issuedTickets.length');
  });

  it('HostDashboard and AdminDashboard use shared useUnreadSidebarBadges (never permanent counts)', () => {
    const host = read('frontend/src/pages/HostDashboard.tsx');
    expect(host).toContain('useUnreadSidebarBadges');
    expect(host).toContain('badge: hostBadges.events');
    expect(host).toContain('badge: hostBadges.attendance');
    expect(host).not.toContain('badge: (assignedEvents ?? []).length');

    const admin = read('frontend/src/pages/AdminDashboard.tsx');
    expect(admin).toContain('useUnreadSidebarBadges');
    expect(admin).toContain('badge: adminBadges.registrations');
    expect(admin).toContain('badge: adminBadges.payments');
    expect(admin).toContain('badge: adminBadges.events');
    expect(admin).toContain('badge: adminBadges.notifications');
    expect(admin).not.toContain('badge: (events ?? []).length');
    expect(admin).not.toContain('badge: metrics?.pendingApprovals');
    expect(admin).not.toContain('badge: metrics?.awaitingPayments');
  });
});

