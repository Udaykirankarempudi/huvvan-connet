import React, { useId, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Search } from 'lucide-react';

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }) => {
  const base =
    variant === 'primary'
      ? 'hc-btn-primary'
      : variant === 'secondary'
      ? 'hc-btn-secondary'
      : variant === 'danger'
      ? 'hc-btn-danger'
      : 'inline-flex items-center justify-center gap-1.5 rounded-lg text-[#747895] hover:bg-[#F7F7FF] hover:text-[#171936] transition-colors cursor-pointer';
  const sz = size === 'sm' ? 'text-xs py-1.5 px-3 min-h-[2rem]' : '';
  return <button type={type} className={`${base} ${sz} ${className}`} {...props} />;
};

export const PasswordInput: React.FC<
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { label?: string }
> = ({ label, id, className = '', ...props }) => {
  const generated = useId();
  const inputId = id ?? generated;
  const [visible, setVisible] = useState(false);

  return (
    <div>
      {label && (
        <label className="hc-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={`hc-input pr-10 ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#747895] hover:bg-[#F7F7FF] hover:text-[#171936] cursor-pointer"
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
};

export const SearchInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, placeholder = 'Search…', className = '' }) => (
  <div className={`relative ${className}`}>
    <Search className="h-4 w-4 text-[#747895] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="hc-input pl-9"
    />
  </div>
);

export const CheckboxField: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  id?: string;
}> = ({ label, checked, onChange, id }) => {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <label htmlFor={fieldId} className="inline-flex items-center gap-2 text-sm text-[#171936] cursor-pointer select-none">
      <input
        id={fieldId}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-[#CFCDE8] text-[#7047F5] focus:ring-[#7047F5]"
      />
      <span>{label}</span>
    </label>
  );
};

export const Tabs: React.FC<{
  items: { id: string; label: string; count?: number; badge?: number }[];
  activeId: string;
  onChange: (id: string) => void;
  badgeVariant?: 'default' | 'royal-gold';
}> = ({ items, activeId, onChange, badgeVariant = 'default' }) => (
  <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E8E8F5] bg-white p-1" role="tablist">
    {items.map((item) => {
      const active = item.id === activeId;
      const showUnreadBadge = typeof item.badge === 'number' && item.badge > 0;
      const unreadLabel = showUnreadBadge ? (item.badge! > 99 ? '99+' : String(item.badge)) : '';
      return (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(item.id)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            active ? 'bg-[#17145C] text-white' : 'text-[#747895] hover:bg-[#F7F7FF] hover:text-[#171936]'
          }`}
        >
          <span>{item.label}</span>
          {showUnreadBadge ? (
            <span
              data-testid={`tab-unread-badge-${item.id}`}
              aria-label={`${unreadLabel} unread`}
              className={
                badgeVariant === 'royal-gold'
                  ? 'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#D4AF37] px-1.5 text-[10px] font-bold leading-none text-[#080809] tabular-nums'
                  : `inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#EDE8FF] text-[#7047F5]'
                    }`
              }
            >
              {unreadLabel}
            </span>
          ) : (
            typeof item.count === 'number' && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-[#EDE8FF] text-[#7047F5]'}`}>
                {item.count}
              </span>
            )
          )}
        </button>
      );
    })}
  </div>
);

export const Pagination: React.FC<{
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}> = ({ page, totalPages, onPageChange }) => {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 pt-3 text-xs text-[#747895]">
      <span>
        Page <strong className="text-[#171936]">{page}</strong> of <strong className="text-[#171936]">{totalPages}</strong>
      </span>
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="hc-btn-secondary py-1.5 px-2.5 text-xs min-h-[2rem]"
          aria-label="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="hc-btn-secondary py-1.5 px-2.5 text-xs min-h-[2rem]"
          aria-label="Next page"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

