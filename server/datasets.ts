import type { CurrencyCode, PlanningResultBundle } from '../shared/types.ts';

export const EDITORIAL_IMAGES = {
  hackathon: '/src/assets/images/event_hackathon_1797484107082.jpg',
  conference: '/src/assets/images/event_conference_1797484108249.jpg',
  venueHall: '/src/assets/images/venue_convention_hall_1797484108384.jpg',
  cateringVegBuffet: '/src/assets/images/catering_vegetarian_buffet_1797484108341.jpg',
  cateringSnacks: '/src/assets/images/catering_snacks_coffee_1797484107546.jpg',
} as const;

export interface CuratedCateringItem {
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
  regionHint: string;
}

export const CURATED_CATERING_CATALOG: CuratedCateringItem[] = [
  {
    id: 'cat_veg_south_lunch',
    providerName: 'EventFlow Curated — Regional Vegetarian Kitchen (Demo)',
    packageName: 'Vegetarian Conference & Hackathon Lunch Buffet',
    mealType: 'Lunch',
    dietaryTags: ['Vegetarian', 'Nut-free option'],
    perPersonEstimateInr: 185,
    menuSummary:
      'Steamed rice or jeera pulao, seasonal vegetable kurma, sambar, chapati, cabbage thoran, curd, pickle, and payasam/dessert.',
    allergenNote: 'Confirm dairy (ghee/curd), gluten (chapati), and mustard/sesame allergens directly with caterer.',
    imageUrl: EDITORIAL_IMAGES.cateringVegBuffet,
    imageLabel: 'Illustrative vegetarian buffet photography (EventFlow Demo Catalog)',
    regionHint: 'South India / Kochi / Bengaluru / Chennai',
  },
  {
    id: 'cat_hackathon_fuel',
    providerName: 'EventFlow Curated — Campus Event Hospitality (Demo)',
    packageName: 'Hackathon Continuous Tea, Coffee & Evening Snacks',
    mealType: 'Snacks & Refreshments',
    dietaryTags: ['Vegetarian', 'Eggless'],
    perPersonEstimateInr: 95,
    menuSummary:
      'Filter coffee and masala chai stations, veg puffs/samosas, banana chips, sandwich quarters, and packaged drinking water dispensers.',
    allergenNote: 'Confirm wheat/gluten and soy oil usage; request separate vegan/gluten-free snack boxes if needed.',
    imageUrl: EDITORIAL_IMAGES.cateringSnacks,
    imageLabel: 'Illustrative tea and snack table photography (EventFlow Demo Catalog)',
    regionHint: 'Pan-India Campus & Workshop Standard',
  },
  {
    id: 'cat_mixed_corporate',
    providerName: 'EventFlow Curated — Executive Banquet Package (Demo)',
    packageName: 'Standard Veg + Non-Veg Buffet Lunch',
    mealType: 'Lunch',
    dietaryTags: ['Vegetarian', 'Non-Vegetarian'],
    perPersonEstimateInr: 265,
    menuSummary:
      'Separate vegetarian and chicken/fish buffet counters: pulao, paneer masala, chicken curry, dal tadka, rotis, green salad, and gulab jamun.',
    allergenNote: 'Ensure separate serving utensils for vegetarian and non-vegetarian counters; confirm halal/dairy specs.',
    imageUrl: EDITORIAL_IMAGES.cateringVegBuffet,
    imageLabel: 'Illustrative buffet service photography (EventFlow Demo Catalog)',
    regionHint: 'Metro & Tier-1/2 Cities',
  },
  {
    id: 'cat_breakfast_combo',
    providerName: 'EventFlow Curated — Morning Registration Service (Demo)',
    packageName: 'South Indian Breakfast & Welcome Tea',
    mealType: 'Breakfast',
    dietaryTags: ['Vegetarian', 'Dairy-free option'],
    perPersonEstimateInr: 110,
    menuSummary:
      'Idli, medu vada, vegetable upma, coconut chutney, sambar, and hot tea/coffee served during registration.',
    allergenNote: 'Confirm peanut/cashew presence in chutneys and ghee in upma.',
    imageUrl: EDITORIAL_IMAGES.cateringSnacks,
    imageLabel: 'Illustrative morning refreshment photography (EventFlow Demo Catalog)',
    regionHint: 'South India / Coastal Cities',
  },
  {
    id: 'cat_vegan_allergen_safe',
    providerName: 'EventFlow Curated — Inclusive Dietary Box (Demo)',
    packageName: 'Plant-Based & Gluten-Aware Meal Box',
    mealType: 'Lunch / Dinner',
    dietaryTags: ['Vegan', 'Dairy-Free', 'Eggless'],
    perPersonEstimateInr: 220,
    menuSummary:
      'Individually sealed millet & vegetable bowl, roasted chickpea salad, fruit cup, and lemon-mint cooler.',
    allergenNote: 'Must confirm cross-contamination controls with local kitchen for celiac/severe allergies.',
    imageUrl: EDITORIAL_IMAGES.cateringVegBuffet,
    imageLabel: 'Illustrative plant-based catering photography (EventFlow Demo Catalog)',
    regionHint: 'All Regions (Custom Order)',
  },
];

