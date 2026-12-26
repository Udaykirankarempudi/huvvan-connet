import React from 'react';

export interface BarDatum {
  label: string;
  value: number;
  secondaryValue?: number;
}

export const BarChartCard: React.FC<{
  title: string;
  subtitle?: string;
  data: BarDatum[];
  primaryLabel?: string;
  emptyText?: string;
}> = ({ title, subtitle, data, primaryLabel = 'Count', emptyText = 'No backend data recorded yet.' }) => {
  const max = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="hc-card p-5">
      <div className="mb-4">
        <h3 className="font-display text-base font-bold text-[#171936]">{title}</h3>
        {subtitle && <p className="text-xs text-[#747895]">{subtitle}</p>}
      </div>
      {data.length === 0 ? (
        <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-[#E8E8F5] bg-[#F7F7FF] text-sm text-[#747895]">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((item) => {
            const pct = Math.max(3, Math.round((item.value / max) * 100));
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-[#171936] pr-3">{item.label}</span>
                  <span className="font-semibold text-[#7047F5] tabular-nums shrink-0">
                    {item.value} {primaryLabel}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEFFC]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7047F5] to-[#3987FF] transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

