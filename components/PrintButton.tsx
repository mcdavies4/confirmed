'use client';

export default function PrintButton({ label = 'Print sign' }: { label?: string }) {
  return (
    <button className="btn small" style={{ width: 'auto' }} onClick={() => window.print()}>
      {label}
    </button>
  );
}
