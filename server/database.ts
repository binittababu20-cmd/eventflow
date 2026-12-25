import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { normalizeEmail } from '../shared/planningMath.ts';
import type {
  AuthUser,
  EventRecord,
  EventRegistrationRecord,
  MemberRegistrationItem,
  NotificationRecord,
  PlanningResultBundle,
  PublicEventRecord,
  RegistrationEmailResult,
  SavedItemRecord,
  UserRole,
} from '../shared/types.ts';

export class ConflictError extends Error {
  statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class UnauthorizedError extends Error {
  statusCode = 401;
  constructor(message: string) {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class NotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

interface UserRow {
  id: string;
  role: UserRole;
  username: string | null;
  email: string | null;
  full_name: string;
  phone: string | null;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

interface EventRow {
  id: string;
  owner_id: string;
  name: string;
  event_type: string;
  description: string;
  location: string;
  venue_name: string;
  search_radius_km: number;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  participant_count: number;
  total_budget: number;
  currency: string;
  indoor_outdoor: string;
  venue_requirements: string;
  food_requirements: string;
  dietary_notes: string;
  equipment_needs: string;
  organiser_notes: string;
  status: string;
  created_at: string;
  updated_at: string;
}

let dbInstance: DatabaseSync | null = null;
let initializedPath: string | null = null;

function resolveDbPath(customPath?: string): string {
  if (customPath) return customPath;
  const envPath = process.env.EVENTFLOW_DB_PATH?.trim();
  if (envPath) return envPath;
  return path.resolve(process.cwd(), '.data', 'eventflow.sqlite');
}

export function getDb(customPath?: string): DatabaseSync {
  if (!customPath && dbInstance) {
    return dbInstance;
  }
  const targetPath = resolveDbPath(customPath);
  if (dbInstance && initializedPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors on re-init
    }
  }

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  if (targetPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
      username TEXT UNIQUE,
      email TEXT UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_single_admin ON users(role) WHERE role = 'admin';
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL,
      venue_name TEXT NOT NULL DEFAULT '',
      search_radius_km REAL NOT NULL DEFAULT 15,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      start_time TEXT NOT NULL DEFAULT '09:00',
      end_time TEXT NOT NULL DEFAULT '17:00',
      participant_count INTEGER NOT NULL,
      total_budget REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      indoor_outdoor TEXT NOT NULL DEFAULT 'either',
      venue_requirements TEXT NOT NULL DEFAULT '',
      food_requirements TEXT NOT NULL DEFAULT '',
      dietary_notes TEXT NOT NULL DEFAULT '',
      equipment_needs TEXT NOT NULL DEFAULT '',
      organiser_notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'planning',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_workspaces (
      event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
      workspace_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id TEXT PRIMARY KEY,
      registration_code TEXT NOT NULL UNIQUE,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL,
      submitted_by_uid TEXT NOT NULL,
      member_id TEXT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      department TEXT,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed', 'cancelled')),
      email_status TEXT NOT NULL DEFAULT 'pending' CHECK(email_status IN ('pending', 'sent', 'failed')),
      email_message_id TEXT,
      email_error TEXT,
      registered_at TEXT NOT NULL,
      UNIQUE(event_id, email)
    );
    CREATE INDEX IF NOT EXISTS idx_reg_event ON registrations(event_id);
    CREATE INDEX IF NOT EXISTS idx_reg_member ON registrations(member_id);

    CREATE TABLE IF NOT EXISTS saved_items (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      item_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      event_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  seedDefaultAdminAccount(db);

  dbInstance = db;
  initializedPath = targetPath;
  return db;
}

function seedDefaultAdminAccount(db: DatabaseSync): void {
  const adminId = (process.env.ADMIN_ID?.trim() || 'admin').toLowerCase();
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  const defaultInitialPass = ['admin', '123'].join('');
  const now = new Date().toISOString();

  const existing = db
    .prepare(`SELECT id, username, password_hash FROM users WHERE role = 'admin' LIMIT 1`)
    .get() as { id: string; username: string | null; password_hash: string } | undefined;

  if (!existing) {
    const hash = bcrypt.hashSync(envPass || defaultInitialPass, 10);
    db.prepare(
      `INSERT INTO users (id, role, username, email, full_name, phone, password_hash, created_at, updated_at)
       VALUES (?, 'admin', ?, NULL, 'EventFlow Administrator', NULL, ?, ?, ?)`
    ).run('admin_default', adminId, hash, now, now);
    return;
  }

  // Keep env-configured ADMIN_ID / ADMIN_PASSWORD synchronized if explicitly provided
  if (envPass || existing.username !== adminId) {
    const nextHash = envPass ? bcrypt.hashSync(envPass, 10) : existing.password_hash;
    db.prepare(
      `UPDATE users SET username = ?, password_hash = ?, updated_at = ? WHERE id = ?`
    ).run(adminId, nextHash, now, existing.id);
  }
}

export function createSessionRecord(userId: string, role: UserRole): string {
  const db = getDb();
  const sessionId = `sess_${crypto.randomBytes(18).toString('hex')}`;
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  db.prepare(
    `INSERT INTO sessions (session_id, user_id, role, created_at, expires_at, revoked)
     VALUES (?, ?, ?, ?, ?, 0)`
  ).run(sessionId, userId, role, now.toISOString(), expires.toISOString());
  return sessionId;
}

export function verifyActiveSessionUser(sessionId: string, userId: string): AuthUser | null {
  const db = getDb();
  const now = new Date().toISOString();
  const row = db
    .prepare(
      `SELECT u.id, u.role, u.username, u.email, u.full_name, u.phone, u.created_at, s.session_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.session_id = ? AND s.user_id = ? AND s.revoked = 0 AND s.expires_at > ?
       LIMIT 1`
    )
    .get(sessionId, userId, now) as
    | {
        id: string;
        role: UserRole;
        username: string | null;
        email: string | null;
        full_name: string;
        phone: string | null;
        created_at: string;
        session_id: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    username: row.username ?? undefined,
    email: row.email ?? undefined,
    fullName: row.full_name,
    phone: row.phone ?? undefined,
    sessionId: row.session_id,
    createdAt: row.created_at,
  };
}

export function revokeSessionRecord(sessionId: string): void {
  const db = getDb();
  db.prepare(`UPDATE sessions SET revoked = 1 WHERE session_id = ?`).run(sessionId);
}

export function authenticateAdminCredentials(adminIdInput: string, password: string): AuthUser {
  const db = getDb();
  const cleanId = adminIdInput.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT id, role, username, email, full_name, phone, password_hash, created_at, updated_at
       FROM users WHERE role = 'admin' AND username = ? LIMIT 1`
    )
    .get(cleanId) as UserRow | undefined;

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new UnauthorizedError('Invalid Admin ID or password.');
  }

  const sessionId = createSessionRecord(row.id, 'admin');
  return {
    id: row.id,
    role: 'admin',
    username: row.username ?? undefined,
    fullName: row.full_name,
    sessionId,
    createdAt: row.created_at,
  };
}

export function registerMemberAccount(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}): Omit<AuthUser, 'sessionId'> {
  const db = getDb();
  const cleanEmail = normalizeEmail(input.email);
  const existing = db
    .prepare(`SELECT id FROM users WHERE email = ? LIMIT 1`)
    .get(cleanEmail) as { id: string } | undefined;

  if (existing) {
    throw new ConflictError(`An account with email "${cleanEmail}" is already registered.`);
  }

  const id = `mem_${crypto.randomBytes(12).toString('hex')}`;
  const passwordHash = bcrypt.hashSync(input.password, 10);
  const now = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO users (id, role, username, email, full_name, phone, password_hash, created_at, updated_at)
       VALUES (?, 'member', NULL, ?, ?, ?, ?, ?, ?)`
    ).run(id, cleanEmail, input.fullName.trim(), input.phone.trim(), passwordHash, now, now);
  } catch (err) {
    if (err instanceof Error && err.message.includes('UNIQUE')) {
      throw new ConflictError(`An account with email "${cleanEmail}" is already registered.`);
    }
    throw err;
  }

  return {
    id,
    role: 'member',
    email: cleanEmail,
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    createdAt: now,
  };
}

export function authenticateMemberCredentials(emailInput: string, password: string): AuthUser {
  const db = getDb();
  const cleanEmail = normalizeEmail(emailInput);
  const row = db
    .prepare(
      `SELECT id, role, username, email, full_name, phone, password_hash, created_at, updated_at
       FROM users WHERE role = 'member' AND email = ? LIMIT 1`
    )
    .get(cleanEmail) as UserRow | undefined;

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new UnauthorizedError('Invalid email address or password.');
  }

  const sessionId = createSessionRecord(row.id, 'member');
  return {
    id: row.id,
    role: 'member',
    email: row.email ?? undefined,
    fullName: row.full_name,
    phone: row.phone ?? undefined,
    sessionId,
    createdAt: row.created_at,
  };
}

function rowToEvent(row: EventRow): EventRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    eventType: row.event_type,
    description: row.description,
    location: row.location,
    venueName: row.venue_name || row.location,
    searchRadiusKm: row.search_radius_km,
    startDate: row.start_date,
    endDate: row.end_date,
    startTime: row.start_time,
    endTime: row.end_time,
    participantCount: row.participant_count,
    totalBudget: row.total_budget,
    currency: row.currency as EventRecord['currency'],
    indoorOutdoor: row.indoor_outdoor as EventRecord['indoorOutdoor'],
    venueRequirements: row.venue_requirements,
    foodRequirements: row.food_requirements,
    dietaryNotes: row.dietary_notes,
    equipmentNeeds: row.equipment_needs,
    organiserNotes: row.organiser_notes,
    status: row.status as EventRecord['status'],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listAllEvents(): EventRecord[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM events ORDER BY start_date DESC, created_at DESC`)
    .all() as unknown as EventRow[];
  return rows.map(rowToEvent);
}

export function getEventById(eventId: string): EventRecord | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM events WHERE id = ? LIMIT 1`)
    .get(eventId) as EventRow | undefined;
  return row ? rowToEvent(row) : null;
}

export function saveEventRecord(event: EventRecord): EventRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = getEventById(event.id);
  const createdAt = typeof existing?.createdAt === 'string' ? existing.createdAt : now;
  const venueName = (event.venueName || event.location).trim();

