import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Printer, Trash2 } from 'lucide-react';
import {
  calculateBudget,
  formatCurrency,
  suggestCostReductions,
} from '../../shared/planningMath';
import type { BudgetCategory, BudgetItemRecord, EventRecord } from '../../shared/types';
import { exportBudgetCsv, makeSafeId } from '../lib/apiClient';
import { EmptyState } from './CommonUI';

const CATEGORIES: BudgetCategory[] = [
  'venue',
  'food',
  'equipment',
  'decoration',
  'transport',
  'marketing',
  'staff',
  'contingency',
  'other',
];

interface BudgetViewProps {
  activeEvent: EventRecord | null;
  budgetItems: BudgetItemRecord[];
  onSaveBudgetItem: (item: BudgetItemRecord, isNew: boolean) => Promise<void>;
  onDeleteBudgetItem: (id: string) => Promise<void>;
  onNavigateCreate: () => void;
}

export function BudgetView({
  activeEvent,
  budgetItems,
  onSaveBudgetItem,
  onDeleteBudgetItem,
  onNavigateCreate,
}: BudgetViewProps) {
  const [newCategory, setNewCategory] = useState<BudgetCategory>('equipment');
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [newPrice, setNewPrice] = useState(0);
  const [newConfirmed, setNewConfirmed] = useState(false);

  if (!activeEvent) {
    return (
      <EmptyState
        title="Select or create an event"
        description="Budget line items, category charts, and over-budget warnings are computed deterministically per event."
        actionLabel="Create Event"
        onAction={onNavigateCreate}
      />
    );
  }

  const summary = calculateBudget(budgetItems, activeEvent.totalBudget);
  const reductions = summary.isOverBudget
    ? suggestCostReductions(budgetItems, activeEvent.totalBudget)
    : [];

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const item: BudgetItemRecord = {
      id: makeSafeId('bud'),
      eventId: activeEvent.id,
      ownerId: activeEvent.ownerId,
      category: newCategory,
      name: newName.trim(),
      quantity: Math.max(0, Number(newQty)),
      unitPrice: Math.max(0, Number(newPrice)),
      isConfirmed: newConfirmed,
      estimateLabel: newConfirmed ? 'Confirmed quote' : 'User estimate',
      notes: '',
    };
    await onSaveBudgetItem(item, true);
    setNewName('');
    setNewQty(1);
    setNewPrice(0);
    setNewConfirmed(false);
  };

  const handleApplyReductions = async () => {
    for (const r of reductions) {
      const existing = budgetItems.find((b) => b.id === r.itemId);
      if (existing) {
        await onSaveBudgetItem(
          {
            ...existing,
            unitPrice: r.suggestedUnitPrice,
            notes: `${existing.notes ? `${existing.notes} ` : ''}(Scaled down via Budget Agent)`,
          },
          false
        );
      }
    }
  };

  const chartData = summary.byCategory.map((c) => ({
    category: c.category,
    confirmed: c.confirmedAmount,
    estimated: c.estimatedAmount,
  }));

  return (
    <div className="space-y-6">
      {/* KPI Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Budget Planner — {activeEvent.name}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              All totals are calculated deterministically. Estimates remain clearly separated from confirmed vendor quotes.
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => exportBudgetCsv(activeEvent, budgetItems)}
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
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 pt-5">
          <div>
            <span className="text-xs text-slate-500">Target Budget</span>
            <p className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
              {formatCurrency(summary.budgetLimit, activeEvent.currency)}
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Total Allocated</span>
            <p className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
              {formatCurrency(summary.grandTotal, activeEvent.currency)}
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Confirmed vs Estimated</span>
            <p className="text-sm font-mono tabular-nums text-slate-800 mt-1">
              {formatCurrency(summary.confirmedTotal, activeEvent.currency)} confirmed ·{' '}
              {formatCurrency(summary.estimatedTotal, activeEvent.currency)} est.
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500">
              {summary.isOverBudget ? 'Over Budget By' : 'Remaining Headroom'}
            </span>
            <p
              className={`text-xl font-semibold font-mono tabular-nums mt-0.5 ${
                summary.isOverBudget ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {summary.isOverBudget
                ? formatCurrency(summary.overBudgetBy, activeEvent.currency)
                : formatCurrency(summary.remainingBudget, activeEvent.currency)}
            </p>
          </div>
        </div>
      </div>

      {/* Over-Budget Warning & Suggested Cost Reductions */}
      {summary.isOverBudget && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-red-900">
                Budget Exceeded by {formatCurrency(summary.overBudgetBy, activeEvent.currency)}
              </h3>
              <p className="text-xs text-red-800 mt-0.5">
                Suggested deterministic reductions target unconfirmed estimates while keeping confirmed vendor quotes intact.
              </p>
            </div>
            {reductions.length > 0 && (
              <button
                type="button"
                onClick={handleApplyReductions}
                className="px-4 py-1.5 text-xs font-medium text-white bg-red-700 rounded-md hover:bg-red-800 whitespace-nowrap"
              >
                Apply Suggested Reductions
              </button>
            )}
          </div>
          {reductions.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-red-900">
              {reductions.map((r) => (
                <li key={r.itemId}>
                  {r.itemName}: save {formatCurrency(r.potentialSavings, activeEvent.currency)} (unit price →{' '}
                  {formatCurrency(r.suggestedUnitPrice, activeEvent.currency)})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Chart + Add Line Item */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-sm font-semibold text-slate-900">Breakdown by Category</h3>
          {chartData.length > 0 ? (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value ?? 0), activeEvent.currency)}
                  />
                  <Bar dataKey="confirmed" stackId="a" fill="#15803d" name="Confirmed" />
                  <Bar dataKey="estimated" stackId="a" fill="#1e3a5f" name="Estimated" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-6 text-sm text-slate-500">Add line items to see category distribution.</p>
          )}
        </div>

        <form onSubmit={handleAddItem} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4 no-print">
          <h3 className="text-sm font-semibold text-slate-900">Add Budget Line Item</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as BudgetCategory)}
                className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white capitalize"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Quote Status</label>
              <select
                value={newConfirmed ? 'confirmed' : 'estimated'}
                onChange={(e) => setNewConfirmed(e.target.value === 'confirmed')}
                className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="estimated">Estimate</option>
                <option value="confirmed">Confirmed Quote</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Item Name *</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Stage Sound & Microphones"
              className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Quantity</label>
              <input
                type="number"
                min={0}
                step="any"
                value={newQty}
                onChange={(e) => setNewQty(Number(e.target.value))}
                className="mt-1 w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Unit Price ({activeEvent.currency})
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={newPrice}
                onChange={(e) => setNewPrice(Number(e.target.value))}
                className="mt-1 w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            <span>Add Line Item</span>
          </button>
        </form>
      </div>

      {/* Line Items Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Line Item</th>
              <th className="px-4 py-3 font-medium text-right">Qty</th>
              <th className="px-4 py-3 font-medium text-right">Unit Price</th>
              <th className="px-4 py-3 font-medium text-right">Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right no-print">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {budgetItems.map((item) => {
              const lineTotal = item.quantity * item.unitPrice;
              return (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 capitalize text-xs text-slate-600">{item.category}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    {item.notes && <p className="text-xs text-slate-500 mt-0.5">{item.notes}</p>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      min={0}
                      value={item.quantity}
                      onChange={(e) =>
                        onSaveBudgetItem(
                          { ...item, quantity: Math.max(0, Number(e.target.value) || 0) },
                          false
                        )
                      }
                      className="w-20 px-2 py-1 text-right font-mono tabular-nums text-xs border border-slate-300 rounded"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      min={0}
                      value={item.unitPrice}
                      onChange={(e) =>
                        onSaveBudgetItem(
                          { ...item, unitPrice: Math.max(0, Number(e.target.value) || 0) },
                          false
                        )
                      }
                      className="w-28 px-2 py-1 text-right font-mono tabular-nums text-xs border border-slate-300 rounded"
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                    {formatCurrency(lineTotal, activeEvent.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveBudgetItem(
                          {
                            ...item,
                            isConfirmed: !item.isConfirmed,
                            estimateLabel: !item.isConfirmed ? 'Confirmed quote' : 'AI estimate',
                          },
                          false
                        )
                      }
                      className={`text-xs font-medium ${
                        item.isConfirmed ? 'text-emerald-700' : 'text-amber-700'
                      } hover:underline`}
                    >
                      {item.isConfirmed ? 'Confirmed' : item.estimateLabel || 'Estimate'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right no-print">
                    <button
                      type="button"
                      onClick={() => onDeleteBudgetItem(item.id)}
                      className="p-1 text-slate-400 hover:text-red-700"
                      title="Remove line item"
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
    </div>
  );
}
