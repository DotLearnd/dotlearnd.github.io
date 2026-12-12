'use client';
// Videos (a light player that loads YouTube only when pressed), free courses and the blogs
// and docs a course links to, plus LearnD's own channels once their links are filled in.
import Link from 'next/link';
import { useState } from 'react';
import { MODULES, moduleInfo } from '@/lib/catalog';
import { moduleArticle } from '@/lib/modules';
import {
  CREATOR, VIDEOS, FREE_COURSES, channels, embedUrl, freeCoursesFor, hasCreatorLinks, readingFor, thumb, videosFor, watchUrl,
  type Video,
} from '@/lib/resources';
import { IExternal, IPlay } from './icons';

export function VideoCard({ v, compact }: { v: Video; compact?: boolean }) {
  const [on, setOn] = useState(false);
  return (
    <figure className={`video-card${compact ? ' compact' : ''}`}>
      <div className="video-frame">
        {on ? (
          <iframe src={embedUrl(v.id)} title={v.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        ) : (
          <button className="video-poster" onClick={() => setOn(true)} aria-label={`Play ${v.title}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumb(v.id)} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
            <span className="video-play"><IPlay width={22} /></span>
          </button>
        )}
      </div>
      <figcaption>
        <strong className="video-title">{v.title}</strong>
        <span className="small muted">{v.channel}{v.ours ? ' · ours' : ''} · <a href={watchUrl(v.id)} target="_blank" rel="noopener noreferrer">YouTube <IExternal width={12} /></a></span>
      </figcaption>
    </figure>
  );
}

/** Up to two videos for one lesson, shown under the article. */
export function LessonVideos({ course, lesson }: { course: string; lesson: string }) {
  const list = videosFor(course, lesson).slice(0, 2);
  if (!list.length) return null;
  return (
    <section className="lesson-videos card" aria-label="Watch">
      <div className="label">Watch</div>
      <p className="small muted" style={{ margin: '2px 0 12px' }}>Free videos on this lesson from well-known teachers. More on the course page under Watch and read.</p>
      <div className="video-grid">{list.map(v => <VideoCard key={v.id} v={v} compact />)}</div>
    </section>
  );
}

/** The course's "Watch and read" part: videos, free courses and books, and blogs and docs. */
export function CourseResources({ course }: { course: string }) {
  const videos = videosFor(course);
  const free = freeCoursesFor(course);
  const reading = readingFor(course);
  const [all, setAll] = useState(false);
  if (!videos.length && !free.length && !reading.length) return null;
  const shownReading = all ? reading : reading.slice(0, 8);
  return (
    <section className="mod-section" id="resources" style={{ scrollMarginTop: 80 }}>
      <div className="mod-section-head">
        <h2><span className="chapter-no">Resources</span> Watch and read</h2>
        <span className="small muted">{videos.length} videos · {free.length} free courses · {reading.length} blogs and docs</span>
      </div>
      <p className="small muted" style={{ marginTop: 0 }}>Hand-picked and free. Videos play here; everything else opens in a new tab.</p>
      {hasCreatorLinks() && <CreatorStrip />}
      {videos.length > 0 && (
        <>
          <h3 className="res-h">Videos</h3>
          <div className="video-grid">{videos.map(v => <VideoCard key={v.id} v={v} />)}</div>
        </>
      )}
      {free.length > 0 && (
        <>
          <h3 className="res-h">Free courses and books</h3>
          <div className="stack" style={{ gap: 8 }}>
            {free.map(c => (
              <a key={c.url} href={c.url} target="_blank" rel="noopener noreferrer" className="article-card res-link">
                <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block' }}>{c.title}</strong><span className="small muted">{c.by}</span></span>
                <IExternal width={16} />
              </a>
            ))}
          </div>
        </>
      )}
      {reading.length > 0 && (
        <>
          <h3 className="res-h">Blogs and docs</h3>
          <ul className="res-list">
            {shownReading.map(r => (
              <li key={r.url}>
                <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
                <span className="small faint"> · from <Link href={`/learn/${course}/${r.lesson}/`}>{moduleArticle(course, r.lesson)?.title || r.lesson}</Link></span>
              </li>
            ))}
          </ul>
          {reading.length > 8 && <button className="btn sm" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${reading.length}`}</button>}
        </>
      )}
    </section>
  );
}

