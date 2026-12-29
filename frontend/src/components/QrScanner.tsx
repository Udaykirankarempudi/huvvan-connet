import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Loader2,
  RefreshCw,
  ShieldAlert,
  SwitchCamera,
  Upload,
} from 'lucide-react';

interface QrScannerProps {
  onScan: (decodedText: string) => void;
  disabled?: boolean;
  processing?: boolean;
}

interface CameraDevice {
  id: string;
  label: string;
}

function formatCameraError(err: unknown): string {
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name?: unknown }).name) : '';
  const msg =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message)
        : '';
  const combined = `${name} ${msg}`;

  if (/NotAllowedError|PermissionDeniedError|permission/i.test(combined)) {
    return 'Camera permission was denied. Allow camera access in your browser settings and click Start Camera again, or use Upload QR Image.';
  }
  if (/NotFoundError|DevicesNotFoundError|no cameras|requested device not found/i.test(combined)) {
    return 'No camera was detected on this device. You can upload a QR image or use Manual Ticket Lookup.';
  }
  if (/NotReadableError|TrackStartError|could not start video source|in use/i.test(combined)) {
    return 'Your camera is currently in use by another application or browser tab. Close it and try again.';
  }
  if (/OverconstrainedError/i.test(combined)) {
    return 'The selected camera could not be opened. Try switching cameras or refreshing the camera list.';
  }
  return msg || 'Unable to start camera scanner. Check browser permissions or upload a QR image instead.';
}

