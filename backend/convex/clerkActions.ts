import { action, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';

interface VerifiedClerkUser {
  subject: string;
  email: string;
}

/**
 * Authoritative server-side Clerk identity & verified email resolver.
 * 1. Authenticates caller via signed Convex JWT (`ctx.auth.getUserIdentity()`).
 * 2. Validates trusted issuer against CLERK_JWT_ISSUER_DOMAIN when configured.
 * 3. Validates subject format (`user_...`).
 * 4. Uses signed JWT email when BOTH `email` and strict boolean `emailVerified === true` are present.
 * 5. Otherwise queries the official Clerk Backend API with server-only CLERK_SECRET_KEY
 *    using the authenticated `subject` and confirms `verification.status === 'verified'`.
 * Never exposes secret keys, tokens, HTTP status codes, or internal errors to end users.
 */
async function resolveVerifiedClerkEmail(ctx: any): Promise<
  { ok: true; data: VerifiedClerkUser } | { ok: false; message: string }
> {
  const genericFail = 'Unable to verify your account. Please try again.';
  const identity = await ctx.auth.getUserIdentity();
  const subject = identity?.subject?.trim();

  if (!subject) {
    console.error('[auth] Missing authenticated identity subject.');
    return { ok: false, message: genericFail };
  }

  if (!subject.startsWith('user_')) {
    console.error('[auth] Unexpected identity subject format (expected user_* prefix).');
    return { ok: false, message: genericFail };
  }

  const expectedIssuer = process.env.CLERK_JWT_ISSUER_DOMAIN?.trim().replace(/\/+$/, '');
  const actualIssuer = identity?.issuer?.trim().replace(/\/+$/, '');
  if (expectedIssuer && actualIssuer && actualIssuer !== expectedIssuer) {
    console.error('[auth] Identity issuer mismatch against configured domain.');
    return { ok: false, message: genericFail };
  }

  // Fast path: signed JWT already contains verified email
  const jwtEmail = identity?.email?.trim().toLowerCase();
  if (jwtEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(jwtEmail) && identity?.emailVerified === true) {
    return { ok: true, data: { subject, email: jwtEmail } };
  }

  // Authoritative path: Clerk Backend API lookup by server-authenticated user ID
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  if (!secretKey) {
    console.error('[auth] Server-side CLERK_SECRET_KEY is not configured in Convex env.');
    return { ok: false, message: genericFail };
  }

  try {
    const resp = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(subject)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      const keyMode = secretKey.startsWith('sk_live_')
        ? 'live'
        : secretKey.startsWith('sk_test_')
        ? 'test'
        : 'unknown';
      console.error(
        `[auth] Clerk Backend API lookup failed (status=${resp.status}, keyMode=${keyMode}).` +
          (resp.status === 404
            ? ' User ID not found in the Clerk instance owning CLERK_SECRET_KEY — verify key belongs to the same instance as VITE_CLERK_PUBLISHABLE_KEY.'
            : resp.status === 401 || resp.status === 403
            ? ' Secret key unauthorized for Clerk Backend API.'
            : resp.status === 429
            ? ' Rate limited by Clerk Backend API.'
            : '')
      );
      return { ok: false, message: genericFail };
    }

    const user: any = await resp.json();
    const emails: any[] = Array.isArray(user?.email_addresses) ? user.email_addresses : [];
    const primary = emails.find((e) => e?.id === user?.primary_email_address_id) ?? emails[0];
    const primaryEmail = String(primary?.email_address ?? '').trim().toLowerCase();
    const isVerified = primary?.verification?.status === 'verified';

    if (!primaryEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(primaryEmail)) {
      console.error('[auth] Primary email missing on Clerk user record.');
      return { ok: false, message: genericFail };
    }
    if (!isVerified) {
      return { ok: false, message: 'Please verify your email address before continuing.' };
    }

    return { ok: true, data: { subject, email: primaryEmail } };
  } catch {
    console.error('[auth] Network failure contacting Clerk Backend API.');
    return { ok: false, message: genericFail };
  }
}

export const registerVerifiedClerkAccountAction = action({
  args: {
    requestedRole: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    fullName: v.string(),
    termsAccepted: v.boolean(),
  },
  handler: async (ctx, args): Promise<any> => {
    if (args.requestedRole === 'admin' || args.requestedRole === 'host') {
      return {
        ok: false as const,
        message: 'Public registration is disabled for Admin and Host accounts. Contact an authorized Administrator.',
      };
    }
    const verified = await resolveVerifiedClerkEmail(ctx);
    if (!verified.ok) {
      return { ok: false as const, message: verified.message };
    }
    return await ctx.runMutation(internal.authOrchestrator.registerVerifiedClerkAccountInternal, {
      clerkUserId: verified.data.subject,
      verifiedEmail: verified.data.email,
      requestedRole: args.requestedRole,
      fullName: args.fullName,
      termsAccepted: args.termsAccepted,
    });
  },
});

export const linkMyVerifiedClerkIdentityAction = action({
  args: {
    sessionToken: v.string(),
    currentPassword: v.string(),
  },
  handler: async (ctx, args): Promise<any> => {
    const verified = await resolveVerifiedClerkEmail(ctx);
    if (!verified.ok) {
      return { ok: false as const, message: verified.message };
    }
    return await ctx.runMutation(internal.authOrchestrator.linkMyVerifiedClerkIdentityInternal, {
      clerkUserId: verified.data.subject,
      verifiedEmail: verified.data.email,
      sessionToken: args.sessionToken,
      currentPassword: args.currentPassword,
    });
  },
});

export const linkAdminByCredentialsAction = action({
  args: {
    adminUsername: v.string(),
    adminPassword: v.string(),
  },
  handler: async (ctx, args): Promise<any> => {
    const verified = await resolveVerifiedClerkEmail(ctx);
    if (!verified.ok) {
      return { ok: false as const, message: verified.message };
    }
    return await ctx.runMutation(internal.authOrchestrator.linkAdminByCredentialsInternal, {
      clerkUserId: verified.data.subject,
      verifiedEmail: verified.data.email,
      adminUsername: args.adminUsername,
      adminPassword: args.adminPassword,
    });
  },
});