export function CreatorStrip() {
  if (!hasCreatorLinks()) return null;
  return (
    <div className="card creator-strip">
      <div style={{ flex: 1, minWidth: 200 }}>
        <div className="label">From {CREATOR.name || 'LearnD'}</div>
        <span className="small muted">Short lessons and interview tips from the people behind LearnD.</span>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {/^https:\/\//.test(CREATOR.youtube) && <a className="btn sm" href={CREATOR.youtube} target="_blank" rel="noopener noreferrer">YouTube <IExternal width={12} /></a>}
        {/^https:\/\//.test(CREATOR.instagram) && <a className="btn sm" href={CREATOR.instagram} target="_blank" rel="noopener noreferrer">Instagram <IExternal width={12} /></a>}
      </div>
    </div>
  );
}

/** The /resources/ page: every free video, course and book, filtered by course. */
export function ResourcesPage() {
  const [course, setCourse] = useState<string>('');
  const [channel, setChannel] = useState<string>('');
  const withRes = MODULES.filter(m => videosFor(m.id).length || freeCoursesFor(m.id).length);
  const vids = VIDEOS.filter(v => (!course || v.in.some(p => p.split('/')[0] === course)) && (!channel || v.channel === channel));
  const free = FREE_COURSES.filter(c => !course || c.in.includes(course));
  return (
    <div className="page wide">
      <h1 style={{ marginBottom: 4 }}>Free resources</h1>
      <p className="muted" style={{ marginTop: 0 }}>{VIDEOS.length} videos and {FREE_COURSES.length} free courses and books from teachers such as Andrej Karpathy, Andrew Ng, freeCodeCamp and 3Blue1Brown, sorted by course. Each course page also lists the blogs and docs its lessons link to.</p>
      <CreatorStrip />
      <div className="chip-select" role="group" aria-label="Course" style={{ margin: '16px 0 10px' }}>
        <button aria-pressed={!course} onClick={() => setCourse('')}>All courses</button>
        {withRes.map(m => <button key={m.id} aria-pressed={course === m.id} onClick={() => setCourse(m.id)}>{m.short}</button>)}
      </div>
      <div className="chip-select small-chips" role="group" aria-label="Teacher" style={{ marginBottom: 18 }}>
        <button aria-pressed={!channel} onClick={() => setChannel('')}>All teachers</button>
        {channels().map(c => <button key={c.name} aria-pressed={channel === c.name} onClick={() => setChannel(c.name)}>{c.name} ({c.count})</button>)}
      </div>
      {course && <p className="small"><Link href={`/learn/${course}/`}>Open the {moduleInfo(course).name} course →</Link></p>}
      <h2 className="res-h">Videos <span className="small muted">{vids.length}</span></h2>
      {vids.length ? <div className="video-grid">{vids.map(v => <VideoCard key={v.id} v={v} />)}</div> : <p className="muted">No videos for this pick yet.</p>}
      {!channel && free.length > 0 && (
        <>
          <h2 className="res-h">Free courses and books <span className="small muted">{free.length}</span></h2>
          <div className="grid three">
            {free.map(c => (
              <a key={c.url} href={c.url} target="_blank" rel="noopener noreferrer" className="card hover res-card">
                <strong style={{ display: 'block' }}>{c.title} <IExternal width={12} /></strong>
                <span className="small muted">{c.by}</span>
                <span className="tiny faint" style={{ display: 'block', marginTop: 6 }}>{c.in.map(i => moduleInfo(i).short || i).join(' · ')}</span>
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Under each module of a course: the blogs, docs and videos its lessons point to, in one list. */
export function ModuleReading({ course, lessons, title }: { course: string; lessons: string[]; title: string }) {
  const set = new Set(lessons);
  const links = readingFor(course).filter(r => set.has(r.lesson));
  const vids = VIDEOS.filter(v => lessons.some(l => v.in.includes(`${course}/${l}`)));
  if (!links.length && !vids.length) return null;
  const parts = [links.length ? `${links.length} read${links.length === 1 ? '' : 's'}` : '', vids.length ? `${vids.length} video${vids.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  return (
    <details className="module-reading" aria-label={`Read and watch for ${title}`}>
      <summary>Read and watch for this module <span className="muted">· {parts}</span></summary>
      <ul className="res-list">
        {vids.map(v => (
          <li key={v.id} className="res-link">
            <a href={watchUrl(v.id)} target="_blank" rel="noopener noreferrer">{v.title}</a>
            <span className="small muted"> · video by {v.channel}</span>
          </li>
        ))}
        {links.map(r => (
          <li key={r.url} className="res-link">
            <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
            {r.note && <span className="small muted"> · {r.note}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}
