import React, { useState } from 'react';
import { useMutation } from 'convex/react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { setSessionToken } from '../lib/session';
import { Logo } from './Logo';

export type PortalRole = 'student' | 'host' | 'admin';
export type PortalMode = 'login' | 'signup';

interface NamePasswordAuthPageProps {
  role: PortalRole;
  mode: PortalMode;
}

const ROLE_META: Record<
  PortalRole,
  {
    label: string;
    icon: React.FC<{ className?: string }>;
    loginHref: string;
    signupHref: string;
    dashboardHref: string;
    accentBg: string;
    accentText: string;
    loginSubtitle: string;
    signupSubtitle: string;
  }
> = {
  student: {
    label: 'Student',
    icon: GraduationCap,
    loginHref: '/student/login/',
    signupHref: '/student/signup/',
    dashboardHref: '/student.html',
    accentBg: 'bg-[#EDE8FF]',
    accentText: 'text-[#7047F5]',
    loginSubtitle: 'Sign in with your approved Name and Password to access events, payments, and tickets.',
    signupSubtitle: 'Create your Student account and log in right away to explore events and tickets.',
  },
  host: {
    label: 'Host',
    icon: QrCode,
    loginHref: '/host/login/',
    signupHref: '/host/signup/',
    dashboardHref: '/host.html',
    accentBg: 'bg-blue-50',
    accentText: 'text-[#3987FF]',
    loginSubtitle: 'Sign in with your approved Host Name and Password to access Event Check-In Operations.',
    signupSubtitle: 'Request Host access. An Administrator must approve your request before login.',
  },
  admin: {
    label: 'Admin',
    icon: ShieldCheck,
    loginHref: '/admin/login/',
    signupHref: '/admin/signup/',
    dashboardHref: '/admin.html',
    accentBg: 'bg-indigo-100',
    accentText: 'text-[#17145C]',
    loginSubtitle: 'Sign in with your authorized Administrator Name and Password.',
    signupSubtitle: 'Submit an Admin access request for authorization by the primary Administrator.',
  },
};

function formatCleanAuthError(raw?: string | null, isLogin = false): string {
  const msg = String(raw ?? '').trim();
  if (/Invalid name or password/i.test(msg)) {
    return 'Invalid name or password. Please try again.';
  }
  if (/awaiting administrator approval/i.test(msg)) {
    return 'Your account is awaiting administrator approval.';
  }
  if (/rejected/i.test(msg)) {
    return 'Your account request has been rejected. Please contact the administrator.';
  }
  if (/disabled/i.test(msg)) {
    return 'Your account has been disabled. Please contact the administrator.';
  }
  if (/Too many failed login attempts/i.test(msg)) {
    const match = msg.match(/Too many failed login attempts\.[^.\n]*\./i);
    return match ? match[0] : 'Too many failed login attempts. Please try again later.';
  }
  if (/already registered|Password must be|do not match|too common|at least 2/i.test(msg)) {
    // Strip Convex wrapper prefix if present
    const cleaned = msg.replace(/^.*Server Error:\s*/is, '').split('\n')[0].trim();
    return cleaned || 'Please check your input and try again.';
  }
  return isLogin
    ? 'Invalid name or password. Please try again.'
    : 'Unable to submit registration request. Please try again.';
}

