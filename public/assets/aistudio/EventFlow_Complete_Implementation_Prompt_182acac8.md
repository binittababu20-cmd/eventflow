# EventFlow — Complete Website Implementation Prompt for Google AI Studio

> **Purpose:** Copy the full prompt in this file into Google AI Studio (Build mode) to build a complete, functional, full-stack EventFlow website.  
> **Project:** EventFlow — an AI-powered multi-agent event planning and coordination platform.

---

## MASTER PROMPT

Act as a senior full-stack software engineer, AI-agent architect, UI/UX designer, database designer, and software tester. Build a complete, working web application named **EventFlow**.

Do not create only a landing page, static mockup, or frontend prototype. Implement the complete application: frontend, backend/server-side logic, database, authentication, AI orchestration, external API integrations, image retrieval, validation, error handling, and deployment-ready configuration.

Work in manageable stages, but keep the entire application architecture consistent. Do not silently omit a feature. If an API key or external service is unavailable, implement the integration interface, a clearly labelled demo mode, and setup instructions. Never fabricate live results or present sample data as verified real-world information.

# 1. Project overview

**EventFlow** is an AI-powered event planning platform that helps an organiser plan an event by entering the event requirements once. A central **Planning Agent** understands the request, delegates research and planning tasks to specialised agents, gathers current information from external sources and the application's curated datasets, validates the results, and combines them into one editable event plan.

Example user request:

> "I want to conduct a two-day college hackathon in Kochi for 150 participants with a budget of ₹75,000."

EventFlow should coordinate the relevant agents to:
- Discover suitable venues around the requested location.
- Compare venue details and suitability against participant count and event requirements.
- Find catering options and food packages.
- Estimate equipment and decoration costs.
- Calculate and allocate the event budget.
- Create a practical event schedule.
- Generate tasks, deadlines, and responsibilities.
- Check weather conditions when relevant.
- Identify event risks and suggest mitigation steps.
- Produce a consolidated, editable event plan with sources, images, estimates, and warnings.

The system recommends and helps plan. It must **not** claim that a venue is booked, a caterer is confirmed, a price is guaranteed, or availability is verified unless the relevant provider has explicitly confirmed it.

# 2. Required technology and architecture

Use a modern, maintainable stack that works with Google AI Studio. Prefer:

- **Frontend:** React + TypeScript.
- **Styling:** CSS modules or a consistent component-based styling system. Use a clean, classic professional design.
- **Backend:** Node.js with a secure server/API layer (or the supported server-side environment available in the generated project).
- **Database:** Firebase Firestore for users, event plans, tasks, saved venues, catering records, and planning history. If Firebase is not available in the environment, use a clearly separated database adapter and document the alternative.
- **Authentication:** Firebase Authentication (email/password and Google sign-in where configured).
- **AI:** Gemini API for request understanding, planning, agent reasoning, structured output, and conversational plan editing.
- **External data:** Google Places API for place discovery; Open-Meteo for weather forecasts; approved web search or source-specific APIs for additional public information when configured.
- **Images:** Google Places photo resources where permitted, plus a suitable image search/image provider or licensed image source for event, food, and venue imagery.
- **Charts:** A React chart library for budget breakdowns and comparisons.
- **Maps:** Google Maps Platform if configured, with a graceful fallback to a map/list view if no key is available.

Use environment variables for all secrets and API keys. Never expose secret keys in browser code, source control, or client-visible configuration. Make external requests from the backend where required by the provider's security model. Add clear `.env.example` documentation.

If Google AI Studio generates a different supported stack by default, preserve the architecture and functional requirements while adapting implementation to the available environment.

# 3. Classic professional UI/UX requirements

Create a **classic, standard, professional user interface**. Avoid an overly futuristic, flashy, gaming-style, or cluttered dashboard.