export interface CuratedEquipmentItem {
  id: string;
  name: string;
  category: 'equipment' | 'decoration';
  unitLabel: string;
  estimatedUnitPriceInr: number;
  notes: string;
}

export const CURATED_EQUIPMENT_CATALOG: CuratedEquipmentItem[] = [
  {
    id: 'eq_pa_system',
    name: 'PA Sound System & 2 Wireless Microphones',
    category: 'equipment',
    unitLabel: 'per day',
    estimatedUnitPriceInr: 4500,
    notes: 'AI / Catalog indicative rental for 100–250 seat halls; confirm mixer channels with venue.',
  },
  {
    id: 'eq_projector',
    name: 'HD Projector & 10ft Screen Rental',
    category: 'equipment',
    unitLabel: 'per day',
    estimatedUnitPriceInr: 3500,
    notes: 'Often included in college auditoriums; check if venue already includes built-in AV.',
  },
  {
    id: 'eq_power_wifi',
    name: 'High-Density Power Strips, Extension Cables & Backup Wi-Fi Router',
    category: 'equipment',
    unitLabel: 'package',
    estimatedUnitPriceInr: 5500,
    notes: 'Critical for hackathons and workshops with laptops.',
  },
  {
    id: 'eq_signage_decor',
    name: 'Stage Backdrop Banner, Standees & Registration Desk Signage',
    category: 'decoration',
    unitLabel: 'package',
    estimatedUnitPriceInr: 4000,
    notes: 'Indicative print & standee setup.',
  },
];

export function convertInrEstimate(amountInr: number, currency: CurrencyCode): number {
  const rates: Record<CurrencyCode, number> = {
    INR: 1,
    USD: 0.012,
    EUR: 0.011,
    GBP: 0.0095,
  };
  return Math.max(1, Math.round(amountInr * (rates[currency] ?? 1)));
}

export function getDemoVenueTemplates(location: string, eventType: string) {
  const now = new Date().toISOString();
  return [
    {
      name: `${location} Civic / University Auditorium (Demo Archetype)`,
      venueType: 'Auditorium / Academic Hall',
      address: `Central Institutional Zone, ${location} (Illustrative location — enable Places API for live addresses)`,
      distanceLabel: 'Estimated within requested radius',
      capacityLabel: 'Not verified — confirm seating & power capacity with campus office',
      estimatedRentalNote: 'Indicative estimate: institutional halls often range low-cost or subsidized; contact venue to confirm.',
      availabilityNote: 'Contact venue to confirm availability',
      suitabilityReason: `Recommended venue category for a ${eventType} needing tiered seating, projection, and budget efficiency.`,
      contactNote: 'Not available in offline demo mode — look up official campus or municipal office.',
      ratingLabel: 'Not rated (Demo data)',
      imageUrl: EDITORIAL_IMAGES.venueHall,
      imageLabel: 'Illustrative venue architecture photography (EventFlow Demo)',
      sourceName: 'EventFlow Offline Demo Venue Archetype',
      sourceUrl: '',
      verificationStatus: 'demo_data' as const,
      retrievedAt: now,
    },
    {
      name: `${location} Convention & Innovation Centre (Demo Archetype)`,
      venueType: 'Convention / Banquet Hall',
      address: `Commercial Corridor, ${location} (Illustrative location — enable Places API for live addresses)`,
      distanceLabel: 'Estimated within requested radius',
      capacityLabel: 'Not verified — confirm hall capacity & breakout rooms',
      estimatedRentalNote: 'Contact venue to confirm commercial hall tariff and AV inclusion.',
      availabilityNote: 'Contact venue to confirm availability',
      suitabilityReason: `Flexible flat-floor hall suited for collaborative tables, catering setup, and extended hours.`,
      contactNote: 'Not available in offline demo mode.',
      ratingLabel: 'Not rated (Demo data)',
      imageUrl: EDITORIAL_IMAGES.conference,
      imageLabel: 'Illustrative conference hall photography (EventFlow Demo)',
      sourceName: 'EventFlow Offline Demo Venue Archetype',
      sourceUrl: '',
      verificationStatus: 'demo_data' as const,
      retrievedAt: now,
    },
  ];
}

