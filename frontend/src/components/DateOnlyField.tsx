import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateOnlyDDMMYYYY } from '../lib/format';

interface DateOnlyFieldProps {
  id: string;
  label: string;
  value: string; // canonical YYYY-MM-DD
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  error?: string;
}

/**
 * Date-only calendar picker that guarantees DD/MM/YYYY visual display
 * regardless of browser locale, with a single Calendar icon and zero time inputs.
 */
export const DateOnlyField: React.FC<DateOnlyFieldProps> = ({
  id,
  label,
  value,
  onChange,
  min,
  max,
  required,
  error,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback to focus/click below
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="hc-label">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <div className="relative">
        <button
          type="button"
          onClick={openPicker}
          className={`hc-input w-full flex items-center justify-between text-left cursor-pointer ${
            error ? 'border-red-400 focus:border-red-500' : ''
          }`}
        >
          <span className={value ? 'text-[#171936] font-medium tabular-nums' : 'text-[#747895]'}>
            {value ? formatDateOnlyDDMMYYYY(value) : 'DD/MM/YYYY'}
          </span>
          <Calendar className="h-4 w-4 text-[#7047F5] shrink-0" aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          id={id}
          type="date"
          value={value}
          min={min}
          max={max}
          required={required}
          onChange={(e) => onChange(e.target.value)}
          tabIndex={-1}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer pointer-events-none"
        />
      </div>
      {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
    </div>
  );
};

