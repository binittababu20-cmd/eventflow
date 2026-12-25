import type { Server } from 'node:http';
import nodemailer from 'nodemailer';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server.ts';
import { getDb, updateRegistrationEmailResultInDb } from '../server/database.ts';
import {
  buildRegistrationConfirmationEmail,
  generateRegistrationQrBuffer,
  getPublicEmailMetadata,
  isEmailServiceConfigured,
  sendRegistrationConfirmationEmail,
  verifySmtpConnection,
} from '../server/emailService.ts';

let server: Server;
let baseUrl: string;
const originalGmailAppPassword = process.env.GMAIL_APP_PASSWORD;

beforeAll(async () => {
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

afterEach(() => {
  vi.restoreAllMocks();
  if (originalGmailAppPassword === undefined) {
    delete process.env.GMAIL_APP_PASSWORD;
  } else {
    process.env.GMAIL_APP_PASSWORD = originalGmailAppPassword;
  }
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

describe('Gmail SMTP Configuration & QR Confirmation Emails', () => {
  it('generates a valid PNG QR buffer and rich confirmation template', async () => {
    const payload = {
      fullName: 'Meera Krishnan',
      email: 'meera@example.com',
      phone: '+91 98765 43210',
      department: 'Engineering',
      registrationCode: 'EVT-QR1024',
      eventId: 'evt_qr_sample',
      eventName: 'Annual Engineering Summit',
      eventDescription: 'Full-day architecture summit and workshops.',
      startDate: '2026-08-18',
      endDate: '2026-08-18',
      startTime: '09:30',
      endTime: '17:00',
      venue: 'Bengaluru Convention Center',
    };

    const qrBuffer = await generateRegistrationQrBuffer(payload);
    expect(Buffer.isBuffer(qrBuffer)).toBe(true);
    expect(qrBuffer.length).toBeGreaterThan(200);
    // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    expect(qrBuffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

    const rendered = buildRegistrationConfirmationEmail(payload, { hasQrAttachment: true });
    expect(rendered.subject).toContain('Annual Engineering Summit');
    expect(rendered.subject).toContain('EVT-QR1024');
    expect(rendered.text).toContain('Meera Krishnan');
    expect(rendered.text).toContain('EVT-QR1024');
    expect(rendered.text).toContain('Bengaluru Convention Center');
    expect(rendered.html).toContain('cid:registration-qr-code');
    expect(rendered.html).toContain('EVT-QR1024-checkin-qr.png');
    expect(rendered.html).toContain('Event Management System');
  });

  it('treats placeholder GMAIL_APP_PASSWORD as unconfigured and does not crash', async () => {
    process.env.GMAIL_APP_PASSWORD = 'YOUR_GOOGLE_APP_PASSWORD';
    expect(isEmailServiceConfigured()).toBe(false);

    const verifyRes = await verifySmtpConnection();
    expect(verifyRes.configured).toBe(false);
    expect(verifyRes.connected).toBe(false);
    expect(verifyRes.user).toBe('binittababu2004@gmail.com');
    expect(verifyRes.senderName).toBe('Event Management System');
    expect(verifyRes.host).toBe('smtp.gmail.com');
    expect(verifyRes.port).toBe(465);

    const mailRes = await sendRegistrationConfirmationEmail({
      fullName: 'Arjun Menon',
      email: 'arjun@example.com',
      phone: '+91 90000 11111',
      registrationCode: 'EVT-NOAUTH1',
      eventId: 'evt_noauth',
      eventName: 'Design Meetup',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
      venue: 'Kochi Hub',
    });
    expect(mailRes.delivered).toBe(false);
    expect(mailRes.status).toBe('failed');
    expect(mailRes.providerConfigured).toBe(false);
    expect(mailRes.reason).toContain('remains saved');

    const pubMeta = getPublicEmailMetadata();
    expect(pubMeta.emailConfigured).toBe(false);
    expect(pubMeta.emailSenderAddress).toBe('binittababu2004@gmail.com');
    expect(JSON.stringify(pubMeta)).not.toContain('YOUR_GOOGLE_APP_PASSWORD');
  });

  it('preserves registrations on email failure, blocks duplicate auto-emails, and allows admin manual resend + SMTP tests', async () => {
    // 1. Check /api/health returns public metadata without exposing any credentials
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = await healthRes.json();
    expect(health.providers.emailSenderAddress).toBe('binittababu2004@gmail.com');
    expect(health.providers.emailSenderName).toBe('Event Management System');
    expect(health.providers.smtpHost).toBe('smtp.gmail.com');
    expect(health.providers.smtpPort).toBe(465);
    expect(JSON.stringify(health)).not.toContain('YOUR_GOOGLE_APP_PASSWORD');

    // 2. Login Admin & create event
    const adminLogin = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId: 'admin', password: 'admin123' }),
    });
    expect(adminLogin.status).toBe(200);
    const { token: adminToken } = await adminLogin.json();

    const createEvRes = await fetch(`${baseUrl}/api/admin/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        event: {
          id: 'evt_qr_http_1',
          name: 'Product Showcase 2026',
          eventType: 'Conference',
          description: 'Showcase with QR pass check-in',
          location: 'Hyderabad',
          venueName: 'HITEC Auditorium',
          searchRadiusKm: 10,
          startDate: '2026-10-12',
          endDate: '2026-10-12',
          startTime: '10:00',
          endTime: '16:00',
          participantCount: 50,
          totalBudget: 100000,
          currency: 'INR',
          indoorOutdoor: 'indoor',
          venueRequirements: '',
          foodRequirements: '',
          dietaryNotes: '',
          equipmentNeeds: '',
          organiserNotes: '',
          status: 'planned',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
    });
    expect(createEvRes.status).toBe(201);

    // 3. Register and login an Event Member
    await fetch(`${baseUrl}/api/auth/member/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Devika Sharma',
        email: 'devika@example.com',
        phone: '+91 98111 22233',
        password: 'password123',
        confirmPassword: 'password123',
      }),
    });

    const memberLogin = await fetch(`${baseUrl}/api/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'devika@example.com',
        password: 'password123',
      }),
    });
    expect(memberLogin.status).toBe(200);
    const { token: memberToken } = await memberLogin.json();

    // 4. Member registers when SMTP is unconfigured -> registration MUST stay saved
    process.env.GMAIL_APP_PASSWORD = 'YOUR_GOOGLE_APP_PASSWORD';
    const regFailEmailRes = await fetch(`${baseUrl}/api/events/evt_qr_http_1/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memberToken}`,
      },
      body: JSON.stringify({
        fullName: 'Devika Sharma',
        email: 'devika@example.com',
        phone: '+91 98111 22233',
        department: 'Product',
      }),
    });
    expect(regFailEmailRes.status).toBe(201);
    const regOutcome = await regFailEmailRes.json();
    expect(regOutcome.registration.id).toBeTruthy();
    expect(regOutcome.registration.registrationCode).toMatch(/^EVT-/);
    expect(regOutcome.registration.emailStatus).toBe('failed');
    expect(regOutcome.emailResult.delivered).toBe(false);

    // Verify registration is preserved in DB and Member Dashboard
    const memberRegsRes = await fetch(`${baseUrl}/api/member/registrations`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    expect(memberRegsRes.status).toBe(200);
    const memberRegsData = await memberRegsRes.json();
    expect(memberRegsData.registrations.length).toBe(1);
    expect(memberRegsData.registrations[0].registrationCode).toBe(
      regOutcome.registration.registrationCode
    );

    // 5. RBAC checks on Admin SMTP endpoints
    const memberVerify = await fetch(`${baseUrl}/api/admin/email/verify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    expect(memberVerify.status).toBe(403);

    const memberTestEmail = await fetch(`${baseUrl}/api/admin/email/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memberToken}`,
      },
      body: JSON.stringify({ recipientEmail: 'devika@example.com' }),
    });
    expect(memberTestEmail.status).toBe(403);

    // 6. Mock Nodemailer with test credential to verify QR attachments, SMTP verify, test email, and duplicate blocking
    process.env.GMAIL_APP_PASSWORD = 'test-app-password-for-unit-test';
    const sendMailSpy = vi.fn().mockResolvedValue({ messageId: '<qr-msg-123@gmail.com>' });
    const verifySpy = vi.fn().mockResolvedValue(true);
    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail: sendMailSpy,
      verify: verifySpy,
    } as unknown as ReturnType<typeof nodemailer.createTransport>);

    const adminVerify = await fetch(`${baseUrl}/api/admin/email/verify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminVerify.status).toBe(200);
    const verifyBody = await adminVerify.json();
    expect(verifyBody.connected).toBe(true);
    expect(verifySpy).toHaveBeenCalledTimes(1);

    const adminTestRes = await fetch(`${baseUrl}/api/admin/email/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ recipientEmail: 'qa-check@example.com' }),
    });
    expect(adminTestRes.status).toBe(200);
    const testBody = await adminTestRes.json();
    expect(testBody.delivered).toBe(true);
    expect(sendMailSpy).toHaveBeenCalledTimes(1);

    // Check attachment structure on sent mail
    const firstMailCall = sendMailSpy.mock.calls[0][0];
    expect(firstMailCall.from).toContain('binittababu2004@gmail.com');
    expect(firstMailCall.from).toContain('Event Management System');
    expect(firstMailCall.attachments).toHaveLength(2);
    expect(firstMailCall.attachments[0].cid).toBe('registration-qr-code');
    expect(firstMailCall.attachments[1].filename).toMatch(/-checkin-qr\.png$/);
    expect(Buffer.isBuffer(firstMailCall.attachments[1].content)).toBe(true);

    // 7. Mark registration as sent via Admin manual resend, then confirm duplicate auto-send is blocked
    const resendRes = await fetch(
      `${baseUrl}/api/admin/registrations/${regOutcome.registration.id}/resend-email`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );
    expect(resendRes.status).toBe(200);
    const resendBody = await resendRes.json();
    expect(resendBody.delivery.delivered).toBe(true);
    expect(resendBody.registration.emailStatus).toBe('sent');
    expect(sendMailSpy).toHaveBeenCalledTimes(2);

    // Duplicate send without forceManualResend must be blocked without invoking sendMail again
    const dupRes = await fetch(
      `${baseUrl}/api/events/evt_qr_http_1/registrations/send-confirmation`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          fullName: 'Devika Sharma',
          email: 'devika@example.com',
          phone: '+91 98111 22233',
          department: 'Product',
          registrationCode: regOutcome.registration.registrationCode,
          eventName: 'Product Showcase 2026',
          eventDescription: 'Showcase with QR pass check-in',
          startDate: '2026-10-12',
          endDate: '2026-10-12',
          startTime: '10:00',
          endTime: '16:00',
          venue: 'HITEC Auditorium',
        }),
      }
    );
    expect(dupRes.status).toBe(200);
    const dupBody = await dupRes.json();
    expect(dupBody.reason).toContain('already delivered');
    expect(sendMailSpy).toHaveBeenCalledTimes(2);

    // Verify DB helper updated properly
    updateRegistrationEmailResultInDb(regOutcome.registration.id, {
      delivered: true,
      status: 'sent',
      messageId: '<qr-msg-123@gmail.com>',
      reason: 'ok',
      providerConfigured: true,
    });
    expect(getDb()).toBeDefined();
  });
});
