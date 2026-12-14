'use client';
import { useEffect, useState } from 'react';
import type { SetupStep } from '@/lib/setup';

const SKIP_KEY = 'konfam.setup.skipped';

/** Owner's "Get set up" checklist. Ticks itself from real data; hides when everything is done or skipped. */
export default function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [open, setOpen] = useState<SetupStep | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      setSkipped(JSON.parse(localStorage.getItem(SKIP_KEY) || '[]'));
    } catch {
      /* private mode */
    }
  }, []);

  const skip = (k: string) => {
    const next = Array.from(new Set([...skipped, k]));
    setSkipped(next);
    try {
      localStorage.setItem(SKIP_KEY, JSON.stringify(next));
    } catch {}
  };

  const isDone = (s: SetupStep) => s.done || skipped.includes(s.key);
  const doneCount = steps.filter(isDone).length;
  if (hidden || doneCount === steps.length) return null;
  const nextKey = steps.find((s) => !isDone(s))?.key;

  return (
    <div className="card stack setup" style={{ gap: 10 }}>
      <div className="row">
        <div>
          <b style={{ fontSize: 18 }}>Get set up</b>
          <div className="small muted">{doneCount} of {steps.length} done · each step ticks itself</div>
        </div>
        <button className="btn ghost small" onClick={() => setHidden(true)} aria-label="Hide for now">Later</button>
      </div>
      <div className="setup-bar"><i style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>

      {steps.map((s, i) => {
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
