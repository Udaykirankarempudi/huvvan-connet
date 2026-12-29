import React, { useState } from 'react';
import { useMutation } from 'convex/react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';

interface StudentSecurityCardProps {
  sessionToken: string;
  me: {
    studentId?: string;
    username: string;
    loginNameKey?: string;
    fullName: string;
    createdAt: number;
  };
}

export const StudentSecurityCard: React.FC<StudentSecurityCardProps> = ({ sessionToken, me }) => {
  const changePassword = useMutation(api.studentAuth.changeMyPassword);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const studentId = me.studentId ?? me.username.toUpperCase();
  const loginName = me.loginNameKey ?? me.fullName;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!currentPassword) {
      setMessage({ type: 'error', text: 'Please enter your current password.' });
      return;
    }
    if (newPassword.length < 8) {
      setMessage({ type: 'error', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    setBusy(true);
    try {
      const res = await changePassword({
        sessionToken,
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!res.ok) {
        setMessage({ type: 'error', text: res.message });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage({
        type: 'success',
        text: 'Password updated successfully. Other active sessions have been signed out.',
      });
    } catch {
      setMessage({ type: 'error', text: 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="hc-card p-6 space-y-4 max-w-2xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDE8FF] text-[#7047F5]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#171936]">Student Identity</h2>
            <p className="text-xs text-[#747895]">Your permanent Student ID and account details.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] px-4 py-3">
            <div className="text-[11px] font-medium text-[#747895]">Student ID</div>
            <div className="font-mono font-bold text-[#171936] mt-0.5">{studentId}</div>
          </div>
          <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] px-4 py-3">
            <div className="text-[11px] font-medium text-[#747895]">Login Name</div>
            <div className="font-semibold text-[#171936] mt-0.5 break-all">{loginName}</div>
          </div>
          <div className="rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] px-4 py-3">
            <div className="text-[11px] font-medium text-[#747895]">Member Since</div>
            <div className="font-semibold text-[#171936] mt-0.5">{formatDate(me.createdAt)}</div>
          </div>
        </div>
      </div>

      <form onSubmit={handleChangePassword} className="hc-card p-6 space-y-4 max-w-2xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDE8FF] text-[#7047F5]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#171936]">Change Password</h2>
            <p className="text-xs text-[#747895]">
              Update your password. Other signed-in devices will be signed out automatically.
            </p>
          </div>
        </div>

        {message && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2 ${
              message.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
            role="alert"
          >
            {message.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="pw-current" className="hc-label">Current Password *</label>
            <div className="relative">
              <input
                id="pw-current"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                className="hc-input pr-10"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#747895] hover:text-[#171936] cursor-pointer"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pw-new" className="hc-label">New Password *</label>
            <div className="relative">
              <input
                id="pw-new"
                type={showNew ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                className="hc-input pr-10"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#747895] hover:text-[#171936] cursor-pointer"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pw-confirm" className="hc-label">Confirm New Password *</label>
            <input
              id="pw-confirm"
              type={showNew ? 'text' : 'password'}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              className="hc-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        </div>

        <button type="submit" disabled={busy} className="hc-btn-primary text-xs">
          {busy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Updating…
            </>
          ) : (
            'Update Password'
          )}
        </button>
      </form>
    </div>
  );
};