Design direction:
- Light background with white content surfaces.
- Restrained navy, slate, and muted blue accent colours.
- Readable typography and clear visual hierarchy.
- Consistent spacing, alignment, borders, and button styles.
- Simple icons used consistently.
- Practical cards, tables, tabs, forms, filters, and charts.
- Clear labels and helpful empty states.
- Responsive layout for desktop, tablet, and mobile.
- Accessible contrast, keyboard navigation, visible focus states, and semantic HTML.
- Use subtle transitions only where they improve usability.
- Avoid excessive gradients, glassmorphism, huge headings, animated backgrounds, and unnecessary decorative elements.

Create a consistent application shell:
- Left sidebar navigation on desktop.
- Collapsible navigation on smaller screens.
- Top bar with page title, search if relevant, notifications, and profile menu.
- Main content area with clear page headings and breadcrumbs where useful.

Suggested navigation:
1. Dashboard
2. Create Event
3. My Events
4. Event Plans
5. Venues
6. Catering & Food
7. Budget
8. Schedule
9. Tasks
10. Risks & Weather
11. Saved Items
12. AI Planning Assistant
13. Settings / Profile

Use a polished landing page for unauthenticated visitors with:
- EventFlow name and short value proposition.
- Clear “Get Started” and “Sign In” actions.
- A concise explanation of how multi-agent planning works.
- Feature overview.
- A sample event plan preview.
- No fake customer testimonials or invented statistics.

# 4. User accounts and event management

Implement:
- Sign up, sign in, sign out, and password reset.
- User profile with name, email, and preferences.
- Protected application routes.
- Create, view, edit, duplicate, archive, and delete event plans.
- Save progress automatically where practical.
- Store each user's events separately and enforce access control.
- Show recent events and event status on the dashboard.
- Support multiple events per user.

An event should store at least:
- Event name and event type.
- Description and objectives.
- Location (city/area and coordinates where available).
- Start date, end date, and preferred time.
- Expected participant count.
- Total budget and currency.
- Indoor/outdoor preference.
- Venue requirements and facilities.
- Food preferences and dietary requirements.
- Equipment and decoration requirements.
- Additional organiser notes.
- Planning status and timestamps.

# 5. Main event creation workflow

Build a clear, user-friendly event creation wizard. Do not ask the user to fill in every possible detail before they can begin. Use sensible required fields and optional advanced fields.

Suggested steps:

**Step 1 — Event basics**
- Event name.
- Event type (college event, hackathon, workshop, conference, wedding, birthday, corporate event, cultural programme, sports event, seminar, or other).
- Event description/objective.

**Step 2 — Date and participants**
- Start and end dates.
- Expected number of participants.
- Preferred start/end time.

**Step 3 — Location and venue**
- City, area, or address.
- Search radius if applicable.
- Indoor, outdoor, or either.
- Required facilities and capacity.

**Step 4 — Budget and requirements**
- Total budget.
- Food requirements.
- Equipment and decoration needs.
- Accessibility and dietary requirements.
- Other notes.

**Step 5 — Review and generate**
- Show a review of the entered details.
- Let the user edit any section.
- Start AI planning only after the user submits the request.
- Show a clear progress view indicating which agents are working and what information is being retrieved.

Validate dates, participant count, currency, and budget. Do not allow an end date before a start date. Handle missing or contradictory inputs with clear questions.

# 6. Multi-agent AI system

Implement a real orchestrated multi-agent workflow. Do not merely display agent names or simulate collaboration with hardcoded responses.

Use a central **Planning Agent** to:
1. Parse the user's request into structured event requirements.
2. Decide which specialist agents are needed.
3. Send each agent only the relevant structured context.
4. Call the agents' tools and external data services.
5. Collect their structured results.
6. Check for conflicts, missing data, and budget constraints.
7. Ask an agent to revise an unsuitable result when appropriate.
8. Assemble a final event plan.
9. Explain important assumptions and uncertainties.
10. Allow the user to revise the plan through chat or editable forms.

Implement these specialist agents:

## 6.1 Venue Agent
Responsibilities:
- Search for venues near the event location.
- Search for auditoriums, convention centres, banquet halls, hotels, conference centres, community halls, and other relevant venue types.
- Compare location, distance, rating (when supplied), facilities, contact details, and capacity (only when supported by a reliable source).
- Match venues against participant count and requirements.
- Return a ranked shortlist with reasons for suitability.
- Flag missing capacity, rental cost, or availability information.

