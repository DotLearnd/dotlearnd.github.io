'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useStore } from './Store';
import { Quiz } from './Quiz';
import { SafeMarkdown } from './SafeMarkdown';
import { extraKey } from './ExtraContent';
import { communityEnabled, friendlyError, getContent, type ContentItem } from '@/lib/community';
import { moduleById } from '@/lib/catalog';
import { POINTS } from '@/lib/dsa';

/** Reader for admin-made articles: /learn-extra/?id=<id>. Rendered in the browser because
 *  these are written in the admin panel, after the site was built. */
export function ExtraReader() {
  const id = useSearchParams().get('id') || '';
  const { isDone, markDone } = useStore();
  const [item, setItem] = useState<ContentItem | null | 'missing'>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!communityEnabled || !id) return;
    getContent(id).then(r => setItem(r && r.published ? r : 'missing')).catch(e => setErr(friendlyError(e)));
  }, [id]);

  if (!communityEnabled) return <div className="page narrow"><div className="empty">This article lives in Korkai&apos;s database, and this copy runs in local mode. <Link href="/learn/">Back to Learn</Link></div></div>;
  if (!id) return <div className="page narrow"><div className="empty">No article chosen. <Link href="/learn/">Back to Learn</Link></div></div>;
  if (err) return <div className="page narrow"><div className="empty">{err}</div></div>;
  if (item === null) return <div className="page narrow"><div className="skeleton" style={{ height: 300 }} /></div>;
  if (item === 'missing') return <div className="page narrow"><div className="empty">This article is not available. It may have been unpublished. <Link href="/learn/">Back to Learn</Link></div></div>;

  const key = extraKey(item);
  const read = isDone(`a:${key}`);
  const mod = moduleById(item.module_id);
  return (
    <div className="page narrow">
      <nav className="crumbs small"><Link href="/learn/">Courses</Link> <span className="faint">/</span> <span className="muted">{mod?.name || item.module_id}</span></nav>
      <h1 style={{ marginBottom: 6 }}>{item.title}</h1>
      <div className="row wrap small muted" style={{ gap: 8, marginBottom: 18 }}>
        <span className="badge gold">{item.level}</span>
        <span>Updated {new Date(item.updated_at).toLocaleDateString()}</span>
      </div>
      {item.summary && <p className="lead muted">{item.summary}</p>}
      <SafeMarkdown text={item.body} />
      <div className="row wrap" style={{ margin: '26px 0' }}>
        <button className={`btn ${read ? '' : 'primary'}`} onClick={() => !read && markDone(`a:${key}`, {}, POINTS.article)} disabled={read}>{read ? '✓ Read' : 'Mark as read'}</button>
      </div>
      {item.quiz.length > 0 && (
        <section className="section">
          <h2>Check yourself</h2>
          <Quiz questions={item.quiz} title={item.title} onFinish={(score, of) => markDone(`q:${key}`, { score, of }, score * POINTS.quizCorrect)} />
        </section>
      )}
    </div>
  );
}
