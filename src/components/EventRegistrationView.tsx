import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Mail,
  MapPin,
  Ticket,
  Users,
} from 'lucide-react';
import { validateRegistrationInput } from '../../shared/planningMath';
import type {
  EventRegistrationRecord,
  PublicEventRecord,
  RegistrationEmailResult,
} from '../../shared/types';
import {
  fetchPublicEventApi,
  registerForEventApi,
} from '../lib/apiClient';
import { EmptyState } from './CommonUI';

interface EventRegistrationViewProps {
  eventId: string | null;
  availableEvents: PublicEventRecord[];
  userUid: string | null;
  userDisplayName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  isDemoMode: boolean;
  standalone?: boolean;
  onSelectEventId?: (eventId: string) => void;
  onRequireSignIn: () => void;
  onRegistrationCreated?: (
    registration: EventRegistrationRecord,
    updatedPublicEvent: PublicEventRecord
  ) => void;
  onViewMyRegistrations?: () => void;
  onBack?: () => void;
}

export function EventRegistrationView({
  eventId,
  availableEvents,
  userUid,
  userDisplayName,
  userEmail,
  userPhone,
  isDemoMode,
  standalone = false,
  onSelectEventId,
  onRequireSignIn,
  onRegistrationCreated,
  onViewMyRegistrations,
  onBack,
}: EventRegistrationViewProps) {
  const [publicEvent, setPublicEvent] = useState<PublicEventRecord | null>(null);
  const [loadingEvent, setLoadingEvent] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fullName, setFullName] = useState(userDisplayName || '');
  const [email, setEmail] = useState(userEmail || '');
  const [phone, setPhone] = useState(userPhone || '');
  const [department, setDepartment] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedReg, setConfirmedReg] = useState<EventRegistrationRecord | null>(null);
  const [emailResult, setEmailResult] = useState<RegistrationEmailResult | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [demoRegisteredEmails, setDemoRegisteredEmails] = useState<string[]>([]);

  useEffect(() => {
    setConfirmedReg(null);
    setEmailResult(null);
    setSubmitError(null);
    setFieldErrors({});
  }, [eventId]);

  useEffect(() => {
    if (!fullName && userDisplayName) setFullName(userDisplayName);
    if (!email && userEmail) setEmail(userEmail);
    if (!phone && userPhone) setPhone(userPhone);
  }, [userDisplayName, userEmail, userPhone, fullName, email, phone]);

  useEffect(() => {
    if (!eventId) {
      setPublicEvent(null);
      return;
    }

    const fromProps = availableEvents.find((e) => e.id === eventId) || null;
    if (isDemoMode) {
      setPublicEvent(fromProps);
      return;
    }

    if (fromProps) {
      setPublicEvent(fromProps);
    }

    let cancelled = false;
    setLoadingEvent(!fromProps);
    setLoadError(null);
    fetchPublicEventApi(eventId)
      .then((fetched) => {
        if (!cancelled) {
          setPublicEvent(fetched);
        }
      })
      .catch((err) => {
        if (!cancelled && !fromProps) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load event details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingEvent(false);
      });

    return () => {
      cancelled = true;
    };
  }, [eventId, availableEvents, isDemoMode]);

  const handleCopyShareLink = async () => {
    if (!publicEvent) return;
    const shareUrl = `${window.location.origin}/?register=${encodeURIComponent(publicEvent.id)}`;
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicEvent || submitting) return;

    const errors = validateRegistrationInput({ fullName, email, phone, department });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitError(null);
    const availableSeats = Math.max(0, publicEvent.participantCount - publicEvent.registeredCount);
    if (!publicEvent.registrationOpen) {
      setSubmitError('Registration is currently closed for this event.');
      return;
    }
    if (availableSeats <= 0) {
      setSubmitError('No seats remaining. This event has reached full capacity.');
      return;
    }

    if (isDemoMode) {
      const normalized = email.trim().toLowerCase();
      if (demoRegisteredEmails.includes(normalized)) {
        setSubmitError(`The email address "${normalized}" is already registered for this event.`);
        return;
      }
      const demoCode = `EVT-DEMO${String(demoRegisteredEmails.length + 1).padStart(2, '0')}`;
      const demoReg: EventRegistrationRecord = {
        id: `reg_demo_${Date.now()}`,
        registrationCode: demoCode,
        eventId: publicEvent.id,
        ownerId: publicEvent.ownerId,
        submittedByUid: 'demo_user',
        fullName: fullName.trim(),
        email: normalized,
        phone: phone.trim(),
        department: department.trim() || undefined,
        status: 'confirmed',
        emailStatus: 'failed',
        emailError: 'Demo walkthrough mode — sign in to persist registrations and send real emails.',
        registeredAt: new Date().toISOString(),
      };
      const updatedPub: PublicEventRecord = {
        ...publicEvent,
        registeredCount: publicEvent.registeredCount + 1,
      };
      setDemoRegisteredEmails((prev) => [...prev, normalized]);
      setPublicEvent(updatedPub);
      setConfirmedReg(demoReg);
      setEmailResult({
        delivered: false,
        status: 'failed',
        reason:
          'Demo preview mode: sign in as an Event Member to store registrations permanently and receive confirmation emails.',
        providerConfigured: false,
      });
      onRegistrationCreated?.(demoReg, updatedPub);
      return;
    }

    if (!userUid) {
      onRequireSignIn();
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await registerForEventApi(publicEvent.id, {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        department: department.trim() || undefined,
      });
      setPublicEvent(outcome.publicEvent);
      setConfirmedReg(outcome.registration);
      setEmailResult(outcome.emailResult);
      onRegistrationCreated?.(outcome.registration, outcome.publicEvent);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingEvent) {
    return (
      <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-lg p-8 flex items-center gap-3 text-sm text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
        <span>Loading event details and live seat availability...</span>
      </div>
    );
  }

  if (loadError || !publicEvent) {
    return (
      <div className="max-w-4xl mx-auto">
        <EmptyState
          title="Select an Event for Registration"
          description={
            loadError ||
            'Choose an open event to inspect its details, live seat capacity, and registration form.'
          }
          actionLabel={onBack ? 'Back to Events' : undefined}
          onAction={onBack}
        />
      </div>
    );
  }

  const totalSeats = Math.max(1, publicEvent.participantCount);
  const occupiedSeats = Math.max(0, publicEvent.registeredCount);
  const availableSeats = Math.max(0, totalSeats - occupiedSeats);
  const occupancyPct = Math.min(100, Math.round((occupiedSeats / totalSeats) * 100));
  const isFull = availableSeats === 0;
  const dateDisplay =
    publicEvent.startDate === publicEvent.endDate
      ? publicEvent.startDate
      : `${publicEvent.startDate} to ${publicEvent.endDate}`;
  const timeDisplay =
    publicEvent.startTime && publicEvent.endTime
      ? `${publicEvent.startTime} – ${publicEvent.endTime}`
      : publicEvent.startTime || '09:00 – 17:00';
  const venueDisplay = publicEvent.venueName || publicEvent.location;

  return (
    <div className={standalone ? 'min-h-screen bg-slate-50 py-8 px-4 sm:px-6' : ''}>
      <div className="max-w-5xl mx-auto space-y-6">
        {(standalone || onBack || availableEvents.length > 1) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{standalone ? 'Open EventFlow' : 'Back'}</span>
                </button>
              )}
              {standalone && (
                <span className="text-base font-bold tracking-tight text-slate-900">
                  EventFlow Registration
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {availableEvents.length > 1 && onSelectEventId && (
                <select
                  aria-label="Choose event for registration"
                  value={publicEvent.id}
                  onChange={(e) => onSelectEventId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                >
                  {availableEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Registration Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Event Details & Live Seat Card */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>{publicEvent.eventType}</span>
                <span
                  className={`font-medium ${
                    !publicEvent.registrationOpen || isFull
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {!publicEvent.registrationOpen
                    ? 'Registration Closed'
                    : isFull
                      ? 'Full Capacity'
                      : 'Registration Open'}
                </span>
              </div>
              <h2 className="mt-1.5 text-xl font-bold text-slate-900">{publicEvent.name}</h2>
              {publicEvent.description && (
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  {publicEvent.description}
                </p>
              )}
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-200 text-sm">
              <div className="flex items-start gap-2.5">
                <CalendarDays className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Event Date</p>
                  <p className="font-medium font-mono tabular-nums text-slate-900">{dateDisplay}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Event Time</p>
                  <p className="font-medium font-mono tabular-nums text-slate-900">{timeDisplay}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Venue</p>
                  <p className="font-medium text-slate-900">{venueDisplay}</p>
                </div>
              </div>
            </div>

            {/* Seat Availability Monitor */}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <Users className="w-3.5 h-3.5" />
                  <span>Seat Availability</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {availableSeats} / {totalSeats} available
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    isFull ? 'bg-red-600' : 'bg-blue-700'
                  }`}
                  style={{ width: `${occupancyPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                <span>Occupied: {occupiedSeats}</span>
                <span>Capacity: {totalSeats}</span>
              </div>
            </div>
          </div>

          {/* Registration Form or Confirmation Card */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            {confirmedReg ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-md">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
                  <div>
                    <h3 className="text-base font-semibold text-emerald-950">
                      Registration Confirmed
                    </h3>
                    <p className="mt-1 text-sm text-emerald-900">
                      Thank you, <strong>{confirmedReg.fullName}</strong>. Your seat for{' '}
                      <strong>{publicEvent.name}</strong> has been reserved and saved.
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-md p-4 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wide">
                      Unique Registration ID
                    </p>
                    <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                      {confirmedReg.registrationCode}
                    </p>
                  </div>
                  <Ticket className="w-6 h-6 text-slate-400" />
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-slate-200 pt-4">
                  <div>
                    <dt className="text-xs text-slate-500">Full Name</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{confirmedReg.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Email Address</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{confirmedReg.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Phone Number</dt>
                    <dd className="font-medium font-mono tabular-nums text-slate-900 mt-0.5">
                      {confirmedReg.phone}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Department / Organization</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {confirmedReg.department || '—'}
                    </dd>
                  </div>
                </dl>

                {emailResult && (
                  <div
                    className={`p-3.5 rounded-md border text-xs flex items-start gap-2.5 ${
                      emailResult.delivered
                        ? 'bg-blue-50 border-blue-200 text-blue-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <Mail className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{emailResult.reason}</span>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  {onViewMyRegistrations && (
                    <button
                      type="button"
                      onClick={onViewMyRegistrations}
                      className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
                    >
                      View My Registered Events
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedReg(null);
                      setEmailResult(null);
                      setDepartment('');
                      setFieldErrors({});
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    Register Another Participant
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Participant Registration</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Complete all required details below. A confirmation email with your unique
                    registration ID will be sent automatically after confirmation.
                  </p>
                </div>

                {!userUid && !isDemoMode && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
                    <span>
                      Member sign-in is required to reserve a seat and track your confirmation status.
                    </span>
                    <button
                      type="button"
                      onClick={onRequireSignIn}
                      className="px-3 py-1.5 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                    >
                      Member Login / Sign Up
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="reg-full-name"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Full Name *
                    </label>
                    <input
                      id="reg-full-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Ananya Nair"
                      className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {fieldErrors.fullName && (
                      <p className="mt-1 text-xs text-red-700">{fieldErrors.fullName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Email Address *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="participant@example.com"
                      className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-phone"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Phone Number *
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="mt-1.5 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {fieldErrors.phone && (
                      <p className="mt-1 text-xs text-red-700">{fieldErrors.phone}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="reg-department"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Department / Organization (if applicable)
                    </label>
                    <input
                      id="reg-department"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g., Computer Science Dept / IEEE Student Chapter"
                      className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {fieldErrors.department && (
                      <p className="mt-1 text-xs text-red-700">{fieldErrors.department}</p>
                    )}
                  </div>
                </div>

                {submitError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                    {submitError}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200">
                  <span className="text-xs text-slate-500">
                    {isFull
                      ? 'Event capacity reached — no seats left.'
                      : `${availableSeats} seat${availableSeats === 1 ? '' : 's'} currently available`}
                  </span>
                  <button
                    type="submit"
                    disabled={submitting || isFull || !publicEvent.registrationOpen}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {submitting
                        ? 'Submitting Registration...'
                        : !userUid && !isDemoMode
                          ? 'Sign In & Submit Registration'
                          : 'Submit Registration'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
