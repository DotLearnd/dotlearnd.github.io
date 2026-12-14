'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from './Store';
import { useMe } from './useMe';
import { PlainText } from './PlainText';
import { AdminContent } from './AdminContent';
import { IShield } from './icons';
import {
  adminDeletePost, adminRecentPosts, adminReports, adminSetBanned, adminSetHidden, adminStats, adminUsers,
  communityEnabled, friendlyError, REPORT_REASONS, setReportsStatus, timeAgo,
  type AdminStats, type AdminUser, type PostRef, type ReportRow, type ReportTarget,
} from '@/lib/community';

type Tab = 'reports' | 'posts' | 'users' | 'stats' | 'content';
const TABS: { id: Tab; label: string }[] = [
  { id: 'reports', label: 'Reports' },
  { id: 'posts', label: 'Posts' },
  { id: 'users', label: 'Users' },
  { id: 'stats', label: 'Stats' },
  { id: 'content', label: 'Content' },
];
const reasonLabel = (r: string) => REPORT_REASONS.find(x => x.id === r)?.label || r;

function Place({ p }: { p: PostRef }) {
  if (p.type === 'experience') return <Link href={`/companies/${p.place}/#experiences`}>{p.place}</Link>;
  return <code className="tiny">{p.place}</code>;
}

function PostView({ p }: { p: PostRef }) {
  return (
    <div className="admin-post">
      <div className="row wrap tiny faint" style={{ gap: 8 }}>
        <span className="badge">{p.type}</span>
        <Place p={p} />
        {p.extra && <span>{p.extra}</span>}
        <span>by {p.author ? <Link href={`/u/?h=${p.author}`}>@{p.author}</Link> : 'unknown'}{p.author_banned ? ' (banned)' : ''}</span>
        <span>{timeAgo(p.created_at)}</span>
        {p.hidden && <span className="badge red">Hidden</span>}
      </div>
      <PlainText text={p.body.length > 1500 ? p.body.slice(0, 1500) + '…' : p.body} className="admin-post-body" />
    </div>
  );
}

