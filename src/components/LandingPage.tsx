import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { calculateBudget, formatCurrency } from '../../shared/planningMath';
import type { EventRecord, PlanningResultBundle } from '../../shared/types';
import { fetchSampleWalkthrough } from '../lib/apiClient';
import type { AuthPortalMode } from './AuthPortalView';
import { MediaFrame, VerificationLabel } from './CommonUI';

interface LandingPageProps {
  onOpenAuth: (mode: AuthPortalMode) => void;
  onExploreDemo: () => void;
  authError: string | null;
}

export function LandingPage({
  onOpenAuth,
  onExploreDemo,
  authError,
}: LandingPageProps) {
  const [sample, setSample] = useState<(PlanningResultBundle & { event: EventRecord }) | null>(null);

  useEffect(() => {
    fetchSampleWalkthrough()
      .then((data) => setSample(data))
      .catch(() => {});
  }, []);

  const sampleBudget = sample
    ? calculateBudget(sample.budgetItems, sample.event.totalBudget)
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            EventFlow
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#sample-plan" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Sample Plan
            </a>
            <a href="#transparency" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Data Standards
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('member-login')}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Member Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('member-register')}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Member Sign Up
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('admin-login')}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-blue-800 rounded-md hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0"
            >
              Admin Login
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {authError && (
          <div className="max-w-7xl mx-auto px-6 pt-4">
            <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-800">
              {authError}
            </div>
          </div>
        )}

        {/* Hero Split Section */}
        <section className="max-w-7xl mx-auto px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-blue-700">
                Multi-Agent Event Planning & Member Registration
              </p>
              <h1 className="mt-3 text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
                Coordinate venues, budgets, schedules, and attendee registrations in one platform.
              </h1>
              <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-2xl">
                EventFlow equips Event Administrators with specialist planning agents and registration management, while giving Event Members a dedicated portal to browse open events, register seats, and receive automatic email confirmations.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('member-login')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Member Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('member-register')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Register as Member</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('admin-login')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 rounded-md hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Admin Login</span>
                </button>
                <button
                  type="button"
                  onClick={onExploreDemo}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Sample Plan
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Role-Based Admin & Member Portals</span>
                <span aria-hidden="true">·</span>
                <span>Atomic Seat Reservations & Email Confirmation</span>
                <span aria-hidden="true">·</span>
                <span>Deterministic Budget & Schedule Validation</span>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <MediaFrame
                src="/src/assets/images/event_hackathon_1797484107082.jpg"
                alt="College students collaborating during a two-day hackathon event"
                caption="Illustrative event photography — Example: Two-Day College Hackathon"
                fallbackTitle="EventFlow Planning Preview"
                className="h-64 lg:h-full min-h-[260px]"
              />
            </div>
          </div>
        </section>

        {/* How Multi-Agent Planning Works */}
        <section id="workflow" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold text-slate-900">How EventFlow Works</h2>
              <p className="mt-2 text-sm text-slate-600">
                Separated workflows ensure Administrators oversee planning and capacity while Event Members enjoy streamlined discovery and confirmed registrations.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  step: '01. Brief & Constraints',
                  detail:
                    'Admins enter event type, dates, participant capacity, location, indoor/outdoor preference, and total budget once.',
                },
                {
                  step: '02. Automated Research',
                  detail:
                    'Venue, Catering, and Weather agents query configured APIs (Google Places, Open-Meteo, Gemini Grounding) and curated catalogs.',
                },
                {
                  step: '03. Member Registration',
                  detail:
                    'Event Members create accounts, view available events and live seats, register atomically, and receive confirmation emails.',
                },
                {
                  step: '04. Admin Oversight',
                  detail:
                    'Administrators create, edit, or delete events, monitor occupied/available seats, inspect members, and export registration CSVs.',
                },
              ].map((item) => (
                <div key={item.step} className="p-5 border border-slate-200 rounded-md bg-slate-50/50">
                  <h3 className="text-sm font-semibold text-slate-900">{item.step}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Feature Overview */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold text-slate-900">Core Planning & Registration Modules</h2>
          <p className="mt-2 text-sm text-slate-600">
            Role-protected workflows backed by persistent database storage and server-enforced access control.
          </p>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: Compass,
                title: 'Venue Discovery & Comparison',
                desc: 'Compare addresses, ratings, and suitability side by side. Unverified capacity and rental rates stay honestly marked "Contact venue to confirm".',
              },
              {
                icon: Wallet,
                title: 'Deterministic Budget Ledger',
                desc: 'Separates confirmed vendor quotes from AI estimates, charts category spend, warns on overruns, and exports CSV reports.',
              },
              {
                icon: CalendarDays,
                title: 'Overlap-Checked Schedule',
                desc: 'Generates day-by-day sessions, meals, and breaks with automated time-overlap detection and direct inline editing.',
              },
              {
                icon: ClipboardCheck,
                title: 'Member Registration & Emails',
                desc: 'Prevents duplicate registrations and overbooking, assigns a unique Registration ID, and dispatches confirmation emails.',
              },
              {
                icon: ShieldAlert,
                title: 'Risks & Open-Meteo Weather',
                desc: 'Retrieves 16-day live forecasts when within horizon and states clearly when event dates are too far out for reliable weather data.',
              },
              {
                icon: CheckCircle2,
                title: 'Strict Role-Based Access Control',
                desc: 'Separates Admin planning and registration oversight from Event Member registration dashboards with encrypted password hashing.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="bg-white border border-slate-200 rounded-md p-6">
                  <Icon className="w-5 h-5 text-slate-700" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">{feat.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Sample Event Plan Preview */}
        <section id="sample-plan" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-amber-800">
                  Illustrative Demo Walkthrough · Sample Data
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">
                  {sample ? sample.event.name : 'Sample Plan: Two-Day College Hackathon in Kochi'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Kochi, Kerala · 150 Participants · Target Budget ₹75,000 · 2 Days
                </p>
              </div>
              <button
                type="button"
                onClick={onExploreDemo}
                className="px-4 py-2 text-sm font-medium text-slate-900 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Open Full Interactive Sample
              </button>
            </div>

            {sample && sampleBudget && (
              <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="border border-slate-200 rounded-md p-5 bg-slate-50/50">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">Budget Allocation</h3>
                    <VerificationLabel status="estimated" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                    {formatCurrency(sampleBudget.grandTotal, sample.event.currency)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    Target Limit: {formatCurrency(sampleBudget.budgetLimit, sample.event.currency)} · Remaining:{' '}
                    {formatCurrency(sampleBudget.remainingBudget, sample.event.currency)}
                  </p>
                  <ul className="mt-4 divide-y divide-slate-200 text-xs">
                    {sampleBudget.byCategory.slice(0, 5).map((cat) => (
                      <li key={cat.category} className="py-2 flex items-center justify-between">
                        <span className="capitalize text-slate-700">{cat.category}</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatCurrency(cat.totalAmount, sample.event.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border border-slate-200 rounded-md p-5 bg-slate-50/50">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">Venue Shortlist</h3>
                    <VerificationLabel status="demo_data" />
                  </div>
                  <div className="mt-3 space-y-4">
                    {sample.venues.map((v) => (
                      <div key={v.id} className="border-t border-slate-200 pt-3 first:border-t-0 first:pt-0">
                        <p className="text-sm font-medium text-slate-900">{v.name}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{v.address}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Capacity: {v.capacityLabel}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-md p-5 bg-slate-50/50">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">Day 1 Schedule Excerpt</h3>
                    <span className="text-xs text-slate-500">Overlap-checked</span>
                  </div>
                  <ul className="mt-3 divide-y divide-slate-200 text-xs">
                    {sample.scheduleItems.slice(0, 5).map((item) => (
                      <li key={item.id} className="py-2 flex items-start gap-3">
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {item.startTime}–{item.endTime}
                        </span>
                        <span className="text-slate-900 font-medium">{item.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Data Standards & Transparency */}
        <section id="transparency" className="max-w-7xl mx-auto px-6 py-14">
          <div className="bg-white border border-slate-200 rounded-md p-6 lg:p-8">
            <h2 className="text-xl font-bold text-slate-900">Data Integrity & Security Policy</h2>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-slate-600">
              <div>
                <h3 className="font-semibold text-slate-900">No Simulated Bookings</h3>
                <p className="mt-1">
                  EventFlow recommends options and organizes logistics. Venues, caterers, and tariffs must always be
                  confirmed directly with providers.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900">Source Provenance</h3>
                <p className="mt-1">
                  Every external record displays its provider name, retrieval timestamp, and verification label
                  (API-sourced, Confirmed, AI Estimate, or Demo Data).
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900">Server-Verified RBAC</h3>
                <p className="mt-1">
                  Passwords are hashed with bcrypt, sessions are tracked server-side, and Admin and Member endpoints enforce strict role permissions.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>EventFlow — Multi-Agent Event Planning & Registration Platform</span>
          <span>Weather data by Open-Meteo · Server-Enforced Role Authentication</span>
        </div>
      </footer>
    </div>
  );
}
