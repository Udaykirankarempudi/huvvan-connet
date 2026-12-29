import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Search,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Id } from '../../../backend/convex/_generated/dataModel';
import { downloadCsv, formatCurrencyINR, formatDate } from '../lib/format';
import { StatCard } from './StatCard';
import { StatusBadge } from './StatusBadge';
import { Dialog } from './Dialog';

interface AdminStudentsManagerProps {
  sessionToken: string;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export const AdminStudentsManager: React.FC<AdminStudentsManagerProps> = ({
  sessionToken,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [pageSize, setPageSize] = useState<number>(25);
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([null]);
  const [selectedUserId, setSelectedUserId] = useState<Id<'users'> | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  const analytics = useQuery(api.studentAdmin.getStudentAnalytics, { sessionToken }) as any;
  const pageData = useQuery(api.studentAdmin.listStudentsPaginated, {
    sessionToken,
    search: search.trim() || undefined,
    status: statusFilter,
    sort,
    cursor: currentCursor,
    limit: pageSize,
  }) as any;
  const details = useQuery(
    api.studentAdmin.getStudentDetailsAdmin,
    selectedUserId ? { sessionToken, userId: selectedUserId } : 'skip'
  ) as any;
  const exportRows = useQuery(api.studentAdmin.exportStudentsCsvAdmin, {
    sessionToken,
    status: statusFilter,
  }) as any[] | undefined;

  const setStudentStatus = useMutation(api.studentAdmin.setStudentStatusAdmin);
  const reconcileAggregates = useMutation(api.studentAdmin.reconcileStudentAggregatesAdmin);
  const migrateStudentIds = useMutation(api.studentAdmin.migrateStudentIdsToNewFormatAdmin);
  const legacyIdCount = useQuery(api.studentAdmin.countLegacyStudentIdsAdmin, { sessionToken }) as
    | { eligible: number }
    | undefined;
  const [reconciling, setReconciling] = useState(false);
  const [confirmMigrateOpen, setConfirmMigrateOpen] = useState(false);
  const [migratingIds, setMigratingIds] = useState(false);
  const [migrateProgress, setMigrateProgress] = useState(0);

  const handleMigrateIds = async () => {
    if (migratingIds) return;
    setMigratingIds(true);
    setMigrateProgress(0);
    try {
      let totalMigrated = 0;
      for (let i = 0; i < 20; i++) {
        const res: any = await migrateStudentIds({ sessionToken, batchSize: 100 });
        totalMigrated += res.migratedCount ?? 0;
        setMigrateProgress(totalMigrated);
        if (!res.migratedCount) break;
      }
      setConfirmMigrateOpen(false);
      onNotify({
        type: 'success',
        text: `Migrated ${totalMigrated} Student ID(s) to HC-S{YEAR}-{SEQ} format.`,
      });
    } catch (err: any) {
      onNotify({ type: 'error', text: err?.message ?? 'Could not migrate Student IDs.' });
    } finally {
      setMigratingIds(false);
    }
  };

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      let cursor: string | null = null;
      let reset = true;
      let totalProcessed = 0;
      while (true) {
        const res: any = await reconcileAggregates({
          sessionToken,
          reset,
          cursor,
          batchSize: 500,
        });
        reset = false;
        if (res.resetPending) continue;
        totalProcessed += res.processed;
        if (res.isDone) break;
        cursor = res.continueCursor;
      }
      onNotify({ type: 'success', text: `Analytics reconciled (${totalProcessed} Student record(s)).` });
    } catch (err: any) {
      onNotify({ type: 'error', text: err?.message ?? 'Could not reconcile Student analytics.' });
    } finally {
      setReconciling(false);
    }
  };

  const resetPagination = () => setCursorStack([null]);

