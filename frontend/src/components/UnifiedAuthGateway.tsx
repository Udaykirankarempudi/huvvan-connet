import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { useClerk, useUser } from '@clerk/react';
import { useSignIn, useSignUp } from '@clerk/react/legacy';
import { AlertCircle, ArrowLeft, CheckCircle2, GraduationCap, Loader2, LogOut, MailCheck, QrCode } from 'lucide-react';
import { api } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { isClerkConfigured } from '../ConvexGate';
import { resolveAuthorizedWorkspace } from '../lib/auth/routeResolver';
import { lifecycleToAuthPhase } from '../lib/auth/authStateMachine';
import { AccountStatusView } from './AccountStatusView';
import { Logo } from './Logo';

/**
 * Unified Identity Gateway — Clerk Email OTP + Intelligent Workspace Routing.
 * - Uses official Clerk custom Email OTP API (`useSignIn`) when VITE_CLERK_PUBLISHABLE_KEY is set.
 * - Resolves authorized workspace dynamically from `convex/authOrchestrator` + `routeResolver`.
 * - Never fabricates credentials or performs manual role selection after login.
 */
const ClerkEmailOtpFlow: React.FC = () => {
  const { isLoaded: userLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const { isLoaded: signInLoaded, signIn, setActive } = useSignIn();
  const { isLoaded: signUpLoaded, signUp, setActive: setSignUpActive } = useSignUp();
  const registerStudent = useMutation(api.authOrchestrator.registerVerifiedClerkStudent);
  const acceptInvite = useMutation(api.authOrchestrator.acceptHostInvitation);
  const sessionToken = getSessionToken() ?? undefined;

  const access = useQuery(
    api.authOrchestrator.resolveCurrentAccess,
    isSignedIn || sessionToken ? { sessionToken } : 'skip'
  ) as any;

  const urlInvite = new URLSearchParams(window.location.search).get('invite')?.trim() ?? '';
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [authFlow, setAuthFlow] = useState<'signIn' | 'signUp'>('signIn');
  const [onboardMode, setOnboardMode] = useState<'student' | 'host_invite'>(
    urlInvite ? 'host_invite' : 'student'
  );
  const [fullName, setFullName] = useState('');
  const [institution, setInstitution] = useState('');
  const [inviteToken, setInviteToken] = useState(urlInvite);
  const [onboardSuccess, setOnboardSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Automatic intelligent workspace navigation after verified identity & access
  useEffect(() => {
    if (!access?.authenticated || !access?.evaluation?.allowed) return;
    const params = new URLSearchParams(window.location.search);
    const resolved = resolveAuthorizedWorkspace({
      authorizedRoles: access.evaluation.effectiveRoles ?? [],
      intendedPath: params.get('next'),
    });
    if (resolved.allowed) {
      window.location.href = resolved.destination;
    }
  }, [access]);

  if (!userLoaded || !signInLoaded || !signUpLoaded) {
    return <AccountStatusView phase="INITIALIZING" />;
  }

  if (isSignedIn) {
    if (access === undefined) {
      return <AccountStatusView phase="RESOLVING_ACCOUNT" />;
    }
    if (access.evaluation?.allowed) {
      return <AccountStatusView phase="RESOLVING_WORKSPACE" />;
    }
    const phase = lifecycleToAuthPhase(access.evaluation?.lifecycleState ?? 'missing_account');
    if (access.evaluation?.lifecycleState === 'missing_account') {
      const verifiedEmail = user?.primaryEmailAddress?.emailAddress ?? '';
      return (
        <div className="min-h-screen bg-[#F7F7FF] flex items-center justify-center px-4 py-10">
          <div className="max-w-md w-full space-y-6">
            <div className="flex justify-center">
              <a href="/" aria-label="HUVVAN CONNECT Home">
                <Logo />
              </a>
            </div>
            <div className="hc-card p-7 sm:p-8 space-y-5">
              <div className="text-center space-y-1">
                <h1 className="font-display text-xl font-extrabold text-[#171936]">
                  Complete Your Account Setup
                </h1>
                <p className="text-xs text-[#747895]">
                  Verified as <span className="font-semibold text-[#171936]">{verifiedEmail || 'your Clerk account'}</span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F3F2FF] p-1">
                <button
                  type="button"
                  onClick={() => { setOnboardMode('student'); setError(null); setOnboardSuccess(null); }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                    onboardMode === 'student' ? 'bg-white text-[#7047F5] shadow-sm' : 'text-[#747895]'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" /> Student Signup
                </button>
                <button
                  type="button"
                  onClick={() => { setOnboardMode('host_invite'); setError(null); setOnboardSuccess(null); }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                    onboardMode === 'host_invite' ? 'bg-white text-[#3987FF] shadow-sm' : 'text-[#747895]'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" /> Host Invitation
                </button>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              {onboardSuccess && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{onboardSuccess}</span>
                </div>
              )}

              {onboardMode === 'student' ? (
                <form
                  className="space-y-3.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError(null);
                    setBusy(true);
                    try {
                      const res = await registerStudent({
                        fullName: fullName.trim() || user?.fullName || '',
                        institution: institution.trim() || undefined,
                      });
                      setOnboardSuccess(res.message);
                    } catch (err: any) {
                      setError(err?.message?.replace(/^.*Server Error:\s*/is, '').split('\n')[0] || 'Could not submit registration.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <div>
                    <label htmlFor="onboard-name" className="hc-label">Full Name *</label>
                    <input
                      id="onboard-name"
                      required
                      className="hc-input"
                      placeholder="Your full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="onboard-inst" className="hc-label">College / Organization (optional)</label>
                    <input
                      id="onboard-inst"
                      className="hc-input"
                      placeholder="Your institution"
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                    />
                  </div>
                  <button type="submit" disabled={busy} className="hc-btn-primary w-full min-h-[44px]">
                    {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : 'Register as Student'}
                  </button>
                  <p className="text-[11px] text-[#747895] text-center">
                    Server assigns the Student role only. Your account activates immediately after verification.
                  </p>
                </form>
              ) : (
                <form
                  className="space-y-3.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError(null);
                    setBusy(true);
                    try {
                      const res = await acceptInvite({ inviteToken: inviteToken.trim() });
                      window.location.href = res.redirectTo || '/host.html';
                    } catch (err: any) {
                      setError(err?.message?.replace(/^.*Server Error:\s*/is, '').split('\n')[0] || 'Invalid or expired invitation.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <div>
                    <label htmlFor="invite-code" className="hc-label">Admin-Issued Host Invite Code *</label>
                    <input
                      id="invite-code"
                      required
                      className="hc-input font-mono text-sm"
                      placeholder="HCI-..."
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                    />
                  </div>
                  <button type="submit" disabled={busy} className="hc-btn-primary w-full min-h-[44px]">
                    {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Activating…</> : 'Accept Host Invitation'}
                  </button>
                  <p className="text-[11px] text-[#747895] text-center">
                    Must match your verified email address. Single-use and expires after 72 hours.
                  </p>
                </form>
              )}

              <div className="border-t border-[#E8E8F5] pt-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => void signOut({ redirectUrl: '/login.html' })}
                  className="inline-flex items-center gap-1 text-[#747895] hover:text-[#171936] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
                <a href="/" className="text-[#747895] hover:text-[#171936]">Back to Home</a>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <AccountStatusView
        phase={phase}
        message={access.evaluation?.reason}
        actionLabel="Back to Home"
        actionHref="/"
      />
    );
  }

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signIn || !signUp) return;
    setError(null);
    setBusy(true);
    const cleanEmail = email.trim();
    try {
      const attempt = await signIn.create({ identifier: cleanEmail });
      const emailFactor = attempt.supportedFirstFactors?.find(
        (f: any) => f.strategy === 'email_code'
      ) as any;
      if (!emailFactor?.emailAddressId) {
        setError('Email OTP is not enabled for this Clerk application.');
        return;
      }
      await signIn.prepareFirstFactor({
        strategy: 'email_code',
        emailAddressId: emailFactor.emailAddressId,
      });
      setAuthFlow('signIn');
      setStep('otp');
      setCooldown(60);
    } catch (err: any) {
      const clerkCode = err?.errors?.[0]?.code;
      const clerkMsg = String(err?.errors?.[0]?.longMessage || err?.message || '');
      // Seamless website-based sign-up when email does not yet exist in Clerk
      if (
        clerkCode === 'form_identifier_not_found' ||
        /couldn't find your account|not found/i.test(clerkMsg)
      ) {
        try {
          await signUp.create({ emailAddress: cleanEmail });
          await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
          setAuthFlow('signUp');
          setStep('otp');
          setCooldown(60);
          return;
        } catch (signUpErr: any) {
          setError(
            signUpErr?.errors?.[0]?.longMessage ||
              signUpErr?.message ||
              'Could not start email verification.'
          );
          return;
        }
      }
      setError(clerkMsg || 'Could not send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signIn || !signUp || !setActive || !setSignUpActive) return;
    setError(null);
    setBusy(true);
    try {
      if (authFlow === 'signUp') {
        const res = await signUp.attemptEmailAddressVerification({ code: code.trim() });
        if (res.status === 'complete' && res.createdSessionId) {
          await setSignUpActive({ session: res.createdSessionId });
        } else {
          setError('Email verification could not be completed. Please try again.');
        }
      } else {
        const res = await signIn.attemptFirstFactor({
          strategy: 'email_code',
          code: code.trim(),
        });
        if (res.status === 'complete' && res.createdSessionId) {
          await setActive({ session: res.createdSessionId });
        } else {
          setError('Verification could not be completed. Please try again.');
        }
      }
    } catch (err: any) {
      setError(err?.errors?.[0]?.longMessage || err?.message || 'Invalid or expired verification code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7FF] flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-6">
        <div className="flex justify-center">
          <a href="/" aria-label="HUVVAN CONNECT Home">
            <Logo />
          </a>
        </div>
        <div className="hc-card p-7 sm:p-8 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EDE8FF] text-[#7047F5]">
              <MailCheck className="h-6 w-6" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#171936]">
              Sign In to HUVVAN CONNECT
            </h1>
            <p className="text-sm text-[#747895]">
              {step === 'email'
                ? 'Verify your email with a one-time code. Your workspace opens automatically.'
                : `Enter the verification code sent to ${email}`}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-start gap-2" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={sendOtp} className="space-y-4">
              <div>
                <label htmlFor="clerk-email" className="hc-label">Email Address *</label>
                <input
                  id="clerk-email"
                  type="email"
                  required
                  className="hc-input"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <button type="submit" disabled={busy} className="hc-btn-primary w-full min-h-[46px]">
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending code…</> : 'Send Verification Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={verifyOtp} className="space-y-4">
              <div>
                <label htmlFor="clerk-otp" className="hc-label">6-Digit Verification Code *</label>
                <input
                  id="clerk-otp"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  className="hc-input font-mono text-center tracking-widest text-lg"
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                />
              </div>
              <button type="submit" disabled={busy || code.length < 6} className="hc-btn-primary w-full min-h-[46px]">
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Verifying…</> : 'Verify & Open Workspace'}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button type="button" onClick={() => { setStep('email'); setCode(''); setError(null); }} className="text-[#747895] hover:text-[#171936] cursor-pointer">
                  Change email
                </button>
                <button
                  type="button"
                  disabled={busy || cooldown > 0}
                  onClick={async (e) => {
                    if (authFlow === 'signUp' && signUp) {
                      setError(null);
                      setBusy(true);
                      try {
                        await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
                        setCooldown(60);
                      } catch (err: any) {
                        setError(
                          err?.errors?.[0]?.longMessage ||
                            err?.message ||
                            'Could not resend verification code.'
                        );
                      } finally {
                        setBusy(false);
                      }
                      return;
                    }
                    void sendOtp(e);
                  }}
                  className="font-semibold text-[#7047F5] disabled:text-[#747895] cursor-pointer"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}

          <div className="border-t border-[#E8E8F5] pt-4 text-center">
            <a href="/" className="inline-flex items-center gap-1.5 text-xs text-[#747895] hover:text-[#171936]">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export const UnifiedAuthGateway: React.FC = () => {
  if (!isClerkConfigured) {
    return (
      <AccountStatusView
        phase="ERROR"
        message="Clerk publishable key (VITE_CLERK_PUBLISHABLE_KEY) is not set in .env.local yet. Add it to activate unified Clerk Email OTP login. Existing Name & Password portals remain active."
        actionLabel="Open Login Portals"
        actionHref="/login.html"
      />
    );
  }
  return <ClerkEmailOtpFlow />;
};

