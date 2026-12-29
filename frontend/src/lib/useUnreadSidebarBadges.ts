import { useEffect, useMemo } from 'react';
import { useMutation } from 'convex/react';
import { api } from './api';

export type NotificationTab =
  | 'events'
  | 'students'
  | 'registrations'
  | 'payments'
  | 'refunds'
  | 'tickets'
  | 'hosts'
  | 'attendance'
  | 'notifications';

const TAB_CATEGORY_MAP: Record<NotificationTab, string[] | null> = {
  events: ['event', 'event_assignment', 'host_assignment'],
  students: ['student_account'],
  registrations: ['registration'],
  payments: ['payment'],
  refunds: ['refund'],
  tickets: ['ticket', 'attendance'],
  hosts: ['host_assignment', 'account_request'],
  attendance: ['attendance'],
  notifications: null,
};

/**
 * Shared real-time unread notification badge hook for Student, Host, and Admin portals.
 * - Derives unread counts reactively from Convex `notifications`.
 * - Automatically marks ONLY the active tab's category as read (up to `upToCreatedAt`)
 *   when the document is visible, never clearing concurrent newer updates or pending tasks.
 */
export function useUnreadSidebarBadges(
  sessionToken: string,
  notifications: any[] | undefined,
  activeTab: string,
  enabled: boolean
) {
  const markCategoryRead = useMutation(api.operations.markNotificationsByCategoryRead);

  const unreadList = useMemo(
    () => (notifications ?? []).filter((n) => !n.read),
    [notifications]
  );

  const counts = useMemo(() => {
    const out: Record<NotificationTab, number> = {
      events: 0,
      students: 0,
      registrations: 0,
      payments: 0,
      refunds: 0,
      tickets: 0,
      hosts: 0,
      attendance: 0,
      notifications: unreadList.length,
    };
    for (const n of unreadList) {
      const cat = String(n.category ?? '');
      for (const tabKey of Object.keys(TAB_CATEGORY_MAP) as NotificationTab[]) {
        if (tabKey === 'notifications') continue;
        const allowed = TAB_CATEGORY_MAP[tabKey];
        if (allowed && allowed.includes(cat)) out[tabKey]++;
      }
    }
    return out;
  }, [unreadList]);

  useEffect(() => {
    if (!enabled || !sessionToken || !notifications) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!(activeTab in TAB_CATEGORY_MAP)) return;

    const tabKey = activeTab as NotificationTab;
    const allowed = TAB_CATEGORY_MAP[tabKey];
    const relevant = unreadList.filter(
      (n) => !allowed || allowed.includes(String(n.category ?? ''))
    );
    if (relevant.length === 0) return;

    const maxCreatedAt = Math.max(...relevant.map((n) => n.createdAt));
    void markCategoryRead({
      sessionToken,
      tab: tabKey,
      upToCreatedAt: maxCreatedAt,
    }).catch(() => {});
  }, [enabled, sessionToken, notifications, activeTab, unreadList, markCategoryRead]);

  return counts;
}

