'use client';
import { useState } from 'react';

export default function CopyButton({ text, label = 'Copy account number' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn"
      onClick={async () => {
        await navigator.clipboard?.writeText(text).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? 'Copied ✓ — paste in your bank app' : label}
    </button>
  );
}
