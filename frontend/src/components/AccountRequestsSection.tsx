import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { Copy, KeyRound, MailPlus, RefreshCw, ShieldAlert, UserCheck, UserX } from 'lucide-react';
import { api } from '../lib/api';
import type { Id } from '../../../backend/convex/_generated/dataModel';
import { formatDateTime } from '../lib/format';
import { StatusBadge } from './StatusBadge';
import { ConfirmDialog } from './ConfirmDialog';

interface AccountRequestsSectionProps {
  sessionToken: string;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export const AccountRequestsSection: React.FC<AccountRequestsSectionProps> = ({
  sessionToken,
  onNotify,
}) => {
  const [roleFilter, setRoleFilter] = useState('host');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'primary' | 'danger';
    fields: any[];
    onConfirm: (vals: Record<string, string>) => Promise<void>;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    tone: 'primary',
    fields: [],
    onConfirm: async () => {},
  });

  const requests = useQuery(api.nameAuth.listAccountRequests, {
    sessionToken,
    roleFilter,
    statusFilter,
    search,
  }) as any[] | undefined;

  const reviewRequest = useMutation(api.nameAuth.reviewAccountRequest);
  const adminResetPassword = useMutation(api.nameAuth.adminResetPassword);

  const invitations = useQuery(api.authOrchestrator.listHostInvitations, {
    sessionToken,
  }) as any[] | undefined;
  const inviteHost = useMutation(api.authOrchestrator.inviteHostAccount);
  const revokeInvite = useMutation(api.authOrchestrator.revokeHostInvitation);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<{ email: string; url: string; expiresAt: number } | null>(null);

  const handleIssueInvite = async (fullName: string, email: string) => {
    setInviteBusy(true);
    try {
      const res = await inviteHost({ sessionToken, fullName, email });
      const url = `${window.location.origin}/host/login/?invite=${encodeURIComponent(res.inviteToken)}`;
      setLastInviteLink({ email: res.email, url, expiresAt: res.expiresAt });
      setInviteName('');
      setInviteEmail('');
      onNotify('success', `72-hour Host invitation created for ${res.email}.`);
    } catch (err: any) {
      onNotify('error', err?.message?.replace(/^.*Server Error:\s*/is, '').split('\n')[0] ?? 'Could not create Host invitation.');
    } finally {
      setInviteBusy(false);
    }
  };

  const act = async (
    userId: Id<'users'>,
    decision: 'approved' | 'rejected' | 'enabled' | 'disabled',
    reason?: string
  ) => {
    try {
      await reviewRequest({ sessionToken, userId, decision, reason });
      onNotify('success', `Account ${decision}.`);
    } catch (err: any) {
      onNotify('error', err?.message ?? 'Action failed.');
    }
  };

  return (
    <div className="hc-card p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#171936] flex items-center gap-2">
            <ShieldAlert className="h-4.5 w-4.5 text-[#7047F5]" /> Host Approval Requests &amp; Access Control
          </h3>
          <p className="text-xs text-[#747895] mt-0.5">
            Authorized Host accounts are provisioned and managed by an Administrator. Student accounts activate automatically after signup.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <input
          className="hc-input flex-1 min-w-[180px] max-w-xs text-xs py-2"
          placeholder="Search by Name or ID…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="hc-input w-auto text-xs py-2"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter by role"
        >
          <option value="all">All Roles</option>
          <option value="student">Student Requests</option>
          <option value="host">Host Requests</option>
          <option value="admin">Admin Requests</option>
        </select>
        <select
          className="hc-input w-auto text-xs py-2"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by approval status"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending Requests</option>
          <option value="approved">Approved Requests</option>
          <option value="rejected">Rejected Requests</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      <div className="hc-table-wrap">
        <table className="hc-table">
          <thead>
            <tr>
              <th>Full Name &amp; Verified Email</th>
              <th>Account ID</th>
              <th>Role</th>
              <th>Signup Date</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!requests ? (
              <tr>
                <td colSpan={6} className="text-center py-6 text-xs text-[#747895]">
                  Loading account requests…
                </td>
              </tr>
            ) : requests.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-6 text-xs text-[#747895]">
                  No accounts match the selected filters.
                </td>
              </tr>
            ) : (
              requests.map((u) => (
                <tr key={u._id}>
                  <td>
                    <p className="font-semibold text-xs text-[#171936]">{u.fullName}</p>
                    <p className="text-[11px] text-[#747895]">{u.email}</p>
                  </td>
                  <td className="font-mono text-xs">{u.internalId}</td>
                  <td>
                    <StatusBadge status={u.role} />
                  </td>
                  <td className="text-xs text-[#747895] whitespace-nowrap">
                    {formatDateTime(u.createdAt)}
                  </td>
                  <td>
                    <StatusBadge status={u.approvalStatus} />
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      {u.approvalStatus === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void act(u._id, 'approved')}
                            className="hc-btn-primary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                          >
                            <UserCheck className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDialog({
                                open: true,
                                title: `Reject ${u.fullName}`,
                                description: 'Provide a clear rejection reason for the audit log.',
                                confirmLabel: 'Reject Request',
                                tone: 'danger',
                                fields: [
                                  {
                                    key: 'reason',
                                    label: 'Reason',
                                    type: 'textarea',
                                    required: true,
                                    placeholder: 'Reason for rejection…',
                                  },
                                ],
                                onConfirm: async (vals) => {
                                  await act(u._id, 'rejected', vals.reason);
                                },
                              })
                            }
                            className="hc-btn-danger text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                          >
                            <UserX className="h-3.5 w-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {u.approvalStatus === 'approved' && u.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void act(u._id, 'disabled', 'Disabled by Administrator')}
                          className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                        >
                          Disable
                        </button>
                      )}
                      {u.status === 'suspended' && u.approvalStatus !== 'pending' && (
                        <button
                          type="button"
                          onClick={() => void act(u._id, 'enabled')}
                          className="hc-btn-primary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                        >
                          Enable
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setDialog({
                            open: true,
                            title: `Reset Password — ${u.fullName}`,
                            description: 'Sets a new temporary password and revokes all active sessions for this user.',
                            confirmLabel: 'Reset Password',
                            tone: 'primary',
                            fields: [
                              { key: 'password', label: 'New Password (min 8 chars)', type: 'password', required: true },
                              { key: 'confirmPassword', label: 'Confirm Password', type: 'password', required: true },
                            ],
                            onConfirm: async (vals) => {
                              try {
                                await adminResetPassword({
                                  sessionToken,
                                  userId: u._id,
                                  newPassword: vals.password,
                                  confirmPassword: vals.confirmPassword,
                                });
                                onNotify('success', `Password reset for ${u.fullName}.`);
                              } catch (err: any) {
                                onNotify('error', err?.message ?? 'Password reset failed.');
                              }
                            },
                          })
                        }
                        className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                      >
                        <KeyRound className="h-3 w-3" /> Reset PW
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={dialog.open}
        title={dialog.title}
        description={dialog.description}
        confirmLabel={dialog.confirmLabel}
        tone={dialog.tone}
        fields={dialog.fields}
        onClose={() => setDialog((d) => ({ ...d, open: false }))}
        onConfirm={dialog.onConfirm}
      />

      {/* Host Invitations (72h single-use, email-bound) */}
      <div className="border-t border-[#E8E8F5] pt-6 space-y-4">
        <div>
          <h4 className="font-display text-sm font-bold text-[#171936] flex items-center gap-2">
            <MailPlus className="h-4 w-4 text-[#3987FF]" /> Host Account Invitations (72-hour, Single-Use)
          </h4>
          <p className="text-xs text-[#747895] mt-0.5">
            Create individual Host invitations bound to the recipient&apos;s verified email. No permanent Admin-generated passwords.
          </p>
        </div>

        <form
          className="flex flex-wrap gap-2.5 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void handleIssueInvite(inviteName, inviteEmail);
          }}
        >
          <div className="flex-1 min-w-[160px]">
            <label className="hc-label text-[11px]">Host Full Name *</label>
            <input
              required
              className="hc-input text-xs py-2"
              placeholder="e.g. Priya Nair"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="hc-label text-[11px]">Host Email Address *</label>
            <input
              type="email"
              required
              className="hc-input text-xs py-2"
              placeholder="host@organization.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
          </div>
          <button type="submit" disabled={inviteBusy} className="hc-btn-primary text-xs py-2 px-4 min-h-[2.35rem]">
            <MailPlus className="h-3.5 w-3.5" /> {inviteBusy ? 'Creating…' : 'Create Host Invite'}
          </button>
        </form>

        {lastInviteLink && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2">
            <p className="text-xs font-semibold text-emerald-900">
              One-time invite link for {lastInviteLink.email} (expires {formatDateTime(lastInviteLink.expiresAt)}):
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              <code className="flex-1 min-w-0 truncate rounded-lg bg-white border border-emerald-200 px-2.5 py-1.5 text-[11px] text-[#171936]">
                {lastInviteLink.url}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(lastInviteLink.url);
                  onNotify('success', 'Invitation link copied to clipboard.');
                }}
                className="hc-btn-secondary text-[11px] py-1.5 px-3"
              >
                <Copy className="h-3 w-3" /> Copy Link
              </button>
            </div>
            <p className="text-[11px] text-emerald-800/80">
              Share this link privately with the Host. For security, the raw token is shown only once and is not stored in listings.
            </p>
          </div>
        )}

        <div className="hc-table-wrap">
          <table className="hc-table">
            <thead>
              <tr>
                <th>Host Name</th>
                <th>Email</th>
                <th>Status</th>
                <th>Expires</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!invitations || invitations.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-xs text-[#747895] py-4">
                    No Host invitations issued yet.
                  </td>
                </tr>
              ) : (
                invitations.map((inv) => (
                  <tr key={inv._id}>
                    <td className="font-medium text-xs text-[#171936]">{inv.fullName}</td>
                    <td className="text-xs text-[#747895]">{inv.email}</td>
                    <td><StatusBadge status={inv.status} /></td>
                    <td className="text-xs text-[#747895]">{formatDateTime(inv.expiresAt)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {inv.status === 'pending' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await revokeInvite({ sessionToken, invitationId: inv._id });
                                onNotify('success', `Revoked invitation for ${inv.email}.`);
                              } catch (err: any) {
                                onNotify('error', err?.message ?? 'Could not revoke invitation.');
                              }
                            }}
                            className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                          >
                            <UserX className="h-3 w-3" /> Revoke
                          </button>
                        )}
                        {(inv.status === 'expired' || inv.status === 'revoked') && (
                          <button
                            type="button"
                            disabled={inviteBusy}
                            onClick={() => void handleIssueInvite(inv.fullName, inv.email)}
                            className="hc-btn-secondary text-[11px] py-1 px-2.5 min-h-[1.75rem]"
                          >
                            <RefreshCw className="h-3 w-3" /> Reissue
                          </button>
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
    </div>
  );
};

