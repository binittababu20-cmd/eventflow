import 'dotenv/config';
import express, { type NextFunction, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  normalizeEmail,
  validateEventDates,
  validateEventInput,
  validateMemberSignupInput,
  validateRegistrationInput,
} from './shared/planningMath.ts';
import type { EventRecord, NotificationRecord, SavedItemRecord } from './shared/types.ts';
import {
  CURATED_CATERING_CATALOG,
  CURATED_EQUIPMENT_CATALOG,
  buildSampleWalkthroughBundle,
} from './server/datasets.ts';
import {
  runAssistantTurn,
  runMultiAgentPlan,
  runScheduleRevisionAgent,
} from './server/agents.ts';
import {
  fetchWeatherForecast,
  getProviderStatus,
  searchPublicWebSources,
  searchVenues,
} from './server/researchTools.ts';
import {
  getPublicEmailMetadata,
  isEmailServiceConfigured,
  sendRegistrationConfirmationEmail,
  sendSmtpTestEmail,
  verifySmtpConnection,
} from './server/emailService.ts';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  authenticateAdminCredentials,
  authenticateMemberCredentials,
  createNotificationDb,
  deleteEventRecord,
  deleteRegistrationRecord,
  deleteSavedItemDb,
  getDb,
  getEventById,
  getEventWorkspaceJson,
  getPublicEventWithCount,
  getRegistrationByEventAndCode,
  getRegistrationById,
  listAllEvents,
  listAllRegistrations,
  listMemberRegistrations,
  listNotificationsDb,
  listPublicEventsWithCounts,
  listSavedItemsDb,
  markNotificationReadDb,
  registerForEventInDb,
  registerMemberAccount,
  revokeSessionRecord,
  saveEventRecord,
  saveEventWorkspaceJson,
  saveItemDb,
  updateRegistrationEmailResultInDb,
} from './server/database.ts';
import {
  type RoleAuthedRequest,
  clearSessionCookie,
  extractAuthUserFromRequest,
  requireBackendAuth,
  requireRole,
  setSessionCookie,
  signAuthToken,
} from './server/authService.ts';

const PORT = 3000;

// Sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: RoleAuthedRequest, res: Response, next: NextFunction) => {
    const key = `${req.authUser?.id || req.ip}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a moment and try again.',
      });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

const EventPayloadSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().min(1).max(128).optional(),
  name: z.string().min(2).max(180),
  eventType: z.string().min(2).max(80),
  description: z.string().max(2000).optional().default(''),
  location: z.string().min(2).max(200),
  venueName: z.string().max(220).optional().default(''),
  searchRadiusKm: z.number().min(1).max(200).optional().default(15),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().max(10).optional().default('09:00'),
  endTime: z.string().max(10).optional().default('17:00'),
  participantCount: z.number().int().min(1).max(100000),
  totalBudget: z.number().min(0).max(1000000000),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional().default('INR'),
  indoorOutdoor: z.enum(['indoor', 'outdoor', 'either']).optional().default('either'),
  venueRequirements: z.string().max(1000).optional().default(''),
  foodRequirements: z.string().max(1000).optional().default(''),
  dietaryNotes: z.string().max(600).optional().default(''),
  equipmentNeeds: z.string().max(1000).optional().default(''),
  organiserNotes: z.string().max(2000).optional().default(''),
  status: z.enum(['draft', 'planning', 'planned', 'archived']).optional().default('planning'),
});

// Track active planning runs per event to prevent duplicate concurrent executions
const activePlanRuns = new Set<string>();

export function createApp(customDbPath?: string) {
  getDb(customDbPath);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Public health & provider status (no secrets exposed)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      providers: {
        ...getProviderStatus(),
        ...getPublicEmailMetadata(),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // =========================================================================
  // ROLE-BASED AUTHENTICATION & SESSION ENDPOINTS
  // =========================================================================

  // Admin Login Only (No Admin Registration / Signup)
  app.post('/api/auth/admin/login', rateLimit(20, 60_000), (req, res) => {
    const schema = z.object({
      adminId: z.string().trim().min(1, 'Admin ID is required.').max(64),
      password: z.string().min(1, 'Password is required.').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter both Admin ID and password.' });
      return;
    }

    try {
      const user = authenticateAdminCredentials(parsed.data.adminId, parsed.data.password);
      const token = signAuthToken(user);
      setSessionCookie(res, token);
      res.setHeader('X-Session-Id', user.sessionId);
      res.json({
        token,
        sessionId: user.sessionId,
        user,
      });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to authenticate administrator.' });
    }
  });

  // Event Member Registration (hashes password with bcrypt, prevents duplicate email)
  app.post('/api/auth/member/register', rateLimit(15, 60_000), (req, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(254),
      phone: z.string().trim().min(5).max(30),
      password: z.string().min(6).max(128),
      confirmPassword: z.string().min(6).max(128),
    });

    const parsed = schema.safeParse(req.body);
    const fieldErrors = validateMemberSignupInput({
      fullName: typeof req.body?.fullName === 'string' ? req.body.fullName : '',
      email: typeof req.body?.email === 'string' ? req.body.email : '',
      phone: typeof req.body?.phone === 'string' ? req.body.phone : '',
      password: typeof req.body?.password === 'string' ? req.body.password : '',
      confirmPassword:
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '',
    });

    if (!parsed.success || Object.keys(fieldErrors).length > 0) {
      const firstError = Object.values(fieldErrors)[0] || 'Please fix the highlighted registration fields.';
      res.status(400).json({
        error: firstError,
        fieldErrors,
      });
      return;
    }

    try {
      const member = registerMemberAccount({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone,
        password: parsed.data.password,
      });
      res.status(201).json({
        message: 'Account created successfully. Please sign in with your email and password.',
        member,
      });
    } catch (err) {
      if (err instanceof ConflictError) {
        res.status(409).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to complete member registration.' });
    }
  });

  // Event Member Login
  app.post('/api/auth/member/login', rateLimit(25, 60_000), (req, res) => {
    const schema = z.object({
      email: z.string().trim().email('Please enter a valid email address.').max(254),
      password: z.string().min(1, 'Password is required.').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address and password.' });
      return;
    }

    try {
      const user = authenticateMemberCredentials(parsed.data.email, parsed.data.password);
      const token = signAuthToken(user);
      setSessionCookie(res, token);
      res.setHeader('X-Session-Id', user.sessionId);
      res.json({
        token,
        sessionId: user.sessionId,
        user,
      });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to authenticate member.' });
    }
  });

  // Current Authenticated Session Check
  app.get('/api/auth/me', (req, res) => {
    const user = extractAuthUserFromRequest(req);
    if (!user) {
      res.status(401).json({ authenticated: false, error: 'Not authenticated.' });
      return;
    }
    res.setHeader('X-Session-Id', user.sessionId);
    res.json({
      authenticated: true,
      sessionId: user.sessionId,
      user,
    });
  });

  // Logout (revokes server session ID and clears cookie)
  app.post('/api/auth/logout', (req, res) => {
    const user = extractAuthUserFromRequest(req);
    if (user?.sessionId) {
      revokeSessionRecord(user.sessionId);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // =========================================================================
  // PUBLIC READ-ONLY ROUTES (No PII)
  // =========================================================================

  app.get('/api/demo/sample-plan', (_req, res) => {
    res.json(buildSampleWalkthroughBundle());
  });

  app.get('/api/public/events', (_req, res) => {
    const open = listPublicEventsWithCounts().filter((e) => e.registrationOpen);
    res.json({ events: open });
  });

  app.get('/api/public/events/:eventId', (req, res) => {
    const eventId = String(req.params.eventId || '').slice(0, 128);
    if (!/^[a-zA-Z0-9_-]+$/.test(eventId)) {
      res.status(400).json({ error: 'Invalid event ID.' });
      return;
    }
    const pub = getPublicEventWithCount(eventId);
    if (!pub) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    res.json({ event: pub });
  });

  // Curated catalog endpoints
  app.get('/api/catalog/catering', (req, res) => {
    const queryStr = String(req.query.q || '').toLowerCase();
    const dietary = String(req.query.dietary || '').toLowerCase();
    const items = CURATED_CATERING_CATALOG.filter((item) => {
      const matchesQ =
        !queryStr ||
        item.packageName.toLowerCase().includes(queryStr) ||
        item.menuSummary.toLowerCase().includes(queryStr) ||
        item.mealType.toLowerCase().includes(queryStr);
      const matchesDietary =
        !dietary ||
        dietary === 'all' ||
        item.dietaryTags.some((t) => t.toLowerCase().includes(dietary));
      return matchesQ && matchesDietary;
    });
    res.json({
      items,
      verificationStatus: 'demo_data',
      sourceName: 'EventFlow Curated Catering Catalog (Illustrative Demo Data)',
    });
  });

  app.get('/api/catalog/equipment', (_req, res) => {
    res.json({
      items: CURATED_EQUIPMENT_CATALOG,
      verificationStatus: 'demo_data',
      sourceName: 'EventFlow Curated Equipment Reference (Indicative Demo Data)',
    });
  });

  // Secure server-side Google Places photo proxy
  app.get('/api/places/photo', async (req, res) => {
    const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
    const name = String(req.query.name || '');
    if (!apiKey || !/^places\/[a-zA-Z0-9_-]+\/photos\/[a-zA-Z0-9_-]+$/.test(name)) {
      res.status(404).end();
      return;
    }
    try {
      const upstream = await fetch(
        `https://places.googleapis.com/v1/${name}/media?maxWidthPx=800&key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      const arrayBuf = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).end();
    }
  });

  // =========================================================================
  // ADMIN-ONLY DASHBOARD & EVENT MANAGEMENT ROUTES
  // =========================================================================

  app.get('/api/admin/bootstrap', requireBackendAuth, requireRole('admin'), (req: RoleAuthedRequest, res) => {
    const adminId = req.authUser!.id;
    res.json({
      events: listAllEvents(),
      publicEvents: listPublicEventsWithCounts(),
      registrations: listAllRegistrations(),
      savedItems: listSavedItemsDb(adminId),
      notifications: listNotificationsDb(adminId),
    });
  });

  app.get('/api/admin/events', requireBackendAuth, requireRole('admin'), (_req, res) => {
    res.json({
      events: listAllEvents(),
      publicEvents: listPublicEventsWithCounts(),
    });
  });

  app.post('/api/admin/events', requireBackendAuth, requireRole('admin'), (req: RoleAuthedRequest, res) => {
    const parsed = EventPayloadSchema.safeParse(req.body?.event ?? req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event details.', details: parsed.error.flatten() });
      return;
    }
    const fieldErrors = validateEventInput(parsed.data);
    if (Object.keys(fieldErrors).length > 0) {
      res.status(400).json({ error: Object.values(fieldErrors)[0], fieldErrors });
      return;
    }

    const saved = saveEventRecord({
      ...parsed.data,
      ownerId: req.authUser!.id,
    } as EventRecord);

    if (req.body?.workspace) {
      saveEventWorkspaceJson(saved.id, req.body.workspace);
    }

    const publicEvent = getPublicEventWithCount(saved.id);
    res.status(201).json({ event: saved, publicEvent });
  });

  app.put('/api/admin/events/:eventId', requireBackendAuth, requireRole('admin'), (req: RoleAuthedRequest, res) => {
    const eventId = String(req.params.eventId || '').slice(0, 128);
    const existing = getEventById(eventId);
    if (!existing) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    const merged: EventRecord = {
      ...existing,
      ...(req.body?.event ?? req.body),
      id: existing.id,
      ownerId: existing.ownerId,
    };

    const parsed = EventPayloadSchema.safeParse(merged);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event update payload.', details: parsed.error.flatten() });
      return;
    }
    const fieldErrors = validateEventInput(parsed.data);
    if (Object.keys(fieldErrors).length > 0) {
      res.status(400).json({ error: Object.values(fieldErrors)[0], fieldErrors });
      return;
    }

    const updated = saveEventRecord(parsed.data as EventRecord);
    const publicEvent = getPublicEventWithCount(updated.id);
    res.json({ event: updated, publicEvent });
  });

  app.delete('/api/admin/events/:eventId', requireBackendAuth, requireRole('admin'), (req, res) => {
    const eventId = String(req.params.eventId || '').slice(0, 128);
    const deleted = deleteEventRecord(eventId);
    if (!deleted) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    res.json({ deleted: true, eventId });
  });

  app.post('/api/admin/events/load-sample', requireBackendAuth, requireRole('admin'), (req: RoleAuthedRequest, res) => {
    const adminId = req.authUser!.id;
    const sample = buildSampleWalkthroughBundle();
    const newId = `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const eventRecord: EventRecord = {
      ...sample.event,
      id: newId,
      ownerId: adminId,
      venueName: sample.venues[0]?.name || sample.event.location,
      status: 'planned',
    };

    const savedEvent = saveEventRecord(eventRecord);
    const bundle = {
      ...sample,
      plan: { ...sample.plan, eventId: newId, ownerId: adminId },
      venues: sample.venues.map((v) => ({ ...v, eventId: newId, ownerId: adminId })),
      catering: sample.catering.map((c) => ({ ...c, eventId: newId, ownerId: adminId })),
      budgetItems: sample.budgetItems.map((b) => ({ ...b, eventId: newId, ownerId: adminId })),
      scheduleItems: sample.scheduleItems.map((s) => ({ ...s, eventId: newId, ownerId: adminId })),
      tasks: sample.tasks.map((t) => ({ ...t, eventId: newId, ownerId: adminId })),
      risks: sample.risks.map((r) => ({ ...r, eventId: newId, ownerId: adminId })),
      researchSources: sample.researchSources.map((rs) => ({ ...rs, eventId: newId, ownerId: adminId })),
      weatherSnapshot: { ...sample.weatherSnapshot, eventId: newId, ownerId: adminId },
      agentRuns: sample.agentRuns.map((ar) => ({ ...ar, eventId: newId, ownerId: adminId })),
      assistantMessages: [],
    };
    saveEventWorkspaceJson(newId, bundle);

    const notif: NotificationRecord = {
      id: `ntf_${Date.now().toString(36)}`,
      ownerId: adminId,
      eventId: newId,
      title: 'Sample Walkthrough Loaded',
      message: `${savedEvent.name} was added to your Admin workspace.`,
      category: 'system',
      read: false,
    };
    createNotificationDb(notif);

    res.status(201).json({
      event: savedEvent,
      publicEvent: getPublicEventWithCount(newId),
      bundle,
      notification: notif,
    });
  });

  app.get('/api/admin/events/:eventId/workspace', requireBackendAuth, requireRole('admin'), (req, res) => {
    const eventId = String(req.params.eventId || '').slice(0, 128);
    const ev = getEventById(eventId);
    if (!ev) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    res.json({ workspace: getEventWorkspaceJson(eventId) });
  });

  app.put('/api/admin/events/:eventId/workspace', requireBackendAuth, requireRole('admin'), (req, res) => {
    const eventId = String(req.params.eventId || '').slice(0, 128);
    const ev = getEventById(eventId);
    if (!ev) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    const workspace = req.body?.workspace;
    if (!workspace || typeof workspace !== 'object') {
      res.status(400).json({ error: 'Workspace payload is required.' });
      return;
    }
    saveEventWorkspaceJson(eventId, workspace);

    // Sync shortlisted venue name if present
    if (Array.isArray(workspace.venues)) {
      const shortlisted = workspace.venues.find((v: { isShortlisted?: boolean; name?: string }) => v?.isShortlisted) || workspace.venues[0];
      if (shortlisted?.name && shortlisted.name !== ev.venueName) {
        saveEventRecord({ ...ev, venueName: String(shortlisted.name).slice(0, 220) });
      }
    }

    res.json({ ok: true, publicEvent: getPublicEventWithCount(eventId) });
  });

  // Admin Registration Management
  app.get('/api/admin/registrations', requireBackendAuth, requireRole('admin'), (req, res) => {
    const eventId = typeof req.query.eventId === 'string' && req.query.eventId !== 'all' ? req.query.eventId : undefined;
    res.json({
      registrations: listAllRegistrations(eventId),
      publicEvents: listPublicEventsWithCounts(),
    });
  });

  app.delete('/api/admin/registrations/:registrationId', requireBackendAuth, requireRole('admin'), (req, res) => {
    const regId = String(req.params.registrationId || '').slice(0, 128);
    const outcome = deleteRegistrationRecord(regId);
    if (!outcome.deleted) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }
    res.json({
      deleted: true,
      registrationId: regId,
      publicEvent: outcome.eventId ? getPublicEventWithCount(outcome.eventId) : null,
    });
  });

  app.post(
    '/api/admin/registrations/:registrationId/resend-email',
    requireBackendAuth,
    requireRole('admin'),
    rateLimit(15, 60_000),
    async (req, res) => {
      const regId = String(req.params.registrationId || '').slice(0, 128);
      const reg = getRegistrationById(regId);
      if (!reg) {
        res.status(404).json({ error: 'Registration not found.' });
        return;
      }
      const ev = getEventById(reg.eventId);
      if (!ev) {
        res.status(404).json({ error: 'Associated event not found.' });
        return;
      }

      console.info(
        `[EmailService] Admin manually requested confirmation email resend for registration ${reg.registrationCode} (${reg.email}).`
      );
      const delivery = await sendRegistrationConfirmationEmail({
        eventId: ev.id,
        fullName: reg.fullName,
        email: reg.email,
        phone: reg.phone,
        department: reg.department || '',
        registrationCode: reg.registrationCode,
        eventName: ev.name,
        eventDescription: ev.description || '',
        startDate: ev.startDate,
        endDate: ev.endDate,
        startTime: ev.startTime || '',
        endTime: ev.endTime || '',
        venue: ev.venueName || ev.location,
      });

      updateRegistrationEmailResultInDb(reg.id, delivery);
      res.json({
        delivery,
        registration: getRegistrationById(reg.id),
      });
    }
  );

  // Admin Gmail SMTP Verification & Test Email Endpoints
  app.post(
    '/api/admin/email/verify',
    requireBackendAuth,
    requireRole('admin'),
    rateLimit(15, 60_000),
    async (_req, res) => {
      const verification = await verifySmtpConnection();
      res.json(verification);
    }
  );

  app.post(
    '/api/admin/email/test',
    requireBackendAuth,
    requireRole('admin'),
    rateLimit(10, 60_000),
    async (req, res) => {
      const schema = z.object({
        recipientEmail: z.string().trim().email('Please enter a valid recipient email address.').max(254),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please enter a valid recipient email address.' });
        return;
      }
      const outcome = await sendSmtpTestEmail(parsed.data.recipientEmail);
      res.json(outcome);
    }
  );

  // Admin Saved Items & Notifications
  app.post('/api/admin/saved-items', requireBackendAuth, requireRole('admin'), (req: RoleAuthedRequest, res) => {
    const item = req.body?.item as SavedItemRecord | undefined;
    if (!item?.id || !item?.title) {
      res.status(400).json({ error: 'Valid saved item is required.' });
      return;
    }
    const clean: SavedItemRecord = { ...item, ownerId: req.authUser!.id };
    saveItemDb(clean);
    res.status(201).json({ item: clean });
  });

  app.delete('/api/admin/saved-items/:id', requireBackendAuth, requireRole('admin'), (req, res) => {
    deleteSavedItemDb(String(req.params.id || '').slice(0, 128));
    res.json({ ok: true });
  });

  app.post('/api/admin/notifications', requireBackendAuth, requireRole('admin'), (req: RoleAuthedRequest, res) => {
    const notif = req.body?.notification as NotificationRecord | undefined;
    if (!notif?.id || !notif?.title || !notif?.message) {
      res.status(400).json({ error: 'Valid notification is required.' });
      return;
    }
    const clean: NotificationRecord = { ...notif, ownerId: req.authUser!.id };
    createNotificationDb(clean);
    res.status(201).json({ notification: clean });
  });

  app.post('/api/admin/notifications/:id/read', requireBackendAuth, requireRole('admin'), (req, res) => {
    markNotificationReadDb(String(req.params.id || '').slice(0, 128));
    res.json({ ok: true });
  });

  // =========================================================================
  // MEMBER ROUTES & EVENT REGISTRATION
  // =========================================================================

  app.get('/api/member/events', requireBackendAuth, requireRole('member', 'admin'), (req: RoleAuthedRequest, res) => {
    const openEvents = listPublicEventsWithCounts().filter((e) => e.registrationOpen);
    const myRegs =
      req.authUser!.role === 'member'
        ? listMemberRegistrations(req.authUser!.id, req.authUser!.email)
        : [];
    const registeredEventIds = Array.from(new Set(myRegs.map((r) => r.eventId)));
    res.json({
      events: openEvents,
      registeredEventIds,
    });
  });

  app.get('/api/member/registrations', requireBackendAuth, requireRole('member'), (req: RoleAuthedRequest, res) => {
    const regs = listMemberRegistrations(req.authUser!.id, req.authUser!.email);
    res.json({ registrations: regs });
  });

  // Transactional Event Registration + Automatic Confirmation Email
  app.post(
    '/api/events/:eventId/register',
    requireBackendAuth,
    requireRole('member', 'admin'),
    rateLimit(20, 60_000),
    async (req: RoleAuthedRequest, res) => {
      const eventId = String(req.params.eventId || '').slice(0, 128);
      if (!/^[a-zA-Z0-9_-]+$/.test(eventId)) {
        res.status(400).json({ error: 'Invalid event ID.' });
        return;
      }

      const fullName = String(req.body?.fullName || '');
      const email = normalizeEmail(String(req.body?.email || ''));
      const phone = String(req.body?.phone || '');
      const department = typeof req.body?.department === 'string' ? req.body.department : '';

      const fieldErrors = validateRegistrationInput({ fullName, email, phone, department });
      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: Object.values(fieldErrors)[0],
          fieldErrors,
        });
        return;
      }

      let dbOutcome;
      try {
        dbOutcome = registerForEventInDb({
          eventId,
          submittedByUid: req.authUser!.id,
          memberId: req.authUser!.role === 'member' ? req.authUser!.id : undefined,
          fullName,
          email,
          phone,
          department,
        });
      } catch (err) {
        if (err instanceof NotFoundError) {
          res.status(404).json({ error: err.message });
          return;
        }
        if (err instanceof ConflictError) {
          res.status(409).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Unable to save registration.' });
        return;
      }

      // Send confirmation email strictly AFTER successful DB registration
      let emailResult;
      try {
        emailResult = await sendRegistrationConfirmationEmail({
          eventId: dbOutcome.publicEvent.id,
          fullName: dbOutcome.registration.fullName,
          email: dbOutcome.registration.email,
          phone: dbOutcome.registration.phone,
          department: dbOutcome.registration.department,
          registrationCode: dbOutcome.registration.registrationCode,
          eventName: dbOutcome.publicEvent.name,
          eventDescription: dbOutcome.publicEvent.description,
          startDate: dbOutcome.publicEvent.startDate,
          endDate: dbOutcome.publicEvent.endDate,
          startTime: dbOutcome.publicEvent.startTime,
          endTime: dbOutcome.publicEvent.endTime,
          venue: dbOutcome.publicEvent.venueName || dbOutcome.publicEvent.location,
        });
      } catch (mailErr) {
        emailResult = {
          delivered: false,
          status: 'failed' as const,
          reason:
            mailErr instanceof Error
              ? `Email delivery could not be completed (${mailErr.message}). Your registration remains saved.`
              : 'Email delivery failed, but your registration remains saved.',
          providerConfigured: false,
        };
      }

      updateRegistrationEmailResultInDb(dbOutcome.registration.id, emailResult);
      const savedReg = getRegistrationById(dbOutcome.registration.id) || {
        ...dbOutcome.registration,
        emailStatus: emailResult.status,
        emailMessageId: emailResult.messageId,
        emailError: emailResult.status === 'failed' ? emailResult.reason : undefined,
      };

      res.status(201).json({
        registration: savedReg,
        publicEvent: dbOutcome.publicEvent,
        emailResult,
      });
    }
  );

  // =========================================================================
  // ADMIN-ONLY MULTI-AGENT PLANNING & AI ENDPOINTS
  // =========================================================================

  app.post('/api/venues/search', requireBackendAuth, requireRole('admin'), rateLimit(15, 60_000), async (req: RoleAuthedRequest, res) => {
    const schema = z.object({
      location: z.string().min(2).max(200),
      eventType: z.string().min(2).max(80),
      venueRequirements: z.string().max(1000).optional(),
      indoorOutdoor: z.enum(['indoor', 'outdoor', 'either']).default('either'),
      participantCount: z.number().int().min(1).max(100000).default(100),
      radiusKm: z.number().min(1).max(200).optional().default(15),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid venue search parameters.', details: parsed.error.flatten() });
      return;
    }
    const result = await searchVenues(parsed.data);
    res.json(result);
  });

  app.post('/api/weather/forecast', requireBackendAuth, requireRole('admin'), rateLimit(20, 60_000), async (req: RoleAuthedRequest, res) => {
    const schema = z.object({
      location: z.string().min(2).max(200),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid weather query parameters.' });
      return;
    }
    const dateVal = validateEventDates(parsed.data.startDate, parsed.data.endDate);
    if (!dateVal.valid) {
      res.status(400).json({ error: dateVal.error });
      return;
    }
    const forecast = await fetchWeatherForecast(parsed.data.location, parsed.data.startDate, parsed.data.endDate);
    res.json(forecast);
  });

  app.post(
    '/api/events/:eventId/plan/stream',
    requireBackendAuth,
    requireRole('admin'),
    rateLimit(10, 60_000),
    async (req: RoleAuthedRequest, res) => {
      const parsed = EventPayloadSchema.safeParse(req.body?.event);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid event details.', details: parsed.error.flatten() });
        return;
      }
      const event = { ...parsed.data, ownerId: req.authUser!.id } as EventRecord;
      const fieldErrors = validateEventInput(event);
      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({ error: 'Event validation failed.', fieldErrors });
        return;
      }
      if (activePlanRuns.has(event.id)) {
        res.status(409).json({ error: 'A planning run is already in progress for this event.' });
        return;
      }

      const planVersion = Number(req.body?.planVersion) || 1;
      activePlanRuns.add(event.id);

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const sendEvent = (eventName: string, data: unknown) => {
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      try {
        const bundle = await runMultiAgentPlan(event, planVersion, (progress) => {
          sendEvent('progress', progress);
        });
        saveEventRecord({
          ...event,
          status: 'planned',
          venueName: bundle.venues[0]?.name || event.venueName || event.location,
        });
        saveEventWorkspaceJson(event.id, bundle);
        sendEvent('complete', bundle);
      } catch (err) {
        sendEvent('error', {
          error: err instanceof Error ? err.message : 'Multi-agent planning failed.',
        });
      } finally {
        activePlanRuns.delete(event.id);
        res.end();
      }
    }
  );

  app.post('/api/events/:eventId/plan', requireBackendAuth, requireRole('admin'), rateLimit(10, 60_000), async (req: RoleAuthedRequest, res) => {
    const parsed = EventPayloadSchema.safeParse(req.body?.event);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event details.' });
      return;
    }
    const event = { ...parsed.data, ownerId: req.authUser!.id } as EventRecord;
    const fieldErrors = validateEventInput(event);
    if (Object.keys(fieldErrors).length > 0) {
      res.status(400).json({ error: 'Event validation failed.', fieldErrors });
      return;
    }
    if (activePlanRuns.has(event.id)) {
      res.status(409).json({ error: 'A planning run is already in progress for this event.' });
      return;
    }

    activePlanRuns.add(event.id);
    try {
      const bundle = await runMultiAgentPlan(event, Number(req.body?.planVersion) || 1);
      saveEventRecord({
        ...event,
        status: 'planned',
        venueName: bundle.venues[0]?.name || event.venueName || event.location,
      });
      saveEventWorkspaceJson(event.id, bundle);
      res.json(bundle);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Planning failed.' });
    } finally {
      activePlanRuns.delete(event.id);
    }
  });

  app.post('/api/events/:eventId/research/refresh', requireBackendAuth, requireRole('admin'), rateLimit(12, 60_000), async (req, res) => {
    const parsed = EventPayloadSchema.safeParse(req.body?.event);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid event payload required.' });
      return;
    }
    const event = parsed.data as EventRecord;
    const [venuesRes, weatherRes, webSources] = await Promise.all([
      searchVenues({
        location: event.location,
        eventType: event.eventType,
        venueRequirements: event.venueRequirements,
        indoorOutdoor: event.indoorOutdoor,
        participantCount: event.participantCount,
        radiusKm: event.searchRadiusKm,
      }),
      fetchWeatherForecast(event.location, event.startDate, event.endDate),
      searchPublicWebSources(`${event.eventType} venues catering logistics ${event.location}`),
    ]);

    res.json({
      venues: venuesRes.venues,
      warnings: venuesRes.warnings,
      weatherSnapshot: weatherRes,
      sources: [...venuesRes.sources, ...webSources],
      refreshedAt: new Date().toISOString(),
    });
  });

  app.post('/api/events/:eventId/schedule/revise', requireBackendAuth, requireRole('admin'), rateLimit(15, 60_000), async (req, res) => {
    const eventParsed = EventPayloadSchema.safeParse(req.body?.event);
    const instruction = String(req.body?.instruction || '').trim();
    const currentSchedule = Array.isArray(req.body?.currentSchedule) ? req.body.currentSchedule : [];
    if (!eventParsed.success || !instruction) {
      res.status(400).json({ error: 'Valid event, schedule, and revision instruction required.' });
      return;
    }
    const result = await runScheduleRevisionAgent({
      event: eventParsed.data as EventRecord,
      currentSchedule,
      instruction,
    });
    res.json(result);
  });

  app.post('/api/events/:eventId/assistant', requireBackendAuth, requireRole('admin'), rateLimit(20, 60_000), async (req, res) => {
    const eventParsed = EventPayloadSchema.safeParse(req.body?.event);
    const message = String(req.body?.message || '').trim();
    if (!eventParsed.success || !message) {
      res.status(400).json({ error: 'Valid event and non-empty message required.' });
      return;
    }
    const result = await runAssistantTurn({
      event: eventParsed.data as EventRecord,
      message,
      history: Array.isArray(req.body?.history) ? req.body.history : [],
      budgetItems: Array.isArray(req.body?.budgetItems) ? req.body.budgetItems : [],
      scheduleItems: Array.isArray(req.body?.scheduleItems) ? req.body.scheduleItems : [],
      catering: Array.isArray(req.body?.catering) ? req.body.catering : [],
    });
    res.json(result);
  });

  app.post(
    '/api/events/:eventId/registrations/send-confirmation',
    requireBackendAuth,
    requireRole('admin'),
    rateLimit(15, 60_000),
    async (req, res) => {
      const schema = z.object({
        fullName: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(254),
        phone: z.string().trim().min(5).max(30),
        department: z.string().trim().max(160).optional().default(''),
        registrationCode: z.string().trim().min(4).max(40),
        eventName: z.string().trim().min(1).max(180),
        eventDescription: z.string().trim().max(2000).optional().default(''),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        startTime: z.string().trim().max(10).optional().default(''),
        endTime: z.string().trim().max(10).optional().default(''),
        venue: z.string().trim().min(1).max(240),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid confirmation email payload.',
          details: parsed.error.flatten(),
        });
        return;
      }

      const eventId = String(req.params.eventId || '').slice(0, 128);
      if (!/^[a-zA-Z0-9_-]+$/.test(eventId)) {
        res.status(400).json({ error: 'Invalid event ID.' });
        return;
      }

      const existing = getRegistrationByEventAndCode(eventId, parsed.data.registrationCode);
      const forceManualResend = Boolean(req.body?.forceManualResend);
      if (existing && existing.emailStatus === 'sent' && !forceManualResend) {
        res.json({
          delivered: true,
          status: 'sent',
          messageId: existing.emailMessageId,
          reason:
            'Confirmation email was already delivered for this registration. Use Admin Resend if you want to resend manually.',
          providerConfigured: isEmailServiceConfigured(),
        });
        return;
      }

      const result = await sendRegistrationConfirmationEmail({
        ...parsed.data,
        eventId,
      });
      if (existing) {
        updateRegistrationEmailResultInDb(existing.id, result);
      }
      res.json(result);
    }
  );

  return app;
}

async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EventFlow server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VITEST !== 'true') {
  void startServer();
}