  db.prepare(
    `INSERT INTO events (
       id, owner_id, name, event_type, description, location, venue_name,
       search_radius_km, start_date, end_date, start_time, end_time,
       participant_count, total_budget, currency, indoor_outdoor,
       venue_requirements, food_requirements, dietary_notes, equipment_needs,
       organiser_notes, status, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       event_type = excluded.event_type,
       description = excluded.description,
       location = excluded.location,
       venue_name = excluded.venue_name,
       search_radius_km = excluded.search_radius_km,
       start_date = excluded.start_date,
       end_date = excluded.end_date,
       start_time = excluded.start_time,
       end_time = excluded.end_time,
       participant_count = excluded.participant_count,
       total_budget = excluded.total_budget,
       currency = excluded.currency,
       indoor_outdoor = excluded.indoor_outdoor,
       venue_requirements = excluded.venue_requirements,
       food_requirements = excluded.food_requirements,
       dietary_notes = excluded.dietary_notes,
       equipment_needs = excluded.equipment_needs,
       organiser_notes = excluded.organiser_notes,
       status = excluded.status,
       updated_at = excluded.updated_at`
  ).run(
    event.id,
    event.ownerId,
    event.name,
    event.eventType,
    event.description || '',
    event.location,
    venueName,
    event.searchRadiusKm ?? 15,
    event.startDate,
    event.endDate,
    event.startTime || '09:00',
    event.endTime || '17:00',
    Math.max(1, Math.trunc(event.participantCount)),
    Number(event.totalBudget) || 0,
    event.currency || 'INR',
    event.indoorOutdoor || 'either',
    event.venueRequirements || '',
    event.foodRequirements || '',
    event.dietaryNotes || '',
    event.equipmentNeeds || '',
    event.organiserNotes || '',
    event.status || 'planning',
    createdAt,
    now
  );

