import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Mail,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  EventRecord,
  EventRegistrationRecord,
  PublicEventRecord,
} from '../../shared/types';
import { exportRegistrationsCsv } from '../lib/apiClient';
import { EmptyState } from './CommonUI';

interface AdminRegistrationsViewProps {
  events: EventRecord[];
  publicEventsMap: Record<string, PublicEventRecord>;
  registrations: EventRegistrationRecord[];
  loading: boolean;
  isDemoMode: boolean;
  onRefreshRegistrations: () => Promise<void>;
  onOpenRegistrationPage: (eventId: string) => void;
  onResendEmail: (reg: EventRegistrationRecord) => Promise<string>;
  onRemoveRegistration: (reg: EventRegistrationRecord) => Promise<void>;
  onCreateEvent: () => void;
}

export function AdminRegistrationsView({
  events,
  publicEventsMap,
  registrations,
  loading,
  isDemoMode,
  onRefreshRegistrations,
  onOpenRegistrationPage,
  onResendEmail,
  onRemoveRegistration,
  onCreateEvent,
}: AdminRegistrationsViewProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyRegId, setBusyRegId] = useState<string | null>(null);

  const eventNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const ev of events) {
      map[ev.id] = ev.name;
    }
    return map;
  }, [events]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((r) => {
      const matchesEvent = selectedEventId === 'all' || r.eventId === selectedEventId;
      const evName = (eventNameMap[r.eventId] || '').toLowerCase();
      const matchesQuery =
        !q ||
        r.fullName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.department || '').toLowerCase().includes(q) ||
        r.registrationCode.toLowerCase().includes(q) ||
        evName.includes(q);
      return matchesEvent && matchesQuery;
    });
  }, [registrations, selectedEventId, searchQuery, eventNameMap]);

  const seatSummary = useMemo(() => {
    const scopedEvents =
      selectedEventId === 'all'
        ? events
        : events.filter((ev) => ev.id === selectedEventId);
    let totalSeats = 0;
    let occupiedSeats = 0;
    for (const ev of scopedEvents) {
      const pub = publicEventsMap[ev.id];
      const cap = pub?.participantCount ?? ev.participantCount;
      const regCount =
        pub?.registeredCount ??
        registrations.filter((r) => r.eventId === ev.id && r.status === 'confirmed').length;
      totalSeats += cap;
      occupiedSeats += regCount;
    }
    return {
      totalSeats,
      occupiedSeats,
      availableSeats: Math.max(0, totalSeats - occupiedSeats),
    };
  }, [events, publicEventsMap, registrations, selectedEventId]);

  if (events.length === 0) {
    return (
      <EmptyState
        title="No events created yet"
        description="Create an event first to open registrations and monitor participant seats."
        actionLabel="Create Event"
        onAction={onCreateEvent}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Total Registrations</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {filteredRegistrations.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {selectedEventId === 'all' ? `Across ${events.length} event(s)` : 'For selected event'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Total Seat Capacity</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {seatSummary.totalSeats}
          </p>
          <p className="mt-1 text-xs text-slate-500">Configured event limit</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Occupied Seats</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {seatSummary.occupiedSeats}
          </p>
          <p className="mt-1 text-xs text-slate-500">Confirmed participants</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Available Seats</p>
          <p
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
              seatSummary.availableSeats === 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {seatSummary.availableSeats}
          </p>
          <p className="mt-1 text-xs text-slate-500">Remaining open spots</p>
        </div>
      </div>

      {/* Filter & Export Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone, ID..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            aria-label="Filter by event"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white max-w-xs"
          >
            <option value="all">All Events ({events.length})</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedEventId !== 'all' && (
            <button
              type="button"
              onClick={() => onOpenRegistrationPage(selectedEventId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <span>Open Registration Form</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefreshRegistrations()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={filteredRegistrations.length === 0}
            onClick={() =>
              exportRegistrationsCsv(
                filteredRegistrations,
                eventNameMap,
                selectedEventId === 'all'
                  ? 'all-event-registrations'
                  : `${eventNameMap[selectedEventId] || selectedEventId}-registrations`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-2.5 text-xs text-slate-700 flex items-center justify-between gap-3">
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Per-Event Seat Overview */}
      {selectedEventId === 'all' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Seat Occupancy by Event</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {events.map((ev) => {
              const pub = publicEventsMap[ev.id];
              const cap = pub?.participantCount ?? ev.participantCount;
              const occupied =
                pub?.registeredCount ??
                registrations.filter((r) => r.eventId === ev.id).length;
              const avail = Math.max(0, cap - occupied);
              return (
                <div
                  key={ev.id}
                  className="border border-slate-200 rounded-md p-3.5 flex flex-col justify-between gap-2 bg-slate-50/50"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 truncate">{ev.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {ev.startDate} · {ev.location}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
                    <span className="font-mono tabular-nums text-slate-700">
                      {occupied}/{cap} occupied ({avail} free)
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenRegistrationPage(ev.id)}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      Registration
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Registered Members List */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-600" />
            <h3 className="text-base font-semibold text-slate-900">Registered Participants</h3>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {filteredRegistrations.length} member{filteredRegistrations.length === 1 ? '' : 's'}
          </span>
        </div>

        {filteredRegistrations.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No registrations recorded yet for this selection. Click <strong>Registration</strong> on
            any event to open or share its registration form.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Reg ID</th>
                    <th className="px-4 py-3 font-medium">Participant</th>
                    <th className="px-4 py-3 font-medium">Email & Phone</th>
                    <th className="px-4 py-3 font-medium">Department / Org</th>
                    <th className="px-4 py-3 font-medium">Event</th>
                    <th className="px-4 py-3 font-medium">Email Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRegistrations.map((reg) => (
                    <tr key={`${reg.eventId}_${reg.id}`} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-800 whitespace-nowrap">
                        {reg.registrationCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{reg.fullName}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {reg.registeredAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="text-slate-800">{reg.email}</p>
                        <p className="text-slate-500 font-mono tabular-nums mt-0.5">{reg.phone}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {reg.department || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-800">
                        {eventNameMap[reg.eventId] || reg.eventId}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {reg.emailStatus === 'sent' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Sent</span>
                          </span>
                        ) : (
                          <span className="text-amber-800 capitalize" title={reg.emailError}>
                            {reg.emailStatus}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        {!isDemoMode && (
                          <>
                            <button
                              type="button"
                              disabled={busyRegId === reg.id}
                              onClick={async () => {
                                setBusyRegId(reg.id);
                                try {
                                  const msg = await onResendEmail(reg);
                                  setActionMessage(msg);
                                } catch (err) {
                                  setActionMessage(
                                    err instanceof Error ? err.message : 'Unable to resend email.'
                                  );
                                } finally {
                                  setBusyRegId(null);
                                }
                              }}
                              title="Resend confirmation email"
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline disabled:opacity-50"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>Resend</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyRegId === reg.id}
                              onClick={async () => {
                                setBusyRegId(reg.id);
                                try {
                                  await onRemoveRegistration(reg);
                                  setActionMessage(
                                    `Removed registration ${reg.registrationCode} for ${reg.fullName}.`
                                  );
                                } finally {
                                  setBusyRegId(null);
                                }
                              }}
                              title="Cancel & remove registration"
                              className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredRegistrations.map((reg) => (
                <div key={`${reg.eventId}_${reg.id}_m`} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {reg.registrationCode}
                    </span>
                    <span className="capitalize text-slate-600">Email: {reg.emailStatus}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{reg.fullName}</p>
                  <p className="text-slate-700">{reg.email}</p>
                  <p className="font-mono tabular-nums text-slate-600">{reg.phone}</p>
                  {reg.department && <p className="text-slate-600">{reg.department}</p>}
                  <p className="text-slate-500">
                    Event: <span className="text-slate-800 font-medium">{eventNameMap[reg.eventId] || reg.eventId}</span>
                  </p>
                  {!isDemoMode && (
                    <div className="pt-2 flex items-center gap-4">
                      <button
                        type="button"
                        disabled={busyRegId === reg.id}
                        onClick={async () => {
                          setBusyRegId(reg.id);
                          try {
                            const msg = await onResendEmail(reg);
                            setActionMessage(msg);
                          } finally {
                            setBusyRegId(null);
                          }
                        }}
                        className="font-medium text-blue-700 hover:underline"
                      >
                        Resend Email
                      </button>
                      <button
                        type="button"
                        disabled={busyRegId === reg.id}
                        onClick={() => void onRemoveRegistration(reg)}
                        className="font-medium text-red-700 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
