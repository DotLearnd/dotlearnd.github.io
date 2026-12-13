'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from './Store';
import { COURSE_GROUPS, MODULES, ROLES, migrateRoles, modulesFor, type Module } from '@/lib/catalog';
import { videosFor } from '@/lib/resources';
import { ARTICLES, STEPS } from '@/lib/dsa';
import { moduleArticles, moduleContent, moduleNeighbours, moduleProgress, parseModuleKey } from '@/lib/modules';
import { addDays, dayKey, stepProgress, type State } from '@/lib/progress';
import { moduleInfo } from '@/lib/catalog';
import { SubjectMark } from './SubjectMark';

/** Articles, and done/total (DSA counts path items, other modules count articles read). */
export function stats(state: State, m: Module) {
  if (m.id === 'dsa') {
    const total = STEPS.reduce((a, s) => a + s.items.length, 0);
    const done = STEPS.reduce((a, s) => a + stepProgress(state, s.n).done, 0);
    return { articles: ARTICLES.length, done, total, unit: 'items done' };
  }
  const p = moduleProgress(state.done, m.id);
  return { articles: moduleArticles(m.id).length, done: p.read, total: p.total, unit: 'read' };
}

export function LearnHome() {
  const { ready, state } = useStore();
  const router = useRouter();
  // Old links such as /learn/?role=backend now open that role's path; "/" opens search.
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('role');
    if (r) {
      const id = ROLES.some(x => x.id === r) ? r : migrateRoles([r], []).roles[0];
      if (id) router.replace(`/paths/${id}/`);
    }
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      e.preventDefault();
      router.push('/search/');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  const mineIds = new Set(ready && state.profile.onboarded ? modulesFor(state.profile.roles, state.profile.extraModules).map(m => m.id) : []);
  const myPath = ready && state.profile.onboarded ? ROLES.find(r => state.profile.roles.includes(r.id)) : undefined;
  const lessons = MODULES.reduce((n, m) => n + (m.id === 'dsa' ? ARTICLES.length : moduleArticles(m.id).length), 0);
  return (
    <div className="page wide">
      <div className="learn-split">
      <div className="learn-head">
      <h1 style={{ marginBottom: 4 }}>Courses</h1>
      <p className="muted" style={{ margin: 0 }}>{MODULES.length} free courses with {lessons} lessons. Each course has modules of short lessons, quizzes, practice, free videos and a final test.</p>
      <OrgStrip />
      </div>
      <SidePanel />
      <div className="learn-body">
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', margin: '4px 0 18px' }}>
        {myPath && <Link className="btn primary sm" href={`/paths/${myPath.id}/`}>Your path: {myPath.name} →</Link>}
        <Link className="btn sm" href="/paths/">{myPath ? 'All paths' : 'Pick a path for your role'} →</Link>
        <Link className="btn sm" href="/resources/">Free videos and courses →</Link>
      </div>
      {COURSE_GROUPS.map(g => {
        const list = g.courses.map(id => MODULES.find(m => m.id === id)).filter((m): m is Module => !!m);
        return (
          <section key={g.id} className="course-group" aria-label={g.name}>
            <div className="section-head"><div><h2 style={{ marginBottom: 2 }}>{g.name}</h2><span className="small muted">{g.blurb}</span></div></div>
            <div className="grid three">
              {list.map(m => <CourseCard key={m.id} m={m} mine={mineIds.has(m.id)} />)}
            </div>
          </section>
        );
      })}
      </div>
      </div>
    </div>
  );
}

/** The four levels of LearnD, in one line, so the words mean the same everywhere. */
export function OrgStrip() {
  return (
    <ol className="org-strip" aria-label="How LearnD is organised">
      <li><Link href="/paths/"><b>Path</b><span>for a role, an ordered list of courses</span></Link></li>
      <li><Link href="/learn/"><b>Course</b><span>one subject, with a final test and badge</span></Link></li>
      <li><span className="org-plain"><b>Module</b><span>a group of lessons inside a course</span></span></li>
      <li><span className="org-plain"><b>Lesson</b><span>an article with a quiz, videos and links</span></span></li>
    </ol>
  );
}

