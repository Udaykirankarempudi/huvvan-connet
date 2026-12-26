import React from 'react';
import { AlertCircle, Clock, Loader2, Lock, ShieldAlert } from 'lucide-react';
import type { AuthPhase } from '../lib/auth/authStateMachine';
import { getPhaseLabel } from '../lib/auth/authStateMachine';
import { Logo } from './Logo';

interface AccountStatusViewProps {
  phase: AuthPhase;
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

export const AccountStatusView: React.FC<AccountStatusViewProps> = ({
  phase,
  message,
  actionLabel,
  actionHref,
  onRetry,
}) => {
  const isLoading = LOADING_PHASES.has(phase);
  const displayMessage = message || getPhaseLabel(phase);

  const Icon = isLoading
    ? Loader2
    : phase === 'PENDING_APPROVAL'
    ? Clock
    : phase === 'UNAUTHORIZED_ROLE' || phase === 'MISSING_ROLE'
    ? Lock
    : phase === 'ERROR'
    ? AlertCircle
    : ShieldAlert;

  return (
    <div className="min-h-screen bg-[#F7F7FF] flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-6 text-center">
        <div className="flex justify-center">
          <a href="/" aria-label="HUVVAN CONNECT Home">
            <Logo />
          </a>
        </div>
        <div className="hc-card p-8 space-y-4">
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
              isLoading
                ? 'bg-[#EDE8FF] text-[#7047F5]'
                : phase === 'PENDING_APPROVAL'
                ? 'bg-amber-50 text-amber-600'
                : 'bg-red-50 text-red-600'
            }`}
          >
            <Icon className={`h-6 w-6 ${isLoading ? 'animate-spin' : ''}`} />
          </div>
          <h1 className="font-display text-lg font-bold text-[#171936]">
            {isLoading ? 'Securing Your Workspace' : phase.replace(/_/g, ' ')}
          </h1>
          <p className="text-sm text-[#747895] leading-relaxed">{displayMessage}</p>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            {onRetry && (
              <button type="button" onClick={onRetry} className="hc-btn-secondary text-xs">
                Try Again
              </button>
            )}
            {actionHref && actionLabel && (
              <a href={actionHref} className="hc-btn-primary text-xs">
                {actionLabel}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