export const QrScanner: React.FC<QrScannerProps> = ({
  onScan,
  disabled = false,
  processing = false,
}) => {
  const reactId = useId().replace(/:/g, '');
  const regionId = `hc-qr-reader-${reactId}`;
  const fileRegionId = `hc-qr-file-reader-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const processingRef = useRef(processing);
  const onScanRef = useRef(onScan);
  const lastScanRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [scanningFile, setScanningFile] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    processingRef.current = processing;
  }, [processing]);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const isSecure =
    typeof window === 'undefined'
      ? true
      : window.isSecureContext ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
      } catch {
        // Already stopped or destroyed
      }
      try {
        inst.clear();
      } catch {
        // Region already cleared
      }
    }
    if (mountedRef.current) {
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void stopCamera();
    };
  }, [stopCamera]);

  // Pause live scanning while server validation is running to prevent duplicate requests
  useEffect(() => {
    const inst = scannerRef.current;
    if (!inst || !running) return;
    try {
      if (processing) {
        inst.pause(true);
      } else {
        inst.resume();
      }
    } catch {
      // Ignore if scanner transitioned state
    }
  }, [processing, running]);

  const refreshCameraList = useCallback(async (showError = false) => {
    try {
      const devices = await Html5Qrcode.getCameras();
      if (!mountedRef.current) return devices;
      setCameras(devices);
      if (devices.length > 0) {
        setSelectedCameraId((current) => {
          if (current && devices.some((d) => d.id === current)) return current;
          const back = devices.find((d) => /back|rear|environment/i.test(d.label));
          return (back ?? devices[0]).id;
        });
      }
      return devices;
    } catch (err) {
      if (showError && mountedRef.current) {
        setError(formatCameraError(err));
      }
      return [];
    }
  }, []);

  const startCamera = useCallback(
    async (overrideCameraId?: string) => {
      if (disabled || startingRef.current) return;
      if (!isSecure) {
        setError(
          'Camera access requires HTTPS (a secure browser connection). Upload a QR image or use Manual Ticket Lookup.'
        );
        return;
      }
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError(
          'Camera access is not supported in this browser. Upload a QR image or use Manual Ticket Lookup.'
        );
        return;
      }

      startingRef.current = true;
      setInitializing(true);
      setError('');

      try {
        await stopCamera();

        const regionEl = document.getElementById(regionId);
        if (!regionEl) {
          throw new Error('Scanner viewport is not ready yet. Please try again.');
        }

        const instance = new Html5Qrcode(regionId, { verbose: false });
        scannerRef.current = instance;

        const config = {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        };

        const handleDecoded = (decodedText: string) => {
          if (processingRef.current) return;
          const now = Date.now();
          if (lastScanRef.current.text === decodedText && now - lastScanRef.current.at < 2500) {
            return;
          }
          lastScanRef.current = { text: decodedText, at: now };
          onScanRef.current(decodedText);
        };

        const targetCameraId = overrideCameraId ?? selectedCameraId;
        if (targetCameraId) {
          await instance.start(targetCameraId, config, handleDecoded, () => {});
        } else {
          try {
            // Prefer rear camera on mobile devices; gracefully falls back on laptops/desktops
            await instance.start({ facingMode: 'environment' }, config, handleDecoded, () => {});
          } catch (facingErr) {
            const name =
              typeof facingErr === 'object' && facingErr !== null && 'name' in facingErr
                ? String((facingErr as { name?: unknown }).name)
                : '';
            if (/OverconstrainedError|NotFoundError/i.test(name)) {
              await instance.start({ facingMode: 'user' }, config, handleDecoded, () => {});
            } else {
              throw facingErr;
            }
          }
        }

        if (!mountedRef.current) {
          await stopCamera();
          return;
        }

        setRunning(true);
        // Populate full camera list after permission is granted
        void refreshCameraList(false);
      } catch (err) {
        await stopCamera();
        if (mountedRef.current) {
          setError(formatCameraError(err));
        }
      } finally {
        startingRef.current = false;
        if (mountedRef.current) {
          setInitializing(false);
        }
      }
    },
    [disabled, isSecure, refreshCameraList, regionId, selectedCameraId, stopCamera]
  );

  const handleSwitchCamera = async () => {
    if (cameras.length < 2 || initializing) return;
    const currentIdx = cameras.findIndex((c) => c.id === selectedCameraId);
    const nextCam = cameras[(currentIdx + 1) % cameras.length];
    setSelectedCameraId(nextCam.id);
    if (running) {
      await startCamera(nextCam.id);
    }
  };

  const handleCameraSelectChange = async (newCameraId: string) => {
    setSelectedCameraId(newCameraId);
    if (running && newCameraId) {
      await startCamera(newCameraId);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset immediately so the same image can be selected again later
    e.target.value = '';
    if (!file || disabled) return;

    const lowerName = file.name.toLowerCase();
    const validType =
      file.type === 'image/png' ||
      file.type === 'image/jpeg' ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg');
    if (!validType) {
      setError('Please upload a PNG, JPG, or JPEG image file.');
      return;
    }

    setError('');
    setScanningFile(true);
    let tempScanner: Html5Qrcode | null = null;
    try {
      // Stop live camera safely before image decoding to avoid concurrent decoder conflicts
      if (scannerRef.current?.isScanning) {
        await stopCamera();
      }
      tempScanner = new Html5Qrcode(fileRegionId, { verbose: false });
      const decodedText = await tempScanner.scanFile(file, false);
      if (decodedText && decodedText.trim()) {
        lastScanRef.current = { text: decodedText, at: Date.now() };
        onScanRef.current(decodedText.trim());
      } else {
        setError("No valid QR code found. Please upload a clear image of the Student's ticket.");
      }
    } catch {
      setError("No valid QR code found. Please upload a clear image of the Student's ticket.");
    } finally {
      try {
        tempScanner?.clear();
      } catch {
        // Ignore cleanup errors
      }
      if (mountedRef.current) {
        setScanningFile(false);
      }
    }
  };

  const busy = initializing || scanningFile;

  return (
    <div className="space-y-4">
      {!isSecure && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
          <span>Insecure HTTP context detected. Camera access requires HTTPS on mobile devices.</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {!running ? (
          <button
            type="button"
            onClick={() => void startCamera()}
            disabled={disabled || busy}
            className="hc-btn-primary min-h-[44px] px-5"
          >
            {initializing ? (
              <>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                <span>Starting Camera…</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Start Camera</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void stopCamera()}
            disabled={initializing}
            className="hc-btn-danger min-h-[44px] px-5"
          >
            <CameraOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Stop Camera</span>
          </button>
        )}

        {cameras.length > 1 && (
          <button
            type="button"
            onClick={() => void handleSwitchCamera()}
            disabled={busy}
            className="hc-btn-secondary min-h-[44px]"
          >
            <SwitchCamera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Switch Camera</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || busy || processing}
          className="hc-btn-secondary min-h-[44px]"
        >
          {scanningFile ? (
            <>
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              <span>Reading Image…</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Upload QR Image</span>
            </>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,.png,.jpg,.jpeg"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
          aria-label="Upload QR code image"
        />

        <button
          type="button"
          onClick={() => void refreshCameraList(true)}
          disabled={busy}
          className="hc-btn-secondary min-h-[44px]"
          title="Refresh available cameras"
        >
          <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Detect Cameras</span>
        </button>

        {cameras.length > 0 && (
          <select
            value={selectedCameraId}
            onChange={(e) => void handleCameraSelectChange(e.target.value)}
            disabled={busy}
            className="hc-input max-w-xs py-2 text-xs min-h-[44px]"
            aria-label="Select camera"
          >
            {cameras.map((cam, index) => (
              <option key={cam.id} value={cam.id}>
                {cam.label || `Camera ${index + 1}`}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800" role="alert">
          {error}
        </div>
      )}

      <div className="relative w-full max-w-md">
        <div
          id={regionId}
          className="w-full overflow-hidden rounded-2xl border-2 border-dashed border-[#D5D2F2] bg-[#17145C]/5 min-h-[260px]"
        />
        <div
          id={fileRegionId}
          style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}
          aria-hidden="true"
        />

        {!running && !initializing && (
          <div className="pointer-events-none absolute inset-0 rounded-2xl flex flex-col items-center justify-center gap-2 text-center px-6 text-[#747895]">
            <Camera className="h-8 w-8 text-[#7047F5]/60" aria-hidden="true" />
            <p className="text-sm font-medium text-[#171936]">Camera is off</p>
            <p className="text-xs">Click Start Camera to scan a ticket, or upload a QR image.</p>
          </div>
        )}

        {initializing && (
          <div className="absolute inset-0 rounded-2xl bg-[#17145C]/65 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white text-sm font-semibold">
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
            <span>Starting camera…</span>
          </div>
        )}

        {processing && (
          <div className="absolute inset-0 rounded-2xl bg-[#17145C]/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white text-sm font-semibold">
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
            <span>Verifying ticket…</span>
          </div>
        )}
      </div>

      <p className="text-xs text-[#747895]">
        Camera frames stay strictly on your device and are never uploaded.
      </p>
    </div>
  );
};
