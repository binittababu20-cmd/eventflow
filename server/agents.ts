import { z } from 'zod';
import {
  addDaysIso,
  calculateBudget,
  parseTimeToMinutes,
  sortScheduleItems,
  suggestCostReductions,
  validateEventDates,
  validateSchedule,
} from '../shared/planningMath.ts';
import type {
  AgentRunRecord,
  AgentStageProgress,
  AssistantMessageRecord,
  AssistantProposalResponse,
  BudgetCategory,
  BudgetItemRecord,
  CateringRecord,
  EventRecord,
  PlanningResultBundle,
  ResearchSourceRecord,
  RiskItemRecord,
  ScheduleItemRecord,
  TaskCategory,
  TaskItemRecord,
  VenueRecord,
} from '../shared/types.ts';
import {
  CURATED_EQUIPMENT_CATALOG,
  convertInrEstimate,
} from './datasets.ts';
import {
  fetchWeatherForecast,
  getGeminiClient,
  getProviderStatus,
  searchCateringOptions,
  searchVenues,
  type WeatherForecastResult,
} from './researchTools.ts';

const BudgetItemDraftSchema = z.object({
  category: z.enum([
    'venue',
    'food',
    'equipment',
    'decoration',
    'transport',
    'marketing',
    'staff',
    'contingency',
    'other',
  ]),
  name: z.string().min(1).max(160),
  quantity: z.number().min(0),
  unitPrice: z.number().min(0),
  notes: z.string().max(400).optional(),
});

const ScheduleItemDraftSchema = z.object({
  dayNumber: z.number().int().min(1).max(60),
  title: z.string().min(1).max(160),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  category: z.string().max(50),
  notes: z.string().max(400).optional(),
});

const TaskDraftSchema = z.object({
  title: z.string().min(1).max(180),
  category: z.enum([
    'venue',
    'catering',
    'technical',
    'marketing',
    'registration',
    'logistics',
    'safety',
    'finance',
  ]),
  roleLabel: z.string().min(1).max(90),
  daysBeforeEvent: z.number().int().min(0).max(90),
  priority: z.enum(['high', 'medium', 'low']),
  notes: z.string().max(400).optional(),
});

const RiskDraftSchema = z.object({
  title: z.string().min(1).max(180),
  category: z.string().max(60),
  severity: z.enum(['high', 'medium', 'low']),
  likelihood: z.enum(['high', 'medium', 'low']),
  explanation: z.string().min(1).max(600),
  mitigation: z.string().min(1).max(600),
});

const ScheduleRevisionDraftSchema = z.object({
  items: z.array(ScheduleItemDraftSchema),
});

const UnifiedPlanDraftSchema = z.object({
  executiveSummary: z.string().min(10).max(3000),
  assumptions: z.array(z.string().max(300)).max(10),
  warnings: z.array(z.string().max(300)).max(10),
  missingInformation: z.array(z.string().max(300)).max(10),
  budgetItems: z.array(BudgetItemDraftSchema).min(3).max(12),
  scheduleItems: z.array(ScheduleItemDraftSchema).min(2).max(30),
  tasks: z.array(TaskDraftSchema).min(3).max(12),
  risks: z.array(RiskDraftSchema).min(2).max(8),
});

const AssistantDraftSchema = z.object({
  reply: z.string().min(1).max(3000),
  requiresConfirmation: z.boolean(),
  confirmationPrompt: z.string().max(400).optional(),
  changesSummary: z.string().max(800),
  mutations: z.object({
    eventPatch: z
      .object({
        totalBudget: z.number().min(0).optional(),
        participantCount: z.number().int().min(1).optional(),
        location: z.string().min(2).max(180).optional(),
        indoorOutdoor: z.enum(['indoor', 'outdoor', 'either']).optional(),
        foodRequirements: z.string().max(800).optional(),
      })
      .optional(),
    budgetItemsPatch: z
      .array(
        z.object({
          nameMatch: z.string().min(1),
          category: z
            .enum([
              'venue',
              'food',
              'equipment',
              'decoration',
              'transport',
              'marketing',
              'staff',
              'contingency',
              'other',
            ])
            .optional(),
          quantity: z.number().min(0).optional(),
          unitPrice: z.number().min(0).optional(),
          notes: z.string().max(300).optional(),
        })
      )
      .optional(),
    addRisk: z
      .object({
        title: z.string().min(1).max(180),
        category: z.string().max(60),
        severity: z.enum(['high', 'medium', 'low']),
        likelihood: z.enum(['high', 'medium', 'low']),
        explanation: z.string().min(1).max(600),
        mitigation: z.string().min(1).max(600),
      })
      .optional(),
    addTask: z
      .object({
        title: z.string().min(1).max(180),
        category: z.enum([
          'venue',
          'catering',
          'technical',
          'marketing',
          'registration',
          'logistics',
          'safety',
          'finance',
        ]),
        roleLabel: z.string().min(1).max(90),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        priority: z.enum(['high', 'medium', 'low']),
      })
      .optional(),
    scheduleShift: z
      .object({
        titleMatch: z.string().min(1),
        newStartTime: z.string().regex(/^\d{2}:\d{2}$/),
        newEndTime: z.string().regex(/^\d{2}:\d{2}$/),
      })
      .optional(),
    replaceCateringVegetarian: z.boolean().optional(),
    refreshVenuesForParticipants: z.number().int().min(1).optional(),
  }),
});

type GeminiFastModel = 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';

