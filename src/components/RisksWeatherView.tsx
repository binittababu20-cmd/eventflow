import React, { useState } from 'react';
import { CloudSun, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import type { EventRecord, PriorityLevel, RiskItemRecord, WeatherSnapshotRecord } from '../../shared/types';
import { fetchLiveWeather, makeSafeId } from '../lib/apiClient';
import { EmptyState } from './CommonUI';

interface RisksWeatherViewProps {
  activeEvent: EventRecord | null;
  risks: RiskItemRecord[];
  weather: WeatherSnapshotRecord | null;
  isDemoMode: boolean;
  onSaveRisk: (risk: RiskItemRecord, isNew: boolean) => Promise<void>;
  onUpdateWeather: (snapshot: WeatherSnapshotRecord) => Promise<void>;
  onNavigateCreate: () => void;
}

export function RisksWeatherView({
  activeEvent,
  risks,
  weather,
  isDemoMode,
  onSaveRisk,
  onUpdateWeather,
  onNavigateCreate,
}: RisksWeatherViewProps) {
  const [refreshingWx, setRefreshingWx] = useState(false);
  const [wxError, setWxError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newSeverity, setNewSeverity] = useState<PriorityLevel>('medium');
  const [newExplanation, setNewExplanation] = useState('');
  const [newMitigation, setNewMitigation] = useState('');

  if (!activeEvent) {
    return (
      <EmptyState
        title="Select or create an event"
        description="Weather forecast checks and operational risk registers are scoped to your event location and dates."
        actionLabel="Create Event"
        onAction={onNavigateCreate}
      />
    );
  }

  const handleRefreshWeather = async () => {
    if (isDemoMode) {
      setWxError('Sign in with Google to refresh live Open-Meteo forecasts.');
      return;
    }
    setRefreshingWx(true);
    setWxError(null);
    try {
      const res = await fetchLiveWeather(activeEvent.location, activeEvent.startDate, activeEvent.endDate);
      const snap: WeatherSnapshotRecord = {
        id: 'weather_latest',
        eventId: activeEvent.id,
        ownerId: activeEvent.ownerId,
        location: res.location,
        forecastAvailable: Boolean(res.forecastAvailable),
        horizonNote: res.horizonNote,
        dailySummary: res.dailySummary || [],
        sourceName: res.sourceName || 'Open-Meteo',
        sourceUrl: res.sourceUrl || 'https://open-meteo.com/',
        retrievedAt: res.retrievedAt || new Date().toISOString(),
      };
      await onUpdateWeather(snap);
    } catch (err) {
      setWxError(err instanceof Error ? err.message : 'Unable to refresh weather.');
    } finally {
      setRefreshingWx(false);
    }
  };

  const handleAddRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newMitigation.trim()) return;
    await onSaveRisk(
      {
        id: makeSafeId('rsk'),
        eventId: activeEvent.id,
        ownerId: activeEvent.ownerId,
        title: newTitle.trim(),
        category: 'Operations',
        severity: newSeverity,
        likelihood: 'medium',
        explanation: newExplanation.trim() || 'Added by organiser.',
        mitigation: newMitigation.trim(),
        status: 'open',
      },
      true
    );
    setNewTitle('');
    setNewExplanation('');
    setNewMitigation('');
  };

  return (
    <div className="space-y-6">
      {/* Weather Panel */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CloudSun className="w-5 h-5 text-slate-700" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Weather Forecast — {weather?.location || activeEvent.location}
              </h2>
              <p className="text-xs text-slate-500">
                Source: {weather?.sourceName || 'Open-Meteo'} · Checked{' '}
                {weather?.retrievedAt ? weather.retrievedAt.slice(0, 16).replace('T', ' ') : 'Not checked yet'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={refreshingWx}
            onClick={handleRefreshWeather}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingWx ? 'animate-spin' : ''}`} />
            <span>{refreshingWx ? 'Checking...' : 'Check Live Forecast'}</span>
          </button>
        </div>

        {wxError && <p className="mt-3 text-xs text-red-700">{wxError}</p>}

        <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-md text-sm text-slate-700">
          <p className="font-medium text-slate-900">
            {weather?.horizonNote ||
              'Click "Check Live Forecast" to query Open-Meteo for your event dates (available within 16 days).'}
          </p>
          {weather?.forecastAvailable && weather.dailySummary.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-xs font-mono tabular-nums text-slate-700">
              {weather.dailySummary.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Risk Register */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900">Risk Register & Mitigations</h3>
          </div>

          {risks.length === 0 ? (
            <p className="text-sm text-slate-500">No risks logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {risks.map((risk) => (
                <div key={risk.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">{risk.title}</h4>
                    <div className="flex items-center gap-3 text-xs">
                      <span
                        className={`font-medium capitalize ${
                          risk.severity === 'high'
                            ? 'text-red-700'
                            : risk.severity === 'medium'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        Severity: {risk.severity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveRisk(
                            { ...risk, status: risk.status === 'open' ? 'mitigated' : 'open' },
                            false
                          )
                        }
                        className="text-blue-700 hover:underline capitalize"
                      >
                        Status: {risk.status}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">{risk.explanation}</p>
                  <p className="text-xs text-slate-800">
                    <strong>Mitigation:</strong> {risk.mitigation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleAddRisk} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
          <h3 className="text-sm font-semibold text-slate-900">Add Risk Entry</h3>
          <div>
            <label className="block text-xs font-medium text-slate-700">Risk Title *</label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Late catering delivery"
              className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Severity</label>
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value as PriorityLevel)}
              className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Explanation</label>
            <textarea
              rows={2}
              value={newExplanation}
              onChange={(e) => setNewExplanation(e.target.value)}
              className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Mitigation Plan *</label>
            <textarea
              rows={2}
              required
              value={newMitigation}
              onChange={(e) => setNewMitigation(e.target.value)}
              className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            <span>Add Risk</span>
          </button>
        </form>
      </div>
    </div>
  );
}