Tools:
- `search_venues(location, venue_types, radius, requirements)`
- `get_place_details(place_id)`
- `get_place_photos(place_id)`

Use Google Places API when configured. Clearly distinguish:
- Information returned by Places.
- Information taken from an official venue website.
- User-provided information.
- Estimates or information that needs confirmation.

Do not infer a venue's capacity from its photos or rating. Google Places does not reliably provide venue rental prices or confirmed availability. Mark these fields “Not publicly listed” or “Contact venue to confirm” when unknown.

## 6.2 Budget Agent
Responsibilities:
- Estimate and organise event expenses.
- Calculate totals using deterministic code, not mental arithmetic by the language model.
- Allocate the total budget across venue, food, equipment, decoration, transport, marketing, staff, and contingency.
- Compare estimates against the user's budget.
- Identify overspending and suggest practical reductions.
- Recalculate immediately when the user edits quantities, prices, or budget.

Tools:
- `calculate_budget(items, quantities, unit_prices, contingency)`
- `compare_budget_to_limit(total, budget_limit)`
- `suggest_cost_reductions(expenses, budget_limit)`

All calculations must be performed by backend functions and covered by tests. Label unverified amounts as estimates.

## 6.3 Food / Catering Agent
Responsibilities:
- Identify suitable catering options and menu/package ideas.
- Consider event type, participant count, meal type, dietary needs, and budget.
- Provide vegetarian/non-vegetarian options when requested.
- Include breakfast, lunch, dinner, tea, snacks, and refreshments as relevant.
- Calculate per-person and total estimated food costs.
- Show minimum order quantity or service details only when supported by a source.
- Identify allergen and dietary information that must be confirmed with the caterer.

Sources:
- Curated catering dataset stored in the database.
- Public caterer websites or approved search/API integrations when configured.
- User-entered quotations.

Tools:
- `search_catering(location, meal_type, dietary_needs, budget_per_person, participants)`
- `get_catering_packages(provider_id)`
- `estimate_food_cost(package, participant_count)`

Do not invent real caterer names, menu prices, or availability. Clearly label illustrative demo packages as demo data.

## 6.4 Schedule Agent
Responsibilities:
- Generate a realistic schedule based on event type, duration, participant count, and objectives.
- Include session names, start/end times, durations, breaks, meals, setup, registration, and closing.
- Avoid overlapping sessions or impossible transitions.
- Adapt the schedule when the user changes the event duration or activities.
- Support editing, reordering, adding, and deleting schedule items.

Tools:
- `generate_schedule(event_requirements, activities)`
- `validate_schedule(schedule)`
- `revise_schedule(schedule, user_instruction)`

## 6.5 Task Agent
Responsibilities:
- Convert the event plan into actionable tasks.
- Assign suggested roles or responsible people.
- Set deadlines relative to the event date.
- Categorise tasks (venue, catering, technical, marketing, registration, logistics, safety, finance).
- Track pending, in-progress, completed, and overdue tasks.
- Allow users to edit task owners and deadlines.

Tools:
- `generate_tasks(event_plan)`
- `update_task_status(task_id, status)`
- `assign_task(task_id, assignee, due_date)`

Do not invent actual staff members. Use unassigned or suggested role labels until the organiser assigns people.

## 6.6 Risk Agent
Responsibilities:
- Identify risks based on event type, location, date, venue, participant count, and plan.
- For outdoor events, retrieve weather forecasts when forecast data is available for the event date.
- Identify possible rain, heat, wind, or other relevant weather concerns based on the API data.
- Identify operational risks such as overcrowding, insufficient capacity, equipment failure, food allergies, schedule delays, and budget overruns.
- Suggest practical mitigation steps and backup plans.
- Assign risk level with a clear explanation.

Tools:
- `get_weather_forecast(location, date_range)`
- `assess_event_risks(event_requirements, venue, schedule, weather)`
- `suggest_mitigations(risks)`

