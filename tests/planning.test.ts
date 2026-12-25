import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  calculateBudget,
  formatCurrency,
  normalizeEmail,
  sortScheduleItems,
  suggestCostReductions,
  validateEventDates,
  validateEventInput,
  validateRegistrationInput,
  validateSchedule,
} from '../shared/planningMath.ts';
import { buildSampleWalkthroughBundle } from '../server/datasets.ts';
import { runAssistantTurn, runMultiAgentPlan } from '../server/agents.ts';
import { buildRegistrationConfirmationEmail } from '../server/emailService.ts';
import type { EventRecord, ScheduleItemRecord } from '../shared/types.ts';

describe('Deterministic Planning Math & Validation', () => {
  it('rejects end dates earlier than start dates and durations over 60 days', () => {
    expect(validateEventDates('2026-10-12', '2026-10-10').valid).toBe(false);
    expect(validateEventDates('2026-10-10', '2026-12-25').valid).toBe(false);
    expect(validateEventDates('2026-10-10', '2026-10-11')).toEqual({ valid: true, days: 2 });
  });

  it('rejects invalid calendar dates like February 30', () => {
    expect(validateEventDates('2026-02-30', '2026-03-01').valid).toBe(false);
  });

  it('validates event inputs and flags missing required fields', () => {
    const errors = validateEventInput({
      name: '',
      eventType: 'Hackathon',
      location: 'K',
      startDate: '2026-05-05',
      endDate: '2026-05-04',
      participantCount: 0,
      totalBudget: -100,
    });
    expect(errors.name).toBeDefined();
    expect(errors.location).toBeDefined();
    expect(errors.dates).toBeDefined();
    expect(errors.participantCount).toBeDefined();
    expect(errors.totalBudget).toBeDefined();
  });

  it('computes budget totals separating confirmed vs estimated items and detects overruns', () => {
    const summary = calculateBudget(
      [
        { category: 'venue', quantity: 2, unitPrice: 12000, isConfirmed: true },
        { category: 'food', quantity: 150, unitPrice: 300, isConfirmed: false },
        { category: 'equipment', quantity: 1, unitPrice: 15000, isConfirmed: false },
      ],
      75000
    );

    expect(summary.confirmedTotal).toBe(24000);
    expect(summary.estimatedTotal).toBe(60000);
    expect(summary.grandTotal).toBe(84000);
    expect(summary.isOverBudget).toBe(true);
    expect(summary.overBudgetBy).toBe(9000);
    expect(summary.remainingBudget).toBe(-9000);
    expect(summary.byCategory).toHaveLength(3);
  });

  it('suggests cost reductions strictly on unconfirmed items when over budget', () => {
    const suggestions = suggestCostReductions(
      [
        { id: 'v1', name: 'Auditorium Lease', category: 'venue', quantity: 1, unitPrice: 40000, isConfirmed: true },
        { id: 'd1', name: 'Stage Backdrop', category: 'decoration', quantity: 1, unitPrice: 20000, isConfirmed: false },
        { id: 'f1', name: 'Lunch Catering', category: 'food', quantity: 100, unitPrice: 300, isConfirmed: false },
      ],
      75000
    );
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.every((s) => s.itemId !== 'v1')).toBe(true);
    const totalSavings = suggestions.reduce((sum, s) => sum + s.potentialSavings, 0);
    expect(totalSavings).toBeGreaterThan(0);
  });

  it('detects overlapping schedule sessions and invalid time intervals', () => {
    const items: ScheduleItemRecord[] = [
      {
        id: 's1',
        eventId: 'e1',
        ownerId: 'u1',
        dayNumber: 1,
        date: '2026-10-10',
        title: 'Keynote',
        startTime: '09:00',
        endTime: '10:30',
        sortOrder: 0,
      },
      {
        id: 's2',
        eventId: 'e1',
        ownerId: 'u1',
        dayNumber: 1,
        date: '2026-10-10',
        title: 'Workshop',
        startTime: '10:00',
        endTime: '11:30',
        sortOrder: 1,
      },
      {
        id: 's3',
        eventId: 'e1',
        ownerId: 'u1',
        dayNumber: 2,
        date: '2026-10-11',
        title: 'Invalid Block',
        startTime: '15:00',
        endTime: '14:00',
        sortOrder: 2,
      },
    ];

    const res = validateSchedule(items);
    expect(res.valid).toBe(false);
    expect(res.overlaps).toHaveLength(1);
    expect(res.invalidTimes).toHaveLength(1);
  });

  it('sorts schedule items deterministically by day and start time', () => {
    const sorted = sortScheduleItems([
      { dayNumber: 2, startTime: '09:00', sortOrder: 1 },
      { dayNumber: 1, startTime: '13:30', sortOrder: 2 },
      { dayNumber: 1, startTime: '08:30', sortOrder: 3 },
    ]);
    expect(sorted[0].startTime).toBe('08:30');
    expect(sorted[1].startTime).toBe('13:30');
    expect(sorted[2].dayNumber).toBe(2);
  });

  it('adds days safely in UTC ISO format and formats currencies cleanly', () => {
    expect(addDaysIso('2026-10-31', 1)).toBe('2026-11-01');
    expect(formatCurrency(75000, 'INR')).toContain('75,000');
  });
});

