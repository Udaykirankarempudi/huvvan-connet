import { action, internalMutation, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { nextSequenceCode, randomHex, requireSession, sha256Hex, writeAuditLog } from './lib/security';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_TOKENINFO_ENDPOINT = 'https://oauth2.googleapis.com/tokeninfo';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function computePkceChallenge(codeVerifier: string): Promise<string> {
  const data = new TextEncoder().encode(codeVerifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export const getGoogleAuthStatus = query({
  args: {},
  handler: async () => {
    const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim();
    const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim();
    return {
      configured: Boolean(clientId && clientSecret),
      scopes: ['openid', 'email', 'profile'],
    };
  },
});

export const beginGoogleOAuth = mutation({
  args: {
    role: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    mode: v.union(v.literal('login'), v.literal('signup')),
    redirectUri: v.string(),
  },
  handler: async (ctx, args) => {
    const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim();
    const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim();
    if (!clientId || !clientSecret) {
      throw new Error(
        'Google OAuth is not configured on this Convex deployment yet. Configure GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in Convex environment variables.'
      );
    }

    const parsed = new URL(args.redirectUri);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      throw new Error('OAuth redirect URI must use HTTPS (or localhost in development).');
    }

    const state = randomHex(24);
    const stateHash = await sha256Hex(state);
    const codeVerifier = randomHex(32);
    const codeChallenge = await computePkceChallenge(codeVerifier);
    const now = Date.now();

    await ctx.db.insert('oauthStates', {
      stateHash,
      codeVerifier,
      role: args.role,
      mode: args.mode,
      redirectUri: args.redirectUri,
      expiresAt: now + OAUTH_STATE_TTL_MS,
      createdAt: now,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: args.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
      access_type: 'online',
    });

    return {
      authorizationUrl: `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`,
    };
  },
});

export const finalizeGoogleAuthInternal = internalMutation({
  args: {
    stateHash: v.string(),
    expectedRole: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    expectedMode: v.union(v.literal('login'), v.literal('signup')),
    googleSub: v.string(),
    email: v.string(),
    fullName: v.string(),
    pictureUrl: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const stateDoc = await ctx.db
      .query('oauthStates')
      .withIndex('by_state_hash', (q) => q.eq('stateHash', args.stateHash))
      .unique();

    if (!stateDoc || stateDoc.consumedAt || stateDoc.expiresAt < now) {
      throw new Error('OAuth session expired or invalid. Please try again.');
    }
    if (stateDoc.role !== args.expectedRole || stateDoc.mode !== args.expectedMode) {
      throw new Error('OAuth role or mode mismatch. Please restart sign-in.');
    }

    await ctx.db.patch(stateDoc._id, { consumedAt: now });

    const emailNormalized = args.email.trim().toLowerCase();
    const existingBySub = await ctx.db
      .query('users')
      .withIndex('by_google_sub', (q) => q.eq('googleSub', args.googleSub))
      .unique();

    if (args.expectedMode === 'signup') {
      if (existingBySub) {
        if (existingBySub.role !== args.expectedRole) {
          throw new Error(
            `This Google account is already registered under a different role (${existingBySub.role}).`
          );
        }
        if (existingBySub.approvalStatus === 'pending' || existingBySub.status === 'pending_verification') {
          return {
            status: 'pending_approval' as const,
            message: `Your ${args.expectedRole} access request is Pending Approval by an authorized administrator.`,
          };
        }
        if (existingBySub.approvalStatus === 'rejected') {
          return {
            status: 'rejected' as const,
            message: existingBySub.rejectionReason
              ? `Your ${args.expectedRole} access request was rejected: ${existingBySub.rejectionReason}`
              : `Your ${args.expectedRole} access request was rejected.`,
          };
        }
        throw new Error('An account already exists for this Google identity. Please use Login.');
      }

      // Check if email already exists (prevent duplicate accounts & silent privileged linking)
      const existingByEmail = await ctx.db
        .query('users')
        .withIndex('by_email', (q) => q.eq('email', emailNormalized))
        .unique();
      if (existingByEmail) {
        throw new Error(
          'An existing account uses this email address. Please ask an administrator to securely link your Google identity to preserve your historical records.'
        );
      }

      if (args.expectedRole === 'student') {
        const studentCode = await nextSequenceCode(ctx, 'student', 'HC-STU');
        const userId = await ctx.db.insert('users', {
          email: emailNormalized,
          username: studentCode.toLowerCase(),
          passwordHash: 'GOOGLE_OIDC_ONLY',
          passwordSalt: 'GOOGLE_OIDC_ONLY',
          passwordAlgo: 'google-oidc:v1',
          passwordVersion: 1,
          role: 'student',
          status: 'active',
          approvalStatus: 'approved',
          authProvider: 'google',
          googleSub: args.googleSub,
          pictureUrl: args.pictureUrl,
          fullName: args.fullName.trim() || emailNormalized.split('@')[0],
          emailVerified: true,
          phoneVerified: true,
          termsAcceptedAt: now,
          mfaEnabled: false,
          permissions: ['student:self'],
          failedLoginAttempts: 0,
          lastLoginAt: now,
          createdAt: now,
          updatedAt: now,
        });

        const rawToken = randomHex(32);
        const tokenHash = await sha256Hex(rawToken);
        await ctx.db.insert('sessions', {
          userId,
          tokenHash,
          mfaVerified: true,
          expiresAt: now + SESSION_TTL_MS,
          lastActiveAt: now,
          userAgent: args.userAgent,
          createdAt: now,
        });

        await ctx.db.insert('auditLogs', {
          actorId: userId,
          actorEmail: emailNormalized,
          actorRole: 'student',
          action: 'GOOGLE_STUDENT_SIGNUP',
          entityType: 'users',
          entityId: userId,
          details: `Created student account ${studentCode} via verified Google OIDC`,
          createdAt: now,
        });

        return {
          status: 'authenticated' as const,
          sessionToken: rawToken,
          role: 'student' as const,
          redirectTo: '/student.html',
        };
      }

      // HOST & ADMIN signup NEVER grant privileges automatically -> Pending Approval
      const requestCode = await nextSequenceCode(
        ctx,
        args.expectedRole === 'host' ? 'host_req' : 'admin_req',
        args.expectedRole === 'host' ? 'HC-HST' : 'HC-ADM'
      );
      const userId = await ctx.db.insert('users', {
        email: emailNormalized,
        username: requestCode.toLowerCase(),
        passwordHash: 'GOOGLE_OIDC_ONLY',
        passwordSalt: 'GOOGLE_OIDC_ONLY',
        passwordAlgo: 'google-oidc:v1',
        passwordVersion: 1,
        role: args.expectedRole,
        status: 'pending_verification',
        approvalStatus: 'pending',
        authProvider: 'google',
        googleSub: args.googleSub,
        pictureUrl: args.pictureUrl,
        fullName: args.fullName.trim() || emailNormalized.split('@')[0],
        emailVerified: true,
        phoneVerified: false,
        mfaEnabled: false,
        permissions: [],
        failedLoginAttempts: 0,
        createdAt: now,
        updatedAt: now,
      });

      await ctx.db.insert('auditLogs', {
        actorId: userId,
        actorEmail: emailNormalized,
        actorRole: args.expectedRole,
        action: `GOOGLE_${args.expectedRole.toUpperCase()}_ACCESS_REQUESTED`,
        entityType: 'users',
        entityId: userId,
        details: `Pending approval ${args.expectedRole} access request (${requestCode}) via Google OIDC`,
        createdAt: now,
      });

      return {
        status: 'pending_approval' as const,
        message: `Your ${args.expectedRole === 'host' ? 'Host' : 'Admin'} access request (${requestCode}) is Pending Approval. An authorized administrator must approve it before you can sign in.`,
      };
    }

    // LOGIN mode
    if (!existingBySub) {
      throw new Error(
        `No linked Google account found for ${args.expectedRole} login. Please sign up first or ask an administrator to link your existing account.`
      );
    }
    if (existingBySub.role !== args.expectedRole) {
      throw new Error(
        `Access denied. This Google account is assigned to the ${existingBySub.role} role, not ${args.expectedRole}.`
      );
    }
    if (existingBySub.status === 'suspended') {
      throw new Error('This account has been suspended. Contact an administrator.');
    }
    if (
      existingBySub.approvalStatus === 'pending' ||
      existingBySub.status === 'pending_verification'
    ) {
      return {
        status: 'pending_approval' as const,
        message: `Your ${args.expectedRole === 'host' ? 'Host' : 'Admin'} access request is Pending Approval.`,
      };
    }
    if (existingBySub.approvalStatus === 'rejected') {
      return {
        status: 'rejected' as const,
        message: existingBySub.rejectionReason
          ? `Your access request was rejected: ${existingBySub.rejectionReason}`
          : 'Your access request was rejected.',
      };
    }

    await ctx.db.patch(existingBySub._id, {
      pictureUrl: args.pictureUrl ?? existingBySub.pictureUrl,
      lastLoginAt: now,
      updatedAt: now,
    });

    const rawToken = randomHex(32);
    const tokenHash = await sha256Hex(rawToken);
    await ctx.db.insert('sessions', {
      userId: existingBySub._id,
      tokenHash,
      mfaVerified: true,
      expiresAt: now + SESSION_TTL_MS,
      lastActiveAt: now,
      userAgent: args.userAgent,
      createdAt: now,
    });

    await ctx.db.insert('auditLogs', {
      actorId: existingBySub._id,
      actorEmail: existingBySub.email,
      actorRole: existingBySub.role,
      action: 'GOOGLE_LOGIN_SUCCESS',
      entityType: 'sessions',
      entityId: existingBySub._id,
      details: `Signed in via Google OIDC on /${args.expectedRole}/login`,
      createdAt: now,
    });

    return {
      status: 'authenticated' as const,
      sessionToken: rawToken,
      role: existingBySub.role,
      redirectTo:
        existingBySub.role === 'admin'
          ? '/admin.html'
          : existingBySub.role === 'host'
          ? '/host.html'
          : '/student.html',
    };
  },
});

export const consumeOAuthStateForExchange = internalMutation({
  args: { stateHash: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db
      .query('oauthStates')
      .withIndex('by_state_hash', (q) => q.eq('stateHash', args.stateHash))
      .unique();
    if (!doc || doc.consumedAt || doc.expiresAt < Date.now()) {
      throw new Error('Invalid or expired OAuth state.');
    }
    return {
      codeVerifier: doc.codeVerifier,
      role: doc.role,
      mode: doc.mode,
      redirectUri: doc.redirectUri,
    };
  },
});

export const completeGoogleOAuth = action({
  args: {
    code: v.string(),
    state: v.string(),
    role: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    mode: v.union(v.literal('login'), v.literal('signup')),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<any> => {
    const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim();
    const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim();
    if (!clientId || !clientSecret) {
      throw new Error('Google OAuth is not configured on this Convex deployment.');
    }

    const stateHash = await sha256Hex(args.state);
    const stateRecord = await ctx.runMutation(internal.googleAuth.consumeOAuthStateForExchange, {
      stateHash,
    });

    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: args.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: stateRecord.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: stateRecord.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      throw new Error('Google token exchange failed. Please restart sign-in.');
    }

    const tokenJson: any = await tokenRes.json();
    const idToken = tokenJson.id_token;
    if (!idToken) {
      throw new Error('Google did not return an identity token.');
    }

    const infoRes = await fetch(
      `${GOOGLE_TOKENINFO_ENDPOINT}?id_token=${encodeURIComponent(idToken)}`
    );
    if (!infoRes.ok) {
      throw new Error('Google identity token verification failed.');
    }
    const claims: any = await infoRes.json();

    if (claims.aud !== clientId) {
      throw new Error('Google token audience mismatch.');
    }
    if (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') {
      throw new Error('Invalid Google token issuer.');
    }
    if (claims.email_verified !== 'true' && claims.email_verified !== true) {
      throw new Error('Google account email must be verified.');
    }

    return await ctx.runMutation(internal.googleAuth.finalizeGoogleAuthInternal, {
      stateHash,
      expectedRole: args.role,
      expectedMode: args.mode,
      googleSub: String(claims.sub),
      email: String(claims.email),
      fullName: String(claims.name || claims.email),
      pictureUrl: claims.picture ? String(claims.picture) : undefined,
      userAgent: args.userAgent,
    });
  },
});

export const reviewAccessRequest = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id('users'),
    decision: v.union(v.literal('approved'), v.literal('rejected')),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user: admin } = await requireSession(ctx, args.sessionToken, ['admin']);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error('User not found.');
    if (target.role !== 'host' && target.role !== 'admin') {
      throw new Error('Only Host or Admin access requests require approval.');
    }

    const now = Date.now();
    await ctx.db.patch(target._id, {
      approvalStatus: args.decision,
      status: args.decision === 'approved' ? 'active' : 'suspended',
      rejectionReason: args.decision === 'rejected' ? args.reason?.trim() : undefined,
      permissions:
        args.decision === 'approved'
          ? target.role === 'admin'
            ? ['*']
            : ['host:checkin']
          : [],
      updatedAt: now,
    });

    await writeAuditLog(
      ctx,
      admin,
      `ACCESS_REQUEST_${args.decision.toUpperCase()}`,
      'users',
      target._id,
      `${target.role} access ${args.decision} for ${target.email}${args.reason ? `: ${args.reason}` : ''}`
    );
    return { ok: true };
  },
});

export const linkGoogleAccountByAdmin = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id('users'),
    googleSub: v.string(),
  },
  handler: async (ctx, args) => {
    const { user: admin } = await requireSession(ctx, args.sessionToken, ['admin']);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error('User not found.');
    const existing = await ctx.db
      .query('users')
      .withIndex('by_google_sub', (q) => q.eq('googleSub', args.googleSub.trim()))
      .unique();
    if (existing && existing._id !== target._id) {
      throw new Error('This Google identity is already linked to another user.');
    }

    await ctx.db.patch(target._id, {
      googleSub: args.googleSub.trim(),
      authProvider: 'google',
      approvalStatus: 'approved',
      updatedAt: Date.now(),
    });
    await writeAuditLog(
      ctx,
      admin,
      'GOOGLE_ACCOUNT_LINKED',
      'users',
      target._id,
      `Linked verified Google identity to legacy account ${target.username} (${target.role})`
    );
    return { ok: true };
  },
});

