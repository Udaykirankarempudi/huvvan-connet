import React, { useState } from 'react';
import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Logo } from './Logo';
import { getRoleLabel, type UserRole } from '../lib/session';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  role: UserRole;
  userName: string;
  userEmail: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onLogout: () => void;
  unreadNotifications?: number;
  onOpenNotifications?: () => void;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  subtitle,
  role,
  userName,
  userEmail,
  navItems,
  activeTab,
  onSelectTab,
  onLogout,
  unreadNotifications = 0,
  onOpenNotifications,
  headerActions,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const initials =
    userName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'HC';

  const activeLabel = navItems.find((item) => item.id === activeTab)?.label ?? title;

  const renderSidebar = (isMobileDrawer: boolean) => {
    const mini = !isMobileDrawer && collapsed;
    return (
      <div className="flex h-full flex-col bg-[#17145C] text-white">
        <div className={`flex items-center border-b border-white/10 py-5 ${mini ? 'justify-center px-2' : 'justify-between px-5'}`}>
          <a href="/" className="focus:outline-none" aria-label="HUVVAN CONNECT Home">
            <Logo inverted compact={mini} />
          </a>
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-indigo-200 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            !mini && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="rounded-lg p-1.5 text-indigo-200 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {mini && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="rounded-lg p-2 text-indigo-200 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1" aria-label="Dashboard navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                title={mini ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center ${mini ? 'justify-center px-2' : 'justify-between px-3.5'} gap-2.5 rounded-xl py-2.5 text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#7047F5] to-[#3987FF] text-white shadow-lg shadow-indigo-950/40'
                    : 'text-indigo-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  {!mini && <span className="truncate">{item.label}</span>}
                </span>
                {!mini && typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3.5">
          {!mini && (
            <div className="flex items-center gap-3 rounded-xl bg-white/8 p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#7047F5] to-[#3987FF] text-xs font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{userName}</p>
                <p className="truncate text-[11px] text-indigo-200">{getRoleLabel(role)}</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            title={mini ? 'Sign Out' : undefined}
            className={`${!mini ? 'mt-2.5' : ''} flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-indigo-100 hover:bg-white/10 hover:text-white transition-colors cursor-pointer`}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {!mini && 'Sign Out'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F7F7FF] overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen transition-[width] duration-200 no-print ${
          collapsed ? 'lg:w-[4.75rem]' : 'lg:w-[17rem]'
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#17145C]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E8E8F5] bg-white/88 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3.5 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#E8E8F5] p-2 text-[#171936] hover:bg-[#F7F7FF] lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#747895] truncate">
                <span>{title}</span>
                <span>/</span>
                <span className="text-[#7047F5] font-semibold truncate">{activeLabel}</span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#171936] truncate">{activeLabel}</h1>
              {subtitle && <p className="hidden sm:block text-xs text-[#747895] truncate">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {headerActions}
            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="relative rounded-xl border border-[#E8E8F5] bg-white p-2 text-[#171936] hover:bg-[#F7F7FF] transition-colors cursor-pointer"
                aria-label={`Notifications (${unreadNotifications} unread)`}
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#7047F5] px-1 text-[10px] font-bold text-white">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>
            )}
            <div className="hidden sm:flex flex-col items-end leading-tight pl-1">
              <span className="text-xs font-semibold text-[#171936]">{userName}</span>
              <span className="text-[11px] text-[#747895]">{userEmail}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
};
