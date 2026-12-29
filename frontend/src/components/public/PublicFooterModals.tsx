import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Handshake, Mail, X } from 'lucide-react';
import {
  LEGAL_AND_SUPPORT_DOCS,
  PARTNERSHIP_TYPES,
  type LegalPageKey,
} from './PublicFooterContent';

export const LegalDocModal: React.FC<{
  docKey: LegalPageKey | null;
  onClose: () => void;
}> = ({ docKey, onClose }) => {
  if (!docKey) return null;
  const doc = LEGAL_AND_SUPPORT_DOCS[docKey];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0F1014] shadow-2xl border border-[rgba(212,175,55,0.34)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[rgba(212,175,55,0.22)] bg-[#14161B] px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <FileText className="h-5 w-5 text-[#F3D77F] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-extrabold text-[#F4F6F8]">{doc.title}</h2>
              {doc.isDraft && (
                <span className="rounded-full bg-[rgba(212,175,55,0.14)] border border-[rgba(212,175,55,0.4)] px-2.5 py-0.5 text-[11px] font-bold text-[#F3D77F]">
                  Draft — Pending Legal Review
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#9CA3AF]">{doc.intro}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[rgba(212,175,55,0.3)] bg-[#121318] p-1.5 text-[#E5E7EB] hover:border-[#F3D77F] hover:text-[#F3D77F] cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-left">
          {doc.sections.map((sec) => (
            <div key={sec.heading}>
              <h3 className="font-display text-sm font-bold text-[#F3D77F]">{sec.heading}</h3>
              <p className="mt-1 text-sm text-[#CBD5E1] leading-relaxed">{sec.body}</p>
            </div>
          ))}
        </div>

        <div className="border-t border-[rgba(212,175,55,0.22)] bg-[#14161B] px-6 py-3 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="hc-pub-btn-primary px-4 py-2 text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export const ContactEnquiryModal: React.FC<{
  mode: 'contact' | 'partner' | null;
  onClose: () => void;
}> = ({ mode, onClose }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [orgName, setOrgName] = useState('');
  const [designation, setDesignation] = useState('');
  const [partnershipType, setPartnershipType] = useState<string>(PARTNERSHIP_TYPES[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [serviceNotice, setServiceNotice] = useState('');

  if (!mode) return null;
  const isPartner = mode === 'partner';

  const handleClose = () => {
    setError('');
    setServiceNotice('');
    setSubmitting(false);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setServiceNotice('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (isPartner) {
      if (orgName.trim().length < 2) {
        setError('Please enter your college or organization name.');
        return;
      }
      if (designation.trim().length < 2) {
        setError('Please enter your designation.');
        return;
      }
      if (phone.trim().length < 7) {
        setError('Please enter a valid contact number.');
        return;
      }
    } else if (subject.trim().length < 3) {
      setError('Please enter a subject.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please provide a message of at least 10 characters.');
      return;
    }

    setSubmitting(true);
    // Honest disclosure: no public enquiry backend endpoint is configured in this project yet.
    // Never display a fake submission success message.
    window.setTimeout(() => {
      setSubmitting(false);
      setServiceNotice(
        'Enquiry service integration is not yet connected in this environment. No data was transmitted or stored. Connect a verified backend enquiry handler or official company email to enable live submissions.'
      );
    }, 250);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isPartner ? 'Partner With Us' : 'Get in Touch'}
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[#0F1014] shadow-2xl border border-[rgba(212,175,55,0.34)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[rgba(212,175,55,0.22)] bg-[#14161B] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="hc-pub-icon flex h-9 w-9 items-center justify-center rounded-xl">
              {isPartner ? <Handshake className="h-5 w-5" /> : <Mail className="h-5 w-5" />}
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#F4F6F8]">
                {isPartner ? 'Partner With Us' : 'Get in Touch'}
              </h2>
              <p className="text-xs text-[#9CA3AF]">HUVVAN Private Limited</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-[rgba(212,175,55,0.3)] bg-[#121318] p-1.5 text-[#E5E7EB] hover:border-[#F3D77F] hover:text-[#F3D77F] cursor-pointer"
            aria-label="Close form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-3.5 text-left">
          <div>
            <label className="block text-xs font-bold text-[#E5E7EB] mb-1">Full Name *</label>
            <input
              required
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] placeholder-[#6B7280] focus:border-[#F3D77F] focus:outline-none"
              placeholder="Your full name"
            />
          </div>

          {isPartner && (
            <>
              <div>
                <label className="block text-xs font-bold text-[#E5E7EB] mb-1">
                  College or Organization Name *
                </label>
                <input
                  required
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] placeholder-[#6B7280] focus:border-[#F3D77F] focus:outline-none"
                  placeholder="Institution or company name"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#E5E7EB] mb-1">Designation *</label>
                <input
                  required
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] placeholder-[#6B7280] focus:border-[#F3D77F] focus:outline-none"
                  placeholder="e.g. Coordinator, Dean, Manager"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-[#E5E7EB] mb-1">Email Address *</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] placeholder-[#6B7280] focus:border-[#F3D77F] focus:outline-none"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#E5E7EB] mb-1">
              {isPartner ? 'Contact Number *' : 'Mobile Number (optional)'}
            </label>
            <input
              required={isPartner}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] placeholder-[#6B7280] focus:border-[#F3D77F] focus:outline-none"
              placeholder="+91 ..."
            />
          </div>

          {isPartner ? (
            <div>
              <label className="block text-xs font-bold text-[#E5E7EB] mb-1">Partnership Type *</label>
              <select
                value={partnershipType}
                onChange={(e) => setPartnershipType(e.target.value)}
                className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] focus:border-[#F3D77F] focus:outline-none"
              >
                {PARTNERSHIP_TYPES.map((type) => (
                  <option key={type} value={type} className="bg-[#121318] text-[#F4F6F8]">
                    {type}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-[#E5E7EB] mb-1">Subject *</label>
              <input
                required
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] placeholder-[#6B7280] focus:border-[#F3D77F] focus:outline-none"
                placeholder="How can we help?"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#E5E7EB] mb-1">Message *</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-[rgba(212,175,55,0.28)] bg-[#121318] px-3 py-2 text-sm text-[#F4F6F8] placeholder-[#6B7280] focus:border-[#F3D77F] focus:outline-none"
              placeholder="Write your enquiry details here…"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200 flex items-start gap-2" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {serviceNotice && (
            <div className="rounded-lg border border-[rgba(212,175,55,0.4)] bg-[rgba(212,175,55,0.1)] px-3 py-2.5 text-xs text-[#F3D77F] flex items-start gap-2" role="status">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#F3D77F]" />
              <span>{serviceNotice}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="hc-pub-btn-outline px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="hc-pub-btn-primary px-5 py-2 text-xs disabled:opacity-60"
            >
              {submitting ? 'Checking…' : 'Submit Enquiry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

