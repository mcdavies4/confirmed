'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import PlayBadge from '@/components/PlayBadge';
import { createClient } from '@/lib/supabase/client';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [joining, setJoining] = useState('');
  // Where to go after sign-in: only a path on this site, never another site.
  const nextPath = () => {
    const n = new URLSearchParams(window.location.search).get('next') ?? '';
    return /^\/(?!\/)[\w\-/]*$/.test(n) ? n : '/dashboard';
  };

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    // Scanned the owner's cashier QR: email filled in, one tap to get the code.
    const invited = qs.get('email');
    if (invited && /^\S+@\S+\.\S+$/.test(invited)) {
      setEmail(invited.toLowerCase());
      setJoining(qs.get('shop') ?? 'your shop');
    }
    if (qs.get('error') === 'link') {
      setError('That sign-in link didn’t work on this browser. Enter your email and use the 6-digit code instead.');
    }
  }, []);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) {
      const wait = /(\d+)\s*seconds?/i.exec(error.message)?.[1];
      setError(
        /rate|limit|security purposes/i.test(error.message)
          ? `Please wait${wait ? ` ${wait} seconds` : ' a minute'} before requesting another code.`
          : error.message
      );
      if (wait) setCooldown(Number(wait));
      return;
    }
    setSent(true);
    setCooldown(60);
  }

  // Accounts given a password (e.g. Google Play reviewers) sign in without an email code.
  async function passwordSignIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (error) return setError('Wrong email or password.');
    router.replace(nextPath());
    router.refresh();
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await createClient().auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    setBusy(false);
    if (error) return setError('That code is wrong or has expired. Check the latest email or send a new code.');
    router.replace(nextPath());
    router.refresh();
  }

  return (
    <main className="wrap stack">
      <div className="brand"><span className="dot" /> Konfam</div>

      {!sent && !usePassword && (
        <div className="stack" style={{ gap: 10, padding: '8px 2px 4px' }}>
          <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, letterSpacing: '-0.02em' }}>No more fake transfer alerts.</h1>
          <p className="muted" style={{ margin: 0 }}>Know the money landed before goods leave the counter.</p>
          <ul className="welcome-points">
            <li><b>One-time account number</b> for every sale</li>
            <li><b>Loud ka-ching</b> on your phone when money really lands</li>
            <li><b>Paid to your own bank</b> every night</li>
          </ul>
        </div>
      )}

      {usePassword ? (
        <form className="card stack" onSubmit={passwordSignIn}>
          <h2 style={{ margin: 0 }}>Sign in with a password</h2>
          <div>
            <label htmlFor="pemail">Email</label>
            <input id="pemail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="pw">Password</label>
            <input id="pw" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <div className="error">{error}</div>}
          <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <button type="button" className="btn ghost small" onClick={() => { setUsePassword(false); setError(''); }}>Use an email code instead</button>
        </form>
      ) : !sent ? (
        <form className="card stack" onSubmit={send}>
          <h2 style={{ margin: 0 }}>{joining ? `Join ${joining} as cashier` : 'Get started or sign in'}</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {joining
              ? 'Your email is filled in. Tap Continue, then type the 6-digit code we email you.'
              : <>Enter your email and we&rsquo;ll send a 6-digit code. New here? The same code sets up your shop in about 3 minutes.</>}
          </p>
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
          <button className="btn" disabled={busy || cooldown > 0}>
            {busy ? 'Sending…' : cooldown > 0 ? `Wait ${cooldown}s` : 'Continue'}
          </button>
          <button type="button" className="btn ghost small" onClick={() => { setUsePassword(true); setError(''); }}>
            Sign in with a password
          </button>
        </form>
      ) : (
        <form className="card stack" onSubmit={verify}>
          <h2 style={{ margin: 0 }}>Enter your code</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Sent to <b>{email}</b>. Check spam or promotions if it&rsquo;s not in your inbox.
          </p>
          <input
            className="amount-input"
            style={{ fontSize: 34, letterSpacing: '0.3em' }}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••••"
            maxLength={8}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
          />
          {error && <div className="error">{error}</div>}
          <button className="btn" disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Sign in'}</button>
          <div className="row">
            <button type="button" className="btn ghost small" onClick={() => { setSent(false); setCode(''); setError(''); }}>
              Change email
            </button>
            <button type="button" className="btn ghost small" disabled={busy || cooldown > 0} onClick={() => send()}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
          <p className="small muted" style={{ margin: 0 }}>You can also tap the link in the email if it opens in this browser.</p>
        </form>
      )}
      {!sent && <PlayBadge note="Prefer the app? Same account, louder alerts." />}
    </main>
  );
}
