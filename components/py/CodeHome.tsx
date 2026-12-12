'use client';
// /code/: the free Python playground and the list of Python exercises with their status.
import Link from 'next/link';
import { useStore } from '../Store';
import { PY_EXERCISES, pyKey, pyPoints } from '@/lib/py-exercises';
import { ICheck, IChevron, ICode } from '../icons';
import { VideoCard } from '../Resources';
import { videosFor } from '@/lib/resources';

export function CodeHome() {
  const { ready, isDone } = useStore();
  const solved = PY_EXERCISES.filter(e => ready && isDone(pyKey(e.id))).length;
  return (
    <div className="page">
      <h1 style={{ marginBottom: 4 }}>Python</h1>
      <p className="muted" style={{ maxWidth: '68ch' }}>
        Write and run Python right here, free and without installing anything: it runs in your browser. Use the playground to try ideas
        and debug them line by line, or solve an exercise and press Check answer to run its tests.
      </p>

      <Link href="/code/playground/" className="card hover py-play-card">
        <span className="py-play-ic" aria-hidden="true"><ICode width={22} /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <strong>Playground</strong>
          <span className="small muted" style={{ display: 'block' }}>An empty editor with Run, Debug (step through each line) and a variables view.</span>
        </span>
        <IChevron width={18} className="faint" />
      </Link>

      {videosFor('python').length > 0 && (
        <section className="section" aria-label="New to Python">
          <div className="section-head"><h2 style={{ margin: 0 }}>New to Python?</h2><span className="small muted">A free full course to start with</span></div>
          <div className="video-grid">{videosFor('python').map(v => <VideoCard key={v.id} v={v} />)}</div>
        </section>
      )}

      <div className="section-head section">
        <h2 style={{ margin: 0 }}>Exercises</h2>
        <span className="small muted">{solved} of {PY_EXERCISES.length} solved</span>
      </div>
      <div className="card" style={{ padding: '6px 12px' }}>
        {PY_EXERCISES.map(e => {
          const done = ready && isDone(pyKey(e.id));
          return (
            <div key={e.id} className={`item-row ${done ? 'done' : ''}`}>
              <span className={`py-done ${done ? 'on' : ''}`} aria-hidden="true">{done ? <ICheck width={14} /> : null}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Link href={`/code/${e.id}/`} className="name">{e.title}</Link>
                <div className="tiny faint">{e.topic} · {e.tests.length + e.hidden.length} tests · {pyPoints(e)} points{done ? ' · solved' : ''}</div>
              </div>
              <span className={`badge ${e.difficulty === 'Easy' ? 'green' : 'gold'}`}>{e.difficulty}</span>
            </div>
          );
        })}
      </div>
      <p className="small faint" style={{ marginTop: 14 }}>
        The first run downloads Python (about 10 MB) from a public CDN; after that it starts in a moment. Programs stop after 10 seconds, or when you press Stop.
      </p>
    </div>
  );
}
