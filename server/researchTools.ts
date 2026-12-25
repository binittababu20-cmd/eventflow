import { GoogleGenAI } from '@google/genai';
import type {
  CurrencyCode,
  ProviderStatus,
  ResearchSourceRecord,
  VerificationStatus,
} from '../shared/types.ts';
import {
  CURATED_CATERING_CATALOG,
  EDITORIAL_IMAGES,
  convertInrEstimate,
  getDemoVenueTemplates,
} from './datasets.ts';

let cachedApiKey: string | null = null;
let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }
  cachedApiKey = apiKey;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedClient;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const weatherCache = new Map<string, CacheEntry<WeatherForecastResult>>();
const venueCache = new Map<
  string,
  CacheEntry<{
    venues: DiscoveredVenueCandidate[];
    sources: Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>>;
    warnings: string[];
  }>
>();

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(map: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs: number): void {
  if (map.size >= 50) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, { expiresAt: Date.now() + ttlMs, value });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.finally(() => {
      if (timer) clearTimeout(timer);
    }),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]);
}

export function getProviderStatus(): ProviderStatus {
  return {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    placesConfigured: Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim()),
    mapsClientConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim()),
    weatherProvider: 'Open-Meteo (Live, No Key Required)',
  };
}

export function getEventCategoryImage(eventType: string): { imageUrl: string; imageLabel: string } {
  const lower = eventType.toLowerCase();
  if (lower.includes('hack') || lower.includes('coding') || lower.includes('tech')) {
    return {
      imageUrl: EDITORIAL_IMAGES.hackathon,
      imageLabel: 'Illustrative hackathon photography (EventFlow)',
    };
  }
  if (lower.includes('conference') || lower.includes('seminar') || lower.includes('corporate') || lower.includes('workshop')) {
    return {
      imageUrl: EDITORIAL_IMAGES.conference,
      imageLabel: 'Illustrative conference & auditorium photography (EventFlow)',
    };
  }
  return {
    imageUrl: EDITORIAL_IMAGES.venueHall,
    imageLabel: 'Illustrative event hall photography (EventFlow)',
  };
}

export interface DiscoveredVenueCandidate {
  name: string;
  venueType: string;
  address: string;
  distanceLabel: string;
  capacityLabel: string;
  estimatedRentalNote: string;
  availabilityNote: string;
  suitabilityReason: string;
  contactNote: string;
  ratingLabel: string;
  imageUrl: string;
  imageLabel: string;
  sourceName: string;
  sourceUrl: string;
  verificationStatus: VerificationStatus;
  retrievedAt: string;
  latitude?: number;
  longitude?: number;
}

export interface DiscoveredCateringCandidate {
  providerName: string;
  packageName: string;
  mealType: string;
  dietaryTags: string[];
  perPersonEstimate: number;
  participantCount: number;
  menuSummary: string;
  allergenNote: string;
  imageUrl: string;
  imageLabel: string;
  sourceName: string;
  sourceUrl: string;
  verificationStatus: VerificationStatus;
  retrievedAt: string;
}

export interface WeatherForecastResult {
  location: string;
  latitude?: number;
  longitude?: number;
  forecastAvailable: boolean;
  horizonNote: string;
  dailySummary: string[];
  weatherRiskSignals: string[];
  sourceName: string;
  sourceUrl: string;
  retrievedAt: string;
}