async function runStructuredJsonPrompt<T>(params: {
  model: GeminiFastModel;
  prompt: string;
  systemInstruction: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodSchema<T>;
  timeoutMs?: number;
}): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const ai = getGeminiClient();
  if (!ai) return { ok: false, error: 'GEMINI_API_KEY is not configured.' };

  const timeoutMs = params.timeoutMs ?? 12000;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const requestPromise = ai.interactions.create({
      model: params.model,
      input: params.prompt,
      system_instruction: params.systemInstruction,
      // gemini-3.5-flash-lite defaults to minimal thinking; gemini-4-hydrogen uses low thinking for speed
      ...(params.model === 'gemini-4-hydrogen'
        ? { generation_config: { thinking_level: 'low' as const } }
        : {}),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: params.jsonSchema,
      },
    });

    const interaction = await Promise.race([
      requestPromise.finally(() => {
        if (timer) clearTimeout(timer);
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Gemini timeout after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);

    const text = interaction.output_text?.trim();
    if (!text) return { ok: false, error: 'Empty response from Gemini.' };
    const parsed = JSON.parse(text);
    const validated = params.zodSchema.safeParse(parsed);
    if (validated.success) {
      return { ok: true, data: validated.data };
    }
    return { ok: false, error: 'Structured output validation failed.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gemini call failed' };
  }
}

function buildDeterministicBudgetDraft(
  event: EventRecord,
  days: number
): Array<z.infer<typeof BudgetItemDraftSchema>> {
  const budget = Math.max(0, event.totalBudget);
  const participants = Math.max(1, event.participantCount);
  const venueShare = Math.round(budget * 0.22);
  const foodShare = Math.round(budget * 0.42);
  const equipShare = Math.round(budget * 0.14);
  const decorShare = Math.round(budget * 0.06);
  const marketingShare = Math.round(budget * 0.06);
  const contingencyShare = Math.max(
    0,
    budget - venueShare - foodShare - equipShare - decorShare - marketingShare
  );

  const perDayVenue = days > 0 ? Math.round(venueShare / days) : venueShare;
  const perPaxFood = Math.max(1, Math.round(foodShare / participants));

  return [
    {
      category: 'venue',
      name: `${event.location} Venue Rental (${days} day${days > 1 ? 's' : ''})`,
      quantity: days,
      unitPrice: perDayVenue,
      notes: 'Indicative estimate — contact venue to confirm rental tariff.',
    },
    {
      category: 'food',
      name: `Participant Meals & Refreshments (${participants} pax)`,
      quantity: participants,
      unitPrice: perPaxFood,
      notes: 'Indicative estimate — verify final per-plate quote with caterer.',
    },
    {
      category: 'equipment',
      name: CURATED_EQUIPMENT_CATALOG[0].name,
      quantity: 1,
      unitPrice: Math.min(equipShare, convertInrEstimate(8000, event.currency)),
      notes: 'Estimate for audio/projection & power distribution.',
    },
    {
      category: 'decoration',
      name: 'Stage Signage, Banners & Registration Desk Materials',
      quantity: 1,
      unitPrice: decorShare,
      notes: 'Indicative estimate.',
    },
    {
      category: 'marketing',
      name: 'Outreach, Badges & Digital Assets',
      quantity: 1,
      unitPrice: marketingShare,
      notes: 'Indicative estimate.',
    },
    {
      category: 'contingency',
      name: 'Contingency Reserve (~10%)',
      quantity: 1,
      unitPrice: contingencyShare,
      notes: 'Buffer for unexpected logistics or headcount changes.',
    },
  ];
}

function buildDeterministicSchedule(
  event: EventRecord,
  days: number
): Array<Omit<ScheduleItemRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>> {
  const items: Array<
    Omit<ScheduleItemRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>
  > = [];
  let sortOrder = 1;
  const isHackathon = event.eventType.toLowerCase().includes('hack');

  for (let d = 1; d <= days; d++) {
    const date = addDaysIso(event.startDate, d - 1);
    if (d === 1) {
      items.push(
        {
          dayNumber: 1,
          date,
          title: 'Organiser Venue Setup, AV & Power Check',
          startTime: '07:45',
          endTime: '08:30',
          category: 'Setup',
          notes: 'Confirm stage sound, projector, seating layout, and power strips.',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: 1,
          date,
          title: 'Participant Check-in & Welcome Refreshments',
          startTime: '08:30',
          endTime: '09:30',
          category: 'Registration',
          notes: 'Issue badges and confirm dietary requirements.',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: 1,
          date,
          title: `Opening Address & ${event.eventType} Kickoff`,
          startTime: '09:30',
          endTime: '10:30',
          category: 'Session',
          notes: event.description?.slice(0, 180) || 'Welcome remarks and agenda briefing.',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: 1,
          date,
          title: isHackathon
            ? 'Build Sprint I & Mentor Check-ins'
            : 'Morning Keynote / Core Track Sessions',
          startTime: '10:30',
          endTime: '13:00',
          category: 'Core Activity',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: 1,
          date,
          title: 'Lunch Break',
          startTime: '13:00',
          endTime: '14:00',
          category: 'Meal',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: 1,
          date,
          title: isHackathon
            ? 'Build Sprint II & Evening Tea Break'
            : 'Afternoon Interactive Sessions & Tea Break',
          startTime: '14:00',
          endTime: '17:30',
          category: 'Core Activity',
          sortOrder: sortOrder++,
        }
      );
    } else if (d < days) {
      items.push(
        {
          dayNumber: d,
          date,
          title: `Day ${d} Morning Briefing & Breakfast`,
          startTime: '08:30',
          endTime: '09:30',
          category: 'Meal',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: d,
          date,
          title: `Day ${d} Core Programme Block`,
          startTime: '09:30',
          endTime: '13:00',
          category: 'Core Activity',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: d,
          date,
          title: 'Lunch Break',
          startTime: '13:00',
          endTime: '14:00',
          category: 'Meal',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: d,
          date,
          title: `Day ${d} Afternoon Workshop & Review`,
          startTime: '14:00',
          endTime: '17:30',
          category: 'Core Activity',
          sortOrder: sortOrder++,
        }
      );
    } else {
      items.push(
        {
          dayNumber: d,
          date,
          title: 'Final Morning Session & Preparation',
          startTime: '09:00',
          endTime: '12:30',
          category: 'Core Activity',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: d,
          date,
          title: 'Lunch Break',
          startTime: '12:30',
          endTime: '13:30',
          category: 'Meal',
          sortOrder: sortOrder++,
        },
        {
          dayNumber: d,
          date,
          title: isHackathon
            ? 'Finalist Demos, Jury Evaluation & Closing'
            : 'Closing Panel, Summary & Departure',
          startTime: '13:30',
          endTime: '16:30',
          category: 'Closing',
          sortOrder: sortOrder++,
        }
      );
    }
  }
  return items;
}

function buildFallbackTasks(event: EventRecord): Array<z.infer<typeof TaskDraftSchema>> {
  return [
    {
      title: `Confirm venue capacity (${event.participantCount} pax), rental tariff & dates`,
      category: 'venue',
      roleLabel: 'Venue Coordinator (Unassigned)',
      daysBeforeEvent: 14,
      priority: 'high',
    },
    {
      title: 'Collect formal catering quotes and verify allergen/dietary handling',
      category: 'catering',
      roleLabel: 'Hospitality Lead (Unassigned)',
      daysBeforeEvent: 10,
      priority: 'high',
    },
    {
      title: 'Audit AV, microphone, projector & power/Wi-Fi readiness',
      category: 'technical',
      roleLabel: 'Technical Lead (Unassigned)',
      daysBeforeEvent: 3,
      priority: 'high',
    },
    {
      title: 'Open participant registration & capture dietary preferences',
      category: 'registration',
      roleLabel: 'Registration Coordinator (Unassigned)',
      daysBeforeEvent: 12,
      priority: 'medium',
    },
    {
      title: 'Prepare emergency first-aid kit, safety exits & contingency checklist',
      category: 'safety',
      roleLabel: 'Safety Officer (Unassigned)',
      daysBeforeEvent: 2,
      priority: 'medium',
    },
    {
      title: 'Lock final budget ledger & vendor advance payment schedule',
      category: 'finance',
      roleLabel: 'Finance Lead (Unassigned)',
      daysBeforeEvent: 7,
      priority: 'high',
    },
  ];
}

function buildFallbackRisks(
  event: EventRecord,
  weatherResult: WeatherForecastResult
): Array<z.infer<typeof RiskDraftSchema>> {
  return [
    {
      title: 'Unconfirmed Venue Capacity & Power Infrastructure',
      category: 'Venue',
      severity: 'high',
      likelihood: 'medium',
      explanation: `Venue records do not yet confirm seating or electrical capacity for ${event.participantCount} attendees.`,
      mitigation:
        'Request written confirmation of hall capacity, backup generator, and AV inclusion before paying deposit.',
    },
    {
      title: 'Food Allergies & Headcount Variance',
      category: 'Catering',
      severity: 'medium',
      likelihood: 'medium',
      explanation:
        'Uncollected dietary restrictions or sudden attendee fluctuations can cause food shortages or allergen incidents.',
      mitigation:
        'Collect dietary declarations in registration and freeze final catering headcount 48 hours prior.',
    },
    {
      title: event.indoorOutdoor === 'outdoor' ? 'Outdoor Weather Disruption' : 'Weather & Transit Delays',
      category: 'Weather',
      severity: event.indoorOutdoor === 'outdoor' ? 'high' : 'low',
      likelihood: 'medium',
      explanation: weatherResult.weatherRiskSignals[0] || weatherResult.horizonNote,
      mitigation:
        event.indoorOutdoor === 'outdoor'
          ? 'Reserve an indoor fallback hall or waterproof marquee and review Open-Meteo 5 days prior.'
          : 'Send transit and parking instructions early if heavy rain occurs on arrival morning.',
    },
  ];
}

const UNIFIED_PLAN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    executiveSummary: { type: 'string' },
    assumptions: { type: 'array', items: { type: 'string' } },
    warnings: { type: 'array', items: { type: 'string' } },
    missingInformation: { type: 'array', items: { type: 'string' } },
    budgetItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['venue', 'food', 'equipment', 'decoration', 'transport', 'marketing', 'staff', 'contingency', 'other'],
          },
          name: { type: 'string' },
          quantity: { type: 'number' },
          unitPrice: { type: 'number' },
          notes: { type: 'string' },
        },
        required: ['category', 'name', 'quantity', 'unitPrice'],
      },
    },
    scheduleItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dayNumber: { type: 'integer' },
          title: { type: 'string' },
          startTime: { type: 'string' },
          endTime: { type: 'string' },
          category: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['dayNumber', 'title', 'startTime', 'endTime', 'category'],
      },
    },
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          category: {
            type: 'string',
            enum: ['venue', 'catering', 'technical', 'marketing', 'registration', 'logistics', 'safety', 'finance'],
          },
          roleLabel: { type: 'string' },
          daysBeforeEvent: { type: 'integer' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
          notes: { type: 'string' },
        },
        required: ['title', 'category', 'roleLabel', 'daysBeforeEvent', 'priority'],
      },
    },
    risks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          category: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          likelihood: { type: 'string', enum: ['high', 'medium', 'low'] },
          explanation: { type: 'string' },
          mitigation: { type: 'string' },
        },
        required: ['title', 'category', 'severity', 'likelihood', 'explanation', 'mitigation'],
      },
    },
  },
  required: [
    'executiveSummary',
    'assumptions',
    'warnings',
    'missingInformation',
    'budgetItems',
    'scheduleItems',
    'tasks',
    'risks',
  ],
};

