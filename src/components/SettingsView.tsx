import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Mail, ShieldAlert, XCircle } from 'lucide-react';
import type { CurrencyCode, DateFormatOption, ProviderStatus, UserProfileRecord } from '../../shared/types';
import {
  fetchHealthAndProviders,
  sendAdminTestEmailApi,
  verifyAdminSmtpApi,
} from '../lib/apiClient';

interface SettingsViewProps {
  profile: UserProfileRecord | null;
  isDemoMode: boolean;
  onSaveProfile: (patch: Pick<UserProfileRecord, 'displayName' | 'currency' | 'dateFormat'>) => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAllUserData: () => Promise<void>;
}

export function SettingsView({
  profile,
  isDemoMode,
  onSaveProfile,
  onSignOut,
  onDeleteAllUserData,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || 'Event Organiser');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'INR');
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(profile?.dateFormat || 'DD/MM/YYYY');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const [smtpVerifying, setSmtpVerifying] = useState(false);
  const [smtpSendingTest, setSmtpSendingTest] = useState(false);
  const [testRecipient, setTestRecipient] = useState('');
  const [smtpNotice, setSmtpNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setCurrency(profile.currency);
      setDateFormat(profile.dateFormat);
    }
  }, [profile]);

  useEffect(() => {
    fetchHealthAndProviders()
      .then((res) => setProviders(res.providers))
      .catch(() => {});
  }, []);

  const handleVerifySmtp = async () => {
    if (isDemoMode || smtpVerifying) return;
    setSmtpVerifying(true);
    setSmtpNotice(null);
    try {
      const res = await verifyAdminSmtpApi();
      setSmtpNotice({ ok: res.connected, text: res.message });
    } catch (err) {
      setSmtpNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to verify Gmail SMTP connection.',
      });
    } finally {
      setSmtpVerifying(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode || smtpSendingTest || !testRecipient.trim()) return;
    setSmtpSendingTest(true);
    setSmtpNotice(null);
    try {
      const res = await sendAdminTestEmailApi(testRecipient.trim());
      setSmtpNotice({ ok: res.delivered, text: res.reason });
    } catch (err) {
      setSmtpNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to send test email.',
      });
    } finally {
      setSmtpSendingTest(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({ displayName, currency, dateFormat });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Profile & Preferences */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Profile & Preferences</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={isDemoMode}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Account Identifier</label>
            <input
              type="text"
              value={profile?.email || 'Administrator'}
              disabled
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Default Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              disabled={isDemoMode}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white disabled:bg-slate-50"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Date Format</label>
            <select
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value as DateFormatOption)}
              disabled={isDemoMode}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white disabled:bg-slate-50"
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          {savedNotice ? (
            <span className="text-xs text-emerald-700 font-medium">Preferences saved.</span>
          ) : (
            <span className="text-xs text-slate-500">
              {isDemoMode ? 'Sign in to customize preferences.' : 'Changes apply to newly created events.'}
            </span>
          )}
          <button
            type="submit"
            disabled={isDemoMode || saving}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Gmail SMTP Email Diagnostics */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Mail className="w-4 h-4 text-slate-700" />
              <span>Gmail SMTP & QR Confirmation Emails</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Automatic QR-code confirmation emails sent via Nodemailer on the backend server.
            </p>
          </div>
          {providers?.emailConfigured ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" /> Configured
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
              <ShieldAlert className="w-4 h-4" /> App Password Required
            </span>
          )}
        </div>

        {providers && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-md p-4">
            <div>
              <span className="text-slate-500 block">Sender Name</span>
              <span className="font-medium text-slate-900">
                {providers.emailSenderName || 'Event Management System'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Sender Email</span>
              <span className="font-mono text-slate-900">
                {providers.emailSenderAddress || 'binittababu2004@gmail.com'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">SMTP Host & Port</span>
              <span className="font-mono text-slate-900">
                {providers.smtpHost || 'smtp.gmail.com'}:{providers.smtpPort || 465}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Credentials Storage</span>
              <span className="text-slate-700">Backend `.env` (`GMAIL_APP_PASSWORD`)</span>
            </div>
          </div>
        )}

        {!isDemoMode && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={smtpVerifying}
                onClick={handleVerifySmtp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60"
              >
                {smtpVerifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{smtpVerifying ? 'Checking SMTP...' : 'Test SMTP Connection'}</span>
              </button>
            </div>

            <form onSubmit={handleSendTestEmail} className="flex flex-wrap items-center gap-2">
              <input
                type="email"
                required
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="Enter recipient email for QR test email..."
                className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={smtpSendingTest || !testRecipient.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
              >
                {smtpSendingTest && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{smtpSendingTest ? 'Sending Test...' : 'Send Test QR Email'}</span>
              </button>
            </form>

            {smtpNotice && (
              <div
                className={`p-3 rounded-md border text-xs ${
                  smtpNotice.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {smtpNotice.text}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Connected Data Sources */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Connected External Data Sources</h3>
        <p className="text-xs text-slate-600">
          Live status of configured server-side integrations. Missing optional services automatically fall back to
          clearly labelled curated demo catalogs.
        </p>

        {providers && (
          <ul className="divide-y divide-slate-200 text-sm">
            <li className="py-3 flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-900">Gemini Multi-Agent AI & Grounding</p>
                <p className="text-xs text-slate-500">Configured via server environment variable GEMINI_API_KEY</p>
              </div>
              {providers.geminiConfigured ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" /> Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                  <XCircle className="w-4 h-4" /> Deterministic Fallback
                </span>
              )}
            </li>
            <li className="py-3 flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-900">Google Places API (New)</p>
                <p className="text-xs text-slate-500">Optional live venue search & photos via GOOGLE_PLACES_API_KEY</p>
              </div>
              {providers.placesConfigured ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" /> Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <XCircle className="w-4 h-4" /> Using Gemini Maps / Demo Fallback
                </span>
              )}
            </li>
            <li className="py-3 flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-900">Open-Meteo Weather Forecasts</p>
                <p className="text-xs text-slate-500">Live 16-day meteorological forecast API (no key required)</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Connected
              </span>
            </li>
          </ul>
        )}
      </div>

      {/* Account Controls */}
      {!isDemoMode && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Account Session & Data Deletion</h3>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteAccount(true)}
              className="px-4 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100"
            >
              Delete All My EventFlow Data
            </button>
          </div>
        </div>
      )}

      {confirmDeleteAccount && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6">
            <h3 className="text-base font-semibold text-slate-900">Delete Account Data?</h3>
            <p className="mt-2 text-sm text-slate-600">
              This will permanently remove all of your events, saved items, and registrations from the database and sign you out.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmDeleteAccount(false);
                  await onDeleteAllUserData();
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-md hover:bg-red-800"
              >
                Confirm Deletion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