describe('Demo Bundle Provenance & Multi-Agent Resilience', () => {
  it('labels demo walkthrough venues and catering honestly without fake confirmed bookings', () => {
    const demo = buildSampleWalkthroughBundle();
    expect(demo.event.name).toContain('Kochi');
    expect(demo.venues.every((v) => v.verificationStatus === 'demo_data')).toBe(true);
    expect(demo.catering.every((c) => c.verificationStatus === 'demo_data')).toBe(true);
    expect(demo.tasks.every((t) => t.assignee === 'Unassigned')).toBe(true);
    expect(validateSchedule(demo.scheduleItems).valid).toBe(true);
  });

  it('produces a valid deterministic plan bundle even when Gemini API key is unset', async () => {
    const origKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const event: EventRecord = {
        id: 'evt_test_1',
        ownerId: 'user_test_1',
        name: 'Student Robotics Workshop',
        eventType: 'Workshop',
        location: 'Kochi, Kerala',
        startDate: addDaysIso(new Date().toISOString().slice(0, 10), 45),
        endDate: addDaysIso(new Date().toISOString().slice(0, 10), 46),
        participantCount: 120,
        totalBudget: 60000,
        currency: 'INR',
        indoorOutdoor: 'indoor',
        status: 'planning',
      };

      const stages: string[] = [];
      const bundle = await runMultiAgentPlan(event, 1, (p) => stages.push(p.stage));

      expect(bundle.venues.length).toBeGreaterThan(0);
      expect(bundle.catering.length).toBeGreaterThan(0);
      expect(bundle.budgetItems.length).toBeGreaterThan(0);
      expect(bundle.scheduleItems.length).toBeGreaterThan(0);
      expect(validateSchedule(bundle.scheduleItems).valid).toBe(true);
      expect(bundle.weatherSnapshot.forecastAvailable).toBe(false);
      expect(bundle.weatherSnapshot.horizonNote).toContain('16-day');
      expect(bundle.agentRuns.length).toBeGreaterThanOrEqual(3);
      expect(stages.length).toBeGreaterThan(0);
    } finally {
      if (origKey !== undefined) process.env.GEMINI_API_KEY = origKey;
    }
  }, 15_000);

  it('handles direct assistant instructions deterministically without external AI wait', async () => {
    const event: EventRecord = {
      id: 'evt_fast_1',
      ownerId: 'user_fast_1',
      name: 'Annual Tech Symposium',
      eventType: 'Conference',
      location: 'Kochi, Kerala',
      startDate: '2026-11-10',
      endDate: '2026-11-11',
      participantCount: 150,
      totalBudget: 90000,
      currency: 'INR',
      indoorOutdoor: 'indoor',
      status: 'planned',
    };

    const started = Date.now();
    const res = await runAssistantTurn({
      event,
      message: 'Reduce the budget to 60000',
      history: [],
      budgetItems: [],
      scheduleItems: [],
      catering: [],
    });
    const elapsedMs = Date.now() - started;

    expect(elapsedMs).toBeLessThan(100);
    expect(res.requiresConfirmation).toBe(true);
    expect(res.mutations.eventPatch?.totalBudget).toBe(60000);
  });
});

describe('Event Registration Validation & Confirmation Email Template', () => {
  it('normalizes email addresses and validates registration fields', () => {
    expect(normalizeEmail('  Ananya.Nair@Example.COM  ')).toBe('ananya.nair@example.com');

    const badErrors = validateRegistrationInput({
      fullName: 'A',
      email: 'not-an-email',
      phone: '123',
      department: '',
    });
    expect(badErrors.fullName).toBeDefined();
    expect(badErrors.email).toBeDefined();
    expect(badErrors.phone).toBeDefined();

    const validErrors = validateRegistrationInput({
      fullName: 'Ananya Nair',
      email: 'ananya@example.com',
      phone: '+91 98765 43210',
      department: 'Computer Science',
    });
    expect(Object.keys(validErrors)).toHaveLength(0);
  });

  it('builds a complete, HTML-escaped confirmation email containing all required details', () => {
    const email = buildRegistrationConfirmationEmail({
      fullName: 'Rahul <script>alert(1)</script>',
      email: 'rahul@example.com',
      phone: '+91 9876543210',
      department: 'Robotics Club',
      registrationCode: 'EVT-9A4B2C1D',
      eventId: 'evt_123',
      eventName: 'Kochi Innovation Summit',
      eventDescription: 'Two-day AI & hardware sprint.',
      startDate: '2026-11-10',
      endDate: '2026-11-11',
      startTime: '09:00',
      endTime: '17:30',
      venue: 'CUSAT Main Auditorium, Kochi',
    });

    expect(email.subject).toContain('Kochi Innovation Summit');
    expect(email.subject).toContain('EVT-9A4B2C1D');
    expect(email.html).toContain('Hello Rahul &lt;script&gt;alert(1)&lt;/script&gt;,');
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('EVT-9A4B2C1D');
    expect(email.html).toContain('Two-day AI &amp; hardware sprint.');
    expect(email.html).toContain('2026-11-10 to 2026-11-11');
    expect(email.html).toContain('09:00 – 17:30');
    expect(email.html).toContain('CUSAT Main Auditorium, Kochi');
    expect(email.text).toContain('EVT-9A4B2C1D');
  });
});
