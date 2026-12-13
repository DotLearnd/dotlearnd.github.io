'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from './Store';
import { useMe } from './useMe';
import { PlainText } from './PlainText';
import { ReportButton } from './ReportButton';
import {
  checkExperience, communityEnabled, deleteExperience, editExperience, friendlyError, listExperiences, postExperience,
  RESULT_LABEL, timeAgo, type ExperienceInput, type ExperienceResult, type ExperienceRow,
} from '@/lib/community';

const PAGE = 30;
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 8 }, (_, i) => THIS_YEAR - i);
const ROLE_HINTS = ['SDE-1', 'SDE-2', 'SDE intern', 'Senior software engineer', 'Frontend engineer', 'Backend engineer', 'Data engineer', 'Data analyst', 'Data scientist', 'ML engineer', 'DevOps / SRE', 'QA / SDET', 'Systems engineer', 'Associate software engineer', 'Analyst'];
const RESULT_TONE: Record<ExperienceResult, string> = { offer: 'green', reject: 'red', pending: 'blue', unknown: '' };

const blank = (): ExperienceInput => ({ role: '', year: THIS_YEAR, location: '', result: 'unknown', difficulty: 3, rounds: '', body: '' });

function ExperienceForm({ initial, onSave, onCancel, saving }: { initial: ExperienceInput; onSave: (e: ExperienceInput) => void; onCancel: () => void; saving: boolean }) {
  const [f, setF] = useState(initial);
  const [err, setErr] = useState('');
  const set = <K extends keyof ExperienceInput>(k: K, v: ExperienceInput[K]) => { setF(x => ({ ...x, [k]: v })); setErr(''); };
  return (
    <form
      className="form-grid exp-form"
      onSubmit={e => {
        e.preventDefault();
        const bad = checkExperience(f);
        if (bad) return setErr(bad);
        onSave(f);
      }}
    >
      <div className="grid two">
        <label className="field"><span>Role</span>
          <input type="text" list="exp-roles" required maxLength={80} placeholder="SDE-1" value={f.role} onChange={e => set('role', e.target.value)} />
          <datalist id="exp-roles">{ROLE_HINTS.map(r => <option key={r} value={r} />)}</datalist>
        </label>
        <label className="field"><span>Year</span>
          <select value={f.year} onChange={e => set('year', Number(e.target.value))}>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select>
        </label>
        <label className="field"><span>Location / mode</span>
          <input type="text" maxLength={80} placeholder="Bengaluru, on-site · or · Remote, online rounds" value={f.location} onChange={e => set('location', e.target.value)} />
        </label>
        <label className="field"><span>Result</span>
          <select value={f.result} onChange={e => set('result', e.target.value as ExperienceResult)}>
            {(Object.keys(RESULT_LABEL) as ExperienceResult[]).map(r => <option key={r} value={r}>{RESULT_LABEL[r]}</option>)}
          </select>
        </label>
      </div>
      <div className="field">
        <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>Difficulty</span>
        <div className="seg" role="radiogroup" aria-label="Difficulty from 1 (easy) to 5 (very hard)">
          {[1, 2, 3, 4, 5].map(n => <button type="button" key={n} role="radio" aria-checked={f.difficulty === n} aria-pressed={f.difficulty === n} onClick={() => set('difficulty', n)}>{n}</button>)}
        </div>
        <span className="hint">1 is easy, 5 is very hard.</span>
      </div>
      <label className="field"><span>Rounds</span>
        <textarea rows={4} maxLength={4000} placeholder={'One line per round, for example:\nOnline assessment: 2 DSA questions, 90 minutes\nRound 1: arrays and hashing\nRound 2: system design (URL shortener)\nHR: notice period, relocation'} value={f.rounds} onChange={e => set('rounds', e.target.value)} />
      </label>
      <label className="field"><span>Your experience</span>
        <textarea rows={7} required maxLength={20000} placeholder="What did they ask, how did it go, what would you do differently? Tips for the next person." value={f.body} onChange={e => set('body', e.target.value)} />
        <span className="hint">Share only what you are comfortable sharing. Don&apos;t post anything you agreed to keep confidential, or names and details of interviewers. Posts go live straight away; anyone can report a post.</span>
      </label>
      {err && <div className="form-error small" role="alert">{err}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Publish'}</button>
      </div>
    </form>
  );
}

function ExperienceCard({ e, onEdit, onDelete }: { e: ExperienceRow; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const long = e.body.length > 600 || e.body.split('\n').length > 10;
  return (
    <article className="card exp-card">
      <header className="row between wrap" style={{ gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>{e.role} <span className="faint small">· {e.year}</span></h3>
          <div className="tiny faint" style={{ marginTop: 2 }}>
            {e.author_handle ? <Link href={`/u/?h=${e.author_handle}`}>{e.author_name}</Link> : e.author_name} · {timeAgo(e.created_at)}{e.edited_at ? ' · edited' : ''}
          </div>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          <span className={`badge ${RESULT_TONE[e.result]}`}>{RESULT_LABEL[e.result]}</span>
          {e.difficulty ? <span className="badge" title="Difficulty from 1 to 5">Difficulty {e.difficulty}/5</span> : null}
          {e.location && <span className="badge">{e.location}</span>}
        </div>
      </header>
      {e.rounds && (
        <div className="exp-rounds">
          <div className="group-title" style={{ margin: '12px 0 6px' }}>Rounds</div>
          <ol>{e.rounds.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => <li key={i}>{l}</li>)}</ol>
        </div>
      )}
      <div className={`exp-body ${long && !open ? 'clamped' : ''}`}><PlainText text={e.body} /></div>
      {long && <button className="link-btn" onClick={() => setOpen(o => !o)}>{open ? 'Show less' : 'Read all'}</button>}
      <div className="comment-actions">
        {e.mine && (<><button className="link-btn" onClick={onEdit}>Edit</button><button className="link-btn danger" onClick={onDelete}>Delete</button></>)}
        <ReportButton type="experience" id={e.id} mine={e.mine} />
      </div>
    </article>
  );
}

/** Interview experiences for one company: filters, a share form, edit/delete own, report. */
export function Experiences({ company, companyName }: { company: string; companyName: string }) {
  const { user, ready, toast } = useStore();
  const me = useMe();
  const [rows, setRows] = useState<ExperienceRow[] | null>(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState<'list' | 'new' | number>('list');
  const [saving, setSaving] = useState(false);
  const [role, setRole] = useState('');
  const [result, setResult] = useState('');
  const [year, setYear] = useState('');

  const load = async () => {
    setErr('');
    try {
      const r = await listExperiences(company, { limit: PAGE });
      setRows(r);
      setMore(r.length === PAGE);
    } catch (e) {
      setErr(friendlyError(e));
      setRows([]);
    }
  };
  useEffect(() => { if (communityEnabled) load(); }, [company, user?.id]);

  const roles = useMemo(() => [...new Set((rows || []).map(r => r.role))].sort(), [rows]);
  const years = useMemo(() => [...new Set((rows || []).map(r => r.year))].sort((a, b) => b - a), [rows]);
  const shown = (rows || []).filter(r => (!role || r.role === role) && (!result || r.result === result) && (!year || String(r.year) === year));
  const stats = useMemo(() => {
    const list = rows || [];
    const offers = list.filter(r => r.result === 'offer').length;
    const decided = list.filter(r => r.result === 'offer' || r.result === 'reject').length;
    const diffs = list.map(r => r.difficulty).filter((d): d is number => !!d);
    return { n: list.length, offers, decided, avg: diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : 0 };
  }, [rows]);

  const loadMore = async () => {
    if (!rows?.length) return;
    try {
      const r = await listExperiences(company, { before: rows[rows.length - 1].id, limit: PAGE });
      setRows(cur => { const have = new Set((cur || []).map(x => x.id)); return [...(cur || []), ...r.filter(x => !have.has(x.id))]; });
      setMore(r.length === PAGE);
    } catch (e) { toast(friendlyError(e)); }
  };

  const save = async (f: ExperienceInput) => {
    setSaving(true);
    try {
      if (mode === 'new') {
        const row = await postExperience(company, f);
        setRows(cur => [row, ...(cur || []).filter(r => r.id !== row.id)]);
        toast('Thanks for sharing. Your post is live.', 'gold');
      } else if (typeof mode === 'number') {
        await editExperience(mode, f);
        setRows(cur => (cur || []).map(r => (r.id === mode ? { ...r, ...f, role: f.role.trim(), location: f.location.trim(), rounds: f.rounds.trim(), body: f.body.trim(), edited_at: new Date().toISOString() } : r)));
        toast('Saved');
      }
      setMode('list');
    } catch (e) {
      toast(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    if (!confirm('Delete your post? This cannot be undone.')) return;
    try {
      await deleteExperience(id);
      setRows(cur => (cur || []).filter(r => r.id !== id));
    } catch (e) { toast(friendlyError(e)); }
  };

  const editing = typeof mode === 'number' ? rows?.find(r => r.id === mode) : null;

  return (
    <section className="section" id="experiences" aria-label="Interview experiences">
      <div className="section-head">
        <h2>Interview experiences</h2>
        {communityEnabled && ready && user && !me.banned && mode === 'list' && <button className="btn primary sm" onClick={() => setMode('new')}>Share your experience</button>}
      </div>

      {!communityEnabled ? (
        <div className="empty small">Interview experiences appear once LearnD is connected to its database. This copy runs in local mode.</div>
      ) : (
        <>
          {ready && !user && <div className="callout plain small" style={{ marginBottom: 14 }}>Interviewed at {companyName}? <Link href="/signin/">Sign in</Link> to share your experience and help the next person.</div>}
          {me.banned && user && <div className="callout plain small" style={{ marginBottom: 14 }}>Posting is turned off for your account.</div>}

          {mode !== 'list' && (
            <div className="card" style={{ marginBottom: 18 }}>
              <h3>{mode === 'new' ? `Share your ${companyName} interview` : 'Edit your post'}</h3>
              <ExperienceForm
                key={String(mode)}
                initial={editing ? { role: editing.role, year: editing.year, location: editing.location, result: editing.result, difficulty: editing.difficulty, rounds: editing.rounds, body: editing.body } : blank()}
                onSave={save}
                onCancel={() => setMode('list')}
                saving={saving}
              />
            </div>
          )}

          {err && <div className="callout plain small">{err} <button className="link-btn" onClick={load}>Try again</button></div>}

          {rows === null ? <div className="skeleton" style={{ height: 160 }} /> : rows.length === 0 && !err ? (
            <div className="empty small">No one has shared a {companyName} interview yet. Be the first.</div>
          ) : (
            <>
              {stats.n > 0 && (
                <div className="row wrap small muted" style={{ gap: 16, marginBottom: 12 }}>
                  <span><strong className="gold">{stats.n}</strong> shared{more ? '+' : ''}</span>
                  {stats.decided > 0 && <span><strong className="gold">{Math.round((stats.offers / stats.decided) * 100)}%</strong> got an offer (of those who shared a result)</span>}
                  {stats.avg > 0 && <span>Average difficulty <strong className="gold">{stats.avg.toFixed(1)}</strong>/5</span>}
                </div>
              )}
              <div className="filters">
                <select aria-label="Filter by role" value={role} onChange={e => setRole(e.target.value)}>
                  <option value="">All roles</option>{roles.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <select aria-label="Filter by result" value={result} onChange={e => setResult(e.target.value)}>
                  <option value="">Any result</option>{(Object.keys(RESULT_LABEL) as ExperienceResult[]).map(r => <option key={r} value={r}>{RESULT_LABEL[r]}</option>)}
                </select>
                <select aria-label="Filter by year" value={year} onChange={e => setYear(e.target.value)}>
                  <option value="">Any year</option>{years.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
                {(role || result || year) && <button className="btn sm ghost" onClick={() => { setRole(''); setResult(''); setYear(''); }}>Clear filters</button>}
              </div>
              <div className="stack">
                {shown.map(e => <ExperienceCard key={e.id} e={e} onEdit={() => setMode(e.id)} onDelete={() => remove(e.id)} />)}
                {shown.length === 0 && <div className="empty small">No posts match these filters.</div>}
              </div>
              {more && <button className="btn sm" style={{ marginTop: 14 }} onClick={loadMore}>Show older posts</button>}
            </>
          )}
        </>
      )}
    </section>
  );
}