  return getEventById(event.id)!;
}

export function deleteEventRecord(eventId: string): boolean {
  const db = getDb();
  const res = db.prepare(`DELETE FROM events WHERE id = ?`).run(eventId);
  return Number(res.changes) > 0;
}

export function getEventWorkspaceJson(eventId: string): Partial<PlanningResultBundle> & {
  assistantMessages?: unknown[];
} | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT workspace_json FROM event_workspaces WHERE event_id = ? LIMIT 1`)
    .get(eventId) as { workspace_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.workspace_json);
  } catch {
    return null;
  }
}

export function saveEventWorkspaceJson(
  eventId: string,
  workspace: Partial<PlanningResultBundle> & { assistantMessages?: unknown[] }
): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO event_workspaces (event_id, workspace_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(event_id) DO UPDATE SET
       workspace_json = excluded.workspace_json,
       updated_at = excluded.updated_at`
  ).run(eventId, JSON.stringify(workspace), now);
}

export function listPublicEventsWithCounts(): PublicEventRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*, COALESCE(r.cnt, 0) AS reg_count
       FROM events e
       LEFT JOIN (
         SELECT event_id, COUNT(*) AS cnt
         FROM registrations
         WHERE status = 'confirmed'
         GROUP BY event_id
       ) r ON r.event_id = e.id
       ORDER BY e.start_date ASC, e.created_at DESC`
    )
    .all() as unknown as Array<EventRow & { reg_count: number }>;

  return rows.map((row) => ({
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    eventType: row.event_type,
    description: row.description,
    location: row.location,
    venueName: row.venue_name || row.location,
    startDate: row.start_date,
    endDate: row.end_date,
    startTime: row.start_time,
    endTime: row.end_time,
    participantCount: row.participant_count,
    registeredCount: Number(row.reg_count || 0),
    registrationOpen: row.status !== 'archived',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export function getPublicEventWithCount(eventId: string): PublicEventRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT e.*, (
         SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'confirmed'
       ) AS reg_count
       FROM events e
       WHERE e.id = ?
       LIMIT 1`
    )
    .get(eventId) as (EventRow & { reg_count: number }) | undefined;

  if (!row) return null;
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    eventType: row.event_type,
    description: row.description,
    location: row.location,
    venueName: row.venue_name || row.location,
    startDate: row.start_date,
    endDate: row.end_date,
    startTime: row.start_time,
    endTime: row.end_time,
    participantCount: row.participant_count,
    registeredCount: Number(row.reg_count || 0),
    registrationOpen: row.status !== 'archived',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface RegistrationRow {
  id: string;
  registration_code: string;
  event_id: string;
  owner_id: string;
  submitted_by_uid: string;
  member_id: string | null;
  full_name: string;
  email: string;
  phone: string;
  department: string | null;
  status: string;
  email_status: string;
  email_message_id: string | null;
  email_error: string | null;
  registered_at: string;
}

