import React, { useRef, useState } from 'react';
import { useMutation } from 'convex/react';
import { AlertCircle, CheckCircle2, QrCode, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { api } from '../lib/api';
import type { Id } from '../../../backend/convex/_generated/dataModel';
import { MAX_BANNER_BYTES, validateBannerFileMeta } from '../../../backend/convex/lib/eventSchedule';

export interface UploadedPaymentQrState {
  storageId?: Id<'_storage'>;
  previewUrl?: string | null;
  fileName?: string;
  isNewUpload?: boolean;
}

interface PaymentQrUploadProps {
  sessionToken: string;
  value: UploadedPaymentQrState | null;
  onChange: (next: UploadedPaymentQrState | null) => void;
  onBusyChange?: (busy: boolean) => void;
}

export const PaymentQrUpload: React.FC<PaymentQrUploadProps> = ({
  sessionToken,
  value,
  onChange,
  onBusyChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const generateUrl = useMutation(api.payments.generatePaymentQrUploadUrl);
  const registerQr = useMutation(api.payments.registerPaymentQr);
  const discardQr = useMutation(api.payments.discardUnusedPaymentQr);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const uploadFile = async (file: File) => {
    setError(null);
    setStatusMsg(null);
    try {
      validateBannerFileMeta({
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
      });
    } catch (err: any) {
      setError(err?.message ?? 'Invalid QR image file.');
      return;
    }
    if (file.size > MAX_BANNER_BYTES) {
      setError('Payment QR image must not exceed 5 MB.');
      return;
    }

    setUploading(true);
    setProgress(10);
    onBusyChange?.(true);
    try {
      const uploadUrl = await generateUrl({ sessionToken });
      const storageId = await new Promise<Id<'_storage'>>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', uploadUrl, true);
        xhr.setRequestHeader('Content-Type', file.type);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setProgress(Math.min(90, Math.max(15, Math.round((ev.loaded / ev.total) * 90))));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText).storageId as Id<'_storage'>);
            } catch {
              reject(new Error('Invalid storage response.'));
            }
          } else {
            reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
          }
        };
        xhr.onerror = () => reject(new Error('Network error during QR upload.'));
        xhr.send(file);
      });

      setProgress(95);
      const res = await registerQr({
        sessionToken,
        storageId,
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
      });

      if (value?.isNewUpload && value.storageId && value.storageId !== res.storageId) {
        await discardQr({ sessionToken, storageId: value.storageId }).catch(() => {});
      }

      onChange({
        storageId: res.storageId,
        previewUrl: res.url,
        fileName: res.fileName,
        isNewUpload: true,
      });
      setProgress(100);
      setStatusMsg('Payment QR uploaded.');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to upload Payment QR.');
      setProgress(0);
    } finally {
      setUploading(false);
      onBusyChange?.(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setStatusMsg(null);
    if (value?.isNewUpload && value.storageId) {
      await discardQr({ sessionToken, storageId: value.storageId }).catch(() => {});
    }
    onChange(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-2">
      <label className="hc-label !text-[#F5F5F5]">Payment QR Code Upload (PNG, JPG, or JPEG)</label>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
        className="sr-only"
        aria-label="Upload event payment QR code"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadFile(f);
          e.target.value = '';
        }}
      />

      {value?.previewUrl ? (
        <div className="rounded-xl border border-[rgba(212,175,55,0.25)] bg-[#1C1C1C] p-3 flex flex-col sm:flex-row items-center gap-4">
          <div className="h-32 w-32 shrink-0 rounded-lg border border-[rgba(212,175,55,0.3)] bg-white p-1.5 flex items-center justify-center overflow-hidden">
            <img src={value.previewUrl} alt="Event Payment QR preview" className="h-full w-full object-contain" />
          </div>
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <p className="text-xs font-semibold text-[#F5F5F5] truncate">{value.fileName ?? 'Uploaded Payment QR'}</p>
            <p className="text-[11px] text-[#A1A1AA]">
              Shown exclusively to students registering for this paid event. Distinct from entry ticket QR codes.
            </p>
            <div className="flex flex-wrap justify-center sm:justify-start gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[rgba(212,175,55,0.35)] bg-[#141414] hover:border-[#D4AF37] hover:bg-[#222222] text-[#F5DE91] font-semibold text-xs py-1.5 px-3 min-h-[2rem] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Replace QR
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleRemove}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-[#2A1517] hover:border-red-400 hover:bg-[#3A1B1E] text-red-300 font-semibold text-xs py-1.5 px-3 min-h-[2rem] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove QR
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-[rgba(212,175,55,0.3)] bg-[#1C1C1C] hover:border-[#D4AF37] hover:bg-[#181818] px-4 py-5 flex flex-col items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
        >
          {uploading ? <UploadCloud className="h-6 w-6 text-[#D4AF37] animate-pulse" /> : <QrCode className="h-6 w-6 text-[#D4AF37]" />}
          <span className="text-xs font-semibold text-[#F5F5F5]">
            {uploading ? `Uploading QR… ${progress}%` : 'Click to upload UPI Payment QR Code'}
          </span>
          <span className="text-[11px] text-[#A1A1AA]">PNG, JPG, or JPEG. Max size: 5 MB.</span>
        </button>
      )}

      {statusMsg && !error && (
        <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" /> {statusMsg}
        </p>
      )}
      {error && (
        <p className="flex items-center gap-1 text-[11px] font-medium text-red-400">
          <AlertCircle className="h-3.5 w-3.5" /> {error}
        </p>
      )}
    </div>
  );
};

