import { shortName, spokenAmount } from '@/lib/format';

export type VoiceLang = 'en' | 'pcm';

export const VOICE_OPTIONS: { value: VoiceLang; label: string; sample: string }[] = [
  { value: 'en', label: 'English', sample: '5,000 naira received from Chidi Okafor.' },
  { value: 'pcm', label: 'Pidgin', sample: '5,000 naira don land from Chidi Okafor.' },
];

export function asVoice(v: unknown): VoiceLang {
  return v === 'pcm' ? 'pcm' : 'en';
}

export function saidReceived(amountKobo: number, payer: string | null | undefined, lang: VoiceLang) {
  const a = spokenAmount(amountKobo);
  const from = payer ? ` from ${shortName(payer)}` : '';
  return lang === 'pcm' ? `${a} don land${from}.` : `${a} received${from}.`;
}

export function saidBillProgress(amountKobo: number, payer: string | null | undefined, leftKobo: number, lang: VoiceLang) {
  const left = spokenAmount(leftKobo);
  return `${saidReceived(amountKobo, payer, lang)} ${lang === 'pcm' ? `${left} remain.` : `${left} left.`}`;
}

export function saidBillComplete(totalKobo: number, lang: VoiceLang) {
  const a = spokenAmount(totalKobo);
  return lang === 'pcm' ? `Bill don complete. ${a} don land finish.` : `Bill complete. ${a} received.`;
}

/** Owner's phone, for a payment a cashier took. */
export function saidTakenBy(amountKobo: number, by: string | null | undefined, lang: VoiceLang) {
  const a = spokenAmount(amountKobo);
  if (!by) return lang === 'pcm' ? `${a} don land.` : `${a} received.`;
  return lang === 'pcm' ? `${a} don land. Na ${by} collect am.` : `${a} received, taken by ${by}.`;
}
