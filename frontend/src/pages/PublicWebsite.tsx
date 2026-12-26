import React, { useState } from 'react';
import { useQuery } from 'convex/react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { isConvexConfigured } from '../lib/convexClient';
import { Logo } from '../components/Logo';
import { EventCard } from '../components/EventCard';
import { LoadingSkeleton, OfflineState } from '../components/States';

interface CmsSettingsView {
  tagline?: string;
  footerText?: string;
}

interface CmsSectionView {
  sectionKey: string;
  title: string;
  subtitle: string;
  body: string;
  ctaLabel?: string;
  ctaHref?: string;
}

const PublicEventsSection: React.FC = () => {
  const [category, setCategory] = useState('All');
  const events = useQuery(api.events.listPublishedEvents, { category }) as any[] | undefined;

  return (
    <section id="events" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDE8FF] px-3 py-1 text-xs font-semibold text-[#7047F5]">
            <Sparkles className="h-3.5 w-3.5" /> Live Event Catalog
          </span>
          <h2 className="mt-3 font-display text-3xl font-extrabold text-[#171936]">
            Upcoming Hackathons &amp; Workshops
          </h2>
          <p className="mt-1.5 text-sm text-[#747895]">
            Every published event below is loaded directly from our Convex backend.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['All', 'Hackathon', 'Workshop', 'Competition', 'Summit', 'Innovation'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-[#17145C] text-white'
                  : 'border border-[#E8E8F5] bg-white text-[#747895] hover:text-[#171936]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {!events ? (
        <LoadingSkeleton rows={3} />
      ) : events.length === 0 ? (
        <div className="hc-card p-10 text-center">
          <p className="font-display font-bold text-[#171936]">No upcoming events. Stay tuned for new announcements.</p>
          <p className="mt-1 text-sm text-[#747895]">
            New events published by administrators will automatically appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {events.map((evt) => (
            <EventCard
              key={evt._id}
              event={evt}
              action={
                <a href="/signup.html" className="hc-btn-primary text-xs py-2 px-3.5 min-h-[2.25rem]">
                  Register <ArrowRight className="h-3.5 w-3.5" />
                </a>
              }
            />
          ))}
        </div>
      )}
    </section>
  );
};

// Always calls useQuery unconditionally — only mounted inside ConvexProvider.
const ConvexPublicWebsiteShell: React.FC = () => {
  const cms = useQuery(api.cms.getPublishedWebsite, {}) as
    | { settings?: CmsSettingsView; sections?: CmsSectionView[] }
    | undefined;
  return <PublicWebsiteLayout settings={cms?.settings} sections={cms?.sections ?? []} connected />;
};

