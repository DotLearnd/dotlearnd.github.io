'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useStore } from './Store';
import { cloudEnabled, fetchPublicProfile } from '@/lib/supabase';
import { myRank, profileVisibility } from '@/lib/community';
import { badges as badgesOf, emptyState, streaks, points as pointsOf, counts, type State } from '@/lib/progress';
import { ALL_ITEMS, LEVEL_LABEL, PROBLEMS } from '@/lib/dsa';
import { roleName, moduleInfo } from '@/lib/catalog';
import { MODULE_CONTENT, moduleProgress } from '@/lib/modules';
import { Heatmap, Badges } from './ProgressBits';
import { IShare } from './icons';

/** Points, streaks and solved problems as the database counted them (what the leaderboard shows). */
type Stats = { points: number; streak: number; longest: number; solved: number };
type Remote = { name: string; handle: string; state: State; joined?: string; stats?: Stats };

function ShareButton({ handle, name }: { handle: string; name: string }) {
  const [msg, setMsg] = useState('');
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}?h=${encodeURIComponent(handle)}`;
    const data = { title: `${name} on Korkai`, text: `${name}'s interview prep progress on Korkai`, url };
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(url);
      setMsg('Link copied');
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
      setMsg('Could not copy');
    }
    setTimeout(() => setMsg(''), 2000);
  };
  return <button className="btn" onClick={share}><IShare width={15} height={15} aria-hidden="true" /> {msg || 'Share profile'}</button>;
}

