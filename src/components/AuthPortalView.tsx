import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { validateMemberSignupInput } from '../../shared/planningMath';
import type { AuthUser } from '../../shared/types';
import {
  loginAdminApi,
  loginMemberApi,
  registerMemberApi,
} from '../lib/apiClient';

export type AuthPortalMode = 'member-login' | 'member-register' | 'admin-login';

interface AuthPortalViewProps {
  initialMode?: AuthPortalMode;
  notice?: string | null;
  onAuthenticated: (user: AuthUser) => void;
  onBack?: () => void;
}

export function AuthPortalView({
  initialMode = 'member-login',
  notice = null,
  onAuthenticated,
  onBack,
}: AuthPortalViewProps) {
  const [mode, setMode] = useState<AuthPortalMode>(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(notice);

  // Admin login fields
  const [adminId, setAdminId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Member login fields
  const [memberEmail, setMemberEmail] = useState('');
  const [memberPassword, setMemberPassword] = useState('');

  // Member registration fields
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regFieldErrors, setRegFieldErrors] = useState<Record<string, string>>({});

  const switchMode = (next: AuthPortalMode) => {
    setMode(next);
    setFormError(null);
    setRegFieldErrors({});
    if (next !== 'member-login') {
      setSuccessNotice(null);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSuccessNotice(null);

    if (!adminId.trim() || !adminPassword) {
      setFormError('Please enter both your Admin ID and password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginAdminApi(adminId.trim(), adminPassword);
      setAdminPassword('');
      onAuthenticated(res.user);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid administrator credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMemberLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (!memberEmail.trim() || !memberPassword) {
      setFormError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginMemberApi(memberEmail.trim(), memberPassword);
      setMemberPassword('');
      onAuthenticated(res.user);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid email address or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMemberRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSuccessNotice(null);

    const errors = validateMemberSignupInput({
      fullName: regFullName,
      email: regEmail,
      phone: regPhone,
      password: regPassword,
      confirmPassword: regConfirmPassword,
    });
    setRegFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const res = await registerMemberApi({
        fullName: regFullName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
      });
      const createdEmail = res.member.email || regEmail.trim().toLowerCase();
      setMemberEmail(createdEmail);
      setMemberPassword('');
      setRegFullName('');
      setRegEmail('');
      setRegPhone('');
      setRegPassword('');
      setRegConfirmPassword('');
      setRegFieldErrors({});
      setMode('member-login');
      setSuccessNotice(
        res.message || 'Account created successfully. Please sign in with your email and password.'
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to register member account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <span className="text-lg font-bold tracking-tight text-slate-900">EventFlow</span>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Role-Based Access Portal
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-xl w-full space-y-6">
          {/* Clear Role Distinction Selector */}
          <div className="bg-white border border-slate-200 rounded-lg p-2 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => switchMode('member-login')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-md transition-colors ${
                mode === 'member-login'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Member Login</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('member-register')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-md transition-colors ${
                mode === 'member-register'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Member Sign Up</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('admin-login')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-md transition-colors ${
                mode === 'admin-login'
                  ? 'bg-blue-800 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin Login</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 shadow-sm">
            {successNotice && mode === 'member-login' && (
              <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-md flex items-start gap-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <span>{successNotice}</span>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800"
              >
                {formError}
              </div>
            )}

            {/* 1. EVENT MEMBER LOGIN */}
            {mode === 'member-login' && (
              <form onSubmit={handleMemberLoginSubmit} className="space-y-5" noValidate>
                <div className="border-b border-slate-200 pb-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                    Event Member Access
                  </p>
                  <h1 className="mt-1 text-xl font-bold text-slate-900">
                    Event Member Sign In
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    Sign in to browse available events, register your seat, check confirmation status, and receive email confirmations.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="member-login-email"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Email Address
                  </label>
                  <input
                    id="member-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="member@example.com"
                    className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="member-login-password"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Password
                  </label>
                  <input
                    id="member-login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? 'Signing In...' : 'Sign In as Event Member'}</span>
                </button>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>New to EventFlow?</span>
                  <button
                    type="button"
                    onClick={() => switchMode('member-register')}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Create Member Account
                  </button>
                </div>
              </form>
            )}

            {/* 2. EVENT MEMBER REGISTRATION */}
            {mode === 'member-register' && (
              <form onSubmit={handleMemberRegisterSubmit} className="space-y-4" noValidate>
                <div className="border-b border-slate-200 pb-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                    New Event Member Account
                  </p>
                  <h1 className="mt-1 text-xl font-bold text-slate-900">
                    Event Member Registration
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    Create your participant account to register for upcoming events and track your confirmation status.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="reg-member-name"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Full Name *
                  </label>
                  <input
                    id="reg-member-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    placeholder="e.g., Ananya Nair"
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {regFieldErrors.fullName && (
                    <p className="mt-1 text-xs text-red-700">{regFieldErrors.fullName}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-member-email"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Email Address *
                    </label>
                    <input
                      id="reg-member-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {regFieldErrors.email && (
                      <p className="mt-1 text-xs text-red-700">{regFieldErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-member-phone"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Phone Number *
                    </label>
                    <input
                      id="reg-member-phone"
                      type="tel"
                      autoComplete="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {regFieldErrors.phone && (
                      <p className="mt-1 text-xs text-red-700">{regFieldErrors.phone}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-member-password"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Password *
                    </label>
                    <input
                      id="reg-member-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {regFieldErrors.password && (
                      <p className="mt-1 text-xs text-red-700">{regFieldErrors.password}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-member-confirm"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Confirm Password *
                    </label>
                    <input
                      id="reg-member-confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {regFieldErrors.confirmPassword && (
                      <p className="mt-1 text-xs text-red-700">{regFieldErrors.confirmPassword}</p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? 'Creating Account...' : 'Create Member Account'}</span>
                </button>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>Already registered as a member?</span>
                  <button
                    type="button"
                    onClick={() => switchMode('member-login')}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Sign In Instead
                  </button>
                </div>
              </form>
            )}

            {/* 3. ADMIN LOGIN ONLY (NO ADMIN REGISTRATION) */}
            {mode === 'admin-login' && (
              <form onSubmit={handleAdminSubmit} className="space-y-5" noValidate>
                <div className="border-b border-slate-200 pb-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-800 inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Restricted Administrator Portal</span>
                  </p>
                  <h1 className="mt-1 text-xl font-bold text-slate-900">
                    Administrator Sign In
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    Sign in with the authorised Administrator ID and password to manage events, AI planning workspaces, and participant registrations.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="admin-login-id"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Admin ID
                  </label>
                  <input
                    id="admin-login-id"
                    type="text"
                    autoComplete="username"
                    required
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder="Enter admin ID"
                    className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-login-password"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Password
                  </label>
                  <input
                    id="admin-login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter password"
                    className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-800 rounded-md hover:bg-blue-900 disabled:opacity-60 transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? 'Verifying Credentials...' : 'Sign In to Admin Dashboard'}</span>
                </button>

                <div className="pt-3 border-t border-slate-200 text-xs text-slate-500">
                  Administrator access is login-only. Public sign-ups are exclusively available for Event Members.
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