function ReportsTab() {
  const { toast } = useStore();
  const [status, setStatus] = useState<'open' | 'actioned' | 'dismissed'>('open');
  const [groups, setGroups] = useState<{ post: PostRef | null; type: ReportTarget; id: number; reports: ReportRow[] }[] | null>(null);
  const load = () => { setGroups(null); adminReports(status).then(setGroups).catch(e => { toast(friendlyError(e)); setGroups([]); }); };
  useEffect(load, [status]);

  const act = async (g: { type: ReportTarget; id: number }, what: 'hide' | 'restore' | 'delete' | 'dismiss') => {
    try {
      if (what === 'delete') {
        if (!confirm('Delete this post for good?')) return;
        await adminDeletePost(g.type, g.id);
      } else if (what === 'hide') {
        await adminSetHidden(g.type, g.id, true);
        await setReportsStatus(g.type, g.id, 'actioned');
      } else if (what === 'restore') {
        await adminSetHidden(g.type, g.id, false);
        await setReportsStatus(g.type, g.id, 'dismissed');
      } else {
        await setReportsStatus(g.type, g.id, 'dismissed');
      }
      toast(what === 'delete' ? 'Deleted' : what === 'hide' ? 'Hidden' : what === 'restore' ? 'Restored and reports dismissed' : 'Reports dismissed');
      setGroups(cur => (cur || []).filter(x => !(x.type === g.type && x.id === g.id)));
    } catch (e) { toast(friendlyError(e)); }
  };

  return (
    <div>
      <div className="seg" style={{ marginBottom: 14 }}>
        {(['open', 'actioned', 'dismissed'] as const).map(s => <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}
      </div>
      {groups === null ? <div className="skeleton" style={{ height: 180 }} /> : groups.length === 0 ? (
        <div className="empty">{status === 'open' ? 'No open reports. All quiet.' : 'Nothing here.'}</div>
      ) : (
        <div className="stack">
          {groups.map(g => (
            <div key={`${g.type}:${g.id}`} className="card">
              {g.post ? <PostView p={g.post} /> : <p className="muted small">The post was deleted.</p>}
              <div className="admin-reports">
                <div className="group-title" style={{ margin: '12px 0 6px' }}>{g.reports.length} report{g.reports.length === 1 ? '' : 's'}</div>
                <ul className="small">
                  {g.reports.map(r => <li key={r.id}><strong>{reasonLabel(r.reason)}</strong>{r.details ? `: ${r.details}` : ''} <span className="faint tiny">· {timeAgo(r.created_at)}</span></li>)}
                </ul>
              </div>
              {status === 'open' && (
                <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                  {g.post && !g.post.hidden && <button className="btn sm primary" onClick={() => act(g, 'hide')}>Hide</button>}
                  {g.post?.hidden && <button className="btn sm" onClick={() => act(g, 'restore')}>Restore</button>}
                  <button className="btn sm" onClick={() => act(g, 'dismiss')}>Dismiss reports</button>
                  {g.post && <button className="btn sm danger-btn" onClick={() => act(g, 'delete')}>Delete</button>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PostsTab() {
  const { toast } = useStore();
  const [kind, setKind] = useState<ReportTarget>('comment');
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [posts, setPosts] = useState<PostRef[] | null>(null);
  useEffect(() => { setPosts(null); adminRecentPosts(kind, onlyHidden).then(setPosts).catch(e => { toast(friendlyError(e)); setPosts([]); }); }, [kind, onlyHidden]);

  const toggle = async (p: PostRef) => {
    try {
      await adminSetHidden(p.type, p.id, !p.hidden);
      setPosts(cur => (cur || []).map(x => (x.id === p.id ? { ...x, hidden: !p.hidden } : x)));
    } catch (e) { toast(friendlyError(e)); }
  };
  const del = async (p: PostRef) => {
    if (!confirm('Delete this post for good?')) return;
    try {
      await adminDeletePost(p.type, p.id);
      setPosts(cur => (cur || []).filter(x => x.id !== p.id));
    } catch (e) { toast(friendlyError(e)); }
  };

  return (
    <div>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <div className="seg">
          <button aria-pressed={kind === 'comment'} onClick={() => setKind('comment')}>Comments</button>
          <button aria-pressed={kind === 'experience'} onClick={() => setKind('experience')}>Experiences</button>
        </div>
        <label className="row small" style={{ gap: 8 }}><input type="checkbox" className="check" checked={onlyHidden} onChange={e => setOnlyHidden(e.target.checked)} /> Hidden only</label>
      </div>
      {posts === null ? <div className="skeleton" style={{ height: 180 }} /> : posts.length === 0 ? <div className="empty">Nothing yet.</div> : (
        <div className="stack">
          {posts.map(p => (
            <div key={p.id} className="card">
              <PostView p={p} />
              <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                <button className="btn sm" onClick={() => toggle(p)}>{p.hidden ? 'Unhide' : 'Hide'}</button>
                <button className="btn sm danger-btn" onClick={() => del(p)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function UsersTab() {
  const { toast, user } = useStore();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const search = (term: string) => { setRows(null); adminUsers(term).then(setRows).catch(e => { toast(friendlyError(e)); setRows([]); }); };
  useEffect(() => search(''), []);

  const ban = async (u: AdminUser) => {
    const next = !u.banned;
    if (next && !confirm(`Ban @${u.handle || 'this user'}? They will not be able to post, comment or report, and they leave the leaderboard.`)) return;
    try {
      await adminSetBanned(u.id, next);
      setRows(cur => (cur || []).map(x => (x.id === u.id ? { ...x, banned: next } : x)));
      toast(next ? 'Banned' : 'Ban lifted');
    } catch (e) { toast(friendlyError(e)); }
  };

  return (
    <div>
      <form className="filters" onSubmit={e => { e.preventDefault(); search(q); }}>
        <input type="search" placeholder="Search by handle or name" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn sm" type="submit">Search</button>
      </form>
      {rows === null ? <div className="skeleton" style={{ height: 200 }} /> : rows.length === 0 ? <div className="empty">No one matches.</div> : (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="table">
            <thead><tr><th>Learner</th><th>Points</th><th>Streak</th><th>Joined</th><th>Last active</th><th /></tr></thead>
            <tbody>
              {rows.map(u => (
                <tr key={u.id}>
                  <td>
                    {u.handle ? <Link href={`/u/?h=${u.handle}`}>@{u.handle}</Link> : <span className="faint">no handle</span>}
                    {u.display_name && <div className="tiny faint">{u.display_name}</div>}
                    <div className="row" style={{ gap: 4, marginTop: 2 }}>
                      {u.is_admin && <span className="badge gold">admin</span>}
                      {!u.is_public && <span className="badge">private</span>}
                      {u.banned && <span className="badge red">banned</span>}
                    </div>
                  </td>
                  <td>{u.points}</td>
                  <td>{u.streak}</td>
                  <td className="small">{new Date(u.created_at).toLocaleDateString()}</td>
                  <td className="small">{u.last_active || '—'}</td>
                  <td>{u.id !== user?.id && !u.is_admin && <button className={`btn sm ${u.banned ? '' : 'danger-btn'}`} onClick={() => ban(u)}>{u.banned ? 'Unban' : 'Ban'}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatsTab() {
  const { toast } = useStore();
  const [s, setS] = useState<AdminStats | null>(null);
  useEffect(() => { adminStats().then(setS).catch(e => toast(friendlyError(e))); }, []);
  if (!s) return <div className="skeleton" style={{ height: 200 }} />;
  const tiles: [string, number, string?][] = [
    ['Learners', s.users, `${s.public_profiles} public`],
    ['Signed up this week', s.new_this_week],
    ['Active today', s.active_today, `${s.active_week} this week`],
    ['Comments', s.comments, `${s.comments_week} this week`],
    ['Interview experiences', s.experiences],
    ['Open reports', s.open_reports, `${s.hidden_posts} posts hidden`],
    ['Phone reminders', s.push_subscribers, `${s.email_reminders} email`],
    ['Published extras', s.content_published, `${s.banned} banned users`],
  ];
  return (
    <div className="grid four">
      {tiles.map(([label, n, sub]) => (
        <div key={label} className="card kpi">
          <span className="label">{label}</span>
          <span className="big-number">{n}</span>
          {sub && <span className="small muted">{sub}</span>}
        </div>
      ))}
    </div>
  );
}

export function AdminPanel() {
  const { ready, user } = useStore();
  const me = useMe();
  const [tab, setTab] = useState<Tab>('reports');

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab') as Tab | null;
    if (t && TABS.some(x => x.id === t)) setTab(t);
  }, []);
  const go = (t: Tab) => {
    setTab(t);
    history.replaceState(null, '', `?tab=${t}`);
  };

  if (!communityEnabled) return <div className="page"><h1>Admin</h1><div className="empty">The admin panel works once Korkai is connected to Supabase. See the README for setup.</div></div>;
  if (!ready || (user && me.loading)) return <div className="page"><div className="skeleton" style={{ height: 300 }} /></div>;
  if (!user) return <div className="page"><h1>Admin</h1><div className="empty"><Link href="/signin/">Sign in</Link> with an admin account.</div></div>;
  if (!me.admin) return <div className="page"><h1>Admin</h1><div className="empty">Not allowed. This page is for Korkai admins.</div></div>;

  return (
    <div className="page">
      <h1 className="row" style={{ gap: 12 }}><IShield width={28} height={28} /> Admin</h1>
      <div className="tabs" role="tablist" aria-label="Admin sections">
        {TABS.map(t => <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => go(t.id)}>{t.label}</button>)}
      </div>
      <div role="tabpanel" className="section" style={{ marginTop: 18 }}>
        {tab === 'reports' && <ReportsTab />}
        {tab === 'posts' && <PostsTab />}
        {tab === 'users' && <UsersTab />}
        {tab === 'stats' && <StatsTab />}
        {tab === 'content' && <AdminContent />}
      </div>
    </div>
  );
}