export const NamePasswordAuthPage: React.FC<NamePasswordAuthPageProps> = ({ role, mode }) => {
  const meta = ROLE_META[role];
  const Icon = meta.icon;
  const isLogin = mode === 'login';
  const heading = `${meta.label} ${isLogin ? 'Login' : 'Signup'}`;

  const loginMutation = useMutation(api.nameAuth.loginWithNamePassword);
  const signupMutation = useMutation(api.nameAuth.signupWithNamePassword);

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Name is mandatory and must be at least 2 characters.');
      return;
    }
    if (isLogin) {
      if (!password) {
        setError('Password is required.');
        return;
      }
      setBusy(true);
      try {
        const res = await loginMutation({
          role,
          name: trimmedName,
          password,
          userAgent: navigator.userAgent,
        });
        setSessionToken(res.sessionToken);
        window.location.href = res.redirectTo || meta.dashboardHref;
      } catch (err: any) {
        setError(formatCleanAuthError(err?.message, true));
      } finally {
        setBusy(false);
      }
    } else {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Password and Confirm Password do not match.');
        return;
      }
      setBusy(true);
      try {
        const res = await signupMutation({
          role,
          name: trimmedName,
          password,
          confirmPassword,
        });
        if (!res.ok) {
          setError(res.message);
          return;
        }
        setSuccessMsg(res.message);
        setName('');
        setPassword('');
        setConfirmPassword('');
      } catch (err: any) {
        setError(formatCleanAuthError(err?.message, false));
      } finally {
        setBusy(false);
      }
    }
  };

  const isRestrictedSignup = !isLogin && role !== 'student';

  if (isRestrictedSignup) {
    return (
      <div className="min-h-screen bg-[#F7F7FF] flex flex-col justify-between px-4 py-8">
        <div className="w-full max-w-md mx-auto my-auto space-y-6">
          <div className="flex justify-center">
            <a href="/" aria-label="HUVVAN CONNECT Home">
              <Logo />
            </a>
          </div>
          <div className="hc-card p-7 sm:p-8 space-y-4 text-center">
            <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${meta.accentBg} ${meta.accentText}`}>
              <Icon className="h-6 w-6" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#171936]">
              {role === 'host' ? 'Host Registration is Invitation-Only' : 'Admin Registration is Restricted'}
            </h1>
            <p className="text-sm text-[#747895]">
              {role === 'host'
                ? 'Host accounts are created exclusively by an authorized Administrator inside the Admin Console. Use your personal invitation link after verifying your email.'
                : 'Public Administrator registration is disabled. Existing Administrators may sign in using their authorized credentials.'}
            </p>
            <div className="pt-2 flex flex-col gap-2.5">
              <a href="/login.html" className="hc-btn-primary w-full justify-center">
                Go to Unified Login
              </a>
              <a href={meta.loginHref} className="hc-btn-secondary w-full justify-center">
                {meta.label} Login
              </a>
            </div>
            <div className="border-t border-[#E8E8F5] pt-4">
              <a href="/" className="inline-flex items-center gap-1.5 text-xs text-[#747895] hover:text-[#171936]">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7FF] flex flex-col justify-between px-4 py-8">
      <div className="w-full max-w-md mx-auto my-auto space-y-6">
        <div className="flex justify-center">
          <a href="/" aria-label="HUVVAN CONNECT Home">
            <Logo />
          </a>
        </div>

        <div className="hc-card p-7 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${meta.accentBg} ${meta.accentText}`}>
              <Icon className="h-6 w-6" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#171936]">{heading}</h1>
            <p className="text-sm text-[#747895]">
              {isLogin ? meta.loginSubtitle : meta.signupSubtitle}
            </p>
          </div>

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-start gap-2" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor={`${role}-${mode}-name`} className="hc-label">
                Name *
              </label>
              <input
                id={`${role}-${mode}-name`}
                name="name"
                type="text"
                required
                autoComplete="username"
                placeholder={`Enter your ${meta.label.toLowerCase()} login name`}
                className="hc-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor={`${role}-${mode}-password`} className="hc-label">
                Password *
              </label>
              <div className="relative">
                <input
                  id={`${role}-${mode}-password`}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isLogin ? 1 : 8}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  placeholder={isLogin ? 'Enter your password' : 'Minimum 8 characters'}
                  className="hc-input pr-11"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#747895] hover:text-[#171936] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {!isLogin && (
              <div>
                <label htmlFor={`${role}-signup-confirm`} className="hc-label">
                  Confirm Password *
                </label>
                <div className="relative">
                  <input
                    id={`${role}-signup-confirm`}
                    name="confirmPassword"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    className="hc-input pr-11"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#747895] hover:text-[#171936] cursor-pointer"
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="hc-btn-primary w-full min-h-[46px] text-sm font-semibold"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isLogin ? 'Signing in…' : 'Submitting request…'}
                </>
              ) : isLogin ? (
                'Login'
              ) : (
                'Signup'
              )}
            </button>
          </form>

          <div className="border-t border-[#E8E8F5] pt-4 flex flex-col items-center gap-2.5 text-xs">
            {isLogin && role === 'student' && (
              <a href={meta.signupHref} className="font-semibold text-[#7047F5] hover:underline">
                Create Student Account
              </a>
            )}
            {isLogin && role === 'host' && (
              <>
                <a href="/login.html" className="font-semibold text-[#3987FF] hover:underline">
                  Sign in with Email OTP (Clerk)
                </a>
                <p className="text-center text-[11px] text-[#747895]">
                  Host accounts are created exclusively by authorized Administrators.
                </p>
              </>
            )}
            {isLogin && role === 'admin' && (
              <p className="text-center text-[11px] text-[#747895]">
                Administrator registration is restricted to the platform owner.
              </p>
            )}
            {!isLogin && (
              <a href={meta.loginHref} className="font-semibold text-[#7047F5] hover:underline">
                Already have an account? Login
              </a>
            )}
            <a href="/" className="inline-flex items-center gap-1.5 text-[#747895] hover:text-[#171936]">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
            </a>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-[#747895] mt-8">
        HUVVAN CONNECT • Connect. Innovate. Build. Grow.
      </p>
    </div>
  );
};

