import React, { useEffect, useState } from 'react';
import { useAction, useConvexAuth, useMutation, useQuery } from 'convex/react';
import { useClerk, useUser } from '@clerk/react';
import { useSignIn, useSignUp } from '@clerk/react/legacy';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { getSessionToken, setSessionToken } from '../lib/session';
import { resolveAuthorizedWorkspace } from '../lib/auth/routeResolver';
import { lifecycleToAuthPhase } from '../lib/auth/authStateMachine';
import { AccountStatusView } from './AccountStatusView';
import { RoyalMetallicVisual } from './RoyalMetallicVisual';
import '../styles/royalMetallicAuth.css';

export type PortalRole = 'student' | 'host' | 'admin';
export type PortalMode = 'login' | 'signup';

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
  },
  host: {
    label: 'Host',
    icon: QrCode,
    loginHref: '/host/login/',
    signupHref: '/host/signup/',
    dashboardHref: '/host.html',
    accentBg: 'bg-blue-50',
    accentText: 'text-[#3987FF]',
  },
  admin: {
    label: 'Admin',
    icon: ShieldCheck,
    loginHref: '/admin/login/',
    signupHref: '/admin/signup/',
    dashboardHref: '/admin.html',
    accentBg: 'bg-indigo-100',
    accentText: 'text-[#17145C]',
  },
};

