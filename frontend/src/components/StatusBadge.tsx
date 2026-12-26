import React from 'react';

type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'violet' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  violet: 'bg-[#EDE8FF] text-[#5B33E0] border-[#D8CEFF]',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200',
};

const STATUS_TONES: Record<string, BadgeTone> = {
  published: 'success',
  approved: 'success',
  verified: 'success',
  active: 'success',
  completed: 'info',
  checked_in: 'success',
  valid: 'success',
  issued: 'success',
  pending: 'warning',
  under_review: 'warning',
  resubmission_requested: 'warning',
  awaiting_payment: 'warning',
  registration_closed: 'neutral',
  draft: 'neutral',
  archived: 'neutral',
  rejected: 'danger',
  cancelled: 'danger',
  revoked: 'danger',
  suspended: 'danger',
  failed: 'danger',
  student: 'info',
  host: 'violet',
  admin: 'violet',
};

export function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const StatusBadge: React.FC<{ status: string; label?: string; tone?: BadgeTone }> = ({
  status,
  label,
  tone,
}) => {
  const normalized = status.toLowerCase();
  const resolvedTone = tone ?? STATUS_TONES[normalized] ?? 'neutral';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
        TONE_CLASSES[resolvedTone]
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
      {label ?? formatStatusLabel(status)}
    </span>
  );
};

