'use client';
// One article page for every subject: DSA articles (from app/learn/dsa/[slug]) and
// subject module articles (from app/learn/[module]/[slug]) share this view.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Segment, Heading } from '@/lib/markdown';
import { keyFor, LEVEL_LABEL, POINTS, type ArticleMeta, type PathItem, type Level } from '@/lib/dsa';
import { moduleKey } from '@/lib/modules';
import { CodeTabs } from './CodeTabs';
import { Visualizer } from './Visualizer';
import { Diagram } from './Diagram';
import { Quiz, type Q } from './Quiz';
import { ProblemRow } from './ProblemRow';
import { useStore } from './Store';
import { Comments } from './Comments';
import { LessonVideos } from './Resources';
import { PY_EXERCISES, pyKey } from '@/lib/py-exercises';

interface Shared {
  segments: Segment[];
  headings: Heading[];
  quiz: Q[];
}

/** A DSA article (the original props, unchanged). */
interface DsaProps extends Shared {
  meta: ArticleMeta;
  step: { n: number; title: string } | null;
  prev: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
  problems: PathItem[];
  module?: undefined;
}

/** A subject module article. */
interface ModuleProps extends Shared {
  module: { id: string; name: string };
  meta: { slug: string; title: string; summary: string; level: Level; minutes: number };
  section: string | null;
  prev: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
  problems?: PathItem[];
}

type Crumb = { href: string; label: string };

