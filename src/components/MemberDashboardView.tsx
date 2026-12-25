import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  RefreshCw,
  Search,
  Ticket,
  Users,
} from 'lucide-react';
import type {
  AuthUser,
  MemberRegistrationItem,
  PublicEventRecord,
} from '../../shared/types';
import { EmptyState } from './CommonUI';

interface MemberDashboardViewProps {
  member: AuthUser;
  availableEvents: PublicEventRecord[];
  registeredEventIds: string[];
  myRegistrations: MemberRegistrationItem[];
  loading: boolean;
  initialView?: 'overview' | 'my-registrations';
  onRefresh: () => Promise<void>;
  onOpenRegistration: (eventId: string) => void;
}

export function MemberDashboardView({
  member,
  availableEvents,
  registeredEventIds,
  myRegistrations,
  loading,
  initialView = 'overview',
  onRefresh,
  onOpenRegistration,
}: MemberDashboardViewProps) {
  const [viewMode, setViewMode] = useState<'overview' | 'my-registrations'>(initialView);
  const [searchQuery, setSearchQuery] = useState('');

  const registeredSet = useMemo(() => new Set(registeredEventIds), [registeredEventIds]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableEvents.filter((ev) => {
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.eventType.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        (ev.venueName || '').toLowerCase().includes(q) ||
        (ev.description || '').toLowerCase().includes(q)
      );
    });
  }, [availableEvents, searchQuery]);

  const emailsSentCount = myRegistrations.filter((r) => r.emailStatus === 'sent').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
            Event Member Portal
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-900">
            Welcome, {member.fullName}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse available events, register for open seats, and verify your confirmation status and email receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center p-1 bg-slate-100 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                viewMode === 'overview'
                  ? 'bg-white shadow-sm text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Available Events ({availableEvents.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('my-registrations')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                viewMode === 'my-registrations'
                  ? 'bg-white shadow-sm text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              My Registrations ({myRegistrations.length})
            </button>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Open Events</span>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {availableEvents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Accepting participant sign-ups</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>My Registered Events</span>
            <Ticket className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {myRegistrations.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Confirmed reservations</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Confirmation Emails</span>
            <Mail className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {emailsSentCount} / {myRegistrations.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">{member.email}</p>
        </div>
      </div>

      {/* Available Events Tab */}
      {viewMode === 'overview' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search events by name, type, city, or venue..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <span className="text-xs text-slate-500">
              Showing {filteredEvents.length} available event{filteredEvents.length === 1 ? '' : 's'}
            </span>
          </div>

          {filteredEvents.length === 0 ? (
            <EmptyState
              title="No open events available right now"
              description="Once an Event Administrator publishes events for registration, they will appear here automatically."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredEvents.map((ev) => {
                const totalSeats = Math.max(1, ev.participantCount);
                const availableSeats = Math.max(0, totalSeats - ev.registeredCount);
                const isFull = availableSeats === 0;
                const alreadyRegistered = registeredSet.has(ev.id);
                const dateDisplay =
                  ev.startDate === ev.endDate ? ev.startDate : `${ev.startDate} to ${ev.endDate}`;
                const timeDisplay =
                  ev.startTime && ev.endTime
                    ? `${ev.startTime} – ${ev.endTime}`
                    : ev.startTime || '09:00 – 17:00';

                return (
                  <div
                    key={ev.id}
                    className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-500">{ev.eventType}</span>
                        {alreadyRegistered ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Registered</span>
                          </span>
                        ) : (
                          <span className={`font-medium ${isFull ? 'text-red-700' : 'text-blue-700'}`}>
                            {isFull ? 'Full Capacity' : `${availableSeats} seats left`}
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-slate-900">{ev.name}</h3>
                        {ev.description && (
                          <p className="mt-1.5 text-xs text-slate-600 line-clamp-3 leading-relaxed">
                            {ev.description}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5 pt-3 border-t border-slate-100 text-xs text-slate-700">
                        <div className="flex items-center gap-2">
                          <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono tabular-nums">{dateDisplay}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono tabular-nums">{timeDisplay}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{ev.venueName || ev.location}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono tabular-nums">
                            {ev.registeredCount} / {totalSeats} seats occupied
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                      {alreadyRegistered ? (
                        <button
                          type="button"
                          onClick={() => setViewMode('my-registrations')}
                          className="w-full px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors"
                        >
                          View Registration Status
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isFull}
                          onClick={() => onOpenRegistration(ev.id)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          <span>{isFull ? 'Event Full' : 'Register Now'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* My Registrations Tab */}
      {viewMode === 'my-registrations' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-900">My Registered Events</h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {myRegistrations.length} registration{myRegistrations.length === 1 ? '' : 's'}
            </span>
          </div>

          {myRegistrations.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No event registrations yet"
                description="Browse open events to reserve your seat and receive an automatic confirmation email."
                actionLabel="Browse Available Events"
                onAction={() => setViewMode('overview')}
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">Registration ID</th>
                      <th className="px-4 py-3 font-medium">Event</th>
                      <th className="px-4 py-3 font-medium">Date & Time</th>
                      <th className="px-4 py-3 font-medium">Venue</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Email Confirmation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {myRegistrations.map((reg) => (
                      <tr key={reg.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {reg.registrationCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{reg.eventName}</p>
                          <p className="text-xs text-slate-500">{reg.eventType}</p>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-700">
                          <div>
                            {reg.eventStartDate === reg.eventEndDate
                              ? reg.eventStartDate
                              : `${reg.eventStartDate} to ${reg.eventEndDate}`}
                          </div>
                          {(reg.eventStartTime || reg.eventEndTime) && (
                            <div className="text-slate-500">
                              {reg.eventStartTime || '09:00'} – {reg.eventEndTime || '17:00'}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {reg.eventVenue || reg.eventLocation}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 capitalize">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{reg.status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {reg.emailStatus === 'sent' ? (
                            <span className="text-blue-700 font-medium">Sent to {reg.email}</span>
                          ) : (
                            <span className="text-amber-800 capitalize" title={reg.emailError}>
                              {reg.emailStatus}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-slate-200">
                {myRegistrations.map((reg) => (
                  <div key={`${reg.id}_m`} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900">
                        {reg.registrationCode}
                      </span>
                      <span className="font-semibold text-emerald-700 capitalize">
                        {reg.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{reg.eventName}</p>
                    <p className="font-mono tabular-nums text-slate-600">
                      {reg.eventStartDate} · {reg.eventStartTime || '09:00'} –{' '}
                      {reg.eventEndTime || '17:00'}
                    </p>
                    <p className="text-slate-600">{reg.eventVenue || reg.eventLocation}</p>
                    <p className="text-slate-500">
                      Email Status:{' '}
                      <span className="font-medium text-slate-800 capitalize">
                        {reg.emailStatus}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