export const RoleClerkAuthPage: React.FC<{ role: PortalRole; mode: PortalMode }> = ({
  role,
  mode,
}) => {
  const meta = ROLE_META[role];
  const Icon = meta.icon;
  const isLogin = mode === 'login' || role === 'admin' || role === 'host';

  const { isLoaded: userLoaded, isSignedIn, user } = useUser();
  const { isAuthenticated: convexAuthReady } = useConvexAuth();
  const { signOut } = useClerk();
  const { isLoaded: signInLoaded, signIn, setActive } = useSignIn();
  const { isLoaded: signUpLoaded, signUp, setActive: setSignUpActive } = useSignUp();

  const registerAccount = useAction(api.clerkActions.registerVerifiedClerkAccountAction);
  const linkAdminByCreds = useAction(api.clerkActions.linkAdminByCredentialsAction);
  const legacyLogin = useMutation(api.nameAuth.loginWithNamePassword);
  const logoutMutation = useMutation(api.auth.logout);

  const handleFullSignOut = async (redirectUrl: string) => {
    const existingToken = getSessionToken();
    try {
      if (existingToken) await logoutMutation({ sessionToken: existingToken });
    } catch {
      // Proceed with local cleanup even if backend revocation fails
    }
    setSessionToken(null);
    try {
      await signOut({ redirectUrl });
    } catch {
      window.location.href = redirectUrl;
    }
  };

  const access = useQuery(
    api.authOrchestrator.resolveCurrentAccess,
    isSignedIn ? {} : 'skip'
  ) as any;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [clerkPassword, setClerkPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [terms, setTerms] = useState(false);
  const [step, setStep] = useState<'form' | 'otp' | 'pending'>('form');
  const [authFlow, setAuthFlow] = useState<'signIn' | 'signUp'>(isLogin ? 'signIn' : 'signUp');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [pendingSubmit, setPendingSubmit] = useState(false);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  // Legacy Admin rollback panel (preserved exclusively on /admin/login/ during migration)
  const [showLegacy, setShowLegacy] = useState(false);
  const [legacyName, setLegacyName] = useState('');
  const [legacyPw, setLegacyPw] = useState('');
  const [showLegacyPw, setShowLegacyPw] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Complete backend signup request ONLY once BOTH Clerk session AND Convex JWT auth are ready
  useEffect(() => {
    if (!pendingSubmit || !isSignedIn || !convexAuthReady) return;
    let active = true;
    (async () => {
      setBusy(true);
      setError(null);
      try {
        const res = await registerAccount({
          requestedRole: role,
          fullName: fullName.trim() || user?.fullName || 'Applicant',
          termsAccepted: terms,
        });
        if (!active) return;
        if (res.ok) {
          if (res.status === 'active' && role === 'student') {
            window.location.href = '/student.html';
            return;
          }
          setPendingMessage(res.message);
          setStep('pending');
        } else {
          setErrorCode(res.code ?? null);
          setError(res.message);
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message ?? 'Could not submit account request.');
      } finally {
        if (active) {
          setPendingSubmit(false);
          setBusy(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [pendingSubmit, isSignedIn, convexAuthReady, registerAccount, role, fullName, terms, user]);

  // Automatic redirect once Clerk + Convex confirm an active matching role
  // (also recovers already-active Students who open /student/signup/).
  useEffect(() => {
    if (!access?.authenticated || !access?.evaluation?.allowed) return;
    if (!isLogin && role !== 'student') return;
    const roles = access.evaluation.effectiveRoles ?? [];
    if (!roles.includes(role)) return;
    const resolved = resolveAuthorizedWorkspace({ authorizedRoles: roles });
    if (resolved.allowed) {
      window.location.href = resolved.destination;
    }
  }, [isLogin, access, role]);

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signIn || !signUp) return;
    setError(null);
    if (!isLogin) {
      if (fullName.trim().length < 2) {
        setError('Full name is required (at least 2 characters).');
        return;
      }
      if (!terms) {
        setError('Please accept the Terms and Conditions to continue.');
        return;
      }
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Email address is required.');
      return;
    }

    setBusy(true);
    try {
      if (isLogin) {
        const attempt = await signIn.create({ identifier: cleanEmail });
        const factor = attempt.supportedFirstFactors?.find(
          (f: any) => f.strategy === 'email_code'
        ) as any;
        if (!factor?.emailAddressId) {
          setError('Email verification is temporarily unavailable. Please try again.');
          return;
        }
        await signIn.prepareFirstFactor({
          strategy: 'email_code',
          emailAddressId: factor.emailAddressId,
        });
        setAuthFlow('signIn');
        setStep('otp');
        setCooldown(60);
      } else {
        try {
          await signUp.create({ emailAddress: cleanEmail });
          await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
          setAuthFlow('signUp');
          setStep('otp');
          setCooldown(60);
        } catch (suErr: any) {
          const suCode = suErr?.errors?.[0]?.code;
          const suMsg = String(suErr?.errors?.[0]?.longMessage || suErr?.message || '');
          // If email already exists in Clerk, verify ownership via sign-in OTP
          if (suCode === 'form_identifier_exists' || /already taken|exists/i.test(suMsg)) {
            const attempt = await signIn.create({ identifier: cleanEmail });
            const factor = attempt.supportedFirstFactors?.find(
              (f: any) => f.strategy === 'email_code'
            ) as any;
            if (!factor?.emailAddressId) {
              setError('This email already exists. Please use the Login page.');
              return;
            }
            await signIn.prepareFirstFactor({
              strategy: 'email_code',
              emailAddressId: factor.emailAddressId,
            });
            setAuthFlow('signIn');
            setRecoveryNotice(
              'Continue with Email Verification: enter the 6-digit code sent to your email to sign in or complete your Student registration.'
            );
            setStep('otp');
            setCooldown(60);
          } else {
            setError(suMsg || 'Could not send verification code.');
          }
        }
      }
    } catch (err: any) {
      const msg = String(err?.errors?.[0]?.longMessage || err?.message || '');
      setError(
        /couldn't find|not found/i.test(msg)
          ? `No ${meta.label} account found for that email. Please Sign Up first.`
          : msg || 'Could not send verification code.'
      );
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    if (!signIn || !signUp || cooldown > 0 || busy) return;
    setError(null);
    setBusy(true);
    try {
      if (authFlow === 'signUp') {
        await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      } else {
        const factor = signIn.supportedFirstFactors?.find(
          (f: any) => f.strategy === 'email_code'
        ) as any;
        if (!factor?.emailAddressId) {
          setError('Could not resend verification code. Please try again.');
          return;
        }
        await signIn.prepareFirstFactor({
          strategy: 'email_code',
          emailAddressId: factor.emailAddressId,
        });
      }
      setCooldown(60);
    } catch (err: any) {
      setError(err?.errors?.[0]?.longMessage || err?.message || 'Could not resend OTP.');
    } finally {
      setBusy(false);
    }
  };

  const formatIncompleteStatus = (res: any): string => {
    const missing: string[] = Array.isArray(res?.missingFields) ? res.missingFields : [];
    const unverified: string[] = Array.isArray(res?.unverifiedFields) ? res.unverifiedFields : [];
    if (missing.includes('password')) {
      setNeedsPassword(true);
      return 'Your email has been verified. Set a password below to finish.';
    }
    if (missing.includes('protect_check')) {
      return 'Security verification could not be completed. Please try again.';
    }
    if (res?.status === 'needs_second_factor' || res?.status === 'needs_client_trust') {
      return 'Additional verification is required for this account. Please try again or use your primary password login.';
    }
    if (missing.length > 0) {
      return `Verification needs additional field(s): ${missing.join(', ')}.`;
    }
    if (unverified.length > 0) {
      return `Unverified field(s) remaining: ${unverified.join(', ')}.`;
    }
    return `Verification status: ${res?.status ?? 'incomplete'}. Please try again.`;
  };

  const completeClerkPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signUp || !setSignUpActive) return;
    if (clerkPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await signUp.update({ password: clerkPassword });
      if (res.status === 'complete' && res.createdSessionId) {
        await setSignUpActive({ session: res.createdSessionId });
        setNeedsPassword(false);
        if (!isLogin) setPendingSubmit(true);
      } else {
        setError(formatIncompleteStatus(res));
      }
    } catch (err: any) {
      setError(err?.errors?.[0]?.longMessage || err?.message || 'Could not complete password setup.');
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
          if (!isLogin) setPendingSubmit(true);
        } else {
          setError(formatIncompleteStatus(res));
          setBusy(false);
        }
      } else {
        const res = await signIn.attemptFirstFactor({ strategy: 'email_code', code: code.trim() });
        if (res.status === 'complete' && res.createdSessionId) {
          await setActive({ session: res.createdSessionId });
          if (!isLogin) setPendingSubmit(true);
        } else {
          setError(formatIncompleteStatus(res));
          setBusy(false);
        }
      }
    } catch (err: any) {
      setError(err?.errors?.[0]?.longMessage || err?.message || 'Invalid or expired OTP.');
      setBusy(false);
    }
  };

  const handleLegacyAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      // Clear any stale Clerk session and prior Convex sessionToken so they cannot override the new role session
      const existingToken = getSessionToken();
      if (existingToken) {
        try {
          await logoutMutation({ sessionToken: existingToken });
        } catch {
          // Proceed with cleanup even if previous session is already expired
        }
        setSessionToken(null);
      }
      if (isSignedIn) {
        try {
          await signOut();
        } catch {
          // Proceed with credential check even if sign-out cleanup fails
        }
      }
      const res = await legacyLogin({
        role: role === 'host' ? 'host' : 'admin',
        name: legacyName.trim(),
        password: legacyPw,
        userAgent: navigator.userAgent,
      });
      setSessionToken(res.sessionToken);
      window.location.href = role === 'host' ? '/host.html' : '/admin.html';
    } catch (err: any) {
      const msg = String(err?.message ?? '');
      setError(
        /Invalid name or password/i.test(msg)
          ? 'Invalid name or password. Please try again.'
          : msg.replace(/^.*Server Error:\s*/is, '').split('\n')[0] || 'Login failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  if (step === 'pending') {
    return (
      <AccountStatusView
        phase="PENDING_APPROVAL"
        role={role}
        message={
          pendingMessage ||
          `Your ${meta.label} account request has been submitted and is pending Administrator approval.`
        }
        actionLabel="Back to Home"
        actionHref="/"
      />
    );
  }

  // Signed-in Clerk user status handling on Login pages
  if (isLogin && isSignedIn && !showLegacy && access !== undefined) {
    if (access.evaluation?.allowed) {
      const roles: string[] = access.evaluation.effectiveRoles ?? [];
      if (!roles.includes(role)) {
        const home = resolveAuthorizedWorkspace({ authorizedRoles: roles as any });
        return (
          <div className={`royal-metallic-loader royal-metallic-auth--${role} flex-col gap-4`}>
            <AccountStatusView
              phase="UNAUTHORIZED_ROLE"
              role={role}
              message={`Your account is not authorized for ${meta.label} Login.`}
              actionLabel="Open Your Authorized Dashboard"
              actionHref={home.destination}
            />
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {(role === 'host' || role === 'admin') && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLegacy(true);
                    setError(null);
                  }}
                  className="rm-btn-primary text-xs w-auto px-5"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Sign in with Username &amp; Password
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleFullSignOut(meta.loginHref)}
                className="rm-btn-secondary text-xs"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out &amp; Switch Account
              </button>
            </div>
          </div>
        );
      }
      return <AccountStatusView phase="RESOLVING_WORKSPACE" role={role} />;
    }
    const phase = lifecycleToAuthPhase(access.evaluation?.lifecycleState ?? 'missing_account');
    if (access.evaluation?.lifecycleState === 'missing_account' && role === 'student') {
      return (
        <div className={`royal-metallic-loader royal-metallic-auth--${role}`}>
          <div className="rm-card space-y-5">
            <div className="text-center space-y-1.5">
              <div className="rm-medallion mx-auto h-12 w-12">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="font-display text-xl font-extrabold text-[#E5E7EB]">
                Complete Your {meta.label} Account
              </h1>
              <p className="text-xs text-[#9CA3AF]">
                Verified email: <strong className="text-[#E5E7EB]">{user?.primaryEmailAddress?.emailAddress}</strong>. Finish setup below without re-verifying OTP.
              </p>
            </div>
            {error && (
              <div className="rounded-xl border border-[rgba(248,113,113,0.45)] bg-[rgba(248,113,113,0.1)] px-3.5 py-2.5 text-xs text-[#F87171]" role="alert">
                {error}
              </div>
            )}
            <form
              className="space-y-3.5"
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                setBusy(true);
                try {
                  const res = await registerAccount({
                    requestedRole: role,
                    fullName: fullName.trim() || user?.fullName || '',
                    termsAccepted: terms,
                  });
                  if (res.ok) {
                    if (res.status === 'active' && role === 'student') {
                      window.location.href = '/student.html';
                      return;
                    }
                    setPendingMessage(res.message);
                    setStep('pending');
                  } else {
                    setError(res.message);
                  }
                } catch (err: any) {
                  setError(err?.message ?? 'Could not complete setup.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div>
                <label className="rm-label">Full Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  className="rm-input"
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-[#9CA3AF] cursor-pointer">
                <input type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 accent-[#D4AF37]" />
                <span>I accept the Terms &amp; Conditions.</span>
              </label>
              <button type="submit" disabled={busy} className="rm-btn-primary">
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating…</> : 'Create & Open Student Dashboard'}
              </button>
            </form>
            <div className="border-t border-[rgba(212,175,55,0.2)] pt-3 flex justify-center">
              <button
                type="button"
                onClick={() => void handleFullSignOut(meta.loginHref)}
                className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF] hover:text-[#F3D77F] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out &amp; use another email
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (access.evaluation?.lifecycleState === 'missing_account' && role === 'admin') {
      const verifiedEmail = user?.primaryEmailAddress?.emailAddress ?? '';
      return (
        <div className="royal-metallic-loader royal-metallic-auth--admin">
          <div className="rm-card space-y-5">
            <div className="text-center space-y-1.5">
              <div className="rm-medallion mx-auto h-12 w-12">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="font-display text-xl font-extrabold text-[#E5E7EB]">
                Link Existing Admin Account
              </h1>
            </div>
            {error && (
              <div className="rounded-xl border border-[rgba(248,113,113,0.45)] bg-[rgba(248,113,113,0.1)] px-3.5 py-2.5 text-xs text-[#F87171]" role="alert">
                {error}
              </div>
            )}
            <form
              className="space-y-3.5"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!convexAuthReady) {
                  setError('Authentication is still initializing. Please try again in a moment.');
                  return;
                }
                setError(null);
                setBusy(true);
                try {
                  const res = await linkAdminByCreds({
                    adminUsername: legacyName.trim(),
                    adminPassword: legacyPw,
                  });
                  if (res.ok) {
                    window.location.href = res.redirectTo || '/admin.html';
                  } else {
                    setError(res.message);
                  }
                } catch (err: any) {
                  setError(err?.message ?? 'Unable to verify and link account.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div>
                <label className="rm-label">Verified Email</label>
                <input type="email" readOnly className="rm-input opacity-75" value={verifiedEmail} />
              </div>
              <div>
                <label className="rm-label">Admin Username *</label>
                <input
                  type="text"
                  required
                  className="rm-input"
                  placeholder="Enter your username"
                  value={legacyName}
                  onChange={(e) => setLegacyName(e.target.value)}
                />
              </div>
              <div>
                <label className="rm-label">Current Admin Password *</label>
                <div className="relative">
                  <input
                    type={showLegacyPw ? 'text' : 'password'}
                    required
                    className="rm-input rm-input-icon-right"
                    placeholder="Enter current password"
                    value={legacyPw}
                    onChange={(e) => setLegacyPw(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLegacyPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#9CA3AF] hover:text-[#F3D77F] cursor-pointer"
                  >
                    {showLegacyPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={busy || !convexAuthReady} className="rm-btn-primary">
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Linking…</> : 'Verify & Link Account'}
              </button>
            </form>
            <div className="border-t border-[rgba(212,175,55,0.2)] pt-3 flex justify-center">
              <button
                type="button"
                onClick={() => void handleFullSignOut('/admin/login/')}
                className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF] hover:text-[#F3D77F] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Back to Login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className={`royal-metallic-loader royal-metallic-auth--${role} flex-col gap-4`}>
        <AccountStatusView
          phase={phase}
          role={role}
          message={access.evaluation?.reason}
          actionLabel={role === 'student' ? 'Go to Student Signup' : `Return to ${meta.label} Login`}
          actionHref={role === 'student' ? meta.signupHref : meta.loginHref}
        />
        <button
          type="button"
          onClick={() => void handleFullSignOut(meta.loginHref)}
          className="rm-btn-secondary text-xs"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out &amp; use another email
        </button>
      </div>
    );
  }

  const brandHeadline =
    role === 'admin'
      ? isLogin
        ? { first: 'Welcome,', second: 'Administrator.' }
        : { first: 'Set Up Your', second: 'Administrator Account.' }
      : role === 'host'
        ? isLogin
          ? { first: 'Welcome,', second: 'Event Host.' }
          : { first: 'Activate Your', second: 'Host Account.' }
        : isLogin
          ? { first: 'Welcome Back,', second: 'Student.' }
          : { first: 'Build Your', second: 'Tomorrow.' };

  const brandSupporting =
    role === 'admin'
      ? 'Manage operations, events and opportunities.'
      : role === 'host'
        ? 'Deliver seamless events and meaningful experiences.'
        : 'Continue your journey. Connect with the Future.';

  return (
    <div className={`royal-metallic-auth royal-metallic-auth--${role}`}>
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

      <main className="rm-split">
        {/* LEFT — Role-Specific Royal Metallic 3D Visual */}
        <section className="rm-visual-pane">
          <div className="hidden sm:flex justify-center mb-6">
            <RoyalMetallicVisual role={role} variant={mode} />
          </div>
          <div className="space-y-3.5 max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(212,175,55,0.36)] bg-[rgba(212,175,55,0.12)] px-3.5 py-1 text-[11px] font-semibold tracking-wide text-[#F3D77F]">
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {meta.label} Portal
            </span>
            <h1 className="font-display text-3xl sm:text-4xl xl:text-[2.85rem] font-extrabold leading-[1.08] tracking-tight">
              <span className="rm-text-silver">{brandHeadline.first}</span>{' '}
              <span className="rm-text-gold">{brandHeadline.second}</span>
            </h1>
            <p className="text-sm sm:text-base text-[#9CA3AF] leading-relaxed max-w-md mx-auto">
              {brandSupporting}
            </p>
          </div>
        </section>

        {/* RIGHT — Matte-Black Authentication Card */}
        <section className="rm-form-pane">
          <div className="rm-card space-y-5">
            <div className="text-center space-y-1.5">
              <div className="rm-medallion mx-auto h-12 w-12">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl font-extrabold text-[#E5E7EB]">
                {meta.label} {isLogin ? 'Login' : 'Signup'}
              </h2>
            </div>

            {recoveryNotice && step === 'otp' && !error && (
              <div
                className="rounded-xl border border-[rgba(212,175,55,0.36)] bg-[rgba(212,175,55,0.1)] px-4 py-3 text-xs text-[#F3D77F] flex items-start gap-2"
                role="status"
              >
                <MailCheck className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{recoveryNotice}</span>
              </div>
            )}

            {error && (
              <div
                className="rounded-xl border border-[rgba(248,113,113,0.45)] bg-[rgba(248,113,113,0.1)] px-4 py-3 text-xs text-[#F87171] space-y-2"
                role="alert"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {(errorCode === 'WRONG_ROLE' || errorCode === 'IDENTITY_CONFLICT') && isSignedIn && (
                  <div className="flex justify-start pl-6">
                    <button
                      type="button"
                      onClick={() => void handleFullSignOut(meta.loginHref)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87171] underline hover:text-red-300 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign out &amp; use another email
                    </button>
                  </div>
                )}
              </div>
            )}

            {step === 'form' && !showLegacy && (
              <form onSubmit={sendOtp} className="space-y-4">
                {!isLogin && (
                  <div>
                    <label htmlFor={`${role}-full-name`} className="rm-label">
                      Full Name *
                    </label>
                    <input
                      id={`${role}-full-name`}
                      type="text"
                      required
                      minLength={2}
                      className="rm-input"
                      placeholder="Enter your full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                )}

                <div>
                  <label htmlFor={`${role}-email`} className="rm-label">
                    Email Address *
                  </label>
                  <input
                    id={`${role}-email`}
                    type="email"
                    required
                    className="rm-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                {!isLogin && (
                  <label className="flex items-start gap-2.5 text-xs text-[#9CA3AF] cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={terms}
                      onChange={(e) => setTerms(e.target.checked)}
                      className="mt-0.5 accent-[#D4AF37]"
                    />
                    <span>
                      I accept the Terms &amp; Conditions and understand that my {meta.label} account
                      requires Administrator approval before access.
                    </span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={busy || !userLoaded || !signInLoaded || !signUpLoaded}
                  className="rm-btn-primary"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Sending OTP…
                    </>
                  ) : (
                    <>
                      <MailCheck className="h-4 w-4" /> Send OTP
                    </>
                  )}
                </button>
              </form>
            )}

            {needsPassword && step === 'otp' && !showLegacy && (
              <form onSubmit={completeClerkPassword} className="space-y-4">
                <p className="text-xs text-[#4ADE80] text-center font-medium">
                  Email verified! Set a password (min 8 characters) to complete account setup.
                </p>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="rm-input"
                  placeholder="Create a password (min 8 chars)"
                  value={clerkPassword}
                  onChange={(e) => setClerkPassword(e.target.value)}
                />
                <button type="submit" disabled={busy} className="rm-btn-primary">
                  {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Completing…</> : 'Finish & Submit Request'}
                </button>
              </form>
            )}

            {step === 'otp' && !needsPassword && !showLegacy && (
              <form onSubmit={verifyOtp} className="space-y-4">
                <p className="text-xs text-[#9CA3AF] text-center">
                  Enter the 6-digit verification code sent to <strong className="text-[#E5E7EB]">{email}</strong>.
                </p>
                <input
                  id={`${role}-otp`}
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  className="rm-input font-mono text-center tracking-widest text-lg"
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                />
                <button
                  type="submit"
                  disabled={busy || code.length < 6}
                  className="rm-btn-primary"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Verifying…
                    </>
                  ) : isLogin ? (
                    'Verify and Login'
                  ) : (
                    'Verify OTP & Create Account'
                  )}
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('form');
                      setCode('');
                      setError(null);
                    }}
                    className="text-[#9CA3AF] hover:text-[#E5E7EB] cursor-pointer"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={busy || cooldown > 0}
                    onClick={() => void resendOtp()}
                    className="font-semibold text-[#F3D77F] disabled:text-[#6B7280] cursor-pointer"
                  >
                    {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}

            {showLegacy && (role === 'admin' || role === 'host') && isLogin && (
              <form onSubmit={handleLegacyAdminLogin} className="space-y-4">
                <div>
                  <label className="rm-label">{role === 'host' ? 'Host Username *' : 'Admin Username *'}</label>
                  <input
                    type="text"
                    required
                    className="rm-input"
                    placeholder="Enter your username"
                    value={legacyName}
                    onChange={(e) => setLegacyName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="rm-label">Password *</label>
                  <div className="relative">
                    <input
                      type={showLegacyPw ? 'text' : 'password'}
                      required
                      className="rm-input rm-input-icon-right"
                      placeholder="Enter password"
                      value={legacyPw}
                      onChange={(e) => setLegacyPw(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLegacyPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#9CA3AF] hover:text-[#F3D77F] cursor-pointer"
                    >
                      {showLegacyPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <button type="submit" disabled={busy} className="rm-btn-primary">
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Signing in…
                    </>
                  ) : role === 'host' ? (
                    'Login as Primary Host'
                  ) : (
                    'Login as Primary Admin'
                  )}
                </button>
              </form>
            )}

            <div id="clerk-captcha" />

            <div className="border-t border-[rgba(212,175,55,0.2)] pt-4 flex flex-col items-center gap-2.5 text-xs">
              {isLogin && (role === 'admin' || role === 'host') && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLegacy((v) => !v);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#C0C0C0] hover:text-[#F3D77F] hover:underline underline-offset-4 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {showLegacy
                    ? 'Use Email OTP instead'
                    : 'Sign in with Username & Password'}
                </button>
              )}
              {isLogin && role === 'student' ? (
                <a href={meta.signupHref} className="font-semibold text-[#F3D77F] hover:underline underline-offset-4">
                  Don&apos;t have an account? Sign Up
                </a>
              ) : !isLogin ? (
                <a href={meta.loginHref} className="font-semibold text-[#F3D77F] hover:underline underline-offset-4">
                  Already have an account? Login
                </a>
              ) : null}
              <a href="/" className="inline-flex items-center gap-1.5 text-[#9CA3AF] hover:text-[#E5E7EB]">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
              </a>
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

export const CheckCircleBadge: React.FC = () => <CheckCircle2 className="h-4 w-4" />;