export async function runMultiAgentPlan(
  event: EventRecord,
  planVersion: number,
  emitProgress?: (progress: AgentStageProgress) => void
): Promise<PlanningResultBundle> {
  const send = (
    stage: string,
    agentName: string,
    status: AgentStageProgress['status'],
    detail: string
  ) => {
    emitProgress?.({
      stage,
      agentName,
      status,
      detail,
      timestamp: new Date().toISOString(),
    });
  };

  const agentRuns: Array<Omit<AgentRunRecord, 'createdAt' | 'updatedAt'>> = [];
  const allSources: Array<Omit<ResearchSourceRecord, 'createdAt' | 'updatedAt'>> = [];
  const dateCheck = validateEventDates(event.startDate, event.endDate);
  const days = dateCheck.valid ? dateCheck.days : 1;
  const providerStatus = getProviderStatus();
  const baseTs = Date.now();

  // Stage 1: Parallel Research (Venues + Open-Meteo Weather + Synchronous Catering Catalog)
  const researchStart = Date.now();
  send(
    'research',
    'Research & Weather',
    'running',
    `Fetching venues, Open-Meteo forecast, and catering options for ${event.location}...`
  );

  const [venueResearch, weatherResult] = await Promise.all([
    searchVenues({
      location: event.location,
      eventType: event.eventType,
      venueRequirements: event.venueRequirements,
      indoorOutdoor: event.indoorOutdoor,
      participantCount: event.participantCount,
      radiusKm: event.searchRadiusKm,
    }),
    fetchWeatherForecast(event.location, event.startDate, event.endDate),
  ]);

  const catResult = searchCateringOptions({
    location: event.location,
    foodRequirements: event.foodRequirements,
    dietaryNotes: event.dietaryNotes,
    participantCount: event.participantCount,
    currency: event.currency,
  });

  const venues: Array<Omit<VenueRecord, 'createdAt' | 'updatedAt'>> = venueResearch.venues.map(
    (v, idx) => ({
      id: `ven_${baseTs}_${idx}`,
      eventId: event.id,
      ownerId: event.ownerId,
      name: v.name,
      venueType: v.venueType,
      address: v.address,
      distanceLabel: v.distanceLabel,
      capacityLabel: v.capacityLabel,
      estimatedRentalNote: v.estimatedRentalNote,
      availabilityNote: v.availabilityNote,
      suitabilityReason: v.suitabilityReason,
      contactNote: v.contactNote,
      ratingLabel: v.ratingLabel,
      imageUrl: v.imageUrl,
      imageLabel: v.imageLabel,
      sourceName: v.sourceName,
      sourceUrl: v.sourceUrl,
      verificationStatus: v.verificationStatus,
      retrievedAt: v.retrievedAt,
      isShortlisted: idx === 0,
    })
  );

  const catering: Array<Omit<CateringRecord, 'createdAt' | 'updatedAt'>> = catResult.catering.map(
    (c, idx) => ({
      id: `cat_${baseTs}_${idx}`,
      eventId: event.id,
      ownerId: event.ownerId,
      providerName: c.providerName,
      packageName: c.packageName,
      mealType: c.mealType,
      dietaryTags: c.dietaryTags,
      perPersonEstimate: c.perPersonEstimate,
      participantCount: c.participantCount,
      menuSummary: c.menuSummary,
      allergenNote: c.allergenNote,
      imageUrl: c.imageUrl,
      imageLabel: c.imageLabel,
      sourceName: c.sourceName,
      sourceUrl: c.sourceUrl,
      verificationStatus: c.verificationStatus,
      retrievedAt: c.retrievedAt,
      isSelected: idx < 2,
    })
  );

  const weatherSnapshot = {
    id: 'weather_latest',
    eventId: event.id,
    ownerId: event.ownerId,
    location: weatherResult.location,
    forecastAvailable: weatherResult.forecastAvailable,
    horizonNote: weatherResult.horizonNote,
    dailySummary: weatherResult.dailySummary,
    sourceName: weatherResult.sourceName,
    sourceUrl: weatherResult.sourceUrl,
    retrievedAt: weatherResult.retrievedAt,
  };

  venueResearch.sources.forEach((s, i) => {
    allSources.push({ id: `src_ven_${baseTs}_${i}`, eventId: event.id, ownerId: event.ownerId, ...s });
  });
  allSources.push({
    id: `src_wx_${baseTs}`,
    eventId: event.id,
    ownerId: event.ownerId,
    sourceName: weatherResult.sourceName,
    sourceType: 'weather_api',
    sourceUrl: weatherResult.sourceUrl,
    summary: weatherResult.horizonNote,
    verificationStatus: 'api_sourced',
    retrievedAt: weatherResult.retrievedAt,
  });
  catResult.sources.forEach((s, i) => {
    allSources.push({ id: `src_cat_${baseTs}_${i}`, eventId: event.id, ownerId: event.ownerId, ...s });
  });

  agentRuns.push({
    id: `run_research_${baseTs}`,
    eventId: event.id,
    ownerId: event.ownerId,
    agentName: 'Parallel Research & Weather',
    status: venueResearch.warnings.length > 0 ? 'partial' : 'completed',
    summary: `Retrieved ${venues.length} venues, ${catering.length} catering options, and Open-Meteo status in parallel.`,
    toolsInvoked: ['search_venues', 'get_weather_forecast', 'search_catering'],
    warnings: [...venueResearch.warnings, ...weatherResult.weatherRiskSignals],
    durationMs: Date.now() - researchStart,
    version: planVersion,
    startedAt: new Date(researchStart).toISOString(),
    completedAt: new Date().toISOString(),
  });
  send(
    'research',
    'Research & Weather',
    'completed',
    `Found ${venues.length} venues, ${catering.length} catering packages, and weather status.`
  );

  // Stage 2: Single Unified Planning Agent (replaces 5 slow sequential LLM calls!)
  const planStart = Date.now();
  send(
    'planning',
    'Planning Agent',
    'running',
    'Generating budget, non-overlapping schedule, tasks, risks, and summary in one pass...'
  );

  const unifiedPrompt =
    `Event: ${event.name} (${event.eventType}) | ${event.location} | ${event.startDate} to ${event.endDate} (${days}d, ${event.startTime || '08:30'}-${event.endTime || '17:30'})\n` +
    `Scale: ${event.participantCount} pax | Setting: ${event.indoorOutdoor} | Budget: ${event.totalBudget} ${event.currency}\n` +
    `Needs: Food=${event.foodRequirements || 'Standard'}; Equip=${event.equipmentNeeds || 'AV/Projector'}; Notes=${event.description || event.organiserNotes || 'None'}\n` +
    `Venues: ${venues.slice(0, 3).map((v) => `${v.name} [${v.verificationStatus}]`).join(', ')}\n` +
    `Weather: ${weatherResult.horizonNote} ${weatherResult.weatherRiskSignals.join(' ')}\n\n` +
    `Generate a complete, conservative plan:\n` +
    `- budgetItems: 6-8 realistic estimates totalling <= ${event.totalBudget} ${event.currency} (include ~10% contingency).\n` +
    `- scheduleItems: chronological 24h HH:MM sessions across ${days} day(s), ZERO overlapping times on the same day.\n` +
    `- tasks: 6-8 pre-event tasks with role labels ending in "(Unassigned)" (no person names).\n` +
    `- risks: 3-5 realistic risks grounded strictly in the weather status & budget above.\n` +
    `- executiveSummary, assumptions, warnings, missingInformation: honest, concise, never claim bookings or fixed tariffs are confirmed.`;

  const aiPlan = await runStructuredJsonPrompt({
    model: 'gemini-4-hydrogen',
    prompt: unifiedPrompt,
    systemInstruction:
      'You are the single unified EventFlow Planning Agent. Output concise, accurate, verified event planning JSON. Never invent person names, confirmed prices, or weather forecasts beyond provided data.',
    jsonSchema: UNIFIED_PLAN_JSON_SCHEMA,
    zodSchema: UnifiedPlanDraftSchema,
    timeoutMs: 15000,
  });

  agentRuns.push({
    id: `run_unified_ai_${baseTs}`,
    eventId: event.id,
    ownerId: event.ownerId,
    agentName: 'Unified Planning Agent',
    status: aiPlan.ok ? 'completed' : 'partial',
    summary: aiPlan.ok
      ? 'Generated consolidated budget, schedule, tasks, risks, and summary in a single AI pass.'
      : `Used fast deterministic planner (${aiPlan.error}).`,
    toolsInvoked: ['unified_planning_agent'],
    warnings: aiPlan.ok ? [] : [aiPlan.error],
    durationMs: Date.now() - planStart,
    version: planVersion,
    startedAt: new Date(planStart).toISOString(),
    completedAt: new Date().toISOString(),
  });
  send(
    'planning',
    'Planning Agent',
    'completed',
    aiPlan.ok ? 'Single-pass AI plan generated.' : 'Generated deterministic baseline plan.'
  );

  // Stage 3: Deterministic Backend Verification (Zero Accuracy Compromise)
  const verifyStart = Date.now();
  send('verify', 'Verification & Totals', 'running', 'Verifying budget math and schedule overlaps...');

  const rawBudgetDraft = aiPlan.ok
    ? aiPlan.data.budgetItems
    : buildDeterministicBudgetDraft(event, days);

  const budgetItems: Array<Omit<BudgetItemRecord, 'createdAt' | 'updatedAt'>> = rawBudgetDraft.map(
    (item, idx) => ({
      id: `bud_${baseTs}_${idx}`,
      eventId: event.id,
      ownerId: event.ownerId,
      category: item.category as BudgetCategory,
      name: item.name,
      quantity: Math.max(0, Number(item.quantity)),
      unitPrice: Math.max(0, Number(item.unitPrice)),
      isConfirmed: false,
      estimateLabel: 'AI estimate',
      notes: item.notes || 'Indicative estimate — replace with confirmed vendor quotation.',
    })
  );

  let budgetCalc = calculateBudget(budgetItems, event.totalBudget);
  const budgetWarnings: string[] = [];
  if (budgetCalc.isOverBudget && event.totalBudget > 0) {
    const reductions = suggestCostReductions(budgetItems, event.totalBudget);
    for (const r of reductions) {
      const target = budgetItems.find((b) => b.id === r.itemId);
      if (target) {
        target.unitPrice = r.suggestedUnitPrice;
        target.notes = `${target.notes ? `${target.notes} ` : ''}(Adjusted to fit target budget ceiling.)`;
      }
    }
    budgetCalc = calculateBudget(budgetItems, event.totalBudget);
    if (budgetCalc.isOverBudget) {
      budgetWarnings.push(
        `Estimated total (${budgetCalc.grandTotal} ${event.currency}) exceeds target budget (${event.totalBudget} ${event.currency}) by ${budgetCalc.overBudgetBy} ${event.currency}.`
      );
    } else {
      budgetWarnings.push(
        'Automatically scaled unconfirmed estimates to stay within your target budget limit.'
      );
    }
  }

  let rawScheduleItems: Array<
    Omit<ScheduleItemRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>
  > = aiPlan.ok
    ? aiPlan.data.scheduleItems.map((item, idx) => {
        const dayNum = Math.min(days, Math.max(1, item.dayNumber));
        return {
          dayNumber: dayNum,
          date: addDaysIso(event.startDate, dayNum - 1),
          title: item.title,
          startTime: item.startTime,
          endTime: item.endTime,
          category: item.category,
          notes: item.notes,
          sortOrder: idx + 1,
        };
      })
    : buildDeterministicSchedule(event, days);

  const scheduleWarnings: string[] = [];
  if (!validateSchedule(rawScheduleItems).valid) {
    rawScheduleItems = buildDeterministicSchedule(event, days);
    scheduleWarnings.push('Normalized schedule to guarantee zero overlapping session times.');
  }

  const scheduleItems: Array<Omit<ScheduleItemRecord, 'createdAt' | 'updatedAt'>> =
    sortScheduleItems(rawScheduleItems).map((s, idx) => ({
      ...s,
      id: `sch_${baseTs}_${idx}`,
      eventId: event.id,
      ownerId: event.ownerId,
      sortOrder: idx + 1,
    }));

  const chosenTasks = aiPlan.ok ? aiPlan.data.tasks : buildFallbackTasks(event);
  const tasks: Array<Omit<TaskItemRecord, 'createdAt' | 'updatedAt'>> = chosenTasks.map((t, idx) => ({
    id: `tsk_${baseTs}_${idx}`,
    eventId: event.id,
    ownerId: event.ownerId,
    title: t.title,
    category: t.category as TaskCategory,
    roleLabel: t.roleLabel,
    assignee: 'Unassigned',
    dueDate: addDaysIso(event.startDate, -Math.max(0, t.daysBeforeEvent)),
    priority: t.priority,
    status: 'pending',
    notes: t.notes,
  }));

  const chosenRisks = aiPlan.ok ? aiPlan.data.risks : buildFallbackRisks(event, weatherResult);
  const risks: Array<Omit<RiskItemRecord, 'createdAt' | 'updatedAt'>> = chosenRisks.map((r, idx) => ({
    id: `rsk_${baseTs}_${idx}`,
    eventId: event.id,
    ownerId: event.ownerId,
    title: r.title,
    category: r.category,
    severity: r.severity,
    likelihood: r.likelihood,
    explanation: r.explanation,
    mitigation: r.mitigation,
    status: 'open',
  }));

  const generatedAt = new Date().toISOString();
  const plan = {
    id: `plan_v${planVersion}`,
    eventId: event.id,
    ownerId: event.ownerId,
    executiveSummary: aiPlan.ok
      ? aiPlan.data.executiveSummary
      : `Coordinated ${days}-day plan for ${event.name} (${event.participantCount} participants in ${event.location}) with ${venues.length} candidate venues, ${catering.length} catering options, ${budgetItems.length} budget estimates totalling ${budgetCalc.grandTotal} ${event.currency}, ${scheduleItems.length} validated sessions, and ${tasks.length} tasks.`,
    assumptions: aiPlan.ok
      ? aiPlan.data.assumptions
      : [
          'All financial line items are indicative AI or catalog estimates until replaced by vendor quotations.',
          'Venue capacities and availability are unverified until confirmed directly with venue management.',
        ],
    warnings: Array.from(
      new Set([
        ...venueResearch.warnings,
        ...budgetWarnings,
        ...scheduleWarnings,
        ...(aiPlan.ok ? aiPlan.data.warnings : []),
      ])
    ).slice(0, 12),
    missingInformation: aiPlan.ok
      ? aiPlan.data.missingInformation
      : [
          'Confirmed venue seating capacity, rental quotation, and date availability.',
          'Written caterer menu pricing and participant allergen declarations.',
        ],
    planVersion,
    generatedAt,
  };

  agentRuns.push({
    id: `run_verify_${baseTs}`,
    eventId: event.id,
    ownerId: event.ownerId,
    agentName: 'Deterministic Verification',
    status: 'completed',
    summary: `Verified ${budgetItems.length} budget items (${budgetCalc.grandTotal} ${event.currency}) and ${scheduleItems.length} non-overlapping sessions.`,
    toolsInvoked: ['calculate_budget', 'suggest_cost_reductions', 'validate_schedule'],
    warnings: [...budgetWarnings, ...scheduleWarnings],
    durationMs: Date.now() - verifyStart,
    version: planVersion,
    startedAt: new Date(verifyStart).toISOString(),
    completedAt: generatedAt,
  });

  send('verify', 'Verification & Totals', 'completed', 'Consolidated event plan verified and ready.');

  return {
    plan,
    venues,
    catering,
    budgetItems,
    scheduleItems,
    tasks,
    risks,
    researchSources: allSources,
    weatherSnapshot,
    agentRuns,
    providerStatus,
  };
}

