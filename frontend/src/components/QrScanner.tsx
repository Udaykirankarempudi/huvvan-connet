import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, RefreshCw, ShieldAlert } from 'lucide-react';

interface QrScannerProps {
  onScan: (decodedText: string) => void;
  disabled?: boolean;
  processing?: boolean;
}

export const QrScanner: React.FC<QrScannerProps> = ({
  onScan,
  disabled = false,
  processing = false,
}) => {
  const reactId = useId().replace(/:/g, '');
  const regionId = `hc-qr-reader-${reactId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const isSecure = typeof window === 'undefined' ? true : window.isSecureContext;

  const stopCamera = async () => {
    const inst = scannerRef.current;
    if (!inst) {
      setRunning(false);
      return;
    }
    scannerRef.current = null;
    try {
      await inst.stop();
      inst.clear();
    } catch {
      // Already stopped
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const loadCameras = async () => {
    setError('');
    try {
      const devices = await Html5Qrcode.getCameras();
      setCameras(devices);
      if (devices.length > 0 && !selectedCameraId) {
        const back = devices.find((d) => /back|rear|environment/i.test(d.label));
        setSelectedCameraId((back ?? devices[0]).id);
      }
    } catch {
      setError('Camera permission was denied or no camera device was found.');
    }
  };

  const startCamera = async () => {
    if (disabled || running) return;
    if (!isSecure) {
      setError('Mobile camera access requires HTTPS (secure browser context). Use Manual Ticket Lookup on HTTP.');
      return;
    }
    setError('');
    try {
      let camId = selectedCameraId;
      if (!camId) {
        const devices = await Html5Qrcode.getCameras();
        setCameras(devices);
        if (devices.length === 0) {
          setError('No cameras detected on this device.');
          return;
        }
        camId = (devices.find((d) => /back|rear|environment/i.test(d.label)) ?? devices[0]).id;
        setSelectedCameraId(camId);
      }

      await stopCamera();
      const instance = new Html5Qrcode(regionId);
      scannerRef.current = instance;
      await instance.start(
        camId,
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          const now = Date.now();
          if (lastScanRef.current.text === decodedText && now - lastScanRef.current.at < 2500) {
            return;
          }
          lastScanRef.current = { text: decodedText, at: now };
          onScan(decodedText);
        },
        () => {}
      );
      setRunning(true);
    } catch (err: any) {
      setError(err?.message ?? 'Unable to start camera scanner. Check browser permissions or if another app is using the camera.');
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      {!isSecure && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>Insecure HTTP context detected. Camera access requires HTTPS on mobile devices.</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {!running ? (
          <button type="button" onClick={startCamera} disabled={disabled} className="hc-btn-primary min-h-[44px] px-5">
            <Camera className="h-4 w-4" /> Start Camera
          </button>
        ) : (
          <button type="button" onClick={() => void stopCamera()} className="hc-btn-danger min-h-[44px] px-5">
            <CameraOff className="h-4 w-4" /> Stop Camera
          </button>
        )}
        <button type="button" onClick={() => void loadCameras()} className="hc-btn-secondary min-h-[44px]">
          <RefreshCw className="h-4 w-4" /> Detect Cameras
        </button>
        {cameras.length > 0 && (
          <select
            value={selectedCameraId}
            onChange={(e) => setSelectedCameraId(e.target.value)}
            disabled={running}
            className="hc-input max-w-xs py-2 text-xs min-h-[44px]"
            aria-label="Select camera"
          >
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label || `Camera ${cam.id.slice(0, 6)}`}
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
          className="w-full overflow-hidden rounded-2xl border-2 border-dashed border-[#D5D2F2] bg-[#17145C]/5 min-h-[260px] flex items-center justify-center"
        />
        {processing && (
          <div className="absolute inset-0 rounded-2xl bg-[#17145C]/65 backdrop-blur-xs flex items-center justify-center text-white text-sm font-semibold">
            Verifying ticket on server…
          </div>
        )}
      </div>

      <p className="text-xs text-[#747895]">
        Camera frames stay strictly on-device and are never uploaded. Physical device QR testing remains a mandatory production release gate.
      </p>
    </div>
  );
};
