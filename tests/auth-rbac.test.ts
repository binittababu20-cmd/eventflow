import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import nodemailer from 'nodemailer';
import { createApp } from '../server.ts';
import { getDb } from '../server/database.ts';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
    sendMail: vi.fn().mockResolvedValue({ messageId: '<rbac-test@example.com>' }),
    verify: vi.fn().mockResolvedValue(true),
  } as unknown as ReturnType<typeof nodemailer.createTransport>);

  const app = createApp(':memory:');
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  vi.restoreAllMocks();
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

describe('Role-Based Authentication, Sessions, and Event Registration RBAC', () => {
  let adminToken = '';
  let adminSessionId = '';
  let memberOneToken = '';
  let memberOneSessionId = '';
  let memberTwoToken = '';
  let createdEventId = '';

  it('rejects unauthenticated requests to protected Admin and Member endpoints with 401', async () => {
    const endpoints = [
      '/api/auth/me',
      '/api/admin/bootstrap',
      '/api/admin/events',
      '/api/admin/registrations',
      '/api/member/events',
      '/api/member/registrations',
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep}`);
      expect(res.status).toBe(401);
    }
  });

  it('seeds a single default admin with bcrypt hash and enforces single-admin DB constraint', () => {
    const db = getDb(':memory:');
    const adminRow = db
      .prepare("SELECT id, username, role, password_hash FROM users WHERE role = 'admin'")
      .get() as { id: string; username: string; role: string; password_hash: string };

    expect(adminRow).toBeDefined();
    expect(adminRow.username).toBe('admin');
    expect(adminRow.password_hash.startsWith('$2')).toBe(true);
    expect(adminRow.password_hash).not.toContain('admin123');

    expect(() => {
      db.prepare(
        "INSERT INTO users (id, role, username, full_name, password_hash, created_at, updated_at) VALUES ('usr_a2', 'admin', 'admin2', 'Admin Two', '$2a$10$abc', '2026-01-01', '2026-01-01')"
      ).run();
    }).toThrow();
  });

  it('allows Admin login with valid credentials and rejects wrong password or admin signup', async () => {
    const badRes = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId: 'admin', password: 'wrongpassword' }),
    });
    expect(badRes.status).toBe(401);

    const signupProbe = await fetch(`${baseUrl}/api/auth/admin/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId: 'admin2', password: 'password123' }),
    });
    expect(signupProbe.status).toBe(404);

    const okRes = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId: 'admin', password: 'admin123' }),
    });
    expect(okRes.status).toBe(200);
    const data = await okRes.json();
    expect(data.token).toBeTruthy();
    expect(data.sessionId).toBeTruthy();
    expect(data.user.role).toBe('admin');
    expect(okRes.headers.get('set-cookie')).toContain('ef_session=');
    expect(okRes.headers.get('x-session-id')).toBe(data.sessionId);

    adminToken = data.token;
    adminSessionId = data.sessionId;
  });

  it('registers Event Members with bcrypt hashing, validates fields, and blocks duplicate emails', async () => {
    const invalidRes = await fetch(`${baseUrl}/api/auth/member/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'A',
        email: 'not-an-email',
        phone: '12',
        password: '123',
        confirmPassword: '456',
      }),
    });
    expect(invalidRes.status).toBe(400);

    const reg1 = await fetch(`${baseUrl}/api/auth/member/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ananya Nair',
        email: 'ananya@example.com',
        phone: '+91 98765 43210',
        password: 'memberPass123',
        confirmPassword: 'memberPass123',
      }),
    });
    expect(reg1.status).toBe(201);

    const dup = await fetch(`${baseUrl}/api/auth/member/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ananya Duplicate',
        email: 'ANANYA@example.com',
        phone: '+91 98765 00000',
        password: 'memberPass123',
        confirmPassword: 'memberPass123',
      }),
    });
    expect(dup.status).toBe(409);

    const reg2 = await fetch(`${baseUrl}/api/auth/member/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Rohan Menon',
        email: 'rohan@example.com',
        phone: '+91 91234 56789',
        password: 'rohanPass123',
        confirmPassword: 'rohanPass123',
      }),
    });
    expect(reg2.status).toBe(201);

    const db = getDb(':memory:');
    const memberRow = db
      .prepare('SELECT password_hash FROM users WHERE email = ?')
      .get('ananya@example.com') as { password_hash: string };
    expect(memberRow.password_hash.startsWith('$2')).toBe(true);
    expect(memberRow.password_hash).not.toBe('memberPass123');
  });

  it('logs in Event Members and rejects invalid passwords', async () => {
    const bad = await fetch(`${baseUrl}/api/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ananya@example.com', password: 'wrong' }),
    });
    expect(bad.status).toBe(401);

    const login1 = await fetch(`${baseUrl}/api/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ananya@example.com', password: 'memberPass123' }),
    });
    expect(login1.status).toBe(200);
    const d1 = await login1.json();
    expect(d1.user.role).toBe('member');
    expect(d1.sessionId).toBeTruthy();
    memberOneToken = d1.token;
    memberOneSessionId = d1.sessionId;

    const login2 = await fetch(`${baseUrl}/api/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rohan@example.com', password: 'rohanPass123' }),
    });
    expect(login2.status).toBe(200);
    memberTwoToken = (await login2.json()).token;
  });

  it('enforces RBAC: blocks Members from Admin APIs with 403', async () => {
    const adminGets = ['/api/admin/bootstrap', '/api/admin/events', '/api/admin/registrations'];
    for (const path of adminGets) {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${memberOneToken}` },
      });
      expect(res.status).toBe(403);
    }

    const createAttempt = await fetch(`${baseUrl}/api/admin/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memberOneToken}`,
      },
      body: JSON.stringify({
        id: 'evt_illegal',
        name: 'Member Attempt',
        eventType: 'Workshop',
        location: 'Kochi',
        startDate: '2026-08-10',
        endDate: '2026-08-10',
        participantCount: 50,
        totalBudget: 10000,
      }),
    });
    expect(createAttempt.status).toBe(403);
  });

  it('lets Admin create and edit events, lets Members register atomically up to capacity, and isolates Member registration views', async () => {
    createdEventId = 'evt_rbac_test_1';
    const createRes = await fetch(`${baseUrl}/api/admin/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        id: createdEventId,
        name: 'AI Builder Meetup',
        eventType: 'Workshop',
        description: 'Hands-on workshop',
        location: 'Kochi, Kerala',
        venueName: 'Maker Village Auditorium',
        startDate: '2026-09-12',
        endDate: '2026-09-12',
        startTime: '10:00',
        endTime: '16:00',
        participantCount: 1,
        totalBudget: 25000,
        currency: 'INR',
        status: 'planned',
      }),
    });
    expect(createRes.status).toBe(201);

    // Edit event via Admin PUT
    const editRes = await fetch(`${baseUrl}/api/admin/events/${createdEventId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ name: 'AI Builder Meetup Updated' }),
    });
    expect(editRes.status).toBe(200);
    expect((await editRes.json()).event.name).toBe('AI Builder Meetup Updated');

    // Member 1 views available events and registers (fills the 1 available seat)
    const listEv = await fetch(`${baseUrl}/api/member/events`, {
      headers: { Authorization: `Bearer ${memberOneToken}` },
    });
    expect(listEv.status).toBe(200);
    const listJson = await listEv.json();
    expect(listJson.events.some((e: { id: string }) => e.id === createdEventId)).toBe(true);

    const regRes = await fetch(`${baseUrl}/api/events/${createdEventId}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memberOneToken}`,
      },
      body: JSON.stringify({
        fullName: 'Ananya Nair',
        email: 'ananya@example.com',
        phone: '+91 98765 43210',
        department: 'CSE',
      }),
    });
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.registration.registrationCode).toMatch(/^EVT-/);
    expect(regJson.publicEvent.registeredCount).toBe(1);

    // Duplicate registration by same email blocked
    const dupReg = await fetch(`${baseUrl}/api/events/${createdEventId}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memberOneToken}`,
      },
      body: JSON.stringify({
        fullName: 'Ananya Nair',
        email: 'ananya@example.com',
        phone: '+91 98765 43210',
      }),
    });
    expect(dupReg.status).toBe(409);

    // Member 2 blocked by capacity (1/1)
    const fullReg = await fetch(`${baseUrl}/api/events/${createdEventId}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memberTwoToken}`,
      },
      body: JSON.stringify({
        fullName: 'Rohan Menon',
        email: 'rohan@example.com',
        phone: '+91 91234 56789',
      }),
    });
    expect(fullReg.status).toBe(409);

    // Member 1 sees own registration; Member 2 sees 0 registrations
    const m1Regs = await fetch(`${baseUrl}/api/member/registrations`, {
      headers: { Authorization: `Bearer ${memberOneToken}` },
    });
    expect((await m1Regs.json()).registrations).toHaveLength(1);

    const m2Regs = await fetch(`${baseUrl}/api/member/registrations`, {
      headers: { Authorization: `Bearer ${memberTwoToken}` },
    });
    expect((await m2Regs.json()).registrations).toHaveLength(0);

    // Admin sees registration and can delete event
    const adminRegs = await fetch(`${baseUrl}/api/admin/registrations`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect((await adminRegs.json()).registrations).toHaveLength(1);

    const delRes = await fetch(`${baseUrl}/api/admin/events/${createdEventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delRes.status).toBe(200);
  });

  it('revokes server session IDs on logout for both Admin and Member', async () => {
    const meBefore = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(meBefore.status).toBe(200);
    expect((await meBefore.json()).sessionId).toBe(adminSessionId);

    const logoutAdmin = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(logoutAdmin.status).toBe(200);

    const meAfterAdmin = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(meAfterAdmin.status).toBe(401);

    const meBeforeMember = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${memberOneToken}` },
    });
    expect(meBeforeMember.status).toBe(200);
    expect((await meBeforeMember.json()).sessionId).toBe(memberOneSessionId);

    await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberOneToken}` },
    });

    const meAfterMember = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${memberOneToken}` },
    });
    expect(meAfterMember.status).toBe(401);
  });
});
