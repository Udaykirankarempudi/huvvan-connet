import React, { useEffect, useState } from 'react';
import { useAction, useConvexAuth, useQuery } from 'convex/react';
import { useUser } from '@clerk/react';
import { useSignIn, useSignUp } from '@clerk/react/legacy';
import { AlertCircle, CheckCircle2, Loader2, MailCheck, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { isClerkConfigured } from '../ConvexGate';
import { StatusBadge } from './StatusBadge';

interface ClerkEmailLinkCardProps {
  sessionToken: string;
  hideConnectedBanner?: boolean;
}

const ClerkEmailLinkInner: React.FC<ClerkEmailLinkCardProps> = ({
  sessionToken,
  hideConnectedBanner = false,
}) => {
  const { isLoaded: userLoaded, isSignedIn, user } = useUser();
  const { isAuthenticated: convexAuthReady } = useConvexAuth();
  const { isLoaded: signInLoaded, signIn, setActive } = useSignIn();
  const { isLoaded: signUpLoaded, signUp, setActive: setSignUpActive } = useSignUp();

  const access = useQuery(api.authOrchestrator.resolveCurrentAccess, { sessionToken }) as any;
  const linkMutation = useAction(api.clerkActions.linkMyVerifiedClerkIdentityAction);

  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [authFlow, setAuthFlow] = useState<'signIn' | 'signUp'>('signIn');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingLink, setPendingLink] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Complete backend linking ONLY once BOTH Clerk session AND Convex JWT auth are ready
  useEffect(() => {
    if (!pendingLink || !isSignedIn || !convexAuthReady || !currentPassword) return;
    let active = true;
    (async () => {
      setBusy(true);
      setError(null);
      try {
        const res = await linkMutation({
          sessionToken,
          currentPassword,
        });
        if (!active) return;
        if (res.ok) {
          setSuccess(res.message);
          setCurrentPassword('');
          setCode('');
          setStep('form');
        } else {
          setError(res.message);
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message ?? 'Could not link verified email identity.');
      } finally {
        if (active) {
          setPendingLink(false);
          setBusy(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [pendingLink, isSignedIn, convexAuthReady, currentPassword, linkMutation, sessionToken]);

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signIn || !signUp) return;
    setError(null);
    setSuccess(null);
    if (!currentPassword) {
      setError('Enter your current password to confirm your identity.');
      return;
    }
    const cleanEmail = email.trim();
    setBusy(true);
    try {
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
    } catch (err: any) {
      const codeErr = err?.errors?.[0]?.code;
      const msg = String(err?.errors?.[0]?.longMessage || err?.message || '');
      if (codeErr === 'form_identifier_not_found' || /couldn't find|not found/i.test(msg)) {
        try {
          await signUp.create({ emailAddress: cleanEmail });
          await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
          setAuthFlow('signUp');
          setStep('otp');
          setCooldown(60);
          return;
        } catch (suErr: any) {
          setError(suErr?.errors?.[0]?.longMessage || suErr?.message || 'Could not send OTP.');
          return;
        }
      }
      setError(msg || 'Could not send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const verifyAndLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signIn || !signUp || !setActive || !setSignUpActive) return;
    setError(null);
    setBusy(true);
    try {
      if (isSignedIn && user?.primaryEmailAddress?.emailAddress?.toLowerCase() === email.trim().toLowerCase()) {
        setPendingLink(true);
        return;
      }
      if (authFlow === 'signUp') {
        const res = await signUp.attemptEmailAddressVerification({ code: code.trim() });
        if (res.status === 'complete' && res.createdSessionId) {
          await setSignUpActive({ session: res.createdSessionId });
          setPendingLink(true);
        } else {
          const missing = Array.isArray(res.missingFields) ? res.missingFields : [];
          setError(
            missing.includes('password')
              ? 'Email verified. Set a password to finish account setup.'
              : missing.includes('protect_check')
              ? 'Security verification could not be completed. Please try again.'
              : `Verification status: ${res.status}. Please try again.`
          );
          setBusy(false);
        }
      } else {
        const res = await signIn.attemptFirstFactor({ strategy: 'email_code', code: code.trim() });
        if (res.status === 'complete' && res.createdSessionId) {
          await setActive({ session: res.createdSessionId });
          setPendingLink(true);
        } else {
          setError(
            res.status === 'needs_second_factor' || res.status === 'needs_client_trust'
              ? 'Additional verification required for this account.'
              : `Verification status: ${res.status}. Please try again.`
          );
          setBusy(false);
        }
      }
    } catch (err: any) {
      setError(err?.errors?.[0]?.longMessage || err?.message || 'Invalid or expired OTP.');
      setBusy(false);
    }
  };

  const isLinked = Boolean(access?.user?.clerkLinked);
  const currentEmail = access?.user?.email ?? '';

  return (
    <div className="hc-card p-6 space-y-4 max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-[#171936] flex items-center gap-2">
            <MailCheck className="h-4.5 w-4.5 text-[#7047F5]" /> Connect Email Authentication
          </h3>
          <p className="text-xs text-[#747895] mt-0.5">
            Link a real email address directly from the website. Both username/password and Email OTP will open this same account.
          </p>
        </div>
        <StatusBadge
          status={isLinked ? 'verified' : 'pending'}
          label={isLinked ? 'Connected' : 'Not Linked'}
        />
      </div>

      {isLinked && !hideConnectedBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Verified Email Connected: <strong>{currentEmail}</strong>. You can now sign in using Email OTP on your role login page (<code>/admin/login/</code> or <code>/host/login/</code>) or keep using your username and password.
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {!isLinked && step === 'form' && (
        <form onSubmit={sendOtp} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="hc-label text-xs">Current Account Password *</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              className="hc-input text-xs py-2"
              placeholder="Re-enter your password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="hc-label text-xs">Real Email Address *</label>
            <input
              type="email"
              required
              className="hc-input text-xs py-2"
              placeholder="you@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap gap-2 items-center">
            <button
              type="submit"
              disabled={busy || !userLoaded || !signInLoaded || !signUpLoaded}
              className="hc-btn-primary text-xs py-2 px-4"
            >
              {busy ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Sending OTP…</> : 'Send Verification Code'}
            </button>
            {isSignedIn && user?.primaryEmailAddress?.emailAddress && (
              <button
                type="button"
                disabled={busy || !currentPassword}
                onClick={() => {
                  setEmail(user.primaryEmailAddress!.emailAddress);
                  setPendingLink(true);
                }}
                className="hc-btn-secondary text-xs py-2 px-4"
              >
                Link Verified Email ({user.primaryEmailAddress.emailAddress})
              </button>
            )}
          </div>
        </form>
      )}

      {!isLinked && step === 'otp' && (
        <form onSubmit={verifyAndLink} className="space-y-3 max-w-sm">
          <p className="text-xs text-[#747895]">
            Enter the 6-digit verification code sent to <strong>{email}</strong>.
          </p>
          <input
            type="text"
            inputMode="numeric"
            required
            maxLength={6}
            className="hc-input font-mono text-center tracking-widest text-lg"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <div className="flex flex-wrap gap-2 items-center">
            <button type="submit" disabled={busy || code.length < 6} className="hc-btn-primary text-xs py-2 px-4">
              {busy ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Linking…</> : 'Verify & Link Email'}
            </button>
            <button
              type="button"
              onClick={() => { setStep('form'); setCode(''); setError(null); }}
              className="text-xs text-[#747895] hover:text-[#171936] cursor-pointer"
            >
              Change email
            </button>
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={async (e) => {
                if (authFlow === 'signUp' && signUp) {
                  setBusy(true);
                  setError(null);
                  try {
                    await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
                    setCooldown(60);
                  } catch (err: any) {
                    setError(err?.errors?.[0]?.longMessage || err?.message || 'Resend failed.');
                  } finally {
                    setBusy(false);
                  }
                  return;
                }
                void sendOtp(e);
              }}
              className="text-xs font-semibold text-[#7047F5] disabled:text-[#747895] cursor-pointer"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}
          <div id="clerk-captcha" />
    </div>
  );
};

export const ClerkEmailLinkCard: React.FC<ClerkEmailLinkCardProps> = ({
  sessionToken,
  hideConnectedBanner = false,
}) => {
  if (!isClerkConfigured) {
    return (
      <div className="hc-card p-6 max-w-3xl text-xs text-[#747895]">
        Email OTP is not configured in this environment. Username &amp; password authentication remains active.
      </div>
    );
  }
  return <ClerkEmailLinkInner sessionToken={sessionToken} hideConnectedBanner={hideConnectedBanner} />;
};

