import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-2xl',
}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className={`hc-dialog ${maxWidthClass}`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="flex flex-col max-h-[90vh]">
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-[#E8E8F5] bg-white px-6 py-4 rounded-t-2xl">
          <div>
            <h2 className="font-display text-lg font-bold text-[#171936]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-[#747895]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#747895] hover:bg-[#F7F7FF] hover:text-[#171936] transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-[#E8E8F5] bg-white px-6 py-4 rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
};

