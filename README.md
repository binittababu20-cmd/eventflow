# EventFlow — AI-Powered Multi-Agent Event Planning Platform

EventFlow is a full-stack event planning and coordination platform powered by a server-side multi-agent architecture, deterministic budget and schedule verification, live meteorological checks, and private per-user Firebase Firestore persistence.

## Features

- **Multi-Step Event Creation & Live Agent Streaming**: Capture event type, date window, participant count, location, indoor/outdoor constraints, budget, dietary needs, and equipment notes in a 5-step wizard with real-time Server-Sent Events (SSE) execution progress.
- **Coordinated Specialist Agents**:
  - **Planning Coordinator** synthesizes executive summaries, assumptions, warnings, and missing confirmations.
  - **Venue Research Agent** queries Google Places API (New) when configured, falls back to Gemini Google Maps Grounding, and falls back to clearly labelled demo venue archetypes when offline.
  - **Catering & Logistics Agent** evaluates curated catering packages and calculates per-person food estimates.
  - **Budget Agent** generates line-item allocations verified by deterministic TypeScript calculations (`calculateBudget`, `suggestCostReductions`).
  - **Schedule Agent** produces day-by-day timetables verified for zero time overlaps (`validateSchedule`).
  - **Task & Risk/Weather Agents** generate role-based checklists (unassigned until edited) and evaluate Open-Meteo 16-day forecasts.
- **Deterministic Calculations & Exports**: Separate confirmed quotes vs. AI estimates, budget category charts, CSV exports (`Budget` & `Schedule`), and clean print/PDF views.
- **Event-Scoped AI Planning Assistant**: Proposes structured revisions (budget caps, schedule shifts, vegetarian menu swaps, backup rain plans) with confirmation gates before modifying persisted records.
- **Demo Walkthrough Mode**: Visitors can inspect an interactive Two-Day College Hackathon in Kochi (150 participants, ₹75,000 budget) before signing in with Google.

## Architecture

- **Frontend**: React 19, Vite 8, TypeScript, Tailwind CSS v4, Recharts, Lucide icons (`src/`).
- **Backend**: Express + TypeScript (`server.ts`, `server/agents.ts`, `server/researchTools.ts`, `server/datasets.ts`) using the `@google/genai` SDK (`ai.interactions.create` with `gemini-4-hydrogen`).
- **Shared Validation**: Deterministic math and schedule overlap validation in `shared/planningMath.ts`.
- **Database & Auth**: Firebase Authentication (Google Sign-In) and Cloud Firestore (`firestore.rules`, `firebase-blueprint.json`).

## Environment Variables

Configure secrets in your environment or AI Studio Secrets panel (never expose server keys in `VITE_*` variables):

- `GEMINI_API_KEY`: Enables Gemini multi-agent reasoning, assistant proposals, and Maps/Search grounding (`server.ts`). Without it, deterministic planning fallbacks run automatically.
- `GOOGLE_PLACES_API_KEY` *(optional)*: Enables live Google Places API (New) venue discovery and authenticated server-proxied venue photos (`/api/places/photo`).
- `VITE_GOOGLE_MAPS_API_KEY` *(optional)*: Client-side map visualization key if you enable interactive map embeds.
- `APP_URL`: Runtime host URL injected by AI Studio / Cloud Run.

## Firebase Setup & Security Rules

- Provisioned config is stored in `firebase-applet-config.json`.
- Security rules in `firestore.rules` enforce:
  - Global default-deny fallback.
  - Verified Google authentication (`request.auth.token.email_verified == true`) for all writes.
  - Per-user ownership isolation (`ownerId == request.auth.uid` and `isEventOwner(eventId)`).
  - Strict field allowlists (`keys().hasAll` / `keys().hasOnly`) and server-time `createdAt` / `updatedAt` enforcement.
- **Optional Email/Password Sign-In**: Google Sign-In works immediately out of the box. To also allow Email/Password login, enable the Email/Password provider in Firebase Console → Authentication → Sign-in method.

## Local Development, Testing & Build

```bash
# Install dependencies
npm install

# Run unit & security rule tests
npm test

# Lint Firestore security rules
npx eslint firestore.rules

# Start full-stack dev server (Express + Vite middleware on port 3000)
npm run dev

# Build production bundle
npm run build
```

## Transparency & Limitations

- EventFlow **never** simulates venue bookings, vendor payments, or live catering reservations.
- All external data shows source provenance, retrieval timestamps, and verification labels (`API-Sourced`, `Confirmed`, `AI Estimate`, or `Demo Data`).
- Live weather forecasts use Open-Meteo's 16-day horizon; events beyond 16 days display an explicit horizon notice instead of fabricated weather data.
