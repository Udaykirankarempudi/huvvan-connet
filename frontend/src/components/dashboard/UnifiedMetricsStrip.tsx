import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface UnifiedMetricItem {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: 'silver' | 'gold' | 'success' | 'warning' | 'danger';
  onClick?: () => void;
}

interface UnifiedMetricsStripProps {
  title?: string;
  items: UnifiedMetricItem[];
  columns?: 4 | 5;
}

export const UnifiedMetricsStrip: React.FC<UnifiedMetricsStripProps> = ({
  title,
  items,
  columns = 4,
}) => {
  return (
    <section className="sig-metrics-panel" aria-label={title || 'Metrics overview'}>
      {title && <p className="sig-metrics-title">{title}</p>}
      <div
        className={`sig-metrics-grid ${
          columns === 5 ? 'sig-metrics-grid--5' : 'sig-metrics-grid--4'
        }`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const toneClass = item.tone ? `sig-metric-tone--${item.tone}` : 'sig-metric-tone--silver';
          const content = (
            <>
              <div className="sig-metric-top">
                <Icon className={`sig-metric-icon ${toneClass}`} strokeWidth={1.75} aria-hidden="true" />
                <span className="sig-metric-label">{item.label}</span>
              </div>
              <p className={`sig-metric-value ${toneClass}`}>{item.value}</p>
              {item.hint && <p className="sig-metric-hint">{item.hint}</p>}
            </>
          );

          return item.onClick ? (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="sig-metric-cell sig-metric-cell--interactive"
            >
              {content}
            </button>
          ) : (
            <div key={item.label} className="sig-metric-cell">
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
};

