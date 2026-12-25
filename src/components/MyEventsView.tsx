import React, { useMemo, useState } from 'react';
import {
  Archive,
  Copy,
  ExternalLink,
  LayoutGrid,
  List,
  Pencil,
  Search,
  Ticket,
  Trash2,
} from 'lucide-react';
import { formatCurrency, validateEventInput } from '../../shared/planningMath';
import type { CurrencyCode, EventRecord, EventStatus } from '../../shared/types';
import { EmptyState } from './CommonUI';

interface MyEventsViewProps {
  events: EventRecord[];
  activeEventId: string | null;
  isDemoMode: boolean;
  onOpenEvent: (eventId: string) => void;
  onOpenRegistration: (eventId: string) => void;
  onCreateNew: () => void;
  onUpdateEvent: (eventId: string, patch: Partial<EventRecord>) => Promise<void>;
  onDuplicateEvent: (event: EventRecord) => Promise<void>;
  onArchiveEvent: (event: EventRecord) => Promise<void>;
  onDeleteEvent: (event: EventRecord) => Promise<void>;
}

export function MyEventsView({
  events,
  activeEventId,
  isDemoMode,
  onOpenEvent,
  onOpenRegistration,
  onCreateNew,
  onUpdateEvent,
  onDuplicateEvent,
  onArchiveEvent,
  onDeleteEvent,
}: MyEventsViewProps) {
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [confirmDelete, setConfirmDelete] = useState<EventRecord | null>(null);
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Edit form fields
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editVenueName, setEditVenueName] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editParticipants, setEditParticipants] = useState(100);
  const [editBudget, setEditBudget] = useState(50000);
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>('INR');
  const [editStatus, setEditStatus] = useState<EventStatus>('planned');

  const openEditModal = (ev: EventRecord) => {
    setEditingEvent(ev);
    setEditName(ev.name);
    setEditType(ev.eventType);
    setEditDescription(ev.description || '');
    setEditLocation(ev.location);
    setEditVenueName(ev.venueName || '');
    setEditStartDate(ev.startDate);
    setEditEndDate(ev.endDate);
    setEditStartTime(ev.startTime || '09:00');
    setEditEndTime(ev.endTime || '17:00');
    setEditParticipants(ev.participantCount);
    setEditBudget(ev.totalBudget);
    setEditCurrency(ev.currency);
    setEditStatus(ev.status);
    setEditError(null);
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent || editSaving) return;

    const fieldErrors = validateEventInput({
      name: editName,
      eventType: editType,
      location: editLocation,
      startDate: editStartDate,
      endDate: editEndDate,
      participantCount: Number(editParticipants),
      totalBudget: Number(editBudget),
    });
    if (Object.keys(fieldErrors).length > 0) {
      setEditError(Object.values(fieldErrors)[0]);
      return;
    }

    setEditSaving(true);
    setEditError(null);
    try {
      await onUpdateEvent(editingEvent.id, {
        name: editName.trim(),
        eventType: editType.trim(),
        description: editDescription.trim(),
        location: editLocation.trim(),
        venueName: editVenueName.trim(),
        startDate: editStartDate,
        endDate: editEndDate,
        startTime: editStartTime,
        endTime: editEndTime,
        participantCount: Math.trunc(Number(editParticipants)),
        totalBudget: Number(editBudget),
        currency: editCurrency,
        status: editStatus,
      });
      setEditingEvent(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save event changes.');
    } finally {
      setEditSaving(false);
    }
  };

  const uniqueTypes = useMemo(
    () => Array.from(new Set(events.map((e) => e.eventType))),
    [events]
  );

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        ev.name.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        ev.eventType.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || ev.status === statusFilter;
      const matchesType = typeFilter === 'all' || ev.eventType === typeFilter;
      return matchesSearch && matchesStatus && matchesType;
    });
  }, [events, searchQuery, statusFilter, typeFilter]);

  if (events.length === 0) {
    return (
      <EmptyState
        title="No events in your workspace"
        description="Create an event to let EventFlow's Planning Agent coordinate venues, catering, budget, schedule, and participant registrations."
        actionLabel="Create Event"
        onAction={onCreateNew}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, city, or event type..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | EventStatus)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="planned">Planned</option>
            <option value="planning">Planning</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All Event Types</option>
            {uniqueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`p-1.5 rounded ${viewMode === 'cards' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}
              aria-label="Card view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}
              aria-label="List view"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-4 py-1.5 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            New Event
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching events"
          description="Try clearing your search or changing the status filter."
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              className={`bg-white border rounded-lg p-5 flex flex-col justify-between ${
                activeEventId === ev.id ? 'border-blue-600' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span>{ev.eventType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{ev.status}</span>
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900">{ev.name}</h3>
                <p className="mt-1 text-xs text-slate-600">{ev.venueName || ev.location}</p>
                <div className="mt-4 grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500 block">Dates</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {ev.startDate}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Budget & Scale</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {formatCurrency(ev.totalBudget, ev.currency)} · {ev.participantCount} pax
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenEvent(ev.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                  >
                    <span>Open Plan</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRegistration(ev.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    <Ticket className="w-3.5 h-3.5" />
                    <span>Registration</span>
                  </button>
                </div>
                {!isDemoMode && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(ev)}
                      title="Edit event"
                      className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-blue-50"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateEvent(ev)}
                      title="Duplicate event"
                      className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onArchiveEvent(ev)}
                      title={ev.status === 'archived' ? 'Restore event' : 'Archive event'}
                      className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(ev)}
                      title="Delete event"
                      className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Dates</th>
                <th className="px-4 py-3 font-medium text-right">Participants</th>
                <th className="px-4 py-3 font-medium text-right">Budget</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{ev.name}</td>
                  <td className="px-4 py-3 text-slate-600">{ev.venueName || ev.location}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600">
                    {ev.startDate} to {ev.endDate}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{ev.participantCount}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatCurrency(ev.totalBudget, ev.currency)}
                  </td>
                  <td className="px-4 py-3 capitalize text-xs text-slate-600">{ev.status}</td>
                  <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenRegistration(ev.id)}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Registration
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEvent(ev.id)}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Open
                    </button>
                    {!isDemoMode && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          className="text-xs font-medium text-slate-700 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(ev)}
                          className="text-xs font-medium text-red-700 hover:underline"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Event Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleEditSave}
            className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Edit Event Details</h3>
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700">Event Name *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Event Type *</label>
                <input
                  type="text"
                  required
                  value={editType}
                  onChange={(e) => setEditType(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">City / Location *</label>
                <input
                  type="text"
                  required
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Venue Name</label>
                <input
                  type="text"
                  value={editVenueName}
                  onChange={(e) => setEditVenueName(e.target.value)}
                  placeholder="Optional specific venue"
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Start Date *</label>
                <input
                  type="date"
                  required
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">End Date *</label>
                <input
                  type="date"
                  required
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Start Time</label>
                <input
                  type="time"
                  value={editStartTime}
                  onChange={(e) => setEditStartTime(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">End Time</label>
                <input
                  type="time"
                  value={editEndTime}
                  onChange={(e) => setEditEndTime(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Participant Capacity *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editParticipants}
                  onChange={(e) => setEditParticipants(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Budget *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editBudget}
                    onChange={(e) => setEditBudget(Number(e.target.value))}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Currency</label>
                  <select
                    value={editCurrency}
                    onChange={(e) => setEditCurrency(e.target.value as CurrencyCode)}
                    className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as EventStatus)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  <option value="draft">Draft</option>
                  <option value="planning">Planning</option>
                  <option value="planned">Planned (Open for Member Registration)</option>
                  <option value="archived">Archived (Closed)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6">
            <h3 className="text-base font-semibold text-slate-900">Delete Event Permanently</h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to delete <strong>{confirmDelete.name}</strong> and all associated venues,
              budgets, schedules, tasks, and registrations? This cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmDelete;
                  setConfirmDelete(null);
                  await onDeleteEvent(target);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-md hover:bg-red-800"
              >
                Delete Event
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
