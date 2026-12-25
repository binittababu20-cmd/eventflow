import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Clock, Plus, Trash2 } from 'lucide-react';
import type { EventRecord, PriorityLevel, TaskCategory, TaskItemRecord, TaskStatus } from '../../shared/types';
import { makeSafeId } from '../lib/apiClient';
import { EmptyState } from './CommonUI';

const TASK_CATEGORIES: TaskCategory[] = [
  'venue',
  'catering',
  'technical',
  'marketing',
  'registration',
  'logistics',
  'safety',
  'finance',
];

interface TasksViewProps {
  activeEvent: EventRecord | null;
  tasks: TaskItemRecord[];
  onSaveTask: (task: TaskItemRecord, isNew: boolean) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onNavigateCreate: () => void;
}

export function TasksView({
  activeEvent,
  tasks,
  onSaveTask,
  onDeleteTask,
  onNavigateCreate,
}: TasksViewProps) {
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [catFilter, setCatFilter] = useState<'all' | TaskCategory>('all');

  const [newTitle, setNewTitle] = useState('');
  const [newCat, setNewCat] = useState<TaskCategory>('logistics');
  const [newRole, setNewRole] = useState('Operations Coordinator (Unassigned)');
  const [newDue, setNewDue] = useState(activeEvent?.startDate || new Date().toISOString().slice(0, 10));
  const [newPriority, setNewPriority] = useState<PriorityLevel>('medium');

  const todayIso = new Date().toISOString().slice(0, 10);

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      const mStatus = statusFilter === 'all' || t.status === statusFilter;
      const mCat = catFilter === 'all' || t.category === catFilter;
      return mStatus && mCat;
    });
  }, [tasks, statusFilter, catFilter]);

  if (!activeEvent) {
    return (
      <EmptyState
        title="Select or create an event"
        description="Tasks, deadlines, and role responsibilities are tracked per event."
        actionLabel="Create Event"
        onAction={onNavigateCreate}
      />
    );
  }

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const overdueCount = tasks.filter((t) => t.status !== 'completed' && t.dueDate < todayIso).length;

  const cycleStatus = async (t: TaskItemRecord) => {
    const next: TaskStatus =
      t.status === 'pending' ? 'in_progress' : t.status === 'in_progress' ? 'completed' : 'pending';
    await onSaveTask({ ...t, status: next }, false);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await onSaveTask(
      {
        id: makeSafeId('tsk'),
        eventId: activeEvent.id,
        ownerId: activeEvent.ownerId,
        title: newTitle.trim(),
        category: newCat,
        roleLabel: newRole.trim() || 'Unassigned Role',
        assignee: 'Unassigned',
        dueDate: newDue,
        priority: newPriority,
        status: 'pending',
      },
      true
    );
    setNewTitle('');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Tasks & Checklist — {activeEvent.name}</h2>
          <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
            {completedCount}/{tasks.length} completed · {overdueCount} overdue
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | TaskCategory)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white capitalize"
          >
            <option value="all">All Categories</option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center p-1 bg-slate-100 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 text-xs font-medium rounded ${
                viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-3 py-1 text-xs font-medium rounded ${
                viewMode === 'board' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              Board
            </button>
          </div>
        </div>
      </div>

      {/* Add Task Inline */}
      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-4">
          <label className="block text-xs font-medium text-slate-700">New Task *</label>
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="e.g., Confirm generator fuel backup"
            className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700">Category</label>
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as TaskCategory)}
            className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white capitalize"
          >
            {TASK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700">Role Label</label>
          <input
            type="text"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700">Due Date</label>
          <input
            type="date"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <div className="sm:col-span-2 flex gap-2">
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
            className="px-2 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="high">High</option>
            <option value="medium">Med</option>
            <option value="low">Low</option>
          </select>
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {viewMode === 'list' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Task</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Owner / Role</th>
                <th className="px-4 py-3 font-medium">Due Date</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((task) => {
                const overdue = task.status !== 'completed' && task.dueDate < todayIso;
                return (
                  <tr key={task.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => cycleStatus(task)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 hover:text-blue-700"
                      >
                        {task.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        ) : task.status === 'in_progress' ? (
                          <Clock className="w-4 h-4 text-blue-700" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400" />
                        )}
                        <span className="capitalize">{task.status.replace('_', ' ')}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <span className={task.status === 'completed' ? 'line-through text-slate-400' : 'font-medium text-slate-900'}>
                        {task.title}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize text-xs text-slate-600">{task.category}</td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={task.assignee}
                        onChange={(e) => onSaveTask({ ...task, assignee: e.target.value }, false)}
                        className="w-36 px-2 py-1 text-xs border border-slate-300 rounded"
                        aria-label="Assignee"
                      />
                      <span className="block text-[11px] text-slate-500 mt-0.5">{task.roleLabel}</span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs">
                      <span className={overdue ? 'text-red-700 font-semibold' : 'text-slate-700'}>
                        {task.dueDate} {overdue ? '(Overdue)' : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize text-xs text-slate-700">{task.priority}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        className="p-1 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {(['pending', 'in_progress', 'completed'] as const).map((colStatus) => {
            const colTasks = filtered.filter((t) => t.status === colStatus);
            return (
              <div key={colStatus} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900 capitalize">
                    {colStatus.replace('_', ' ')}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">{colTasks.length}</span>
                </div>
                {colTasks.map((task) => (
                  <div key={task.id} className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                    <p className="text-xs font-medium text-slate-900">{task.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {task.category} · {task.dueDate} · {task.assignee}
                    </p>
                    <button
                      type="button"
                      onClick={() => cycleStatus(task)}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Advance status
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
