import React, { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { validateEventInput } from '../../shared/planningMath';
import type {
  AgentStageProgress,
  CurrencyCode,
  EventRecord,
  IndoorOutdoorPreference,
} from '../../shared/types';
import { makeSafeId } from '../lib/apiClient';

const EVENT_TYPES = [
  'College Event',
  'Hackathon',
  'Workshop',
  'Conference',
  'Wedding',
  'Birthday',
  'Corporate Event',
  'Cultural Programme',
  'Sports Event',
  'Seminar',
  'Other',
];

interface CreateEventWizardProps {
  ownerId: string;
  defaultCurrency: CurrencyCode;
  isDemoMode: boolean;
  onRequireSignIn: () => void;
  onSubmitAndPlan: (
    event: Omit<EventRecord, 'createdAt' | 'updatedAt'>,
    onProgress: (p: AgentStageProgress) => void
  ) => Promise<void>;
  onCancel: () => void;
}

export function CreateEventWizard({
  ownerId,
  defaultCurrency,
  isDemoMode,
  onRequireSignIn,
  onSubmitAndPlan,
  onCancel,
}: CreateEventWizardProps) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [eventType, setEventType] = useState('Hackathon');
  const [description, setDescription] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(tomorrow);
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('17:30');
  const [participantCount, setParticipantCount] = useState(150);

  const [location, setLocation] = useState('Kochi, Kerala');
  const [searchRadiusKm, setSearchRadiusKm] = useState(15);
  const [indoorOutdoor, setIndoorOutdoor] = useState<IndoorOutdoorPreference>('indoor');
  const [venueRequirements, setVenueRequirements] = useState('');

  const [totalBudget, setTotalBudget] = useState(75000);
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [foodRequirements, setFoodRequirements] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [equipmentNeeds, setEquipmentNeeds] = useState('');
  const [organiserNotes, setOrganiserNotes] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [progressSteps, setProgressSteps] = useState<AgentStageProgress[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const validateCurrentStep = (targetStep: number): boolean => {
    const partial = validateEventInput({
      name,
      eventType,
      location,
      startDate,
      endDate,
      participantCount: Number(participantCount),
      totalBudget: Number(totalBudget),
    });

    const filtered: Record<string, string> = {};
    if (targetStep === 1) {
      if (partial.name) filtered.name = partial.name;
      if (partial.eventType) filtered.eventType = partial.eventType;
    } else if (targetStep === 2) {
      if (partial.dates) filtered.dates = partial.dates;
      if (partial.participantCount) filtered.participantCount = partial.participantCount;
    } else if (targetStep === 3) {
      if (partial.location) filtered.location = partial.location;
    } else if (targetStep >= 4) {
      Object.assign(filtered, partial);
    }

    setErrors(filtered);
    return Object.keys(filtered).length === 0;
  };

  const handleNext = () => {
    if (validateCurrentStep(step)) {
      setStep((s) => Math.min(5, s + 1));
    }
  };

  const handleQuickExample = () => {
    setName('Two-Day Kochi College Hackathon');
    setEventType('Hackathon');
    setDescription(
      'Two-day inter-college software & hardware hackathon with opening keynote, mentor check-ins, and jury demos.'
    );
    setLocation('Kochi, Kerala');
    setParticipantCount(150);
    setTotalBudget(75000);
    setCurrency('INR');
    setIndoorOutdoor('indoor');
    setVenueRequirements('Auditorium or seminar hall with power outlets, AC, and Wi-Fi for 150 participants.');
    setFoodRequirements('Vegetarian lunch and tea/snacks for 2 days.');
    setEquipmentNeeds('Projector, PA microphones, 30 extension power strips.');
    setErrors({});
  };

  const handleGenerate = async () => {
    if (!validateCurrentStep(5)) return;
    if (isDemoMode) {
      await onRequireSignIn();
      return;
    }
    setSubmitError(null);
    setRunning(true);
    setProgressSteps([]);

    const eventRecord: Omit<EventRecord, 'createdAt' | 'updatedAt'> = {
      id: makeSafeId('evt'),
      ownerId,
      name: name.trim(),
      eventType,
      description: description.trim(),
      location: location.trim(),
      searchRadiusKm: Number(searchRadiusKm) || 15,
      startDate,
      endDate,
      startTime,
      endTime,
      participantCount: Math.trunc(Number(participantCount)),
      totalBudget: Number(totalBudget),
      currency,
      indoorOutdoor,
      venueRequirements: venueRequirements.trim(),
      foodRequirements: foodRequirements.trim(),
      dietaryNotes: dietaryNotes.trim(),
      equipmentNeeds: equipmentNeeds.trim(),
      organiserNotes: organiserNotes.trim(),
      status: 'planning',
    };

    try {
      await onSubmitAndPlan(eventRecord, (progress) => {
        setProgressSteps((prev) => {
          const idx = prev.findIndex((p) => p.stage === progress.stage);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = progress;
            return next;
          }
          return [...prev, progress];
        });
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to generate event plan.');
      setRunning(false);
    }
  };

  const stepLabels = [
    '1. Event Basics',
    '2. Date & Size',
    '3. Location & Venue',
    '4. Budget & Needs',
    '5. Review & Plan',
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Create Event Plan</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Enter your requirements once. EventFlow will coordinate venues, catering, budget, schedule, tasks, and risks.
            </p>
          </div>
          <button
            type="button"
            onClick={handleQuickExample}
            disabled={running}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            Fill Example (Kochi Hackathon)
          </button>
        </div>

        {/* Stepper */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {stepLabels.map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            const passed = step > num;
            return (
              <button
                key={label}
                type="button"
                disabled={running}
                onClick={() => num < step && setStep(num)}
                className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : passed
                      ? 'bg-slate-100 text-slate-900 border-slate-300'
                      : 'bg-white text-slate-500 border-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        {step === 1 && (
          <>
            <div>
              <label className="block text-sm font-medium text-slate-800">Event Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Two-Day College Hackathon in Kochi"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.name && <p className="mt-1 text-xs text-red-700">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800">Event Type *</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800">Description & Objectives</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe goals, target audience, key sessions, or special format requirements..."
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-slate-800">Start Date *</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800">End Date *</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {errors.dates && (
              <div className="sm:col-span-2 text-xs text-red-700">{errors.dates}</div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-800">Preferred Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800">Preferred End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-800">Expected Participant Count *</label>
              <input
                type="number"
                min={1}
                max={100000}
                value={participantCount}
                onChange={(e) => setParticipantCount(Number(e.target.value))}
                className="mt-1.5 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.participantCount && (
                <p className="mt-1 text-xs text-red-700">{errors.participantCount}</p>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-800">City, Area, or Address *</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Kochi, Kerala"
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {errors.location && <p className="mt-1 text-xs text-red-700">{errors.location}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800">Search Radius (km)</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={searchRadiusKm}
                  onChange={(e) => setSearchRadiusKm(Number(e.target.value))}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800">Indoor / Outdoor Preference</label>
              <div className="mt-1.5 flex items-center gap-2">
                {(['indoor', 'outdoor', 'either'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setIndoorOutdoor(opt)}
                    className={`px-4 py-2 text-xs font-medium rounded-md border capitalize transition-colors ${
                      indoorOutdoor === opt
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800">Venue Facilities & Accessibility</label>
              <textarea
                rows={3}
                value={venueRequirements}
                onChange={(e) => setVenueRequirements(e.target.value)}
                placeholder="e.g., Wheelchair access, AC hall, high-speed Wi-Fi, breakout rooms, stage projector..."
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-800">Total Target Budget *</label>
                <input
                  type="number"
                  min={0}
                  value={totalBudget}
                  onChange={(e) => setTotalBudget(Number(e.target.value))}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {errors.totalBudget && (
                  <p className="mt-1 text-xs text-red-700">{errors.totalBudget}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800">Food & Catering Preferences</label>
                <textarea
                  rows={2}
                  value={foodRequirements}
                  onChange={(e) => setFoodRequirements(e.target.value)}
                  placeholder="e.g., Vegetarian lunch buffet, morning tea, evening snacks..."
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800">Dietary & Allergen Notes</label>
                <textarea
                  rows={2}
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="e.g., Nut-free options, vegan boxes, Jain meals..."
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800">Equipment & Decoration Needs</label>
              <input
                type="text"
                value={equipmentNeeds}
                onChange={(e) => setEquipmentNeeds(e.target.value)}
                placeholder="e.g., PA audio, projector, power strips, stage backdrop"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800">Additional Organiser Notes</label>
              <textarea
                rows={2}
                value={organiserNotes}
                onChange={(e) => setOrganiserNotes(e.target.value)}
                placeholder="Optional constraints, sponsor rules, or timing preferences..."
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border border-slate-200 rounded-md p-4 bg-slate-50">
              <div>
                <p className="text-xs text-slate-500">Event Name & Type</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {name || 'Untitled Event'} · {eventType}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Dates & Hours</p>
                <p className="font-semibold text-slate-900 mt-0.5 font-mono tabular-nums">
                  {startDate} to {endDate} ({startTime}–{endTime})
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Location & Setting</p>
                <p className="font-semibold text-slate-900 mt-0.5 capitalize">
                  {location} · {indoorOutdoor} ({searchRadiusKm} km radius)
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Scale & Target Budget</p>
                <p className="font-semibold text-slate-900 mt-0.5 font-mono tabular-nums">
                  {participantCount} participants · {currency} {Number(totalBudget).toLocaleString()}
                </p>
              </div>
              {foodRequirements && (
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500">Catering & Equipment</p>
                  <p className="text-slate-700 mt-0.5">
                    {foodRequirements} {equipmentNeeds ? `· ${equipmentNeeds}` : ''}
                  </p>
                </div>
              )}
            </div>

            {running && (
              <div className="border border-slate-200 rounded-md p-4 bg-white space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  Live Multi-Agent Execution Progress
                </p>
                {progressSteps.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                    <span>Connecting to Planning Agent...</span>
                  </div>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {progressSteps.map((p) => (
                      <li key={p.stage} className="flex items-center gap-2.5">
                        {p.status === 'running' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        )}
                        <span className="font-medium text-slate-900">{p.agentName}:</span>
                        <span className="text-slate-600">{p.detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {submitError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {submitError}
              </div>
            )}
          </div>
        )}

        {/* Footer Controls */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={running}
            onClick={step === 1 ? onCancel : () => setStep((s) => s - 1)}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            {step === 1 ? 'Cancel' : 'Back'}
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              disabled={running}
              onClick={handleGenerate}
              className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              {running
                ? 'Running Planning Agents...'
                : isDemoMode
                  ? 'Sign In & Generate Live Plan'
                  : 'Generate Multi-Agent Plan'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