  const handleToggleStatus = async (userId: Id<'users'>, currentStatus: string) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    setBusyId(userId);
    try {
      const res = await setStudentStatus({
        sessionToken,
        userId,
        status: nextStatus,
      });
      onNotify({
        type: 'success',
        text:
          nextStatus === 'suspended'
            ? `Student suspended (${res.revokedSessions} session(s) revoked).`
            : 'Student account reactivated.',
      });
    } catch (err: any) {
      onNotify({ type: 'error', text: err?.message ?? 'Could not update Student status.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (!exportRows || exportRows.length === 0) {
      onNotify({ type: 'error', text: 'No Student records available to export.' });
      return;
    }
    downloadCsv(
      'huvvan-students.csv',
      ['Student ID', 'Full Name', 'Login Name', 'College', 'Department', 'Year', 'Status', 'Registered At'],
      exportRows.map((r) => [
        r.studentId,
        r.fullName,
        r.loginName,
        r.institution,
        r.department,
        r.academicYear,
        r.status,
        r.registeredAt,
      ])
    );
  };

  const items: any[] = pageData?.items ?? [];
  const startIndex = (cursorStack.length - 1) * pageSize;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171936]">Student Management</h2>
          <p className="text-xs text-[#747895]">
            Search, filter, inspect, and manage registered Student accounts at scale.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(legacyIdCount?.eligible ?? 0) > 0 && (
            <button
              type="button"
              disabled={migratingIds}
              onClick={() => setConfirmMigrateOpen(true)}
              className="hc-btn-secondary text-xs disabled:opacity-50"
            >
              {migratingIds ? `Migrating (${migrateProgress})…` : `Migrate Student IDs (${legacyIdCount?.eligible})`}
            </button>
          )}
          <button
            type="button"
            disabled={reconciling}
            onClick={() => void handleReconcile()}
            className="hc-btn-secondary text-xs disabled:opacity-50"
          >
            {reconciling ? 'Syncing…' : 'Sync Analytics'}
          </button>
          <button type="button" onClick={handleExportCsv} className="hc-btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Analytics Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Students" value={analytics?.total ?? 0} icon={Users} />
        <StatCard label="Active" value={analytics?.active ?? 0} icon={UserCheck} />
        <StatCard label="Suspended" value={analytics?.suspended ?? 0} icon={UserMinus} />
        <StatCard label="New (30 days)" value={analytics?.recent30d ?? 0} icon={Users} />
      </div>

      {/* Server-side Search, Filters & Page Size */}
      <div className="hc-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#747895]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              resetPagination();
            }}
            placeholder="Search by Student ID (HC-STU-...) or Full Name"
            className="hc-input pl-9 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as any);
            resetPagination();
          }}
          className="hc-input w-auto text-xs"
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as any);
            resetPagination();
          }}
          className="hc-input w-auto text-xs"
          aria-label="Sort Students"
        >
          <option value="newest">Latest Registered</option>
          <option value="oldest">Oldest Registered</option>
        </select>
        <select
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value));
            resetPagination();
          }}
          className="hc-input w-auto text-xs"
          aria-label="Page size"
        >
          <option value={25}>25 / page</option>
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
        </select>
      </div>

      {/* Paginated Student Table */}
      <div className="hc-table-wrap">
        <table className="hc-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Student ID</th>
              <th>Full Name</th>
              <th>College</th>
              <th>Department</th>
              <th>Year</th>
              <th>Registered</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageData === undefined ? (
              <tr>
                <td colSpan={9} className="text-center text-xs text-[#747895] py-8">
                  Loading Students…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center text-xs text-[#747895] py-8">
                  No Student records match the current filter.
                </td>
              </tr>
            ) : (
              items.map((s, idx) => (
                <tr key={s._id}>
                  <td className="text-xs text-[#747895]">{startIndex + idx + 1}</td>
                  <td className="font-mono text-xs font-semibold text-[#171936]">{s.studentId}</td>
                  <td className="font-semibold text-[#171936]">{s.fullName}</td>
                  <td className="text-xs text-[#747895]">{s.institution || '—'}</td>
                  <td className="text-xs text-[#747895]">{s.department || '—'}</td>
                  <td className="text-xs text-[#747895]">{s.academicYear || '—'}</td>
                  <td className="text-xs text-[#747895]">{formatDate(s.createdAt)}</td>
                  <td>
                    <StatusBadge status={s.status} />
                  </td>
                  <td>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedUserId(s._id)}
                        className="hc-btn-secondary text-xs py-1 px-2"
                        title="View Student details"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s._id}
                        onClick={() => void handleToggleStatus(s._id, s.status)}
                        className="hc-btn-secondary text-xs py-1 px-2"
                      >
                        {s.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Cursor Pagination Controls */}
      <div className="flex items-center justify-between text-xs text-[#747895]">
        <span>Page {cursorStack.length}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={cursorStack.length <= 1}
            onClick={() => setCursorStack((stack) => stack.slice(0, -1))}
            className="hc-btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Previous
          </button>
          <button
            type="button"
            disabled={!pageData || pageData.isDone || !pageData.continueCursor}
            onClick={() => {
              if (pageData?.continueCursor) {
                setCursorStack((stack) => [...stack, pageData.continueCursor]);
              }
            }}
            className="hc-btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Confirm Student ID Migration Dialog */}
      <Dialog
        open={confirmMigrateOpen}
        onClose={() => !migratingIds && setConfirmMigrateOpen(false)}
        title="Migrate Student IDs"
        subtitle={`${legacyIdCount?.eligible ?? 0} eligible existing Student record(s)`}
      >
        <div className="space-y-4 text-xs text-[#747895]">
          <p>
            This will update eligible existing public Student IDs in place to the new{' '}
            <strong className="font-mono text-[#171936]">HC-S2026-XX</strong> format.
            Internal IDs, login credentials, previous ID lookups, registrations, payments,
            tickets, and attendance records will all be preserved.
          </p>
          {migratingIds && (
            <p className="font-semibold text-[#7047F5]">
              Migrated so far: {migrateProgress} record(s)…
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={migratingIds}
              onClick={() => setConfirmMigrateOpen(false)}
              className="hc-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={migratingIds}
              onClick={() => void handleMigrateIds()}
              className="hc-btn-primary text-xs"
            >
              {migratingIds ? 'Migrating…' : 'Confirm Migration'}
            </button>
          </div>
        </div>
      </Dialog>

      {/* Student Details Modal */}
      <Dialog
        open={Boolean(selectedUserId)}
        onClose={() => setSelectedUserId(null)}
        title={details?.student ? details.student.fullName : 'Student Details'}
        subtitle={details?.student ? `${details.student.studentId} • ${details.student.status}` : ''}
      >
        {!details ? (
          <p className="text-xs text-[#747895] py-4">Loading Student record…</p>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F7F7FF] p-3.5 border border-[#E8E8F5]">
              <div>
                <span className="text-[#747895]">Login Name</span>
                <div className="font-semibold text-[#171936]">{details.student.loginName}</div>
              </div>
              <div>
                <span className="text-[#747895]">Registered</span>
                <div className="font-semibold text-[#171936]">{formatDate(details.student.createdAt)}</div>
              </div>
              <div>
                <span className="text-[#747895]">College</span>
                <div className="font-semibold text-[#171936]">{details.student.institution || '—'}</div>
              </div>
              <div>
                <span className="text-[#747895]">Department / Year</span>
                <div className="font-semibold text-[#171936]">
                  {[details.student.department, details.student.academicYear].filter(Boolean).join(' • ') || '—'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-lg border border-[#E8E8F5] p-2.5">
                <div className="text-lg font-bold text-[#171936]">{details.registrations.length}</div>
                <div className="text-[11px] text-[#747895]">Registrations</div>
              </div>
              <div className="rounded-lg border border-[#E8E8F5] p-2.5">
                <div className="text-lg font-bold text-[#171936]">{details.payments.length}</div>
                <div className="text-[11px] text-[#747895]">Payments</div>
              </div>
              <div className="rounded-lg border border-[#E8E8F5] p-2.5">
                <div className="text-lg font-bold text-[#171936]">{details.tickets.length}</div>
                <div className="text-[11px] text-[#747895]">Tickets</div>
              </div>
              <div className="rounded-lg border border-[#E8E8F5] p-2.5">
                <div className="text-lg font-bold text-[#171936]">{details.attendance.length}</div>
                <div className="text-[11px] text-[#747895]">Attendance</div>
              </div>
            </div>

            {details.registrations.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="font-semibold text-[#171936]">Recent Registrations</h3>
                <div className="divide-y divide-[#E8E8F5] rounded-xl border border-[#E8E8F5]">
                  {details.registrations.slice(0, 5).map((r: any) => (
                    <div key={r._id} className="flex items-center justify-between px-3 py-2">
                      <span className="font-mono font-medium">{r.registrationCode}</span>
                      <span>{r.feeSnapshotInr > 0 ? formatCurrencyINR(r.feeSnapshotInr) : 'Free'}</span>
                      <StatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
};

