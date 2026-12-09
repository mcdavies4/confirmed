'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { announcePayment, audioReady, primeAudio } from '@/lib/sound';
import { naira, shortName, type Sale } from '@/lib/format';
import { saidTakenBy, type VoiceLang } from '@/lib/voice';

/** While the owner's dashboard is open: speak cashiers' payments and refresh totals live. */
export default function OwnerLiveFeed({ sellerId, ownerId, voice = 'en' }: { sellerId: string; ownerId: string; voice?: VoiceLang }) {
  const router = useRouter();
  const seen = useRef(new Set<string>());
  const [last, setLast] = useState<string>('');
  const [sound, setSound] = useState(true);

  useEffect(() => setSound(audioReady()), []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`biz-${sellerId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sales', filter: `seller_id=eq.${sellerId}` },
        (payload) => {
          const s = payload.new as Partial<Sale>;
          if (s?.id && s.status === 'paid' && !seen.current.has(s.id)) {
            seen.current.add(s.id);
            // The owner's own sales already speak on the sale screen.
            if (s.created_by !== ownerId) {
              const amount = s.paid_amount_kobo ?? s.amount_kobo ?? 0;
              announcePayment(saidTakenBy(amount, s.created_by_name, voice));
              setLast(
                `${naira(amount)}${s.payer_name ? ` from ${shortName(s.payer_name)}` : ''}${s.created_by_name ? ` · ${s.created_by_name}` : ''}`
              );
            }
          }
          router.refresh();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [sellerId, ownerId, router, voice]);

  return (
    <>
      {!sound && (
        <div
          className="sound-banner"
          onClick={() => {
            primeAudio();
            setSound(true);
          }}
        >
          🔊 Tap to hear cashiers&rsquo; payments out loud while this screen is open
        </div>
      )}
      {last && <div className="card small" style={{ borderColor: 'var(--green)' }}>✓ Latest: {last}</div>}
    </>
  );
}
