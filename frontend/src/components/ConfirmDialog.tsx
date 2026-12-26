import React, { useEffect, useState } from 'react';
import { Dialog } from './Dialog';

export interface ConfirmField {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'textarea' | 'password';
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
  min?: number;
  max?: number;
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  fields?: ConfirmField[];
  onClose: () => void;
  onConfirm: (values: Record<string, string>) => Promise<void> | void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  fields = [],
  onClose,
  onConfirm,
}) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const init: Record<string, string> = {};
    for (const f of fields) {
      init[f.key] = f.defaultValue ?? '';
    }
    setValues(init);
    setError('');
  }, [open, fields]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    for (const f of fields) {
      const val = (values[f.key] ?? '').trim();
      if (f.required && !val) {
        setError(`${f.label} is required.`);
        return;
      }
      if (f.type === 'number' && val) {
        const num = Number(val);
        if (Number.isNaN(num)) {
          setError(`${f.label} must be a valid number.`);
          return;
        }
        if (typeof f.min === 'number' && num < f.min) {
          setError(`${f.label} must be at least ${f.min}.`);
          return;
        }
        if (typeof f.max === 'number' && num > f.max) {
          setError(`${f.label} cannot exceed ${f.max}.`);
          return;
        }
      }
    }
    setSubmitting(true);
    try {
      await onConfirm(values);
      onClose();
    } catch (err: any) {
      setError(err?.message ?? 'Action failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={title} subtitle={description} maxWidthClass="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700" role="alert">
            {error}
          </div>
        )}
        {fields.map((f) => (
          <div key={f.key}>
            <label className="hc-label" htmlFor={`dlg-${f.key}`}>
              {f.label}
              {f.required && <span className="text-red-500"> *</span>}
            </label>
            {f.type === 'textarea' ? (
              <textarea
                id={`dlg-${f.key}`}
                rows={3}
                className="hc-input"
                placeholder={f.placeholder}
                required={f.required}
                value={values[f.key] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
              />
            ) : (
              <input
                id={`dlg-${f.key}`}
                type={f.type ?? 'text'}
                className="hc-input"
                placeholder={f.placeholder}
                required={f.required}
                min={f.min}
                max={f.max}
                step={f.type === 'number' ? '1' : undefined}
                value={values[f.key] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
              />
            )}
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="hc-btn-secondary" disabled={submitting}>
            {cancelLabel}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={tone === 'danger' ? 'hc-btn-danger' : 'hc-btn-primary'}
          >
            {submitting ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
};

