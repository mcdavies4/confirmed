'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function SyncSettlementsButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn ghost small"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch('/api/settlements/sync', { method: 'POST' }).catch(() => null);
        setBusy(false);
        router.refresh();
      }}
    >
      {busy ? 'Checking…' : '↻ Refresh'}
    </button>
  );
}
