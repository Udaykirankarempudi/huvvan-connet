import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from 'convex/react';
import {
  ArrowRight,
  BrainCircuit,
  CodeXml,
  Compass,
  GraduationCap,
  Laptop,
  Lightbulb,
  Menu,
  Rocket,
  Sparkles,
  Trophy,
  UsersRound,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { isConvexConfigured } from '../lib/convexClient';
import { EventCard } from '../components/EventCard';
import { LoadingSkeleton, OfflineState } from '../components/States';
import { HeroLogo3D } from '../components/public/HeroLogo3D';
import { PremiumFooter } from '../components/public/PremiumFooter';
import '../styles/publicLanding.css';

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

const RevealBlock: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={ref} className={`hc-pub-reveal ${visible ? 'hc-pub-reveal-in' : ''} ${className}`}>
      {children}
    </div>
  );
};

const PublicBrandMark: React.FC<{ inverted?: boolean }> = ({ inverted = false }) => (
  <div className="inline-flex items-center gap-2.5 shrink-0">
    <span
      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
        inverted
          ? 'bg-[#121318] border-[rgba(212,175,55,0.45)]'
          : 'bg-[#121318] border-[rgba(212,175,55,0.42)] shadow-[0_6px_16px_-8px_rgba(212,175,55,0.45)]'
      }`}
    >
      <img src="/huvvan-logo.png" alt="HUVVAN" className="h-7 w-7 object-contain" />
    </span>
    <div className="leading-tight">
      <p className="font-display text-sm sm:text-base font-extrabold tracking-tight">
        <span className="text-[#E5E7EB]">HUVVAN</span>{' '}
        <span className="hc-text-gold">CONNECT</span>
      </p>
      <p className="hidden sm:block text-[10px] font-medium text-[#9CA3AF]">
        Connect with the Future.
      </p>
    </div>
  </div>
);

const PublicEventsSection: React.FC = () => {
  const [category, setCategory] = useState('All');
  const events = useQuery(api.events.listPublishedEvents, { category }) as any[] | undefined;

  return (
    <section
      id="events"
      className="full-width-section section-content py-20 bg-[#0B0C0F] border-y border-[rgba(212,175,55,0.22)]"
    >
      <RevealBlock>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-10">
          <div>
            <h2 className="hc-pub-h2">
              Live Event <span className="hc-text-gold">Catalog</span>
            </h2>
            <p className="mt-2 text-sm text-[#9CA3AF]">
              Discover events. Unlock opportunities.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {['All', 'Hackathon', 'Workshop', 'Competition', 'Summit', 'Innovation'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`hc-pub-chip px-3.5 py-1.5 text-xs ${category === cat ? 'hc-pub-chip-active' : ''}`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {!events ? (
          <LoadingSkeleton rows={3} />
        ) : events.length === 0 ? (
          <div className="hc-pub-card p-12 text-center">
            <Sparkles className="h-8 w-8 text-[#F3D77F] mx-auto mb-3" />
            <p className="hc-pub-h3 text-lg">No upcoming events right now</p>
            <p className="mt-1.5 text-sm text-[#9CA3AF]">
              New events published by administrators will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-6">
            {events.map((evt) => (
              <div
                key={evt._id}
                className="w-full md:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] max-w-[460px] flex [&>*]:w-full"
              >
                <EventCard
                  event={evt}
                  action={
                    <a href="/signup.html" className="hc-pub-btn-primary text-xs py-2 px-4 min-h-[2.25rem]">
                      Register <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  }
                />
              </div>
            ))}
          </div>
        )}
      </RevealBlock>
    </section>
  );
};

const ConvexPublicWebsiteShell: React.FC = () => {
  const cms = useQuery(api.cms.getPublishedWebsite, {}) as
    | { settings?: CmsSettingsView; sections?: CmsSectionView[] }
    | undefined;
  return <PublicWebsiteLayout settings={cms?.settings} sections={cms?.sections ?? []} connected />;
};

const FEATURE_STRIP = [
  { icon: GraduationCap, title: 'Workshops', desc: 'Build industry-ready skills through hands-on learning and practical training.' },
  { icon: CodeXml, title: 'Hackathons', desc: 'Solve real-world challenges and turn creative ideas into impactful solutions.' },
  { icon: Lightbulb, title: 'Innovation', desc: 'Explore emerging technologies and transform your ideas into reality.' },
  { icon: UsersRound, title: 'Collaboration', desc: 'Connect with students, mentors and innovators to learn, build and grow together.' },
];

const WORKFLOW_STEPS = [
  { n: '01', icon: Compass, title: 'Discover Opportunities', desc: 'Explore exciting workshops, hackathons and technology events.' },
  { n: '02', icon: GraduationCap, title: 'Learn Beyond Classrooms', desc: 'Develop practical skills through hands-on learning experiences.' },
  { n: '03', icon: CodeXml, title: 'Build Real Solutions', desc: 'Transform your knowledge into meaningful real-world projects.' },
  { n: '04', icon: UsersRound, title: 'Connect & Collaborate', desc: 'Engage with passionate students, mentors and innovators.' },
  { n: '05', icon: Lightbulb, title: 'Challenge Your Potential', desc: 'Think creatively, solve challenges and showcase your talent.' },
  { n: '06', icon: Rocket, title: 'Shape Your Future', desc: 'Build confidence, strengthen your skills and become industry-ready.' },
];

const PLATFORM_FEATURES = [
  { icon: CodeXml, title: 'Hackathons', desc: 'Turn bold ideas into impactful solutions through real-world challenges.' },
  { icon: GraduationCap, title: 'Technical Workshops', desc: 'Master emerging technologies through practical, hands-on experiences.' },
  { icon: Trophy, title: 'Coding Competitions', desc: 'Challenge your abilities, sharpen your logic and showcase your talent.' },
  { icon: Lightbulb, title: 'Ideathons', desc: 'Think differently and transform original ideas into meaningful opportunities.' },
  { icon: BrainCircuit, title: 'Emerging Technologies', desc: 'Explore the possibilities of AI, cybersecurity and next-generation technology.' },
  { icon: Laptop, title: 'Real-World Projects', desc: 'Apply your knowledge to practical challenges beyond textbooks.' },
  { icon: UsersRound, title: 'Tech Community', desc: 'Connect with curious minds, exchange ideas and grow together.' },
  { icon: Rocket, title: 'Career Readiness', desc: 'Strengthen your technical skills and prepare for future opportunities.' },
];

const PublicWebsiteLayout: React.FC<{
  settings?: CmsSettingsView;
  sections: CmsSectionView[];
  connected: boolean;
}> = ({ settings, sections, connected }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="public-landing-page">
      {/* Clean White Sticky Navigation Header */}
      <header className="hc-pub-header">
        <div className="section-content h-16 sm:h-[4.25rem] flex items-center justify-between gap-3">
          <a href="/" aria-label="HUVVAN CONNECT Home">
            <PublicBrandMark />
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm" aria-label="Primary">
            <a href="#events" className="hc-pub-nav-link">Events</a>
            <a href="#workflow" className="hc-pub-nav-link">How It Works</a>
            <a href="#features" className="hc-pub-nav-link">Platform</a>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            <a href="/student/login/" className="hc-pub-btn-outline whitespace-nowrap py-2 px-4 text-sm min-h-[2.35rem]">
              Sign In
            </a>
            <a href="/student/signup/" className="hc-pub-btn-primary whitespace-nowrap py-2 px-4 text-sm min-h-[2.35rem]">
              Get Started
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="sm:hidden inline-flex items-center justify-center rounded-lg border border-[rgba(212,175,55,0.4)] p-2 text-[#E5E7EB] hover:bg-[rgba(212,175,55,0.12)] cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-[rgba(212,175,55,0.24)] bg-[#080809] px-4 py-4 space-y-3">
            <nav className="flex flex-col gap-2.5 text-sm font-semibold text-[#E5E7EB]">
              <a href="#events" onClick={() => setMobileMenuOpen(false)}>Events</a>
              <a href="#workflow" onClick={() => setMobileMenuOpen(false)}>How It Works</a>
              <a href="#features" onClick={() => setMobileMenuOpen(false)}>Platform</a>
            </nav>
            <div className="flex gap-2 pt-2 border-t border-[rgba(212,175,55,0.2)]">
              <a href="/student/login/" className="hc-pub-btn-outline flex-1 py-2 text-xs">Sign In</a>
              <a href="/student/signup/" className="hc-pub-btn-primary flex-1 py-2 text-xs">Get Started</a>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="hc-pub-hero full-width-section">
        <div className="section-content py-14 sm:py-20 lg:py-24 grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          <div className="lg:col-span-6 hc-pub-enter">
            <span className="hc-pub-badge inline-flex items-center rounded-full px-3.5 py-1.5 text-xs tracking-wide">
              Students | Hackathons | Workshops | Innovation
            </span>
            <h1 className="mt-6 hc-pub-h1">
              <span className="hc-text-silver">Where Talent Meets</span>
              <br />
              <span className="hc-text-gold">Technology.</span>
            </h1>
            <div className="mt-3 hc-pub-underline" aria-hidden="true" />
            <p className="mt-5 max-w-2xl text-sm sm:text-base lg:text-lg text-[#CBD5E1] leading-relaxed">
              Learn beyond classrooms. Build beyond boundaries. Innovate beyond expectations. Your
              journey towards technological excellence starts here.
            </p>
            <div className="mt-8 flex flex-wrap gap-3.5">
              <a href="/student/signup/" className="hc-pub-btn-primary px-6 py-3.5 text-sm">
                Create Student Account <ArrowRight className="h-4 w-4" />
              </a>
              <a href="#events" className="hc-pub-btn-outline px-6 py-3.5 text-sm">
                Explore Events
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroLogo3D />
          </div>
        </div>
      </section>

      {/* Platform Feature Strip */}
      <section className="full-width-section section-content pb-14 bg-[#080809]">
        <div className="hc-pub-feature-panel rounded-2xl p-5 sm:p-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_STRIP.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-3.5 group">
                <div className="hc-pub-icon h-10 w-10 shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="hc-pub-h3 text-sm">{item.title}</p>
                  <p className="text-xs text-[#9CA3AF] mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Event Catalog */}
      {connected ? (
        <PublicEventsSection />
      ) : (
        <section id="events" className="full-width-section section-content py-16 bg-[#0B0C0F] border-y border-[rgba(212,175,55,0.22)]">
          <OfflineState message="Published events are temporarily unavailable. Please try again shortly." />
        </section>
      )}

      {/* Dynamic Published CMS Sections */}
      {sections.length > 0 && (
        <section className="full-width-section section-content py-12 bg-[#080809] space-y-6">
          {sections.map((sec) => (
            <div key={sec.sectionKey} className="hc-pub-card p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-wider text-[#F3D77F]">{sec.subtitle}</p>
              <h2 className="mt-1 hc-pub-h3 text-2xl">{sec.title}</h2>
              <p className="mt-3 text-sm text-[#CBD5E1] whitespace-pre-line">{sec.body}</p>
              {sec.ctaLabel && sec.ctaHref && (
                <a href={sec.ctaHref} className="mt-5 hc-pub-btn-primary py-2 px-4 text-xs">
                  {sec.ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          ))}
        </section>
      )}

      {/* How It Works */}
      <section id="workflow" className="full-width-section section-content py-20 bg-[#080809]">
        <RevealBlock>
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="hc-pub-h2">
              Your Journey to <span className="hc-text-gold">Innovation</span>
            </h2>
            <p className="mt-2.5 text-sm text-[#9CA3AF]">
              Explore possibilities. Build skills. Create impact.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.n} className="hc-pub-card p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="hc-pub-icon h-11 w-11">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="hc-pub-step-badge text-lg px-2.5 py-0.5 rounded-lg">
                      {step.n}
                    </span>
                  </div>
                  <h3 className="hc-pub-h3 text-base">{step.title}</h3>
                  <p className="mt-1.5 text-sm text-[#9CA3AF] leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </RevealBlock>
      </section>

      {/* Platform Features */}
      <section id="features" className="full-width-section section-content py-20 bg-[#0B0C0F] border-t border-[rgba(212,175,55,0.2)]">
        <RevealBlock>
          <div className="max-w-2xl mb-12">
            <h2 className="hc-pub-h2">
              Beyond Learning. <span className="hc-text-gold">Limitless Possibilities.</span>
            </h2>
            <p className="mt-2 text-sm text-[#9CA3AF]">
              Empowering ambitious minds to explore, create and lead.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="hc-pub-card p-6">
                  <div className="hc-pub-icon h-11 w-11">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 hc-pub-h3 text-base">{feat.title}</h3>
                  <p className="mt-1.5 text-sm text-[#9CA3AF] leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </RevealBlock>
      </section>

      {/* Final Call-to-Action */}
      <section className="hc-pub-cta full-width-section">
        <div className="section-content py-16 sm:py-20 text-center">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold hc-text-silver tracking-tight">
            Don't Just Dream the Future. Build It.
          </h2>
          <p className="mt-3 max-w-2xl mx-auto text-sm sm:text-base text-[#CBD5E1]">
            Challenge yourself. Discover your potential. Turn your passion for technology into something extraordinary.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3.5">
            <a href="/student/signup/" className="hc-pub-btn-white px-7 py-3.5 text-sm">
              Start Your Journey <ArrowRight className="h-4 w-4" />
            </a>
            <a href="#events" className="hc-pub-btn-ghost-white px-7 py-3.5 text-sm">
              Explore Opportunities
            </a>
          </div>
        </div>
      </section>

      {/* Corporate 5-Column Footer */}
      <PremiumFooter footerText={settings?.footerText} />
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
