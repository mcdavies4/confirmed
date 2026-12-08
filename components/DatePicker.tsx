'use client';
import { useRouter } from 'next/navigation';

export default function DatePicker({ value, max }: { value: string; max: string }) {
  const router = useRouter();
  return (
    <input
      type="date"
      value={value}
      max={max}
      style={{ width: 'auto', padding: '10px 12px', fontSize: 15 }}
      onChange={(e) => e.target.value && router.push(`/reports?date=${e.target.value}`)}
    />
  );
}