export async function runScheduleRevisionAgent(params: {
  event: EventRecord;
  currentSchedule: ScheduleItemRecord[];
  instruction: string;
}): Promise<{
  items: Array<Omit<ScheduleItemRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>>;
  notes: string;
}> {
  const dateCheck = validateEventDates(params.event.startDate, params.event.endDate);
  const days = dateCheck.valid ? dateCheck.days : 1;

  const scheduleSchema = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            dayNumber: { type: 'integer' },
            title: { type: 'string' },
            startTime: { type: 'string' },
            endTime: { type: 'string' },
            category: { type: 'string' },
            notes: { type: 'string' },
          },
          required: ['dayNumber', 'title', 'startTime', 'endTime', 'category'],
        },
      },
    },
    required: ['items'],
  };

  const prompt =
    `Revise this ${days}-day schedule for "${params.event.name}" per instruction: "${params.instruction}"\n` +
    `Schedule: ${JSON.stringify(
      params.currentSchedule.map((s) => ({
        dayNumber: s.dayNumber,
        title: s.title,
        startTime: s.startTime,
        endTime: s.endTime,
        category: s.category,
      }))
    )}\n` +
    `Return valid 24h HH:MM times with zero overlaps on any day.`;

  const res = await runStructuredJsonPrompt({
    model: 'gemini-3.5-flash-lite',
    prompt,
    systemInstruction: 'EventFlow Schedule Agent. Return non-overlapping 24h HH:MM sessions.',
    jsonSchema: scheduleSchema,
    zodSchema: ScheduleRevisionDraftSchema,
    timeoutMs: 9000,
  });

  if (res.ok && res.data.items.length > 0) {
    const mapped = res.data.items.map((item, idx) => {
      const dayNumber = Math.min(days, Math.max(1, item.dayNumber));
      return {
        dayNumber,
        date: addDaysIso(params.event.startDate, dayNumber - 1),
        title: item.title,
        startTime: item.startTime,
        endTime: item.endTime,
        category: item.category,
        notes: item.notes,
        sortOrder: idx + 1,
      };
    });
    const validation = validateSchedule(mapped);
    if (validation.valid) {
      return { items: sortScheduleItems(mapped), notes: 'Revised schedule validated with zero overlaps.' };
    }
    return {
      items: sortScheduleItems(mapped),
      notes: `Revised schedule contains potential overlaps: ${validation.overlaps.map((o) => o.message).join(' ')}`,
    };
  }

  return {
    items: params.currentSchedule.map(
      ({ dayNumber, date, title, startTime, endTime, category, notes, sortOrder }) => ({
        dayNumber,
        date,
        title,
        startTime,
        endTime,
        category,
        notes,
        sortOrder,
      })
    ),
    notes: 'Unable to apply schedule revision right now; kept existing schedule intact.',
  };
}