export function PublicProfile() {
  const h = (useSearchParams().get('h') || '').toLowerCase();
  const { state: mine, ready, user, sync } = useStore();
  const [remote, setRemote] = useState<Remote | null | 'missing' | 'private' | 'error'>(null);
  const [myStats, setMyStats] = useState<Stats | undefined>(undefined);
  const isMe = ready && !!h && mine.profile.handle === h;

  // Your own profile shows the numbers the database counted, once your latest work is saved.
  useEffect(() => {
    if (!isMe || !user || !cloudEnabled || sync === 'saving') return;
    let live = true;
    myRank()
      .then(r => { if (live && r.points != null) setMyStats({ points: r.points, streak: r.streak ?? 0, longest: r.longest ?? 0, solved: r.solved ?? 0 }); })
      .catch(() => {});
    return () => { live = false; };
  }, [isMe, user, sync]);

  useEffect(() => {
    if (!h || isMe || !cloudEnabled) return;
    let live = true;
    setRemote(null);
    fetchPublicProfile(h).then(async r => {
      if (!live) return;
      if (!r) {
        const v = await profileVisibility(h).catch(() => 'missing' as const);
        if (live) setRemote(v === 'private' ? 'private' : 'missing');
        return;
      }
      const s = emptyState();
      s.profile = { ...s.profile, name: r.profile.display_name || r.profile.handle, handle: r.profile.handle, roles: r.profile.roles || [], level: r.profile.level };
      for (const d of r.progress) s.done[d.item_key] = { at: d.done_at, ...(d.score != null ? { score: d.score, of: d.max_score } : {}) };
      for (const a of r.activity) s.activity[a.day] = a.count;
      const stats = { points: r.profile.points ?? 0, streak: r.profile.streak ?? 0, longest: r.profile.longest_streak ?? 0, solved: r.profile.solved ?? 0 };
      setRemote({ name: s.profile.name, handle: r.profile.handle, state: s, joined: r.profile.created_at, stats });
    }).catch(() => { if (live) setRemote('error'); });
    return () => { live = false; };
  }, [h, isMe]);

  if (!ready) return <div className="page"><div className="skeleton" style={{ height: 240 }} /></div>;
  if (!h) return <div className="page"><div className="empty">No profile named. Profiles live at /u/?h=handle.</div></div>;

  const data: Remote | null = isMe ? { name: mine.profile.name || mine.profile.handle, handle: mine.profile.handle, state: mine, stats: user ? myStats : undefined } : remote && typeof remote === 'object' ? remote : null;
  if (!data) {
    if (!cloudEnabled) return <div className="page"><div className="empty">Public profiles need Korkai&apos;s online database, which isn&apos;t connected on this copy of the site.</div></div>;
    if (remote === 'private') return (
      <div className="page"><div className="empty">
        <h3 style={{ marginTop: 0 }}>This profile is private</h3>
        <p className="muted">@{h} has chosen to keep their progress to themselves.</p>
        <Link className="btn" href="/leaderboard/">See the leaderboard</Link>
      </div></div>
    );
    if (remote === 'missing') return <div className="page"><div className="empty">I couldn&apos;t find a profile called @{h}.</div></div>;
    if (remote === 'error') return <div className="page"><div className="empty">I couldn&apos;t load this profile just now. Check your connection and try again.</div></div>;
    return <div className="page"><div className="skeleton" style={{ height: 240 }} /></div>;
  }

  const s = data.state;
  // Counted by the database when there is a copy there (like the leaderboard); else worked out here.
  const local = streaks(s.activity);
  const st = data.stats ? { current: data.stats.streak, longest: data.stats.longest } : local;
  const totalPoints = data.stats ? data.stats.points : pointsOf(s);
  const c = counts(s);
  const solved = data.stats ? data.stats.solved : c.problems;
  const all = badgesOf(s);
  const earned = all.filter(b => b.earned).length;
  const roleNames = [...new Set(s.profile.roles.map(r => roleName(r)).filter(Boolean))];
  const dsaDone = ALL_ITEMS.filter(i => s.done[`p:${i.key}`]).length;
  const started = MODULE_CONTENT
    .map(m => ({ id: m.id, name: moduleInfo(m.id).name, p: moduleProgress(s.done, m.id) }))
    .filter(m => m.p.total > 0 && (m.p.read > 0 || m.p.quizzes > 0));
  const daysActive = Object.values(s.activity).filter(n => n > 0).length;

  return (
    <div className="page">
      <div className="card profile-head">
        <div className="avatar lg">{(data.name || data.handle).slice(0, 1).toUpperCase()}</div>
        <div style={{ flex: 1, minWidth: 180 }}>
          <h1 style={{ margin: 0 }}>{data.name}</h1>
          <p className="muted" style={{ margin: '2px 0 0' }}>@{data.handle}{s.profile.level ? ` · ${LEVEL_LABEL[s.profile.level]}` : ''}{roleNames.length ? ` · ${roleNames.join(', ')}` : ''}</p>
          {data.joined ? <p className="tiny faint" style={{ margin: '4px 0 0' }}>Learning on Korkai since {new Date(data.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p> : null}
        </div>
        {(isMe ? mine.profile.isPublic : true) && data.handle ? <ShareButton handle={data.handle} name={data.name} /> : null}
      </div>
      {isMe && !mine.profile.isPublic && <div className="callout small section">This is your profile. It&apos;s private right now, so only you can see it. Turn it public in <Link href="/settings/">Settings</Link> to share it and appear on the leaderboard.</div>}

      <div className="grid four section">
        <div className="card kpi"><span className="label">Points</span><span className="big-number">{totalPoints}</span></div>
        <div className="card kpi"><span className="label">Current streak</span><span className="big-number">{st.current}</span><span className="small muted">{st.current === 1 ? 'day' : 'days'}</span></div>
        <div className="card kpi"><span className="label">Longest streak</span><span className="big-number">{st.longest}</span><span className="small muted">{daysActive} active {daysActive === 1 ? 'day' : 'days'}</span></div>
        <div className="card kpi"><span className="label">Badges</span><span className="big-number">{earned}</span><span className="small muted">of {all.length}</span></div>
      </div>

      <div className="card section"><h3>Activity</h3><Heatmap activity={s.activity} /></div>

      <div className="card section">
        <div className="row between wrap" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Modules</h3>
          <span className="small muted">{c.articles} articles read · {c.quizzes} quizzes · {solved} of {PROBLEMS.length} problems solved</span>
        </div>
        <div className="grid two">
          <div>
            <div className="row between small"><span>DSA path</span><span className="muted">{dsaDone}/{ALL_ITEMS.length}</span></div>
            <div className="bar thin"><span style={{ width: `${ALL_ITEMS.length ? (dsaDone / ALL_ITEMS.length) * 100 : 0}%` }} /></div>
          </div>
          {started.map(m => (
            <div key={m.id}>
              <div className="row between small"><span>{m.name}</span><span className="muted">{m.p.read}/{m.p.total}{m.p.quizTotal ? ` · quizzes ${m.p.quizzes}/${m.p.quizTotal}` : ''}</span></div>
              <div className="bar thin"><span style={{ width: `${m.p.total ? (m.p.read / m.p.total) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </div>
        {!started.length ? <p className="small muted" style={{ marginBottom: 0 }}>No subject modules started yet.</p> : null}
      </div>

      <div className="section">
        <div className="row between wrap"><h2>Badges</h2><span className="small muted">{earned} of {all.length} earned</span></div>
        <Badges badges={all} />
      </div>
    </div>
  );
}
