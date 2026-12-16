'use client';
import { useEffect, useState } from 'react';
import type { SetupStep } from '@/lib/setup';

const SKIP_KEY = 'konfam.setup.skipped';
const MODE_KEY = 'konfam.sellmode';
type Mode = 'phone' | 'counter' | 'team';

const MODES: { k: Mode; title: string; text: string }[] = [
  { k: 'phone', title: 'Just my phone', text: 'Type the amount, turn your phone to the customer. Nothing else to set up.' },
  { k: 'counter', title: 'My phone + a counter screen', text: 'A spare phone faces the customer and shows the account number.' },
  { k: 'team', title: 'Cashiers take payments', text: 'Staff use their own phones. Add a counter screen if you like.' },
];

/** Owner's "Get set up" checklist. Ticks itself from real data; hides when everything is done or skipped. */
export default function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [open, setOpen] = useState<SetupStep | null>(null);
  const [hidden, setHidden] = useState(false);
  const [mode, setModeState] = useState<Mode | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setSkipped(JSON.parse(localStorage.getItem(SKIP_KEY) || '[]'));
      const m = localStorage.getItem(MODE_KEY);
      if (m === 'phone' || m === 'counter' || m === 'team') setModeState(m);
    } catch {
      /* private mode */
    }
    setReady(true);
  }, []);

  const setMode = (m: Mode) => {
    setModeState(m);
    setChoosing(false);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {}
    window.dispatchEvent(new Event('konfam-mode'));
  };

  const skip = (k: string) => {
    const next = Array.from(new Set([...skipped, k]));
    setSkipped(next);
    try {
      localStorage.setItem(SKIP_KEY, JSON.stringify(next));
    } catch {}
  };

  // Steps that don't apply to how this shop sells are left out (unless already done).
  const applies = (s: SetupStep) =>
    s.done ||
    !((mode === 'phone' && (s.key === 'cashier' || s.key === 'counter')) || (mode === 'counter' && s.key === 'cashier'));
  const shown = steps
    .filter(applies)
    .map((s) => (mode === 'counter' && s.key === 'counter' ? { ...s, skippable: undefined } : s));
  const isDone = (s: SetupStep) => s.done || skipped.includes(s.key);
  const doneCount = shown.filter(isDone).length;
  const needsChoice = ready && !mode && !steps.some((s) => (s.key === 'cashier' || s.key === 'counter') && s.done);
  if (hidden || (!needsChoice && !choosing && doneCount === shown.length)) return null;
  const nextKey = shown.find((s) => !isDone(s))?.key;

  if (needsChoice || choosing) {
    return (
      <div className="card stack setup" style={{ gap: 10 }}>
        <div>
          <b style={{ fontSize: 18 }}>How will you take payments?</b>
          <div className="small muted">Pick one. You can change it any time.</div>
        </div>
        {MODES.map((m) => (
          <button key={m.k} type="button" className={`mode-pick${mode === m.k ? ' active' : ''}`} onClick={() => setMode(m.k)}>
            <b>{m.title}</b>
            <span className="small muted">{m.text}</span>
          </button>
        ))}
        {choosing && <button className="btn ghost small" onClick={() => setChoosing(false)}>Cancel</button>}
      </div>
    );
  }

  return (
    <div className="card stack setup" style={{ gap: 10 }}>
      <div className="row">
        <div>
          <b style={{ fontSize: 18 }}>Get set up</b>
          <div className="small muted">
            {doneCount} of {shown.length} done · {MODES.find((m) => m.k === mode)?.title ?? 'each step ticks itself'} ·{' '}
            <button type="button" className="linkish" onClick={() => setChoosing(true)}>change</button>
          </div>
        </div>
        <button className="btn ghost small" onClick={() => setHidden(true)} aria-label="Hide for now">Later</button>
      </div>
      <div className="setup-bar"><i style={{ width: `${(doneCount / shown.length) * 100}%` }} /></div>

      {shown.map((s, i) => {
        const done = isDone(s);
        const current = s.key === nextKey;
        return (
          <div key={s.key} className={`setup-step ${done ? 'done' : ''} ${current ? 'current' : ''}`}>
            <span className="setup-num">{done ? '✓' : i + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800 }}>{s.title}{skipped.includes(s.key) && !s.done ? <span className="small muted"> · skipped</span> : null}</div>
              {!done && <div className="small muted">{s.hint}</div>}
              {!done && current && (
                <div className="row" style={{ gap: 8, justifyContent: 'flex-start', marginTop: 8, flexWrap: 'wrap' }}>
                  {s.action && <a className="btn small" href={s.action.href}>{s.action.label}</a>}
                  <button className="btn ghost small" onClick={() => setOpen(s)}>▶ Show me</button>
                  {s.skippable && <button className="btn ghost small" onClick={() => skip(s.key)}>{s.skippable}</button>}
                  <button className="btn ghost small" onClick={() => (window as unknown as { konfamHelp?: (t: string) => void }).konfamHelp?.(s.title)}>Stuck?</button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {open && (
        <div className="sheet-bg" onClick={() => setOpen(null)}>
          <div className="sheet card stack" onClick={(e) => e.stopPropagation()}>
            <div className="row">
              <b>{open.title}</b>
              <button className="btn ghost small" onClick={() => setOpen(null)}>Close</button>
            </div>
            {open.clip && (
              <video controls autoPlay playsInline poster={`${open.clip}.jpg`} style={{ width: '100%', borderRadius: 12, background: '#000' }}>
                <source src={`${open.clip}.mp4`} type="video/mp4" />
              </video>
            )}
            <ol style={{ margin: 0, paddingLeft: 20 }} className="stack">
              {open.howto.map((h) => <li key={h}>{h}</li>)}
            </ol>
            {open.action && <a className="btn" href={open.action.href} onClick={() => setOpen(null)}>{open.action.label}</a>}
          </div>
        </div>
      )}
    </div>
  );
}
