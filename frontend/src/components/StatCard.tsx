import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type StatCardAccent =
  | 'gold'
  | 'silver'
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral'
  | 'violet'
  | 'blue'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  accent?: StatCardAccent;
}

const SEMANTIC_VARIANT_MAP: Record<StatCardAccent, string> = {
  gold: 'rmd-icon-box--gold',
  violet: 'rmd-icon-box--gold',
  silver: 'rmd-icon-box--silver',
  blue: 'rmd-icon-box--silver',
  indigo: 'rmd-icon-box--neutral',
  neutral: 'rmd-icon-box--neutral',
  success: 'rmd-icon-box--success',
  emerald: 'rmd-icon-box--success',
  warning: 'rmd-icon-box--warning',
  amber: 'rmd-icon-box--warning',
  danger: 'rmd-icon-box--danger',
  rose: 'rmd-icon-box--danger',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'silver',
}) => {
  return (
    <div className="hc-card hc-card-hover rmd-stat-card p-4 sm:p-5 h-full flex items-start justify-between gap-3 sm:gap-4">
      <div className="min-w-0 flex-1 flex flex-col">
        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wide text-[#9CA3AF] leading-snug break-words">
          {label}
        </p>
        <p className="mt-2 font-display text-2xl sm:text-[1.75rem] font-extrabold text-[#F4F6F8] tabular-nums leading-tight">
          {value}
        </p>
        {hint && <p className="mt-1.5 text-xs text-[#9CA3AF] leading-snug">{hint}</p>}
      </div>
      <div
        className={`rmd-icon-box ${SEMANTIC_VARIANT_MAP[accent]} flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-[13px]`}
      >
        <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.9} aria-hidden="true" />
      </div>
    </div>
  );
};
