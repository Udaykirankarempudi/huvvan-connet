import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Loader2,
  Printer,
  Ticket,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  formatCurrencyINR,
  formatDateOnlyDDMMYYYY,
  formatTime12hIst,
  formatTimestampIst,
  timestampToIstDateOnly,
} from '../lib/format';
import { downloadTicketPdf } from '../lib/ticketPdf';
import { Dialog } from './Dialog';
import { QrCodeDisplay } from './QrCodeDisplay';
import { StatusBadge } from './StatusBadge';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface ThreeStepRegistrationDialogProps {
  event: any | null;
  me: any;
  sessionToken: string;
  existingRegistration?: any;
  existingTicket?: any;
  onClose: () => void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
  onOpenMyTickets: () => void;
}

export const ThreeStepRegistrationDialog: React.FC<ThreeStepRegistrationDialogProps> = ({
  event,
  me,
  sessionToken,
  existingRegistration,
  existingTicket,
  onClose,
  onNotify,
  onOpenMyTickets,
}) => {
  const submitReg = useMutation(api.registrations.submitRegistration);
  const generateUploadUrl = useMutation(api.payments.generateProofUploadUrl);
  const submitPaymentProof = useMutation(api.payments.submitPaymentProof);

  const paymentConfig = useQuery(
    api.payments.getPaymentConfigForEvent,
    event && sessionToken ? { sessionToken, eventId: event._id } : 'skip'
  ) as any;

  const isFree = (event?.feeInr ?? 0) === 0;
  const realEmail =
    me?.email && !String(me.email).endsWith('.huvvanconnect') ? String(me.email) : '';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [college, setCollege] = useState('');
  const [email, setEmail] = useState('');
  const [regRecord, setRegRecord] = useState<any>(null);
  const [utr, setUtr] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [paymentSubmitted, setPaymentSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!event) return;
    setError(null);
    setUtr('');
    setProofFile(null);
    setQrDataUrl('');

    // Prefill the 4 mandatory registration fields from profile
    let prevAnswers: Record<string, any> = {};
    if (existingRegistration?.answersJson) {
      try {
        prevAnswers = JSON.parse(existingRegistration.answersJson);
      } catch {
        prevAnswers = {};
      }
    }
    setName(prevAnswers.participantName || me?.fullName || '');
    setMobile(prevAnswers.participantMobile || me?.phone || '');
    setCollege(prevAnswers.participantCollege || me?.institution || '');
    setEmail(prevAnswers.participantEmail || realEmail);

    // Resume seamlessly at the correct persisted step
    if (existingTicket && existingTicket.status === 'issued') {
      setRegRecord(existingRegistration);
      setPaymentSubmitted(false);
      setStep(3);
    } else if (existingRegistration && existingRegistration.status !== 'cancelled') {
      setRegRecord(existingRegistration);
      if (existingRegistration.feeSnapshotInr === 0) {
        setStep(3);
      } else if (existingRegistration.paymentStatus === 'under_review') {
        setPaymentSubmitted(true);
        setStep(2);
      } else if (existingRegistration.paymentStatus === 'verified') {
        setStep(3);
      } else {
        setPaymentSubmitted(false);
        setStep(2);
      }
    } else {
      setRegRecord(null);
      setPaymentSubmitted(false);
      setStep(1);
    }
  }, [event?._id, existingRegistration?._id, existingRegistration?.paymentStatus, existingTicket?._id]);

  if (!event) return null;

  const full = event.registeredCount >= event.capacity;
  const now = Date.now();
  const isEligible =
    Boolean(existingRegistration && existingRegistration.status !== 'cancelled') ||
    (!full &&
      event.status === 'published' &&
      now >= event.registrationOpenAt &&
      now <= event.registrationCloseAt);

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const pName = name.trim().replace(/\s+/g, ' ');
    const pMobile = mobile.trim();
    const pCollege = college.trim().replace(/\s+/g, ' ');
    const pEmail = email.trim().toLowerCase();

    if (pName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (pMobile.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid mobile number (at least 10 digits).');
      return;
    }
    if (pCollege.length < 2) {
      setError('Please enter your college name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      const res: any = await submitReg({
        sessionToken,
        eventId: event._id,
        answersJson: JSON.stringify({
          participantName: pName,
          participantMobile: pMobile,
          participantCollege: pCollege,
          participantEmail: pEmail,
        }),
        participantName: pName,
        participantMobile: pMobile,
        participantCollege: pCollege,
        participantEmail: pEmail,
      });

      setRegRecord({
        _id: res.registrationId,
        registrationCode: res.registrationCode,
        feeSnapshotInr: event.feeInr,
        status: isFree ? 'approved' : 'pending',
        paymentStatus: isFree ? 'not_required' : 'awaiting_submission',
        ticketCode: res.ticketCode,
      });

      if (isFree) {
        onNotify({
          type: 'success',
          text: `Registration complete! Your ticket ${res.ticketCode ?? ''} is ready.`,
        });
        setStep(3);
      } else {
        onNotify({
          type: 'success',
          text: `Registration ${res.registrationCode} saved. Complete payment to generate your ticket.`,
        });
        setStep(2);
      }
    } catch (err: any) {
      setError(
        String(err?.message ?? 'Could not complete registration.')
          .replace(/^.*Server Error:\s*/is, '')
          .split('\n')[0]
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!regRecord?._id) {
      setError('Registration record not found. Please try again.');
      return;
    }
    if (!utr.trim()) {
      setError('Please enter your UTR / Transaction ID.');
      return;
    }
    if (!proofFile) {
      setError('Please upload your payment screenshot (PNG, JPG, or JPEG).');
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(proofFile.type) || proofFile.size > MAX_UPLOAD_BYTES) {
      setError('Upload a valid PNG, JPG, or JPEG image under 5 MB.');
      return;
    }

    setBusy(true);
    try {
      const uploadUrl = await generateUploadUrl({ sessionToken });
      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': proofFile.type },
        body: proofFile,
      });
      if (!uploadRes.ok) throw new Error('Payment screenshot upload failed.');
      const { storageId } = await uploadRes.json();

      await submitPaymentProof({
        sessionToken,
        registrationId: regRecord._id,
        payerName: name.trim() || me?.fullName || 'Student',
        utrReference: utr.trim(),
        paymentDate: timestampToIstDateOnly(Date.now()),
        reportedAmountInr: regRecord.feeSnapshotInr ?? event.feeInr,
        proofStorageId: storageId,
      });

      setPaymentSubmitted(true);
      onNotify({
        type: 'success',
        text: 'Payment proof submitted! Status: Payment Verification Pending.',
      });
    } catch (err: any) {
      setError(
        String(err?.message ?? 'Could not submit payment proof.')
          .replace(/^.*Server Error:\s*/is, '')
          .split('\n')[0]
      );
    } finally {
      setBusy(false);
    }
  };

  const steps = [
    { num: 1 as const, label: 'Registration' },
    { num: 2 as const, label: 'Payment', skipped: isFree },
    { num: 3 as const, label: 'Ticket' },
  ];

  const displayStudentId = me?.studentId ?? String(me?.username ?? '').toUpperCase();
  const activeTicket = existingTicket;
  const eventDateStr = formatDateOnlyDDMMYYYY(
    event.startDate || timestampToIstDateOnly(event.startAt)
  );

  return (
    <Dialog
      open={Boolean(event)}
      onClose={onClose}
      title={event.title}
      subtitle={`${event.eventCode} • ${isFree ? 'Free Event' : formatCurrencyINR(event.feeInr)}`}
    >
      <div className="space-y-5">
        {/* Three-Step Progress Indicator */}
        <ol className="flex items-center gap-2 text-xs" aria-label="Registration progress">
          {steps.map((s, idx) => {
            const done = step > s.num || (s.skipped && step === 3);
            const current = step === s.num;
            return (
              <React.Fragment key={s.num}>
                <li className="flex items-center gap-2 min-w-0">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      done
                        ? 'bg-emerald-600 text-white'
                        : current
                        ? 'bg-[#7047F5] text-white'
                        : 'bg-[#EDE8FF] text-[#747895]'
                    }`}
                  >
                    {done ? '✓' : s.num}
                  </span>
                  <span
                    className={`truncate font-semibold ${
                      current ? 'text-[#171936]' : 'text-[#747895]'
                    }`}
                  >
                    {s.label}
                  </span>
                </li>
                {idx < steps.length - 1 && (
                  <div className="h-px flex-1 bg-[#E8E8F5]" />
                )}
              </React.Fragment>
            );
          })}
        </ol>

        {error && (
          <div
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2"
            role="alert"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Not Eligible Banner */}
        {!isEligible && step === 1 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
            <p className="font-semibold">
              {event.status === 'cancelled'
                ? 'This event has been cancelled.'
                : event.status === 'completed'
                ? 'This event has already completed.'
                : full
                ? 'This event has reached full capacity.'
                : now < event.registrationOpenAt
                ? 'Registration for this event has not opened yet.'
                : 'Registration for this event is closed.'}
            </p>
            <button type="button" onClick={onClose} className="hc-btn-secondary text-xs mt-2">
              Close
            </button>
          </div>
        )}

        {/* STEP 1 — Registration Form (EXACTLY 4 mandatory fields) */}
        {step === 1 && isEligible && (
          <form onSubmit={handleStep1Submit} className="space-y-4">
            <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] px-3.5 py-2.5 text-xs text-[#747895] flex flex-wrap justify-between gap-2">
              <span><strong>Event Date:</strong> {eventDateStr}</span>
              <span><strong>Fee:</strong> {isFree ? 'Free' : formatCurrencyINR(event.feeInr)}</span>
            </div>

            <div className="grid gap-3.5">
              <div>
                <label htmlFor="reg-p-name" className="hc-label">Name *</label>
                <input
                  id="reg-p-name"
                  type="text"
                  required
                  className="hc-input"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="reg-p-mobile" className="hc-label">Mobile Number *</label>
                <input
                  id="reg-p-mobile"
                  type="tel"
                  required
                  className="hc-input"
                  placeholder="10-digit mobile number"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="reg-p-college" className="hc-label">College Name *</label>
                <input
                  id="reg-p-college"
                  type="text"
                  required
                  className="hc-input"
                  placeholder="Enter your college name"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="reg-p-email" className="hc-label">Email ID *</label>
                <input
                  id="reg-p-email"
                  type="email"
                  required
                  className="hc-input"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="hc-btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="hc-btn-primary text-xs">
                {busy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Processing…
                  </>
                ) : isFree ? (
                  'Complete Registration'
                ) : (
                  'Continue to Payment'
                )}
              </button>
            </div>
          </form>
        )}

        {/* STEP 2 — Admin Payment QR */}
        {step === 2 && regRecord && (
          paymentSubmitted ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center space-y-3">
              <Clock className="h-8 w-8 text-amber-600 mx-auto" />
              <h3 className="font-display text-base font-bold text-[#171936]">
                Payment Verification Pending
              </h3>
              <p className="text-xs text-[#747895]">
                Registration <strong className="font-mono text-[#171936]">{regRecord.registrationCode}</strong> payment proof has been submitted. Once verified by the Admin, your digital ticket will appear in My Tickets.
              </p>
              <button type="button" onClick={onClose} className="hc-btn-primary text-xs">
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleStep2Submit} className="space-y-4">
              <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] p-3.5 text-xs space-y-1">
                <p><strong>Event:</strong> {event.title}</p>
                <p><strong>Registration ID:</strong> <span className="font-mono">{regRecord.registrationCode}</span></p>
                <p><strong>Registration Fee:</strong> <strong className="text-[#7047F5]">{formatCurrencyINR(regRecord.feeSnapshotInr ?? event.feeInr)}</strong></p>
              </div>

              {paymentConfig?.qrUrl ? (
                <div className="rounded-xl border border-[#E8E8F5] bg-white p-4 text-center space-y-2">
                  <img
                    src={paymentConfig.qrUrl}
                    alt="Event Payment QR"
                    className="mx-auto max-h-52 object-contain rounded-lg"
                  />
                  {paymentConfig.upiId && (
                    <p className="text-xs font-mono font-semibold text-[#171936]">
                      UPI ID: {paymentConfig.upiId}
                    </p>
                  )}
                  {paymentConfig.payeeName && (
                    <p className="text-xs text-[#747895]">
                      Account Holder: {paymentConfig.payeeName}
                    </p>
                  )}
                  {paymentConfig.instructions && (
                    <p className="text-[11px] text-[#747895]">{paymentConfig.instructions}</p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  Payment QR is not configured yet for this event. Please contact the administrator before making a transfer.
                </div>
              )}

              <div>
                <label htmlFor="pay-utr" className="hc-label">UTR / Transaction ID *</label>
                <input
                  id="pay-utr"
                  type="text"
                  required
                  className="hc-input font-mono"
                  placeholder="Enter 12-digit UTR / reference number"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="pay-proof" className="hc-label">Payment Screenshot (PNG/JPG/JPEG, max 5 MB) *</label>
                <label
                  htmlFor="pay-proof"
                  className="mt-1 flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#C7BFFF] bg-[#F7F7FF] px-4 py-3 text-xs font-medium text-[#7047F5] cursor-pointer hover:bg-[#EDE8FF]"
                >
                  <Upload className="h-4 w-4" />
                  <span>{proofFile ? proofFile.name : 'Choose payment screenshot'}</span>
                </label>
                <input
                  id="pay-proof"
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onClose} className="hc-btn-secondary text-xs">
                  Save &amp; Pay Later
                </button>
                <button
                  type="submit"
                  disabled={busy || !paymentConfig?.qrUrl}
                  className="hc-btn-primary text-xs disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Submitting…
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-3.5 w-3.5" /> Submit Payment
                    </>
                  )}
                </button>
              </div>
            </form>
          )
        )}

        {/* STEP 3 — Verified Digital Ticket */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>
                {isFree
                  ? 'Registration complete! Your digital entry ticket is ready.'
                  : 'Payment verified! Your digital entry ticket is ready.'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E8E8F5] bg-white p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-[#E8E8F5] pb-3">
                <div>
                  <p className="font-display font-extrabold text-[#17145C]">HUVVAN CONNECT</p>
                  <p className="font-semibold text-[#171936]">{event.title}</p>
                </div>
                <StatusBadge
                  status="verified"
                  label={isFree ? 'Free Entry' : 'Payment Verified'}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <p><span className="text-[#747895]">Student:</span> <strong>{activeTicket?.studentName || name || me?.fullName}</strong></p>
                <p><span className="text-[#747895]">Student ID:</span> <strong className="font-mono">{activeTicket?.studentId || displayStudentId}</strong></p>
                <p><span className="text-[#747895]">Registration:</span> <strong className="font-mono">{regRecord?.registrationCode || activeTicket?.registrationCode}</strong></p>
                <p><span className="text-[#747895]">Ticket ID:</span> <strong className="font-mono">{activeTicket?.ticketCode || regRecord?.ticketCode}</strong></p>
                <p><span className="text-[#747895]">College:</span> <strong>{activeTicket?.institution || college || me?.institution || '—'}</strong></p>
                <p><span className="text-[#747895]">Event Date:</span> <strong>{activeTicket?.programDate ? formatDateOnlyDDMMYYYY(activeTicket.programDate) : eventDateStr}</strong></p>
                {activeTicket?.primarySessionTitle && (
                  <p><span className="text-[#747895]">Session:</span> <strong>{activeTicket.primarySessionTitle}</strong></p>
                )}
                <p>
                  <span className="text-[#747895]">Program Time:</span>{' '}
                  <strong>
                    {activeTicket?.programStartTime
                      ? `${formatTime12hIst(activeTicket.programStartTime)}${activeTicket.programEndTime ? ` – ${formatTime12hIst(activeTicket.programEndTime)}` : ''}`
                      : 'Pending Program Schedule'}
                  </strong>
                </p>
                <p>
                  <span className="text-[#747895]">Check-In Opens:</span>{' '}
                  <strong>{activeTicket?.checkInOpenAt ? formatTimestampIst(activeTicket.checkInOpenAt) : 'Pending Program Schedule'}</strong>
                </p>
                {event.venue && (
                  <p className="col-span-2"><span className="text-[#747895]">Venue:</span> <strong>{event.venue}</strong></p>
                )}
              </div>

              {activeTicket?.token && (
                <div className="flex justify-center pt-2">
                  <QrCodeDisplay value={activeTicket.token} size={160} onDataUrl={setQrDataUrl} />
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {activeTicket && (
                <>
                  <button
                    type="button"
                    disabled={!qrDataUrl}
                    onClick={() => void downloadTicketPdf({ ...activeTicket, qrDataUrl })}
                    className="hc-btn-secondary text-xs disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Ticket
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="hc-btn-secondary text-xs"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Ticket
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMyTickets();
                }}
                className="hc-btn-primary text-xs"
              >
                <Ticket className="h-3.5 w-3.5" /> Open My Tickets
              </button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
};
