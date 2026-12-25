import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import type { RegistrationEmailResult } from '../shared/types.ts';

export interface RegistrationEmailPayload {
  fullName: string;
  email: string;
  phone: string;
  department?: string;
  registrationCode: string;
  eventId: string;
  eventName: string;
  eventDescription?: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  venue: string;
}

export interface SmtpVerificationResult {
  connected: boolean;
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  senderName: string;
  message: string;
}

const DEFAULT_GMAIL_USER = 'binittababu2004@gmail.com';
const DEFAULT_SENDER_NAME = 'Event Management System';
const DEFAULT_SMTP_HOST = 'smtp.gmail.com';
const DEFAULT_SMTP_PORT = 465;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderControls(val: string): string {
  return val.replace(/[\r\n]+/g, ' ').trim();
}

function isPlaceholderCredential(val: string): boolean {
  if (!val) return true;
  return /^(YOUR_GOOGLE_APP_PASSWORD|MY_.*|CHANGE_ME|REPLACE_ME|DUMMY|PLACEHOLDER|PASSWORD)$/i.test(
    val.trim()
  );
}

export function getSmtpRuntimeConfig() {
  const user =
    process.env.GMAIL_USER?.trim() ||
    process.env.SMTP_USER?.trim() ||
    DEFAULT_GMAIL_USER;
  const rawPass =
    process.env.GMAIL_APP_PASSWORD?.trim() ||
    process.env.SMTP_PASS?.trim() ||
    '';
  const pass = rawPass.replace(/\s+/g, '');
  const host =
    process.env.SMTP_HOST?.trim() ||
    (user.toLowerCase().endsWith('@gmail.com') ? DEFAULT_SMTP_HOST : '');
  const parsedPort = Number(process.env.SMTP_PORT || String(DEFAULT_SMTP_PORT));
  const port =
    Number.isFinite(parsedPort) && (parsedPort === 465 || parsedPort === 587 || parsedPort > 0)
      ? parsedPort
      : DEFAULT_SMTP_PORT;
  const secure =
    port === 465
      ? true
      : port === 587
        ? false
        : process.env.SMTP_SECURE
          ? process.env.SMTP_SECURE.trim().toLowerCase() === 'true'
          : false;
  const senderName = stripHeaderControls(
    process.env.SMTP_SENDER_NAME?.trim() || DEFAULT_SENDER_NAME
  );
  const fromAddress =
    process.env.SMTP_FROM?.trim() || `"${senderName}" <${user}>`;

  return {
    user,
    pass,
    host,
    port,
    secure,
    senderName,
    fromAddress,
  };
}

export function isEmailServiceConfigured(): boolean {
  const cfg = getSmtpRuntimeConfig();
  return Boolean(cfg.user && !isPlaceholderCredential(cfg.pass) && cfg.host);
}

export function getPublicEmailMetadata() {
  const cfg = getSmtpRuntimeConfig();
  return {
    emailConfigured: isEmailServiceConfigured(),
    emailSenderAddress: cfg.user,
    emailSenderName: cfg.senderName,
    smtpHost: cfg.host || DEFAULT_SMTP_HOST,
    smtpPort: cfg.port,
  };
}