export function ArticleView(props: DsaProps | ModuleProps) {
  const { meta, segments, headings, quiz } = props;
  const isModule = props.module !== undefined;
  const base = isModule ? `/learn/${props.module.id}/` : '/learn/dsa/';
  const crumbs: Crumb[] = isModule
    ? [{ href: '/learn/', label: 'Courses' }, { href: base, label: props.module.name }, ...(props.section ? [{ href: base + '#section-' + slugish(props.section), label: props.section }] : [])]
    : [{ href: '/learn/dsa/', label: 'DSA path' }, ...(props.step ? [{ href: `/learn/dsa/#step-${props.step.n}`, label: `Step ${props.step.n}: ${props.step.title}` }] : [])];
  const readKey = isModule ? moduleKey.article(props.module.id, meta.slug) : keyFor.article(meta.slug);
  const quizKey = isModule ? moduleKey.quiz(props.module.id, meta.slug) : keyFor.quiz(meta.slug);
  const problems = props.problems || [];
  const vizCount = segments.filter(s => s.kind === 'viz').length;
  const diagramCount = segments.filter(s => s.kind === 'diagram').length;
  const prev = props.prev ? { href: base + props.prev.slug + '/', title: props.prev.title } : null;
  const next = props.next ? { href: base + props.next.slug + '/', title: props.next.title } : null;
  const { isDone, markDone, toggle, state } = useStore();
  const read = isDone(readKey);
  const quizEntry = state.done[quizKey];
  const [active, setActive] = useState('');

  // Highlight the section being read in the table of contents.
  useEffect(() => {
    const ids = [...headings.map(h => h.id), 'quiz'];
    let raf = 0;
    const update = () => {
      raf = 0;
      let cur = ids[0] || '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 110) cur = id;
      }
      setActive(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [headings]);

  return (
    <div className="page">
      <div className="article-layout">
        <article>
          <nav className="small muted" style={{ marginBottom: 14 }} aria-label="Breadcrumb">
            {crumbs.map((c, k) => <span key={c.href + k}>{k > 0 && <> <span className="faint">/</span> </>}<Link href={c.href}>{c.label}</Link></span>)}
          </nav>
          <h1>{meta.title}</h1>
          <p className="muted" style={{ fontSize: '1.08rem' }}>{meta.summary}</p>
          <div className="row wrap" style={{ marginBottom: 26 }}>
            <span className="badge gold">{LEVEL_LABEL[meta.level]}</span>
            <span className="badge">{meta.minutes} min read</span>
            {vizCount > 0 && <span className="badge blue">{vizCount} visualizer{vizCount > 1 ? 's' : ''}</span>}
            {diagramCount > 0 && <span className="badge blue">{diagramCount} animated diagram{diagramCount > 1 ? 's' : ''}</span>}
            {quiz.length > 0 && <span className="badge">{quiz.length}-question quiz</span>}
            {read && <span className="badge green">Read</span>}
          </div>
          <div className="prose">
            {segments.map((s, k) =>
              s.kind === 'html' ? <div key={k} dangerouslySetInnerHTML={{ __html: s.html }} /> :
              s.kind === 'code' ? <CodeTabs key={k} blocks={s.blocks} /> :
              s.kind === 'diagram' ? <Diagram key={k} diagram={s.diagram} /> :
              <Visualizer key={k} id={s.id} />,
            )}
          </div>

          <div className="card" style={{ marginTop: 30, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <strong>{read ? 'You have read this article.' : 'Finished reading?'}</strong>
              <div className="small muted">{read ? 'It counts toward your streak and your plan.' : `Mark it as read for ${POINTS.article} points.`}</div>
            </div>
            <button className={`btn ${read ? '' : 'primary'}`} onClick={() => toggle(readKey, POINTS.article)}>{read ? 'Mark as unread' : 'Mark as read'}</button>
          </div>

          {isModule && <LessonVideos course={props.module.id} lesson={meta.slug} />}

          {quiz.length > 0 && (
            <section className="section" id="quiz" style={{ scrollMarginTop: 80 }}>
              <div className="section-head">
                <h2>Check yourself</h2>
                {quizEntry && <span className="small muted">Best score: {quizEntry.score}/{quizEntry.of}</span>}
              </div>
              <Quiz
                questions={quiz}
                title={`${quiz.length} questions`}
                onFinish={(score, of) => {
                  const prevBest = quizEntry?.score ?? 0;
                  markDone(quizKey, { score, of }, Math.max(0, score - prevBest) * POINTS.quizCorrect || undefined);
                  if (!read && score >= Math.ceil(of * 0.6)) markDone(readKey, {}, POINTS.article);
                }}
              />
            </section>
          )}

          {problems.length > 0 && (
            <section className="section">
              <div className="section-head"><h2>Practice these</h2><span className="small muted">Solve on LeetCode, then tick them off</span></div>
              <div className="card" style={{ padding: '6px 14px' }}>
                {problems.map(p => <ProblemRow key={p.key} item={p} />)}
              </div>
            </section>
          )}

          {!isModule && PY_EXERCISES.some(e => e.article === meta.slug) && (
            <section className="section">
              <div className="section-head"><h2>Write it in Python</h2><span className="small muted">Runs in your browser, with tests</span></div>
              <div className="card" style={{ padding: '6px 14px' }}>
                {PY_EXERCISES.filter(e => e.article === meta.slug).map(e => (
                  <div key={e.id} className={`item-row ${isDone(pyKey(e.id)) ? 'done' : ''}`}>
                    <Link href={`/code/${e.id}/`} className="name" style={{ flex: 1 }}>{e.title}</Link>
                    <span className={`badge ${e.difficulty === 'Easy' ? 'green' : 'gold'}`}>{e.difficulty}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="row between wrap" style={{ marginTop: 34 }}>
            {prev ? <Link className="btn" href={prev.href}>← {prev.title}</Link> : <span />}
            {next ? <Link className="btn primary" href={next.href}>Next: {next.title} →</Link> : isModule ? <Link className="btn" href={base}>Back to {props.module.name}</Link> : null}
          </div>

          <section className="section" id="discussion"><Comments target={`article:${readKey.slice(2)}`} title="Discussion" /></section>
        </article>
        <aside className="toc" aria-label="On this page">
          <div className="small faint" style={{ marginBottom: 8, fontWeight: 650 }}>On this page</div>
          {headings.map(h => (
            <a key={h.id} href={`#${h.id}`} className={`d${h.depth}`} style={active === h.id ? { color: 'var(--gold-ink)', borderColor: 'var(--gold)' } : undefined}>{h.text}</a>
          ))}
          {quiz.length > 0 && <a href="#quiz" className="d2" style={active === 'quiz' ? { color: 'var(--gold-ink)', borderColor: 'var(--gold)' } : undefined}>Quiz</a>}
        </aside>
      </div>
    </div>
  );
}

function slugish(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