function rowToRegistration(r: RegistrationRow): EventRegistrationRecord {
  return {
    id: r.id,
    registrationCode: r.registration_code,
    eventId: r.event_id,
    ownerId: r.owner_id,
    submittedByUid: r.submitted_by_uid,
    memberId: r.member_id ?? undefined,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    department: r.department ?? undefined,
    status: r.status as EventRegistrationRecord['status'],
    emailStatus: r.email_status as EventRegistrationRecord['emailStatus'],
    emailMessageId: r.email_message_id ?? undefined,
    emailError: r.email_error ?? undefined,
    registeredAt: r.registered_at,
  };
}

export function registerForEventInDb(params: {
  eventId: string;
  submittedByUid: string;
  memberId?: string;
  fullName: string;
  email: string;
  phone: string;
  department?: string;
}): { registration: EventRegistrationRecord; publicEvent: PublicEventRecord } {
  const db = getDb();
  const cleanEmail = normalizeEmail(params.email);
  const digest = crypto
    .createHash('sha256')
    .update(`${params.eventId}:${cleanEmail}`)
    .digest('hex');
  const regId = `reg_${digest.slice(0, 32)}`;
  const registrationCode = `EVT-${digest.slice(0, 8).toUpperCase()}`;
  const registeredAt = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const ev = db
      .prepare(`SELECT * FROM events WHERE id = ? LIMIT 1`)
      .get(params.eventId) as EventRow | undefined;

    if (!ev) {
      throw new NotFoundError('This event is not available for registration.');
    }
    if (ev.status === 'archived') {
      throw new ConflictError('Registration is currently closed for this event.');
    }

    const dup = db
      .prepare(`SELECT id FROM registrations WHERE event_id = ? AND email = ? LIMIT 1`)
      .get(params.eventId, cleanEmail) as { id: string } | undefined;
    if (dup) {
      throw new ConflictError(
        `The email address "${cleanEmail}" is already registered for this event.`
      );
    }

    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM registrations WHERE event_id = ? AND status = 'confirmed'`
      )
      .get(params.eventId) as { cnt: number };
    const occupied = Number(countRow?.cnt || 0);
    if (occupied >= ev.participant_count) {
      throw new ConflictError('No seats remaining. This event has reached full capacity.');
    }

    db.prepare(
      `INSERT INTO registrations (
         id, registration_code, event_id, owner_id, submitted_by_uid, member_id,
         full_name, email, phone, department, status, email_status, registered_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', 'pending', ?)`
    ).run(
      regId,
      registrationCode,
      params.eventId,
      ev.owner_id,
      params.submittedByUid,
      params.memberId || null,
      params.fullName.trim().slice(0, 120),
      cleanEmail.slice(0, 254),
      params.phone.trim().slice(0, 30),
      params.department?.trim() ? params.department.trim().slice(0, 160) : null,
      registeredAt
    );

    db.exec('COMMIT');

    const registration: EventRegistrationRecord = {
      id: regId,
      registrationCode,
      eventId: params.eventId,
      ownerId: ev.owner_id,
      submittedByUid: params.submittedByUid,
      memberId: params.memberId,
      fullName: params.fullName.trim().slice(0, 120),
      email: cleanEmail.slice(0, 254),
      phone: params.phone.trim().slice(0, 30),
      department: params.department?.trim() ? params.department.trim().slice(0, 160) : undefined,
      status: 'confirmed',
      emailStatus: 'pending',
      registeredAt,
    };

    const publicEvent: PublicEventRecord = {
      id: ev.id,
      ownerId: ev.owner_id,
      name: ev.name,
      eventType: ev.event_type,
      description: ev.description,
      location: ev.location,
      venueName: ev.venue_name || ev.location,
      startDate: ev.start_date,
      endDate: ev.end_date,
      startTime: ev.start_time,
      endTime: ev.end_time,
      participantCount: ev.participant_count,
      registeredCount: occupied + 1,
      registrationOpen: ev.status !== 'archived',
      createdAt: ev.created_at,
      updatedAt: ev.updated_at,
    };

    return { registration, publicEvent };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export function updateRegistrationEmailResultInDb(
  registrationId: string,
  result: RegistrationEmailResult
): void {
  const db = getDb();
  db.prepare(
    `UPDATE registrations
     SET email_status = ?, email_message_id = ?, email_error = ?
     WHERE id = ?`
  ).run(
    result.status,
    result.messageId ? result.messageId.slice(0, 200) : null,
    result.status === 'failed' ? result.reason.slice(0, 400) : null,
    registrationId
  );
}

export function listAllRegistrations(eventId?: string): EventRegistrationRecord[] {
  const db = getDb();
  const rows = (
    eventId
      ? db
          .prepare(
            `SELECT * FROM registrations WHERE event_id = ? ORDER BY registered_at DESC`
          )
          .all(eventId)
      : db.prepare(`SELECT * FROM registrations ORDER BY registered_at DESC`).all()
  ) as unknown as RegistrationRow[];
  return rows.map(rowToRegistration);
}

export function listMemberRegistrations(memberId: string, memberEmail?: string): MemberRegistrationItem[] {
  const db = getDb();
  const cleanEmail = memberEmail ? normalizeEmail(memberEmail) : '';
  const rows = db
    .prepare(
      `SELECT r.*, e.name AS event_name, e.event_type, e.description AS event_description,
              e.location AS event_location, e.venue_name AS event_venue,
              e.start_date AS event_start_date, e.end_date AS event_end_date,
              e.start_time AS event_start_time, e.end_time AS event_end_time
       FROM registrations r
       JOIN events e ON e.id = r.event_id
       WHERE r.member_id = ? OR (? != '' AND r.email = ?)
       ORDER BY r.registered_at DESC`
    )
    .all(memberId, cleanEmail, cleanEmail) as unknown as Array<
    RegistrationRow & {
      event_name: string;
      event_type: string;
      event_description: string;
      event_location: string;
      event_venue: string;
      event_start_date: string;
      event_end_date: string;
      event_start_time: string;
      event_end_time: string;
    }
  >;

  return rows.map((row) => ({
    ...rowToRegistration(row),
    eventName: row.event_name,
    eventType: row.event_type,
    eventDescription: row.event_description,
    eventLocation: row.event_location,
    eventVenue: row.event_venue || row.event_location,
    eventStartDate: row.event_start_date,
    eventEndDate: row.event_end_date,
    eventStartTime: row.event_start_time,
    eventEndTime: row.event_end_time,
  }));
}

export function getRegistrationById(registrationId: string): EventRegistrationRecord | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM registrations WHERE id = ? LIMIT 1`)
    .get(registrationId) as RegistrationRow | undefined;
  return row ? rowToRegistration(row) : null;
}

export function getRegistrationByEventAndCode(
  eventId: string,
  registrationCode: string
): EventRegistrationRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM registrations WHERE event_id = ? AND registration_code = ? LIMIT 1`
    )
    .get(eventId, registrationCode.trim()) as RegistrationRow | undefined;
  return row ? rowToRegistration(row) : null;
}

