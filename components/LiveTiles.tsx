'use client';
// The "Live tiles" look: bento tiles that tilt toward the pointer, progress rings that fill,
// a daily question card that flips, a living streak flame, week bars and a moving topic strip.
// Everything still reads and works with motion turned off (prefers-reduced-motion).
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { PLACEMENT } from '@/lib/placement';
import { addDays, dayKey } from '@/lib/progress';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Makes every `.tile` and hover card on the page lean toward the mouse in 3D. Touch and reduced motion stay flat. */
export function GlobalTilt() {
  useEffect(() => {
    if (reduced() || !window.matchMedia?.('(pointer: fine)').matches) return;
    let last: HTMLElement | null = null;
    let raf = 0;
    const reset = (el: HTMLElement | null) => { if (el) ['--rx', '--ry', '--mx', '--my'].forEach(v => el.style.removeProperty(v)); };
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = (e.target as Element | null)?.closest?.<HTMLElement>('.tile, .card.hover') ?? null;
        if (last && last !== el) reset(last);
        last = el;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        // Big tiles lean less, so text stays easy to read.
        const k = Math.min(1, 320 / Math.max(r.width, r.height));
        el.style.setProperty('--rx', `${(-y * 7 * k).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${(x * 9 * k).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${((x + 0.5) * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${((y + 0.5) * 100).toFixed(1)}%`);
      });
    };
    const leave = () => { reset(last); last = null; };
    document.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', leave); };
  }, []);
  return null;
}

/** A grid of tiles; GlobalTilt in the frame does the leaning. */
export function TiltGrid({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`bento ${className}`}>{children}</div>;
}

/** A progress ring that fills from empty when it first shows. */
export function Ring({ value, total, size = 76, label }: { value: number; total: number; size?: number; label: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const [drawn, setDrawn] = useState(reduced() ? pct : 0);
  useEffect(() => {
    if (reduced()) { setDrawn(pct); return; }
    const t = requestAnimationFrame(() => setDrawn(pct));
    return () => cancelAnimationFrame(t);
  }, [pct]);
  return (
    <svg className="ring" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${label}: ${pct}% done`}>
      <circle cx="50" cy="50" r={r} className="ring-track" />
      <circle cx="50" cy="50" r={r} className="ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - drawn / 100)} transform="rotate(-90 50 50)" />
      <text x="50" y="57" textAnchor="middle" className="ring-text">{pct}%</text>
    </svg>
  );
}

/** A flame that flickers, and grows a little with the streak. */
export function StreakFlame({ streak }: { streak: number }) {
  const scale = 1 + Math.min(streak, 30) / 60;
  return (
    <svg className={`streak-flame ${streak ? 'lit' : ''}`} width={64} height={72} viewBox="0 0 64 72" aria-hidden="true" style={{ ['--s' as string]: scale }}>
      <path className="outer" d="M32 4c4 14 22 22 22 42a22 22 0 0 1-44 0c0-10 6-16 10-22 2 8 6 10 8 10-2-10 0-20 4-30z" />
      <path className="inner" d="M32 34c2 8 10 10 10 20a10 10 0 0 1-20 0c0-6 6-10 10-20z" />
    </svg>
  );
}

/** Bars for the last seven days of activity; today is highlighted. */
export function WeekBars({ activity }: { activity: Record<string, number> }) {
  const today = dayKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const counts = days.map(d => activity[d] || 0);
  const max = Math.max(4, ...counts);
  const total = counts.reduce((a, b) => a + b, 0);
  const name = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en', { weekday: 'short' });
  return (
    <div>
      {total === 0 && <p className="small muted week-empty">Nothing done yet this week. One lesson lights up today&apos;s bar.</p>}
      <div className="week-bars" role="img" aria-label={`Last 7 days: ${total} things done`}>
        {days.map((d, i) => (
          <div key={d} className="wb">
            <span className="wb-n tiny">{counts[i] || ''}</span>
            <span className={`wb-bar ${d === today ? 'today' : ''}`} style={{ height: `${Math.max(6, (counts[i] / max) * 100)}%`, ['--i' as string]: i }} />
            <span className="tiny faint">{name(d)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A slowly moving strip of topic links. It pauses on hover and focus, and is a plain row with motion off. */
export function TopicStrip({ items }: { items: { href: string; label: string }[] }) {
  if (!items.length) return null;
  return (
    <div className="topic-strip" aria-label="Your subjects">
      <div className="topic-track">
        {items.map(t => <Link key={t.href} href={t.href} prefetch={false} className="link-chip">{t.label}</Link>)}
        {items.map(t => <Link key={`${t.href}-2`} href={t.href} prefetch={false} className="link-chip" aria-hidden="true" tabIndex={-1}>{t.label}</Link>)}
      </div>
    </div>
  );
}

// Questions without a picture, so the card stays small.
const DAILY = PLACEMENT.filter(q => !q.visual);
const DAILY_KEY = 'korkai:daily';

function questionFor(day: string) {
  let h = 0;
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return DAILY[h % DAILY.length];
}

/** One question a day on a card that flips over to show whether you were right and why. */
export function DailyQuestion() {
  const day = dayKey();
  const q = questionFor(day);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DAILY_KEY) || 'null');
      if (saved?.day === day && typeof saved.pick === 'number') setPicked(saved.pick);
    } catch { /* nothing saved */ }
  }, [day]);
  const choose = (i: number) => {
    setPicked(i);
    try { localStorage.setItem(DAILY_KEY, JSON.stringify({ day, id: q.id, pick: i })); } catch { /* private mode */ }
  };
  const flipped = picked !== null;
  const right = picked === q.answer;
  return (
    <div className={`flip ${flipped ? 'flipped' : ''}`}>
      <div className="flip-inner">
        <section className="flip-face front" aria-hidden={flipped} aria-label="Daily question">
          <div className="tile-label">Daily question</div>
          <p className="dq-q">{q.q}</p>
          {q.code && <pre className="dq-code"><code>{q.code}</code></pre>}
          <div className="dq-options">
            {q.options.map((o, i) => (
              <button key={o} type="button" className={`dq-opt ${q.mono ? 'mono' : ''}`} onClick={() => choose(i)} tabIndex={flipped ? -1 : 0}>{o}</button>
            ))}
          </div>
          <Link href="/daily/" className="dq-more" tabIndex={flipped ? -1 : 0}>Today&apos;s 3 puzzles →</Link>
        </section>
        <section className="flip-face back" aria-hidden={!flipped} aria-live="polite">
          <div className="tile-label">{flipped ? (right ? 'You got it' : 'Not this time') : 'Answer'}</div>
          <p className="dq-answer">{q.options[q.answer]}</p>
          <p className="small" style={{ margin: 0 }}>{q.why}</p>
          <p className="tiny" style={{ marginTop: 'auto', marginBottom: 0, opacity: 0.8 }}>A new question comes tomorrow.</p>
          <button type="button" className="dq-again" onClick={() => setPicked(null)} tabIndex={flipped ? 0 : -1}>See the question again</button>
          <Link href="/daily/" className="dq-more" tabIndex={flipped ? 0 : -1}>Try today&apos;s 3 puzzles →</Link>
        </section>
      </div>
    </div>
  );
}
