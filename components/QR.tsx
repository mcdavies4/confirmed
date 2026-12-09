'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** Renders a QR for a path on this site (e.g. /pay/123). Dark-on-white so every phone camera reads it. */
export default function QR({ path, size = 180, label }: { path: string; size?: number; label?: string }) {
  const [svg, setSvg] = useState('');

  useEffect(() => {
    const url = `${window.location.origin}${path}`;
    QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [path]);

  return (
    <div className="qr-wrap">
      <div className="qr" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
      {label && <div className="small muted center" style={{ maxWidth: size + 60 }}>{label}</div>}
    </div>
  );
}
