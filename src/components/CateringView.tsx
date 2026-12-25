import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, Search } from 'lucide-react';
import { formatCurrency } from '../../shared/planningMath';
import type { CateringRecord, CurrencyCode, EventRecord } from '../../shared/types';
import { fetchCatalogCatering, makeSafeId } from '../lib/apiClient';
import { EmptyState, MediaFrame, VerificationLabel } from './CommonUI';

interface CatalogItem {
  id: string;
  providerName: string;
  packageName: string;
  mealType: string;
  dietaryTags: string[];
  perPersonEstimateInr: number;
  menuSummary: string;
  allergenNote: string;
  imageUrl: string;
  imageLabel: string;
}

interface CateringViewProps {
  activeEvent: EventRecord | null;
  catering: CateringRecord[];
  defaultCurrency: CurrencyCode;
  onSaveCatering: (item: CateringRecord, isNew: boolean) => Promise<void>;
  onBookmarkCatering: (item: CateringRecord) => Promise<void>;
  onNavigateCreate: () => void;
}

export function CateringView({
  activeEvent,
  catering,
  defaultCurrency,
  onSaveCatering,
  onBookmarkCatering,
  onNavigateCreate,
}: CateringViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState('all');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [customPax, setCustomPax] = useState<number>(activeEvent?.participantCount ?? 150);

  useEffect(() => {
    if (activeEvent) setCustomPax(activeEvent.participantCount);
  }, [activeEvent?.id, activeEvent?.participantCount]);

  useEffect(() => {
    fetchCatalogCatering()
      .then((res) => setCatalog(res.items || []))
      .catch(() => {});
  }, []);

  const currency = activeEvent?.currency ?? defaultCurrency;

  const filteredEventCatering = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catering.filter((c) => {
      const matchQ =
        !q ||
        c.packageName.toLowerCase().includes(q) ||
        c.providerName.toLowerCase().includes(q) ||
        (c.menuSummary || '').toLowerCase().includes(q);
      const matchDiet =
        dietaryFilter === 'all' ||
        (c.dietaryTags || []).some((t) => t.toLowerCase().includes(dietaryFilter.toLowerCase()));
      return matchQ && matchDiet;
    });
  }, [catering, searchQuery, dietaryFilter]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((c) => {
      const matchQ =
        !q ||
        c.packageName.toLowerCase().includes(q) ||
        c.menuSummary.toLowerCase().includes(q);
      const matchDiet =
        dietaryFilter === 'all' ||
        c.dietaryTags.some((t) => t.toLowerCase().includes(dietaryFilter.toLowerCase()));
      return matchQ && matchDiet;
    });
  }, [catalog, searchQuery, dietaryFilter]);

  const handleAddCatalogPackage = async (item: CatalogItem) => {
    if (!activeEvent) return;
    const rate = currency === 'INR' ? item.perPersonEstimateInr : Math.max(2, Math.round(item.perPersonEstimateInr * 0.012));
    const rec: CateringRecord = {
      id: makeSafeId('cat'),
      eventId: activeEvent.id,
      ownerId: activeEvent.ownerId,
      providerName: item.providerName,
      packageName: item.packageName,
      mealType: item.mealType,
      dietaryTags: item.dietaryTags,
      perPersonEstimate: rate,
      participantCount: customPax,
      menuSummary: item.menuSummary,
      allergenNote: item.allergenNote,
      imageUrl: item.imageUrl,
      imageLabel: item.imageLabel,
      sourceName: 'EventFlow Curated Catering Catalog (Demo Data)',
      sourceUrl: '',
      verificationStatus: 'demo_data',
      retrievedAt: new Date().toISOString(),
      isSelected: true,
    };
    await onSaveCatering(rec, true);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Catering & Food Packages</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Packages from EventFlow Curated Catalog are illustrative demo estimates. Always request formal
              allergen declarations and local quotes from caterers.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs text-slate-600">Headcount Calculator:</label>
            <input
              type="number"
              min={1}
              max={100000}
              value={customPax}
              onChange={(e) => setCustomPax(Math.max(1, Number(e.target.value) || 1))}
              className="w-24 px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search meal type or menu..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md border border-slate-200">
            {['all', 'Vegetarian', 'Vegan', 'Non-Vegetarian'].map((diet) => (
              <button
                key={diet}
                type="button"
                onClick={() => setDietaryFilter(diet)}
                className={`px-3 py-1 text-xs font-medium rounded capitalize whitespace-nowrap ${
                  dietaryFilter === diet ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
                }`}
              >
                {diet}
              </button>
            ))}
          </div>
        </div>
      </div>

      {activeEvent ? (
        <div className="space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            Packages Attached to {activeEvent.name}
          </h3>
          {filteredEventCatering.length === 0 ? (
            <EmptyState
              title="No catering packages matched"
              description="Add a curated package from the catalog below or adjust your dietary filter."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredEventCatering.map((item) => {
                const estimatedTotal = item.perPersonEstimate * customPax;
                return (
                  <div key={item.id} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <MediaFrame
                        src={item.imageUrl}
                        alt={item.packageName}
                        caption={item.imageLabel || 'Illustrative catering imagery'}
                        fallbackTitle={item.packageName}
                        className="h-40"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <VerificationLabel status={item.verificationStatus} />
                        <span className="text-xs text-slate-500">
                          {item.mealType} · {(item.dietaryTags || []).join(' / ')}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-base font-semibold text-slate-900">{item.packageName}</h4>
                        <p className="text-xs text-slate-500 mt-0.5">{item.providerName}</p>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{item.menuSummary}</p>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs flex items-center justify-between">
                        <div>
                          <span className="text-slate-500 block">Per Person Estimate</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {formatCurrency(item.perPersonEstimate, currency)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-500 block">Est. Total ({customPax} pax)</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {formatCurrency(estimatedTotal, currency)}
                          </span>
                        </div>
                      </div>
                      {item.allergenNote && (
                        <p className="text-xs text-amber-800">{item.allergenNote}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSaveCatering({ ...item, isSelected: !item.isSelected, participantCount: customPax }, false)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                          item.isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {item.isSelected ? 'Selected in Plan' : 'Select Package'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onBookmarkCatering(item)}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          title="No active event selected"
          description="Create or select an event to attach catering packages directly to your budget and plan."
          actionLabel="Create Event"
          onAction={onNavigateCreate}
        />
      )}

      {/* Curated Catalog Reference */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          Curated Catering Catalog (Illustrative Demo Reference)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCatalog.map((item) => {
            const perPax = currency === 'INR' ? item.perPersonEstimateInr : Math.max(2, Math.round(item.perPersonEstimateInr * 0.012));
            return (
              <div key={item.id} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{item.mealType}</span>
                    <span>Demo Data</span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-semibold text-slate-900">{item.packageName}</h4>
                  <p className="mt-1 text-xs text-slate-600">{item.menuSummary}</p>
                  <p className="mt-3 text-sm font-mono tabular-nums font-semibold text-slate-900">
                    {formatCurrency(perPax, currency)} / person · {formatCurrency(perPax * customPax, currency)} ({customPax} pax)
                  </p>
                </div>
                {activeEvent && (
                  <button
                    type="button"
                    onClick={() => handleAddCatalogPackage(item)}
                    className="w-full px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200"
                  >
                    Add to {activeEvent.name}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