Use Open-Meteo or another configured weather provider. If the requested event date is beyond the provider's forecast horizon, state that a reliable forecast is not yet available. Do not fabricate future weather.

## 6.7 Planning Agent — final coordinator
Responsibilities:
- Combine specialist results.
- Resolve conflicting assumptions.
- Check capacity against participant count where capacity is known.
- Check that estimated expenses do not exceed the budget without warning.
- Identify incomplete research.
- Generate an executive summary and a practical final plan.
- Include source links and retrieval timestamps.
- Preserve the distinction between confirmed facts, estimates, and unknown information.

# 7. Automatic internet research and data fetching

This is a core requirement.

The user should enter event requirements once. EventFlow should automatically decide which information it needs and fetch it using the relevant tools/APIs. The user should not have to separately request “find venues”, “find food”, or “check weather”.

Implement a backend research/tool layer. Example tools:
- `search_venues()`
- `get_place_details()`
- `get_place_photos()`
- `search_public_web_sources()`
- `fetch_official_page()` (only for permitted, accessible pages)
- `get_weather_forecast()`
- `search_catering()`
- `search_equipment_options()`
- `search_event_templates()`

Use APIs and official sources first where possible. Use approved search integrations for additional public information. Respect provider terms, rate limits, robots/access restrictions, and licensing. Do not scrape sites in ways that violate their terms. Do not claim that a search integration exists until it has actually been configured and tested.

For each fetched record, save:
- Source name.
- Source URL or provider/place identifier.
- Retrieval timestamp.
- Relevant fields retrieved.
- Verification status.
- Whether the value is confirmed, estimated, user-provided, or unknown.

Create a reusable source/provenance model in the database. Show “Last checked” dates on relevant results. Provide a refresh action so the user can fetch updated information.

**Critical data integrity rules:**
- Never fabricate venue names, addresses, phone numbers, ratings, reviews, prices, menus, opening hours, capacity, or availability.
- Do not treat search snippets as confirmed facts.
- Prefer official provider pages and API responses.
- If a field is unavailable, show “Not available” or “Contact provider to confirm”.
- Label all generated or indicative prices as “AI estimate” or “Indicative estimate”.
- Do not imply that an API result confirms a booking.
- Preserve the source URL next to the relevant result.
- Handle API failures and partial results gracefully.
- Show when data was last fetched and allow the user to retry.

If no external search provider is configured, the application must still work using configured APIs and curated datasets. Show a clear notice explaining which sources are connected and which are unavailable. Never pretend that live internet research took place when it did not.

# 8. Relevant images for venues, events, and food

The website must show relevant pictures, not generic decorative images repeated everywhere.

Implement image retrieval as part of the research workflow:

**Venue images**
- Retrieve place photos through Google Places photo resources when available and permitted.
- Where appropriate, use the venue's official website or a licensed image provider.
- Match the image to the exact venue whenever possible.
- Do not use a photo of a different venue as if it belongs to the recommended venue.

**Food images**
- Show images relevant to the actual food category or menu (for example, vegetarian lunch, snacks, buffet, or dessert).
- If the caterer provides genuine menu images, use them with appropriate attribution/links.
- If only a representative food-category image is available, label it as illustrative rather than claiming it is the caterer's actual food.

**Event images**
- Show relevant imagery for the event type (hackathon, seminar, conference, workshop, wedding, cultural event, sports event, etc.).
- Use a licensed image source, an image API, or generated illustrations where configured.
- Label generated or illustrative images appropriately.

**Image handling**
- Store image URL, source/provider, attribution or licence details where required, related record ID, and retrieval date.
- Use appropriate image sizes, lazy loading, responsive crops, and descriptive alt text.
- Include a graceful placeholder if no suitable image is available.
- Avoid broken images, watermarked images, unrelated images, and repeated generic stock photos.
- Do not invent image URLs.
- Respect the provider's image display, attribution, caching, and storage requirements.

Create an image service with functions such as:
- `getVenueImages(placeId)`
- `searchFoodImages(foodQuery)`
- `searchEventImages(eventType)`
- `validateImageSource(imageRecord)`

# 9. Main application pages and features

