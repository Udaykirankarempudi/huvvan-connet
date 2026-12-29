import React from 'react';
import { AlertCircle, Clock, Lock, ShieldAlert } from 'lucide-react';
import type { AuthPhase } from '../lib/auth/authStateMachine';
import { getPhaseLabel } from '../lib/auth/authStateMachine';
import { RoyalMetallicVisual, type RoyalRole } from './RoyalMetallicVisual';
import '../styles/royalMetallicAuth.css';

interface AccountStatusViewProps {
  phase: AuthPhase;
  role?: RoyalRole;
  message?: string;
  actionLabel?: string;
  actionHref?: string;
  onRetry?: () => void;
}

const LOADING_PHASES = new Set<AuthPhase>([
  'INITIALIZING',
  'VERIFYING_IDENTITY',
  'RESOLVING_ACCOUNT',
  'VALIDATING_ACCESS',
  'RESOLVING_WORKSPACE',
]);

const ROLE_LOADING_TEXT: Record<RoyalRole, string> = {
  student: 'Preparing your student workspace...',
  admin: 'Preparing your administration workspace...',
  host: 'Preparing your event workspace...',
};

export const AccountStatusView: React.FC<AccountStatusViewProps> = ({
  phase,
  role = 'student',
  message,
  actionLabel,
  actionHref,
  onRetry,
}) => {
  const isLoading = LOADING_PHASES.has(phase);
  const displayMessage =
    message || (isLoading ? ROLE_LOADING_TEXT[role] : getPhaseLabel(phase));

  const StatusIcon =
    phase === 'PENDING_APPROVAL'
      ? Clock
      : phase === 'UNAUTHORIZED_ROLE' || phase === 'MISSING_ROLE'
        ? Lock
        : phase === 'ERROR'
          ? AlertCircle
          : ShieldAlert;

  if (isLoading) {
    return (
      <div
        className={`royal-metallic-loader royal-metallic-auth--${role}`}
        role="status"
        aria-live="polite"
      >
        <div className="flex flex-col items-center text-center gap-6 max-w-md w-full">
          <RoyalMetallicVisual role={role} variant="loader" />
          <div className="space-y-2">
            <p className="font-display text-lg sm:text-xl font-extrabold tracking-tight">
              <span className="rm-text-silver">HUVVAN</span>{' '}
              <span className="rm-text-gold">CONNECT</span>
            </p>
            <p className="text-sm text-[#E5E7EB] font-medium">{displayMessage}</p>
            <p className="text-xs text-[#9CA3AF]">Connect with the Future.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`royal-metallic-loader royal-metallic-auth--${role}`}>
      <div className="rm-card text-center space-y-5">
        <a
          href="/"
          className="inline-flex items-center justify-center gap-2.5"
          aria-label="HUVVAN CONNECT Home"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#121318] border border-[rgba(212,175,55,0.42)]">
            <img src="/huvvan-logo.png" alt="HUVVAN CONNECT" className="h-7 w-7 object-contain" />
          </span>
          <span className="font-display text-base font-extrabold tracking-tight">
            <span className="text-[#E5E7EB]">HUVVAN</span>{' '}
            <span className="rm-text-gold">CONNECT</span>
          </span>
        </a>

        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border ${
            phase === 'PENDING_APPROVAL'
              ? 'border-[rgba(243,215,127,0.45)] bg-[rgba(212,175,55,0.14)] text-[#F3D77F]'
              : 'border-[rgba(248,113,113,0.45)] bg-[rgba(248,113,113,0.12)] text-[#F87171]'
          }`}
        >
          <StatusIcon className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="font-display text-lg font-extrabold text-[#E5E7EB]">
          {phase.replace(/_/g, ' ')}
        </h1>
        <p className="text-sm text-[#9CA3AF] leading-relaxed">{displayMessage}</p>

        <div className="pt-2 flex flex-wrap justify-center gap-2.5">
          {onRetry && (
            <button type="button" onClick={onRetry} className="rm-btn-secondary">
              Try Again
            </button>
          )}
          {actionHref && actionLabel && (
            <a href={actionHref} className="rm-btn-primary text-xs max-w-[260px]">
              {actionLabel}
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