const WEATHER_CODE_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export async function fetchWeatherForecast(
  location: string,
  startDate: string,
  endDate: string
): Promise<WeatherForecastResult> {
  const cacheKey = `${location.trim().toLowerCase()}|${startDate}|${endDate}`;
  const cached = getCached(weatherCache, cacheKey);
  if (cached) return cached;

  const retrievedAt = new Date().toISOString();
  const baseUrl = 'https://open-meteo.com/';

  try {
    const cityQuery = location.split(',')[0]?.trim() || location.trim();
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!geoRes.ok) {
      throw new Error(`Geocoding HTTP ${geoRes.status}`);
    }
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
    };
    const match = geoJson.results?.[0];
    if (!match) {
      return {
        location,
        forecastAvailable: false,
        horizonNote: `Could not geocode "${location}" via Open-Meteo. Verify location spelling or check local weather forecast manually.`,
        dailySummary: [],
        weatherRiskSignals: [],
        sourceName: 'Open-Meteo Geocoding',
        sourceUrl: baseUrl,
        retrievedAt,
      };
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    const maxHorizonMs = todayMs + 15 * 24 * 60 * 60 * 1000;

    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > maxHorizonMs) {
      const beyondResult: WeatherForecastResult = {
        location: `${match.name}${match.country ? `, ${match.country}` : ''}`,
        latitude: match.latitude,
        longitude: match.longitude,
        forecastAvailable: false,
        horizonNote: `Requested dates (${startDate} to ${endDate}) fall beyond Open-Meteo's 16-day live forecast horizon. Reliable weather data is not yet available; re-check within 16 days of the event.`,
        dailySummary: [],
        weatherRiskSignals: [],
        sourceName: 'Open-Meteo Forecast API',
        sourceUrl: baseUrl,
        retrievedAt,
      };
      setCached(weatherCache, cacheKey, beyondResult, 15 * 60_000);
      return beyondResult;
    }

    if (endMs < todayMs - 2 * 24 * 60 * 60 * 1000) {
      return {
        location: `${match.name}${match.country ? `, ${match.country}` : ''}`,
        latitude: match.latitude,
        longitude: match.longitude,
        forecastAvailable: false,
        horizonNote: `Requested dates (${startDate} to ${endDate}) are in the past; forward forecast is not applicable.`,
        dailySummary: [],
        weatherRiskSignals: [],
        sourceName: 'Open-Meteo Forecast API',
        sourceUrl: baseUrl,
        retrievedAt,
      };
    }

    const clampedStart = startMs < todayMs ? todayStr : startDate;
    const clampedEnd = endMs > maxHorizonMs ? new Date(maxHorizonMs).toISOString().slice(0, 10) : endDate;

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${match.latitude}&longitude=${match.longitude}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max` +
      `&timezone=auto&start_date=${clampedStart}&end_date=${clampedEnd}`;

    const fcRes = await fetch(forecastUrl, { signal: AbortSignal.timeout(7000) });
    if (!fcRes.ok) {
      throw new Error(`Open-Meteo HTTP ${fcRes.status}`);
    }
    const fcJson = (await fcRes.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        wind_speed_10m_max?: number[];
      };
    };

    const times = fcJson.daily?.time ?? [];
    const codes = fcJson.daily?.weather_code ?? [];
    const tmax = fcJson.daily?.temperature_2m_max ?? [];
    const tmin = fcJson.daily?.temperature_2m_min ?? [];
    const precip = fcJson.daily?.precipitation_probability_max ?? [];
    const wind = fcJson.daily?.wind_speed_10m_max ?? [];

    const dailySummary: string[] = [];
    const weatherRiskSignals: string[] = [];

    for (let i = 0; i < times.length; i++) {
      const condition = WEATHER_CODE_LABELS[codes[i] ?? 0] ?? 'Variable conditions';
      const rainProb = precip[i] ?? 0;
      const windMax = wind[i] ?? 0;
      const hi = tmax[i] ?? 0;
      const lo = tmin[i] ?? 0;

      dailySummary.push(
        `${times[i]}: ${condition}, ${lo}–${hi}°C, precipitation probability ${rainProb}%, max wind ${windMax} km/h`
      );

      if (rainProb >= 50) {
        weatherRiskSignals.push(`High precipitation probability (${rainProb}%) on ${times[i]} — indoor backup or covered tent recommended.`);
      }
      if (hi >= 34) {
        weatherRiskSignals.push(`High daytime temperature (${hi}°C) on ${times[i]} — ensure air conditioning or hydration stations.`);
      }
      if (windMax >= 35) {
        weatherRiskSignals.push(`Strong wind gusts (${windMax} km/h) on ${times[i]} — secure outdoor banners and canopies.`);
      }
    }

    const okResult: WeatherForecastResult = {
      location: `${match.name}${match.country ? `, ${match.country}` : ''}`,
      latitude: match.latitude,
      longitude: match.longitude,
      forecastAvailable: dailySummary.length > 0,
      horizonNote:
        dailySummary.length > 0
          ? `Live Open-Meteo daily forecast retrieved for ${clampedStart} to ${clampedEnd}.`
          : 'Open-Meteo returned no daily rows for the requested window.',
      dailySummary,
      weatherRiskSignals,
      sourceName: 'Open-Meteo Forecast API',
      sourceUrl: forecastUrl,
      retrievedAt,
    };
    setCached(weatherCache, cacheKey, okResult, 15 * 60_000);
    return okResult;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Weather provider timeout';
    return {
      location,
      forecastAvailable: false,
      horizonNote: `Unable to retrieve live Open-Meteo forecast (${msg}). Re-check manually before finalizing outdoor arrangements.`,
      dailySummary: [],
      weatherRiskSignals: [],
      sourceName: 'Open-Meteo Forecast API',
      sourceUrl: baseUrl,
      retrievedAt,
    };
  }
}

export async function searchVenues(params: {
  location: string;
  eventType: string;
  venueRequirements?: string;
  indoorOutdoor: string;
  participantCount: number;
  radiusKm?: number;
}): Promise<{
  venues: DiscoveredVenueCandidate[];
  sources: Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>>;
  warnings: string[];
}> {
  const venueCacheKey = `${params.location.trim().toLowerCase()}|${params.eventType.toLowerCase()}|${params.indoorOutdoor}|${params.radiusKm ?? 15}`;
  const cachedVenues = getCached(venueCache, venueCacheKey);
  if (cachedVenues) return cachedVenues;

  const retrievedAt = new Date().toISOString();
  const warnings: string[] = [];
  const sources: Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [];

  const placesKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (placesKey) {
    try {
      const queryText = `${params.eventType} venue auditorium convention hall near ${params.location}`;
      const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': placesKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.types,places.websiteUri,places.nationalPhoneNumber,places.googleMapsUri,places.location,places.photos',
        },
        body: JSON.stringify({
          textQuery: queryText,
          maxResultCount: 6,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          places?: Array<{
            id?: string;
            displayName?: { text?: string };
            formattedAddress?: string;
            rating?: number;
            userRatingCount?: number;
            types?: string[];
            websiteUri?: string;
            nationalPhoneNumber?: string;
            googleMapsUri?: string;
            location?: { latitude?: number; longitude?: number };
            photos?: Array<{ name?: string }>;
          }>;
        };

        const rawPlaces = data.places ?? [];
        if (rawPlaces.length > 0) {
          const venues: DiscoveredVenueCandidate[] = rawPlaces.map((p) => {
            const photoName = p.photos?.[0]?.name;
            const safePhotoUrl =
              photoName && /^places\/[a-zA-Z0-9_-]+\/photos\/[a-zA-Z0-9_-]+$/.test(photoName)
                ? `/api/places/photo?name=${encodeURIComponent(photoName)}`
                : EDITORIAL_IMAGES.venueHall;

            return {
              name: p.displayName?.text || 'Unnamed Venue',
              venueType: (p.types?.[0] || 'event_venue').replace(/_/g, ' '),
              address: p.formattedAddress || params.location,
              distanceLabel: `Within ${params.radiusKm || 15} km search area of ${params.location}`,
              capacityLabel: 'Not publicly listed in Google Places — contact venue to confirm',
              estimatedRentalNote: 'Not publicly listed — contact venue to confirm rental tariff',
              availabilityNote: 'Contact venue to confirm availability',
              suitabilityReason: `Returned by Google Places for "${params.eventType}" near ${params.location}. Verify ${params.participantCount}-person seating and ${params.indoorOutdoor} requirements directly.`,
              contactNote: p.nationalPhoneNumber || p.websiteUri || 'See Google Maps listing',
              ratingLabel: p.rating ? `${p.rating} / 5 (${p.userRatingCount ?? 0} reviews)` : 'No public rating',
              imageUrl: safePhotoUrl,
              imageLabel: photoName
                ? 'Google Places photo — exact venue'
                : 'Illustrative venue architecture photography (no Places photo returned)',
              sourceName: 'Google Places API (New)',
              sourceUrl: p.googleMapsUri || p.websiteUri || '',
              verificationStatus: 'api_sourced',
              retrievedAt,
              latitude: p.location?.latitude,
              longitude: p.location?.longitude,
            };
          });

          sources.push({
            sourceName: 'Google Places API (New)',
            sourceType: 'places_api',
            sourceUrl: 'https://developers.google.com/maps/documentation/places/web-service',
            summary: `Retrieved ${venues.length} live venue listings near ${params.location}. Capacity and pricing are marked unconfirmed.`,
            verificationStatus: 'api_sourced',
            retrievedAt,
          });

          const placesResult = { venues, sources, warnings };
          setCached(venueCache, venueCacheKey, placesResult, 10 * 60_000);
          return placesResult;
        }
      } else {
        warnings.push(`Google Places API returned HTTP ${res.status}; falling back to secondary discovery.`);
      }
    } catch (err) {
      warnings.push(
        `Google Places API lookup failed (${err instanceof Error ? err.message : 'timeout'}); falling back to secondary discovery.`
      );
    }
  }

  // Secondary Path: Gemini Google Maps / Search grounding when GEMINI_API_KEY is configured
  const ai = getGeminiClient();
  if (ai) {
    try {
      const groundingPrompt =
        `Find 4 real, publicly listed event venues (auditoriums, convention centres, college/university halls, or conference hotels) in or near ${params.location} ` +
        `that could host a ${params.eventType} for ${params.participantCount} participants (${params.indoorOutdoor} preference). ` +
        `List each venue's exact name, street area/address, and type. Do not invent rental prices or unverified seating capacities.`;

      const interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: groundingPrompt,
          tools: [{ type: 'google_maps' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        }),
        9000,
        'Gemini Maps grounding'
      );

      const groundedPlaces: Array<{ name: string; url: string; snippet?: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'google_maps_result') {
          for (const res of step.result ?? []) {
            for (const place of res.places ?? []) {
              if (place.name) {
                const firstSnippet = place.review_snippets?.[0] as { title?: string; text?: string } | undefined;
                groundedPlaces.push({
                  name: place.name,
                  url: place.url || '',
                  snippet: firstSnippet?.text || firstSnippet?.title,
                });
              }
            }
          }
        } else if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'place_citation' && ann.name && ann.url) {
                  if (!groundedPlaces.some((g) => g.url === ann.url)) {
                    groundedPlaces.push({ name: ann.name, url: ann.url });
                  }
                }
              }
            }
          }
        }
      }

      if (groundedPlaces.length > 0) {
        const venues: DiscoveredVenueCandidate[] = groundedPlaces.slice(0, 5).map((place, idx) => ({
          name: place.name,
          venueType: 'Convention / Event Venue',
          address: `${params.location} (see linked Google Maps record for exact street address)`,
          distanceLabel: `In ${params.location} area`,
          capacityLabel: 'Not publicly verified — contact venue to confirm seating capacity',
          estimatedRentalNote: 'Not publicly listed — contact venue to confirm tariff',
          availabilityNote: 'Contact venue to confirm availability',
          suitabilityReason:
            place.snippet ||
            `Grounded via Google Maps for ${params.eventType} near ${params.location}. Confirm ${params.participantCount}-person capacity and ${params.indoorOutdoor} facilities directly.`,
          contactNote: 'See linked Google Maps place URL for phone/website',
          ratingLabel: 'See Google Maps listing',
          imageUrl: idx % 2 === 0 ? EDITORIAL_IMAGES.venueHall : EDITORIAL_IMAGES.conference,
          imageLabel: 'Illustrative venue architecture photography (Google Places photo API not configured)',
          sourceName: 'Google Maps Grounding (Gemini)',
          sourceUrl: place.url,
          verificationStatus: 'api_sourced',
          retrievedAt,
        }));

        sources.push({
          sourceName: 'Google Maps Grounding via Gemini',
          sourceType: 'maps_grounding',
          sourceUrl: groundedPlaces[0]?.url || 'https://maps.google.com',
          summary: `Retrieved ${venues.length} real place citations near ${params.location} via Gemini Maps grounding.`,
          verificationStatus: 'api_sourced',
          retrievedAt,
        });

        const mapsResult = { venues, sources, warnings };
        setCached(venueCache, venueCacheKey, mapsResult, 10 * 60_000);
        return mapsResult;
      }
    } catch (err) {
      warnings.push(
        `Gemini Maps grounding unavailable (${err instanceof Error ? err.message : 'upstream error'}); using curated demo archetypes.`
      );
    }
  }

  // Fallback Path: Clearly labelled demo archetypes (never presented as verified live venues)
  const demoVenues = getDemoVenueTemplates(params.location, params.eventType);
  warnings.push(
    'Live Google Places API key is not configured and Maps grounding returned no live places. Showing clearly labelled Demo Venue Archetypes.'
  );
  sources.push({
    sourceName: 'EventFlow Offline Demo Catalog',
    sourceType: 'curated_demo',
    sourceUrl: '',
    summary: 'Illustrative venue archetypes shown because live Google Places API is not configured.',
    verificationStatus: 'demo_data',
    retrievedAt,
  });

  return { venues: demoVenues, sources, warnings };
}

