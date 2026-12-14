'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from './Store';
import { IBell } from './icons';
import { SW_BASE } from './ServiceWorker';
import {
  communityEnabled, deletePushSubscription, friendlyError, loadReminderSettings, savePushSubscription,
  saveReminderSettings, unsubscribeByToken, type ReminderSettings as Settings,
} from '@/lib/community';

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

function browserZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

function hourLabel(h: number) {
  const d = new Date(2000, 0, 1, h);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type PushState = 'checking' | 'unsupported' | 'no-key' | 'no-worker' | 'denied' | 'off' | 'on';

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration(`${SW_BASE}/`);
  if (existing) return existing;
  // The worker registers only in production builds; give it a moment on first visit.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>(r => setTimeout(() => r(null), 4000))]);
}

/** One-click unsubscribe links in reminder emails land here: /settings/?unsubscribe=<token>. */
function UnsubscribeNotice() {
  const [token, setToken] = useState('');
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'bad'>('ask');
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('unsubscribe') || '');
  }, []);
  if (!token || !communityEnabled) return null;
  const go = async () => {
    setState('busy');
    try { setState((await unsubscribeByToken(token)) ? 'done' : 'bad'); } catch { setState('bad'); }
  };
  return (
    <div className="callout section" role="status">
      {state === 'done' ? <>Done. Korkai will not send reminder or summary emails to that address any more. You can turn them back on below at any time.</>
        : state === 'bad' ? <>That unsubscribe link did not work. It may be old. Sign in and switch emails off below instead.</>
        : <div className="row between wrap"><span>Stop Korkai reminder and summary emails for the address this link was sent to?</span><button className="btn sm primary" onClick={go} disabled={state === 'busy'}>Turn off emails</button></div>}
    </div>
  );
}

export function ReminderSettings() {
  const { user, ready, toast } = useStore();
  const [s, setS] = useState<Settings | null>(null);
  const [err, setErr] = useState('');
  const [push, setPush] = useState<PushState>('checking');
  const [busy, setBusy] = useState(false);
  const zone = typeof window === 'undefined' ? 'UTC' : browserZone();

  useEffect(() => {
    if (!communityEnabled || !user) return;
    loadReminderSettings(user.id).then(r => {
      setS(r);
      // Keep the saved time zone in step with this device, so reminders arrive at the chosen local hour.
      if (r && r.time_zone !== browserZone()) saveReminderSettings(user.id, { time_zone: browserZone() }).catch(() => {});
    }).catch(e => setErr(friendlyError(e)));
  }, [user]);

  useEffect(() => {
    (async () => {
      if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return setPush('unsupported');
      if (!VAPID) return setPush('no-key');
      if (Notification.permission === 'denied') return setPush('denied');
      const reg = await registration();
      if (!reg) return setPush('no-worker');
      const sub = await reg.pushManager.getSubscription();
      setPush(sub ? 'on' : 'off');
    })().catch(() => setPush('unsupported'));
  }, []);

  const update = async (patch: Partial<Settings>) => {
    if (!user || !s) return;
    const prev = s;
    setS({ ...s, ...patch });
    try {
      await saveReminderSettings(user.id, { ...patch, time_zone: zone });
    } catch (e) {
      setS(prev);
      toast(friendlyError(e));
    }
  };

  const turnOnPush = async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setPush(perm === 'denied' ? 'denied' : 'off'); return; }
      const reg = await registration();
      if (!reg) { setPush('no-worker'); return; }
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
      await savePushSubscription(sub.toJSON());
      await update({ push_reminders: true });
      setPush('on');
      toast('Phone reminders are on', 'gold');
    } catch (e) {
      toast(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const turnOffPush = async () => {
    setBusy(true);
    try {
      const reg = await registration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint).catch(() => {});
        await sub.unsubscribe();
      }
      await update({ push_reminders: false });
      setPush('off');
    } catch (e) {
      toast(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const head = <h3 className="row" style={{ gap: 8 }}><IBell width={18} height={18} /> Reminders</h3>;

  if (!communityEnabled) {
    return (
      <section className="card section">
        {head}
        <p className="small muted" style={{ margin: 0 }}>Streak reminders and the weekly summary need an account, and accounts are not switched on in this copy of Korkai. Your streak still counts here; just open Korkai each day.</p>
      </section>
    );
  }

  return (
    <>
      <UnsubscribeNotice />
      <section className="card section">
        {head}
        {!ready ? null : !user ? (
          <p className="small muted" style={{ margin: 0 }}><Link href="/signin/">Sign in</Link> to get a nudge on days you haven&apos;t studied yet, and a summary every Sunday.</p>
        ) : err ? (
          <p className="small muted" style={{ margin: 0 }}>{err}</p>
        ) : !s ? (
          <div className="skeleton" style={{ height: 120 }} />
        ) : (
          <div className="form-grid">
            <p className="small muted" style={{ margin: 0 }}>Korkai only nudges you on days you haven&apos;t done anything yet, at the hour you choose.</p>

            <div className="reminder-row">
              <div>
                <strong>Phone notifications</strong>
                <div className="small muted">
                  {push === 'on' && 'On for this device.'}
                  {push === 'off' && 'Get a notification on this phone or computer.'}
                  {push === 'checking' && 'Checking this browser…'}
                  {push === 'denied' && 'Notifications are blocked for Korkai in this browser. Allow them in the browser or phone settings, then come back.'}
                  {push === 'unsupported' && 'This browser cannot receive notifications. On iPhone, add Korkai to your Home Screen first (Share, then Add to Home Screen) and open it from there.'}
                  {push === 'no-key' && 'Phone notifications are not set up on this copy of Korkai yet (the site owner needs to add a VAPID key). Email reminders still work.'}
                  {push === 'no-worker' && 'Phone notifications work on the live site or the installed app, not in development mode.'}
                </div>
              </div>
              {push === 'on' ? <button className="btn sm" onClick={turnOffPush} disabled={busy}>Turn off</button>
                : push === 'off' ? <button className="btn sm primary" onClick={turnOnPush} disabled={busy}>{busy ? 'Asking…' : 'Turn on'}</button> : null}
            </div>

            <label className="reminder-row">
              <div>
                <strong>Email reminders</strong>
                <div className="small muted">A short email to {user.email || 'your sign-in address'} on days you haven&apos;t studied.</div>
              </div>
              <input type="checkbox" className="check" checked={s.email_reminders} onChange={e => update({ email_reminders: e.target.checked })} />
            </label>

            <label className="reminder-row">
              <div>
                <strong>Weekly summary</strong>
                <div className="small muted">Every Sunday: points, days active, articles read and problems solved that week. By email, and on your phone if notifications are on.</div>
              </div>
              <input type="checkbox" className="check" checked={s.weekly_summary} onChange={e => update({ weekly_summary: e.target.checked })} />
            </label>

            <label className="field" style={{ maxWidth: 320 }}>
              <span>Remind me at</span>
              <select value={s.reminder_hour} onChange={e => update({ reminder_hour: Number(e.target.value) })}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
              <span className="hint">Your time zone: {zone}{typeof window !== 'undefined' && new Date().getTimezoneOffset() % 60 !== 0 ? ' (your clock is offset by half an hour from UTC, so reminders arrive about 30 minutes past the hour)' : ''}.</span>
            </label>
          </div>
        )}
      </section>
    </>
  );
}
