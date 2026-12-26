import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import {
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  LayoutDashboard,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Ticket,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Id } from '../../../backend/convex/_generated/dataModel';
import { getSessionToken, setSessionToken } from '../lib/session';
import { downloadCsv, formatCurrencyINR, formatDate, formatDateOnlyDDMMYYYY, formatDateTime, timestampToIstDateOnly } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { BarChartCard } from '../components/Charts';
import { Dialog } from '../components/Dialog';
import { ConfirmDialog, type ConfirmField } from '../components/ConfirmDialog';
import { EventBannerUpload, type UploadedBannerState } from '../components/EventBannerUpload';
import { PaymentQrUpload, type UploadedPaymentQrState } from '../components/PaymentQrUpload';
import { DateOnlyField } from '../components/DateOnlyField';
import { ProgramScheduleSection } from '../components/ProgramScheduleSection';
import { AccountRequestsSection } from '../components/AccountRequestsSection';
import { ClerkEmailLinkCard } from '../components/ClerkEmailLinkCard';
import { Toast, type ToastMessage } from '../components/Toast';
import { EmptyState } from '../components/EmptyState';

export const AdminDashboard: React.FC = () => {
  const sessionToken = getSessionToken() ?? '';
  const me = useQuery(api.auth.me, { sessionToken });
  const metrics = useQuery(api.operations.getAdminDashboardMetrics, sessionToken ? { sessionToken } : 'skip') as any;
  const events = useQuery(api.events.listAllEventsAdmin, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const registrations = useQuery(api.registrations.listAllRegistrationsAdmin, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const payments = useQuery(api.payments.listPaymentsAdmin, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const refunds = useQuery(api.payments.listRefundsAdmin, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const tickets = useQuery(api.tickets.listTicketsAdmin, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const students = useQuery(api.operations.listUsersByRole, sessionToken ? { sessionToken, role: 'student' } : 'skip') as any[] | undefined;
  const hosts = useQuery(api.operations.listUsersByRole, sessionToken ? { sessionToken, role: 'host' } : 'skip') as any[] | undefined;
  const auditLogs = useQuery(api.operations.listAuditLogs, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const sheetsData = useQuery(api.operations.getSheetsIntegration, sessionToken ? { sessionToken } : 'skip') as any;
  const cmsData = useQuery(api.cms.getCmsEditorData, sessionToken ? { sessionToken } : 'skip') as any;

  const logoutMutation = useMutation(api.auth.logout);
  const createEvent = useMutation(api.events.createEvent);
  const updateEvent = useMutation(api.events.updateEvent);
  const updateEventStatus = useMutation(api.events.updateEventStatus);
  const discardUnusedBanner = useMutation(api.events.discardUnusedBanner);
  const deleteEvent = useMutation(api.events.deleteEvent);
  const restoreDeletedEvent = useMutation(api.events.restoreDeletedEvent);
  const duplicateEvent = useMutation(api.events.duplicateEventDraft);
  const assignHost = useMutation(api.events.assignHostToEvent);
  const reviewReg = useMutation(api.registrations.reviewRegistration);
  const bulkApprove = useMutation(api.registrations.bulkApproveRegistrations);
  const verifyPayment = useMutation(api.payments.verifyPayment);
  const savePaymentConfig = useMutation(api.payments.savePaymentConfig);
  const recordRefund = useMutation(api.payments.recordRefund);
  const revokeTicket = useMutation(api.tickets.revokeTicket);
  const reissueTicket = useMutation(api.tickets.reissueTicket);
  const saveTicketSettings = useMutation(api.tickets.saveTicketSettings);
  const correctAttendance = useMutation(api.attendance.adminCorrectAttendance);
  const createStaff = useMutation(api.operations.createStaffAccount);
  const resetUserPassword = useMutation(api.nameAuth.adminResetPassword);
  const toggleSuspend = useMutation(api.operations.toggleUserSuspension);
  const revokeUserSessions = useMutation(api.auth.revokeUserSessions);
  const sendAnnouncement = useMutation(api.operations.sendAnnouncement);
  const saveSheetsConfig = useMutation(api.operations.saveSheetsConfig);
  const queueSheetsSync = useMutation(api.operations.queueSheetsSync);
  const saveCmsDraft = useMutation(api.cms.saveSettingsDraft);
  const publishCms = useMutation(api.cms.publishSettings);
  const saveRegistrationForm = useMutation(api.events.saveRegistrationForm);

  const [tab, setTab] = useState('dashboard');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [dialogState, setDialogState] = useState<{
    open: boolean;
    title: string;
    description?: string;
    confirmLabel: string;
    tone?: 'primary' | 'danger';
    fields: ConfirmField[];
    onConfirm: (values: Record<string, string>) => Promise<void>;
  }>({ open: false, title: '', confirmLabel: 'Confirm', fields: [], onConfirm: async () => {} });
  const [formEventId, setFormEventId] = useState<string>('');
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<any>(null);
  const [viewingEvent, setViewingEvent] = useState<any>(null);
  const [eventSearch, setEventSearch] = useState('');
  const [eventCatFilter, setEventCatFilter] = useState('All');
  const [eventStatusFilter, setEventStatusFilter] = useState('all');
  const [eventDateFilter, setEventDateFilter] = useState<'all' | 'upcoming' | 'ongoing' | 'completed' | 'past' | 'deleted'>('all');
  const [eventSort, setEventSort] = useState<'newest' | 'oldest' | 'upcoming' | 'title' | 'deadline'>('newest');
  const [adminForm, setAdminForm] = useState({ fullName: '', email: '', username: '', password: '' });
  const [ticketBrand, setTicketBrand] = useState({ brandHeader: 'HUVVAN CONNECT • Digital Entry Pass', entryInstructions: 'Present this QR code at the check-in desk. Valid for one-time entry only.', supportEmail: 'support@huvvanconnect.example' });
  const [createPublishNow, setCreatePublishNow] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createBannerUploading, setCreateBannerUploading] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editBannerUploading, setEditBannerUploading] = useState(false);
  const [newEventBanner, setNewEventBanner] = useState<UploadedBannerState | null>(null);
  const [editEventBanner, setEditEventBanner] = useState<UploadedBannerState | null>(null);
  const [editClearBanner, setEditClearBanner] = useState(false);
  const [newEventPayQr, setNewEventPayQr] = useState<UploadedPaymentQrState | null>(null);
  const [editEventPayQr, setEditEventPayQr] = useState<UploadedPaymentQrState | null>(null);
  const [createPayQrBusy, setCreatePayQrBusy] = useState(false);
  const [editPayQrBusy, setEditPayQrBusy] = useState(false);
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [previewProofPayment, setPreviewProofPayment] = useState<any>(null);
  const [newEvent, setNewEvent] = useState({
    title: '',
    category: 'Hackathon' as 'Hackathon' | 'Workshop' | 'Competition' | 'Summit' | 'Innovation',
    description: '',
    startDate: timestampToIstDateOnly(Date.now() + 7 * 86400000),
    endDate: timestampToIstDateOnly(Date.now() + 8 * 86400000),
    mode: 'hybrid' as 'in_person' | 'online' | 'hybrid',
    venue: 'Innovation Arena',
    registrationOpenDate: timestampToIstDateOnly(Date.now()),
    registrationCloseDate: timestampToIstDateOnly(Date.now() + 6 * 86400000),
    registrationType: 'free' as 'free' | 'paid',
    feeInr: 0,
    payeeName: 'HUVVAN CONNECT',
    upiId: '',
    paymentInstructions: 'Scan the QR code with any UPI app, then upload your payment screenshot and UTR number.',
    capacity: 100,
    assignedHostId: '',
    eligibility: 'Open to all verified students.',
    rules: 'Original work only.',
    prizes: '',
    certificateAvailable: true,
  });
  const [selectedRegIds, setSelectedRegIds] = useState<Id<'registrations'>[]>([]);
  const [upiForm, setUpiForm] = useState({ upiId: '', payeeName: 'HUVVAN CONNECT', instructions: 'Include your registration ID in payment remarks.', enabled: true });
  const [hostForm, setHostForm] = useState({ fullName: '', email: '', username: '', password: '' });
  const [announcement, setAnnouncement] = useState({ title: '', message: '', targetAudience: 'active_students' as const });
  const [sheetsForm, setSheetsForm] = useState({ spreadsheetId: '', enabled: true, autoSync: false });

  const runAction = async (fn: () => Promise<any>, okText: string) => {
    try {
      await fn();
      setToast({ type: 'success', text: okText });
    } catch (err: any) {
      setToast({ type: 'error', text: err?.message ?? 'Operation failed.' });
    }
  };

  if (!sessionToken || me === null) {
    return (
      <div className="min-h-screen bg-[#F7F7FF] flex items-center justify-center p-6">
        <div className="hc-card p-8 max-w-md w-full text-center">
          <h1 className="font-display text-xl font-bold text-[#171936]">Admin Session Required</h1>
          <a href="/login.html" className="mt-5 hc-btn-primary">Sign In</a>
        </div>
      </div>
    );
  }
  if (!me) {
    return <div className="min-h-screen bg-[#F7F7FF] flex items-center justify-center text-sm text-[#747895]">Loading Admin Console…</div>;
  }
  if (me.role !== 'admin') {
    window.location.href = me.role === 'host' ? '/host.html' : '/student.html';
    return null;
  }

  const handleLogout = async () => {
    await logoutMutation({ sessionToken });
    setSessionToken(null);
    window.location.href = '/login.html';
  };

  return (
    <AppShell
      title="Admin Console"
      subtitle="Authorized event, finance, ticketing & operations control"
      role={me.role}
      userName={me.fullName}
      userEmail={me.email}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={handleLogout}
      navItems={[
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'cms', label: 'Website & Branding', icon: Globe },
        { id: 'events', label: 'Events', icon: Calendar, badge: (events ?? []).length },
        { id: 'forms', label: 'Registration Forms', icon: ListChecks },
        { id: 'students', label: 'Students', icon: Users },
        { id: 'registrations', label: 'Registrations', icon: ClipboardList, badge: metrics?.pendingApprovals },
        { id: 'payments', label: 'Payment Verification', icon: CreditCard, badge: metrics?.awaitingPayments },
        { id: 'refunds', label: 'Refunds', icon: RotateCcw },
        { id: 'tickets', label: 'Tickets & Attendance', icon: Ticket },
        { id: 'hosts', label: 'Hosts', icon: UserCog },
        { id: 'sheets', label: 'Google Sheets', icon: FileSpreadsheet },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'reports', label: 'Reports', icon: BarChart3 },
        { id: 'audit', label: 'Audit Logs', icon: History },
        { id: 'settings', label: 'Settings', icon: Settings },
      ]}
    >
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total Events" value={metrics?.totalEvents ?? 0} icon={Calendar} accent="indigo" />
            <StatCard label="Total Students" value={metrics?.totalStudents ?? 0} icon={Users} accent="blue" />
            <StatCard label="Total Registrations" value={metrics?.totalRegistrations ?? 0} icon={FileText} accent="violet" />
            <StatCard label="Pending Approvals" value={metrics?.pendingApprovals ?? 0} icon={ClipboardList} accent="amber" />
            <StatCard label="Awaiting Payment" value={metrics?.awaitingPayments ?? 0} icon={CreditCard} accent="amber" />
            <StatCard label="Net Verified Revenue" value={formatCurrencyINR(metrics?.netRevenue ?? 0)} hint={`Gross ${formatCurrencyINR(metrics?.verifiedGross ?? 0)}`} icon={CheckCircle2} accent="emerald" />
            <StatCard label="Completed Refunds" value={formatCurrencyINR(metrics?.completedRefunds ?? 0)} icon={RotateCcw} accent="rose" />
            <StatCard label="Attendance Rate" value={`${metrics?.attendanceRate ?? 0}%`} hint={`${metrics?.checkedInCount ?? 0} / ${metrics?.issuedTickets ?? 0} tickets`} icon={Ticket} accent="violet" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <BarChartCard
              title="Event Registration Performance"
              subtitle="Live counts derived from Convex registrations"
              data={metrics?.eventPerformance ?? []}
              primaryLabel="registrations"
            />
            <div className="hc-card p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#171936]">Quick Actions</h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button type="button" onClick={() => setEventModalOpen(true)} className="hc-btn-primary text-xs justify-start"><Plus className="h-4 w-4" /> Create Event</button>
                <button type="button" onClick={() => setTab('registrations')} className="hc-btn-secondary text-xs justify-start"><ClipboardList className="h-4 w-4" /> Review Approvals ({metrics?.pendingApprovals ?? 0})</button>
                <button type="button" onClick={() => setTab('payments')} className="hc-btn-secondary text-xs justify-start"><CreditCard className="h-4 w-4" /> Verify Payments ({metrics?.awaitingPayments ?? 0})</button>
                <button type="button" onClick={() => setTab('sheets')} className="hc-btn-secondary text-xs justify-start"><FileSpreadsheet className="h-4 w-4" /> Google Sheets Sync</button>
              </div>
              <div className="pt-3 border-t border-[#E8E8F5] text-xs text-[#747895]">
                Net Revenue = Verified Gross Payments minus Completed Refunds. Unverified UPI submissions are never counted as revenue.
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="hc-card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-[#171936]">Pending Approvals Queue</h3>
                <button type="button" onClick={() => setTab('registrations')} className="text-xs font-semibold text-[#7047F5] hover:underline cursor-pointer">View All</button>
              </div>
              {(registrations ?? []).filter((r) => r.status === 'pending').length === 0 ? (
                <p className="text-xs text-[#747895]">No pending approvals.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {(registrations ?? []).filter((r) => r.status === 'pending').slice(0, 5).map((r) => (
                    <li key={r._id} className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F7FF] px-3 py-2">
                      <span className="truncate font-medium">{r.studentName} — {r.eventTitle}</span>
                      <span className="font-mono text-[#7047F5] shrink-0">{r.registrationCode}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="hc-card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-[#171936]">Payment Verification Queue</h3>
                <button type="button" onClick={() => setTab('payments')} className="text-xs font-semibold text-[#7047F5] hover:underline cursor-pointer">View All</button>
              </div>
              {(payments ?? []).filter((p) => p.status === 'under_review').length === 0 ? (
                <p className="text-xs text-[#747895]">No payment proofs awaiting review.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {(payments ?? []).filter((p) => p.status === 'under_review').slice(0, 5).map((p) => (
                    <li key={p._id} className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F7FF] px-3 py-2">
                      <span className="truncate font-medium">{p.studentName} — {p.utrReference}</span>
                      <span className="font-semibold text-[#171936] shrink-0">{formatCurrencyINR(p.reportedAmountInr)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="hc-card p-5">
            <h3 className="font-display text-base font-bold text-[#171936] mb-3">Recent Activity</h3>
            {(metrics?.recentActivity ?? []).length === 0 ? (
              <p className="text-xs text-[#747895]">No recent audit activity recorded yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {(metrics?.recentActivity ?? []).map((item: any) => (
                  <li key={item._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F7FF] px-3 py-2">
                    <span className="font-mono font-semibold text-[#17145C]">{item.action}</span>
                    <span className="text-[#747895] flex-1 truncate">{item.details}</span>
                    <span className="text-[#9CA0B8] shrink-0">{formatDateTime(item.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'cms' && (
        <div className="hc-card p-6 max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#171936]">Website &amp; Branding CMS</h2>
              <p className="text-xs text-[#747895]">Unpublished drafts never appear on the public website until explicitly published.</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => runAction(() => publishCms({ sessionToken }), 'Website branding published live.')}
                className="hc-btn-primary text-xs"
              >
                Publish Live
              </button>
            </div>
          </div>
          {cmsData?.draft && (
            <CmsDraftForm
              initial={cmsData.draft}
              onSave={(vals) => runAction(() => saveCmsDraft({ sessionToken, ...vals }), 'Draft saved. Click Publish Live when ready.')}
            />
          )}
        </div>
      )}

      {tab === 'events' && (() => {
        const now = Date.now();
        const filteredEvents = (events ?? [])
          .filter((e) => {
            if (eventDateFilter === 'deleted') return Boolean(e.deletedAt);
            if (e.deletedAt) return false;
            if (eventCatFilter !== 'All' && e.category !== eventCatFilter) return false;
            if (eventStatusFilter !== 'all' && e.status !== eventStatusFilter) return false;
            if (eventDateFilter === 'upcoming' && e.startAt <= now) return false;
            if (eventDateFilter === 'ongoing' && !(e.startAt <= now && e.endAt >= now)) return false;
            if (eventDateFilter === 'completed' && e.status !== 'completed') return false;
            if (eventDateFilter === 'past' && e.endAt >= now) return false;
            if (eventSearch.trim()) {
              const q = eventSearch.toLowerCase();
              return e.title.toLowerCase().includes(q) || e.eventCode.toLowerCase().includes(q) || e.venue.toLowerCase().includes(q);
            }
            return true;
          })
          .sort((a, b) => {
            if (eventSort === 'oldest') return a.createdAt - b.createdAt;
            if (eventSort === 'upcoming') return a.startAt - b.startAt;
            if (eventSort === 'title') return a.title.localeCompare(b.title);
            if (eventSort === 'deadline') return a.registrationCloseAt - b.registrationCloseAt;
            return b.createdAt - a.createdAt;
          });

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#171936]">Event Management</h2>
                <p className="text-xs text-[#747895]">All event times displayed in Asia/Kolkata (IST).</p>
              </div>
              <button type="button" onClick={() => setEventModalOpen(true)} className="hc-btn-primary text-xs">
                <Plus className="h-4 w-4" /> Add Event
              </button>
            </div>

            <div className="hc-card p-4 flex flex-wrap gap-2.5 items-center">
              <input
                className="hc-input flex-1 min-w-[200px] max-w-xs text-xs py-2"
                placeholder="Search event name or code…"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
              />
              <select className="hc-input w-auto text-xs py-2" value={eventCatFilter} onChange={(e) => setEventCatFilter(e.target.value)} aria-label="Filter category">
                <option value="All">All Categories</option>
                <option value="Hackathon">Hackathon</option>
                <option value="Workshop">Workshop</option>
                <option value="Competition">Competition</option>
                <option value="Summit">Summit</option>
                <option value="Innovation">Innovation</option>
              </select>
              <select className="hc-input w-auto text-xs py-2" value={eventStatusFilter} onChange={(e) => setEventStatusFilter(e.target.value)} aria-label="Filter status">
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="registration_closed">Registration Closed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="archived">Archived</option>
              </select>
              <select className="hc-input w-auto text-xs py-2" value={eventDateFilter} onChange={(e) => setEventDateFilter(e.target.value as any)} aria-label="Date filter">
                <option value="all">Active Events</option>
                <option value="upcoming">Upcoming</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="past">Past</option>
                <option value="deleted">Deleted Events (Trash)</option>
              </select>
              <select className="hc-input w-auto text-xs py-2" value={eventSort} onChange={(e) => setEventSort(e.target.value as any)} aria-label="Sort events">
                <option value="newest">Sort: Newest</option>
                <option value="oldest">Sort: Oldest</option>
                <option value="upcoming">Sort: Event Date</option>
                <option value="deadline">Sort: Reg Deadline</option>
                <option value="title">Sort: Name</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setEventSearch('');
                  setEventCatFilter('All');
                  setEventStatusFilter('all');
                  setEventDateFilter('all');
                  setEventSort('newest');
                }}
                className="hc-btn-secondary text-xs py-2 px-3 min-h-[2.25rem]"
              >
                Clear
              </button>
            </div>

            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr>
                    <th>Event ID</th>
                    <th>Event Name</th>
                    <th>Category</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Reg Deadline</th>
                    <th>Fee</th>
                    <th>Capacity</th>
                    <th>Registered</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="text-center py-8 text-xs text-[#747895]">
                        No events match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredEvents.map((evt) => (
                      <tr key={evt._id}>
                        <td className="font-mono text-xs font-semibold whitespace-nowrap">{evt.eventCode}</td>
                        <td>
                          <p className="font-semibold text-[#171936]">{evt.title}</p>
                          <p className="text-[11px] text-[#747895]">{evt.venue}</p>
                          {evt.deletedAt && (
                            <p className="text-[11px] text-red-600 font-medium mt-0.5">
                              Deleted {formatDate(evt.deletedAt)} — {evt.deletionReason}
                            </p>
                          )}
                        </td>
                        <td className="text-xs">{evt.category}</td>
                        <td className="text-xs whitespace-nowrap tabular-nums">{formatDateOnlyDDMMYYYY(evt.startDate ?? timestampToIstDateOnly(evt.startAt))}</td>
                        <td className="text-xs whitespace-nowrap tabular-nums">{formatDateOnlyDDMMYYYY(evt.endDate ?? timestampToIstDateOnly(evt.endAt))}</td>
                        <td className="text-xs whitespace-nowrap tabular-nums">{formatDateOnlyDDMMYYYY(evt.registrationCloseDate ?? timestampToIstDateOnly(evt.registrationCloseAt))}</td>
                        <td className="text-xs font-semibold whitespace-nowrap">{evt.feeInr === 0 ? 'Free' : formatCurrencyINR(evt.feeInr)}</td>
                        <td className="text-xs tabular-nums">{evt.capacity}</td>
                        <td className="text-xs tabular-nums font-semibold">{evt.registeredCount}</td>
                        <td>
                          {evt.deletedAt ? (
                            <StatusBadge status="revoked" label="Deleted" />
                          ) : (
                            <StatusBadge status={evt.status} />
                          )}
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingEvent(evt)}
                              title="View event details"
                              aria-label={`View ${evt.title}`}
                              className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                            >
                              <Eye className="h-3.5 w-3.5" /> View
                            </button>
                            {evt.deletedAt ? (
                              <button
                                type="button"
                                onClick={() => runAction(() => restoreDeletedEvent({ sessionToken, eventId: evt._id }), `Restored ${evt.eventCode} to draft.`)}
                                className="hc-btn-primary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" /> Restore
                              </button>
                            ) : (
                              <>
                                {evt.status === 'draft' && (
                                  <button type="button" onClick={() => runAction(() => updateEventStatus({ sessionToken, eventId: evt._id, status: 'published' }), 'Event published.')} className="hc-btn-primary text-[11px] py-1 px-2.5 min-h-[1.75rem]">Publish</button>
                                )}
                                {evt.status === 'published' && (
                                  <button type="button" onClick={() => runAction(() => updateEventStatus({ sessionToken, eventId: evt._id, status: 'registration_closed' }), 'Registration closed.')} className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]">Close</button>
                                )}
                                <button
                                  type="button"
                                  title="Edit event"
                                  aria-label={`Edit ${evt.title}`}
                                  onClick={() => {
                                    setEditEventBanner(
                                      evt.resolvedBannerUrl || evt.bannerUrl
                                        ? {
                                            storageId: evt.bannerStorageId,
                                            previewUrl: evt.resolvedBannerUrl ?? evt.bannerUrl,
                                            fileName: 'Current Event Banner',
                                            isNewUpload: false,
                                          }
                                        : null
                                    );
                                    setEditClearBanner(false);
                                    setEditEventPayQr(
                                      evt.paymentConfig?.qrUrl
                                        ? {
                                            storageId: evt.paymentConfig.qrStorageId,
                                            previewUrl: evt.paymentConfig.qrUrl,
                                            fileName: 'Current Payment QR',
                                            isNewUpload: false,
                                          }
                                        : null
                                    );
                                    setEditingEvent({
                                      ...evt,
                                      startDate: evt.startDate ?? timestampToIstDateOnly(evt.startAt),
                                      endDate: evt.endDate ?? timestampToIstDateOnly(evt.endAt),
                                      registrationOpenDate: evt.registrationOpenDate ?? timestampToIstDateOnly(evt.registrationOpenAt),
                                      registrationCloseDate: evt.registrationCloseDate ?? timestampToIstDateOnly(evt.registrationCloseAt),
                                      registrationType: evt.feeInr > 0 ? 'paid' : 'free',
                                      payeeName: evt.paymentConfig?.payeeName ?? 'HUVVAN CONNECT',
                                      upiId: evt.paymentConfig?.upiId ?? '',
                                      paymentInstructions:
                                        evt.paymentConfig?.instructions ??
                                        'Scan the QR code with any UPI app, then upload your payment screenshot and UTR number.',
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 rounded-xl border border-[#7047F5]/40 bg-[#F7F5FF] text-[#5B33E0] hover:bg-[#EDE8FF] font-semibold text-[11px] py-1 px-2.5 min-h-[1.75rem] cursor-pointer transition-colors"
                                >
                                  <Pencil className="h-3.5 w-3.5" /> Edit
                                </button>
                                <button type="button" onClick={() => runAction(() => duplicateEvent({ sessionToken, eventId: evt._id }), 'Event duplicated as draft.')} className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]">Duplicate</button>
                                <button
                                  type="button"
                                  title="Delete event"
                                  aria-label={`Delete ${evt.title}`}
                                  onClick={() =>
                                    setDialogState({
                                      open: true,
                                      title: 'Delete Event?',
                                      description: `Are you sure you want to delete "${evt.title}" (${evt.eventCode})? Date: ${formatDateTime(evt.startAt)} | Status: ${evt.status} | Registrations: ${evt.registrationCount ?? evt.registeredCount} | Payments: ${evt.paymentCount ?? 0} | Tickets: ${evt.ticketCount ?? 0} | Attendance: ${evt.attendanceCount ?? 0}. Unused events are permanently removed; events with history are safely soft-deleted.`,
                                      confirmLabel: 'Delete Event',
                                      tone: 'danger',
                                      fields: [
                                        {
                                          key: 'reason',
                                          label: 'Deletion Reason',
                                          type: 'textarea',
                                          required: true,
                                          placeholder: 'Required reason for audit log…',
                                        },
                                      ],
                                      onConfirm: async (vals) => {
                                        const res = await deleteEvent({
                                          sessionToken,
                                          eventId: evt._id,
                                          reason: vals.reason,
                                        });
                                        setToast({
                                          type: 'success',
                                          text:
                                            res.deletionType === 'permanent'
                                              ? `Permanently deleted unused event ${res.eventCode}.`
                                              : `Soft-deleted ${res.eventCode}. All historical records preserved.`,
                                        });
                                      },
                                    })
                                  }
                                  className="hc-btn-danger text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {tab === 'forms' && (
        <RegistrationFormBuilder
          events={events ?? []}
          selectedEventId={formEventId || events?.[0]?._id || ''}
          onSelectEvent={setFormEventId}
          sessionToken={sessionToken}
          onSave={(eventId, fields) =>
            runAction(() => saveRegistrationForm({ sessionToken, eventId: eventId as Id<'events'>, fields }), 'Registration form version saved.')
          }
        />
      )}

      {tab === 'students' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-display text-lg font-bold text-[#171936]">Student Management</h2>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'huvvan-students.csv',
                  ['Name', 'Email', 'Institution', 'Department', 'Year', 'Status'],
                  (students ?? []).map((s) => [s.fullName, s.email, s.institution, s.department, s.academicYear, s.status])
                )
              }
              className="hc-btn-secondary text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr><th>Name</th><th>Email</th><th>Institution</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {(students ?? []).map((s) => (
                  <tr key={s._id}>
                    <td className="font-semibold">{s.fullName}</td>
                    <td className="text-xs text-[#747895]">{s.email}</td>
                    <td className="text-xs">{s.institution}</td>
                    <td><StatusBadge status={s.status} /></td>
                    <td>
                      <button
                        type="button"
                        onClick={() => runAction(() => toggleSuspend({ sessionToken, userId: s._id, suspend: s.status !== 'suspended' }), s.status === 'suspended' ? 'Student reactivated.' : 'Student suspended & sessions revoked.')}
                        className="hc-btn-secondary text-xs py-1 px-2.5"
                      >
                        {s.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'registrations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 justify-between items-center">
            <h2 className="font-display text-lg font-bold text-[#171936]">Registrations &amp; Approvals</h2>
            <div className="flex gap-2">
              {selectedRegIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await bulkApprove({ sessionToken, registrationIds: selectedRegIds });
                      setSelectedRegIds([]);
                    }, `Bulk approved ${selectedRegIds.length} registration(s).`)
                  }
                  className="hc-btn-primary text-xs"
                >
                  Bulk Approve ({selectedRegIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'huvvan-registrations.csv',
                    ['Reg Code', 'Student', 'Email', 'Event', 'Fee', 'Status', 'Payment Status'],
                    (registrations ?? []).map((r) => [r.registrationCode, r.studentName, r.studentEmail, r.eventTitle, r.feeSnapshotInr, r.status, r.paymentStatus])
                  )
                }
                className="hc-btn-secondary text-xs"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            </div>
          </div>
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr><th></th><th>ID</th><th>Student</th><th>Event</th><th>Status</th><th>Payment</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {(registrations ?? []).map((r) => (
                  <tr key={r._id}>
                    <td>
                      {r.status === 'pending' && (
                        <input
                          type="checkbox"
                          checked={selectedRegIds.includes(r._id)}
                          onChange={(e) =>
                            setSelectedRegIds((prev) => (e.target.checked ? [...prev, r._id] : prev.filter((id) => id !== r._id)))
                          }
                        />
                      )}
                    </td>
                    <td className="font-mono text-xs font-semibold">{r.registrationCode}</td>
                    <td>
                      <p className="font-semibold">{r.studentName}</p>
                      <p className="text-xs text-[#747895]">{r.studentEmail}</p>
                    </td>
                    <td className="text-xs">{r.eventTitle}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td><StatusBadge status={r.paymentStatus} /></td>
                    <td>
                      {r.status === 'pending' && (
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => runAction(() => reviewReg({ sessionToken, registrationId: r._id, decision: 'approved' }), `${r.registrationCode} approved.`)} className="hc-btn-primary text-[11px] py-1 px-2.5">Approve</button>
                          <button
                            type="button"
                            onClick={() =>
                              setDialogState({
                                open: true,
                                title: `Reject ${r.registrationCode}`,
                                description: 'Provide a clear reason. The student will be notified.',
                                confirmLabel: 'Reject Registration',
                                tone: 'danger',
                                fields: [{ key: 'reason', label: 'Rejection Reason', type: 'textarea', required: true, placeholder: 'Explain why this application is rejected…' }],
                                onConfirm: async (vals) => {
                                  await runAction(() => reviewReg({ sessionToken, registrationId: r._id, decision: 'rejected', remarks: vals.reason }), `${r.registrationCode} rejected.`);
                                },
                              })
                            }
                            className="hc-btn-secondary text-[11px] py-1 px-2.5"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-6">
          <div className="hc-card p-5 max-w-3xl">
            <h3 className="font-display text-base font-bold text-[#171936] mb-3">Default Manual UPI Configuration</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="hc-input" placeholder="UPI ID (e.g. company@bank)" value={upiForm.upiId} onChange={(e) => setUpiForm({ ...upiForm, upiId: e.target.value })} />
              <input className="hc-input" placeholder="Payee Name" value={upiForm.payeeName} onChange={(e) => setUpiForm({ ...upiForm, payeeName: e.target.value })} />
              <input className="hc-input sm:col-span-2" placeholder="Payment instructions" value={upiForm.instructions} onChange={(e) => setUpiForm({ ...upiForm, instructions: e.target.value })} />
            </div>
            <button
              type="button"
              onClick={() => runAction(() => savePaymentConfig({ sessionToken, scope: 'default', ...upiForm }), 'Default UPI configuration updated.')}
              className="mt-3 hc-btn-primary text-xs"
            >
              Save UPI Config
            </button>
          </div>

          <div className="hc-card p-4 flex flex-wrap items-center gap-2.5">
            <input
              className="hc-input flex-1 min-w-[200px] max-w-xs text-xs py-2"
              placeholder="Search student, reg ID, event, or UTR…"
              value={paymentSearch}
              onChange={(e) => setPaymentSearch(e.target.value)}
            />
            <select
              className="hc-input w-auto text-xs py-2"
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              aria-label="Filter payments by status"
            >
              <option value="all">All Statuses</option>
              <option value="under_review">Verification Pending</option>
              <option value="verified">Payment Verified</option>
              <option value="rejected">Payment Rejected</option>
              <option value="resubmission_requested">Resubmission Requested</option>
            </select>
          </div>

          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Event / Reg ID</th>
                  <th>Entry Fee</th>
                  <th>UTR / Transaction ID</th>
                  <th>Screenshot</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(payments ?? [])
                  .filter((p) => {
                    if (paymentStatusFilter !== 'all' && p.status !== paymentStatusFilter) return false;
                    if (!paymentSearch.trim()) return true;
                    const q = paymentSearch.toLowerCase();
                    return (
                      p.studentName.toLowerCase().includes(q) ||
                      (p.studentUsername ?? '').toLowerCase().includes(q) ||
                      p.eventTitle.toLowerCase().includes(q) ||
                      p.registrationCode.toLowerCase().includes(q) ||
                      p.utrReference.toLowerCase().includes(q)
                    );
                  })
                  .map((p) => (
                  <tr key={p._id}>
                    <td className="text-xs">
                      <p className="font-semibold text-[#171936]">{p.studentName}</p>
                      <p className="text-[11px] text-[#747895]">@{p.studentUsername || 'student'}</p>
                    </td>
                    <td className="text-xs">
                      <p className="font-semibold text-[#171936]">{p.eventTitle}</p>
                      <p className="font-mono text-[11px] text-[#747895]">{p.registrationCode}</p>
                    </td>
                    <td className="text-xs font-semibold whitespace-nowrap">{formatCurrencyINR(p.reportedAmountInr)}</td>
                    <td className="font-mono text-xs">{p.utrReference}</td>
                    <td>
                      {p.proofUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewProofPayment(p)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#7047F5] hover:underline cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" /> View Proof
                        </button>
                      ) : (
                        <span className="text-xs text-[#747895]">—</span>
                      )}
                    </td>
                    <td className="text-xs text-[#747895] whitespace-nowrap">{formatDate(p.createdAt)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>
                      {p.status === 'under_review' && (
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => runAction(() => verifyPayment({ sessionToken, paymentId: p._id, decision: 'verified', verifiedAmountInr: p.reportedAmountInr, remarks: 'Verified against bank/UPI statement.' }), 'Payment verified & ticket issued.')} className="hc-btn-primary text-[11px] py-1 px-2.5 min-h-[1.75rem]">Approve</button>
                          <button
                            type="button"
                            onClick={() =>
                              setDialogState({
                                open: true,
                                title: 'Request Payment Resubmission',
                                description: `UTR ${p.utrReference} — ask the student to re-upload clear proof.`,
                                confirmLabel: 'Request Resubmission',
                                fields: [{ key: 'remarks', label: 'Remarks', type: 'textarea', required: true, defaultValue: 'Please re-upload a clearer screenshot.' }],
                                onConfirm: async (vals) => {
                                  await runAction(() => verifyPayment({ sessionToken, paymentId: p._id, decision: 'resubmission_requested', remarks: vals.remarks }), 'Resubmission requested.');
                                },
                              })
                            }
                            className="hc-btn-secondary text-[11px] py-1 px-2.5"
                          >
                            Resubmit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDialogState({
                                open: true,
                                title: 'Reject Payment Proof',
                                description: `UTR ${p.utrReference} — only reject after checking bank/UPI records.`,
                                confirmLabel: 'Reject Payment',
                                tone: 'danger',
                                fields: [{ key: 'remarks', label: 'Rejection Remarks', type: 'textarea', required: true, defaultValue: 'Transaction not found in bank statement.' }],
                                onConfirm: async (vals) => {
                                  await runAction(() => verifyPayment({ sessionToken, paymentId: p._id, decision: 'rejected', remarks: vals.remarks }), 'Payment rejected.');
                                },
                              })
                            }
                            className="hc-btn-secondary text-[11px] py-1 px-2.5"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      {p.status === 'verified' && (
                        <button
                          type="button"
                          onClick={() => {
                            const maxRefund = (p.verifiedAmountInr ?? p.reportedAmountInr) - (p.refundedTotal ?? 0);
                            setDialogState({
                              open: true,
                              title: 'Record Completed External Refund',
                              description: `Maximum refundable balance: ₹${maxRefund}. Duplicate external references are blocked.`,
                              confirmLabel: 'Record Refund',
                              fields: [
                                { key: 'amount', label: 'Refund Amount (INR)', type: 'number', required: true, min: 1, max: maxRefund, defaultValue: String(maxRefund) },
                                { key: 'ref', label: 'External Refund Reference', type: 'text', required: true, placeholder: 'e.g. RFD-2026-001' },
                                { key: 'reason', label: 'Reason', type: 'textarea', required: true, placeholder: 'Reason for external refund…' },
                              ],
                              onConfirm: async (vals) => {
                                await runAction(
                                  () =>
                                    recordRefund({
                                      sessionToken,
                                      paymentId: p._id,
                                      amountInr: Number(vals.amount),
                                      refundDate: new Date().toISOString().slice(0, 10),
                                      externalReference: vals.ref,
                                      reason: vals.reason,
                                    }),
                                  'External refund recorded.'
                                );
                              },
                            });
                          }}
                          className="hc-btn-secondary text-[11px] py-1 px-2.5"
                        >
                          Record Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'refunds' && (
        <div className="hc-table-wrap">
          <table className="hc-table">
            <thead>
              <tr><th>Ref</th><th>Registration</th><th>Event</th><th>Amount</th><th>Date</th><th>Reason</th><th>Recorded By</th></tr>
            </thead>
            <tbody>
              {(refunds ?? []).map((r) => (
                <tr key={r._id}>
                  <td className="font-mono text-xs font-semibold">{r.externalReference}</td>
                  <td className="font-mono text-xs">{r.registrationCode}</td>
                  <td className="text-xs">{r.eventTitle}</td>
                  <td className="text-xs font-semibold text-rose-700">{formatCurrencyINR(r.amountInr)}</td>
                  <td className="text-xs">{r.refundDate}</td>
                  <td className="text-xs text-[#747895]">{r.reason}</td>
                  <td className="text-xs">{r.recordedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tickets' && (
        <div className="space-y-6">
          <div className="hc-card p-5 max-w-3xl space-y-3">
            <h3 className="font-display text-base font-bold text-[#171936]">Global Ticket Branding</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="hc-input" placeholder="Ticket header" value={ticketBrand.brandHeader} onChange={(e) => setTicketBrand({ ...ticketBrand, brandHeader: e.target.value })} />
              <input className="hc-input" placeholder="Support email" value={ticketBrand.supportEmail} onChange={(e) => setTicketBrand({ ...ticketBrand, supportEmail: e.target.value })} />
              <input className="hc-input sm:col-span-2" placeholder="Entry instructions" value={ticketBrand.entryInstructions} onChange={(e) => setTicketBrand({ ...ticketBrand, entryInstructions: e.target.value })} />
            </div>
            <button type="button" onClick={() => runAction(() => saveTicketSettings({ sessionToken, ...ticketBrand }), 'Ticket branding saved.')} className="hc-btn-secondary text-xs">Save Ticket Branding</button>
          </div>
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr><th>Ticket ID</th><th>Student</th><th>Event</th><th>Version</th><th>Status</th><th>Checked In</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {(tickets ?? []).map((t) => (
                  <tr key={t._id}>
                    <td className="font-mono text-xs font-semibold">{t.ticketCode}</td>
                    <td className="text-xs font-semibold">{t.studentName}</td>
                    <td className="text-xs">{t.eventTitle}</td>
                    <td className="text-xs">v{t.tokenVersion}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td className="text-xs">{t.checkedInAt ? formatDateTime(t.checkedInAt) : '—'}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => runAction(() => reissueTicket({ sessionToken, ticketId: t._id }), `Reissued ${t.ticketCode} with rotated token.`)} className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"><RefreshCw className="h-3 w-3" /> Reissue</button>
                        <button
                          type="button"
                          onClick={() =>
                            setDialogState({
                              open: true,
                              title: `Correct Attendance: ${t.ticketCode}`,
                              description: `Current state: ${t.checkedInAt ? 'Checked In' : 'Not Checked In'}. Mandatory reason required.`,
                              confirmLabel: t.checkedInAt ? 'Mark Absent' : 'Mark Checked In',
                              fields: [{ key: 'reason', label: 'Correction Reason', type: 'textarea', required: true, placeholder: 'Explain why attendance is being corrected…' }],
                              onConfirm: async (vals) => {
                                await runAction(() => correctAttendance({ sessionToken, ticketId: t._id, present: !t.checkedInAt, reason: vals.reason }), `Attendance corrected for ${t.ticketCode}.`);
                              },
                            })
                          }
                          className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                        >
                          Correct Attendance
                        </button>
                        {t.status === 'issued' && (
                          <button
                            type="button"
                            onClick={() =>
                              setDialogState({
                                open: true,
                                title: `Revoke Ticket ${t.ticketCode}`,
                                description: 'Revoked tickets are immediately rejected by the Host QR scanner.',
                                confirmLabel: 'Revoke Ticket',
                                tone: 'danger',
                                fields: [{ key: 'reason', label: 'Revocation Reason', type: 'textarea', required: true, placeholder: 'Mandatory reason for revocation…' }],
                                onConfirm: async (vals) => {
                                  await runAction(() => revokeTicket({ sessionToken, ticketId: t._id, reason: vals.reason }), `Revoked ${t.ticketCode}.`);
                                },
                              })
                            }
                            className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'hosts' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                await createStaff({ sessionToken, ...hostForm, role: 'host' });
                setHostForm({ fullName: '', email: '', username: '', password: '' });
              }, 'Host account created.');
            }}
            className="hc-card p-5 max-w-3xl space-y-3"
          >
            <h3 className="font-display text-base font-bold text-[#171936]">Create Host Account</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <input required className="hc-input" placeholder="Full Name" value={hostForm.fullName} onChange={(e) => setHostForm({ ...hostForm, fullName: e.target.value })} />
              <input required className="hc-input" placeholder="Username" value={hostForm.username} onChange={(e) => setHostForm({ ...hostForm, username: e.target.value })} />
              <input required type="email" className="hc-input" placeholder="Email" value={hostForm.email} onChange={(e) => setHostForm({ ...hostForm, email: e.target.value })} />
              <input required type="password" minLength={8} className="hc-input" placeholder="Temp Password (min 8 chars)" value={hostForm.password} onChange={(e) => setHostForm({ ...hostForm, password: e.target.value })} />
            </div>
            <button type="submit" className="hc-btn-primary text-xs">Create Host</button>
          </form>

          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr>
                  <th>Host &amp; Username</th>
                  <th>Email</th>
                  <th>Auth Readiness</th>
                  <th>Status</th>
                  <th>Credentials</th>
                  <th>Assign Event</th>
                </tr>
              </thead>
              <tbody>
                {(hosts ?? []).map((h) => (
                  <tr key={h._id}>
                    <td>
                      <p className="font-semibold text-[#171936]">{h.fullName}</p>
                      <p className="font-mono text-[11px] text-[#747895]">@{h.username}</p>
                    </td>
                    <td className="text-xs text-[#747895]">{h.email}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {h.hasPassword ? (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Password Set
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Needs Password
                          </span>
                        )}
                        {h.clerkLinked && (
                          <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-[#3987FF]">
                            Clerk Linked
                          </span>
                        )}
                        {h.emailVerified && (
                          <span className="rounded-full bg-[#F3F2FF] border border-[#E8E8F5] px-2 py-0.5 text-[10px] font-semibold text-[#5B33E0]">
                            Email Verified
                          </span>
                        )}
                      </div>
                    </td>
                    <td><StatusBadge status={h.status} /></td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          setDialogState({
                            open: true,
                            title: `Set / Reset Password — ${h.fullName}`,
                            description: `Sets a temporary password for login name "${h.username}" (min 8 chars) and revokes prior Host sessions.`,
                            confirmLabel: 'Save Password',
                            tone: 'primary',
                            fields: [
                              { key: 'password', label: 'New Temp Password (min 8 chars)', type: 'password', required: true },
                              { key: 'confirmPassword', label: 'Confirm Password', type: 'password', required: true },
                            ],
                            onConfirm: async (vals) => {
                              await runAction(
                                () =>
                                  resetUserPassword({
                                    sessionToken,
                                    userId: h._id,
                                    newPassword: vals.password,
                                    confirmPassword: vals.confirmPassword,
                                  }),
                                `Updated password for Host "${h.fullName}" (@${h.username}).`
                              );
                            },
                          })
                        }
                        className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                      >
                        Set / Reset PW
                      </button>
                    </td>
                    <td>
                      <select
                        className="hc-input max-w-xs py-1 text-xs"
                        defaultValue=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          runAction(() => assignHost({ sessionToken, eventId: e.target.value as Id<'events'>, hostUserId: h._id, active: true }), `Assigned ${h.fullName} to event.`);
                          e.target.value = '';
                        }}
                      >
                        <option value="">Assign to event…</option>
                        {(events ?? []).map((ev) => <option key={ev._id} value={ev._id}>{ev.title}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'sheets' && (
        <div className="space-y-5 max-w-3xl">
          <div className="hc-card p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#171936]">Google Sheets Private Reporting</h2>
            <p className="text-xs text-[#747895]">
              Convex remains the sole source of truth. Google Sheets never approves registrations, verifies payments, or authorizes check-ins. Passwords, OTPs, sessions, ticket tokens, and private screenshot links are never exported.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(sheetsData?.tabs ?? []).map((t: string) => (
                <span key={t} className="rounded-full bg-[#EDE8FF] px-2.5 py-1 text-[11px] font-semibold text-[#5B33E0]">{t}</span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input className="hc-input max-w-sm" placeholder="Private Spreadsheet ID" value={sheetsForm.spreadsheetId} onChange={(e) => setSheetsForm({ ...sheetsForm, spreadsheetId: e.target.value })} />
              <button type="button" onClick={() => runAction(() => saveSheetsConfig({ sessionToken, ...sheetsForm }), 'Sheets configuration saved.')} className="hc-btn-secondary text-xs">Save Config</button>
            </div>
            <button type="button" onClick={() => runAction(() => queueSheetsSync({ sessionToken }), 'Queued safe reporting sync for all 8 tabs.')} className="hc-btn-primary text-xs">
              Queue Full Sync (8 Tabs)
            </button>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction(async () => {
              await sendAnnouncement({ sessionToken, ...announcement });
              setAnnouncement({ title: '', message: '', targetAudience: 'active_students' });
            }, 'Targeted announcement dispatched.');
          }}
          className="hc-card p-6 max-w-2xl space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#171936]">Send Targeted Announcement</h2>
          <input required className="hc-input" placeholder="Announcement title" value={announcement.title} onChange={(e) => setAnnouncement({ ...announcement, title: e.target.value })} />
          <select className="hc-input" value={announcement.targetAudience} onChange={(e) => setAnnouncement({ ...announcement, targetAudience: e.target.value as any })}>
            <option value="active_students">Active Students</option>
            <option value="event_participants">Event Participants</option>
            <option value="approved_students">Approved Students</option>
            <option value="pending_payments">Pending Payments</option>
            <option value="verified_payments">Verified Payments</option>
            <option value="assigned_hosts">Assigned Hosts</option>
          </select>
          <textarea required rows={4} className="hc-input" placeholder="Message body…" value={announcement.message} onChange={(e) => setAnnouncement({ ...announcement, message: e.target.value })} />
          <button type="submit" className="hc-btn-primary text-xs">Dispatch Notification</button>
        </form>
      )}

      {tab === 'reports' && (
        <div className="hc-card p-6 space-y-4 max-w-3xl">
          <h2 className="font-display text-lg font-bold text-[#171936]">Operational Reports &amp; Exports</h2>
          <p className="text-sm text-[#747895]">Download sanitized CSV reports derived strictly from Convex records.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => downloadCsv('huvvan-registrations.csv', ['Reg Code', 'Student', 'Event', 'Status', 'Payment'], (registrations ?? []).map((r) => [r.registrationCode, r.studentName, r.eventTitle, r.status, r.paymentStatus]))} className="hc-btn-secondary text-xs"><Download className="h-3.5 w-3.5" /> Registrations CSV</button>
            <button type="button" onClick={() => downloadCsv('huvvan-payments.csv', ['Reg', 'UTR', 'Reported', 'Verified', 'Status'], (payments ?? []).map((p) => [p.registrationCode, p.utrReference, p.reportedAmountInr, p.verifiedAmountInr ?? 0, p.status]))} className="hc-btn-secondary text-xs"><Download className="h-3.5 w-3.5" /> Payments CSV</button>
            <button type="button" onClick={() => window.print()} className="hc-btn-primary text-xs">Print Summary</button>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="hc-table-wrap">
          <table className="hc-table">
            <thead>
              <tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Details</th></tr>
            </thead>
            <tbody>
              {(auditLogs ?? []).map((l) => (
                <tr key={l._id}>
                  <td className="text-xs text-[#747895] whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                  <td className="text-xs font-medium">{l.actorEmail}</td>
                  <td><StatusBadge status={l.actorRole} /></td>
                  <td className="font-mono text-xs font-semibold text-[#17145C]">{l.action}</td>
                  <td className="text-xs text-[#747895]">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'settings' && (
        <div className="space-y-6 max-w-5xl">
          <ClerkEmailLinkCard sessionToken={sessionToken} />
          <AccountRequestsSection
            sessionToken={sessionToken}
            onNotify={(type, text) => setToast({ type, text })}
          />
          <div className="hc-card p-6 space-y-3 max-w-3xl">
            <h2 className="font-display text-lg font-bold text-[#171936]">Security &amp; Role Separation</h2>
            <p className="text-sm text-[#747895]">
              Signed in as <strong>{me.fullName}</strong> ({me.email}). Active role: <StatusBadge status={me.role} />
            </p>
            <p className="text-xs text-[#747895]">
              HUVVAN CONNECT uses three active roles: Admin, Student, and Host. Server-side Convex guards enforce role isolation and protect the final active Admin account from suspension.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                await createStaff({ sessionToken, ...adminForm, role: 'admin' });
                setAdminForm({ fullName: '', email: '', username: '', password: '' });
              }, 'Admin account created.');
            }}
            className="hc-card p-6 space-y-3"
          >
            <h3 className="font-display text-base font-bold text-[#171936]">Create Admin Account</h3>
            <p className="text-xs text-[#747895]">Authorized Admin accounts can manage platform staff. No shared default passwords.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input required className="hc-input" placeholder="Full Name" value={adminForm.fullName} onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })} />
              <input required className="hc-input" placeholder="Username" value={adminForm.username} onChange={(e) => setAdminForm({ ...adminForm, username: e.target.value })} />
              <input required type="email" className="hc-input" placeholder="Email" value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} />
              <input required type="password" minLength={8} className="hc-input" placeholder="Unique Password (min 8 chars)" value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} />
            </div>
            <button type="submit" className="hc-btn-primary text-xs">Create Admin</button>
          </form>
        </div>
      )}

      {/* Create Event Dialog — Sticky Header & Footer, 6 Structured Sections */}
      <Dialog
        open={eventModalOpen}
        onClose={() => {
          if (createBusy) return;
          if (newEventBanner?.isNewUpload && newEventBanner.storageId) {
            void discardUnusedBanner({ sessionToken, storageId: newEventBanner.storageId }).catch(() => {});
          }
          setNewEventBanner(null);
          setEventModalOpen(false);
        }}
        title="Add New Event"
        subtitle="Configure event details, optional banner, and date-only windows. Check-in is calculated automatically."
        maxWidthClass="max-w-3xl"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={createBusy}
              onClick={() => {
                if (newEventBanner?.isNewUpload && newEventBanner.storageId) {
                  void discardUnusedBanner({ sessionToken, storageId: newEventBanner.storageId }).catch(() => {});
                }
                setNewEventBanner(null);
                setEventModalOpen(false);
              }}
              className="hc-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-event-form"
              disabled={createBusy || createBannerUploading || createPayQrBusy}
              onClick={() => setCreatePublishNow(false)}
              className="hc-btn-secondary"
            >
              {createBusy && !createPublishNow ? 'Saving…' : 'Save as Draft'}
            </button>
            <button
              type="submit"
              form="add-event-form"
              disabled={createBusy || createBannerUploading || createPayQrBusy}
              onClick={() => setCreatePublishNow(true)}
              className="hc-btn-primary"
            >
              {createBusy && createPublishNow ? 'Publishing…' : 'Publish Event'}
            </button>
          </div>
        }
      >
        <form
          id="add-event-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (createBusy || createBannerUploading) return;
            const shouldPublish = createPublishNow;

            if (!newEvent.startDate || !newEvent.endDate) {
              setToast({ type: 'error', text: 'Event Start Date and End Date are required.' });
              return;
            }
            if (newEvent.endDate < newEvent.startDate) {
              setToast({ type: 'error', text: 'Event End Date cannot be earlier than Event Start Date.' });
              return;
            }
            if (!newEvent.registrationOpenDate || !newEvent.registrationCloseDate) {
              setToast({ type: 'error', text: 'Registration Opening and Closing Dates are required.' });
              return;
            }
            if (newEvent.registrationCloseDate < newEvent.registrationOpenDate) {
              setToast({ type: 'error', text: 'Registration Closing Date cannot be earlier than Registration Opening Date.' });
              return;
            }
            if (newEvent.registrationCloseDate > newEvent.startDate) {
              setToast({ type: 'error', text: 'Registration Closing Date must be on or before the Event Start Date.' });
              return;
            }

            setCreateBusy(true);
            let createdCode: string | null = null;
            try {
              const res = await createEvent({
                sessionToken,
                title: newEvent.title,
                category: newEvent.category,
                bannerStorageId: newEventBanner?.storageId,
                description: newEvent.description,
                mode: newEvent.mode,
                venue: newEvent.venue,
                startDate: newEvent.startDate,
                endDate: newEvent.endDate,
                registrationOpenDate: newEvent.registrationOpenDate,
                registrationCloseDate: newEvent.registrationCloseDate,
                feeInr: newEvent.registrationType === 'free' ? 0 : Number(newEvent.feeInr),
                capacity: Number(newEvent.capacity),
                eligibility: newEvent.eligibility,
                rules: newEvent.rules,
                prizes: newEvent.prizes,
                certificateAvailable: newEvent.certificateAvailable,
              });
              createdCode = res.eventCode;

              const warnings: string[] = [];
              if (newEvent.assignedHostId) {
                try {
                  await assignHost({
                    sessionToken,
                    eventId: res.eventId,
                    hostUserId: newEvent.assignedHostId as Id<'users'>,
                    active: true,
                  });
                } catch (hostErr: any) {
                  warnings.push(`Host assignment failed: ${hostErr?.message ?? 'unknown error'}`);
                }
              }
              if (shouldPublish) {
                try {
                  await updateEventStatus({
                    sessionToken,
                    eventId: res.eventId,
                    status: 'published',
                  });
                } catch (pubErr: any) {
                  warnings.push(`Publication failed: ${pubErr?.message ?? 'unknown error'}`);
                }
              }

              if (newEvent.registrationType === 'paid') {
                await savePaymentConfig({
                  sessionToken,
                  scope: String(res.eventId),
                  eventId: res.eventId,
                  enabled: true,
                  upiId: newEvent.upiId.trim(),
                  payeeName: newEvent.payeeName.trim() || 'HUVVAN CONNECT',
                  instructions:
                    newEvent.paymentInstructions.trim() ||
                    'Scan the QR code with any UPI app, then upload your payment screenshot and UTR number.',
                  qrStorageId: newEventPayQr?.storageId,
                });
              }

              setNewEventBanner(null);
              setNewEventPayQr(null);
              setNewEvent({
                title: '',
                category: 'Hackathon',
                description: '',
                startDate: timestampToIstDateOnly(Date.now() + 7 * 86400000),
                endDate: timestampToIstDateOnly(Date.now() + 8 * 86400000),
                mode: 'hybrid',
                venue: 'Innovation Arena',
                registrationOpenDate: timestampToIstDateOnly(Date.now()),
                registrationCloseDate: timestampToIstDateOnly(Date.now() + 6 * 86400000),
                registrationType: 'free',
                feeInr: 0,
                payeeName: 'HUVVAN CONNECT',
                upiId: '',
                paymentInstructions: 'Scan the QR code with any UPI app, then upload your payment screenshot and UTR number.',
                capacity: 100,
                assignedHostId: '',
                eligibility: 'Open to all verified students.',
                rules: 'Original work only.',
                prizes: '',
                certificateAvailable: true,
              });
              setCreatePublishNow(false);
              setEventModalOpen(false);

              if (warnings.length > 0) {
                setToast({
                  type: 'error',
                  text: `Event ${createdCode} created as Draft, with partial issues: ${warnings.join(' | ')}`,
                });
              } else {
                setToast({
                  type: 'success',
                  text: shouldPublish
                    ? `Event ${createdCode} created and published.`
                    : `Draft event ${createdCode} created.`,
                });
              }
            } catch (err: any) {
              setToast({
                type: 'error',
                text: createdCode
                  ? `Event ${createdCode} was saved as Draft, but follow-up failed: ${err?.message ?? 'error'}`
                  : err?.message ?? 'Failed to create event.',
              });
            } finally {
              setCreateBusy(false);
            }
          }}
          className="space-y-6"
        >
          {/* Section 1 — Event Information */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
              1. Event Information
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="hc-label">Event Name *</label>
                <input required className="hc-input" value={newEvent.title} onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })} placeholder="e.g. Cloud Native Hackathon 2026" />
              </div>
              <div>
                <label className="hc-label">Event Category *</label>
                <select className="hc-input" value={newEvent.category} onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value as any })}>
                  <option value="Hackathon">Hackathon</option>
                  <option value="Workshop">Workshop</option>
                  <option value="Competition">Competition</option>
                  <option value="Summit">Summit</option>
                  <option value="Innovation">Innovation</option>
                </select>
              </div>
              <div>
                <label className="hc-label">Event Mode *</label>
                <select className="hc-input" value={newEvent.mode} onChange={(e) => setNewEvent({ ...newEvent, mode: e.target.value as any })}>
                  <option value="hybrid">Hybrid</option>
                  <option value="in_person">Offline (In Person)</option>
                  <option value="online">Online</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="hc-label">Venue / Online Event Link *</label>
                <input required className="hc-input" value={newEvent.venue} onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })} placeholder="e.g. Innovation Arena or https://meet.example.com/..." />
              </div>
              <div className="sm:col-span-2">
                <label className="hc-label">Event Description *</label>
                <textarea required rows={3} className="hc-input" value={newEvent.description} onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })} placeholder="Describe the event agenda, tracks, and outcomes…" />
              </div>
            </div>
          </section>

          {/* Section 2 — Event Banner */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
              2. Event Banner
            </h3>
            <EventBannerUpload
              sessionToken={sessionToken}
              value={newEventBanner}
              onChange={setNewEventBanner}
              onBusyChange={setCreateBannerUploading}
            />
          </section>

          {/* Section 3 — Event Dates (Date-Only DD/MM/YYYY) */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
              3. Event Dates
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <DateOnlyField
                id="create-event-start-date"
                label="Event Start Date"
                value={newEvent.startDate}
                required
                onChange={(val) => setNewEvent({ ...newEvent, startDate: val })}
              />
              <DateOnlyField
                id="create-event-end-date"
                label="Event End Date"
                value={newEvent.endDate}
                min={newEvent.startDate}
                required
                error={
                  newEvent.startDate && newEvent.endDate && newEvent.endDate < newEvent.startDate
                    ? 'End Date cannot be earlier than Start Date.'
                    : undefined
                }
                onChange={(val) => setNewEvent({ ...newEvent, endDate: val })}
              />
            </div>
          </section>

          {/* Section 4 — Registration Dates (Date-Only DD/MM/YYYY) */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
              4. Registration Dates
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <DateOnlyField
                id="create-reg-open-date"
                label="Registration Opening"
                value={newEvent.registrationOpenDate}
                max={newEvent.startDate || undefined}
                required
                onChange={(val) => setNewEvent({ ...newEvent, registrationOpenDate: val })}
              />
              <DateOnlyField
                id="create-reg-close-date"
                label="Registration Closing"
                value={newEvent.registrationCloseDate}
                min={newEvent.registrationOpenDate || undefined}
                max={newEvent.startDate || undefined}
                required
                error={
                  newEvent.registrationCloseDate && newEvent.registrationOpenDate && newEvent.registrationCloseDate < newEvent.registrationOpenDate
                    ? 'Closing Date cannot be earlier than Opening Date.'
                    : newEvent.registrationCloseDate && newEvent.startDate && newEvent.registrationCloseDate > newEvent.startDate
                    ? 'Closing Date must be on or before Event Start Date.'
                    : undefined
                }
                onChange={(val) => setNewEvent({ ...newEvent, registrationCloseDate: val })}
              />
            </div>
          </section>

          {/* Section 5 — Automatic Check-in (Read-Only) */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#7047F5]" /> 5. Automatic Check-in
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-[#747895]">Check-in Opening</p>
                <p className="mt-1 text-sm font-semibold text-[#171936]">Pending Program Schedule</p>
              </div>
              <div className="rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-[#747895]">Check-in Closing</p>
                <p className="mt-1 text-sm font-semibold text-[#171936]">Pending Program Schedule</p>
              </div>
            </div>
            <p className="text-xs text-[#747895]">
              Check-in automatically opens 15 minutes before the scheduled program starts and closes when the program begins. Check-in timings will be calculated automatically once the program schedule is configured.
            </p>
          </section>

          {/* Section 6 — Payment & Ticket Configuration */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
              6. Payment &amp; Ticket Configuration
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="hc-label">Entry Type</label>
                <div className="flex gap-4 pt-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171936] cursor-pointer">
                    <input
                      type="radio"
                      name="regType"
                      checked={newEvent.registrationType === 'free'}
                      onChange={() => setNewEvent({ ...newEvent, registrationType: 'free', feeInr: 0 })}
                    />
                    Free
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171936] cursor-pointer">
                    <input
                      type="radio"
                      name="regType"
                      checked={newEvent.registrationType === 'paid'}
                      onChange={() => setNewEvent({ ...newEvent, registrationType: 'paid', feeInr: newEvent.feeInr > 0 ? newEvent.feeInr : 199 })}
                    />
                    Paid
                  </label>
                </div>
              </div>
              {newEvent.registrationType === 'paid' && (
                <div>
                  <label className="hc-label">Entry Fee (INR ₹) *</label>
                  <input
                    required
                    type="number"
                    min={1}
                    className="hc-input"
                    value={newEvent.feeInr}
                    onChange={(e) => setNewEvent({ ...newEvent, feeInr: Number(e.target.value) })}
                  />
                </div>
              )}
              <div>
                <label className="hc-label">Maximum Participants *</label>
                <input required type="number" min={1} className="hc-input" value={newEvent.capacity} onChange={(e) => setNewEvent({ ...newEvent, capacity: Number(e.target.value) })} />
              </div>
              <div>
                <label className="hc-label">Assign Host (optional)</label>
                <select className="hc-input" value={newEvent.assignedHostId} onChange={(e) => setNewEvent({ ...newEvent, assignedHostId: e.target.value })}>
                  <option value="">No host assigned yet</option>
                  {(hosts ?? []).filter((h) => h.status === 'active').map((h) => (
                    <option key={h._id} value={h._id}>{h.fullName} ({h.username})</option>
                  ))}
                </select>
              </div>
            </div>

            {newEvent.registrationType === 'paid' && (
              <div className="rounded-xl border border-[#D8CEFF] bg-[#F7F5FF] p-4 space-y-3">
                <PaymentQrUpload
                  sessionToken={sessionToken}
                  value={newEventPayQr}
                  onChange={setNewEventPayQr}
                  onBusyChange={setCreatePayQrBusy}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="hc-label">Payment Recipient Name *</label>
                    <input
                      required
                      className="hc-input"
                      value={newEvent.payeeName}
                      onChange={(e) => setNewEvent({ ...newEvent, payeeName: e.target.value })}
                      placeholder="e.g. HUVVAN CONNECT"
                    />
                  </div>
                  <div>
                    <label className="hc-label">UPI ID (optional)</label>
                    <input
                      className="hc-input"
                      value={newEvent.upiId}
                      onChange={(e) => setNewEvent({ ...newEvent, upiId: e.target.value })}
                      placeholder="e.g. orgname@bank"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="hc-label">Payment Instructions</label>
                    <textarea
                      rows={2}
                      className="hc-input"
                      value={newEvent.paymentInstructions}
                      onChange={(e) => setNewEvent({ ...newEvent, paymentInstructions: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        </form>
      </Dialog>

      {/* View Event Details & Program Schedule Dialog */}
      <Dialog
        open={Boolean(viewingEvent)}
        onClose={() => setViewingEvent(null)}
        title={viewingEvent?.title ?? ''}
        subtitle={viewingEvent ? `${viewingEvent.eventCode} • ${viewingEvent.venue}` : ''}
        maxWidthClass="max-w-3xl"
      >
        {viewingEvent && (() => {
          const liveEvent = (events ?? []).find((e) => e._id === viewingEvent._id) ?? viewingEvent;
          const vStartDate = liveEvent.startDate ?? timestampToIstDateOnly(liveEvent.startAt);
          const vEndDate = liveEvent.endDate ?? timestampToIstDateOnly(liveEvent.endAt);
          const vRegOpen = liveEvent.registrationOpenDate ?? timestampToIstDateOnly(liveEvent.registrationOpenAt);
          const vRegClose = liveEvent.registrationCloseDate ?? timestampToIstDateOnly(liveEvent.registrationCloseAt);
          return (
            <div className="space-y-4 text-xs">
              {(liveEvent.resolvedBannerUrl || liveEvent.bannerUrl) && (
                <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#E8E8F5] bg-[#17145C]/5">
                  <img
                    src={liveEvent.resolvedBannerUrl ?? liveEvent.bannerUrl}
                    alt={liveEvent.title}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {liveEvent.deletedAt ? <StatusBadge status="revoked" label="Deleted" /> : <StatusBadge status={liveEvent.status} />}
                <StatusBadge status="published" label={liveEvent.category} tone="violet" />
              </div>
              <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] p-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#747895]">Event Dates</p>
                  <p className="mt-0.5 font-semibold text-[#171936] tabular-nums">
                    {formatDateOnlyDDMMYYYY(vStartDate)}
                    {vEndDate !== vStartDate ? ` – ${formatDateOnlyDDMMYYYY(vEndDate)}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-[#747895]">Registration Dates</p>
                  <p className="mt-0.5 font-semibold text-[#171936] tabular-nums">
                    {formatDateOnlyDDMMYYYY(vRegOpen)} – {formatDateOnlyDDMMYYYY(vRegClose)}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="rounded-xl bg-[#F7F7FF] p-3"><p className="text-[#747895]">Registrations</p><p className="font-bold text-base">{liveEvent.registrationCount ?? liveEvent.registeredCount}</p></div>
                <div className="rounded-xl bg-[#F7F7FF] p-3"><p className="text-[#747895]">Payments</p><p className="font-bold text-base">{liveEvent.paymentCount ?? 0}</p></div>
                <div className="rounded-xl bg-[#F7F7FF] p-3"><p className="text-[#747895]">Tickets</p><p className="font-bold text-base">{liveEvent.ticketCount ?? 0}</p></div>
                <div className="rounded-xl bg-[#F7F7FF] p-3"><p className="text-[#747895]">Attendance</p><p className="font-bold text-base">{liveEvent.attendanceCount ?? 0}</p></div>
              </div>
              <ProgramScheduleSection
                sessionToken={sessionToken}
                eventId={liveEvent._id}
                eventStartDate={vStartDate}
                eventEndDate={vEndDate}
                checkInOpenAt={liveEvent.checkInOpenAt}
                checkInCloseAt={liveEvent.checkInCloseAt}
                programStartAt={liveEvent.programStartAt}
                onChanged={(msg) => setToast({ type: 'success', text: msg })}
              />
              {liveEvent.deletedAt && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800">
                  <p><strong>Deleted At:</strong> {formatDateTime(liveEvent.deletedAt)}</p>
                  <p><strong>Reason:</strong> {liveEvent.deletionReason}</p>
                </div>
              )}
            </div>
          );
        })()}
      </Dialog>

      {/* Edit Event Dialog — Sticky Header & Footer, Banner Upload, Date-Only, Program Schedule */}
      <Dialog
        open={Boolean(editingEvent)}
        onClose={() => {
          if (editBusy) return;
          if (editEventBanner?.isNewUpload && editEventBanner.storageId) {
            void discardUnusedBanner({ sessionToken, storageId: editEventBanner.storageId }).catch(() => {});
          }
          setEditEventBanner(null);
          setEditClearBanner(false);
          setEditingEvent(null);
        }}
        title={`Edit Event: ${editingEvent?.eventCode ?? ''}`}
        subtitle="Historical registration fee snapshots and attendance records are always preserved."
        maxWidthClass="max-w-3xl"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={editBusy}
              onClick={() => {
                if (editEventBanner?.isNewUpload && editEventBanner.storageId) {
                  void discardUnusedBanner({ sessionToken, storageId: editEventBanner.storageId }).catch(() => {});
                }
                setEditEventBanner(null);
                setEditClearBanner(false);
                setEditingEvent(null);
              }}
              className="hc-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-event-form"
              disabled={editBusy || editBannerUploading || editPayQrBusy}
              className="hc-btn-primary"
            >
              {editBusy ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        }
      >
        {editingEvent && (() => {
          const liveEvent = (events ?? []).find((e) => e._id === editingEvent._id) ?? editingEvent;
          const hasAutoSchedule = Boolean(liveEvent.programStartAt && liveEvent.checkInOpenAt && liveEvent.checkInCloseAt);
          return (
            <form
              id="edit-event-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (editBusy || editBannerUploading) return;
                setEditBusy(true);
                try {
                  await updateEvent({
                    sessionToken,
                    eventId: editingEvent._id,
                    title: editingEvent.title,
                    category: editingEvent.category,
                    mode: editingEvent.mode,
                    description: editingEvent.description,
                    venue: editingEvent.venue,
                    bannerStorageId: editEventBanner?.isNewUpload ? editEventBanner.storageId : undefined,
                    clearBanner: editClearBanner || undefined,
                    startDate: editingEvent.startDate,
                    endDate: editingEvent.endDate,
                    registrationOpenDate: editingEvent.registrationOpenDate,
                    registrationCloseDate: editingEvent.registrationCloseDate,
                    feeInr: editingEvent.registrationType === 'free' ? 0 : Number(editingEvent.feeInr),
                    capacity: Number(editingEvent.capacity),
                    eligibility: editingEvent.eligibility,
                    rules: editingEvent.rules,
                    prizes: editingEvent.prizes ?? '',
                    certificateAvailable: Boolean(editingEvent.certificateAvailable),
                  });
                  await savePaymentConfig({
                    sessionToken,
                    scope: String(editingEvent._id),
                    eventId: editingEvent._id,
                    enabled: editingEvent.registrationType === 'paid',
                    upiId: (editingEvent.upiId ?? '').trim(),
                    payeeName: (editingEvent.payeeName ?? 'HUVVAN CONNECT').trim(),
                    instructions:
                      (editingEvent.paymentInstructions ?? '').trim() ||
                      'Scan the QR code with any UPI app, then upload your payment screenshot and UTR number.',
                    qrStorageId: editEventPayQr?.storageId,
                  });
                  setEditEventBanner(null);
                  setEditEventPayQr(null);
                  setEditClearBanner(false);
                  setEditingEvent(null);
                  setToast({ type: 'success', text: 'Event updated.' });
                } catch (err: any) {
                  setToast({ type: 'error', text: err?.message ?? 'Failed to update event.' });
                } finally {
                  setEditBusy(false);
                }
              }}
              className="space-y-6"
            >
              <section className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
                  1. Event Information
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="hc-label">Event Name *</label>
                    <input required className="hc-input" value={editingEvent.title} onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })} />
                  </div>
                  <div>
                    <label className="hc-label">Event Category</label>
                    <select className="hc-input" value={editingEvent.category} onChange={(e) => setEditingEvent({ ...editingEvent, category: e.target.value })}>
                      <option value="Hackathon">Hackathon</option>
                      <option value="Workshop">Workshop</option>
                      <option value="Competition">Competition</option>
                      <option value="Summit">Summit</option>
                      <option value="Innovation">Innovation</option>
                    </select>
                  </div>
                  <div>
                    <label className="hc-label">Event Mode</label>
                    <select className="hc-input" value={editingEvent.mode} onChange={(e) => setEditingEvent({ ...editingEvent, mode: e.target.value })}>
                      <option value="hybrid">Hybrid</option>
                      <option value="in_person">Offline (In Person)</option>
                      <option value="online">Online</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="hc-label">Venue / Online Event Link *</label>
                    <input required className="hc-input" value={editingEvent.venue} onChange={(e) => setEditingEvent({ ...editingEvent, venue: e.target.value })} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="hc-label">Event Description *</label>
                    <textarea required rows={3} className="hc-input" value={editingEvent.description} onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })} />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
                  2. Event Banner
                </h3>
                <EventBannerUpload
                  sessionToken={sessionToken}
                  value={editEventBanner}
                  onChange={(next) => {
                    setEditEventBanner(next);
                    setEditClearBanner(next === null);
                  }}
                  onBusyChange={setEditBannerUploading}
                />
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
                  3. Event Dates
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <DateOnlyField
                    id="edit-event-start-date"
                    label="Event Start Date"
                    value={editingEvent.startDate ?? ''}
                    required
                    onChange={(val) => setEditingEvent({ ...editingEvent, startDate: val })}
                  />
                  <DateOnlyField
                    id="edit-event-end-date"
                    label="Event End Date"
                    value={editingEvent.endDate ?? ''}
                    min={editingEvent.startDate}
                    required
                    error={
                      editingEvent.startDate && editingEvent.endDate && editingEvent.endDate < editingEvent.startDate
                        ? 'End Date cannot be earlier than Start Date.'
                        : undefined
                    }
                    onChange={(val) => setEditingEvent({ ...editingEvent, endDate: val })}
                  />
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
                  4. Registration Dates
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <DateOnlyField
                    id="edit-reg-open-date"
                    label="Registration Opening"
                    value={editingEvent.registrationOpenDate ?? ''}
                    max={editingEvent.startDate || undefined}
                    required
                    onChange={(val) => setEditingEvent({ ...editingEvent, registrationOpenDate: val })}
                  />
                  <DateOnlyField
                    id="edit-reg-close-date"
                    label="Registration Closing"
                    value={editingEvent.registrationCloseDate ?? ''}
                    min={editingEvent.registrationOpenDate || undefined}
                    max={editingEvent.startDate || undefined}
                    required
                    error={
                      editingEvent.registrationCloseDate && editingEvent.registrationOpenDate && editingEvent.registrationCloseDate < editingEvent.registrationOpenDate
                        ? 'Closing Date cannot be earlier than Opening Date.'
                        : editingEvent.registrationCloseDate && editingEvent.startDate && editingEvent.registrationCloseDate > editingEvent.startDate
                        ? 'Closing Date must be on or before Event Start Date.'
                        : undefined
                    }
                    onChange={(val) => setEditingEvent({ ...editingEvent, registrationCloseDate: val })}
                  />
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5 flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[#7047F5]" /> 5. Automatic Check-in
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold text-[#747895]">Check-in Opening</p>
                    <p className="mt-1 text-sm font-semibold text-[#171936]">
                      {hasAutoSchedule ? formatDateTime(liveEvent.checkInOpenAt) : 'Pending Program Schedule'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold text-[#747895]">Check-in Closing</p>
                    <p className="mt-1 text-sm font-semibold text-[#171936]">
                      {hasAutoSchedule ? formatDateTime(liveEvent.checkInCloseAt) : 'Pending Program Schedule'}
                    </p>
                  </div>
                </div>
                <ProgramScheduleSection
                  sessionToken={sessionToken}
                  eventId={liveEvent._id}
                  eventStartDate={editingEvent.startDate}
                  eventEndDate={editingEvent.endDate}
                  checkInOpenAt={liveEvent.checkInOpenAt}
                  checkInCloseAt={liveEvent.checkInCloseAt}
                  programStartAt={liveEvent.programStartAt}
                  onChanged={(msg) => setToast({ type: 'success', text: msg })}
                />
              </section>

              <section className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[#17145C] border-b border-[#E8E8F5] pb-1.5">
                  6. Payment &amp; Ticket Configuration
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="hc-label">Entry Type</label>
                    <div className="flex gap-3 pt-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                        <input
                          type="radio"
                          name="editRegType"
                          checked={editingEvent.registrationType === 'free'}
                          onChange={() => setEditingEvent({ ...editingEvent, registrationType: 'free', feeInr: 0 })}
                        />
                        Free
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                        <input
                          type="radio"
                          name="editRegType"
                          checked={editingEvent.registrationType === 'paid'}
                          onChange={() => setEditingEvent({ ...editingEvent, registrationType: 'paid', feeInr: editingEvent.feeInr > 0 ? editingEvent.feeInr : 199 })}
                        />
                        Paid
                      </label>
                    </div>
                  </div>
                  {editingEvent.registrationType === 'paid' && (
                    <div>
                      <label className="hc-label">Entry Fee (INR ₹)</label>
                      <input
                        required
                        type="number"
                        min={1}
                        className="hc-input"
                        value={editingEvent.feeInr}
                        onChange={(e) => setEditingEvent({ ...editingEvent, feeInr: Number(e.target.value) })}
                      />
                    </div>
                  )}
                  <div>
                    <label className="hc-label">Maximum Participants</label>
                    <input required type="number" min={1} className="hc-input" value={editingEvent.capacity} onChange={(e) => setEditingEvent({ ...editingEvent, capacity: Number(e.target.value) })} />
                  </div>
                </div>
                {editingEvent.registrationType === 'paid' && (
                  <div className="rounded-xl border border-[#D8CEFF] bg-[#F7F5FF] p-4 space-y-3">
                    <PaymentQrUpload
                      sessionToken={sessionToken}
                      value={editEventPayQr}
                      onChange={setEditEventPayQr}
                      onBusyChange={setEditPayQrBusy}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="hc-label">Payment Recipient Name *</label>
                        <input
                          required
                          className="hc-input"
                          value={editingEvent.payeeName ?? ''}
                          onChange={(e) => setEditingEvent({ ...editingEvent, payeeName: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="hc-label">UPI ID (optional)</label>
                        <input
                          className="hc-input"
                          value={editingEvent.upiId ?? ''}
                          onChange={(e) => setEditingEvent({ ...editingEvent, upiId: e.target.value })}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="hc-label">Payment Instructions</label>
                        <textarea
                          rows={2}
                          className="hc-input"
                          value={editingEvent.paymentInstructions ?? ''}
                          onChange={(e) => setEditingEvent({ ...editingEvent, paymentInstructions: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </form>
          );
        })()}
      </Dialog>

      {/* In-App Payment Proof Preview Modal */}
      <Dialog
        open={Boolean(previewProofPayment)}
        onClose={() => setPreviewProofPayment(null)}
        title={`Payment Proof — ${previewProofPayment?.registrationCode ?? ''}`}
        subtitle={previewProofPayment ? `${previewProofPayment.studentName} (@${previewProofPayment.studentUsername || 'student'}) • UTR: ${previewProofPayment.utrReference}` : ''}
      >
        {previewProofPayment && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] p-3 flex flex-wrap justify-between gap-2">
              <p><strong>Event:</strong> {previewProofPayment.eventTitle}</p>
              <p><strong>Entry Fee:</strong> {formatCurrencyINR(previewProofPayment.reportedAmountInr)}</p>
              <p><strong>Status:</strong> <StatusBadge status={previewProofPayment.status} /></p>
            </div>
            {previewProofPayment.proofUrl ? (
              <div className="rounded-xl border border-[#E8E8F5] bg-white p-2">
                <img
                  src={previewProofPayment.proofUrl}
                  alt={`Payment proof for ${previewProofPayment.utrReference}`}
                  className="w-full max-h-[55vh] object-contain rounded-lg"
                />
              </div>
            ) : (
              <p className="text-[#747895]">No screenshot attached.</p>
            )}
            {previewProofPayment.studentRemarks && (
              <p className="text-[#747895]"><strong>Student Remarks:</strong> {previewProofPayment.studentRemarks}</p>
            )}
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={dialogState.open}
        title={dialogState.title}
        description={dialogState.description}
        confirmLabel={dialogState.confirmLabel}
        tone={dialogState.tone}
        fields={dialogState.fields}
        onClose={() => setDialogState((prev) => ({ ...prev, open: false }))}
        onConfirm={dialogState.onConfirm}
      />
    </AppShell>
  );
};

interface FormBuilderField {
  id: string;
  label: string;
  type: 'text' | 'dropdown' | 'checkbox' | 'radio';
  required: boolean;
  options?: string[];
  placeholder?: string;
}

const RegistrationFormBuilder: React.FC<{
  events: any[];
  selectedEventId: string;
  onSelectEvent: (id: string) => void;
  sessionToken: string;
  onSave: (eventId: string, fields: FormBuilderField[]) => Promise<void>;
}> = ({ events, selectedEventId, onSelectEvent, sessionToken, onSave }) => {
  const formData = useQuery(
    api.events.getRegistrationFormAdmin,
    selectedEventId && sessionToken ? { sessionToken, eventId: selectedEventId as Id<'events'> } : 'skip'
  ) as { current?: { version: number; fields: FormBuilderField[] }; history?: { _id: string; version: number; savedAt: number }[] } | undefined;

  const [fields, setFields] = useState<FormBuilderField[]>([]);
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FormBuilderField['type']>('text');
  const [required, setRequired] = useState(true);
  const [optionsCsv, setOptionsCsv] = useState('');

  React.useEffect(() => {
    setFields(formData?.current?.fields ?? []);
  }, [formData?.current?.version, selectedEventId]);

  if (events.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        title="No Events Available"
        description="Create an event first to build its versioned dynamic registration form."
      />
    );
  }

  const addField = () => {
    if (!label.trim()) return;
    const next: FormBuilderField = {
      id: `f_${Date.now()}`,
      label: label.trim(),
      type,
      required,
      options: type === 'dropdown' || type === 'radio' ? optionsCsv.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    };
    setFields((prev) => [...prev, next]);
    setLabel('');
    setOptionsCsv('');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="hc-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171936]">Dynamic Registration Form Builder</h2>
          <p className="text-xs text-[#747895]">
            Every save creates a new immutable version while preserving past submissions.
          </p>
        </div>
        <select className="hc-input max-w-xs" value={selectedEventId} onChange={(e) => onSelectEvent(e.target.value)} aria-label="Select event">
          {events.map((ev) => (
            <option key={ev._id} value={ev._id}>{ev.title} ({ev.eventCode})</option>
          ))}
        </select>
      </div>

      <div className="hc-card p-5 space-y-4">
        <h3 className="font-display text-sm font-bold text-[#171936]">Add Field</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <input className="hc-input sm:col-span-2" placeholder="Question label (e.g. GitHub Profile URL)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <select className="hc-input" value={type} onChange={(e) => setType(e.target.value as FormBuilderField['type'])} aria-label="Field type">
            <option value="text">Text</option>
            <option value="dropdown">Dropdown</option>
            <option value="checkbox">Checkbox</option>
            <option value="radio">Radio button</option>
          </select>
          <button type="button" onClick={addField} className="hc-btn-secondary text-xs">
            <Plus className="h-3.5 w-3.5" /> Add Field
          </button>
        </div>
        {(type === 'dropdown' || type === 'radio') && (
          <input className="hc-input" placeholder="Comma-separated options (e.g. Beginner, Intermediate, Advanced)" value={optionsCsv} onChange={(e) => setOptionsCsv(e.target.value)} />
        )}
        <label className="inline-flex items-center gap-2 text-xs text-[#171936] cursor-pointer">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
          Required field
        </label>
      </div>

      <div className="hc-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#171936]">
            Current Form Fields {formData?.current ? `(v${formData.current.version})` : '(Not saved yet)'}
          </h3>
          <button type="button" onClick={() => onSave(selectedEventId, fields)} className="hc-btn-primary text-xs">
            Save New Version
          </button>
        </div>
        {fields.length === 0 ? (
          <p className="text-xs text-[#747895]">No custom fields added yet. Default student profile details are always collected.</p>
        ) : (
          <ul className="space-y-2">
            {fields.map((f, idx) => (
              <li key={f.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] px-3.5 py-2.5 text-sm">
                <div>
                  <p className="font-semibold text-[#171936]">
                    {idx + 1}. {f.label} {f.required && <span className="text-red-500">*</span>}
                  </p>
                  <p className="text-[11px] text-[#747895]">
                    Type: {f.type}{f.options?.length ? ` • Options: ${f.options.join(', ')}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFields((prev) => prev.filter((item) => item.id !== f.id))}
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  aria-label={`Remove ${f.label}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(formData?.history?.length ?? 0) > 0 && (
        <div className="hc-card p-5">
          <h3 className="font-display text-sm font-bold text-[#171936] mb-2">Version History</h3>
          <div className="flex flex-wrap gap-2">
            {formData!.history!.map((h) => (
              <span key={h._id} className="rounded-full bg-[#EDE8FF] px-3 py-1 text-xs font-semibold text-[#5B33E0]">
                v{h.version} • {formatDateTime(h.savedAt)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const CmsDraftForm: React.FC<{ initial: any; onSave: (v: any) => void }> = ({ initial, onSave }) => {
  const [form, setForm] = useState({
    companyName: initial.companyName ?? 'HUVVAN CONNECT',
    tagline: initial.tagline ?? 'Connect. Innovate. Build. Grow.',
    websiteTitle: initial.websiteTitle ?? '',
    primaryColor: initial.primaryColor ?? '#17145C',
    secondaryColor: initial.secondaryColor ?? '#7047F5',
    accentColor: initial.accentColor ?? '#3987FF',
    contactEmail: initial.contactEmail ?? '',
    contactPhone: initial.contactPhone ?? '',
    address: initial.address ?? '',
    socialLinks: initial.socialLinks ?? { github: '', linkedin: '', x: '', instagram: '' },
    termsText: initial.termsText ?? '',
    privacyText: initial.privacyText ?? '',
    footerText: initial.footerText ?? '',
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(form);
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <input className="hc-input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="Company Name" />
      <input className="hc-input" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} placeholder="Tagline" />
      <input className="hc-input sm:col-span-2" value={form.websiteTitle} onChange={(e) => setForm({ ...form, websiteTitle: e.target.value })} placeholder="Website Title" />
      <input className="hc-input" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} placeholder="Contact Email" />
      <input className="hc-input" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="Contact Phone" />
      <input className="hc-input sm:col-span-2" value={form.footerText} onChange={(e) => setForm({ ...form, footerText: e.target.value })} placeholder="Footer Text" />
      <div className="sm:col-span-2">
        <button type="submit" className="hc-btn-secondary text-xs">Save Draft</button>
      </div>
    </form>
  );
};

