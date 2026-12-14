'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useStore } from './Store';
import { useMe } from './useMe';
import { PlainText } from './PlainText';
import { ReportButton } from './ReportButton';
import { IMessage } from './icons';
import { COMMENT_MAX, communityEnabled, countComments, deleteComment, editComment, friendlyError, listComments, postComment, timeAgo, type CommentRow } from '@/lib/community';

const PAGE = 20;

/**
 * Discussion under a topic or problem. `target` names what the comments are about, for
 * example 'article:dbms/indexes' or 'problem:two-sum'.
 */
export function Comments({ target, title }: { target: string; title?: string }) {
  const { user, ready, toast } = useStore();
  const me = useMe();
  const [items, setItems] = useState<CommentRow[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    setErr('');
    try {
      const [rows, n] = await Promise.all([listComments(target, { limit: PAGE }), countComments(target)]);
      setItems(rows);
      setTotal(n);
      setMore(rows.length === PAGE);
    } catch (e) {
      setErr(friendlyError(e));
      setItems([]);
    }
  }, [target]);

  useEffect(() => {
    if (!communityEnabled) return;
    setItems(null);
    load();
  }, [load, user?.id]);

  // Keep "5m ago" fresh while the page is open.
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 60000);
    return () => clearInterval(t);
  }, []);

  const heading = (
    <div className="section-head">
      <h2 className="row" style={{ gap: 10 }}><IMessage width={20} height={20} /> {title || 'Discussion'}{total ? <span className="badge">{total}</span> : null}</h2>
    </div>
  );

  if (!communityEnabled) {
    return (
      <section className="comments section" aria-label="Discussion">
        {heading}
        <div className="empty small">Comments appear once Korkai is connected to its database. This copy runs in local mode, so everything you do stays in this browser.</div>
      </section>
    );
  }

  const loadMore = async () => {
    if (!items?.length) return;
    setLoadingMore(true);
    try {
      const rows = await listComments(target, { before: items[items.length - 1].id, limit: PAGE });
      setItems(cur => [...(cur || []), ...rows.filter(r => !cur?.some(c => c.id === r.id))]);
      setMore(rows.length === PAGE);
    } catch (e) {
      toast(friendlyError(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const submit = async () => {
    if (!draft.trim()) return;
    setPosting(true);
    try {
      const row = await postComment(target, draft);
      setItems(cur => [row, ...(cur || []).filter(c => c.id !== row.id)]);
      setTotal(n => (n || 0) + 1);
      setDraft('');
    } catch (e) {
      toast(friendlyError(e));
    } finally {
      setPosting(false);
    }
  };

  const saveEdit = async (id: number) => {
    try {
      await editComment(id, editText);
      setItems(cur => (cur || []).map(c => (c.id === id ? { ...c, body: editText.trim(), edited_at: new Date().toISOString() } : c)));
      setEditing(null);
    } catch (e) {
      toast(friendlyError(e));
    }
  };

  const remove = async (id: number) => {
    if (!confirm('Delete this comment? This cannot be undone.')) return;
    try {
      await deleteComment(id);
      setItems(cur => (cur || []).filter(c => c.id !== id));
      setTotal(n => Math.max(0, (n || 1) - 1));
    } catch (e) {
      toast(friendlyError(e));
    }
  };

  return (
    <section className="comments section" aria-label="Discussion">
      {heading}

      {!ready ? null : !user ? (
        <div className="callout plain small" style={{ marginBottom: 16 }}>
          <Link href="/signin/">Sign in</Link> to join the discussion. Reading is open to everyone.
        </div>
      ) : me.banned ? (
        <div className="callout plain small" style={{ marginBottom: 16 }}>Posting is turned off for your account.</div>
      ) : (
        <div className="comment-box card">
          <label className="sr-only" htmlFor={`c-${target}`}>Your comment</label>
          <textarea
            id={`c-${target}`}
            rows={3}
            maxLength={COMMENT_MAX}
            placeholder="Ask a question, share a tip or a different approach…"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(); }}
          />
          <div className="row between wrap" style={{ marginTop: 8 }}>
            <span className="tiny faint">Plain text. Links starting with https:// become clickable. Be kind. {draft.length > COMMENT_MAX - 300 ? `${COMMENT_MAX - draft.length} characters left.` : ''}</span>
            <button className="btn primary sm" onClick={submit} disabled={posting || !draft.trim()}>{posting ? 'Posting…' : 'Post comment'}</button>
          </div>
        </div>
      )}

      {err && <div className="callout plain small" style={{ marginTop: 12 }}>{err} <button className="link-btn" onClick={load}>Try again</button></div>}

      {items === null ? (
        <div className="skeleton" style={{ height: 120, marginTop: 14 }} />
      ) : items.length === 0 && !err ? (
        <p className="muted small" style={{ marginTop: 14 }}>No comments yet. Start the discussion.</p>
      ) : (
        <ul className="comment-list">
          {items.map(c => (
            <li key={c.id} className="comment">
              <div className="comment-head">
                <span className="avatar sm" aria-hidden="true">{(c.author_name || '?').slice(0, 1).toUpperCase()}</span>
                {c.author_handle ? <Link href={`/u/?h=${c.author_handle}`} className="comment-author">{c.author_name}</Link> : <span className="comment-author faint">{c.author_name}</span>}
                <span className="tiny faint" title={new Date(c.created_at).toLocaleString()}>{timeAgo(c.created_at)}{c.edited_at ? ' · edited' : ''}</span>
              </div>
              {editing === c.id ? (
                <div className="comment-edit">
                  <textarea rows={3} maxLength={COMMENT_MAX} value={editText} onChange={e => setEditText(e.target.value)} />
                  <div className="row" style={{ marginTop: 8, justifyContent: 'flex-end' }}>
                    <button className="btn sm ghost" onClick={() => setEditing(null)}>Cancel</button>
                    <button className="btn sm primary" onClick={() => saveEdit(c.id)} disabled={!editText.trim()}>Save</button>
                  </div>
                </div>
              ) : (
                <PlainText text={c.body} className="comment-body" />
              )}
              <div className="comment-actions">
                {c.mine && editing !== c.id && (
                  <>
                    <button className="link-btn" onClick={() => { setEditing(c.id); setEditText(c.body); }}>Edit</button>
                    <button className="link-btn danger" onClick={() => remove(c.id)}>Delete</button>
                  </>
                )}
                <ReportButton type="comment" id={c.id} mine={c.mine} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {more && <button className="btn sm" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Show older comments'}</button>}
    </section>
  );
}