export function deleteRegistrationRecord(registrationId: string): { deleted: boolean; eventId?: string } {
  const db = getDb();
  const existing = getRegistrationById(registrationId);
  if (!existing) return { deleted: false };
  db.prepare(`DELETE FROM registrations WHERE id = ?`).run(registrationId);
  return { deleted: true, eventId: existing.eventId };
}

export function listSavedItemsDb(ownerId: string): SavedItemRecord[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT item_json FROM saved_items WHERE owner_id = ? ORDER BY created_at DESC`)
    .all(ownerId) as unknown as Array<{ item_json: string }>;
  return rows
    .map((r) => {
      try {
        return JSON.parse(r.item_json) as SavedItemRecord;
      } catch {
        return null;
      }
    })
    .filter((x): x is SavedItemRecord => x !== null);
}

export function saveItemDb(item: SavedItemRecord): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO saved_items (id, owner_id, item_json, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET item_json = excluded.item_json`
  ).run(item.id, item.ownerId, JSON.stringify(item), now);
}

export function deleteSavedItemDb(id: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM saved_items WHERE id = ?`).run(id);
}

export function listNotificationsDb(ownerId: string): NotificationRecord[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM notifications WHERE owner_id = ? ORDER BY created_at DESC LIMIT 50`)
    .all(ownerId) as unknown as Array<{
    id: string;
    owner_id: string;
    event_id: string | null;
    title: string;
    message: string;
    category: string;
    read: number;
  }>;
  return rows.map((r) => ({
    id: r.id,
    ownerId: r.owner_id,
    eventId: r.event_id ?? undefined,
    title: r.title,
    message: r.message,
    category: r.category as NotificationRecord['category'],
    read: r.read === 1,
  }));
}

export function createNotificationDb(n: NotificationRecord): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO notifications (id, owner_id, event_id, title, message, category, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(n.id, n.ownerId, n.eventId || null, n.title, n.message, n.category, n.read ? 1 : 0, now);
}

export function markNotificationReadDb(id: string): void {
  const db = getDb();
  db.prepare(`UPDATE notifications SET read = 1 WHERE id = ?`).run(id);
}