function tryFastDeterministicAssistant(params: {
  event: EventRecord;
  message: string;
  scheduleItems: ScheduleItemRecord[];
}): AssistantProposalResponse | null {
  const trimmed = params.message.trim();
  const lower = trimmed.toLowerCase();

  // Simple direct budget cap updates (no LLM round-trip needed)
  const budgetMatch = /^(?:please\s+)?(?:reduce|set|change|update|cap)\s+(?:the\s+)?(?:total\s+)?budget\s+(?:to\s+)?(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)?\s*([\d,]{3,})(?:\s|$|\.)/i.exec(
    trimmed
  );
  if (budgetMatch) {
    const newBudget = Number(budgetMatch[1].replace(/,/g, ''));
    if (Number.isFinite(newBudget) && newBudget >= 0) {
      return {
        reply: `Ready to update the target budget from ${params.event.totalBudget} to ${newBudget} ${params.event.currency}.`,
        requiresConfirmation: true,
        confirmationPrompt: `Confirm updating total budget from ${params.event.totalBudget} to ${newBudget} ${params.event.currency}?`,
        changesSummary: `Target budget -> ${newBudget} ${params.event.currency}`,
        mutations: {
          eventPatch: { totalBudget: newBudget },
        },
      };
    }
  }

  // Simple participant count updates
  const paxMatch = /(?:for|to|update\s+(?:attendees|participants)\s+to)\s+(\d{2,5})\s*(?:people|participants|attendees|pax)\b/i.exec(
    trimmed
  );
  if (paxMatch && lower.includes('venue')) {
    const pax = Number(paxMatch[1]);
    return {
      reply: `Ready to update participant count to ${pax} and refresh venue options.`,
      requiresConfirmation: true,
      confirmationPrompt: `Confirm updating participant count to ${pax} and refreshing venues?`,
      changesSummary: `Participant count -> ${pax}`,
      mutations: {
        eventPatch: { participantCount: pax },
        refreshVenuesForParticipants: pax,
      },
    };
  }

  // Direct vegetarian catering swap
  if (
    (lower.includes('replace') || lower.includes('switch') || lower.includes('change')) &&
    (lower.includes('vegetarian') || lower.includes('veg '))
  ) {
    return {
      reply:
        'Switched primary catering recommendation to the Pure Vegetarian Conference Lunch Buffet from the catalog.',
      requiresConfirmation: false,
      changesSummary: 'Selected vegetarian catering package',
      mutations: {
        replaceCateringVegetarian: true,
        eventPatch: { foodRequirements: 'Vegetarian catering required' },
      },
    };
  }

  // Direct rain contingency plan
  if (
    (lower.includes('rain') || lower.includes('weather')) &&
    (lower.includes('backup') || lower.includes('plan') || lower.includes('risk') || lower.includes('add'))
  ) {
    return {
      reply: 'Prepared a rain contingency risk entry and an operational backup task for your plan.',
      requiresConfirmation: false,
      changesSummary: 'Added rain contingency risk & backup hall task',
      mutations: {
        addRisk: {
          title: 'Rain & Severe Weather Contingency',
          category: 'Weather',
          severity: 'high',
          likelihood: 'medium',
          explanation:
            'Heavy rainfall could disrupt registration queues, power cables, or outdoor sessions.',
          mitigation:
            'Prepare indoor overflow hall/canopy, waterproof cable covers, and monitor Open-Meteo 48h prior.',
        },
        addTask: {
          title: 'Confirm indoor rain-backup space & covered walkway access with venue',
          category: 'safety',
          roleLabel: 'Venue Coordinator (Unassigned)',
          dueDate: addDaysIso(params.event.startDate, -5),
          priority: 'high',
        },
      },
    };
  }

  // Direct simple schedule move (e.g. "Move the keynote session to 14:00")
  const shiftMatch = /^(?:move|reschedule|shift)\s+(?:the\s+)?(.+?)\s+(?:session\s+)?to\s+(\d{1,2}:\d{2})\b/i.exec(
    trimmed
  );
  if (shiftMatch && params.scheduleItems.length > 0) {
    const query = shiftMatch[1].trim().toLowerCase();
    const startRaw = shiftMatch[2].padStart(5, '0');
    const startMins = parseTimeToMinutes(startRaw);
    const target = params.scheduleItems.find((s) => s.title.toLowerCase().includes(query));
    if (target && startMins !== null) {
      const oldStart = parseTimeToMinutes(target.startTime) ?? 540;
      const oldEnd = parseTimeToMinutes(target.endTime) ?? 600;
      const duration = Math.max(30, oldEnd - oldStart);
      const endMins = Math.min(23 * 60 + 55, startMins + duration);
      const newEndTime = `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`;
      return {
        reply: `Proposed shifting "${target.title}" from ${target.startTime}–${target.endTime} to ${startRaw}–${newEndTime}.`,
        requiresConfirmation: true,
        confirmationPrompt: `Confirm moving "${target.title}" to ${startRaw}–${newEndTime}?`,
        changesSummary: `Reschedule "${target.title}" -> ${startRaw}-${newEndTime}`,
        mutations: {
          scheduleShift: {
            titleMatch: target.title,
            newStartTime: startRaw,
            newEndTime,
          },
        },
      };
    }
  }

  return null;
}

