import React, { useMemo, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  CreditCard,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  Printer,
  ShieldCheck,
  Ticket,
  Upload,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Id } from '../../../backend/convex/_generated/dataModel';
import { getSessionToken, setSessionToken } from '../lib/session';
import { formatCurrencyINR, formatDate, formatDateOnlyDDMMYYYY, formatDateTime, timestampToIstDateOnly } from '../lib/format';
import { downloadTicketPdf } from '../lib/ticketPdf';
import { AppShell } from '../components/AppShell';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { Dialog } from '../components/Dialog';
import { QrCodeDisplay } from '../components/QrCodeDisplay';
import { ClerkEmailLinkCard } from '../components/ClerkEmailLinkCard';
import { EventCard } from '../components/EventCard';
import { Toast, type ToastMessage } from '../components/Toast';
import { SearchInput, Tabs } from '../components/FormControls';
import { LoadingSkeleton, PermissionDeniedState } from '../components/States';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function deadlineLabel(closeAt: number): string {
  const diff = closeAt - Date.now();
  if (diff <= 0) return 'Registration closed';
  const mins = Math.floor(diff / 60000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  return days > 0 ? `Closes in ${days}d ${hours}h` : `Closes in ${hours}h ${mins % 60}m`;
}

export const StudentDashboard: React.FC = () => {
  const sessionToken = getSessionToken() ?? '';
  const me = useQuery(api.auth.me, { sessionToken });
  const events = useQuery(api.events.listPublishedEvents, {}) as any[] | undefined;
  const registrations = useQuery(api.registrations.listMyRegistrations, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const payments = useQuery(api.payments.listMyPayments, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const tickets = useQuery(api.tickets.listMyTickets, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const attendanceHistory = useQuery(api.operations.listMyAttendanceHistory, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const notifications = useQuery(api.operations.listMyNotifications, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;

  const logoutMutation = useMutation(api.auth.logout);
  const submitReg = useMutation(api.registrations.submitRegistration);
  const generateUploadUrl = useMutation(api.payments.generateProofUploadUrl);
  const submitPaymentProof = useMutation(api.payments.submitPaymentProof);
  const markRead = useMutation(api.operations.markNotificationRead);
  const markAllRead = useMutation(api.operations.markAllNotificationsRead);
  const updateProfile = useMutation(api.auth.updateMyProfile);

  const [tab, setTab] = useState('dashboard');
  const [ticketSubTab, setTicketSubTab] = useState<'tickets' | 'attendance'>('tickets');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'startAt' | 'registrationCloseAt'>('startAt');
  const [regSearch, setRegSearch] = useState('');
  const [regStatusFilter, setRegStatusFilter] = useState('all');

  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [viewReg, setViewReg] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [regSubmitting, setRegSubmitting] = useState(false);

  const [payReg, setPayReg] = useState<any>(null);
  const [payForm, setPayForm] = useState({ payerName: '', utrReference: '', paymentDate: '', reportedAmountInr: 0, studentRemarks: '' });
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string>('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [qrUrls, setQrUrls] = useState<Record<string, string>>({});

  const paymentConfig = useQuery(
    api.payments.getPaymentConfigForEvent,
    payReg && sessionToken ? { sessionToken, eventId: payReg.eventId } : 'skip'
  ) as any;

  const eventWithForm = useQuery(
    api.events.getEventWithForm,
    selectedEvent ? { eventId: selectedEvent._id } : 'skip'
  ) as any;

  const registeredEventIds = useMemo(
    () => new Set((registrations ?? []).filter((r) => r.status !== 'cancelled').map((r) => r.eventId)),
    [registrations]
  );

  if (!sessionToken || me === null) {
    return <PermissionDeniedState message="Sign in with your verified student account to access the Student Portal." />;
  }
  if (!me) {
    return (
      <div className="min-h-screen bg-[#F7F7FF] p-8 max-w-4xl mx-auto">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }
  if (me.role !== 'student') {
    window.location.href = me.role === 'host' ? '/host.html' : '/admin.html';
    return null;
  }

  const handleLogout = async () => {
    await logoutMutation({ sessionToken });
    setSessionToken(null);
    window.location.href = '/login.html';
  };

  const unreadCount = (notifications ?? []).filter((n) => !n.read).length;
  const pendingPaymentCount = (registrations ?? []).filter(
    (r) =>
      r.status !== 'rejected' &&
      r.status !== 'cancelled' &&
      r.feeSnapshotInr > 0 &&
      r.paymentStatus !== 'verified' &&
      r.paymentStatus !== 'refunded'
  ).length;
  const verifiedPaymentCount = (payments ?? []).filter((p) => p.status === 'verified').length;
  const issuedTickets = (tickets ?? []).filter((t) => t.status === 'issued');

  const filteredEvents = (events ?? [])
    .filter((e) => {
      if (catFilter !== 'All' && e.category !== catFilter) return false;
      if (statusFilter !== 'All' && e.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q) || e.venue.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => a[sortBy] - b[sortBy]);

  const filteredRegistrations = (registrations ?? []).filter((r) => {
    if (regStatusFilter !== 'all' && r.status !== regStatusFilter) return false;
    if (regSearch.trim()) {
      const q = regSearch.toLowerCase();
      return r.registrationCode.toLowerCase().includes(q) || (r.event?.title ?? '').toLowerCase().includes(q);
    }
    return true;
  });

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setRegSubmitting(true);
    try {
      const res = await submitReg({
        sessionToken,
        eventId: selectedEvent._id,
        answersJson: JSON.stringify(answers),
      });
      const registeredEvent = selectedEvent;
      setSelectedEvent(null);
      setAnswers({});

      if (registeredEvent.feeInr === 0) {
        setToast({
          type: 'success',
          text: `Registration ${res.registrationCode} confirmed! Digital ticket ${res.ticketCode ?? ''} generated.`,
        });
        setTicketSubTab('tickets');
        setTab('tickets');
      } else {
        setToast({
          type: 'success',
          text: `Registration ${res.registrationCode} saved. Scan the Payment QR and upload your proof to complete verification.`,
        });
        setPayReg({
          _id: res.registrationId,
          eventId: registeredEvent._id,
          registrationCode: res.registrationCode,
          feeSnapshotInr: registeredEvent.feeInr,
          event: registeredEvent,
        });
        setPayForm({
          payerName: me.fullName,
          utrReference: '',
          paymentDate: new Date().toISOString().slice(0, 10),
          reportedAmountInr: registeredEvent.feeInr,
          studentRemarks: '',
        });
        setTab('registrations');
      }
    } catch (err: any) {
      setToast({ type: 'error', text: err?.message ?? 'Registration failed.' });
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleFileChange = (file: File | null) => {
    if (!file) {
      setProofFile(null);
      setProofPreview('');
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setToast({ type: 'error', text: 'Only PNG, JPG, or JPEG payment screenshots are accepted.' });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setToast({ type: 'error', text: 'Screenshot file size must be 5 MB or smaller.' });
      return;
    }
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payReg) return;
    setPaySubmitting(true);
    try {
      let proofStorageId: Id<'_storage'> | undefined;
      if (proofFile) {
        const uploadUrl = await generateUploadUrl({ sessionToken });
        const result = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Content-Type': proofFile.type || 'image/png' },
          body: proofFile,
        });
        if (!result.ok) throw new Error('Screenshot upload failed. Please retry.');
        const { storageId } = await result.json();
        proofStorageId = storageId;
      }
      await submitPaymentProof({
        sessionToken,
        registrationId: payReg._id,
        payerName: payForm.payerName,
        utrReference: payForm.utrReference,
        paymentDate: payForm.paymentDate,
        reportedAmountInr: Number(payForm.reportedAmountInr),
        proofStorageId,
        studentRemarks: payForm.studentRemarks,
      });
      setToast({ type: 'success', text: 'Payment proof submitted for manual bank/UPI verification.' });
      setPayReg(null);
      setProofFile(null);
      setProofPreview('');
      setTab('payments');
    } catch (err: any) {
      setToast({ type: 'error', text: err?.message ?? 'Unable to submit payment proof.' });
    } finally {
      setPaySubmitting(false);
    }
  };

  const downloadTicketPng = (ticket: any) => {
    const qrSrc = qrUrls[ticket._id];
    if (!qrSrc) {
      setToast({ type: 'error', text: 'QR code is still rendering. Try again in a moment.' });
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 440;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 760, 440);
    ctx.fillStyle = '#17145C';
    ctx.fillRect(0, 0, 760, 96);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('HUVVAN CONNECT', 32, 46);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#C7D2FE';
    ctx.fillText('Digital Entry Ticket • Opaque HMAC-SHA256 QR', 32, 74);
    ctx.fillStyle = '#171936';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(ticket.eventTitle, 32, 150);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#747895';
    ctx.fillText(`Ticket ID: ${ticket.ticketCode}`, 32, 188);
    ctx.fillText(`Participant: ${ticket.studentName}`, 32, 222);
    ctx.fillText(`Institution: ${ticket.institution}`, 32, 256);
    ctx.fillText(`Department: ${ticket.department} • ${ticket.academicYear}`, 32, 290);
    ctx.fillText(`Venue: ${ticket.eventVenue}`, 32, 324);
    ctx.fillText(`Date: ${formatDateTime(ticket.eventStartAt)}`, 32, 358);

    const img = new Image();
    img.onload = () => {
      // Quiet zone around QR for reliable scanning
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(508, 128, 220, 220);
      ctx.drawImage(img, 520, 140, 196, 196);
      const a = document.createElement('a');
      a.download = `${ticket.ticketCode}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    };
    img.src = qrSrc;
  };

  return (
    <AppShell
      title="Student Portal"
      subtitle="Connect. Innovate. Build. Grow."
      role="student"
      userName={me.fullName}
      userEmail={me.email}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={handleLogout}
      unreadNotifications={unreadCount}
      onOpenNotifications={() => setTab('notifications')}
      navItems={[
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'events', label: 'Explore Events', icon: Compass },
        { id: 'registrations', label: 'My Registrations', icon: FileText, badge: (registrations ?? []).length },
        { id: 'payments', label: 'My Payments', icon: CreditCard, badge: pendingPaymentCount },
        { id: 'tickets', label: 'My Tickets', icon: Ticket, badge: issuedTickets.length },
        { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
        { id: 'profile', label: 'My Profile', icon: User },
      ]}
    >
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {!me.emailVerified || !me.phoneVerified ? (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Account Verification Required:</strong> Complete both email and mobile OTP verification before submitting event registrations or payment proofs.
        </div>
      ) : null}

      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="hc-hero-gradient rounded-2xl p-7 sm:p-9 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                Welcome back, {me.fullName}
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold">
                Hack Today. Innovate Tomorrow.
              </h2>
              <p className="mt-2 text-sm text-indigo-100 max-w-xl">
                Discover technology events, showcase your skills, and connect with innovators.
              </p>
            </div>
            <button type="button" onClick={() => setTab('events')} className="hc-btn-primary shrink-0 px-5 py-3">
              Explore Events <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <button type="button" onClick={() => setTab('events')} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Available Events" value={(events ?? []).length} icon={Compass} accent="indigo" />
            </button>
            <button type="button" onClick={() => setTab('registrations')} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Registered Events" value={(registrations ?? []).length} icon={FileText} accent="violet" />
            </button>
            <button type="button" onClick={() => setTab('payments')} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Pending Payments" value={pendingPaymentCount} icon={CreditCard} accent="amber" />
            </button>
            <button type="button" onClick={() => setTab('payments')} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Verified Payments" value={verifiedPaymentCount} icon={CheckCircle2} accent="emerald" />
            </button>
            <button type="button" onClick={() => { setTicketSubTab('tickets'); setTab('tickets'); }} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Available Tickets" value={issuedTickets.length} icon={Ticket} accent="emerald" />
            </button>
            <button type="button" onClick={() => { setTicketSubTab('attendance'); setTab('tickets'); }} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Check-ins Recorded" value={(attendanceHistory ?? []).length} icon={ClipboardCheck} accent="blue" />
            </button>
            <button type="button" onClick={() => setTab('events')} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Upcoming Events" value={(events ?? []).filter((e) => e.endAt >= Date.now()).length} icon={Clock} accent="violet" />
            </button>
            <button type="button" onClick={() => setTab('notifications')} className="text-left cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#7047F5]">
              <StatCard label="Unread Notifications" value={unreadCount} icon={Bell} accent="blue" />
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="hc-card p-5">
              <h3 className="font-display text-base font-bold text-[#171936]">Quick Access</h3>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <button type="button" onClick={() => setTab('events')} className="hc-btn-secondary text-xs justify-start"><Compass className="h-4 w-4 text-[#7047F5]" /> Browse Events</button>
                <button type="button" onClick={() => setTab('registrations')} className="hc-btn-secondary text-xs justify-start"><FileText className="h-4 w-4 text-[#3987FF]" /> My Registrations</button>
                <button type="button" onClick={() => setTab('payments')} className="hc-btn-secondary text-xs justify-start"><CreditCard className="h-4 w-4 text-amber-600" /> Payment Proofs</button>
                <button type="button" onClick={() => { setTicketSubTab('attendance'); setTab('tickets'); }} className="hc-btn-secondary text-xs justify-start"><ClipboardCheck className="h-4 w-4 text-emerald-600" /> Attendance History</button>
              </div>
            </div>
            <div className="hc-card p-5">
              <h3 className="font-display text-base font-bold text-[#171936]">Participation Progress</h3>
              <p className="mt-1 text-xs text-[#747895]">Derived strictly from your Convex records.</p>
              <div className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#747895]">Issued Tickets / Registrations</span>
                  <span className="font-semibold text-[#171936] tabular-nums">
                    {issuedTickets.length} / {(registrations ?? []).length}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEFFC]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7047F5] to-[#3987FF] transition-all duration-500"
                    style={{
                      width: `${(registrations ?? []).length > 0 ? Math.min(100, Math.round((issuedTickets.length / (registrations ?? []).length) * 100)) : 0}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#747895]">
                  Check-ins recorded: <strong className="text-[#171936]">{(attendanceHistory ?? []).length}</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="hc-card p-5">
              <h3 className="font-display text-base font-bold text-[#171936] mb-3">Recent Activity</h3>
              {(registrations ?? []).length === 0 ? (
                <p className="text-xs text-[#747895]">No registrations yet. Register for an upcoming event to see activity here.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {(registrations ?? []).slice(0, 4).map((r) => (
                    <li key={r._id} className="flex items-center justify-between gap-3 rounded-xl bg-[#F7F7FF] px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#171936] truncate">{r.event?.title ?? 'Event'}</p>
                        <p className="text-[#747895] font-mono">{r.registrationCode} • {formatDate(r.createdAt)}</p>
                      </div>
                      <StatusBadge status={r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="hc-card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-[#171936]">Latest Notifications</h3>
                <button type="button" onClick={() => setTab('notifications')} className="text-xs font-semibold text-[#7047F5] hover:underline cursor-pointer">
                  View All
                </button>
              </div>
              {(notifications ?? []).length === 0 ? (
                <p className="text-xs text-[#747895]">No notifications yet.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {(notifications ?? []).slice(0, 4).map((n) => (
                    <li key={n._id} className="rounded-xl bg-[#F7F7FF] px-3 py-2.5">
                      <p className="font-semibold text-[#171936]">{n.title}</p>
                      <p className="text-[#747895] mt-0.5 line-clamp-1">{n.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-[#171936]">Upcoming Events</h3>
              <button type="button" onClick={() => setTab('events')} className="text-xs font-semibold text-[#7047F5] hover:underline cursor-pointer">
                Explore All
              </button>
            </div>
            {(events ?? []).length === 0 ? (
              <EmptyState icon={Compass} title="No upcoming published events" description="Published events will appear here automatically." />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {(events ?? []).slice(0, 3).map((evt) => {
                  const already = registeredEventIds.has(evt._id);
                  return (
                    <EventCard
                      key={evt._id}
                      event={evt}
                      action={
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(evt)}
                          className="hc-btn-primary text-xs py-2 px-3.5 min-h-[2.25rem]"
                        >
                          {already ? 'View Details' : 'Register'}
                        </button>
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'events' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <SearchInput value={search} onChange={setSearch} placeholder="Search events, topics, venues…" className="flex-1 min-w-[220px] max-w-md" />
            <div className="flex flex-wrap gap-2">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="hc-input w-auto text-xs py-2" aria-label="Filter by status">
                <option value="All">All Statuses</option>
                <option value="published">Published (Open)</option>
                <option value="registration_closed">Registration Closed</option>
              </select>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="hc-input w-auto text-xs py-2" aria-label="Sort events">
                <option value="startAt">Sort: Event Date</option>
                <option value="registrationCloseAt">Sort: Deadline</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {['All', 'Hackathon', 'Workshop', 'Competition', 'Summit', 'Innovation'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  catFilter === c ? 'bg-[#17145C] text-white' : 'bg-white border border-[#E8E8F5] text-[#747895]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {!events ? (
            <LoadingSkeleton rows={3} />
          ) : filteredEvents.length === 0 ? (
            <EmptyState icon={Compass} title="No matching events" description="Try clearing your search or filters." />
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filteredEvents.map((evt) => {
                const already = registeredEventIds.has(evt._id);
                const full = evt.registeredCount >= evt.capacity;
                return (
                  <EventCard
                    key={evt._id}
                    event={evt}
                    action={
                      <button type="button" onClick={() => setSelectedEvent(evt)} className="hc-btn-primary text-xs py-2 px-3.5 min-h-[2.25rem]">
                        {already ? 'View Details' : full || evt.status !== 'published' ? 'Details' : 'Register Now'}
                      </button>
                    }
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'registrations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <SearchInput value={regSearch} onChange={setRegSearch} placeholder="Search HC-REG-* or event…" className="flex-1 min-w-[220px] max-w-sm" />
            <select value={regStatusFilter} onChange={(e) => setRegStatusFilter(e.target.value)} className="hc-input w-auto text-xs py-2" aria-label="Filter registrations">
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {filteredRegistrations.length === 0 ? (
            <EmptyState icon={FileText} title="No registrations found" description="Explore events to submit your first registration." action={<button type="button" onClick={() => setTab('events')} className="hc-btn-primary">Explore Events</button>} />
          ) : (
            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr><th>Registration ID</th><th>Event</th><th>Fee</th><th>Approval</th><th>Payment</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredRegistrations.map((r) => (
                    <tr key={r._id}>
                      <td className="font-mono text-xs font-semibold text-[#17145C]">{r.registrationCode}</td>
                      <td>
                        <p className="font-semibold text-[#171936]">{r.event?.title ?? 'Event'}</p>
                        <p className="text-xs text-[#747895]">{formatDate(r.createdAt)}</p>
                      </td>
                      <td className="font-semibold">{r.feeSnapshotInr === 0 ? 'Free' : formatCurrencyINR(r.feeSnapshotInr)}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td><StatusBadge status={r.paymentStatus} /></td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => setViewReg(r)} className="hc-btn-secondary text-xs py-1 px-2.5 min-h-[2rem]">Details</button>
                          {r.status !== 'rejected' && r.status !== 'cancelled' && r.feeSnapshotInr > 0 && (r.paymentStatus === 'awaiting_submission' || r.paymentStatus === 'resubmission_requested' || r.paymentStatus === 'rejected') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayReg(r);
                                setPayForm({
                                  payerName: me.fullName,
                                  utrReference: '',
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                  reportedAmountInr: r.feeSnapshotInr,
                                  studentRemarks: '',
                                });
                              }}
                              className="hc-btn-primary text-xs py-1 px-2.5 min-h-[2rem]"
                            >
                              {r.paymentStatus === 'rejected' || r.paymentStatus === 'resubmission_requested'
                                ? 'Resubmit Payment'
                                : 'Pay & Upload Proof'}
                            </button>
                          )}
                          {r.ticketCode && (
                            <button type="button" onClick={() => { setTicketSubTab('tickets'); setTab('tickets'); }} className="hc-btn-secondary text-xs py-1 px-2.5 min-h-[2rem]">
                              Ticket
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-4">
          {(payments ?? []).length === 0 ? (
            <EmptyState icon={CreditCard} title="No payment submissions" description="Approved paid registrations appear in My Registrations with a Submit UPI Proof action." />
          ) : (
            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr><th>Registration</th><th>Event</th><th>UTR / Reference</th><th>Amount</th><th>Status</th><th>Remarks</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {(payments ?? []).map((p) => {
                    const matchedReg = (registrations ?? []).find((r) => r._id === p.registrationId);
                    const canResubmit =
                      (p.status === 'rejected' || p.status === 'resubmission_requested') &&
                      matchedReg &&
                      matchedReg.paymentStatus !== 'verified' &&
                      matchedReg.status !== 'cancelled' &&
                      matchedReg.status !== 'rejected';
                    return (
                      <tr key={p._id}>
                        <td className="font-mono text-xs font-semibold">{p.registrationCode}</td>
                        <td>{p.eventTitle}</td>
                        <td className="font-mono text-xs">{p.utrReference}</td>
                        <td className="font-semibold">{formatCurrencyINR(p.reportedAmountInr)}</td>
                        <td><StatusBadge status={p.status} /></td>
                        <td className="text-xs text-[#747895]">{p.verificationRemarks || 'Awaiting manual verification'}</td>
                        <td>
                          {canResubmit ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayReg(matchedReg);
                                setPayForm({
                                  payerName: me.fullName,
                                  utrReference: '',
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                  reportedAmountInr: matchedReg.feeSnapshotInr,
                                  studentRemarks: '',
                                });
                              }}
                              className="hc-btn-primary text-xs py-1 px-2.5 min-h-[1.75rem]"
                            >
                              Resubmit
                            </button>
                          ) : (
                            <span className="text-xs text-[#747895]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'tickets' && (
        <div className="space-y-5">
          <Tabs
            items={[
              { id: 'tickets', label: 'My Digital Tickets', count: (tickets ?? []).length },
              { id: 'attendance', label: 'Attendance History', count: (attendanceHistory ?? []).length },
            ]}
            activeId={ticketSubTab}
            onChange={(id) => setTicketSubTab(id as any)}
          />

          {ticketSubTab === 'tickets' ? (
            (tickets ?? []).length === 0 ? (
              <EmptyState icon={Ticket} title="No tickets issued yet" description="Tickets are generated idempotently after an approved free registration or manually verified paid registration." />
            ) : (
              <div className="grid gap-6 lg:grid-cols-2">
                {(tickets ?? []).map((t) => (
                  <div key={t._id} className="hc-card print-only-ticket overflow-hidden">
                    {(t.eventBannerUrl) && (
                      <div className="aspect-[16/5] w-full overflow-hidden bg-[#17145C]">
                        <img
                          src={t.eventBannerUrl}
                          alt={t.eventTitle}
                          loading="eager"
                          decoding="async"
                          onError={(e) => {
                            (e.currentTarget.parentElement as HTMLElement | null)?.classList.add('hidden');
                          }}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="hc-hero-gradient p-5 text-white flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">{t.organizationName || 'HUVVAN CONNECT'} • Digital Entry Pass</p>
                        <h3 className="mt-1 font-display text-lg font-bold">{t.eventTitle}</h3>
                        <p className="font-mono text-xs text-indigo-100 mt-0.5">{t.ticketCode}</p>
                      </div>
                      <StatusBadge status={t.status} />
                    </div>
                    <div className="p-5 flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                      <div className="shrink-0 text-center">
                        {t.status === 'issued' && t.token ? (
                          <>
                            <QrCodeDisplay
                              value={t.token}
                              size={156}
                              label={`QR Entry Ticket ${t.ticketCode}`}
                              onDataUrl={(url) =>
                                setQrUrls((prev) => (prev[t._id] === url ? prev : { ...prev, [t._id]: url }))
                              }
                            />
                            <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#747895]">
                              Entry Verification QR
                            </p>
                          </>
                        ) : (
                          <div className="h-[156px] w-[156px] rounded-xl border border-red-200 bg-red-50 flex items-center justify-center p-3 text-center text-xs font-semibold text-red-700">
                            {t.status === 'revoked' ? 'Ticket Revoked' : 'Unavailable'}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 text-xs space-y-1.5 w-full">
                        <p><strong>Student Name:</strong> {t.studentName}</p>
                        <p><strong>Student ID:</strong> <span className="font-mono">@{t.studentId || me.username}</span></p>
                        <p><strong>Registration ID:</strong> <span className="font-mono">{t.registrationCode || '—'}</span></p>
                        <p><strong>Event Date:</strong> {formatDateOnlyDDMMYYYY(t.eventStartDate || timestampToIstDateOnly(t.eventStartAt))}{t.eventEndDate && t.eventEndDate !== t.eventStartDate ? ` – ${formatDateOnlyDDMMYYYY(t.eventEndDate)}` : ''}</p>
                        <p><strong>Venue:</strong> {t.eventVenue}</p>
                        <p><strong>Entry Fee:</strong> {!t.entryFeeInr ? 'Free' : formatCurrencyINR(t.entryFeeInr)}</p>
                        <p><strong>Payment Status:</strong> <StatusBadge status={t.paymentStatus} /></p>
                        {t.revokedReason && <p className="text-red-700 font-semibold">Reason: {t.revokedReason}</p>}
                        {t.checkedInAt && (
                          <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-emerald-800 font-semibold">
                            Checked In: {formatDateTime(t.checkedInAt)}
                          </p>
                        )}
                        {t.status === 'issued' && t.token && (
                          <div className="pt-2 flex flex-wrap gap-2 no-print">
                            <button
                              type="button"
                              onClick={async () => {
                                const qrSrc = qrUrls[t._id];
                                if (!qrSrc) {
                                  setToast({ type: 'error', text: 'QR code is still rendering. Try again in a moment.' });
                                  return;
                                }
                                try {
                                  await downloadTicketPdf({ ...t, qrDataUrl: qrSrc });
                                  setToast({ type: 'success', text: `Downloaded ${t.ticketCode}.pdf` });
                                } catch (err: any) {
                                  setToast({ type: 'error', text: err?.message ?? 'PDF generation failed.' });
                                }
                              }}
                              className="hc-btn-primary text-xs py-1.5 px-3 min-h-[2rem]"
                            >
                              <Download className="h-3.5 w-3.5" /> Download PDF
                            </button>
                            <button type="button" onClick={() => downloadTicketPng(t)} className="hc-btn-secondary text-xs py-1.5 px-3 min-h-[2rem]">
                              PNG
                            </button>
                            <button type="button" onClick={() => window.print()} className="hc-btn-secondary text-xs py-1.5 px-3 min-h-[2rem]">
                              <Printer className="h-3.5 w-3.5" /> Print
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (attendanceHistory ?? []).length === 0 ? (
            <EmptyState icon={ClipboardCheck} title="No attendance records yet" description="Attendance appears here only after an authorized Host scans your ticket or an Admin applies a logged correction." />
          ) : (
            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr><th>Event</th><th>Event Date</th><th>Ticket ID</th><th>Status</th><th>Checked In At</th></tr>
                </thead>
                <tbody>
                  {(attendanceHistory ?? []).map((rec) => (
                    <tr key={rec._id}>
                      <td className="font-semibold text-[#171936]">{rec.eventTitle}</td>
                      <td className="text-xs text-[#747895]">{formatDate(rec.eventStartAt)}</td>
                      <td className="font-mono text-xs font-semibold">{rec.ticketCode}</td>
                      <td><StatusBadge status="checked_in" /></td>
                      <td className="text-xs text-[#747895]">{formatDateTime(rec.checkedInAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#747895]">{unreadCount} unread notification(s)</p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const res = await markAllRead({ sessionToken });
                  setToast({ type: 'success', text: `Marked ${res.updated} notification(s) as read.` });
                }}
                className="hc-btn-secondary text-xs py-1.5 px-3 min-h-[2rem]"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
              </button>
            )}
          </div>
          {(notifications ?? []).length === 0 ? (
            <EmptyState icon={Bell} title="You're all caught up" description="Updates about approvals, payments, tickets, and attendance will appear here." />
          ) : (
            (notifications ?? []).map((n) => (
              <div key={n._id} className={`hc-card p-4 flex items-start justify-between gap-4 ${n.read ? 'opacity-75' : 'border-l-4 border-l-[#7047F5]'}`}>
                <div>
                  <p className="font-semibold text-sm text-[#171936]">{n.title}</p>
                  <p className="text-xs text-[#747895] mt-1">{n.message}</p>
                  <p className="text-[11px] text-[#9CA0B8] mt-1.5">{formatDateTime(n.createdAt)}</p>
                </div>
                {!n.read && (
                  <button type="button" onClick={() => markRead({ sessionToken, notificationId: n._id })} className="hc-btn-secondary text-xs py-1 px-2.5 min-h-[2rem] shrink-0">
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <div className="space-y-6">
          <ClerkEmailLinkCard sessionToken={sessionToken} />
          <ProfileEditor
            me={me}
            onSave={(data) => updateProfile({ sessionToken, ...data })}
            onSaved={() => setToast({ type: 'success', text: 'Profile updated.' })}
            onError={(msg) => setToast({ type: 'error', text: msg })}
          />
        </div>
      )}

      {/* Event Details & Dynamic Registration Dialog */}
      <Dialog
        open={Boolean(selectedEvent)}
        onClose={() => { setSelectedEvent(null); setAnswers({}); }}
        title={selectedEvent?.title ?? ''}
        subtitle={selectedEvent ? `${selectedEvent.eventCode} • ${selectedEvent.feeInr === 0 ? 'Free' : formatCurrencyINR(selectedEvent.feeInr)}` : ''}
      >
        {selectedEvent && (() => {
          const already = registeredEventIds.has(selectedEvent._id);
          const full = selectedEvent.registeredCount >= selectedEvent.capacity;
          const canRegister = !already && !full && selectedEvent.status === 'published' && Date.now() <= selectedEvent.registrationCloseAt && Date.now() >= selectedEvent.registrationOpenAt;

          return (
            <form onSubmit={handleRegister} className="space-y-4">
              {(selectedEvent.resolvedBannerUrl || selectedEvent.bannerUrl) && (
                <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#E8E8F5] bg-[#17145C]/5">
                  <img
                    src={selectedEvent.resolvedBannerUrl ?? selectedEvent.bannerUrl}
                    alt={selectedEvent.title}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={selectedEvent.status} label={selectedEvent.category} tone="violet" />
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F7FF] border border-[#E8E8F5] px-2.5 py-0.5 text-[#747895]">
                  <Clock className="h-3 w-3 text-[#7047F5]" /> {deadlineLabel(selectedEvent.registrationCloseAt)}
                </span>
              </div>
              <p className="text-sm text-[#747895]">{selectedEvent.description}</p>
              <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] p-3.5 text-xs space-y-1.5">
                <p><strong>Event Dates:</strong> {formatDateOnlyDDMMYYYY(selectedEvent.startDate || timestampToIstDateOnly(selectedEvent.startAt))}{(selectedEvent.endDate && selectedEvent.endDate !== selectedEvent.startDate) ? ` – ${formatDateOnlyDDMMYYYY(selectedEvent.endDate)}` : ''}</p>
                <p><strong>Registration Dates:</strong> {formatDateOnlyDDMMYYYY(selectedEvent.registrationOpenDate || timestampToIstDateOnly(selectedEvent.registrationOpenAt))} – {formatDateOnlyDDMMYYYY(selectedEvent.registrationCloseDate || timestampToIstDateOnly(selectedEvent.registrationCloseAt))}</p>
                <p><strong>Venue / Mode:</strong> {selectedEvent.venue} ({selectedEvent.mode.replace('_', ' ')})</p>
                <p><strong>Available Seats:</strong> {Math.max(0, selectedEvent.capacity - selectedEvent.registeredCount)} / {selectedEvent.capacity}</p>
                <p><strong>Eligibility:</strong> {selectedEvent.eligibility}</p>
                <p><strong>Rules:</strong> {selectedEvent.rules}</p>
                {selectedEvent.prizes && <p><strong>Prizes:</strong> {selectedEvent.prizes}</p>}
                <p><strong>Certificate:</strong> {selectedEvent.certificateAvailable ? 'Available upon completion' : 'Not configured'}</p>
              </div>

              {already ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" /> You are already registered for this event. Check My Registrations for status.
                </div>
              ) : canRegister ? (
                <>
                  {(eventWithForm?.form?.fields ?? []).map((field: any) => (
                    <div key={field.id}>
                      <label className="hc-label">{field.label}{field.required && <span className="text-red-500"> *</span>}</label>
                      {field.type === 'dropdown' ? (
                        <select
                          required={field.required}
                          className="hc-input"
                          value={answers[field.id] ?? ''}
                          onChange={(e) => setAnswers({ ...answers, [field.id]: e.target.value })}
                        >
                          <option value="">Select…</option>
                          {(field.options ?? []).map((opt: string) => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      ) : field.type === 'radio' ? (
                        <div className="flex flex-wrap gap-3 pt-1">
                          {(field.options ?? []).map((opt: string) => (
                            <label key={opt} className="inline-flex items-center gap-1.5 text-xs text-[#171936] cursor-pointer">
                              <input
                                type="radio"
                                name={field.id}
                                required={field.required}
                                value={opt}
                                checked={answers[field.id] === opt}
                                onChange={() => setAnswers({ ...answers, [field.id]: opt })}
                              />
                              {opt}
                            </label>
                          ))}
                        </div>
                      ) : field.type === 'checkbox' ? (
                        <label className="inline-flex items-center gap-2 text-xs text-[#171936] cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            required={field.required}
                            checked={Boolean(answers[field.id])}
                            onChange={(e) => setAnswers({ ...answers, [field.id]: e.target.checked })}
                          />
                          <span>{field.placeholder || 'Yes, I confirm'}</span>
                        </label>
                      ) : (
                        <input
                          required={field.required}
                          className="hc-input"
                          placeholder={field.placeholder ?? ''}
                          value={answers[field.id] ?? ''}
                          onChange={(e) => setAnswers({ ...answers, [field.id]: e.target.value })}
                        />
                      )}
                    </div>
                  ))}
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setSelectedEvent(null)} className="hc-btn-secondary">Cancel</button>
                    <button type="submit" disabled={regSubmitting} className="hc-btn-primary">
                      {regSubmitting ? 'Submitting…' : 'Confirm Registration'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
                  Registration is currently unavailable ({full ? 'Event Full' : 'Closed / Not Open'}).
                </div>
              )}
            </form>
          );
        })()}
      </Dialog>

      {/* Registration Details Dialog */}
      <Dialog open={Boolean(viewReg)} onClose={() => setViewReg(null)} title={viewReg?.registrationCode ?? ''} subtitle={viewReg?.event?.title ?? ''}>
        {viewReg && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={viewReg.status} />
              <StatusBadge status={viewReg.paymentStatus} />
            </div>
            <p><strong>Submitted:</strong> {formatDateTime(viewReg.createdAt)}</p>
            <p><strong>Form Version:</strong> v{viewReg.formVersion}</p>
            {viewReg.adminRemarks && (
              <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] p-3">
                <strong>Admin Remarks / Reason:</strong> {viewReg.adminRemarks}
              </div>
            )}
            <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] p-3">
              <strong>Submitted Form Answers:</strong>
              <pre className="mt-1.5 whitespace-pre-wrap text-[11px] text-[#747895]">{viewReg.answersJson}</pre>
            </div>
          </div>
        )}
      </Dialog>

      {/* Manual UPI Payment Proof Dialog */}
      <Dialog
        open={Boolean(payReg)}
        onClose={() => { setPayReg(null); setProofFile(null); setProofPreview(''); }}
        title="Submit Manual UPI Payment Proof"
        subtitle="Proofs are manually verified against bank/UPI statements. Never automatically confirmed."
      >
        {payReg && (
          <form onSubmit={handlePaymentSubmit} className="space-y-4">
            <div className="rounded-xl border border-[#D8CEFF] bg-[#EDE8FF]/50 p-4 text-xs space-y-1.5">
              <p><strong>Approved Fee:</strong> {formatCurrencyINR(payReg.feeSnapshotInr)}</p>
              <p><strong>UPI ID:</strong> {paymentConfig?.upiId ?? 'Not configured by admin yet'}</p>
              <p><strong>Payee Name:</strong> {paymentConfig?.payeeName ?? '—'}</p>
              {paymentConfig?.qrUrl && (
                <img src={paymentConfig.qrUrl} alt="Configured UPI Payment QR" className="mt-2 h-36 w-36 rounded-xl border border-[#D8CEFF] bg-white p-1" />
              )}
              <p className="text-[#5B33E0]">{paymentConfig?.instructions ?? 'Wait for admin to configure the official UPI account before transferring.'}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="hc-label">Payer Name</label>
                <input required className="hc-input" value={payForm.payerName} onChange={(e) => setPayForm({ ...payForm, payerName: e.target.value })} />
              </div>
              <div>
                <label className="hc-label">UTR / UPI Reference Number</label>
                <input required className="hc-input font-mono uppercase" value={payForm.utrReference} onChange={(e) => setPayForm({ ...payForm, utrReference: e.target.value })} placeholder="412345678901" />
              </div>
              <div>
                <label className="hc-label">Payment Date</label>
                <input required type="date" className="hc-input" value={payForm.paymentDate} onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })} />
              </div>
              <div>
                <label className="hc-label">Reported Amount (INR)</label>
                <input required type="number" className="hc-input" value={payForm.reportedAmountInr} onChange={(e) => setPayForm({ ...payForm, reportedAmountInr: Number(e.target.value) })} />
              </div>
            </div>
            <div>
              <label className="hc-label flex items-center gap-1.5"><Upload className="h-3.5 w-3.5" /> Payment Screenshot (PNG, JPG, or JPEG, max 5 MB)</label>
              <input type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)} className="hc-input text-xs" />
              {proofPreview && <img src={proofPreview} alt="Payment proof preview" className="mt-2 max-h-40 rounded-xl border border-[#E8E8F5]" />}
            </div>
            <div>
              <label className="hc-label">Remarks (Optional)</label>
              <input className="hc-input" value={payForm.studentRemarks} onChange={(e) => setPayForm({ ...payForm, studentRemarks: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayReg(null)} className="hc-btn-secondary">Cancel</button>
              <button type="submit" disabled={paySubmitting} className="hc-btn-primary">
                {paySubmitting ? 'Uploading…' : 'Submit for Verification'}
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </AppShell>
  );
};

const ProfileEditor: React.FC<{
  me: any;
  onSave: (data: any) => Promise<any>;
  onSaved: () => void;
  onError: (msg: string) => void;
}> = ({ me, onSave, onSaved, onError }) => {
  const [form, setForm] = useState({
    fullName: me.fullName ?? '',
    phone: me.phone ?? '',
    institution: me.institution ?? '',
    department: me.department ?? '',
    academicYear: me.academicYear ?? '',
  });
  const [saving, setSaving] = useState(false);

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="hc-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display font-bold text-[#171936]">{me.fullName}</p>
          <p className="text-xs text-[#747895]">@{me.username} • {me.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={me.emailVerified ? 'verified' : 'pending'} label={me.emailVerified ? 'Email Verified' : 'Email Pending'} />
          <StatusBadge status={me.phoneVerified ? 'verified' : 'pending'} label={me.phoneVerified ? 'Mobile Verified' : 'Mobile Pending'} />
        </div>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await onSave(form);
            onSaved();
          } catch (err: any) {
            onError(err?.message ?? 'Failed to update profile.');
          } finally {
            setSaving(false);
          }
        }}
        className="hc-card p-6 space-y-4"
      >
        <h2 className="font-display text-lg font-bold text-[#171936]">Edit Profile Details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="hc-label">Full Name</label>
            <input required className="hc-input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <label className="hc-label">Mobile Number</label>
            <input className="hc-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="hc-label">Institution</label>
            <input className="hc-input" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} />
          </div>
          <div>
            <label className="hc-label">Department</label>
            <input className="hc-input" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          </div>
          <div>
            <label className="hc-label">Academic Year</label>
            <select className="hc-input" value={form.academicYear} onChange={(e) => setForm({ ...form, academicYear: e.target.value })}>
              <option>1st Year</option>
              <option>2nd Year</option>
              <option>3rd Year</option>
              <option>4th Year</option>
              <option>Postgraduate</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E8E8F5]">
          <button type="submit" disabled={saving} className="hc-btn-primary">
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
          <a href="/login.html?mode=reset" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7047F5] hover:underline">
            <KeyRound className="h-3.5 w-3.5" /> Reset Password
          </a>
        </div>
      </form>
      <div className="flex items-center gap-2 text-xs text-[#747895]">
        <ShieldCheck className="h-4 w-4 text-[#7047F5]" />
        Role, verification status, payment records, and attendance cannot be edited from Student Profile.
      </div>
    </div>
  );
};
