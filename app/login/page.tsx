'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <main className="wrap stack">
      <div className="brand"><span className="dot" /> Confirmed</div>
      {sent ? (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Check your email</h2>
          <p className="muted" style={{ margin: 0 }}>
            We sent a sign-in link to <b>{email}</b>. Open it on this phone.
          </p>
          <button className="btn ghost" onClick={() => setSent(false)}>Use a different email</button>
        </div>
      ) : (
        <form className="card stack" onSubmit={submit}>
          <h2 style={{ margin: 0 }}>Sign in</h2>
          <div>
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {error && <div className="error">{error}</div>}
          <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send sign-in link'}</button>
        </form>
      )}
    </main>
  );
}