## 9.1 Dashboard
Show:
- Welcome message.
- Create Event action.
- Total events and active plans.
- Upcoming events.
- Recent planning activity.
- Budget overview for selected events.
- Pending and overdue tasks.
- Recent notifications.
- Quick access to saved venues and plans.

Use real database data. For a new user, show a helpful empty state and a sample walkthrough that is clearly labelled as a demo.

## 9.2 Create Event
Implement the event wizard described above, with validation and a final review screen.

## 9.3 My Events
- List and card views.
- Search and filters by event type, date, status, and location.
- Open, edit, duplicate, archive, and delete actions.
- Show event dates, participant count, budget, and planning status.

## 9.4 Event Plan
Create a complete event workspace with tabs or sections:
- Overview.
- Research results.
- Venue shortlist.
- Catering and food.
- Budget.
- Schedule.
- Tasks.
- Risks and weather.
- Sources and updates.
- AI assistant.

## 9.5 Venue Discovery
- Search by location, venue type, radius, and requirements.
- List/map presentation where mapping is configured.
- Venue image, name, address, distance where available, rating where returned, facilities, contact details, and source.
- Compare selected venues side by side.
- Save/remove from shortlist.
- Show missing information clearly.
- Provide a “Contact venue to confirm” action or contact details only when available.
- Do not provide a fake booking button.

## 9.6 Catering & Food
- Search/filter by meal type, dietary needs, price range, and location.
- Show package/menu information, price per person, estimated total, provider/source, and relevant images.
- Allow comparison and saving.
- Include an editable quantity/participant count.
- Clearly label curated demo data and unverified prices.

## 9.7 Budget Planner
- Expense categories and editable line items.
- Planned, estimated, and confirmed amounts.
- Automatic totals and remaining budget.
- Budget breakdown chart.
- Warnings when the plan exceeds the budget.
- Contingency allocation.
- Export budget as CSV and print-friendly PDF if supported.
- Ensure calculations use tested code functions.

## 9.8 Event Schedule
- Timeline or agenda view.
- Editable activity, start time, end time, duration, and notes.
- Add, edit, delete, and reorder sessions.
- Validate overlaps and event boundaries.
- Regenerate or revise with the Schedule Agent.
- Print/export schedule.

## 9.9 Task Management
- Task list and board view.
- Status, category, assignee/role, due date, and priority.
- Filters for status/category/assignee.
- Mark complete and edit.
- Overdue indicators.
- Task progress summary.

## 9.10 Risks & Weather
- Weather forecast panel when supported by the forecast horizon.
- Risk register with severity, likelihood if used, explanation, and mitigation.
- Indoor/outdoor backup suggestions.
- Clearly identify unavailable forecast information.

## 9.11 AI Planning Assistant
- Chat interface scoped to the selected event.
- Understand instructions such as:
  - “Reduce the budget to ₹60,000.”
  - “Find venues for 200 people.”
  - “Replace the lunch package with a vegetarian option.”
  - “Move the keynote session to the afternoon.”
  - “Add a backup plan in case of rain.”
- Make actual updates to the event plan only after validating the proposed changes.
- Show a concise summary of what changed.
- Ask for confirmation before destructive actions or major changes.
- Retain relevant conversation history per event.
- Do not claim a change was saved unless the database update succeeds.

## 9.12 Notifications
- In-app notifications for task deadlines, overdue tasks, event reminders, research refresh suggestions, and planning warnings.
- Read/unread state.
- Do not send email/SMS unless a provider is configured and the user has consented.

## 9.13 Settings
- Profile.
- Preferences.
- Currency (default INR, but make it configurable).
- Date/time format.
- Connected data sources and API status.
- Account sign-out and account deletion flow.

# 10. Database design

Create a clean, documented schema. Suggested collections/tables:

- `users`
- `events`
- `eventPlans`
- `venues`
- `venueShortlists`
- `caterers`
- `cateringPackages`
- `foodOptions`
- `equipmentItems`
- `budgetItems`
- `scheduleItems`
- `tasks`
- `risks`
- `weatherSnapshots`
- `researchSources`
- `imageAssets`
- `agentRuns`
- `assistantConversations`
- `notifications`
- `savedItems`

