'use client';
// A subject module shown as a course: chapters (its sections) with numbered lessons and
// their read/quiz ticks, the course's Python practice, its final test and completion
// badge, a "Start here" link suited to the reader's level, offline saving and the roles
// that use it.
import Link from 'next/link';
import { Ring } from './LiveTiles';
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
import { IBook, ICheck, ICode } from './icons';
import { courseExercises, courseStatus, passMark } from '@/lib/course';
import { pyKey } from '@/lib/py-exercises';

function slugish(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function pct(a: number, b: number) {
  return b ? Math.round((a / b) * 100) : 0;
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

  return (
    <div className="page">
      <nav className="small muted" style={{ marginBottom: 14 }} aria-label="Breadcrumb">
        <Link href="/learn/">Courses</Link> <span className="faint">/</span> <span>{info.short}</span>
      </nav>
      <div className="mod-head">
        <div>
          <div className="small gold" style={{ fontWeight: 650 }}>Course · {content.sections.length} modules · {all.length} lessons{exercises.length ? ` · ${exercises.length} exercises` : ''}{course.testLength ? ' · final test' : ''} · about {Math.max(1, Math.round(minutes / 60))} h</div>
          <h1 style={{ marginBottom: 6 }}>{info.name}</h1>
          {info.blurb && <p className="muted" style={{ margin: 0, maxWidth: '62ch' }}>{info.blurb}</p>}
        </div>
        <button className="btn sm" onClick={download} title="Download every lesson in this course for offline reading">Save for offline</button>
      </div>
      {offline && <p className="small muted" role="status">{offline}</p>}
      <nav className="course-jump" aria-label="In this course">
        <a href={`#section-${slugish(content.sections[0].title)}`}>Modules <b>{content.sections.length}</b></a>
        {exercises.length > 0 && <a href="#practice">Practice <b>{exercises.length}</b></a>}
        {videosFor(id).length > 0 && <a href="#resources">Watch and read <b>{videosFor(id).length} video{videosFor(id).length === 1 ? '' : 's'}</b></a>}
        {course.testLength > 0 && <a href="#final-test">Final test</a>}
      </nav>

      {ready && course.complete && (
        <div className="card course-done" role="status" style={{ marginBottom: 16 }}>
          <span className="course-badge" aria-hidden="true">✓</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: 'block' }}>Course complete</strong>
            <span className="small muted">Every lesson read and the final test passed with {course.best} of {course.testLength}. Your {info.short} course badge is on your Progress page.</span>
          </span>
        </div>
      )}

      <div className="grid four bento" style={{ marginBottom: 18 }}>
        <div className="card kpi tile">
          <span className="label">Course progress</span>
          <span className="row" style={{ gap: 12, alignItems: 'center' }}><Ring value={course.percent} total={100} size={54} label="Course progress" /><span className="big-number">{course.percent}%</span></span>
          <div className="bar" role="progressbar" aria-valuenow={course.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Course progress"><span style={{ width: `${course.percent}%` }} /></div>
        </div>
        <div className="card kpi tile">
          <span className="label">Articles read</span>
          <span className="big-number">{total.read}<span className="faint" style={{ fontSize: '1rem' }}> / {total.total}</span></span>
          <div className="bar" role="progressbar" aria-valuenow={pct(total.read, total.total)} aria-valuemin={0} aria-valuemax={100} aria-label="Module progress"><span style={{ width: `${pct(total.read, total.total)}%` }} /></div>
        </div>
        <div className="card kpi tile">
          <span className="label">Quizzes taken</span>
          <span className="big-number">{total.quizzes}<span className="faint" style={{ fontSize: '1rem' }}> / {total.quizTotal}</span></span>
          <div className="bar"><span style={{ width: `${pct(total.quizzes, total.quizTotal)}%` }} /></div>
        </div>
        <div className="card kpi tile"><span className="label">Final test</span><span className="big-number">{course.best === null ? <span className="muted" style={{ fontSize: '1.1rem' }}>Not taken</span> : `${course.best}/${course.testLength}`}</span><span className="small muted">{course.passed ? 'Passed' : course.testLength ? `Pass mark ${passMark(course.testLength)} of ${course.testLength}` : 'No test yet'}</span></div>
      </div>

      {start && (
        <div className="card start-here" style={{ marginBottom: 8 }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="label">{finished ? 'All read · read again' : total.read ? 'Continue' : 'Start here'}</div>
            <strong style={{ display: 'block', fontSize: '1.05rem' }}>{start.title}</strong>
            <span className="small muted">{start.sectionTitle} · {LEVEL_LABEL[start.level]} · {start.minutes} min</span>
          </div>
          <Link className="btn primary" href={`/learn/${id}/${start.slug}/`}>{finished ? 'Read again' : total.read ? 'Continue reading' : 'Start reading'} →</Link>
        </div>
      )}

      {content.sections.map((s, k) => {
        const sp = moduleProgress(done, id, s.articles);
        const first = content.sections.slice(0, k).reduce((n, x) => n + x.articles.length, 0);
        return (
          <section key={s.title + k} className="mod-section" id={`section-${slugish(s.title)}`} style={{ scrollMarginTop: 80 }}>
            <div className="mod-section-head">
              <h2><span className="chapter-no">Module {k + 1}</span> {s.title}</h2>
              <span className="small muted">{sp.read}/{sp.total} read</span>
              <div className="bar" role="progressbar" aria-valuenow={pct(sp.read, sp.total)} aria-valuemin={0} aria-valuemax={100} aria-label={`${s.title} progress`}><span style={{ width: `${pct(sp.read, sp.total)}%` }} /></div>
            </div>
            {s.blurb && <p className="small muted" style={{ marginTop: 0 }}>{s.blurb}</p>}
            <div className="stack" style={{ gap: 8 }}>
              {s.articles.map((a, j) => {
                const read = !!done[moduleKey.article(id, a.slug)];
                const q = done[moduleKey.quiz(id, a.slug)];
                return (
                  <Link key={a.slug} href={`/learn/${id}/${a.slug}/`} className={`article-card mod-article ${read ? 'read' : ''}`}>
                    <span className="ic">{read ? <ICheck width={18} /> : <IBook width={18} />}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="tiny faint lesson-no">Lesson {first + j + 1}</span>
                      <strong style={{ display: 'block' }}>{a.title}</strong>
                      {a.summary && <span className="small muted" style={{ display: 'block' }}>{a.summary}</span>}
                      <span className="meta">
                        <span className={`badge ${a.level === 'advanced' ? 'red' : a.level === 'intermediate' ? 'gold' : 'green'}`}>{LEVEL_LABEL[a.level]}</span>
                        <span className="badge">{a.minutes} min</span>
                        {a.quiz > 0 && <span className="badge">{a.quiz}-question quiz</span>}
                        {a.diagrams > 0 && <span className="badge blue">{a.diagrams} diagram{a.diagrams > 1 ? 's' : ''}</span>}
                      </span>
                    </span>
                    <span className="ticks" aria-label={`${read ? 'Read' : 'Not read'}${a.quiz ? q ? `, quiz ${q.score} of ${q.of}` : ', quiz not taken' : ''}`}>
                      <span className={`tick ${read ? 'on' : ''}`}>{read ? '✓' : '·'} read</span>
                      {a.quiz > 0 && <span className={`tick ${q ? 'on' : ''}`}>{q ? `✓ ${q.score}/${q.of}` : '· quiz'}</span>}
                    </span>
                  </Link>
                );
              })}
            </div>
            <ModuleReading course={id} lessons={s.articles.map(a => a.slug)} title={s.title} />
          </section>
        );
      })}

      {exercises.length > 0 && (
        <section className="mod-section" id="practice" style={{ scrollMarginTop: 80 }}>
          <div className="mod-section-head">
            <h2><span className="chapter-no">Practice</span> Python exercises</h2>
            <span className="small muted">{course.solved}/{course.exercises} solved</span>
            <div className="bar" role="progressbar" aria-valuenow={pct(course.solved, course.exercises)} aria-valuemin={0} aria-valuemax={100} aria-label="Practice progress"><span style={{ width: `${pct(course.solved, course.exercises)}%` }} /></div>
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
                  <span className="ticks"><span className={`tick ${ok ? 'on' : ''}`}>{ok ? '✓ solved' : '· to do'}</span></span>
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
            <Link className={`btn ${finished && !course.passed ? 'primary' : ''}`} href={`/learn/${id}/final-test/`}>{course.best === null ? 'Take the final test' : course.passed ? 'Take it again' : 'Try again'} →</Link>
          </div>
        </section>
      )}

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
