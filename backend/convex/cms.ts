import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireSession, writeAuditLog } from './lib/security';

const DEFAULT_SETTINGS = {
  companyName: 'HUVVAN CONNECT',
  tagline: 'Connect. Innovate. Build. Grow.',
  websiteTitle: 'HUVVAN CONNECT — Technology Events, Hackathons & Workshops',
  primaryColor: '#17145C',
  secondaryColor: '#7047F5',
  accentColor: '#3987FF',
  contactEmail: 'hello@huvvanconnect.example',
  contactPhone: '+91 00000 00000',
  address: 'Innovation Hub, Bengaluru, India',
  socialLinks: {
    github: '',
    linkedin: '',
    x: '',
    instagram: '',
  },
  termsText: 'Participation in HUVVAN CONNECT events requires accurate registration details, compliance with event rules, and valid QR entry tickets.',
  privacyText: 'HUVVAN CONNECT collects only data required for event registration, manual UPI verification, digital ticketing, and attendance records.',
  footerText: '© HUVVAN CONNECT. Technology Event, Hackathon & Workshop Platform.',
};

export const getPublishedWebsite = query({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.db
      .query('websiteSettings')
      .withIndex('by_key', (q) => q.eq('key', 'published'))
      .unique();
    const sections = await ctx.db
      .query('websiteSections')
      .withIndex('by_published', (q) => q.eq('published', true))
      .collect();
    return {
      settings: settings ?? { key: 'published', ...DEFAULT_SETTINGS, updatedAt: 0 },
      sections: sections.filter((s) => s.visible).sort((a, b) => a.order - b.order),
    };
  },
});

export const getCmsEditorData = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireSession(ctx, args.sessionToken, ['admin']);
    const draft = await ctx.db
      .query('websiteSettings')
      .withIndex('by_key', (q) => q.eq('key', 'draft'))
      .unique();
    const published = await ctx.db
      .query('websiteSettings')
      .withIndex('by_key', (q) => q.eq('key', 'published'))
      .unique();
    const sections = await ctx.db.query('websiteSections').collect();
    return {
      draft: draft ?? published ?? { key: 'draft', ...DEFAULT_SETTINGS, updatedAt: 0 },
      hasPublished: Boolean(published),
      sections: sections.sort((a, b) => a.order - b.order),
    };
  },
});

export const saveSettingsDraft = mutation({
  args: {
    sessionToken: v.string(),
    companyName: v.string(),
    tagline: v.string(),
    websiteTitle: v.string(),
    primaryColor: v.string(),
    secondaryColor: v.string(),
    accentColor: v.string(),
    contactEmail: v.string(),
    contactPhone: v.string(),
    address: v.string(),
    socialLinks: v.object({
      github: v.optional(v.string()),
      linkedin: v.optional(v.string()),
      x: v.optional(v.string()),
      instagram: v.optional(v.string()),
    }),
    termsText: v.string(),
    privacyText: v.string(),
    footerText: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const { sessionToken, ...data } = args;
    const existing = await ctx.db
      .query('websiteSettings')
      .withIndex('by_key', (q) => q.eq('key', 'draft'))
      .unique();
    const payload = { ...data, key: 'draft', updatedBy: user._id, updatedAt: Date.now() };
    if (existing) {
      await ctx.db.patch(existing._id, payload);
    } else {
      await ctx.db.insert('websiteSettings', payload);
    }
    await writeAuditLog(ctx, user, 'CMS_DRAFT_SAVED', 'websiteSettings', 'draft', 'Updated website branding draft');
    return { ok: true };
  },
});

export const publishSettings = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const draft = await ctx.db
      .query('websiteSettings')
      .withIndex('by_key', (q) => q.eq('key', 'draft'))
      .unique();
    if (!draft) throw new Error('No draft found to publish.');

    const { _id, _creationTime, key, ...rest } = draft;
    const published = await ctx.db
      .query('websiteSettings')
      .withIndex('by_key', (q) => q.eq('key', 'published'))
      .unique();
    const payload = { ...rest, key: 'published', updatedBy: user._id, updatedAt: Date.now() };
    if (published) {
      await ctx.db.patch(published._id, payload);
    } else {
      await ctx.db.insert('websiteSettings', payload);
    }

    await writeAuditLog(ctx, user, 'CMS_PUBLISHED', 'websiteSettings', 'published', 'Published website branding settings');
    return { ok: true };
  },
});

export const upsertSection = mutation({
  args: {
    sessionToken: v.string(),
    sectionKey: v.string(),
    title: v.string(),
    subtitle: v.string(),
    body: v.string(),
    ctaLabel: v.optional(v.string()),
    ctaHref: v.optional(v.string()),
    order: v.number(),
    visible: v.boolean(),
    published: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSession(ctx, args.sessionToken, ['admin']);
    const { sessionToken, ...data } = args;
    const existing = await ctx.db
      .query('websiteSections')
      .withIndex('by_section_key', (q) => q.eq('sectionKey', args.sectionKey))
      .unique();
    const payload = { ...data, updatedAt: Date.now() };
    if (existing) {
      await ctx.db.patch(existing._id, payload);
    } else {
      await ctx.db.insert('websiteSections', payload);
    }
    await writeAuditLog(ctx, user, 'CMS_SECTION_UPDATED', 'websiteSections', args.sectionKey, `Section ${args.sectionKey} updated`);
    return { ok: true };
  },
});