Every user-owned record must include the correct owner/user ID and timestamps. Use secure database rules so one user cannot read or modify another user's records. Avoid storing unnecessary personal data.

Store external source data with provenance. Do not overwrite a confirmed user-entered quotation with an unverified fetched estimate.

# 11. API and backend design

Use clean backend modules/services. Suggested endpoints (adapt to the chosen framework):

- `POST /api/events`
- `GET /api/events`
- `GET /api/events/:eventId`
- `PATCH /api/events/:eventId`
- `DELETE /api/events/:eventId`
- `POST /api/events/:eventId/plan`
- `POST /api/events/:eventId/research/refresh`
- `GET /api/events/:eventId/research`
- `GET /api/events/:eventId/venues`
- `GET /api/events/:eventId/catering`
- `GET /api/events/:eventId/budget`
- `PATCH /api/events/:eventId/budget`
- `GET /api/events/:eventId/schedule`
- `PATCH /api/events/:eventId/schedule`
- `GET /api/events/:eventId/tasks`
- `PATCH /api/tasks/:taskId`
- `GET /api/events/:eventId/risks`
- `POST /api/events/:eventId/assistant`

Requirements:
- Validate request bodies on the server.
- Authenticate and authorize every protected endpoint.
- Add rate limiting to costly AI and research endpoints.
- Add sensible timeouts and retries for external providers.
- Handle partial failures without losing successful agent results.
- Log errors safely without logging secrets.
- Return consistent error responses.
- Avoid duplicate agent runs from repeated clicks.
- Use background jobs or a task queue if the environment supports them; otherwise implement a reliable progress/status mechanism.

# 12. Agent orchestration and structured output

Require each agent to return structured JSON matching a defined schema, not unstructured prose alone.

Every agent result should include:
- `status`
- `summary`
- `data`
- `sources`
- `assumptions`
- `warnings`
- `missingInformation`
- `retrievedAt`

Validate AI output against schemas before saving or displaying it. If JSON is invalid, retry safely or return a controlled error. Keep deterministic operations (budget arithmetic, date validation, schedule overlap checks, permission checks) in normal code, not AI prompts.

Record each agent run with:
- Event ID.
- Agent name.
- Start/end time.
- Status.
- Tools invoked.
- Source references.
- Error details (safe, non-secret).
- Result version.

The UI should show useful progress states such as “Finding venues”, “Checking catering options”, “Preparing budget”, “Building schedule”, and “Reviewing risks”. Progress must reflect actual backend work, not a fake timer.

# 13. Data quality, transparency, and safety

This is mandatory throughout the application:
- Separate confirmed data, estimates, illustrative data, and unknown data.
- Show the source and last-fetched time for external facts.
- Never invent or overstate provider availability.
- Never invent prices, venue capacity, ratings, menus, or contact details.
- Do not describe a venue as “best” without explaining the criteria used.
- Show why each recommendation matches the event.
- Ask the organiser to verify important details directly with providers.
- Do not expose API keys or private user data.
- Follow API terms, image licences, privacy rules, and rate limits.
- Give users control over saved events and account data.
- Confirm before irreversible deletion or major changes.

# 14. Search, filters, and comparison

Implement useful search and filtering across:
- Events.
- Venues.
- Catering.
- Saved items.
- Tasks.
- Research sources.

Comparison tables should use consistent fields and show “Unknown” rather than guessing. Allow the user to compare a small shortlist of venues or catering packages.

# 15. Export and reporting

Allow users to produce a professional event plan report containing:
- Event overview.
- Objectives and requirements.
- Recommended venue shortlist.
- Catering plan.
- Budget summary and breakdown.
- Event schedule.
- Task checklist.
- Risk register and mitigation plan.
- Research sources and timestamps.
- Assumptions and items requiring confirmation.

Provide print-friendly layout and PDF/CSV export where supported. Ensure exported reports use the same data shown in the application and identify estimates clearly.

# 16. Testing requirements

