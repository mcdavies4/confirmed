'use client';
import { useRouter } from 'next/navigation';

export default function ReopenClose({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <button
      className="btn ghost small"
      onClick={async () => {
        if (!confirm(`Reopen ${name}'s till? They will need to close it again.`)) return;
        await fetch(`/api/close/${id}`, { method: 'DELETE' });
        router.refresh();
      }}
    >
      Reopen
    </button>
  );
}
