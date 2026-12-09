'use client';
import { useState } from 'react';
import { announcePayment } from '@/lib/sound';
import { VOICE_OPTIONS, type VoiceLang } from '@/lib/voice';

export default function SettingsForm({
  voice: initialVoice,
  emailSummary: initialEmail,
  email,
}: {
  voice: VoiceLang;
  emailSummary: boolean;
  email: string;
}) {
  const [voice, setVoice] = useState(initialVoice);
  const [emailOn, setEmailOn] = useState(initialEmail);
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);

  async function save(body: Record<string, unknown>) {
    setMsg('');
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) setMsg((await res.json()).error || 'Could not save');
  }

  async function sendNow() {
    setSending(true);
    setMsg('');
    const res = await fetch('/api/summary/test', { method: 'POST' });
    const j = await res.json();
    setSending(false);
    setMsg(res.ok ? `Sent to ${j.to} — check your inbox.` : j.error);
  }

  return (
    <>
      <div className="card stack">
        <div style={{ fontWeight: 800 }}>🔊 Payment voice</div>
        <p className="small muted" style={{ margin: 0 }}>What every till phone says when money lands.</p>
        {VOICE_OPTIONS.map((o) => (
          <label key={o.value} className={`choice${voice === o.value ? ' on' : ''}`}>
            <input
              type="radio"
              name="voice"
              checked={voice === o.value}
              onChange={() => {
                setVoice(o.value);
                save({ voice_lang: o.value });
                announcePayment(o.sample);
              }}
            />
            <span>
              <b>{o.label}</b>
              <br />
              <span className="small muted">&ldquo;{o.sample}&rdquo;</span>
            </span>
          </label>
        ))}
        <button type="button" className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => announcePayment(VOICE_OPTIONS.find((o) => o.value === voice)!.sample)}>
          ▶ Test voice
        </button>
      </div>

      <div className="card stack">
        <div className="row">
          <div>
            <div style={{ fontWeight: 800 }}>📧 Evening summary email</div>
            <div className="small muted">Every night at 10pm to {email || 'your email'}</div>
          </div>
          <button
            type="button"
            className={`switch${emailOn ? ' on' : ''}`}
            aria-pressed={emailOn}
            aria-label="Evening summary email"
            onClick={() => {
              setEmailOn(!emailOn);
              save({ email_summary: !emailOn });
            }}
          >
            <span />
          </button>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Total takings, each cashier&rsquo;s transfers, cash and POS, till close results (short or over), unpaid sales and top items.
        </p>
        <button type="button" className="btn ghost small" style={{ alignSelf: 'flex-start' }} disabled={sending} onClick={sendNow}>
          {sending ? 'Sending…' : 'Send today’s summary now'}
        </button>
        {msg && <div className="small muted">{msg}</div>}
      </div>
    </>
  );
}
