'use client';
import { useEffect, useState } from 'react';
import { isNativeApp } from '@/lib/native';

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=xyz.konfam.app';

/** "Get it on Google Play" button. Hidden inside the Android app itself. */
export default function PlayBadge({ label = 'GET IT ON', note }: { label?: string; note?: string }) {
  // Hidden by CSS (html.in-app) before the first paint inside the Android app; this is the backup.
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isNativeApp()), []);
  if (inApp) return null;
  return (
    <div className="stack play-wrap" style={{ gap: 8, alignItems: 'center', marginTop: 6 }}>
      <a className="play-badge" href={PLAY_URL} target="_blank" rel="noopener noreferrer" aria-label="Get Konfam on Google Play">
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
          <path d="M4 2.8v18.4c0 .5.5.8.9.6l15.9-9.2c.4-.2.4-.8 0-1.1L4.9 2.2c-.4-.2-.9.1-.9.6z" fill="#fff" />
        </svg>
        <span>
          <small>{label}</small>
          <b>Google Play</b>
        </span>
      </a>
      {note && <span className="small muted" style={{ textAlign: 'center' }}>{note}</span>}
    </div>
  );
}
