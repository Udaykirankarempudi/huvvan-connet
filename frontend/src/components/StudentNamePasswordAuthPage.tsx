import React, { useMemo, useState } from 'react';
import { useMutation } from 'convex/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Sparkles,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import { getSessionToken, setSessionToken } from '../lib/session';
import { RoyalMetallicVisual } from './RoyalMetallicVisual';
import '../styles/royalMetallicAuth.css';

export interface StudentNamePasswordAuthPageProps {
  mode: 'login' | 'signup';
}

function getPasswordStrength(pw: string): {
  score: number;
  label: string;
  barClass: string;
  textClass: string;
} {
  if (!pw) return { score: 0, label: '', barClass: 'bg-zinc-700', textClass: 'text-[#9CA3AF]' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 15) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;

  if (pw.length < 8) {
    return { score: 1, label: 'Too short (min 8 chars)', barClass: 'bg-[#F87171]', textClass: 'text-[#F87171]' };
  }
  if (score <= 2) {
    return { score: 2, label: 'Weak — try a longer phrase', barClass: 'bg-amber-400', textClass: 'text-amber-300' };
  }
  if (score <= 3) {
    return { score: 3, label: 'Fair', barClass: 'bg-[#C0C0C0]', textClass: 'text-[#E5E7EB]' };
  }
  return { score: 4, label: 'Strong', barClass: 'bg-[#4ADE80]', textClass: 'text-[#4ADE80]' };
}

