import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bookmark,
  Bot,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  Compass,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  ShieldAlert,
  Ticket,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import type { EventRecord, NotificationRecord, UserRole } from '../../shared/types';

export type NavRoute =
  | 'dashboard'
  | 'create'
  | 'events'
  | 'register'
  | 'registrations'
  | 'plan'
  | 'venues'
  | 'catering'
  | 'budget'
  | 'schedule'
  | 'tasks'
  | 'risks'
  | 'saved'
  | 'assistant'
  | 'settings'
  | 'member-dashboard'
  | 'member-registrations';

const ADMIN_NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create', label: 'Create Event', icon: PlusCircle },
  { id: 'events', label: 'My Events', icon: FolderKanban },
  { id: 'registrations', label: 'Event Registrations', icon: Users },
  { id: 'register', label: 'Registration Form', icon: Ticket },
  { id: 'plan', label: 'Event Plans', icon: Compass },
  { id: 'venues', label: 'Venues', icon: Compass },
  { id: 'catering', label: 'Catering & Food', icon: Utensils },
  { id: 'budget', label: 'Budget', icon: Wallet },
  { id: 'schedule', label: 'Schedule', icon: CalendarDays },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'risks', label: 'Risks & Weather', icon: ShieldAlert },
  { id: 'saved', label: 'Saved Items', icon: Bookmark },
  { id: 'assistant', label: 'AI Planning Assistant', icon: Bot },
  { id: 'settings', label: 'Settings / Profile', icon: Settings },
];

const MEMBER_NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'member-dashboard', label: 'Available Events', icon: CalendarDays },
  { id: 'register', label: 'Event Registration', icon: Ticket },
  { id: 'member-registrations', label: 'My Registrations', icon: ClipboardCheck },
];

interface AppShellProps {
  userRole: UserRole;
  sessionId?: string | null;
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  events: EventRecord[];
  activeEventId: string | null;
  onSelectEvent: (eventId: string) => void;
  notifications: NotificationRecord[];
  onMarkNotificationRead: (id: string) => void;
  userDisplayName: string;
  userEmail?: string | null;
  isDemoMode: boolean;
  onSignInFromDemo: () => void;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

export function AppShell({
  userRole,
  sessionId,
  activeRoute,
  onNavigate,
  events,
  activeEventId,
  onSelectEvent,
  notifications,
  onMarkNotificationRead,
  userDisplayName,
  userEmail,
  isDemoMode,
  onSignInFromDemo,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems = userRole === 'member' ? MEMBER_NAV_ITEMS : ADMIN_NAV_ITEMS;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeRouteLabel = navItems.find((i) => i.id === activeRoute)?.label ?? navItems[0].label;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate(userRole === 'member' ? 'member-dashboard' : 'dashboard')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          EventFlow
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5" aria-label="Primary Sidebar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors text-left whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white font-medium'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 text-xs text-slate-600">
        <div className="px-2 py-1.5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium text-slate-900 truncate">{userDisplayName}</p>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded ${
                userRole === 'admin'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {isDemoMode ? 'Demo' : userRole}
            </span>
          </div>
          {userEmail && <p className="text-slate-500 truncate">{userEmail}</p>}
          {sessionId && !isDemoMode && (
            <p
              className="text-[10px] font-mono text-slate-400 truncate"
              title={`Active Session ID: ${sessionId}`}
            >
              Session: {sessionId.slice(0, 14)}…
            </p>
          )}
        </div>
        {isDemoMode ? (
          <button
            type="button"
            onClick={onSignInFromDemo}
            className="mt-2 w-full px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
          >
            Sign In to Save Changes
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="mt-1 w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {isDemoMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2 no-print">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Demo Walkthrough Mode: Exploring sample Kochi Hackathon data. Sign in to save events,
                register seats, or run live AI research.
              </span>
            </span>
            <button
              type="button"
              onClick={onSignInFromDemo}
              className="font-semibold underline hover:text-amber-950 whitespace-nowrap"
            >
              Open Login Portal
            </button>
          </div>
        )}

        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20 no-print">
          <div className="px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  {userRole === 'member' ? 'Event Member Dashboard' : 'Admin Dashboard'}
                </p>
                <h1 className="text-base font-semibold text-slate-900 truncate">{activeRouteLabel}</h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {userRole === 'admin' && events.length > 0 && (
                <select
                  aria-label="Active Event"
                  value={activeEventId || ''}
                  onChange={(e) => onSelectEvent(e.target.value)}
                  className="max-w-[220px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>
              )}

              {userRole === 'admin' && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    className="relative p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md bg-white"
                    aria-label="Notifications"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="ml-1 text-[11px] font-mono tabular-nums font-semibold text-blue-700">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-lg shadow-lg z-40 p-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                        <span className="text-xs font-semibold text-slate-900">Notifications</span>
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs text-slate-500 hover:text-slate-900"
                        >
                          Close
                        </button>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="py-4 text-xs text-slate-500 text-center">No notifications yet.</p>
                      ) : (
                        <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                          {notifications.slice(0, 8).map((n) => (
                            <li key={n.id} className="py-2.5 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <p className={`font-medium ${n.read ? 'text-slate-600' : 'text-slate-900'}`}>
                                  {n.title}
                                </p>
                                {!n.read && (
                                  <button
                                    type="button"
                                    onClick={() => onMarkNotificationRead(n.id)}
                                    className="text-blue-700 hover:underline shrink-0"
                                  >
                                    Mark read
                                  </button>
                                )}
                              </div>
                              <p className="mt-0.5 text-slate-600">{n.message}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
