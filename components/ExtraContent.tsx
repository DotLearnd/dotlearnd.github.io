'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from './Store';
import { communityEnabled, listPublishedContent, type ContentItem } from '@/lib/community';
import { IBook } from './icons';

export const extraKey = (it: Pick<ContentItem, 'module_id' | 'slug'>) => `x/${it.module_id}/${it.slug}`;

/** Articles and quiz sets that admins published for a subject from the admin panel.
 *  Shows nothing in local mode or when there are none. */
export function ExtraContent({ moduleId, title = 'More from the Korkai team' }: { moduleId: string; title?: string }) {
  const { isDone } = useStore();
  const [items, setItems] = useState<ContentItem[]>([]);
  useEffect(() => {
    if (!communityEnabled) return;
    let alive = true;
    listPublishedContent(moduleId).then(r => alive && setItems(r)).catch(() => {});
    return () => { alive = false; };
  }, [moduleId]);
  if (!items.length) return null;
  return (
    <section className="section" aria-label={title}>
      <div className="group-title">{title}</div>
      <div className="stack" style={{ gap: 8 }}>
        {items.map(it => {
          const read = isDone(`a:${extraKey(it)}`);
          return (
            <Link key={it.id} href={`/learn-extra/?id=${it.id}`} className={`article-card ${read ? 'read' : ''}`}>
              <span className="ic"><IBook width={18} height={18} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong>{it.title}</strong>
                {it.summary && <span className="small muted" style={{ display: 'block' }}>{it.summary}</span>}
              </span>
              <span className="row" style={{ gap: 6 }}>
                {it.quiz.length > 0 && <span className="badge">{it.quiz.length}-question quiz</span>}
                <span className="badge">{it.level}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
