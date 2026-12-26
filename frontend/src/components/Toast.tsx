import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  type: 'success' | 'error' | 'info';
  text: string;
}

export const Toast: React.FC<{
  toast: ToastMessage | null;
  onDismiss: () => void;
  autoHideMs?: number;
}> = ({ toast, onDismiss, autoHideMs = 4500 }) => {
  useEffect(() => {
    if (!toast || toast.type === 'error') return;
    const timer = window.setTimeout(onDismiss, autoHideMs);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss, autoHideMs]);

  if (!toast) return null;

  const styles =
    toast.type === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : toast.type === 'error'
      ? 'border-red-200 bg-red-50 text-red-900'
      : 'border-[#D8CEFF] bg-[#EDE8FF] text-[#17145C]';

  const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      className={`fixed bottom-5 right-5 z-50 max-w-sm flex items-start gap-2.5 rounded-xl border px-4 py-3 shadow-lg text-sm font-medium no-print ${styles}`}
    >
      <Icon className="h-4.5 w-4.5 shrink-0 mt-0.5" aria-hidden="true" />
      <span className="flex-1">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded-md p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

