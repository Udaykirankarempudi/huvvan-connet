import React from 'react';
import { AlertTriangle, Lock, WifiOff } from 'lucide-react';

export const LoadingSkeleton: React.FC<{ rows?: number; className?: string }> = ({
  rows = 3,
  className = '',
}) => (
  <div className={`space-y-3 ${className}`} aria-busy="true" aria-label="Loading content">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-16 w-full rounded-xl bg-white border border-[#E8E8F5] animate-pulse" />
    ))}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  action?: React.ReactNode;
}> = ({ title = 'Something went wrong', message, action }) => (
  <div className="hc-card border-red-200 bg-red-50/70 p-6 flex items-start gap-3" role="alert">
    <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
    <div className="space-y-1.5">
      <h3 className="font-display text-sm font-bold text-red-900">{title}</h3>
      <p className="text-xs text-red-800">{message}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  </div>
);

export const PermissionDeniedState: React.FC<{
  message?: string;
  href?: string;
  linkLabel?: string;
}> = ({
  message = 'Your account does not have permission to view this page.',
  href = '/login.html',
  linkLabel = 'Return to Login',
}) => (
  <div className="min-h-screen bg-[#F7F7FF] flex items-center justify-center p-6">
    <div className="hc-card p-8 max-w-md w-full text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <Lock className="h-6 w-6" />
      </div>
      <h1 className="mt-4 font-display text-xl font-bold text-[#171936]">Access Restricted</h1>
      <p className="mt-2 text-sm text-[#747895]">{message}</p>
      <a href={href} className="mt-5 hc-btn-primary">
        {linkLabel}
      </a>
    </div>
  </div>
);

export const OfflineState: React.FC<{ message?: string }> = ({
  message = 'Unable to reach the Convex backend. Check your connection and VITE_CONVEX_URL configuration.',
}) => (
  <div className="hc-card border-amber-200 bg-amber-50/80 p-5 flex items-start gap-3" role="status">
    <WifiOff className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
    <div>
      <p className="font-display text-sm font-bold text-amber-950">Backend Unavailable</p>
      <p className="mt-0.5 text-xs text-amber-900/80">{message}</p>
    </div>
  </div>
);

