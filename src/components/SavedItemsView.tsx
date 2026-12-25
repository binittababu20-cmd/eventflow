import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, Trash2 } from 'lucide-react';
import type { SavedItemRecord } from '../../shared/types';
import { EmptyState, VerificationLabel } from './CommonUI';

interface SavedItemsViewProps {
  savedItems: SavedItemRecord[];
  onRemoveSavedItem: (id: string) => Promise<void>;
}

export function SavedItemsView({ savedItems, onRemoveSavedItem }: SavedItemsViewProps) {
  const [queryStr, setQueryStr] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'venue' | 'catering'>('all');

  const filtered = useMemo(() => {
    const q = queryStr.trim().toLowerCase();
    return savedItems.filter((item) => {
      const mType = typeFilter === 'all' || item.itemType === typeFilter;
      const mQ =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.location || '').toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q);
      return mType && mQ;
    });
  }, [savedItems, queryStr, typeFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Saved Venues & Catering</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Bookmarked venues and catering options saved across your events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              value={queryStr}
              onChange={(e) => setQueryStr(e.target.value)}
              placeholder="Filter saved items..."
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex items-center p-1 bg-slate-100 rounded-md border border-slate-200">
            {(['all', 'venue', 'catering'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1 text-xs font-medium rounded capitalize ${
                  typeFilter === t ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No saved items"
          description="Use the Save button on any venue or catering card to bookmark it here for future events."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 capitalize">{item.itemType}</span>
                  <VerificationLabel status={item.verificationStatus} />
                </div>
                <h3 className="mt-2 text-base font-semibold text-slate-900">{item.title}</h3>
                {item.subtitle && <p className="mt-1 text-xs text-slate-600">{item.subtitle}</p>}
                {item.location && <p className="mt-1 text-xs text-slate-500">{item.location}</p>}
                <p className="mt-2 text-[11px] text-slate-500">Source: {item.sourceName}</p>
              </div>
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                {item.sourceUrl ? (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <span>Source Link</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">No external URL</span>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveSavedItem(item.id)}
                  className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