export const StudentNamePasswordAuthPage: React.FC<StudentNamePasswordAuthPageProps> = ({
  mode,
}) => {
  const isLogin = mode === 'login';
  const signupStudent = useMutation(api.studentAuth.signupStudent);
  const loginStudent = useMutation(api.studentAuth.loginStudent);
  const resetWithRecovery = useMutation(api.studentAuth.resetStudentPasswordWithRecoveryCode);

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [suggestedName, setSuggestedName] = useState<string | null>(null);
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!name.trim() || !recoveryCode.trim()) {
      setError('Please enter your name and recovery code.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await resetWithRecovery({
        name: name.trim(),
        recoveryCode: recoveryCode.trim(),
        newPassword: password,
        confirmPassword,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setSuccessMsg(res.message);
      setShowRecovery(false);
      setRecoveryCode('');
      setPassword('');
      setConfirmPassword('');
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuggestedName(null);

    const trimmedName = name.trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      setError('Please enter your name.');
      return;
    }
    if (!isLogin && trimmedName.length < 2) {
      setError('Please enter at least 2 characters for your name.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (!isLogin) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (isLogin) {
        const prevToken = getSessionToken() ?? undefined;
        const res = await loginStudent({
          name: trimmedName,
          password,
          previousSessionToken: prevToken,
          userAgent: navigator.userAgent,
        });
        if (!res.ok) {
          setError(res.message);
          return;
        }
        setSessionToken(res.sessionToken);
        window.location.href = '/student.html';
      } else {
        const res = await signupStudent({
          name: trimmedName,
          password,
          confirmPassword,
          userAgent: navigator.userAgent,
        });
        if (!res.ok) {
          setError(res.message);
          if ('suggestedName' in res && res.suggestedName) {
            setSuggestedName(res.suggestedName);
          }
          return;
        }
        setSessionToken(res.sessionToken);
        window.location.href = '/student.html';
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="royal-metallic-auth royal-metallic-auth--student">
      {/* Full-width Royal Metallic Header */}
      <header className="rm-header">
        <a href="/" className="inline-flex items-center gap-2.5 shrink-0" aria-label="HUVVAN CONNECT Home">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#121318] border border-[rgba(212,175,55,0.42)] shadow-[0_6px_16px_-8px_rgba(212,175,55,0.45)]">
            <img src="/huvvan-logo.png" alt="HUVVAN CONNECT" className="h-7 w-7 object-contain" />
          </span>
          <div className="leading-tight">
            <p className="font-display text-sm sm:text-base font-extrabold tracking-tight">
              <span className="text-[#E5E7EB]">HUVVAN</span>{' '}
              <span className="rm-text-gold">CONNECT</span>
            </p>
            <p className="hidden sm:block text-[10px] font-medium text-[#9CA3AF]">
              Connect with the Future.
            </p>
          </div>
        </a>

        <a
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C0C0C0] hover:text-[#F3D77F] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Back to Home</span>
          <span className="sm:hidden">Home</span>
        </a>
      </header>

      {/* Edge-to-edge 52% Visual / 48% Auth Split */}
      <main className="rm-split">
        <section className="rm-visual-pane">
          <div className="hidden sm:flex justify-center mb-6">
            <RoyalMetallicVisual role="student" variant={mode} />
          </div>

          <div className="space-y-3.5 max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(212,175,55,0.36)] bg-[rgba(212,175,55,0.12)] px-3.5 py-1 text-[11px] font-semibold tracking-wide text-[#F3D77F]">
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              Student Portal
            </span>

            <h1 className="font-display text-3xl sm:text-4xl xl:text-[3rem] font-extrabold leading-[1.08] tracking-tight">
              {isLogin ? (
                <>
                  <span className="rm-text-silver">Welcome Back,</span>{' '}
                  <span className="rm-text-gold">Student.</span>
                </>
              ) : (
                <>
                  <span className="rm-text-silver">Build Your</span>{' '}
                  <span className="rm-text-gold">Tomorrow.</span>
                </>
              )}
            </h1>

            <p className="text-sm sm:text-base text-[#9CA3AF] leading-relaxed max-w-md mx-auto">
              {isLogin
                ? 'Continue your journey. Connect with the Future.'
                : 'Discover opportunities, connect with innovators and unlock your potential.'}
            </p>
          </div>
        </section>

        <section className="rm-form-pane">
          <div className="rm-card space-y-5">
            <div className="text-center space-y-1.5">
              <div className="rm-medallion mx-auto h-12 w-12">
                {showRecovery && isLogin ? (
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <GraduationCap className="h-6 w-6" aria-hidden="true" />
                )}
              </div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#E5E7EB]">
                {showRecovery && isLogin
                  ? 'Reset Password'
                  : isLogin
                    ? 'Welcome Back'
                    : 'Create Your Account'}
              </h2>
              <p className="text-sm text-[#9CA3AF]">
                {showRecovery && isLogin
                  ? 'Enter your login name, a single-use recovery code, and a new password.'
                  : isLogin
                    ? 'Sign in to continue your journey.'
                    : 'Start your journey with us.'}
              </p>
            </div>

            {successMsg && (
              <div
                className="rounded-xl border border-[rgba(74,222,128,0.4)] bg-[rgba(74,222,128,0.1)] px-4 py-3 text-xs text-[#4ADE80] flex items-start gap-2"
                role="status"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            )}

            {error && (
              <div
                className="rounded-xl border border-[rgba(248,113,113,0.45)] bg-[rgba(248,113,113,0.1)] px-4 py-3 text-xs text-[#F87171] space-y-2"
                role="alert"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                {suggestedName && (
                  <button
                    type="button"
                    onClick={() => {
                      setName(suggestedName);
                      setSuggestedName(null);
                      setError(null);
                    }}
                    className="rm-btn-secondary"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#F3D77F]" aria-hidden="true" />
                    Use &ldquo;{suggestedName}&rdquo;
                  </button>
                )}
              </div>
            )}

            {showRecovery && isLogin ? (
              <form onSubmit={handleRecoverySubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="rec-name" className="rm-label">Name *</label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="rec-name"
                      type="text"
                      required
                      className="rm-input rm-input-icon-left"
                      placeholder="Enter your login name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="rec-code" className="rm-label">Recovery Code *</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="rec-code"
                      type="text"
                      required
                      placeholder="XXXX-XXXX"
                      className="rm-input rm-input-icon-left font-mono uppercase"
                      value={recoveryCode}
                      onChange={(e) => setRecoveryCode(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="rec-new-pw" className="rm-label">New Password *</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="rec-new-pw"
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      className="rm-input rm-input-icon-left"
                      placeholder="Create a new password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="rec-confirm-pw" className="rm-label">Confirm New Password *</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="rec-confirm-pw"
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      className="rm-input rm-input-icon-left"
                      placeholder="Re-enter your new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>
                <button type="submit" disabled={busy} className="rm-btn-primary">
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Resetting…
                    </>
                  ) : (
                    'Reset Password'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowRecovery(false);
                    setError(null);
                  }}
                  className="rm-btn-secondary w-full"
                >
                  Back to Sign In
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="student-auth-name" className="rm-label">
                    {isLogin ? 'Name' : 'Full Name'} *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="student-auth-name"
                      name="name"
                      type="text"
                      required
                      autoComplete="username"
                      maxLength={100}
                      className="rm-input rm-input-icon-left"
                      placeholder={isLogin ? 'Enter your login name' : 'Enter your full name'}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (suggestedName) setSuggestedName(null);
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="student-auth-password" className="rm-label">
                    Password *
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                    <input
                      id="student-auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={isLogin ? 'current-password' : 'new-password'}
                      maxLength={128}
                      className="rm-input rm-input-icon-left rm-input-icon-right"
                      placeholder={isLogin ? 'Enter your password' : 'Create a password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#F3D77F] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {!isLogin && password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              step <= strength.score ? strength.barClass : 'bg-zinc-800'
                            }`}
                          />
                        ))}
                      </div>
                      <p className={`text-[11px] font-medium ${strength.textClass}`}>
                        {strength.label}
                      </p>
                    </div>
                  )}
                </div>

                {!isLogin && (
                  <div>
                    <label htmlFor="student-auth-confirm-password" className="rm-label">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                      <input
                        id="student-auth-confirm-password"
                        name="confirmPassword"
                        type={showConfirm ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        maxLength={128}
                        className={`rm-input rm-input-icon-left rm-input-icon-right ${passwordsMismatch ? 'rm-input-error' : ''}`}
                        placeholder="Re-enter your password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                        onClick={() => setShowConfirm((v) => !v)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#F3D77F] transition-colors cursor-pointer"
                      >
                        {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {passwordsMismatch && (
                      <p className="mt-1 text-[11px] text-[#F87171] font-medium">
                        Passwords do not match.
                      </p>
                    )}
                    {passwordsMatch && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#4ADE80] font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Passwords match
                      </p>
                    )}
                  </div>
                )}

                <button type="submit" disabled={busy} className="rm-btn-primary">
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {isLogin ? 'Signing in…' : 'Creating account…'}
                    </>
                  ) : (
                    <>
                      {isLogin ? 'Sign In' : 'Create Account'}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
            )}

            <div className="border-t border-[rgba(212,175,55,0.2)] pt-4 text-center text-xs text-[#9CA3AF] space-y-2.5">
              {isLogin && !showRecovery && (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecovery(true);
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className="text-xs text-[#C0C0C0] hover:text-[#F3D77F] underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Forgot password? Use a recovery code
                  </button>
                </div>
              )}
              <div>
                {isLogin ? (
                  <>
                    New here?{' '}
                    <a
                      href="/student/signup/"
                      className="font-semibold text-[#F3D77F] hover:underline underline-offset-4"
                    >
                      Create an account
                    </a>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <a
                      href="/student/login/"
                      className="font-semibold text-[#F3D77F] hover:underline underline-offset-4"
                    >
                      Sign In
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="rm-footer">
        HUVVAN CONNECT · Connect with the Future.
      </footer>
    </div>
  );
};
