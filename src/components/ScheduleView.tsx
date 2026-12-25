import React, { useMemo, useState } from 'react';
import { AlertTriangle, Download, Plus, Printer, Sparkles, Trash2 } from 'lucide-react';
import { addDaysIso, sortScheduleItems, validateEventDates, validateSchedule } from '../../shared/planningMath';
import type { EventRecord, ScheduleItemRecord } from '../../shared/types';
import { exportScheduleCsv, makeSafeId, reviseEventSchedule } from '../lib/apiClient';
import { EmptyState } from './CommonUI';

interface ScheduleViewProps {
  activeEvent: EventRecord | null;
  scheduleItems: ScheduleItemRecord[];
  isDemoMode: boolean;
  onSaveScheduleItem: (item: ScheduleItemRecord, isNew: boolean) => Promise<void>;
  onDeleteScheduleItem: (id: string) => Promise<void>;
  onReplaceSchedule: (items: ScheduleItemRecord[]) => Promise<void>;
  onNavigateCreate: () => void;
}

export function ScheduleView({
  activeEvent,
  scheduleItems,
  isDemoMode,
  onSaveScheduleItem,
  onDeleteScheduleItem,
  onReplaceSchedule,
  onNavigateCreate,
}: ScheduleViewProps) {
  const [dayNumber, setDayNumber] = useState(1);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [category, setCategory] = useState('Session');
  const [notes, setNotes] = useState('');

  const [revisionText, setRevisionText] = useState('');
  const [revising, setRevising] = useState(false);
  const [revisionNote, setRevisionNote] = useState<string | null>(null);

  const sorted = useMemo(() => sortScheduleItems(scheduleItems), [scheduleItems]);
  const validation = useMemo(() => validateSchedule(sorted), [sorted]);

  if (!activeEvent) {
    return (
      <EmptyState
        title="Select or create an event"
        description="Build and validate non-overlapping event schedules day by day."
        actionLabel="Create Event"
        onAction={onNavigateCreate}
      />
    );
  }

  const dateVal = validateEventDates(activeEvent.startDate, activeEvent.endDate);
  const totalDays = dateVal.valid ? dateVal.days : 1;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const clampedDay = Math.min(totalDays, Math.max(1, dayNumber));
    const item: ScheduleItemRecord = {
      id: makeSafeId('sch'),
      eventId: activeEvent.id,
      ownerId: activeEvent.ownerId,
      dayNumber: clampedDay,
      date: addDaysIso(activeEvent.startDate, clampedDay - 1),
      title: title.trim(),
      startTime,
      endTime,
      category,
      notes: notes.trim(),
      sortOrder: sorted.length + 1,
    };
    await onSaveScheduleItem(item, true);
    setTitle('');
    setNotes('');
  };

  const handleAiRevise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionText.trim()) return;
    if (isDemoMode) {
      setRevisionNote('Sign in with Google to run live Schedule Agent revisions.');
      return;
    }
    setRevising(true);
    setRevisionNote(null);
    try {
      const res = await reviseEventSchedule(activeEvent, sorted, revisionText.trim());
      const nextItems: ScheduleItemRecord[] = (res.items || []).map((it: Omit<ScheduleItemRecord, 'id' | 'eventId' | 'ownerId'>, idx: number) => ({
        ...it,
        id: makeSafeId('sch'),
        eventId: activeEvent.id,
        ownerId: activeEvent.ownerId,
        sortOrder: idx + 1,
      }));
      await onReplaceSchedule(nextItems);
      setRevisionNote(res.notes || 'Schedule updated.');
      setRevisionText('');
    } catch (err) {
      setRevisionNote(err instanceof Error ? err.message : 'Unable to revise schedule.');
    } finally {
      setRevising(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Event Schedule — {activeEvent.name}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
              {activeEvent.startDate} to {activeEvent.endDate} ({totalDays} day{totalDays > 1 ? 's' : ''})
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => exportScheduleCsv(activeEvent, sorted)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleAiRevise} className="mt-4 flex flex-col sm:flex-row gap-2 no-print">
          <input
            type="text"
            value={revisionText}
            onChange={(e) => setRevisionText(e.target.value)}
            placeholder="Ask Schedule Agent (e.g., Move the opening keynote to 11:00 or add a 30-min mentor session)..."
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
          <button
            type="submit"
            disabled={revising}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>{revising ? 'Revising...' : 'Revise with Schedule Agent'}</span>
          </button>
        </form>
        {revisionNote && <p className="mt-2 text-xs text-slate-700">{revisionNote}</p>}
      </div>

      {!validation.valid && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-900 space-y-1">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Schedule Conflict Detected</span>
          </div>
          {validation.overlaps.map((o, idx) => (
            <p key={idx}>{o.message}</p>
          ))}
          {validation.invalidTimes.map((msg, idx) => (
            <p key={idx}>{msg}</p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5">
          {Array.from({ length: totalDays }, (_, i) => i + 1).map((day) => {
            const dayItems = sorted.filter((s) => s.dayNumber === day);
            const dayDate = addDaysIso(activeEvent.startDate, day - 1);
            return (
              <div key={day} className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
                  Day {day} · <span className="font-mono tabular-nums text-slate-600">{dayDate}</span>
                </h3>
                {dayItems.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">No sessions scheduled for Day {day}.</p>
                ) : (
                  <ul className="divide-y divide-slate-200">
                    {dayItems.map((item) => (
                      <li key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-4">
                          <div className="font-mono tabular-nums text-xs font-medium text-slate-700 w-28 shrink-0 pt-0.5">
                            {item.startTime} – {item.endTime}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-900">{item.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {item.category || 'Session'}
                              {item.notes ? ` · ${item.notes}` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteScheduleItem(item.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 self-end sm:self-center no-print"
                          title="Delete session"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAdd} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit no-print">
          <h3 className="text-sm font-semibold text-slate-900">Add Session</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Day</label>
              <select
                value={dayNumber}
                onChange={(e) => setDayNumber(Number(e.target.value))}
                className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
              >
                {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Day {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Session Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Mentor Check-in & Pitch Prep"
              className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Start</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">End</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            <span>Add Session</span>
          </button>
        </form>
      </div>
    </div>
  );
}
