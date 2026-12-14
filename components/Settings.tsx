'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useStore } from './Store';
import { useTheme } from './Shell';
import { ReminderSettings } from './ReminderSettings';
import { ROLES, COMPANIES, MODULES } from '@/lib/catalog';
import { LEVEL_LABEL, type Level } from '@/lib/dsa';
import { emptyState, cleanHandle, type State } from '@/lib/progress';
import { cloudEnabled, deleteMyAccount, handleTaken, resetCloud, signOut } from '@/lib/supabase';

function SettingsInner() {
  const { ready, state, setProfile, replaceState, user, sync, toast } = useStore();
  const { theme, setTheme } = useTheme();
  const p = state.profile;
  const [handle, setHandle] = useState(p.handle);
  const [handleMsg, setHandleMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  if (!ready) return <div className="page"><div className="skeleton" style={{ height: 300 }} /></div>;

  const toggle = (field: 'roles' | 'companies' | 'extraModules', id: string) =>
    setProfile({ [field]: p[field].includes(id) ? p[field].filter(x => x !== id) : [...p[field], id] });

  const saveHandle = async () => {
    const h = cleanHandle(handle);
    if (h.length < 3) return setHandleMsg('Use at least 3 letters or numbers.');
    if (user && (await handleTaken(h, user.id))) return setHandleMsg('That name is taken. Try another.');
    setHandle(h); setProfile({ handle: h }); setHandleMsg('Saved.');
  };
  const exportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `korkai-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const importData = async (f: File) => {
    try {
      const s = JSON.parse(await f.text()) as State;
      if (s.v !== 1 || !s.done || !s.profile) throw new Error();
      replaceState({ ...emptyState(), ...s, profile: { ...emptyState().profile, ...s.profile }, updatedAt: new Date().toISOString() });
      toast('Progress imported');
    } catch { toast('That file is not a Korkai export'); }
  };
  const removeAccount = async () => {
    if (!confirm('Delete your Korkai account? Your progress, comments, interview experiences and profile are removed for good. This cannot be undone.')) return;
    try { await deleteMyAccount(); toast('Your account has been deleted'); }
    catch { toast('Could not delete your account. Check your connection and try again.'); }
  };

  const reset = async () => {
    if (!confirm('Delete all your progress and start again? This cannot be undone.')) return;
    if (user) {
      try { await resetCloud(user.id); }
      catch { toast('Could not clear your saved progress online. Check your connection and try again.'); return; }
    }
    // Keep who you are (name, handle, public or private); clear everything you've done.
    const keep = { name: state.profile.name, handle: state.profile.handle, isPublic: state.profile.isPublic };
    replaceState({ ...emptyState(), profile: { ...emptyState().profile, ...keep }, updatedAt: new Date().toISOString() });
    toast('Progress cleared');
  };

  return (
    <div className="page" style={{ maxWidth: 860 }}>
      <h1>Settings</h1>

      <section className="card section">
        <h3>Account</h3>
        {user ? (
          <div className="row between wrap">
            <span className="small">Signed in{user.email ? ` as ${user.email}` : ''} · {sync === 'saved' ? 'All changes saved' : sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Saving failed, will retry' : 'Local'}</span>
            <button className="btn sm" onClick={() => signOut()}>Sign out</button>
          </div>
        ) : (
          <div className="row between wrap">
            <span className="small muted">{cloudEnabled ? 'Not signed in. Progress is saved in this browser only.' : 'Accounts are not switched on in this copy. Progress is saved in this browser.'}</span>
            {cloudEnabled && <Link className="btn sm primary" href="/signin/">Sign in</Link>}
          </div>
        )}
      </section>

      <section className="card section form-grid">
        <h3 style={{ margin: 0 }}>Profile</h3>
        <label className="field"><span>Name</span><input type="text" value={p.name} maxLength={40} onChange={e => setProfile({ name: e.target.value })} /></label>
        <label className="field"><span>Profile name (for your public link)</span>
          <div className="row"><input type="text" value={handle} onChange={e => { setHandle(e.target.value); setHandleMsg(''); }} /><button className="btn" onClick={saveHandle}>Save</button></div>
          <span className="hint">{handleMsg || 'Letters, numbers and dashes.'}</span>
        </label>
        <label className="row" style={{ gap: 10 }}><input type="checkbox" className="check" checked={p.isPublic} onChange={e => setProfile({ isPublic: e.target.checked })} /> <span>Show my profile publicly and on the leaderboard</span></label>
        {p.handle && <Link href={`/u/?h=${p.handle}`} className="small">See my profile page</Link>}
      </section>

      <section className="card section">
        <h3>Goal</h3>
        <div className="group-title">Roles</div>
        <div className="chip-select">{ROLES.map(r => <button key={r.id} aria-pressed={p.roles.includes(r.id)} onClick={() => toggle('roles', r.id)}>{r.name}</button>)}</div>
        {ROLES.filter(r => r.focuses && p.roles.includes(r.id)).map(r => (
          <div key={r.id} className="focus-pick">
            <div className="tiny muted" style={{ marginBottom: 6 }}>{r.name} focus</div>
            <div className="chip-select" role="group" aria-label={`${r.name} focus`}>{r.focuses!.map(f => <button key={f.module} aria-pressed={p.extraModules.includes(f.module)} onClick={() => toggle('extraModules', f.module)}>{f.label}</button>)}</div>
          </div>
        ))}
        <div className="group-title">Companies</div>
        <div className="chip-select">{COMPANIES.map(c => <button key={c.id} aria-pressed={p.companies.includes(c.id)} onClick={() => toggle('companies', c.id)}>{c.name}</button>)}</div>
        <div className="group-title">Extra subjects</div>
        <div className="chip-select">{MODULES.map(m => <button key={m.id} aria-pressed={p.extraModules.includes(m.id)} onClick={() => toggle('extraModules', m.id)}>{m.short}</button>)}</div>
        <div className="group-title">DSA starting level</div>
        <div className="seg">{(['beginner', 'intermediate', 'advanced'] as Level[]).map(l => <button key={l} aria-pressed={p.level === l} onClick={() => setProfile({ level: l })}>{LEVEL_LABEL[l]}</button>)}</div>
        <p className="small muted" style={{ marginTop: 12 }}>Dates and daily hours are on the <Link href="/planner/">Planner</Link>. <Link href="/start/">Run the setup again</Link></p>
      </section>

      <ReminderSettings />

      <section className="card section">
        <h3>Look</h3>
        <div className="seg">{(['light', 'dark'] as const).map(t => <button key={t} aria-pressed={theme === t} onClick={() => setTheme(t)}>{t === 'dark' ? 'Dark' : 'Light'}</button>)}</div>
      </section>

      <section className="card section">
        <h3>Your data</h3>
        <p className="small muted">Download a copy of your progress, bring one back, or start over. <Link href="/privacy/">What Korkai keeps about you</Link></p>
        <div className="row wrap">
          <button className="btn" onClick={exportData}>Download my progress</button>
          <button className="btn" onClick={() => file.current?.click()}>Import a file</button>
          <input ref={file} type="file" accept="application/json" hidden onChange={e => e.target.files?.[0] && importData(e.target.files[0])} />
          <button className="btn" style={{ color: 'var(--red)' }} onClick={reset}>Delete all progress</button>
          {user && <button className="btn" style={{ color: 'var(--red)' }} onClick={removeAccount}>Delete my account</button>}
        </div>
      </section>
    </div>
  );
}

/** Waits until the saved state has loaded, so the form starts from the learner's real values. */
export function Settings() {
  const { ready, user, cloudLoaded } = useStore();
  // Wait for the account's saved data, so edits made now are not overwritten when it arrives.
  if (!ready || (user && !cloudLoaded)) return <div className="page"><div className="skeleton" style={{ height: 300 }} /></div>;
  return <SettingsInner key={user?.id || 'local'} />;
}
