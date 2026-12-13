'use client';
// A subject module shown as a course: chapters (its sections) with numbered lessons and
// their read/quiz ticks, the course's Python practice, its final test and completion
// badge, a "Start here" link suited to the reader's level, offline saving and the roles
// that use it.
import Link from 'next/link';
import { SubjectMark } from './SubjectMark';
import { ExtraContent } from './ExtraContent';
import { CourseResources, ModuleReading } from './Resources';
import { videosFor } from '@/lib/resources';
import { useState } from 'react';
import { useStore } from './Store';
import { moduleContent, moduleArticles, moduleKey, moduleProgress, startArticle } from '@/lib/modules';
import { moduleInfo, rolesUsing } from '@/lib/catalog';
import { LEVEL_LABEL } from '@/lib/dsa';
import type { DoneEntry } from '@/lib/progress';
import { saveAllOffline } from './ServiceWorker';
import { ICheck, ICode } from './icons';
import { courseExercises, courseStatus, passMark } from '@/lib/course';
import { pyKey } from '@/lib/py-exercises';

function slugish(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function ModuleOverview({ id }: { id: string }) {
  const { ready, state } = useStore();
  const [offline, setOffline] = useState('');
  const content = moduleContent(id);
  const info = moduleInfo(id);
  if (!content) return null;
  const all = moduleArticles(id);
  const done: Record<string, DoneEntry> = ready ? state.done : {};
  const total = moduleProgress(done, id);
  const start = startArticle(done, id, ready ? state.profile.level : null);
  const roles = rolesUsing(id);
  const minutes = all.reduce((a, b) => a + b.minutes, 0);
  const finished = total.total > 0 && total.read === total.total;
  const course = courseStatus(done, id);
  const exercises = courseExercises(id);

  const download = async () => {
    setOffline('Saving…');
    try {
      const n = await saveAllOffline([`/learn/${id}/`, ...all.map(a => `/learn/${id}/${a.slug}/`)]);
      setOffline(`Saved ${n} pages. You can read them without internet.`);
    } catch (e) {
      setOffline((e as Error).message);
    }
  };

  const startNo = start ? all.findIndex(a => a.slug === start.slug) + 1 : 0;
  const videos = videosFor(id).length;
  const quizTotal = all.filter(a => a.quiz > 0).length;
  const startLabel = finished ? 'Read again' : total.read ? `Continue lesson ${startNo}` : `Start lesson ${startNo}`;

  return (
    <div className="page course-page">
      <nav className="small muted crumb-line" aria-label="Breadcrumb">
        <Link href="/learn/">Courses</Link> <span className="faint">/</span> <span>{info.short}</span>
      </nav>

      <header className="card course-hero">
        <div className="course-hero-top">
          <SubjectMark id={id} size={52} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="small course-kicker">Course · {content.sections.length} modules · {all.length} lessons{exercises.length ? ` · ${exercises.length} exercises` : ''}{course.testLength ? ' · final test' : ''} · about {Math.max(1, Math.round(minutes / 60))} h</div>
            <h1>{info.name}</h1>
            {info.blurb && <p className="muted" style={{ margin: 0, maxWidth: '62ch' }}>{info.blurb}</p>}
          </div>
        </div>
        <div className="course-progress">
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="course-progress-line">
              <strong>{total.read} of {total.total} lessons done</strong>
              {start && !finished && <span className="muted"> · up next: {start.title}</span>}
            </div>
            <div className="bar" role="progressbar" aria-valuenow={course.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Course progress"><span style={{ width: `${course.percent}%` }} /></div>
          </div>
          {start && <Link className="btn primary" href={`/learn/${id}/${start.slug}/`}>{startLabel}</Link>}
        </div>
      </header>

      {ready && course.complete && (
        <div className="card course-done" role="status">
          <span className="course-badge" aria-hidden="true"><ICheck width={22} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: 'block' }}>Course complete</strong>
            <span className="small muted">Every lesson read and the final test passed with {course.best} of {course.testLength}. Your {info.short} course badge is on your Progress page.</span>
          </span>
        </div>
      )}

      <div className="course-layout">
      <div className="course-main">
      {content.sections.map((s, k) => {
        const sp = moduleProgress(done, id, s.articles);
        const first = content.sections.slice(0, k).reduce((n, x) => n + x.articles.length, 0);
        return (
          <section key={s.title + k} className="mod-section" id={`section-${slugish(s.title)}`} style={{ scrollMarginTop: 80 }}>
            <div className="mod-section-head">
              <h2><span className="chapter-no">Module {k + 1}</span> {s.title}</h2>
              <span className="small muted">{sp.read} of {sp.total} done</span>
            </div>
            {s.blurb && <p className="small muted" style={{ marginTop: 0 }}>{s.blurb}</p>}
            <ol className="lesson-list">
              {s.articles.map((a, j) => {
                const read = !!done[moduleKey.article(id, a.slug)];
                const q = done[moduleKey.quiz(id, a.slug)];
                const next = !finished && start?.slug === a.slug;
                const no = first + j + 1;
                const state = read
                  ? (a.quiz > 0 ? (q ? `Quiz ${q.score}/${q.of}` : 'Quiz to do') : 'Done')
                  : next ? 'Up next' : '';
                return (
                  <li key={a.slug}>
                    <Link href={`/learn/${id}/${a.slug}/`} className={['lesson-row', read && 'is-done', next && 'is-next'].filter(Boolean).join(' ')}
                      aria-label={`Lesson ${no}: ${a.title}${read ? ', done' : next ? ', up next' : ''}${read && a.quiz ? q ? `, quiz ${q.score} of ${q.of}` : ', quiz not taken' : ''}`}>
                      <span className="lesson-dot" aria-hidden="true">{read ? <ICheck width={15} /> : no}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="tiny faint lesson-no">Lesson {no}</span>
                        <strong className="lesson-title">{a.title}</strong>
                        {a.summary && <span className="small muted lesson-sum">{a.summary}</span>}
                        <span className="lesson-meta small faint">{a.minutes} min · {LEVEL_LABEL[a.level]}{a.diagrams > 0 ? ` · ${a.diagrams} diagram${a.diagrams > 1 ? 's' : ''}` : ''}</span>
                      </span>
                      {state && <span className={`lesson-state ${read ? 'done' : 'next'}`}>{state}</span>}
                    </Link>
                  </li>
                );
              })}
            </ol>
            <ModuleReading course={id} lessons={s.articles.map(a => a.slug)} title={s.title} />
          </section>
        );
      })}

      {exercises.length > 0 && (
        <section className="mod-section" id="practice" style={{ scrollMarginTop: 80 }}>
          <div className="mod-section-head">
            <h2><span className="chapter-no">Practice</span> Python exercises</h2>
            <span className="small muted">{course.solved} of {course.exercises} solved</span>
          </div>
          <p className="small muted" style={{ marginTop: 0 }}>Write and run the code in your browser. Check answer runs the tests.</p>
          <div className="stack" style={{ gap: 8 }}>
            {exercises.map(e => {
              const ok = !!done[pyKey(e.id)];
              return (
                <Link key={e.id} href={`/code/${e.id}/`} className={`article-card mod-article ${ok ? 'read' : ''}`}>
                  <span className="ic">{ok ? <ICheck width={18} /> : <ICode width={18} />}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block' }}>{e.title}</strong>
                    <span className="meta"><span className={`badge ${e.difficulty === 'Easy' ? 'green' : 'gold'}`}>{e.difficulty}</span><span className="badge">{e.topic}</span></span>
                  </span>
                  <span className={`lesson-state ${ok ? 'done' : ''}`}>{ok ? 'Solved' : 'To do'}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <CourseResources course={id} />

      {course.testLength > 0 && (
        <section className="mod-section" id="final-test" style={{ scrollMarginTop: 80 }}>
          <div className="card start-here final-card">
            <div style={{ flex: 1, minWidth: 220 }}>
              <div className="label">Final test</div>
              <strong style={{ display: 'block', fontSize: '1.05rem' }}>{course.testLength} questions from every lesson</strong>
              <span className="small muted">
                Pass with {passMark(course.testLength)} or more and read every lesson to complete the course and earn its badge.
                {course.best !== null ? ` Your best: ${course.best}/${course.testLength}${course.passed ? ', passed' : ''}.` : ''}
              </span>
            </div>
            <Link className={`btn ${finished && !course.passed ? 'primary' : ''}`} href={`/learn/${id}/final-test/`}>{course.best === null ? 'Take the final test' : course.passed ? 'Take it again' : 'Try again'}</Link>
          </div>
        </section>
      )}

      </div>

      <aside className="course-aside" aria-label="About this course">
        <div className="card course-facts">
          <h2 className="aside-title">In this course</h2>
          <nav className="course-jump" aria-label="In this course">
            <a href={`#section-${slugish(content.sections[0].title)}`}>{content.sections.length} modules · {all.length} lessons</a>
            {quizTotal > 0 && <span>{quizTotal} quizzes{course.testLength ? ' · 1 final test' : ''}</span>}
            {exercises.length > 0 && <a href="#practice">{exercises.length} Python exercises</a>}
            {videos > 0 && <a href="#resources">Watch and read: {videos} video{videos === 1 ? '' : 's'}</a>}
          </nav>
          <button className="btn sm ghost" onClick={download} title="Download every lesson in this course for offline reading">Save for offline</button>
          {offline && <p className="small muted" role="status" style={{ margin: 0 }}>{offline}</p>}
        </div>
        {course.testLength > 0 && (
          <div className="card course-facts">
            <h2 className="aside-title">Final test</h2>
            <p className="small muted" style={{ margin: 0 }}>
              {course.testLength} questions. Pass with {passMark(course.testLength)} to earn the {info.short} badge.
              {course.best !== null ? ` Your best is ${course.best} of ${course.testLength}.` : ''}
            </p>
            <a className="small" href="#final-test">See the test</a>
          </div>
        )}
      </aside>
      </div>

      <ExtraContent moduleId={id} />

      {roles.length > 0 && (
        <section className="section card">
          <h3>Paths that use this course</h3>
          <div className="role-chips">
            {roles.map(r => <Link key={r.id} href={`/paths/${r.id}/`} className="link-chip">{r.name}</Link>)}
          </div>
        </section>
      )}
    </div>
  );
}
