import React from 'react';
import { ConvexProvider } from 'convex/react';
import { ClerkProvider, useAuth } from '@clerk/react';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { Database, Terminal, ShieldAlert } from 'lucide-react';
import { convexClient, isConvexConfigured } from './lib/convexClient';
import { Logo } from './components/Logo';

const clerkPublishableKey = (
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined
)?.trim();

export const isClerkConfigured = Boolean(
  clerkPublishableKey &&
    (clerkPublishableKey.startsWith('pk_test_') || clerkPublishableKey.startsWith('pk_live_'))
);

/**
 * Single centralized provider tree for the entire application:
 * - When VITE_CLERK_PUBLISHABLE_KEY is configured, initializes ClerkProvider +
 *   ConvexProviderWithClerk once (zero duplicate providers).
 * - When not yet configured, falls back cleanly to ConvexProvider so existing
 *   working admin/dev sessions remain operational without fabricating credentials.
 */
export const ConvexGate: React.FC<{ children: React.ReactNode; requireClerk?: boolean }> = ({
  children,
  requireClerk = true,
}) => {
  if (!isConvexConfigured || !convexClient) {
    return (
      <div className="min-h-screen bg-[#F7F7FF] hc-grid-bg flex flex-col items-center justify-center p-6">
        <div className="max-w-xl w-full hc-card p-8 shadow-xl">
          <Logo />
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h1 className="font-display text-base font-bold text-amber-950">
                Convex Backend Connection Required
              </h1>
              <p className="mt-1 text-sm text-amber-900/80">
                HUVVAN CONNECT uses Convex as its single authoritative backend. No mock JSON API or
                hardcoded dashboard metrics are enabled.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3 text-sm text-[#171936]">
            <div className="flex items-start gap-3 rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] p-3.5">
              <Terminal className="h-4.5 w-4.5 text-[#7047F5] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">1. Start your authorized Convex deployment</p>
                <code className="mt-1 block rounded-lg bg-[#17145C] px-3 py-2 text-xs text-indigo-100">
                  npx convex dev
                </code>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] p-3.5">
              <Database className="h-4.5 w-4.5 text-[#3987FF] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">2. Set VITE_CONVEX_URL in .env.local</p>
                <code className="mt-1 block rounded-lg bg-[#17145C] px-3 py-2 text-xs text-indigo-100">
                  VITE_CONVEX_URL=https://&lt;your-deployment&gt;.convex.cloud
                </code>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <a href="/" className="hc-btn-secondary">
              Public Home
            </a>
            <a href="/student/login/" className="hc-btn-secondary">
              Student Login
            </a>
            <a href="/signup.html" className="hc-btn-secondary">
              Signup Route
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (requireClerk && isClerkConfigured && clerkPublishableKey) {
    return (
      <ClerkProvider publishableKey={clerkPublishableKey} afterSignOutUrl="/">
        <ConvexProviderWithClerk client={convexClient} useAuth={useAuth}>
          {children}
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  }

  // Password-only Student auth routes skip Clerk initialization completely
  if (!requireClerk) {
    return <ConvexProvider client={convexClient}>{children}</ConvexProvider>;
  }

  // Production fails closed when Clerk publishable key is missing
  if (import.meta.env.PROD && import.meta.env.VITE_ALLOW_LEGACY_AUTH !== 'true') {
    return (
      <div className="min-h-screen bg-[#F7F7FF] flex items-center justify-center p-6">
        <div className="max-w-lg w-full hc-card p-8 space-y-4">
          <Logo />
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <ShieldAlert className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h1 className="font-display text-base font-bold text-red-950">
                Authentication Configuration Missing
              </h1>
              <p className="mt-1 text-sm text-red-800">
                Production builds require <code className="font-mono">VITE_CLERK_PUBLISHABLE_KEY</code>{' '}
                to be configured. Silent fallback to weaker authentication is disabled.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <ConvexProvider client={convexClient}>{children}</ConvexProvider>;
};