export async function runAssistantTurn(params: {
  event: EventRecord;
  message: string;
  history: AssistantMessageRecord[];
  budgetItems: BudgetItemRecord[];
  scheduleItems: ScheduleItemRecord[];
  catering: CateringRecord[];
}): Promise<AssistantProposalResponse> {
  // Fast path (<5ms) for unambiguous direct instructions
  const fastMatch = tryFastDeterministicAssistant({
    event: params.event,
    message: params.message,
    scheduleItems: params.scheduleItems,
  });
  if (fastMatch) {
    return fastMatch;
  }

  const budgetSummary = calculateBudget(params.budgetItems, params.event.totalBudget);

  const schema = {
    type: 'object',
    properties: {
      reply: { type: 'string' },
      requiresConfirmation: { type: 'boolean' },
      confirmationPrompt: { type: 'string' },
      changesSummary: { type: 'string' },
      mutations: {
        type: 'object',
        properties: {
          eventPatch: {
            type: 'object',
            properties: {
              totalBudget: { type: 'number' },
              participantCount: { type: 'integer' },
              location: { type: 'string' },
              indoorOutdoor: { type: 'string', enum: ['indoor', 'outdoor', 'either'] },
              foodRequirements: { type: 'string' },
            },
          },
          budgetItemsPatch: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                nameMatch: { type: 'string' },
                category: {
                  type: 'string',
                  enum: ['venue', 'food', 'equipment', 'decoration', 'transport', 'marketing', 'staff', 'contingency', 'other'],
                },
                quantity: { type: 'number' },
                unitPrice: { type: 'number' },
                notes: { type: 'string' },
              },
              required: ['nameMatch'],
            },
          },
          addRisk: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: { type: 'string' },
              severity: { type: 'string', enum: ['high', 'medium', 'low'] },
              likelihood: { type: 'string', enum: ['high', 'medium', 'low'] },
              explanation: { type: 'string' },
              mitigation: { type: 'string' },
            },
            required: ['title', 'category', 'severity', 'likelihood', 'explanation', 'mitigation'],
          },
          addTask: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: {
                type: 'string',
                enum: ['venue', 'catering', 'technical', 'marketing', 'registration', 'logistics', 'safety', 'finance'],
              },
              roleLabel: { type: 'string' },
              dueDate: { type: 'string' },
              priority: { type: 'string', enum: ['high', 'medium', 'low'] },
            },
            required: ['title', 'category', 'roleLabel', 'dueDate', 'priority'],
          },
          scheduleShift: {
            type: 'object',
            properties: {
              titleMatch: { type: 'string' },
              newStartTime: { type: 'string' },
              newEndTime: { type: 'string' },
            },
            required: ['titleMatch', 'newStartTime', 'newEndTime'],
          },
          replaceCateringVegetarian: { type: 'boolean' },
          refreshVenuesForParticipants: { type: 'integer' },
        },
      },
    },
    required: ['reply', 'requiresConfirmation', 'changesSummary', 'mutations'],
  };

  // Compact context payload to minimize input tokens and latency
  const prompt =
    `Event: ${params.event.name} (${params.event.eventType}), ${params.event.location}, ${params.event.startDate}-${params.event.endDate}, ` +
    `${params.event.participantCount} pax, target ${params.event.totalBudget} ${params.event.currency} (allocated ${budgetSummary.grandTotal}).\n` +
    `Budget: ${params.budgetItems.map((b) => `${b.name}:${b.quantity}x${b.unitPrice}`).join('; ')}\n` +
    `Schedule: ${params.scheduleItems.map((s) => `D${s.dayNumber} ${s.startTime}-${s.endTime} ${s.title}`).join('; ')}\n` +
    `History: ${params.history
      .slice(-4)
      .map((h) => `${h.role}: ${h.content.slice(0, 140)}`)
      .join(' | ')}\n` +
    `Instruction: "${params.message}"\n` +
    `Keep reply concise (1-3 sentences). Set requiresConfirmation=true for budget, headcount, or schedule changes.`;

  const aiRes = await runStructuredJsonPrompt({
    model: 'gemini-3.5-flash-lite',
    prompt,
    systemInstruction:
      'EventFlow Assistant. Be concise and direct. Translate instructions into structured plan updates or answer questions accurately without claiming unsaved changes are saved.',
    jsonSchema: schema,
    zodSchema: AssistantDraftSchema,
    timeoutMs: 9000,
  });

  if (aiRes.ok) {
    return aiRes.data;
  }

  return {
    reply:
      'I could not reach Gemini right now. Try quick commands like "Reduce the budget to 60000", "Find venues for 200 people", "Replace lunch with a vegetarian option", or "Add a backup plan in case of rain".',
    requiresConfirmation: false,
    changesSummary: 'No plan changes proposed.',
    mutations: {},
  };
}
