'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from './Store';
import { cloudEnabled, signInWithPassword, signUpWithPassword, sendPasswordReset, setNewPassword } from '@/lib/supabase';
import { Logo } from './icons';

type Mode = 'signin' | 'signup' | 'forgot';

/** Turns Supabase's error text into something a learner can act on. */
function friendly(e: any, fallback: string): string {
  const m = String(e?.message || '');
  if (/invalid login credentials/i.test(m)) return 'That email and password don’t match. Check both, or reset your password.';
  if (/email not confirmed/i.test(m)) return 'Please confirm your email first: open the link we sent you, then sign in.';
  if (/already registered|already exists/i.test(m)) return 'There’s already an account with this email. Sign in instead, or reset your password.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries just now. Please wait a few minutes and try again.';
  if (/password/i.test(m) && /least|short|weak|characters/i.test(m)) return 'Please choose a longer password (at least 8 characters).';
  return m || fallback;
}

export function SignIn() {
  const { user } = useStore();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reset') === '1') setResetting(true);
  }, []);

  const switchTo = (m: Mode) => { setMode(m); setErr(''); setNote(''); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setNote(''); setBusy(true);
    const mail = email.trim();
    try {
      if (mode === 'signin') {
        await signInWithPassword(mail, password);
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Please choose a password with at least 8 characters.');
        const confirm = await signUpWithPassword(mail, password);
        if (confirm) setNote(`Almost there. We sent a confirmation link to ${mail}. Open it, then sign in here.`);
      } else {
        await sendPasswordReset(mail);
        setNote(`If ${mail} has an account, a link to set a new password is on its way.`);
      }
    } catch (e) {
      setErr(friendly(e, 'Something went wrong. Please try again.'));
    }
    setBusy(false);
  };

  const saveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (password.length < 8) { setErr('Please choose a password with at least 8 characters.'); return; }
    setBusy(true);
    try { await setNewPassword(password); setResetDone(true); setPassword(''); }
    catch (e) { setErr(friendly(e, 'Could not save the new password. Please try again.')); }
    setBusy(false);
  };

  const passwordField = (label: string, auto: string) => (
    <label className="field">
      <span>{label}</span>
      <div className="row" style={{ gap: 8 }}>
        <input type={show ? 'text' : 'password'} required minLength={mode === 'signin' && !resetting ? undefined : 8} autoComplete={auto}
          value={password} onChange={e => setPassword(e.target.value)} style={{ flex: 1 }} />
        <button type="button" className="btn ghost sm" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
      </div>
    </label>
  );

  return (
    <div className="page">
      <div className="card" style={{ maxWidth: 440, margin: '30px auto', padding: 28 }}>
        <div className="row" style={{ marginBottom: 14 }}><Logo size={36} /><h1 style={{ margin: 0 }}>{resetting ? 'New password' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Reset password' : 'Sign in'}</h1></div>
        {!cloudEnabled ? (
          <div className="callout plain small">Accounts aren&apos;t switched on in this copy of Korkai yet. Your progress is saved in this browser, so nothing is lost, and it moves to your account the first time you sign in.</div>
        ) : resetting && user ? (
          resetDone ? (
            <div className="callout">Your new password is saved. <Link href="/">Go home</Link></div>
          ) : (
            <form onSubmit={saveNewPassword} className="stack" style={{ gap: 10 }}>
              {passwordField('Choose a new password (8+ characters)', 'new-password')}
              <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
            </form>
          )
        ) : user ? (
          <p>You&apos;re signed in{user.email ? ` as ${user.email}` : ''}. Your progress saves to your account. <Link href="/">Go home</Link></p>
        ) : resetting ? (
          <div className="callout plain small">This reset link has expired or was already used. <button className="link-chip" onClick={() => { setResetting(false); switchTo('forgot'); }}>Send a new one</button></div>
        ) : (
          <>
            <p className="muted small">Sign in to keep your progress on every device, appear on the leaderboard and share your profile. Anything you&apos;ve done in this browser comes with you.</p>
            {mode !== 'forgot' && (
              <div className="seg" style={{ margin: '14px 0' }}>
                <button aria-pressed={mode === 'signin'} onClick={() => switchTo('signin')}>Sign in</button>
                <button aria-pressed={mode === 'signup'} onClick={() => switchTo('signup')}>Create account</button>
              </div>
            )}
            {note ? (
              <div className="callout">{note}</div>
            ) : (
              <form onSubmit={submit} className="stack" style={{ gap: 10 }}>
                <label className="field"><span>Email</span><input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
                {mode !== 'forgot' && passwordField(mode === 'signup' ? 'Password (8+ characters)' : 'Password', mode === 'signup' ? 'new-password' : 'current-password')}
                <button className="btn primary block" disabled={busy || !email || (mode !== 'forgot' && !password)}>
                  {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Email me a reset link'}
                </button>
              </form>
            )}
            <div className="small muted" style={{ marginTop: 12 }}>
              {mode === 'forgot'
                ? <button className="link-chip" onClick={() => switchTo('signin')}>Back to sign in</button>
                : mode === 'signin' && <button className="link-chip" onClick={() => switchTo('forgot')}>Forgot your password?</button>}
            </div>
            <div className="divider" />
            <div className="stack" style={{ gap: 10 }}>
              <button className="btn block lg" disabled aria-disabled="true" title="Coming soon">Continue with Google <span className="badge" style={{ marginLeft: 8 }}>Coming soon</span></button>
              <button className="btn block lg" disabled aria-disabled="true" title="Coming soon">Continue with GitHub <span className="badge" style={{ marginLeft: 8 }}>Coming soon</span></button>
            </div>
          </>
        )}
        {err && <p className="small" style={{ color: 'var(--red)', marginTop: 12 }}>{err}</p>}
      </div>
    </div>
  );
}
