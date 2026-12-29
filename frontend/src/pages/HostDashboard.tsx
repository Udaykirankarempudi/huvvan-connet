import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { useClerk } from '@clerk/react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  KeyRound,
  LayoutDashboard,
  Printer,
  QrCode,
  Settings,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { getSessionToken, setSessionToken } from '../lib/session';
import { useUnreadSidebarBadges } from '../lib/useUnreadSidebarBadges';
import { downloadCsv, formatDateOnlyDDMMYYYY, formatDateTime, formatTime12hIst, formatTimestampIst } from '../lib/format';
import { AppShell } from '../components/AppShell';
import { SignatureHeroPanel } from '../components/dashboard/SignatureHeroPanel';
import { UnifiedMetricsStrip } from '../components/dashboard/UnifiedMetricsStrip';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
const QrScanner = React.lazy(() =>
  import('../components/QrScanner').then((m) => ({ default: m.QrScanner }))
);
import { ClerkEmailLinkCard } from '../components/ClerkEmailLinkCard';
import { SearchInput } from '../components/FormControls';
import { LoadingSkeleton, PermissionDeniedState } from '../components/States';

const RESULT_STYLE: Record<string, { bg: string; icon: any; title: string }> = {
  VALID_TICKET: { bg: 'border-emerald-300 bg-emerald-50 text-emerald-900', icon: CheckCircle2, title: 'Valid Ticket — Checked In' },
  ALREADY_CHECKED_IN: { bg: 'border-amber-300 bg-amber-50 text-amber-900', icon: AlertTriangle, title: 'Already Checked In' },
  INVALID_TICKET: { bg: 'border-red-300 bg-red-50 text-red-900', icon: XCircle, title: 'Invalid Ticket' },
  REVOKED_TICKET: { bg: 'border-red-300 bg-red-50 text-red-900', icon: XCircle, title: 'Revoked Ticket' },
  WRONG_EVENT: { bg: 'border-red-300 bg-red-50 text-red-900', icon: XCircle, title: 'Wrong Event' },
  PAYMENT_NOT_VERIFIED: { bg: 'border-amber-300 bg-amber-50 text-amber-900', icon: AlertTriangle, title: 'Payment Not Verified' },
  REGISTRATION_CANCELLED: { bg: 'border-red-300 bg-red-50 text-red-900', icon: XCircle, title: 'Registration Cancelled' },
  CHECK_IN_CLOSED: { bg: 'border-slate-300 bg-slate-100 text-slate-900', icon: AlertTriangle, title: 'Check-In Closed' },
};

interface ScanLogEntry {
  at: number;
  label: string;
  method: 'qr_scan' | 'manual_lookup';
  result: string;
  message: string;
  studentName?: string;
}

function safeRedact(raw: string): string {
  const t = raw.trim();
  if (t.toUpperCase().startsWith('HCT1.')) return '[REDACTED_QR_TOKEN]';
  return t.slice(0, 32).toUpperCase();
}

