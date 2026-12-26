import { ConvexReactClient } from 'convex/react';

const convexUrl = (import.meta.env.VITE_CONVEX_URL as string | undefined)?.trim();

export const isConvexConfigured = Boolean(convexUrl);

export const convexClient = isConvexConfigured ? new ConvexReactClient(convexUrl!) : null;