const PublicWebsiteLayout: React.FC<{
  settings?: CmsSettingsView;
  sections: CmsSectionView[];
  connected: boolean;
}> = ({ settings, sections, connected }) => {
  return (
    <div className="min-h-screen bg-[#F7F7FF] text-[#171936] overflow-x-clip">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#E8E8F5] bg-white/88 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a href="/" aria-label="HUVVAN CONNECT Home">
            <Logo />
          </a>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#747895]" aria-label="Primary">
            <a href="#events" className="hover:text-[#171936] transition-colors">Events</a>
            <a href="#workflow" className="hover:text-[#171936] transition-colors">How It Works</a>
            <a href="#features" className="hover:text-[#171936] transition-colors">Platform</a>
          </nav>
          <div className="flex items-center gap-2">
            <a href="/student/login/" className="hc-btn-secondary py-2 px-3.5 sm:px-4 text-xs sm:text-sm min-h-[2.25rem]">
              Sign In
            </a>
            <a href="/student/signup/" className="hc-btn-primary py-2 px-3.5 sm:px-4 text-xs sm:text-sm min-h-[2.25rem]">
              Get Started
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="hc-hero-gradient text-white relative overflow-hidden">
        <div className="absolute inset-0 hc-grid-bg opacity-25 pointer-events-none" aria-hidden="true" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 lg:py-28 relative z-10 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-indigo-100 backdrop-blur-xs">
              <Code2 className="h-3.5 w-3.5 text-[#3987FF]" />
              {settings?.tagline ?? 'Connect. Innovate. Build. Grow.'}
            </span>
            <h1 className="mt-5 font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold leading-[1.08] tracking-tight">
              Hack Today.{' '}
              <span className="bg-gradient-to-r from-[#A78BFA] to-[#60A5FA] bg-clip-text text-transparent">
                Innovate Tomorrow.
              </span>
            </h1>
            <p className="mt-5 max-w-2xl text-sm sm:text-base lg:text-lg text-indigo-100/90 leading-relaxed">
              The unified technology platform connecting students, organizers, and hosts for
              hackathons, technical workshops, coding competitions, and innovation summits — from
              registration to QR-verified attendance.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="/student/signup/" className="hc-btn-primary px-6 py-3 text-sm">
                Create Student Account <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#events"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors"
              >
                Explore Events
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/15 bg-white/10 backdrop-blur-md p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between text-xs text-indigo-100">
                <span className="font-semibold uppercase tracking-wider">End-to-End Flow</span>
                <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-emerald-200 font-semibold">
                  Convex Powered
                </span>
              </div>
              {[
                { icon: Users, title: 'Verified Student Identity', desc: 'Email & SMS OTP with revocable sessions' },
                { icon: ShieldCheck, title: 'Manual UPI Verification', desc: 'Human-verified bank/UTR proof audit trail' },
                { icon: QrCode, title: 'Opaque QR Entry Tickets', desc: 'Atomic one-time host camera check-in' },
              ].map((step) => (
                <div key={step.title} className="flex items-start gap-3.5 rounded-xl bg-white/10 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7047F5]/60">
                    <step.icon className="h-4.5 w-4.5 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{step.title}</p>
                    <p className="text-xs text-indigo-200">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Live Events */}
      {connected ? (
        <PublicEventsSection />
      ) : (
        <section id="events" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <OfflineState message="Configure VITE_CONVEX_URL in .env.local to load published events and CMS content directly from Convex. No mock events are displayed." />
        </section>
      )}

      {/* Dynamic Published CMS Sections (only shown when published by Admin) */}
      {sections.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 space-y-6">
          {sections.map((sec) => (
            <div key={sec.sectionKey} className="hc-card p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#7047F5]">{sec.subtitle}</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#171936]">{sec.title}</h2>
              <p className="mt-3 text-sm text-[#747895] whitespace-pre-line">{sec.body}</p>
              {sec.ctaLabel && sec.ctaHref && (
                <a href={sec.ctaHref} className="mt-4 hc-btn-primary text-xs">
                  {sec.ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Workflow */}
      <section id="workflow" className="bg-white border-y border-[#E8E8F5] py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-3xl font-extrabold text-[#171936]">
              One Trusted Operational Pipeline
            </h2>
            <p className="mt-2 text-sm text-[#747895]">
              Strict server-side validation across every stage from signup to post-event analytics.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { n: '01', title: 'Discover & Register', desc: 'Students explore live events and submit versioned dynamic forms.' },
              { n: '02', title: 'Admin Approval', desc: 'Organizers review applications and manage seat capacities atomically.' },
              { n: '03', title: 'UPI Proof & Ticket', desc: 'Manual bank/UTR verification unlocks opaque QR tickets.' },
              { n: '04', title: 'Host QR Check-In', desc: 'Assigned hosts scan and commit attendance once with full audit logs.' },
            ].map((item) => (
              <div key={item.n} className="rounded-2xl border border-[#E8E8F5] bg-[#F7F7FF] p-6">
                <span className="font-display text-2xl font-extrabold text-[#7047F5]">{item.n}</span>
                <h3 className="mt-3 font-display text-base font-bold text-[#171936]">{item.title}</h3>
                <p className="mt-1.5 text-sm text-[#747895]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Cpu, title: 'Role-Isolated Dashboards', desc: 'Dedicated shells for Students, Admins, and Hosts with strict backend RBAC.' },
            { icon: Trophy, title: 'Built for Tech Events', desc: 'Purpose-built for hackathons, coding competitions, workshops, and innovation summits.' },
            { icon: CheckCircle2, title: 'Auditable Finance & Sync', desc: 'Manual UPI verification, refund ceilings, CSV exports, and private Google Sheets reporting.' },
          ].map((feat) => (
            <div key={feat.title} className="hc-card p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EDE8FF] text-[#7047F5]">
                <feat.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-[#171936]">{feat.title}</h3>
              <p className="mt-2 text-sm text-[#747895]">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#17145C] text-indigo-100 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <Logo inverted />
          <p className="text-xs text-indigo-200/80 text-center sm:text-right">
            {settings?.footerText ?? '© HUVVAN CONNECT. Technology Event, Hackathon & Workshop Platform.'}
          </p>
        </div>
      </footer>
    </div>
  );
};

export const PublicWebsite: React.FC = () => {
  return isConvexConfigured ? (
    <ConvexPublicWebsiteShell />
  ) : (
    <PublicWebsiteLayout sections={[]} connected={false} />
  );
};