export function buildSampleWalkthroughBundle(): PlanningResultBundle & {
  event: {
    id: string;
    name: string;
    eventType: string;
    description: string;
    location: string;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    participantCount: number;
    totalBudget: number;
    currency: CurrencyCode;
    indoorOutdoor: 'indoor';
    venueRequirements: string;
    foodRequirements: string;
    equipmentNeeds: string;
  };
} {
  const retrievedAt = '2026-12-16T09:00:00.000Z';
  const eventId = 'sample_kochi_hackathon';
  const ownerId = 'sample_demo';

  return {
    event: {
      id: eventId,
      name: 'Kochi Inter-College Innovation Hackathon (Sample Walkthrough)',
      eventType: 'Hackathon',
      description:
        'A two-day 24-hour student software & hardware buildathon with mentoring, lightning talks, meals, and final jury demos.',
      location: 'Kochi, Kerala',
      startDate: '2026-12-26',
      endDate: '2026-12-27',
      startTime: '08:30',
      endTime: '18:00',
      participantCount: 150,
      totalBudget: 75000,
      currency: 'INR',
      indoorOutdoor: 'indoor',
      venueRequirements: 'Air-conditioned hall for 150 participants, power outlets per table, high-speed Wi-Fi, stage projector.',
      foodRequirements: 'Day 1 Lunch + Evening Tea/Snacks + Day 2 Breakfast & Lunch (Vegetarian primary with non-veg option if budget permits).',
      equipmentNeeds: 'PA audio system, projector, 30 extension boards, backup 4G/fiber router, registration banners.',
    },
    plan: {
      id: 'plan_v1',
      eventId,
      ownerId,
      executiveSummary:
        'This illustrative sample plan coordinates an indoor two-day college hackathon in Kochi for 150 participants within a ₹75,000 budget. To stay within ₹500/participant total spend, venue selection prioritises institutional/university auditoriums or co-working innovation hubs, while catering pairs a vegetarian lunch buffet with structured tea/snack breaks and a 10% contingency reserve.',
      assumptions: [
        'Venue rental estimate assumes an academic/institutional auditorium or subsidized innovation hub rather than a luxury hotel.',
        'Catering unit rates are indicative estimates from EventFlow Curated Demo Catalog and require formal vendor quotes.',
        'Participants bring personal laptops; organiser provides power strips and Wi-Fi.',
      ],
      warnings: [
        'Demo Walkthrough: Venue capacity, rental tariff, and availability must be confirmed directly with venues.',
        'Budget allocation leaves tight headroom (₹3,250 unallocated before contingency); monitor catering headcount.',
      ],
      missingInformation: [
        'Confirmed venue rental invoice and overnight security clearance.',
        'Participant dietary allergy count (to be collected during registration).',
      ],
      planVersion: 1,
      generatedAt: retrievedAt,
    },
    venues: [
      {
        id: 'ven_sample_1',
        eventId,
        ownerId,
        name: 'CUSAT / Kalamassery Academic Seminar Complex (Illustrative Demo)',
        venueType: 'University Auditorium & Seminar Hall',
        address: 'Kalamassery, Kochi, Kerala (Demo Walkthrough Entry)',
        distanceLabel: 'Approx. 12 km from Ernakulam Jn',
        capacityLabel: 'Not verified — confirm hall seating & power load',
        estimatedRentalNote: 'Indicative AI estimate: ₹12,000 – ₹18,000 for 2 days (Contact institution to confirm)',
        availabilityNote: 'Contact venue to confirm availability',
        suitabilityReason: 'Institutional campus halls typically offer lower rental rates suited to a ₹75,000 student hackathon budget.',
        contactNote: 'Contact university/college estate office to confirm',
        ratingLabel: 'Demo entry',
        imageUrl: EDITORIAL_IMAGES.hackathon,
        imageLabel: 'Illustrative hackathon hall photography (EventFlow Demo)',
        sourceName: 'EventFlow Sample Walkthrough (Demo Data)',
        sourceUrl: '',
        verificationStatus: 'demo_data',
        retrievedAt,
        isShortlisted: true,
      },
      {
        id: 'ven_sample_2',
        eventId,
        ownerId,
        name: 'Kochi Innovation & Convention Hall (Illustrative Demo)',
        venueType: 'Convention Hall',
        address: 'Kakkanad InfoPark Corridor, Kochi (Demo Walkthrough Entry)',
        distanceLabel: 'Approx. 14 km from Ernakulam Jn',
        capacityLabel: 'Not verified — confirm 150-seat cluster layout',
        estimatedRentalNote: 'Contact venue to confirm commercial two-day tariff',
        availabilityNote: 'Contact venue to confirm availability',
        suitabilityReason: 'Located near Kochi tech corridor with strong fiber connectivity and flat-floor layout for team tables.',
        contactNote: 'Contact venue management to confirm',
        ratingLabel: 'Demo entry',
        imageUrl: EDITORIAL_IMAGES.venueHall,
        imageLabel: 'Illustrative convention hall photography (EventFlow Demo)',
        sourceName: 'EventFlow Sample Walkthrough (Demo Data)',
        sourceUrl: '',
        verificationStatus: 'demo_data',
        retrievedAt,
        isShortlisted: false,
      },
    ],
    catering: [
      {
        id: 'cat_sample_1',
        eventId,
        ownerId,
        providerName: 'EventFlow Curated — Regional Vegetarian Kitchen (Demo)',
        packageName: 'Vegetarian Conference & Hackathon Lunch Buffet (2 Days)',
        mealType: 'Lunch',
        dietaryTags: ['Vegetarian', 'Nut-free option'],
        perPersonEstimate: 170,
        participantCount: 150,
        menuSummary: 'Jeera rice, veg kurma, sambar, chapati, seasonal thoran, curd, and dessert.',
        allergenNote: 'Confirm dairy and gluten allergens with caterer before confirming order.',
        imageUrl: EDITORIAL_IMAGES.cateringVegBuffet,
        imageLabel: 'Illustrative vegetarian buffet photography (EventFlow Demo)',
        sourceName: 'EventFlow Curated Catering Catalog (Demo)',
        sourceUrl: '',
        verificationStatus: 'demo_data',
        retrievedAt,
        isSelected: true,
      },
      {
        id: 'cat_sample_2',
        eventId,
        ownerId,
        providerName: 'EventFlow Curated — Campus Event Hospitality (Demo)',
        packageName: 'Continuous Tea, Coffee & Evening Snacks',
        mealType: 'Snacks & Refreshments',
        dietaryTags: ['Vegetarian', 'Eggless'],
        perPersonEstimate: 85,
        participantCount: 150,
        menuSummary: 'Chai/coffee service twice daily plus evening savory puffs and snacks.',
        allergenNote: 'Confirm wheat/gluten ingredients with vendor.',
        imageUrl: EDITORIAL_IMAGES.cateringSnacks,
        imageLabel: 'Illustrative tea and snacks photography (EventFlow Demo)',
        sourceName: 'EventFlow Curated Catering Catalog (Demo)',
        sourceUrl: '',
        verificationStatus: 'demo_data',
        retrievedAt,
        isSelected: true,
      },
    ],
    budgetItems: [
      {
        id: 'bud_1',
        eventId,
        ownerId,
        category: 'venue',
        name: 'Academic / Institutional Hall Rental (2 Days)',
        quantity: 2,
        unitPrice: 7500,
        isConfirmed: false,
        estimateLabel: 'AI estimate',
        notes: 'Contact venue office to confirm subsidized educational rate.',
      },
      {
        id: 'bud_2',
        eventId,
        ownerId,
        category: 'food',
        name: 'Day 1 & Day 2 Vegetarian Lunch (150 pax × 2 meals)',
        quantity: 300,
        unitPrice: 110,
        isConfirmed: false,
        estimateLabel: 'Indicative estimate',
        notes: 'Estimated combo meal rate; verify final quote.',
      },
      {
        id: 'bud_3',
        eventId,
        ownerId,
        category: 'food',
        name: 'Tea, Coffee & Evening Snacks (150 pax)',
        quantity: 150,
        unitPrice: 65,
        isConfirmed: false,
        estimateLabel: 'Indicative estimate',
        notes: 'Two tea breaks and evening snack box.',
      },
      {
        id: 'bud_4',
        eventId,
        ownerId,
        category: 'equipment',
        name: 'Power Strips, Extension Cords & Backup Wi-Fi Router',
        quantity: 1,
        unitPrice: 5500,
        isConfirmed: false,
        estimateLabel: 'AI estimate',
        notes: '30 heavy-duty power strips + backup 5G router.',
      },
      {
        id: 'bud_5',
        eventId,
        ownerId,
        category: 'equipment',
        name: 'PA Audio & Stage Projector Support',
        quantity: 1,
        unitPrice: 4000,
        isConfirmed: false,
        estimateLabel: 'AI estimate',
      },
      {
        id: 'bud_6',
        eventId,
        ownerId,
        category: 'decoration',
        name: 'Stage Backdrop, Standees & Participant Badges',
        quantity: 1,
        unitPrice: 3500,
        isConfirmed: false,
        estimateLabel: 'AI estimate',
      },
      {
        id: 'bud_7',
        eventId,
        ownerId,
        category: 'contingency',
        name: 'Unforeseen Contingency Reserve (~10%)',
        quantity: 1,
        unitPrice: 4250,
        isConfirmed: false,
        estimateLabel: 'AI estimate',
      },
    ],
    scheduleItems: [
      {
        id: 'sch_1',
        eventId,
        ownerId,
        dayNumber: 1,
        date: '2026-12-26',
        title: 'Organiser Setup, Power & Wi-Fi Load Test',
        startTime: '07:30',
        endTime: '08:30',
        category: 'Setup',
        notes: 'Verify extension cords, projector HDMI, and Wi-Fi SSID.',
        sortOrder: 1,
      },
      {
        id: 'sch_2',
        eventId,
        ownerId,
        dayNumber: 1,
        date: '2026-12-26',
        title: 'Participant Registration & Welcome Tea',
        startTime: '08:30',
        endTime: '09:30',
        category: 'Registration',
        notes: 'Check ID badges, dietary tags, and team roster.',
        sortOrder: 2,
      },
      {
        id: 'sch_3',
        eventId,
        ownerId,
        dayNumber: 1,
        date: '2026-12-26',
        title: 'Opening Keynote & Problem Statement Briefing',
        startTime: '09:30',
        endTime: '10:30',
        category: 'Session',
        notes: 'Rules, judging criteria, and mentor roster.',
        sortOrder: 3,
      },
      {
        id: 'sch_4',
        eventId,
        ownerId,
        dayNumber: 1,
        date: '2026-12-26',
        title: 'Hacking Sprint I & Mentor Office Hours',
        startTime: '10:30',
        endTime: '13:00',
        category: 'Core Activity',
        notes: 'Teams lock architecture and initial prototype.',
        sortOrder: 4,
      },
      {
        id: 'sch_5',
        eventId,
        ownerId,
        dayNumber: 1,
        date: '2026-12-26',
        title: 'Lunch Break (Staggered by Team Table)',
        startTime: '13:00',
        endTime: '14:00',
        category: 'Meal',
        notes: 'Keep allergen labels visible at serving counters.',
        sortOrder: 5,
      },
      {
        id: 'sch_6',
        eventId,
        ownerId,
        dayNumber: 1,
        date: '2026-12-26',
        title: 'Hacking Sprint II & Evening Tea Break',
        startTime: '14:00',
        endTime: '18:30',
        category: 'Core Activity',
        notes: 'Tea & snacks served at 16:30.',
        sortOrder: 6,
      },
      {
        id: 'sch_7',
        eventId,
        ownerId,
        dayNumber: 2,
        date: '2026-12-27',
        title: 'Breakfast, Final Sprint & Code Freeze',
        startTime: '08:30',
        endTime: '12:00',
        category: 'Core Activity',
        notes: 'Submission portal closes at 12:00 sharp.',
        sortOrder: 7,
      },
      {
        id: 'sch_8',
        eventId,
        ownerId,
        dayNumber: 2,
        date: '2026-12-27',
        title: 'Lunch Break & Demo Booth Preparation',
        startTime: '12:00',
        endTime: '13:00',
        category: 'Meal',
        sortOrder: 8,
      },
      {
        id: 'sch_9',
        eventId,
        ownerId,
        dayNumber: 2,
        date: '2026-12-27',
        title: 'Jury Presentations, Awards & Closing',
        startTime: '13:00',
        endTime: '17:00',
        category: 'Closing',
        notes: '3-minute pitch + 2-minute Q&A per finalist team.',
        sortOrder: 9,
      },
    ],
    tasks: [
      {
        id: 'tsk_1',
        eventId,
        ownerId,
        title: 'Confirm hall capacity, electrical load & overnight rules with venue office',
        category: 'venue',
        roleLabel: 'Venue Coordinator (Unassigned)',
        assignee: 'Unassigned',
        dueDate: '2026-12-18',
        priority: 'high',
        status: 'pending',
      },
      {
        id: 'tsk_2',
        eventId,
        ownerId,
        title: 'Obtain written catering quote & allergen sheet for 150 participants',
        category: 'catering',
        roleLabel: 'Hospitality Lead (Unassigned)',
        assignee: 'Unassigned',
        dueDate: '2026-12-20',
        priority: 'high',
        status: 'pending',
      },
      {
        id: 'tsk_3',
        eventId,
        ownerId,
        title: 'Test Wi-Fi bandwidth for 150 concurrent laptops and arrange backup router',
        category: 'technical',
        roleLabel: 'Technical & AV Lead (Unassigned)',
        assignee: 'Unassigned',
        dueDate: '2026-12-23',
        priority: 'high',
        status: 'pending',
      },
      {
        id: 'tsk_4',
        eventId,
        ownerId,
        title: 'Publish registration form collecting dietary preferences & team details',
        category: 'registration',
        roleLabel: 'Registration Coordinator (Unassigned)',
        assignee: 'Unassigned',
        dueDate: '2026-12-19',
        priority: 'medium',
        status: 'in_progress',
      },
    ],
    risks: [
      {
        id: 'rsk_1',
        eventId,
        ownerId,
        title: 'Wi-Fi & Power Overload Under 150-Laptop Load',
        category: 'Technical',
        severity: 'high',
        likelihood: 'medium',
        explanation: '150 participants running builds and downloads simultaneously often saturates standard hall Wi-Fi and trips circuit breakers.',
        mitigation: 'Pre-test circuit amperage, distribute teams across separate breakers, and provision a backup 5G/fiber access point.',
        status: 'open',
      },
      {
        id: 'rsk_2',
        eventId,
        ownerId,
        title: 'Tight Budget Margin & Unconfirmed Catering Quote',
        category: 'Finance',
        severity: 'medium',
        likelihood: 'medium',
        explanation: 'With ₹75,000 total budget across 2 days (₹500/person), catering price fluctuations can erase the contingency reserve.',
        mitigation: 'Lock fixed per-plate quotes 7 days prior and confirm final attendee headcount 48 hours before Day 1.',
        status: 'open',
      },
    ],
    researchSources: [
      {
        id: 'src_1',
        eventId,
        ownerId,
        sourceName: 'EventFlow Sample Walkthrough Catalog',
        sourceType: 'curated_demo',
        sourceUrl: '',
        summary: 'Illustrative demo dataset showing Kochi hackathon structure, indicative INR estimates, and verification labels.',
        verificationStatus: 'demo_data',
        retrievedAt,
      },
    ],
    weatherSnapshot: {
      id: 'weather_1',
      eventId,
      ownerId,
      location: 'Kochi, Kerala',
      forecastAvailable: false,
      horizonNote:
        'Sample walkthrough snapshot — run live planning on an event within 16 days to retrieve live Open-Meteo weather forecasts.',
      dailySummary: [],
      sourceName: 'Open-Meteo (Sample Note)',
      sourceUrl: 'https://open-meteo.com/',
      retrievedAt,
    },
    agentRuns: [
      {
        id: 'run_sample_1',
        eventId,
        ownerId,
        agentName: 'Planning Coordinator (Sample)',
        status: 'completed',
        summary: 'Assembled illustrative Kochi Hackathon plan from curated demo datasets.',
        toolsInvoked: ['calculate_budget', 'validate_schedule'],
        warnings: ['Demo walkthrough data — not live external quotes.'],
        durationMs: 120,
        version: 1,
        startedAt: retrievedAt,
        completedAt: retrievedAt,
      },
    ],
    providerStatus: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      placesConfigured: Boolean(process.env.GOOGLE_PLACES_API_KEY),
      mapsClientConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
      weatherProvider: 'Open-Meteo (Live, No Key Required)',
    },
  };
}
