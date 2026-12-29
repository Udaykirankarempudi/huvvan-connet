import React, { useState } from 'react';
import {
  ArrowUp,
  Building2,
  Clock,
  Facebook,
  Handshake,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  Phone,
  Youtube,
} from 'lucide-react';
import {
  COMPANY_CONTACT_CONFIG,
  type LegalPageKey,
} from './PublicFooterContent';
import { ContactEnquiryModal, LegalDocModal } from './PublicFooterModals';

interface PremiumFooterProps {
  footerText?: string;
}

const OPPORTUNITY_LINKS = [
  { label: 'Hackathons', href: '#events' },
  { label: 'Technical Workshops', href: '#events' },
  { label: 'Ideathons', href: '#events' },
  { label: 'Coding Competitions', href: '#events' },
  { label: 'Innovation Challenges', href: '#events' },
];

export const PremiumFooter: React.FC<PremiumFooterProps> = ({ footerText }) => {
  const [legalDoc, setLegalDoc] = useState<LegalPageKey | null>(null);
  const [enquiryMode, setEnquiryMode] = useState<'contact' | 'partner' | null>(null);

  const currentYear = new Date().getFullYear();

  const handleBackToTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const socialItems = [
    { key: 'linkedin', label: 'LinkedIn', href: COMPANY_CONTACT_CONFIG.socialLinks.linkedin, Icon: Linkedin },
    { key: 'instagram', label: 'Instagram', href: COMPANY_CONTACT_CONFIG.socialLinks.instagram, Icon: Instagram },
    { key: 'youtube', label: 'YouTube', href: COMPANY_CONTACT_CONFIG.socialLinks.youtube, Icon: Youtube },
    { key: 'facebook', label: 'Facebook', href: COMPANY_CONTACT_CONFIG.socialLinks.facebook, Icon: Facebook },
  ].filter((item) => Boolean(item.href));

  return (
    <>
      <footer className="full-width-section bg-[#060607] text-[#9CA3AF] border-t border-[rgba(212,175,55,0.24)]">
        <div className="section-content py-14 sm:py-16">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
            {/* 1. Brand Identity */}
            <div className="space-y-4">
              <a href="/" className="inline-flex items-center gap-2.5" aria-label="HUVVAN CONNECT Home">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#121318] border border-[rgba(212,175,55,0.42)] shrink-0">
                  <img src="/huvvan-logo.png" alt="HUVVAN" className="h-7 w-7 object-contain" />
                </span>
                <div className="leading-tight">
                  <p className="font-display text-base font-extrabold tracking-tight text-[#E5E7EB]">
                    HUVVAN <span className="hc-text-gold">CONNECT</span>
                  </p>
                  <p className="text-[11px] font-medium text-[#9CA3AF]">
                    {COMPANY_CONTACT_CONFIG.tagline}
                  </p>
                </div>
              </a>
              <p className="text-xs leading-relaxed text-[#9CA3AF]">
                {COMPANY_CONTACT_CONFIG.description}
              </p>
              {socialItems.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  {socialItems.map(({ key, label, href, Icon }) => (
                    <a
                      key={key}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={label}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[rgba(212,175,55,0.28)] text-[#CBD5E1] hover:border-[#F3D77F] hover:text-[#F3D77F] transition-colors"
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Quick Links */}
            <div>
              <h3 className="font-display text-sm font-bold text-[#F4F6F8] mb-4">Quick Links</h3>
              <ul className="space-y-2.5 text-xs">
                {[
                  { label: 'Home', href: '/' },
                  { label: 'Explore Events', href: '#events' },
                  { label: 'Our Platform', href: '#features' },
                  { label: 'Student Journey', href: '#workflow' },
                  { label: 'Student Sign In', href: '/student/login/' },
                ].map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="hover:text-[#F3D77F] hover:underline underline-offset-4 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* 3. Explore Opportunities */}
            <div>
              <h3 className="font-display text-sm font-bold text-[#F4F6F8] mb-4">Explore Opportunities</h3>
              <ul className="space-y-2.5 text-xs">
                {OPPORTUNITY_LINKS.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="hover:text-[#F3D77F] hover:underline underline-offset-4 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* 4. Legal & Support */}
            <div>
              <h3 className="font-display text-sm font-bold text-[#F4F6F8] mb-4">Legal &amp; Support</h3>
              <ul className="space-y-2.5 text-xs">
                {(
                  [
                    { key: 'terms', label: 'Terms & Conditions' },
                    { key: 'privacy', label: 'Privacy Policy' },
                    { key: 'refund', label: 'Refund & Cancellation Policy' },
                    { key: 'faq', label: 'Frequently Asked Questions' },
                    { key: 'support', label: 'Help & Support' },
                  ] as const
                ).map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => setLegalDoc(item.key)}
                      className="text-left hover:text-[#F3D77F] hover:underline underline-offset-4 transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* 5. Contact Us */}
            <div className="space-y-3.5">
              <h3 className="font-display text-sm font-bold text-[#F4F6F8] mb-4">Contact Us</h3>
              <p className="flex items-center gap-2 text-xs font-semibold text-[#E5E7EB]">
                <Building2 className="h-4 w-4 text-[#F3D77F] shrink-0" aria-hidden="true" />
                <span>{COMPANY_CONTACT_CONFIG.companyName}</span>
              </p>

              {COMPANY_CONTACT_CONFIG.email && (
                <p className="flex items-center gap-2 text-xs">
                  <Mail className="h-4 w-4 text-[#F3D77F] shrink-0" aria-hidden="true" />
                  <a href={`mailto:${COMPANY_CONTACT_CONFIG.email}`} className="hover:text-[#F3D77F]">
                    {COMPANY_CONTACT_CONFIG.email}
                  </a>
                </p>
              )}
              {COMPANY_CONTACT_CONFIG.phone && (
                <p className="flex items-center gap-2 text-xs">
                  <Phone className="h-4 w-4 text-[#F3D77F] shrink-0" aria-hidden="true" />
                  <span>{COMPANY_CONTACT_CONFIG.phone}</span>
                </p>
              )}
              {COMPANY_CONTACT_CONFIG.address && (
                <p className="flex items-start gap-2 text-xs">
                  <MapPin className="h-4 w-4 text-[#F3D77F] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{COMPANY_CONTACT_CONFIG.address}</span>
                </p>
              )}
              {COMPANY_CONTACT_CONFIG.businessHours && (
                <p className="flex items-center gap-2 text-xs">
                  <Clock className="h-4 w-4 text-[#F3D77F] shrink-0" aria-hidden="true" />
                  <span>{COMPANY_CONTACT_CONFIG.businessHours}</span>
                </p>
              )}

              <div className="pt-2 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setEnquiryMode('contact')}
                  className="hc-pub-btn-primary w-full px-4 py-2.5 text-xs"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Get in Touch
                </button>
                <button
                  type="button"
                  onClick={() => setEnquiryMode('partner')}
                  className="hc-pub-btn-outline w-full px-4 py-2.5 text-xs"
                >
                  <Handshake className="h-3.5 w-3.5" aria-hidden="true" /> Partner With Us
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="mt-12 pt-6 border-t border-[rgba(212,175,55,0.2)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div className="text-center sm:text-left space-y-1">
              <p className="text-[#E5E7EB] font-medium">
                © {currentYear} {COMPANY_CONTACT_CONFIG.companyName}. All rights reserved.
              </p>
              <p className="text-[#9CA3AF]">
                {footerText || 'Designed for Curious Minds. Built for Future Innovators.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleBackToTop}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(212,175,55,0.34)] px-3.5 py-2 text-xs font-semibold text-[#E5E7EB] hover:border-[#F3D77F] hover:text-[#F3D77F] transition-colors cursor-pointer shrink-0"
              aria-label="Back to top"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /> Back to Top
            </button>
          </div>
        </div>
      </footer>

      <LegalDocModal docKey={legalDoc} onClose={() => setLegalDoc(null)} />
      <ContactEnquiryModal mode={enquiryMode} onClose={() => setEnquiryMode(null)} />
    </>
  );
};

