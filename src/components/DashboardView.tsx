import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarDays, CheckSquare, Compass, PlusCircle, Ticket, Users, Wallet } from 'lucide-react';
import { calculateBudget, formatCurrency } from '../../shared/planningMath';
import type {
  BudgetItemRecord,
  EventRecord,
  EventRegistrationRecord,
  NotificationRecord,
  PublicEventRecord,
  SavedItemRecord,
  TaskItemRecord,
} from '../../shared/types';
import type { NavRoute } from './AppShell';
import { EmptyState } from './CommonUI';

interface DashboardViewProps {
  userDisplayName: string;
  events: EventRecord[];
  activeEvent: EventRecord | null;
  budgetItems: BudgetItemRecord[];
  tasks: TaskItemRecord[];
  savedItems: SavedItemRecord[];
  notifications: NotificationRecord[];
  publicEventsMap: Record<string, PublicEventRecord>;
  registrations: EventRegistrationRecord[];
  onNavigate: (route: NavRoute) => void;
  onSelectEvent: (eventId: string) => void;
  onOpenRegistration: (eventId: string) => void;
  onLoadSampleEvent: () => Promise<void>;
  isDemoMode: boolean;
}

export function DashboardView({
  userDisplayName,
  events,
  activeEvent,
  budgetItems,
  tasks,
  savedItems,
  notifications,
  publicEventsMap,
  registrations,
  onNavigate,
  onSelectEvent,
  onOpenRegistration,
  onLoadSampleEvent,
  isDemoMode,
}: DashboardViewProps) {
  const activeEvents = events.filter((e) => e.status !== 'archived');
  const plannedCount = events.filter((e) => e.status === 'planned').length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingEvents = activeEvents
    .filter((e) => e.startDate >= todayIso)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const pendingTasks = tasks.filter((t) => t.status !== 'completed');
  const overdueTasks = pendingTasks.filter((t) => t.dueDate < todayIso);

  const budgetSummary = activeEvent
    ? calculateBudget(budgetItems, activeEvent.totalBudget)
    : null;

  const chartData = budgetSummary
    ? budgetSummary.byCategory.map((c) => ({
        category: c.category,
        amount: c.totalAmount,
      }))
    : [];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Welcome back, {userDisplayName}</h2>
          <p className="mt-1 text-sm text-slate-600">
            Coordinate venue research, catering estimates, deterministic budgets, schedules, and risks from one workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!isDemoMode && events.length === 0 && (
            <button
              type="button"
              onClick={onLoadSampleEvent}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap"
            >
              Load Sample Walkthrough (Demo)
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create Event</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Events</span>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {events.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {plannedCount} planned · {activeEvents.length - plannedCount} draft/active
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active Event Budget</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {activeEvent && budgetSummary
              ? formatCurrency(budgetSummary.grandTotal, activeEvent.currency)
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {activeEvent && budgetSummary
              ? `Limit ${formatCurrency(budgetSummary.budgetLimit, activeEvent.currency)} (${budgetSummary.utilizationPercent}%)`
              : 'No active event selected'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pending & Overdue Tasks</span>
            <CheckSquare className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {pendingTasks.length}
          </p>
          <p className={`mt-1 text-xs ${overdueTasks.length > 0 ? 'text-red-700 font-medium' : 'text-slate-500'}`}>
            {overdueTasks.length} overdue for active event
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Saved Venues & Catering</span>
            <Compass className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {savedItems.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Bookmarked across workspace
          </p>
        </div>
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="No events created yet"
          description="Start by entering your event requirements in the creation wizard, or load the illustrative Kochi Hackathon walkthrough to inspect how multi-agent plans work."
          actionLabel="Create Your First Event"
          onAction={() => onNavigate('create')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Budget Overview Chart */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Budget Overview {activeEvent ? `— ${activeEvent.name}` : ''}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Allocated line items by category (estimates & confirmed quotes combined)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('budget')}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                Open Budget Planner
              </button>
            </div>

            {chartData.length > 0 ? (
              <div className="mt-5 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      formatter={(value) =>
                        activeEvent ? formatCurrency(Number(value ?? 0), activeEvent.currency) : String(value ?? 0)
                      }
                    />
                    <Bar dataKey="amount" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="mt-8 text-sm text-slate-500">
                Run multi-agent planning or add budget line items to view category distribution.
              </p>
            )}
          </div>

          {/* Upcoming Events & Recent Notifications */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">Upcoming Events</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  View All
                </button>
              </div>
              {upcomingEvents.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No upcoming events scheduled.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-200">
                  {upcomingEvents.slice(0, 4).map((ev) => (
                    <li key={ev.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectEvent(ev.id);
                            onNavigate('plan');
                          }}
                          className="text-sm font-medium text-slate-900 hover:text-blue-700 truncate block text-left"
                        >
                          {ev.name}
                        </button>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {ev.startDate} · {ev.location} · {ev.participantCount} pax
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenRegistration(ev.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                        >
                          <Ticket className="w-3 h-3" />
                          <span>Registration</span>
                        </button>
                        <span className="text-xs font-medium text-slate-600 capitalize">
                          {ev.status}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <h3 className="text-base font-semibold text-slate-900">Recent Planning Activity</h3>
              {notifications.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  Activity alerts and planning warnings will appear here once you create or run an event plan.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-200 text-xs">
                  {notifications.slice(0, 4).map((n) => (
                    <li key={n.id} className="py-2.5">
                      <p className="font-medium text-slate-900">{n.title}</p>
                      <p className="text-slate-600 mt-0.5">{n.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Admin Event Registrations Overview */}
          <div className="lg:col-span-12 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-600" />
                  <span>Event Registrations</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Monitor seat capacity, open spots, and recent participant sign-ups across your events.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('registrations')}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
              >
                Manage All Registrations
              </button>
            </div>

            {(() => {
              const totalCapacity = events.reduce(
                (sum, ev) => sum + (publicEventsMap[ev.id]?.participantCount ?? ev.participantCount),
                0
              );
              const totalOccupied = events.reduce(
                (sum, ev) =>
                  sum +
                  (publicEventsMap[ev.id]?.registeredCount ??
                    registrations.filter((r) => r.eventId === ev.id).length),
                0
              );
              const totalAvailable = Math.max(0, totalCapacity - totalOccupied);
              const eventLookup = Object.fromEntries(events.map((e) => [e.id, e.name]));

              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5">
                      <span className="text-xs text-slate-500">Total Registrations</span>
                      <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                        {registrations.length}
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5">
                      <span className="text-xs text-slate-500">Occupied / Total Seats</span>
                      <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                        {totalOccupied} / {totalCapacity}
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5">
                      <span className="text-xs text-slate-500">Available Seats</span>
                      <p
                        className={`mt-1 text-xl font-semibold font-mono tabular-nums ${
                          totalAvailable === 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {totalAvailable}
                      </p>
                    </div>
                  </div>

                  {registrations.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No participant registrations recorded yet. Click <strong>Registration</strong> on any event to open or share its registration form.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-md">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="px-3.5 py-2.5 font-medium">Reg ID</th>
                            <th className="px-3.5 py-2.5 font-medium">Participant</th>
                            <th className="px-3.5 py-2.5 font-medium">Email</th>
                            <th className="px-3.5 py-2.5 font-medium">Phone</th>
                            <th className="px-3.5 py-2.5 font-medium">Event</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {registrations.slice(0, 5).map((r) => (
                            <tr key={`${r.eventId}_${r.id}`}>
                              <td className="px-3.5 py-2.5 font-mono text-slate-800 whitespace-nowrap">
                                {r.registrationCode}
                              </td>
                              <td className="px-3.5 py-2.5 font-medium text-slate-900">{r.fullName}</td>
                              <td className="px-3.5 py-2.5 text-slate-700">{r.email}</td>
                              <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600">
                                {r.phone}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700">
                                {eventLookup[r.eventId] || r.eventId}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
