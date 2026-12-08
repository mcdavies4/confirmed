'use client';

// Browsers only allow sound after a tap. primeAudio() is called on the "Create sale" tap,
// and the AudioContext lives at module level so it survives client-side navigation.
let ctx: AudioContext | null = null;

export function primeAudio() {
  if (typeof window === 'undefined') return;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx = new AC();
  }
  ctx?.resume().catch(() => {});
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  }
}

export function audioReady() {
  return !!ctx && ctx.state === 'running';
}

function chime() {
  if (!ctx) return;
  const c = ctx;
  const now = c.currentTime;
  [880, 1174.7, 1568].forEach((freq, i) => {
    const t = now + i * 0.16;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.5);
  });
}

function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices();
  const voice =
    voices.find((v) => v.lang === 'en-NG') ||
    voices.find((v) => v.lang === 'en-GB') ||
    voices.find((v) => v.lang.startsWith('en'));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? 'en-GB';
  u.rate = 0.92;
  u.volume = 1;
  synth.speak(u);
}

/** Chime, then say it out loud twice so it is heard over market noise. */
export function announcePayment(text: string) {
  primeAudio();
  chime();
  if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
  setTimeout(() => speak(text), 650);
  setTimeout(() => speak(text), 4200);
}
