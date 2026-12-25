import React, { useMemo, useState } from 'react';
import { Bookmark, ExternalLink, MapPin, Search } from 'lucide-react';
import type { EventRecord, VenueRecord } from '../../shared/types';
import { makeSafeId, searchLiveVenues } from '../lib/apiClient';
import { EmptyState, MediaFrame, VerificationLabel } from './CommonUI';

interface VenuesViewProps {
  activeEvent: EventRecord | null;
  venues: VenueRecord[];
  isDemoMode: boolean;
  onSaveVenue: (venue: VenueRecord, isNew: boolean) => Promise<void>;
  onBookmarkVenue: (venue: VenueRecord) => Promise<void>;
  onNavigateCreate: () => void;
}

export function VenuesView({
  activeEvent,
  venues,
  isDemoMode,
  onSaveVenue,
  onBookmarkVenue,
  onNavigateCreate,
}: VenuesViewProps) {
  const [searchLoc, setSearchLoc] = useState(activeEvent?.location || '');
  const [searchType, setSearchType] = useState(activeEvent?.eventType || 'Conference');
  const [radiusKm, setRadiusKm] = useState(activeEvent?.searchRadiusKm || 15);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [viewLayout, setViewLayout] = useState<'grid' | 'map-list'>('grid');

  const compared = useMemo(
    () => venues.filter((v) => compareIds.includes(v.id)),
    [venues, compareIds]
  );

  if (!activeEvent) {
    return (
      <EmptyState
        title="Select or create an event"
        description="Venue discovery and shortlists are scoped to an event's location, participant count, and indoor/outdoor requirements."
        actionLabel="Create Event"
        onAction={onNavigateCreate}
      />
    );
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      setSearchError('Live venue search requires signing in with Google.');
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await searchLiveVenues({
        location: searchLoc || activeEvent.location,
        eventType: searchType || activeEvent.eventType,
        venueRequirements: activeEvent.venueRequirements,
        indoorOutdoor: activeEvent.indoorOutdoor,
        participantCount: activeEvent.participantCount,
        radiusKm,
      });
      for (const candidate of res.venues || []) {
        const rec: VenueRecord = {
          id: makeSafeId('ven'),
          eventId: activeEvent.id,
          ownerId: activeEvent.ownerId,
          ...candidate,
          isShortlisted: false,
        };
        await onSaveVenue(rec, true);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Venue search failed.');
    } finally {
      setSearching(false);
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Venue Discovery — {activeEvent.name}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Target capacity: {activeEvent.participantCount} participants · Preference: {activeEvent.indoorOutdoor}.
              EventFlow never fabricates bookings or unverified seating capacity.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setViewLayout('grid')}
              className={`px-3 py-1 text-xs font-medium rounded ${
                viewLayout === 'grid' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewLayout('map-list')}
              className={`px-3 py-1 text-xs font-medium rounded ${
                viewLayout === 'map-list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
              }`}
            >
              Map & List Overview
            </button>
          </div>
        </div>

        <form onSubmit={handleSearch} className="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={searchLoc}
            onChange={(e) => setSearchLoc(e.target.value)}
            placeholder="Location (e.g. Kochi, Kerala)"
            className="px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
          <input
            type="text"
            value={searchType}
            onChange={(e) => setSearchType(e.target.value)}
            placeholder="Venue / Event Type"
            className="px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
          <input
            type="number"
            min={1}
            max={200}
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            placeholder="Radius (km)"
            className="px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>{searching ? 'Searching...' : 'Search Venues'}</span>
          </button>
        </form>
        {searchError && (
          <p className="mt-3 text-xs text-red-700">{searchError}</p>
        )}
      </div>

      {compared.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 overflow-x-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Side-by-Side Venue Comparison ({compared.length}/3)
            </h3>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-600 hover:text-slate-900"
            >
              Clear comparison
            </button>
          </div>
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Attribute</th>
                {compared.map((v) => (
                  <th key={v.id} className="py-2 px-3 font-semibold text-slate-900">
                    {v.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {[
                { label: 'Address', key: 'address' as const },
                { label: 'Venue Type', key: 'venueType' as const },
                { label: 'Capacity', key: 'capacityLabel' as const },
                { label: 'Rental Note', key: 'estimatedRentalNote' as const },
                { label: 'Availability', key: 'availabilityNote' as const },
                { label: 'Contact', key: 'contactNote' as const },
                { label: 'Source', key: 'sourceName' as const },
              ].map((row) => (
                <tr key={row.label}>
                  <td className="py-2 pr-4 font-medium text-slate-600">{row.label}</td>
                  {compared.map((v) => (
                    <td key={v.id} className="py-2 px-3 text-slate-800">
                      {v[row.key] || 'Unknown'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {venues.length === 0 ? (
        <EmptyState
          title="No venues discovered yet"
          description="Use the search form above or run Multi-Agent Planning to discover candidate venues around your event location."
        />
      ) : viewLayout === 'map-list' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">Location & Map Links</h3>
            <p className="mt-1 text-xs text-slate-600">
              {import.meta.env.VITE_GOOGLE_MAPS_API_KEY
                ? 'Interactive Google Maps integration enabled.'
                : 'Map key not configured — displaying structured location overview with direct external map links.'}
            </p>
            <div className="mt-4 border border-slate-200 rounded-md p-4 bg-slate-50 space-y-2 text-xs">
              <p className="font-medium text-slate-900">Target Search Area: {activeEvent.location}</p>
              <p className="text-slate-600">Radius: {activeEvent.searchRadiusKm || 15} km</p>
              <p className="text-slate-500">
                Click any venue link below to open its verified Google Maps listing when available.
              </p>
            </div>
          </div>
          <div className="lg:col-span-7 space-y-3">
            {venues.map((v) => (
              <div key={v.id} className="bg-white border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
                    <h4 className="text-sm font-semibold text-slate-900">{v.name}</h4>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{v.address}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {v.capacityLabel} · Last checked {v.retrievedAt.slice(0, 10)}
                  </p>
                </div>
                {v.sourceUrl && (
                  <a
                    href={v.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
                  >
                    <span>Open Map</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {venues.map((venue) => (
            <div key={venue.id} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <MediaFrame
                  src={venue.imageUrl}
                  alt={venue.name}
                  caption={venue.imageLabel || 'Venue imagery'}
                  fallbackTitle={venue.name}
                  className="h-44"
                />

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <VerificationLabel status={venue.verificationStatus} />
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      Checked {venue.retrievedAt.slice(0, 10)}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{venue.name}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">{venue.address}</p>
                  {venue.ratingLabel && (
                    <p className="text-xs text-slate-500 mt-1">
                      {venue.venueType || 'Venue'} · {venue.ratingLabel}
                    </p>
                  )}
                </div>

                <dl className="grid grid-cols-1 gap-2 text-xs border-t border-slate-200 pt-3">
                  <div>
                    <dt className="text-slate-500">Suitability Assessment</dt>
                    <dd className="text-slate-800 mt-0.5">{venue.suitabilityReason || 'Candidate venue'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Capacity & Rental</dt>
                    <dd className="text-slate-800 mt-0.5">
                      {venue.capacityLabel || 'Unknown'} · {venue.estimatedRentalNote || 'Contact venue to confirm'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Contact & Availability</dt>
                    <dd className="text-slate-800 mt-0.5">
                      {venue.availabilityNote || 'Contact venue to confirm'} · {venue.contactNote || 'Not available'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSaveVenue({ ...venue, isShortlisted: !venue.isShortlisted }, false)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      venue.isShortlisted
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {venue.isShortlisted ? 'Shortlisted' : 'Add to Shortlist'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCompare(venue.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      compareIds.includes(venue.id)
                        ? 'bg-blue-50 text-blue-800 border-blue-300'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {compareIds.includes(venue.id) ? 'Comparing' : 'Compare'}
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onBookmarkVenue(venue)}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"
                    title="Save to Saved Items"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                  {venue.sourceUrl && (
                    <a
                      href={venue.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <span>Source</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
