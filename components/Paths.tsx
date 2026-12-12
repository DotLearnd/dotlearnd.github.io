'use client';
// Paths: one per role, each an ordered list of courses. /paths/ lists them all and
// /paths/<role>/ shows one path with progress, where to start and its best free videos.
import Link from 'next/link';
import { useStore } from './Store';
import { ROLES, roadmapFor, moduleInfo } from '@/lib/catalog';
import { ARTICLES } from '@/lib/dsa';
import { moduleArticles, startArticle } from '@/lib/modules';
import { freeCoursesFor, videosFor, type FreeCourse, type Video } from '@/lib/resources';
import { stats, OrgStrip } from './LearnHome';
import { VideoCard, CreatorStrip } from './Resources';
import { IExternal } from './icons';

function hoursFor(roleId: string) {
  const min = roadmapFor(roleId).reduce((n, m) => n + (m.id === 'dsa' ? ARTICLES.reduce((a, b) => a + (b.minutes || 10), 0) : moduleArticles(m.id).reduce((a, b) => a + b.minutes, 0)), 0);
  return Math.max(1, Math.round(min / 60));
}

export function PathsIndex() {
  const { ready, state } = useStore();
  const mine = ready && state.profile.onboarded ? state.profile.roles : [];
  return (
    <div className="page wide">
      <h1 style={{ marginBottom: 4 }}>Paths</h1>
      <p className="muted" style={{ marginTop: 0 }}>Pick the path for the role you want. Each path is a list of courses in the order to take them. Paths share courses, so progress in one counts in every path that uses it.</p>
      <OrgStrip />
      <div className="grid two" style={{ marginTop: 18 }}>
        {ROLES.map(r => {
          const order = roadmapFor(r.id);
          let done = 0, total = 0;
          for (const m of order) { const st = m.status === 'live' ? stats(state, m) : null; if (st) { done += ready ? st.done : 0; total += st.total; } }
          return (
            <Link key={r.id} href={`/paths/${r.id}/`} className="card hover path-card" style={{ color: 'var(--text)' }}>
              <div className="row between"><strong className="path-name">{r.name}</strong>{mine.includes(r.id) && <span className="badge green">Your path</span>}</div>
              <p className="small muted" style={{ margin: '6px 0 10px' }}>{r.blurb}</p>
              <div className="path-courses">{order.map((m, k) => <span key={m.id} className="path-pill">{k + 1}. {m.short}</span>)}</div>
              <div className="row between" style={{ marginTop: 10 }}>
                <span className="count">{order.length} courses · about {hoursFor(r.id)} h</span>
                {ready && <span className="count">{total ? Math.round((done / total) * 100) : 0}% done</span>}
              </div>
              <div className="bar thin" style={{ marginTop: 6 }}><span style={{ width: `${ready && total ? (done / total) * 100 : 0}%` }} /></div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function PathView({ roleId }: { roleId: string }) {
  const role = ROLES.find(r => r.id === roleId);
  if (!role) return null;
  const order = roadmapFor(roleId);
  // The first video of each course, then the rest, so the picks cover the whole path.
  const vids: Video[] = [];
  const seen = new Set<string>();
  for (let round = 0; round < 3 && vids.length < 6; round++) {
    for (const m of order) {
      const v = videosFor(m.id).filter(x => !seen.has(x.id))[0];
      if (v && vids.length < 6) { vids.push(v); seen.add(v.id); }
    }
  }
  const free: FreeCourse[] = [];
  for (const m of order) for (const c of freeCoursesFor(m.id)) if (!free.some(f => f.url === c.url)) free.push(c);
  return (
    <div className="page">
      <nav className="small muted" style={{ marginBottom: 14 }} aria-label="Breadcrumb">
        <Link href="/paths/">Paths</Link> <span className="faint">/</span> <span>{role.name}</span>
      </nav>
      <div className="small gold" style={{ fontWeight: 650 }}>Path · {order.length} courses · about {hoursFor(roleId)} h</div>
      <h1 style={{ margin: '4px 0' }}>{role.name}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{role.blurb}</p>
      <Roadmap roleId={roleId} />
      {vids.length > 0 && (
        <section className="section" aria-label="Free videos for this path">
          <div className="section-head"><div><h2 style={{ marginBottom: 2 }}>Free videos to start with</h2><span className="small muted">One from each course first. Every course page has more under Watch and read.</span></div><Link href="/resources/" className="small">All resources →</Link></div>
          <CreatorStrip />
          <div className="video-grid">{vids.map(v => <VideoCard key={v.id} v={v} />)}</div>
        </section>
      )}
      {free.length > 0 && (
        <section className="section" aria-label="Free courses for this path">
          <h2>Free courses and books</h2>
          <div className="grid three">
            {free.slice(0, 9).map(c => (
              <a key={c.url} href={c.url} target="_blank" rel="noopener noreferrer" className="card hover res-card">
                <strong style={{ display: 'block' }}>{c.title} <IExternal width={12} /></strong>
                <span className="small muted">{c.by}</span>
                <span className="tiny faint" style={{ display: 'block', marginTop: 6 }}>{c.in.filter(i => order.some(m => m.id === i)).map(i => moduleInfo(i).short).join(' · ')}</span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** A role's modules in study order, with progress and a link to start where it makes sense. */
function Roadmap({ roleId }: { roleId: string }) {
  const { ready, state } = useStore();
  const role = ROLES.find(r => r.id === roleId);
  const order = roadmapFor(roleId);
  if (!role || !order.length) return null;
  const rows = order.map(m => {
    const isLive = m.status === 'live';
    const st = isLive ? stats(state, m) : null;
    const complete = ready && !!st && st.total > 0 && st.done >= st.total;
    return { m, isLive, st, complete };
  });
  const next = rows.find(r => r.isLive && !r.complete);
  let startHref: string | null = null;
  if (next) {
    if (next.m.id === 'dsa') startHref = '/learn/dsa/';
    else {
      const a = startArticle(ready ? state.done : {}, next.m.id, ready ? state.profile.level : null);
      startHref = a ? `/learn/${next.m.id}/${a.slug}/` : `/learn/${next.m.id}/`;
    }
  }
  const started = ready && !!next?.st && next.st.done > 0;
  return (
    <section className="card" style={{ marginBottom: 26 }} aria-label={`${role.name} path`}>
      <div className="section-head" style={{ marginBottom: 6, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>Courses in order</h2>
          <span className="small muted">Fundamentals first, then the role&apos;s own courses, then design and interview prep.</span>
        </div>
        {startHref && next && <Link href={startHref} className="btn primary sm">{started ? 'Continue' : 'Start'} {next.m.short} →</Link>}
      </div>
      <div className="roadmap">
        {rows.map(({ m, isLive, st, complete }, k) => {
          const isNext = next?.m.id === m.id;
          const cls = `roadmap-step${complete ? ' done' : ''}${isNext ? ' next' : ''}${isLive ? '' : ' soon'}`;
          const inner = (
            <>
              <span className="n">{complete ? '✓' : k + 1}</span>
              <span style={{ minWidth: 0 }}>
                <strong style={{ display: 'block' }}>{m.name}</strong>
                {st ? (
                  <>
                    <span className="small muted">{ready ? `${st.done}/${st.total} ${st.unit}` : `${st.articles} articles`}</span>
                    <span className="bar thin" style={{ display: 'block' }}><span style={{ width: `${ready && st.total ? (st.done / st.total) * 100 : 0}%` }} /></span>
                  </>
                ) : <span className="small muted">Being written</span>}
              </span>
              <span className="small gold nowrap">{isLive ? (complete ? 'Done' : isNext ? 'Up next' : 'Open') : ''}</span>
            </>
          );
          return isLive
            ? <Link key={m.id} href={`/learn/${m.id}/`} className={cls}>{inner}</Link>
            : <div key={m.id} className={cls}>{inner}</div>;
        })}
      </div>
      {role.focuses && (
        <div className="focus-pick" style={{ marginTop: 14 }}>
          <div className="small" style={{ marginBottom: 6 }}><strong>Pick a focus</strong> <span className="muted">and add its course to this path, in Settings or when you set up.</span></div>
          <div className="role-chips">
            {role.focuses.map(f => <Link key={f.module} href={`/learn/${f.module}/`} className="link-chip">{f.label}</Link>)}
          </div>
        </div>
      )}
    </section>
  );
}
