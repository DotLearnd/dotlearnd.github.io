'use client';
import Link from 'next/link';
import { useStore } from './Store';
import { buildPlan, formatMinutes } from '@/lib/planner';
import { ARTICLES, PROBLEMS, STEPS, START_STEP, keyFor, stepArticles } from '@/lib/dsa';
import { stepProgress, daysBetween, dayKey, counts } from '@/lib/progress';
import { modulesFor, MODULES, ROLES, type Module } from '@/lib/catalog';
import { allModuleArticles, moduleProgress, startArticle } from '@/lib/modules';
import type { State } from '@/lib/progress';

/** Every article on LearnD: DSA plus every subject module. */
const TOTAL_ARTICLES = ARTICLES.length + allModuleArticles.length;
const LIVE_SUBJECTS = MODULES.filter(m => m.status === 'live');

/** Done and total for one module: DSA counts path items, other modules count articles read. */
function progressOf(state: State, m: Module) {
  if (m.id === 'dsa') {
    const total = STEPS.reduce((a, s) => a + s.items.length, 0);
    const done = STEPS.reduce((a, s) => a + stepProgress(state, s.n).done, 0);
    return { done, total, unit: 'items' };
  }
  const p = moduleProgress(state.done, m.id);
  return { done: p.read, total: p.total, unit: 'articles' };
}
import { Heatmap } from './ProgressBits';
import { Logo, IStar, ICheck } from './icons';
import { Visualizer } from './Visualizer';
import { TerminalHero } from './TerminalHero';
import { CountUp } from './Motion';
import { TiltGrid, Ring, StreakFlame, WeekBars, TopicStrip, DailyQuestion } from './LiveTiles';

export function Home() {
  const { ready, state } = useStore();
  if (!ready) return <div className="page"><div className="skeleton" style={{ height: 220 }} /></div>;
  return state.profile.onboarded ? <Dashboard /> : <Landing />;
}

function Landing() {
  return (
    <div className="page">
      <section className="hero">
        <div className="hero-text">
          <div className="row" style={{ marginBottom: 18 }}><Logo size={44} /><span className="badge gold">Free. No ads. No paywall.</span></div>
          <h1>Prepare for your interview, <em>one clear step</em> at a time.<span className="caret big" aria-hidden="true" /></h1>
          <p className="lead">LearnD builds a plan around your role, your target companies and your interview date. Learn each pattern with step-by-step visuals, practise on LeetCode, and watch your streak grow.</p>
          <div className="row wrap" style={{ marginTop: 22 }}>
            <Link href="/start/" className="btn primary lg">Get started, it takes 3 minutes</Link>
            <Link href="/learn/" className="btn lg">Browse {LIVE_SUBJECTS.length > 1 ? `${LIVE_SUBJECTS.length} subjects` : 'the DSA path'}</Link>
          </div>
        </div>
        <TerminalHero />
      </section>
      <section className="section grid three">
        {[
          ['▶', 'See it move', `${new Set(ARTICLES.flatMap(a => a.viz)).size} visualizers walk through pointers, trees, graphs and DP tables one step at a time.${allModuleArticles.some(a => a.diagrams > 0) ? ' Theory articles add animated protocol and architecture diagrams.' : ''}`],
          ['{ }', 'Four languages', 'Every code example in Python, C++, Java and JavaScript. Pick yours once and it sticks.'],
          ['◎', 'Starts where you are', 'A short placement quiz sets your level, so you skip what you already know.'],
          ['▦', 'A plan that adapts', 'Give your interview date and daily hours. Miss a day and the plan spreads the work again.'],
          ['🔥', 'Stay motivated', 'Streaks, points, badges, an activity heatmap and one global leaderboard.'],
          ['⇩', 'Works offline', 'Install it on your phone or laptop and read articles without internet.'],
        ].map(([ic, t, d]) => (
          <div key={t} className="card tile feature"><span className="ic">{ic}</span><div><h3>{t}</h3><p className="muted small" style={{ margin: 0 }}>{d}</p></div></div>
        ))}
      </section>
      <section className="section">
        <div className="section-head"><h2>Try a visualizer</h2><span className="small muted">Press Next, or type your own numbers</span></div>
        <Visualizer id="two-pointers" />
      </section>
      <section className="section card" style={{ textAlign: 'center' }}>
        <h2><CountUp value={LIVE_SUBJECTS.length} /> subject{LIVE_SUBJECTS.length === 1 ? '' : 's'}, <CountUp value={TOTAL_ARTICLES} /> articles, <CountUp value={PROBLEMS.length} ms={1400} /> problems</h2>
        <p className="muted">{landingLine()}</p>
        <Link href="/start/" className="btn primary">Start my plan</Link>
      </section>
    </div>
  );
}

