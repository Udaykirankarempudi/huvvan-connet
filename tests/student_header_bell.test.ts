import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(process.cwd());
const appShellSrc = readFileSync(resolve(root, 'frontend/src/components/AppShell.tsx'), 'utf8');
const studentSrc = readFileSync(resolve(root, 'frontend/src/pages/StudentDashboard.tsx'), 'utf8');
const adminSrc = readFileSync(resolve(root, 'frontend/src/pages/AdminDashboard.tsx'), 'utf8');
const hostSrc = readFileSync(resolve(root, 'frontend/src/pages/HostDashboard.tsx'), 'utf8');
const opsSrc = readFileSync(resolve(root, 'backend/convex/operations.ts'), 'utf8');

describe('Student Header Content & Real-Time Notification Bell', () => {
  it('removes breadcrumb and tagline universally in AppShell while preserving main header, brand gradient, and bellDotOnly', () => {
    expect(appShellSrc).not.toContain('<span>/</span>');
    expect(appShellSrc).not.toContain('<span>{title}</span>');
    expect(appShellSrc).not.toContain('{subtitle &&');
    expect(appShellSrc).toContain('linear-gradient(110deg, #172554 0%, #4338CA 50%, #6366F1 100%)');
    expect(appShellSrc).toContain('<h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">{activeLabel}</h1>');
    expect(appShellSrc).toContain('py-3.5');
    expect(appShellSrc).toContain('bellDotOnly = false');
    expect(appShellSrc).toContain('bg-[#EF4444]');
    expect(appShellSrc).toContain('data-testid="notification-bell-dot"');

    expect(studentSrc).toContain('bellDotOnly');
    expect(studentSrc).not.toContain('subtitle="Connect. Innovate. Build. Grow."');
  });

  it('guards auto mark-read against hidden tabs and renders multi-line notification messages', () => {
    expect(studentSrc).toContain('document.hidden');
    expect(studentSrc).toContain('whitespace-pre-line');
    expect(studentSrc).toContain('bg-[#EF4444]');
    expect(studentSrc).toContain('<h2 className="font-display text-xl font-bold text-[#171936]">Notifications</h2>');
  });

  it('keeps listMyNotifications bounded and enforces per-user unread rows on sendAnnouncement', () => {
    expect(opsSrc).toContain(".order('desc')");
    expect(opsSrc).toContain('.take(200)');
    expect(opsSrc).toContain("category: 'announcement'");
    expect(opsSrc).toContain('read: false');
    expect(opsSrc).toContain('n.userId !== user._id');
  });
});

