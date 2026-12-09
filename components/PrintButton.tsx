'use client';

export default function PrintButton() {
  return (
    <button className="btn small" style={{ width: 'auto' }} onClick={() => window.print()}>
      Print sign
    </button>
  );
}