function createTransporter() {
  const cfg = getSmtpRuntimeConfig();
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

export async function generateRegistrationQrBuffer(
  payload: Pick<
    RegistrationEmailPayload,
    'registrationCode' | 'eventId' | 'eventName' | 'fullName' | 'email' | 'venue' | 'startDate'
  >
): Promise<Buffer> {
  const qrPayload = JSON.stringify({
    registrationId: payload.registrationCode,
    eventId: payload.eventId,
    eventName: payload.eventName,
    memberName: payload.fullName,
    memberEmail: payload.email,
    venue: payload.venue,
    date: payload.startDate,
  });

  return QRCode.toBuffer(qrPayload, {
    type: 'png',
    width: 280,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export function buildRegistrationConfirmationEmail(
  payload: RegistrationEmailPayload,
  options?: { hasQrAttachment?: boolean; isTestEmail?: boolean }
): {
  subject: string;
  text: string;
  html: string;
} {
  const cfg = getSmtpRuntimeConfig();
  const safeEventName = stripHeaderControls(payload.eventName);
  const safeCode = stripHeaderControls(payload.registrationCode);
  const dateRange =
    payload.startDate === payload.endDate
      ? payload.startDate
      : `${payload.startDate} to ${payload.endDate}`;
  const timeRange =
    payload.startTime && payload.endTime
      ? `${payload.startTime} – ${payload.endTime}`
      : payload.startTime || 'Schedule details on event page';
  const appUrl = process.env.APP_URL?.trim();
  const eventLink = appUrl
    ? `${appUrl.replace(/\/+$/, '')}/?register=${encodeURIComponent(payload.eventId)}`
    : '';

  const subject = options?.isTestEmail
    ? `[SMTP Test] ${cfg.senderName} QR Email Verification (${safeCode})`
    : `Registration Confirmed: ${safeEventName} (${safeCode})`;

  const textLines = [
    `Hello ${payload.fullName},`,
    '',
    options?.isTestEmail
      ? `This is a test verification email from ${cfg.senderName} confirming your Gmail SMTP connection and QR check-in attachment.`
      : `Your registration for "${payload.eventName}" is confirmed!`,
    '',
    `Registration ID: ${payload.registrationCode}`,
    `Event: ${payload.eventName}`,
    ...(payload.eventDescription ? [`Description: ${payload.eventDescription}`] : []),
    `Date: ${dateRange}`,
    `Time: ${timeRange}`,
    `Venue: ${payload.venue}`,
    `Member Name: ${payload.fullName}`,
    `Member Email: ${payload.email}`,
    `Member Phone: ${payload.phone}`,
    ...(payload.department ? [`Department / Organization: ${payload.department}`] : []),
    ...(options?.hasQrAttachment
      ? ['Check-in Pass: Your scannable QR code pass is attached to this email as a PNG image.']
      : []),
    ...(eventLink ? ['', `View event details: ${eventLink}`] : []),
    '',
    'Please present your Registration ID or attached QR code at event check-in.',
    `Sent by ${cfg.senderName} (${cfg.user}).`,
  ];

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="background-color:#0f172a;padding:24px 28px;color:#ffffff;">
                <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8;">${escapeHtml(cfg.senderName)}</p>
                <h1 style="margin:6px 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">${options?.isTestEmail ? 'SMTP & QR Email Test Passed' : 'Event Registration Confirmed'}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 14px;font-size:16px;font-weight:600;color:#0f172a;">Hello ${escapeHtml(payload.fullName)},</p>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
                  ${
                    options?.isTestEmail
                      ? `Your Gmail SMTP integration for <strong>${escapeHtml(cfg.senderName)}</strong> is active and delivering QR confirmation passes.`
                      : `Thank you for registering. Your seat for <strong>${escapeHtml(payload.eventName)}</strong> is confirmed. Present your Registration ID or scan the attached QR check-in pass upon arrival.`
                  }
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:22px;">
                  <tr>
                    <td style="padding:16px 18px;vertical-align:middle;">
                      <p style="margin:0;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#475569;">Unique Registration ID</p>
                      <p style="margin:4px 0 0;font-size:20px;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#0f172a;">${escapeHtml(payload.registrationCode)}</p>
                      <p style="margin:8px 0 0;font-size:12px;color:#475569;">QR check-in pass attached (${escapeHtml(safeCode)}-checkin-qr.png)</p>
                    </td>
                    ${
                      options?.hasQrAttachment
                        ? `<td align="right" style="padding:12px 16px;width:130px;vertical-align:middle;">
                      <img src="cid:registration-qr-code" alt="Registration QR Code" width="116" height="116" style="display:block;border:4px solid #ffffff;border-radius:6px;background:#ffffff;" />
                    </td>`
                        : ''
                    }
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
                  <tr>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;width:140px;vertical-align:top;">Event Name</td>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;">${escapeHtml(payload.eventName)}</td>
                  </tr>
                  ${
                    payload.eventDescription
                      ? `<tr>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;vertical-align:top;">Overview</td>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#334155;line-height:1.5;">${escapeHtml(payload.eventDescription)}</td>
                  </tr>`
                      : ''
                  }
                  <tr>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;vertical-align:top;">Date</td>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(dateRange)}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;vertical-align:top;">Time</td>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(timeRange)}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;vertical-align:top;">Venue</td>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(payload.venue)}</td>
                  </tr>
                  ${
                    payload.department
                      ? `<tr>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;vertical-align:top;">Department / Org</td>
                    <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(payload.department)}</td>
                  </tr>`
                      : ''
                  }
                  <tr>
                    <td style="padding:10px 0;color:#64748b;vertical-align:top;">Member Details</td>
                    <td style="padding:10px 0;color:#0f172a;">${escapeHtml(payload.fullName)}<br/>${escapeHtml(payload.email)} · ${escapeHtml(payload.phone)}</td>
                  </tr>
                </table>

                ${
                  eventLink
                    ? `<div style="margin-top:24px;">
                  <a href="${escapeHtml(eventLink)}" style="display:inline-block;padding:11px 18px;background-color:#0f172a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;border-radius:6px;">View Event Details</a>
                </div>`
                    : ''
                }
              </td>
            </tr>
            <tr>
              <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:12px;color:#64748b;">
                Sent automatically by ${escapeHtml(cfg.senderName)} (${escapeHtml(cfg.user)}). Your QR code pass is attached for quick event check-in.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject,
    text: textLines.join('\n'),
    html,
  };
}

export async function verifySmtpConnection(): Promise<SmtpVerificationResult> {
  const cfg = getSmtpRuntimeConfig();
  const configured = isEmailServiceConfigured();

  if (!configured) {
    const msg =
      'Gmail SMTP is missing a valid GMAIL_APP_PASSWORD in backend .env (currently empty or placeholder).';
    console.warn(`[EmailService] SMTP verification skipped: ${msg}`);
    return {
      connected: false,
      configured: false,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: cfg.user,
      senderName: cfg.senderName,
      message: msg,
    };
  }

  try {
    const transporter = createTransporter();
    await transporter.verify();
    console.info(
      `[EmailService] Gmail SMTP verified cleanly (${cfg.host}:${cfg.port}, user=${cfg.user}).`
    );
    return {
      connected: true,
      configured: true,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: cfg.user,
      senderName: cfg.senderName,
      message: `SMTP connection verified successfully (${cfg.host}:${cfg.port} as ${cfg.user}).`,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unable to connect to Gmail SMTP.';
    console.error(`[EmailService] SMTP verification failed (${cfg.host}:${cfg.port}): ${errMsg}`);
    return {
      connected: false,
      configured: true,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: cfg.user,
      senderName: cfg.senderName,
      message: `SMTP connection failed: ${errMsg}`,
    };
  }
}

export async function sendRegistrationConfirmationEmail(
  payload: RegistrationEmailPayload,
  options?: { isTestEmail?: boolean }
): Promise<RegistrationEmailResult> {
  const cfg = getSmtpRuntimeConfig();
  const configured = isEmailServiceConfigured();
  if (!configured) {
    const msg =
      'Gmail SMTP App Password (GMAIL_APP_PASSWORD) is not configured in backend .env. Your registration remains saved in the database.';
    console.warn(`[EmailService] Confirmation email not sent for ${payload.registrationCode}: ${msg}`);
    return {
      delivered: false,
      status: 'failed',
      reason: msg,
      providerConfigured: false,
    };
  }

  try {
    const qrBuffer = await generateRegistrationQrBuffer(payload);
    const safeCode = stripHeaderControls(payload.registrationCode).replace(/[^a-zA-Z0-9_-]/g, '');
    const transporter = createTransporter();
    const { subject, text, html } = buildRegistrationConfirmationEmail(payload, {
      hasQrAttachment: true,
      isTestEmail: options?.isTestEmail,
    });

    const info = await transporter.sendMail({
      from: cfg.fromAddress,
      to: stripHeaderControls(payload.email),
      subject,
      text,
      html,
      attachments: [
        {
          filename: `${safeCode || 'event'}-inline-qr.png`,
          content: qrBuffer,
          cid: 'registration-qr-code',
          contentType: 'image/png',
        },
        {
          filename: `${safeCode || 'event'}-checkin-qr.png`,
          content: qrBuffer,
          contentDisposition: 'attachment',
          contentType: 'image/png',
        },
      ],
    });

    console.info(
      `[EmailService] QR confirmation email sent (${payload.registrationCode} -> ${payload.email}, messageId=${info.messageId || 'n/a'}).`
    );

    return {
      delivered: true,
      status: 'sent',
      messageId: info.messageId || undefined,
      reason: `QR confirmation email delivered to ${payload.email}.`,
      providerConfigured: true,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'SMTP delivery failed.';
    console.error(
      `[EmailService] Email delivery failed for ${payload.registrationCode} (${payload.email}): ${message}`
    );
    return {
      delivered: false,
      status: 'failed',
      reason: `Email delivery could not be completed (${message}). Your registration remains saved and confirmed.`,
      providerConfigured: true,
    };
  }
}

export async function sendSmtpTestEmail(recipientEmail: string): Promise<
  RegistrationEmailResult & { verification: SmtpVerificationResult }
> {
  const verification = await verifySmtpConnection();
  if (!verification.connected) {
    return {
      delivered: false,
      status: 'failed',
      reason: verification.message,
      providerConfigured: verification.configured,
      verification,
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const res = await sendRegistrationConfirmationEmail(
    {
      fullName: 'Event Administrator (SMTP Test)',
      email: recipientEmail,
      phone: '+91 90000 00000',
      department: 'Administration',
      registrationCode: 'EVT-TESTQR',
      eventId: 'smtp_test',
      eventName: 'Gmail SMTP & QR Check-In Verification',
      eventDescription:
        'Automated test confirming Gmail SMTP delivery with attached QR check-in pass.',
      startDate: today,
      endDate: today,
      startTime: '09:00',
      endTime: '17:00',
      venue: 'Event Management System Verification',
    },
    { isTestEmail: true }
  );

  return {
    ...res,
    verification,
  };
}