export const HostDashboard: React.FC = () => {
  const { signOut } = useClerk();
  const sessionToken = getSessionToken() ?? '';
  const me = useQuery(api.auth.me, { sessionToken });
  const assignedEvents = useQuery(api.attendance.listHostAssignedEvents, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const hostNotifications = useQuery(api.operations.listMyNotifications, sessionToken ? { sessionToken } : 'skip') as any[] | undefined;
  const logoutMutation = useMutation(api.auth.logout);
  const scanCheckIn = useMutation(api.attendance.scanAndCheckIn);

  const [tab, setTab] = useState('dashboard');
  const hostBadges = useUnreadSidebarBadges(
    sessionToken,
    hostNotifications,
    tab,
    Boolean(me && (me.role === 'host' || me.role === 'admin'))
  );
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [manualCode, setManualCode] = useState('');
  const [searchParticipant, setSearchParticipant] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState<'all' | 'checked_in' | 'not_checked_in'>('all');
  const [scanResult, setScanResult] = useState<any>(null);
  const [scanLog, setScanLog] = useState<ScanLogEntry[]>([]);
  const [processing, setProcessing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrateEnabled, setVibrateEnabled] = useState(true);
  const [isOnline, setIsOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  const activeEvent = (assignedEvents ?? []).find((e) => e._id === selectedEventId) ?? assignedEvents?.[0];
  const participants = useQuery(
    api.attendance.listHostParticipants,
    activeEvent && sessionToken ? { sessionToken, eventId: activeEvent._id } : 'skip'
  ) as any[] | undefined;

  if (!sessionToken || me === null) {
    return <PermissionDeniedState message="Sign in with an authorized Host account to access Event Check-In Operations." />;
  }
  if (!me) {
    return (
      <div className="min-h-screen bg-[#F7F7FF] p-8 max-w-4xl mx-auto">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }
  if (me.role !== 'host' && me.role !== 'admin') {
    window.location.href = '/student.html';
    return null;
  }

  const handleLogout = async () => {
    try {
      if (sessionToken) await logoutMutation({ sessionToken });
    } catch {
      // Proceed with local cleanup even if backend revocation fails
    }
    setSessionToken(null);
    try {
      await signOut();
    } catch {
      // Proceed to login screen if identity sign-out throws
    }
    window.location.href = '/host/login/';
  };

  const triggerFeedback = (success: boolean) => {
    if (vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(success ? [80] : [120, 60, 120]);
    }
    if (soundEnabled && typeof window !== 'undefined' && 'AudioContext' in window) {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = success ? 880 : 320;
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + (success ? 0.12 : 0.22));
      } catch {
        // Ignore audio policy block
      }
    }
  };

  const executeCheckIn = async (code: string, method: 'qr_scan' | 'manual_lookup') => {
    if (!activeEvent) return;
    if (!isOnline) {
      setScanResult({
        result: 'INVALID_TICKET',
        message: 'Network offline. Offline admission is disabled — reconnect to verify tickets.',
      });
      triggerFeedback(false);
      return;
    }
    setProcessing(true);
    try {
      const res = (await scanCheckIn({
        sessionToken,
        eventId: activeEvent._id,
        qrOrTicketCode: code,
        method,
      })) as any;
      setScanResult(res);
      triggerFeedback(res.result === 'VALID_TICKET');
      setScanLog((prev) => [
        {
          at: Date.now(),
          label: res.ticketCode ?? safeRedact(code),
          method,
          result: res.result,
          message: res.message,
          studentName: res.studentName,
        },
        ...prev.slice(0, 19),
      ]);
      if (method === 'manual_lookup') setManualCode('');
    } catch (err: any) {
      const msg = err?.message ?? 'Check-in failed.';
      setScanResult({ result: 'INVALID_TICKET', message: msg });
      triggerFeedback(false);
      setScanLog((prev) => [
        { at: Date.now(), label: safeRedact(code), method, result: 'INVALID_TICKET', message: msg },
        ...prev.slice(0, 19),
      ]);
    } finally {
      setProcessing(false);
    }
  };

  const windowState = activeEvent
    ? activeEvent.checkInStatus === 'cancelled'
      ? 'Event Cancelled — Check-in disabled'
      : activeEvent.checkInStatus === 'completed'
      ? 'Event Completed — Check-in closed'
      : activeEvent.checkInStatus === 'pending_schedule'
      ? 'Check-in unavailable — Pending Program Schedule'
      : activeEvent.checkInStatus === 'not_open'
      ? activeEvent.checkInOpenAt
        ? `Check-in has not opened yet. Opens ${formatDateTime(activeEvent.checkInOpenAt)}`
        : 'Check-in has not opened yet.'
      : activeEvent.checkInStatus === 'closed'
      ? activeEvent.checkInCloseAt
        ? `Check-in is closed. The program started at ${formatDateTime(activeEvent.checkInCloseAt)}`
        : 'Check-in is closed. The program has started.'
      : activeEvent.checkInStatus === 'open'
      ? `Check-in Open (until ${formatDateTime(activeEvent.checkInCloseAt)})`
      : activeEvent.checkInMessage || 'Check-in status unavailable'
    : '';

  const filteredParticipants = (participants ?? []).filter((p) => {
    if (attendanceFilter === 'checked_in' && !p.checkedInAt) return false;
    if (attendanceFilter === 'not_checked_in' && p.checkedInAt) return false;
    if (!searchParticipant.trim()) return true;
    const q = searchParticipant.toLowerCase();
    return p.ticketCode.toLowerCase().includes(q) || p.studentName.toLowerCase().includes(q);
  });

  return (
    <AppShell
      title="Host Operations"
      subtitle="Event-entry QR scanner & atomic one-time check-in"
      role={me.role}
      userName={me.fullName}
      userEmail={me.email}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={handleLogout}
      headerActions={
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
          }`}
        >
          {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {isOnline ? 'Online' : 'Offline'}
        </span>
      }
      navItems={[
        { id: 'dashboard', label: 'Host Dashboard', icon: LayoutDashboard },
        { id: 'events', label: 'Assigned Events', icon: Calendar, badge: hostBadges.events },
        { id: 'attendance', label: 'Attendance', icon: ClipboardCheck, badge: hostBadges.attendance },
        { id: 'reports', label: 'Reports', icon: BarChart3 },
        { id: 'settings', label: 'Settings', icon: Settings },
      ]}
    >
      {!isOnline && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800" role="alert">
          You are offline. QR verification and attendance check-in are paused until connectivity is restored.
        </div>
      )}

      {tab === 'settings' ? (
        <div className="space-y-6">
          <ClerkEmailLinkCard sessionToken={sessionToken} />
          <div className="hc-card p-6 max-w-xl space-y-4">
            <h2 className="font-display text-lg font-bold text-[#171936]">Host Account &amp; Scanner Preferences</h2>
            <div className="text-sm space-y-1">
              <p><strong>Name:</strong> {me.fullName}</p>
              <p><strong>Email:</strong> {me.email}</p>
              <p><strong>Assigned Events:</strong> {(assignedEvents ?? []).length}</p>
              <p><strong>MFA Status:</strong> <StatusBadge status={me.mfaEnabled ? 'verified' : 'pending'} label={me.mfaEnabled ? 'Enabled' : 'Not Enrolled'} /></p>
            </div>
            <div className="pt-3 border-t border-[#E8E8F5] space-y-2.5 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} />
                Enable audio feedback beep on scan
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vibrateEnabled} onChange={(e) => setVibrateEnabled(e.target.checked)} />
                Enable vibration feedback (mobile devices)
              </label>
            </div>
            <a href="/host/login/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7047F5] hover:underline">
              <KeyRound className="h-3.5 w-3.5" /> Password Recovery
            </a>
          </div>
        </div>
      ) : !activeEvent ? (
        <EmptyState
          icon={Calendar}
          title="No events assigned yet."
          description="Ask an administrator to assign an event to your host account."
        />
      ) : (
        <div className="space-y-6">
          <div className="hc-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {activeEvent.resolvedBannerUrl && (
                <img
                  src={activeEvent.resolvedBannerUrl}
                  alt={activeEvent.title}
                  className="h-12 w-20 rounded-lg object-cover border border-[#E8E8F5] shrink-0 hidden sm:block"
                />
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#747895]">Active Assigned Event</p>
                <p className="font-display text-lg font-bold text-[#171936] truncate">{activeEvent.title}</p>
                {activeEvent.programStartTime && (
                  <p className="text-xs text-[#747895] mt-0.5">
                    {activeEvent.programDate ? `${formatDateOnlyDDMMYYYY(activeEvent.programDate)} • ` : ''}
                    {formatTime12hIst(activeEvent.programStartTime)}
                    {activeEvent.programEndTime ? ` – ${formatTime12hIst(activeEvent.programEndTime)}` : ''}
                  </p>
                )}
                <p
                  className={`text-xs font-medium mt-0.5 ${
                    activeEvent.checkInStatus === 'open'
                      ? 'text-emerald-700'
                      : activeEvent.checkInStatus === 'pending_schedule'
                      ? 'text-amber-700'
                      : 'text-[#7047F5]'
                  }`}
                >
                  {windowState}
                </p>
              </div>
            </div>
            <select
              value={activeEvent._id}
              onChange={(e) => { setSelectedEventId(e.target.value); setScanResult(null); }}
              className="hc-input max-w-xs min-h-[44px]"
              aria-label="Select assigned event"
            >
              {(assignedEvents ?? []).map((e) => (
                <option key={e._id} value={e._id}>{e.title} ({e.eventCode})</option>
              ))}
            </select>
          </div>

          {tab === 'dashboard' && (
            <>
              <SignatureHeroPanel
                eyebrow="Event Operations"
                heading={
                  <>
                    Live Check-In <span className="rmd-text-gold">Console.</span>
                  </>
                }
                description={`${activeEvent.title} — validate tickets, track live attendance, and coordinate event entry seamlessly.`}
                artworkSrc="/assets/metallic/host-nodes.jpg"
                artworkAlt=""
                actions={
                  <button type="button" onClick={() => setTab('attendance')} className="hc-btn-secondary px-4 py-2.5 text-xs">
                    <BarChart3 className="h-4 w-4" /> View Attendance Log
                  </button>
                }
              />

              <UnifiedMetricsStrip
                title="Assigned Event Statistics"
                columns={4}
                items={[
                  { label: 'Eligible Tickets', value: activeEvent.eligibleCount, icon: Users, tone: 'silver' },
                  { label: 'Checked In', value: activeEvent.checkedInCount, icon: CheckCircle2, tone: 'success' },
                  { label: 'Remaining', value: activeEvent.remainingCount, icon: QrCode, tone: 'warning' },
                  { label: 'Attendance %', value: `${activeEvent.attendancePct}%`, icon: BarChart3, tone: 'gold' },
                ]}
              />

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="hc-card p-5 sm:p-6">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="font-display text-lg font-bold text-[#171936]">Live QR Camera Scanner</h2>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((v) => !v)}
                      className="rounded-lg border border-[#E8E8F5] p-2 text-[#747895] hover:text-[#171936] cursor-pointer"
                      aria-label={soundEnabled ? 'Mute scan sound' : 'Unmute scan sound'}
                    >
                      {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-[#747895] mb-4">Scan the Student's digital ticket to verify entry and record attendance.</p>
                  <React.Suspense
                    fallback={
                      <div className="rounded-xl border border-[#2B2D30] bg-[#101114] p-8 text-center text-xs text-[#9CA3AF]">
                        Loading QR scanner…
                      </div>
                    }
                  >
                    <QrScanner onScan={(txt) => void executeCheckIn(txt, 'qr_scan')} disabled={!isOnline} processing={processing} />
                  </React.Suspense>
                </div>

                <div className="space-y-5">
                  <div className="hc-card p-5 sm:p-6">
                    <h2 className="font-display text-lg font-bold text-[#171936] mb-1">Manual Ticket Lookup</h2>
                    <p className="text-xs text-[#747895] mb-4">Fallback verification by Ticket ID (e.g. HC-T2026-01 or legacy HC-TKT-*). Same eligibility rules apply.</p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void executeCheckIn(manualCode, 'manual_lookup');
                      }}
                      className="flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        className="hc-input font-mono uppercase min-h-[44px]"
                        placeholder="Enter Ticket ID (e.g. HC-T2026-01)"
                        value={manualCode}
                        onChange={(e) => setManualCode(e.target.value)}
                      />
                      <button type="submit" disabled={!isOnline || processing} className="hc-btn-primary shrink-0 min-h-[44px] px-5">
                        Verify &amp; Check In
                      </button>
                    </form>
                  </div>

                  {scanResult && (() => {
                    const meta = RESULT_STYLE[scanResult.result] ?? RESULT_STYLE.INVALID_TICKET;
                    const Icon = meta.icon;
                    return (
                      <div className={`rounded-2xl border-2 p-5 ${meta.bg}`} role={scanResult.result === 'VALID_TICKET' ? 'status' : 'alert'}>
                        <div className="flex items-start gap-3">
                          <Icon className="h-6 w-6 shrink-0 mt-0.5" aria-hidden="true" />
                          <div className="space-y-1.5 text-sm flex-1 min-w-0">
                            <p className="font-display font-bold text-base">{meta.title}</p>
                            <p>{scanResult.message}</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1 text-xs">
                              {scanResult.studentName && (
                                <p>Student: <strong>{scanResult.studentName}</strong></p>
                              )}
                              {scanResult.studentId && (
                                <p className="font-mono">Student ID: <strong>{scanResult.studentId}</strong></p>
                              )}
                              {scanResult.institution && (
                                <p>College Name: <strong>{scanResult.institution}</strong></p>
                              )}
                              {scanResult.registrationCode && (
                                <p className="font-mono">Registration ID: <strong>{scanResult.registrationCode}</strong></p>
                              )}
                              {scanResult.ticketCode && (
                                <p className="font-mono">Ticket ID: <strong>{scanResult.ticketCode}</strong></p>
                              )}
                              {scanResult.eventTitle && (
                                <p>Event Name: <strong>{scanResult.eventTitle}</strong></p>
                              )}
                              {scanResult.programStartTime && (
                                <p>Program Start Time: <strong>{formatTime12hIst(scanResult.programStartTime)}</strong></p>
                              )}
                              {scanResult.programEndTime && (
                                <p>Program End Time: <strong>{formatTime12hIst(scanResult.programEndTime)}</strong></p>
                              )}
                              {scanResult.checkInOpenAt && (
                                <p>Check-In Opens: <strong>{formatTimestampIst(scanResult.checkInOpenAt)}</strong></p>
                              )}
                              {scanResult.checkInStatus && (
                                <p>Check-In Status: <strong className="uppercase">{String(scanResult.checkInStatus).replace(/_/g, ' ')}</strong></p>
                              )}
                              {scanResult.paymentStatus && (
                                <p>Payment Status: <strong className="uppercase">{String(scanResult.paymentStatus).replace(/_/g, ' ')}</strong></p>
                              )}
                              <p>
                                Attendance Status:{' '}
                                <strong>
                                  {scanResult.result === 'VALID_TICKET'
                                    ? 'Checked In'
                                    : scanResult.result === 'ALREADY_CHECKED_IN'
                                    ? 'Already Checked In'
                                    : 'Not Checked In'}
                                </strong>
                              </p>
                              {scanResult.checkedInAt && (
                                <p>Check-in Time: <strong>{formatDateTime(scanResult.checkedInAt)}</strong></p>
                              )}
                            </div>
                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={() => setScanResult(null)}
                                className="inline-flex items-center rounded-lg bg-white/80 hover:bg-white px-3 py-1.5 text-xs font-semibold text-current border border-current/20 cursor-pointer"
                              >
                                Scan Next Ticket
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="hc-card p-5">
                    <h3 className="font-display text-sm font-bold text-[#171936] mb-2">Recent Scan Session Log (In-Memory)</h3>
                    {scanLog.length === 0 ? (
                      <p className="text-xs text-[#747895]">No scans recorded in this session yet. Raw QR tokens are never logged.</p>
                    ) : (
                      <ul className="space-y-2 text-xs max-h-60 overflow-y-auto">
                        {scanLog.map((entry, idx) => (
                          <li key={`${entry.at}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F7FF] px-3 py-2">
                            <div className="min-w-0">
                              <p className="font-mono font-semibold text-[#17145C] truncate">{entry.label}</p>
                              <p className="text-[#747895] truncate">{entry.studentName ?? entry.message}</p>
                            </div>
                            <StatusBadge status={entry.result === 'VALID_TICKET' ? 'valid' : entry.result === 'ALREADY_CHECKED_IN' ? 'pending' : 'rejected'} label={entry.result.replace(/_/g, ' ')} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'events' && (
            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr><th>Code</th><th>Event</th><th>Venue</th><th>Eligible</th><th>Checked In</th><th>Rate</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {(assignedEvents ?? []).map((e) => (
                    <tr key={e._id}>
                      <td className="font-mono text-xs font-semibold">{e.eventCode}</td>
                      <td className="font-semibold">{e.title}</td>
                      <td className="text-xs text-[#747895]">{e.venue}</td>
                      <td>{e.eligibleCount}</td>
                      <td>{e.checkedInCount}</td>
                      <td className="font-semibold text-[#7047F5]">{e.attendancePct}%</td>
                      <td><StatusBadge status={e.status} /></td>
                      <td>
                        <button type="button" onClick={() => { setSelectedEventId(e._id); setTab('dashboard'); }} className="hc-btn-primary text-xs py-1.5 px-3 min-h-[2rem]">
                          Open Scanner
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'attendance' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 items-center justify-between">
                <SearchInput value={searchParticipant} onChange={setSearchParticipant} placeholder="Search ticket ID or participant name…" className="flex-1 min-w-[220px] max-w-md" />
                <select value={attendanceFilter} onChange={(e) => setAttendanceFilter(e.target.value as any)} className="hc-input w-auto text-xs" aria-label="Filter attendance">
                  <option value="all">All Eligible</option>
                  <option value="checked_in">Checked In</option>
                  <option value="not_checked_in">Not Checked In</option>
                </select>
              </div>
              <div className="hc-table-wrap">
                <table className="hc-table">
                  <thead>
                    <tr><th>Ticket ID</th><th>Participant</th><th>Institution</th><th>Department</th><th>Status</th><th>Method</th><th>Checked In At</th></tr>
                  </thead>
                  <tbody>
                    {filteredParticipants.map((p) => (
                      <tr key={p.ticketId}>
                        <td className="font-mono text-xs font-semibold">{p.ticketCode}</td>
                        <td className="font-semibold">{p.studentName}</td>
                        <td className="text-xs text-[#747895]">{p.institution}</td>
                        <td className="text-xs text-[#747895]">{p.department}</td>
                        <td>{p.checkedInAt ? <StatusBadge status="checked_in" /> : <StatusBadge status="pending" label="Not Yet" />}</td>
                        <td className="text-xs text-[#747895]">{p.method ?? '—'}</td>
                        <td className="text-xs text-[#747895]">{p.checkedInAt ? formatDateTime(p.checkedInAt) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="hc-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#171936]">Event Attendance Report</h2>
                  <p className="text-xs text-[#747895]">Generated {formatDateTime(Date.now())} • Assigned events only, zero payment or secret data.</p>
                </div>
                <div className="flex flex-wrap gap-2 no-print">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `huvvan-attendance-${activeEvent.eventCode}.csv`,
                        ['Ticket ID', 'Participant', 'Institution', 'Department', 'Status', 'Checked In At', 'Method'],
                        (participants ?? []).map((p) => [
                          p.ticketCode,
                          p.studentName,
                          p.institution,
                          p.department,
                          p.checkedInAt ? 'Checked In' : 'Not Checked In',
                          p.checkedInAt ? formatDateTime(p.checkedInAt) : '',
                          p.method ?? '',
                        ])
                      )
                    }
                    className="hc-btn-secondary text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                  <button type="button" onClick={() => window.print()} className="hc-btn-primary text-xs">
                    <Printer className="h-3.5 w-3.5" /> Print / PDF
                  </button>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="rounded-xl bg-[#F7F7FF] p-4"><p className="text-xs text-[#747895]">Eligible</p><p className="font-display text-2xl font-bold">{activeEvent.eligibleCount}</p></div>
                <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">Checked In</p><p className="font-display text-2xl font-bold text-emerald-800">{activeEvent.checkedInCount}</p></div>
                <div className="rounded-xl bg-amber-50 p-4"><p className="text-xs text-amber-700">Remaining</p><p className="font-display text-2xl font-bold text-amber-800">{activeEvent.remainingCount}</p></div>
                <div className="rounded-xl bg-[#EDE8FF] p-4"><p className="text-xs text-[#5B33E0]">Rate</p><p className="font-display text-2xl font-bold text-[#17145C]">{activeEvent.attendancePct}%</p></div>
              </div>
            </div>
          )}

        </div>
      )}
    </AppShell>
  );
};