Implement tests for:
- Authentication and route protection.
- User data isolation.
- Event creation and editing.
- Required-field and date validation.
- Budget totals, remaining budget, and over-budget warnings.
- Schedule overlap detection.
- Task status updates.
- Agent output schema validation.
- Partial external API failure.
- Missing API keys and demo mode.
- Source/provenance display.
- Image fallback behaviour.
- Permission checks and destructive actions.

Add a small set of clearly labelled seed/demo records so the application can be demonstrated without API keys. Never mix demo records with live research results without clear labels.

# 17. Setup and documentation

Create:
- `README.md` with project overview and setup instructions.
- `.env.example` with required variable names and safe placeholders only.
- Database setup/rules documentation.
- API integration setup instructions.
- Agent architecture explanation.
- How to enable Google Places, Gemini, weather, map, search, and image providers.
- How to run locally and deploy.
- Demo mode explanation.
- Known limitations and provider-specific restrictions.

Do not hardcode secrets. Do not put real API keys in generated files.

# 18. Implementation sequence

Build in this order, while maintaining a working application after each stage:

**Stage 1 — Foundation**
- Set up project structure, design system, routing, responsive application shell, landing page, authentication, and database connection.

**Stage 2 — Core event workflow**
- Build dashboard, event creation wizard, event CRUD, event workspace, and persistence.

**Stage 3 — Research integrations**
- Implement backend provider adapters for Google Places, weather, web search (if configured), and image retrieval.
- Add source tracking, timestamps, caching where permitted, and graceful fallbacks.

**Stage 4 — Agent system**
- Implement Planning Agent and specialist agents.
- Add tool calling, structured output schemas, validation, run tracking, and real progress status.

**Stage 5 — Planning modules**
- Implement venue discovery, catering, budget, schedule, tasks, and risk management.

**Stage 6 — AI assistant**
- Add event-aware chat and validated plan modifications.

**Stage 7 — Images, maps, exports, and polish**
- Add relevant images, map/list view, comparisons, reports, accessibility, and responsive refinements.

**Stage 8 — Testing and final review**
- Run tests, fix errors, verify every route and interaction, and document setup.

Do not stop after Stage 1 or provide only a plan. Continue implementing the actual application. If the environment limits the amount of work possible in one generation, complete a working vertical slice first and then continue through the remaining stages without replacing implemented features with placeholders.

# 19. Definition of done

The project is complete only when:

- A user can register/sign in and create an event.
- Event details are saved in the database.
- One event request triggers the Planning Agent to coordinate relevant specialist agents.
- The agents call configured external tools/APIs when needed.
- Venue research can return real Places results when configured.
- Weather data can be fetched when supported by the forecast horizon.
- Catering data is retrieved from a real configured source or a clearly labelled curated dataset.
- Relevant venue, food, and event images appear with source/illustrative labels.
- Budget calculations are correct and editable.
- A useful schedule, task list, and risk register are generated.
- Sources, timestamps, assumptions, estimates, and unknown fields are visible.
- Users can revise plans through forms and the AI assistant.
- Data persists across refreshes and sessions.
- Users cannot access another user's private event data.
- The application works in demo mode when external keys are absent, without pretending demo data is live.
- Core tests pass.
- Setup and API configuration are documented.

# 20. Final instruction to Google AI Studio

Start by inspecting the generated project environment and choosing the supported implementation approach. Then implement EventFlow as a complete, cohesive application.

Before finishing:
1. Run the application and inspect every page.
2. Fix build errors, runtime errors, broken links, and non-functional controls.
3. Verify that forms save real data.
4. Verify that agent actions call real backend functions and configured providers.
5. Verify that images match their associated venue, food, or event category and have appropriate labels.
6. Verify that missing keys and provider failures produce honest, useful messages.
7. Verify that calculations and schedule validation are deterministic and tested.
8. Ensure the UI follows the classic professional design described above.
9. Provide a concise implementation summary, setup steps, required environment variables, and a list of integrations that still require API keys or external configuration.

**Prioritise a genuinely working, transparent event-planning system over a visually impressive but non-functional mockup.**
