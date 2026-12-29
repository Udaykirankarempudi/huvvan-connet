import React, { useState } from 'react';
import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Logo } from './Logo';
import { getRoleLabel, type UserRole } from '../lib/session';
import '../styles/royalMetallicDashboard.css';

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
  bellDotOnly?: boolean;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  role,
  userName,
  userEmail,
  navItems,
  activeTab,
  onSelectTab,
  onLogout,
  unreadNotifications = 0,
  onOpenNotifications,
  bellDotOnly = false,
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

  const activeLabel = navItems.find((item) => item.id === activeTab)?.label ?? '';

  const roleThemeClass =
    role === 'admin'
      ? 'royal-metallic-dashboard--admin'
      : role === 'host'
        ? 'royal-metallic-dashboard--host'
        : 'royal-metallic-dashboard--student';

  const renderSidebar = (isMobileDrawer: boolean) => {
    const mini = !isMobileDrawer && collapsed;
    return (
      <div className="rmd-sidebar flex h-full flex-col bg-[#17145C] text-white">
        <div className={`flex items-center border-b border-[rgba(212,175,55,0.2)] py-5 ${mini ? 'justify-center px-2' : 'justify-between px-5'}`}>
          <a href="/" className="focus:outline-none" aria-label="HUVVAN CONNECT Home">
            <Logo inverted compact={mini} />
          </a>
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-[#CBD5E1] hover:bg-[rgba(212,175,55,0.14)] hover:text-[#F3D77F] lg:hidden cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            !mini && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="rounded-lg p-1.5 text-[#CBD5E1] hover:bg-[rgba(212,175,55,0.14)] hover:text-[#F3D77F] cursor-pointer"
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
              className="rounded-lg p-2 text-[#CBD5E1] hover:bg-[rgba(212,175,55,0.14)] hover:text-[#F3D77F] cursor-pointer"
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
                className={`rmd-sidebar-nav-item w-full flex items-center ${mini ? 'justify-center px-2' : 'justify-between px-3.5'} gap-2.5 rounded-xl py-2.5 text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'rmd-sidebar-nav-item--active'
                    : ''
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  {!mini && <span className="truncate">{item.label}</span>}
                </span>
                {!mini && typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="rounded-full bg-[rgba(212,175,55,0.22)] border border-[rgba(243,215,127,0.45)] px-2 py-0.5 text-[11px] font-bold text-[#F3D77F] tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[rgba(212,175,55,0.2)] p-3.5">
          {!mini && (
            <div className="rmd-sidebar-profile flex items-center gap-3 rounded-xl p-3">
              <div className="rmd-sidebar-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#F4F6F8]">{userName}</p>
                <p className="truncate text-[11px] text-[#9CA3AF]">{getRoleLabel(role)}</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            title={mini ? 'Sign Out' : undefined}
            className={`${!mini ? 'mt-2.5' : ''} flex w-full items-center justify-center gap-2 rounded-xl border border-[rgba(212,175,55,0.3)] px-3 py-2 text-xs font-semibold text-[#E5E7EB] hover:bg-[rgba(212,175,55,0.12)] hover:text-[#F3D77F] transition-colors cursor-pointer`}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {!mini && 'Sign Out'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={`royal-metallic-dashboard ${roleThemeClass} min-h-screen flex bg-[#F7F7FF] overflow-x-clip`}>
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
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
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
        <header
          className="rmd-topbar sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-white/15 px-4 sm:px-6 lg:px-8 py-3.5 no-print"
          style={{
            background: 'linear-gradient(110deg, #172554 0%, #4338CA 50%, #6366F1 100%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[rgba(212,175,55,0.34)] p-2 text-[#E5E7EB] hover:bg-[rgba(212,175,55,0.14)] hover:text-[#F3D77F] lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">{activeLabel}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {headerActions}
            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="relative rounded-xl border border-[rgba(212,175,55,0.34)] bg-[rgba(20,21,26,0.9)] p-2 text-[#E5E7EB] hover:border-[#F3D77F] hover:text-[#F3D77F] transition-colors cursor-pointer"
                aria-label={`Notifications (${unreadNotifications} unread)`}
              >
                <Bell className="h-4.5 w-4.5" aria-hidden="true" />
                {unreadNotifications > 0 &&
                  (bellDotOnly ? (
                    <span
                      data-testid="notification-bell-dot"
                      className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#EF4444] ring-2 ring-[#080809]"
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  ))}
              </button>
            )}
            <div className="hidden sm:flex flex-col items-end leading-tight pl-1">
              <span className="text-xs font-bold text-[#F4F6F8]">{userName}</span>
              <span className="text-[11px] text-[#9CA3AF]">{userEmail}</span>
            </div>
          </div>
        </header>

        <main className="rmd-main flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
};
