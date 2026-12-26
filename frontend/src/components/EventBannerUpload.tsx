import React, { useRef, useState } from 'react';
import { useMutation } from 'convex/react';
import { ImagePlus, RefreshCw, Trash2, UploadCloud, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import type { Id } from '../../../backend/convex/_generated/dataModel';
import { MAX_BANNER_BYTES, validateBannerFileMeta } from '../../../backend/convex/lib/eventSchedule';

export interface UploadedBannerState {
  storageId?: Id<'_storage'>;
  previewUrl?: string | null;
  fileName?: string;
  fileSizeBytes?: number;
  isNewUpload?: boolean;
}

interface EventBannerUploadProps {
  sessionToken: string;
  value: UploadedBannerState | null;
  onChange: (next: UploadedBannerState | null) => void;
  onBusyChange?: (busy: boolean) => void;
  label?: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const EventBannerUpload: React.FC<EventBannerUploadProps> = ({
  sessionToken,
  value,
  onChange,
  onBusyChange,
  label = 'Event Banner (optional)',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const generateUploadUrl = useMutation(api.events.generateBannerUploadUrl);
  const registerUploadedBanner = useMutation(api.events.registerUploadedBanner);
  const discardUnusedBanner = useMutation(api.events.discardUnusedBanner);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [failedFile, setFailedFile] = useState<File | null>(null);

  const uploadFile = async (file: File) => {
    setError(null);
    setStatusMessage(null);
    setFailedFile(null);

    try {
      validateBannerFileMeta({
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
      });
    } catch (err: any) {
      setError(err?.message ?? 'Unsupported image file.');
      return;
    }

    if (file.size > MAX_BANNER_BYTES) {
      setError('Banner image must not exceed 5 MB.');
      return;
    }

    setUploading(true);
    setProgress(5);
    onBusyChange?.(true);

    try {
      const uploadUrl = await generateUploadUrl({ sessionToken });
      const storageId = await new Promise<Id<'_storage'>>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', uploadUrl, true);
        xhr.setRequestHeader('Content-Type', file.type);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const pct = Math.min(90, Math.max(10, Math.round((ev.loaded / ev.total) * 90)));
            setProgress(pct);
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const json = JSON.parse(xhr.responseText);
              resolve(json.storageId as Id<'_storage'>);
            } catch {
              reject(new Error('Invalid upload response from storage.'));
            }
          } else {
            reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
          }
        };
        xhr.onerror = () => reject(new Error('Network error during banner upload.'));
        xhr.send(file);
      });

      setProgress(95);
      const registered = await registerUploadedBanner({
        sessionToken,
        storageId,
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
      });

      // Discard previous unsaved upload when replacing
      if (value?.isNewUpload && value.storageId && value.storageId !== registered.storageId) {
        await discardUnusedBanner({ sessionToken, storageId: value.storageId }).catch(() => {});
      }

      onChange({
        storageId: registered.storageId,
        previewUrl: registered.url,
        fileName: registered.fileName,
        fileSizeBytes: registered.fileSizeBytes,
        isNewUpload: true,
      });
      setProgress(100);
      setStatusMessage('Banner uploaded successfully.');
    } catch (err: any) {
      setFailedFile(file);
      setError(err?.message ?? 'Failed to upload banner image.');
      setProgress(0);
    } finally {
      setUploading(false);
      onBusyChange?.(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setStatusMessage(null);
    setFailedFile(null);
    if (value?.isNewUpload && value.storageId) {
      await discardUnusedBanner({ sessionToken, storageId: value.storageId }).catch(() => {});
    }
    onChange(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void uploadFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-2">
      <label className="hc-label">{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
        className="sr-only"
        onChange={handleFileChange}
        aria-label="Upload event banner image"
      />

      {value?.previewUrl ? (
        <div className="rounded-xl border border-[#E8E8F5] bg-[#F7F7FF] p-3 space-y-3">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-[#EDE8FF] border border-[#E8E8F5]">
            <img
              src={value.previewUrl}
              alt={value.fileName ? `Preview of ${value.fileName}` : 'Event banner preview'}
              className="h-full w-full object-contain bg-[#17145C]/5"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#171936] truncate">
                {value.fileName ?? 'Uploaded Event Banner'}
              </p>
              {value.fileSizeBytes ? (
                <p className="text-[11px] text-[#747895]">{formatBytes(value.fileSizeBytes)}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="hc-btn-secondary text-xs py-1.5 px-3 min-h-[2rem]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Replace Image
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleRemove}
                className="hc-btn-danger text-xs py-1.5 px-3 min-h-[2rem]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove Image
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !uploading && inputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void uploadFile(file);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors cursor-pointer ${
            isDragging
              ? 'border-[#7047F5] bg-[#EDE8FF]/60'
              : 'border-[#E8E8F5] bg-[#F7F7FF] hover:border-[#7047F5]/60 hover:bg-[#F3F0FF]'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EDE8FF] text-[#7047F5] mb-2.5">
            {uploading ? <UploadCloud className="h-5 w-5 animate-pulse" /> : <ImagePlus className="h-5 w-5" />}
          </div>
          <p className="text-sm font-semibold text-[#171936]">
            {uploading ? 'Uploading banner…' : 'Click to upload or drag and drop'}
          </p>
          <p className="mt-1 text-xs text-[#747895]">
            Upload a PNG, JPG or JPEG image. Maximum file size: 5 MB. Recommended aspect ratio: 16:9.
          </p>
        </div>
      )}

      {uploading && (
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8E8F5]">
            <div
              className="h-full bg-[#7047F5] transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-[11px] text-[#747895]">Uploading image… {progress}%</p>
        </div>
      )}

      {statusMessage && !error && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {statusMessage}
        </p>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {error}
          </span>
          {failedFile && (
            <button
              type="button"
              onClick={() => void uploadFile(failedFile)}
              className="font-semibold underline hover:text-red-900 cursor-pointer"
            >
              Retry Upload
            </button>
          )}
        </div>
      )}

      {value?.previewUrl && (
        <p className="text-[11px] text-[#747895]">
          Upload a PNG, JPG or JPEG image. Maximum file size: 5 MB. Recommended aspect ratio: 16:9.
        </p>
      )}
    </div>
  );
};

