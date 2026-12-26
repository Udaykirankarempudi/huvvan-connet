import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  accent?: 'violet' | 'blue' | 'indigo' | 'emerald' | 'amber' | 'rose';
}

const ACCENT_MAP: Record<NonNullable<StatCardProps['accent']>, string> = {
  violet: 'bg-[#EDE8FF] text-[#7047F5]',
  blue: 'bg-[#EBF3FF] text-[#3987FF]',
  indigo: 'bg-[#E9E8F7] text-[#17145C]',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'violet',
}) => {
  return (
    <div className="hc-card hc-card-hover p-5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#747895]">{label}</p>
        <p className="mt-2 font-display text-2xl font-bold text-[#171936] tabular-nums">{value}</p>
        {hint && <p className="mt-1 text-xs text-[#747895]">{hint}</p>}
      </div>
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${ACCENT_MAP[accent]}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
    </div>
  );
};

