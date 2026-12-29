import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeDisplayProps {
  value: string;
  size?: number;
  label?: string;
  onDataUrl?: (url: string) => void;
}

export const QrCodeDisplay: React.FC<QrCodeDisplayProps> = ({
  value,
  size = 180,
  label = 'Entry QR Code',
  onDataUrl,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [err, setErr] = useState<string>('');
  const onDataUrlRef = useRef(onDataUrl);
  onDataUrlRef.current = onDataUrl;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: Math.max(size * 2, 360),
      margin: 4,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'Q',
    })
      .then((url) => {
        if (!active) return;
        setDataUrl(url);
        setErr('');
        onDataUrlRef.current?.(url);
      })
      .catch(() => {
        if (!active) return;
        setErr('Unable to render QR code');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (err) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-red-200 bg-red-50 text-xs text-red-700"
        style={{ width: size, height: size }}
      >
        {err}
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        className="animate-pulse rounded-xl bg-[#EDE8FF]"
        style={{ width: size, height: size }}
        aria-label="Loading QR code"
      />
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={label}
      className="rounded-xl border border-[#E8E8F5] bg-white p-1.5"
    />
  );
};