export function CourseCard({ m, mine }: { m: Module; mine?: boolean }) {
  const { ready, state } = useStore();
  const isLive = m.status === 'live';
  const st = isLive ? stats(state, m) : null;
  const vids = videosFor(m.id).length;
  const started = ready && st ? st.done > 0 : false;
  const body = (
    <>
      <div className="cc-top">
        <SubjectMark id={m.id} size={36} />
        {!isLive ? <span className="badge">Coming soon</span> : mine ? <span className="cc-mine">In your plan</span> : null}
      </div>
      <span className="cc-name">{m.name}</span>
      <p className="small muted cc-blurb">{m.blurb}</p>
      {st && (
        <div className="cc-foot">
          <span className="cc-meta">{m.id === 'dsa' ? `${st.articles} lessons · ${st.total} path items` : `${moduleContentSafe(m.id)} modules · ${st.articles} lessons`}{vids ? ` · ${vids} video${vids === 1 ? '' : 's'}` : ''}</span>
          {started && st && (
            <span className="cc-progress">
              <span className="bar thin"><span style={{ width: `${(st.done / st.total) * 100}%` }} /></span>
              <span className="tnum">{st.done} of {st.total} {st.unit}</span>
            </span>
          )}
        </div>
      )}
    </>
  );
  return isLive
    ? <Link href={`/learn/${m.id}/`} className="card hover module-card" style={{ color: 'var(--text)' }}>{body}</Link>
    : <div className="card module-card" style={{ opacity: 0.75 }}>{body}</div>;
}

function moduleContentSafe(id: string) {
  return moduleContent(id)?.sections.length || 0;
}

/** Where to pick up reading: the article after the one read most recently. */
function nextUp(state: State): { title: string; where: string; href: string; pct: number } | null {
  let last: { key: string; at: string } | null = null;
  for (const [key, v] of Object.entries(state.done)) {
    if (!key.startsWith('a:')) continue;
    if (!last || v.at > last.at) last = { key, at: v.at };
  }
  if (!last) return null;
  const mod = parseModuleKey(last.key);
  if (mod) {
    const list = moduleArticles(mod.module);
    const { next } = moduleNeighbours(mod.module, mod.slug);
    const n = next || list.find(a => !state.done[`a:${mod.module}/${a.slug}`]);
    if (!n) return null;
    const i = list.findIndex(a => a.slug === n.slug);
    return { title: n.title, where: `${moduleInfo(mod.module).name}, article ${i + 1} of ${list.length}`, href: `/learn/${mod.module}/${n.slug}/`, pct: Math.round((i / list.length) * 100) };
  }
  const slug = last.key.slice(2);
  const i = ARTICLES.findIndex(a => a.slug === slug);
  const n = (i >= 0 ? ARTICLES.slice(i + 1) : ARTICLES).find(a => !state.done[`a:${a.slug}`]) || ARTICLES.find(a => !state.done[`a:${a.slug}`]);
  if (!n) return null;
  const at = ARTICLES.indexOf(n);
  return { title: n.title, where: `DSA, article ${at + 1} of ${ARTICLES.length}`, href: `/learn/dsa/${n.slug}/`, pct: Math.round((at / ARTICLES.length) * 100) };
}

export function SidePanel() {
  const { ready, state, points, streak } = useStore();
  if (!ready) return <aside className="learn-side" aria-label="Your reading" />;
  const up = nextUp(state);
  const today = dayKey();
  let week = 0;
  for (let k = 0; k < 7; k++) week += state.activity[addDays(today, -k)] || 0;
  return (
    <aside className="learn-side" aria-label="Your reading">
      <div className="card">
        <div className="side-label">{up ? 'Continue' : 'Start here'}</div>
        {up ? (
          <Link href={up.href} className="side-next">
            <strong>{up.title}</strong>
            <span className="small faint">{up.where}</span>
            <span className="bar thin" style={{ display: 'block', marginTop: 10 }}><span style={{ width: `${up.pct}%` }} /></span>
          </Link>
        ) : (
          <Link href="/learn/dsa/" className="side-next">
            <strong>Data structures and algorithms</strong>
            <span className="small faint">The most asked subject, from Big-O up</span>
          </Link>
        )}
      </div>
      <div className="card side-week">
        <div className="side-label">This week</div>
        <div className="side-row"><span>Things done</span><b className="tnum">{week}</b></div>
        <div className="side-row"><span>Day streak</span><b className="tnum">{streak}</b></div>
        <div className="side-row"><span>Points</span><b className="tnum">{points}</b></div>
        <Link href="/progress/" className="small">See all progress →</Link>
      </div>
    </aside>
  );
}