function Dashboard() {
  const { state, points, streak, longest } = useStore();
  const p = state.profile;
  const plan = buildPlan(state);
  const today = plan.days[0];
  const c = counts(state);
  const start = START_STEP[p.level || 'beginner'];
  const current = STEPS.find(s => s.n >= start && stepProgress(state, s.n).done < s.items.length) || STEPS[STEPS.length - 1];
  const sp = stepProgress(state, current.n);
  const daysLeft = p.interviewDate ? daysBetween(dayKey(), p.interviewDate) : null;
  const doneToday = state.activity[dayKey()] || 0;
  const mods = modulesFor(p.roles, p.extraModules);
  const liveMods = mods.filter(m => m.status === 'live');
  const unread = (a: { slug: string }) => !state.done[keyFor.article(a.slug)];
  const nextArticle = stepArticles(current).find(unread) || STEPS.filter(s => s.n >= current.n).flatMap(stepArticles).find(unread);
  // One ring per chosen role, filled by every live module in that role.
  const roleRings = ROLES.filter(r => p.roles.includes(r.id)).map(r => {
    const inRole = MODULES.filter(m => r.modules.includes(m.id) && m.status === 'live');
    const t = inRole.reduce((a, m) => { const pr = progressOf(state, m); return { done: a.done + pr.done, total: a.total + pr.total }; }, { done: 0, total: 0 });
    const next = inRole.find(m => { const pr = progressOf(state, m); return pr.done < pr.total; });
    return { id: r.id, name: r.name, ...t, next };
  });
  // The next lesson in up to four of the learner's courses, so the paths tile shows where to go.
  const upNext = liveMods.filter(m => m.id !== 'dsa').map(m => {
    const pr = progressOf(state, m);
    const next = startArticle(state.done, m.id, p.level);
    return next && pr.done < pr.total ? { id: m.id, course: m.short || m.name, title: next.title, href: `/learn/${m.id}/${next.slug}/`, done: pr.done, total: pr.total, pct: pr.total ? Math.round((pr.done / pr.total) * 100) : 0 } : null;
  }).filter((u): u is NonNullable<typeof u> => !!u).sort((a, b) => b.pct - a.pct).slice(0, 4);
  const rings = roleRings.length ? roleRings : liveMods.slice(0, 3).map(m => ({ id: m.id, name: m.name, ...progressOf(state, m), next: m }));
  return (
    <div className="page">
      <div className="row between wrap" style={{ marginBottom: 22 }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>{greeting()}{p.name ? `, ${p.name.split(' ')[0]}` : ''}<span className="caret" aria-hidden="true" /></h1>
          <p className="muted" style={{ margin: 0 }}>
            {daysLeft !== null && daysLeft >= 0 ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} to your interview. ` : ''}
            {doneToday ? `You've done ${doneToday} thing${doneToday > 1 ? 's' : ''} today.` : streak ? 'Do one thing today to keep your streak going.' : 'Do one thing today to start a streak.'}
          </p>
        </div>
        <Link href="/learn/dsa/" className="btn primary">Continue learning</Link>
      </div>

      <TiltGrid className="home-bento">
        <div className="card tile tile-paths">
          <div className="tile-label">Your paths</div>
          <div className="stack" style={{ gap: 6 }}>
            {rings.slice(0, 4).map(r => (
              <Link key={r.id} prefetch={false} href={r.next ? `/learn/${r.next.id}/` : '/paths/'} className="ring-row">
                <Ring value={r.done} total={r.total} label={r.name} />
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block' }}>{r.name}</strong>
                  <span className="small muted">{r.done}/{r.total} done{r.next ? ` · next: ${r.next.short || r.next.name}` : ' · all done'}</span>
                </span>
              </Link>
            ))}
          </div>
          {upNext.length > 0 && (
            <>
              <div className="tile-label" style={{ marginTop: 16 }}>Up next in your courses</div>
              <div className="stack" style={{ gap: 6 }}>
                {upNext.map(u => (
                  <Link key={u.id} href={u.href} prefetch={false} className="next-row">
                    <span className="next-dot" style={{ ['--p' as string]: `${u.pct}%` }} aria-hidden="true" />
                    <span style={{ minWidth: 0, flex: 1 }}><span className="next-title">{u.title}</span><span className="tiny muted">{u.course} · {u.done}/{u.total} read</span></span>
                    <span className="next-go" aria-hidden="true">→</span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="card tile kpi tile-streak">
          <span className="label">Day streak</span>
          <StreakFlame streak={streak} />
          <span className="big-number"><CountUp value={streak} /></span>
          <span className="small muted">Longest: {longest}</span>
        </div>

        <div className="card tile kpi tile-points">
          <span className="label">Points</span>
          <span className="big-number row" style={{ gap: 6 }}><IStar width={26} className="star-live" style={{ color: 'var(--gold)' }} /><CountUp value={points} /></span>
          <Link href="/leaderboard/" className="small">See leaderboard</Link>
          <div className="mini-stats">
            <span className="mini"><span className="label">Problems solved</span><span className="mini-number"><CountUp value={c.problems} /></span><span className="tiny muted">of {PROBLEMS.length}</span></span>
            <span className="mini"><span className="label">Articles read</span><span className="mini-number"><CountUp value={c.articles} /></span><span className="tiny muted">of {TOTAL_ARTICLES} in {LIVE_SUBJECTS.length} subject{LIVE_SUBJECTS.length === 1 ? '' : 's'}</span></span>
          </div>
        </div>

        <div className="tile tile-daily"><DailyQuestion /></div>

        <div className="card tile tile-plan">
          <div className="section-head" style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>Today&apos;s plan</h3><Link href="/planner/" className="small">Full plan</Link></div>
          {plan.pace === 'behind' && <div className="callout small" style={{ marginBottom: 10 }}>You&apos;re a little behind. I&apos;ve spread the missed work over the days left.</div>}
          {today ? (
            <>
              <p className="small muted">{formatMinutes(today.minutes)} · {today.entries.length} item{today.entries.length > 1 ? 's' : ''}</p>
              <div className="stack" style={{ gap: 6 }}>
                {today.entries.slice(0, 5).map(e => (
                  <Link key={e.key} href={e.href} prefetch={false} className="article-card" style={{ padding: '9px 12px' }}>
                    <span className="ic" style={{ width: 30, height: 30 }}>{e.type === 'article' ? '❏' : e.type === 'quiz' ? '?' : '✓'}</span>
                    <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontWeight: 600 }}>{e.title}</span><span className="tiny muted">{e.moduleName ? `${e.moduleName} · ` : ''}{e.stepTitle} · {e.minutes} min</span></span>
                  </Link>
                ))}
                {today.entries.length > 5 && <span className="small muted">and {today.entries.length - 5} more</span>}
              </div>
            </>
          ) : (
            <p className="muted"><ICheck width={16} /> Everything in your plan is done. Brilliant.</p>
          )}
        </div>

        <div className="card tile tile-here">
          <div className="section-head" style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>You are here</h3><span className="small muted">Step {current.n} of {STEPS.length}</span></div>
          <div className="row" style={{ gap: 14, alignItems: 'center' }}>
            <Ring value={sp.done} total={sp.total} size={64} label={current.title} />
            <div style={{ minWidth: 0 }}><h2 style={{ marginBottom: 2 }}>{current.title}</h2><p className="small muted" style={{ margin: 0 }}>{sp.done} of {sp.total} done</p></div>
          </div>
          <p className="small muted">{current.blurb}</p>
          <div className="row wrap" style={{ gap: 8 }}>
            <Link href={`/learn/dsa/#step-${current.n}`} className="btn">Open step {current.n}</Link>
            {nextArticle && <Link href={`/learn/dsa/${nextArticle.slug}/`} className="btn ghost">Read: {nextArticle.title}</Link>}
          </div>
        </div>

        <div className="card tile tile-week">
          <div className="section-head" style={{ marginBottom: 6 }}><h3 style={{ margin: 0 }}>This week</h3><Link href="/progress/" className="small">Progress and badges</Link></div>
          <WeekBars activity={state.activity} />
          <TopicStrip items={liveMods.map(m => ({ href: `/learn/${m.id}/`, label: m.short || m.name }))} />
        </div>
      </TiltGrid>

      <div className="card section">
        <div className="section-head" style={{ marginBottom: 10 }}><h3 style={{ margin: 0 }}>Activity</h3><Link href="/progress/" className="small">Progress and badges</Link></div>
        <Heatmap activity={state.activity} />
      </div>

      <div className="section">
        <div className="section-head"><h2>Your modules</h2><Link href="/learn/" className="small">All modules</Link></div>
        <TiltGrid className="grid three">
          {[...liveMods, ...mods.filter(m => m.status !== 'live')].slice(0, 9).map(m => {
            const live = m.status === 'live';
            const pr = live ? progressOf(state, m) : null;
            const next = live && m.id !== 'dsa' ? startArticle(state.done, m.id, p.level) : undefined;
            return (
              <Link key={m.id} prefetch={false} href={live ? `/learn/${m.id}/` : '/learn/'} className="card hover tile module-card" style={{ color: 'var(--text)', textDecoration: 'none', opacity: live ? 1 : 0.7 }}>
                <div className="row between"><strong>{m.name}</strong>{live ? <span className="count">{pr!.done}/{pr!.total} {pr!.unit}</span> : <span className="badge">Being written</span>}</div>
                <p className="small muted" style={{ margin: '6px 0 0' }}>{live && next && pr!.done < pr!.total ? `Next: ${next.title}` : m.blurb}</p>
                {pr && <div className="bar thin"><span style={{ width: `${pr.total ? (pr.done / pr.total) * 100 : 0}%` }} /></div>}
              </Link>
            );
          })}
        </TiltGrid>
      </div>
    </div>
  );
}

function landingLine() {
  const live = LIVE_SUBJECTS.filter(m => m.id !== 'dsa');
  const soon = MODULES.filter(m => m.status !== 'live');
  if (!live.length) return `DSA is live now. Databases, OS, networks, system design and ${ROLES.length} role paths are on the way.`;
  const names = live.slice(0, 5).map(m => m.short).join(', ') + (live.length > 5 ? ` and ${live.length - 5} more` : '');
  return soon.length
    ? `DSA plus ${names}, across ${ROLES.length} role paths. More subjects are being written.`
    : `DSA plus ${names}: every subject for all ${ROLES.length} role paths.`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
