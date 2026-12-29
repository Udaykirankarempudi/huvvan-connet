import React, { useEffect, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';

interface AuthenticatedPaymentProofProps {
  paymentId: string;
  sessionToken: string;
  alt: string;
  className?: string;
}

/**
 * Fetches payment screenshots exclusively via the authenticated HTTP proxy
 * (`/api/payments/proof?paymentId=...`) using the `Authorization: Bearer` header.
 * Never puts session tokens in URLs and never relies on reusable raw storage URLs.
 */
export const AuthenticatedPaymentProof: React.FC<AuthenticatedPaymentProofProps> = ({
  paymentId,
  sessionToken,
  alt,
  className = 'w-full max-h-[55vh] object-contain rounded-lg',
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!paymentId || !sessionToken) return;
    let active = true;
    let createdUrl: string | null = null;
    setObjectUrl(null);
    setError(null);

    const siteUrl = (import.meta.env.VITE_CONVEX_SITE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
    if (!siteUrl) {
      setError('Payment proof endpoint is not configured.');
      return;
    }

    (async () => {
      try {
        const resp = await fetch(
          `${siteUrl}/api/payments/proof?paymentId=${encodeURIComponent(paymentId)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${sessionToken}`,
            },
            credentials: 'include',
          }
        );
        if (!resp.ok) {
          throw new Error(
            resp.status === 403
              ? 'You are not authorized to view this payment screenshot.'
              : 'Could not load payment screenshot.'
          );
        }
        const blob = await resp.blob();
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message ?? 'Could not load payment screenshot.');
      }
    })();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [paymentId, sessionToken]);

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#747895]">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading secure payment screenshot…
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
};