export function searchCateringOptions(params: {
  location: string;
  foodRequirements?: string;
  dietaryNotes?: string;
  participantCount: number;
  currency: CurrencyCode;
}): {
  catering: DiscoveredCateringCandidate[];
  sources: Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>>;
} {
  const retrievedAt = new Date().toISOString();
  const reqLower = `${params.foodRequirements || ''} ${params.dietaryNotes || ''}`.toLowerCase();

  const sorted = [...CURATED_CATERING_CATALOG].sort((a, b) => {
    const aVeg = a.dietaryTags.some((t) => t.toLowerCase().includes('veg'));
    const bVeg = b.dietaryTags.some((t) => t.toLowerCase().includes('veg'));
    if (reqLower.includes('vegan')) {
      const aVegan = a.dietaryTags.some((t) => t.toLowerCase().includes('vegan'));
      const bVegan = b.dietaryTags.some((t) => t.toLowerCase().includes('vegan'));
      if (aVegan !== bVegan) return aVegan ? -1 : 1;
    }
    if (reqLower.includes('veg') && !reqLower.includes('non-veg') && !reqLower.includes('non veg')) {
      if (aVeg !== bVeg) return aVeg ? -1 : 1;
    }
    return a.perPersonEstimateInr - b.perPersonEstimateInr;
  });

  const catering: DiscoveredCateringCandidate[] = sorted.map((item) => ({
    providerName: item.providerName,
    packageName: item.packageName,
    mealType: item.mealType,
    dietaryTags: item.dietaryTags,
    perPersonEstimate: convertInrEstimate(item.perPersonEstimateInr, params.currency),
    participantCount: params.participantCount,
    menuSummary: item.menuSummary,
    allergenNote: item.allergenNote,
    imageUrl: item.imageUrl,
    imageLabel: item.imageLabel,
    sourceName: 'EventFlow Curated Catering Catalog (Demo Data)',
    sourceUrl: '',
    verificationStatus: 'demo_data',
    retrievedAt,
  }));

  const sources = [
    {
      sourceName: 'EventFlow Curated Catering Catalog (Demo Data)',
      sourceType: 'curated_dataset',
      sourceUrl: '',
      summary: `Matched ${catering.length} illustrative catering packages for ${params.location}. Prices are demo estimates; obtain local caterer quotes.`,
      verificationStatus: 'demo_data' as const,
      retrievedAt,
    },
  ];

  return { catering, sources };
}

export async function searchPublicWebSources(query: string): Promise<
  Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>>
> {
  const ai = getGeminiClient();
  if (!ai) return [];

  const retrievedAt = new Date().toISOString();
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: query,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      8000,
      'Gemini Search grounding'
    );

    const found: Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [];
    const seen = new Set<string>();

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
                seen.add(ann.url);
                found.push({
                  sourceName: ann.title || 'Web Source (Google Search)',
                  sourceType: 'web_search',
                  sourceUrl: ann.url,
                  summary: 'Public web reference retrieved during automated research.',
                  verificationStatus: 'api_sourced',
                  retrievedAt,
                });
              }
            }
          }
        }
      }
    }
    return found.slice(0, 5);
  } catch {
    return [];
  }
}
