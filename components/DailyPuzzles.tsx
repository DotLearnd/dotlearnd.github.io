'use client';
// Daily puzzles: three short interactive puzzles a day, the same for everyone, plus endless
// practice rounds. Puzzle data and answers come from lib/puzzles.ts.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from './Store';
import { confetti } from './Motion';
import { addDays, dayKey } from '@/lib/progress';
import {
  bin8, judgeGuess, keyForDay, labelIslands, puzzleNumber, puzzleStreak, puzzlesFor, shareText, OUTCOME_EMOJI,
  type BitsPuzzle, type BugPuzzle, type GridPuzzle, type GuessPuzzle, type OrderPuzzle, type Outcome, type Puzzle, type TracePuzzle,
} from '@/lib/puzzles';
import { IFlame, ICopy, ICheck } from './icons';

const SAVE = 'learnd:puzzles:v1';
type Saved = { day: string; outcomes: (Outcome | null)[] };

function readSaved(day: string): (Outcome | null)[] {
  try {
    const s: Saved | null = JSON.parse(localStorage.getItem(SAVE) || 'null');
    if (s?.day === day && Array.isArray(s.outcomes)) return s.outcomes;
  } catch { /* nothing saved */ }
  return [null, null, null];
}

function untilMidnight(now: Date) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(0, Math.round((next.getTime() - now.getTime()) / 60000));
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function DailyPuzzles() {
  const { ready, state, markDone } = useStore();
  const [day, setDay] = useState('');
  const [outcomes, setOutcomes] = useState<(Outcome | null)[]>([null, null, null]);
  const [practice, setPractice] = useState<{ seed: string; outcomes: (Outcome | null)[] } | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const d = dayKey();
    setDay(d);
    setOutcomes(readSaved(d));
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const daily = useMemo(() => (day ? puzzlesFor(day) : []), [day]);
  const practicePuzzles = useMemo(() => (practice ? puzzlesFor(day, practice.seed) : []), [practice?.seed, day]);
  const doneKeys = Object.keys(state.done);
  const streak = day ? puzzleStreak(doneKeys, day, addDays) : 0;
  const allDone = outcomes.every(o => o !== null);

  const finishDaily = (i: number, o: Outcome) => {
    const next = outcomes.slice();
    next[i] = o;
    setOutcomes(next);
    try { localStorage.setItem(SAVE, JSON.stringify({ day, outcomes: next })); } catch { /* private mode */ }
    if (next.every(x => x !== null)) {
      const solved = next.filter(x => x !== 'missed').length;
      markDone(keyForDay(day), { score: solved, of: 3 });
      confetti(solved === 3 ? 120 : 50, window.innerWidth / 2, window.innerHeight / 3);
    }
  };
  const finishPractice = (i: number, o: Outcome) => {
    if (!practice) return;
    const next = practice.outcomes.slice();
    next[i] = o;
    setPractice({ ...practice, outcomes: next });
    if (next.every(x => x !== null) && next.every(x => x === 'first')) confetti(70, window.innerWidth / 2, window.innerHeight / 3);
  };
  const share = async () => {
    const text = shareText(day, outcomes as Outcome[]);
    try {
      if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* cancelled */ }
  };

  if (!day) return <div className="page"><h1>Daily puzzles</h1></div>;

  return (
    <div className="page puzzles-page">
      <header className="pz-head">
        <div>
          <div className="tile-label">Daily puzzles · #{puzzleNumber(day)}</div>
          <h1 style={{ margin: '2px 0 6px' }}>Three puzzles, a few minutes</h1>
          <p className="muted" style={{ margin: 0 }}>The same puzzles for everyone today. Each one trains a pattern interviewers ask about.</p>
        </div>
        <div className="pz-meta">
          <div className="pz-streak" title="Days in a row you finished the daily puzzles"><IFlame width={22} height={22} /> <b>{ready ? streak : 0}</b> <span className="small muted">day puzzle streak</span></div>
          <div className="pz-dots" aria-label="Today's results">{outcomes.map((o, i) => <span key={i} className={`pz-dot ${o || 'open'}`}>{o ? OUTCOME_EMOJI[o] : '·'}</span>)}</div>
          {now && <div className="tiny muted">New puzzles in {untilMidnight(now)}</div>}
        </div>
      </header>

      {allDone && (
        <section className="card pz-result rv-in">
          <div>
            <div className="tile-label">Today&apos;s result</div>
            <p className="pz-result-big">{outcomes.filter(o => o !== 'missed').length} of 3 solved {outcomes.every(o => o === 'first') ? '· perfect day' : ''}</p>
            <p className="small muted" style={{ margin: 0 }}>🟩 right first time · 🟨 right on the second try · ⬛ not this time</p>
          </div>
          <div className="pz-result-actions">
            <button className="btn primary" onClick={share}>{copied ? <><ICheck width={16} height={16} /> Copied</> : <><ICopy width={16} height={16} /> Share result</>}</button>
            <button className="btn" onClick={() => setPractice({ seed: `practice-${Date.now()}`, outcomes: [null, null, null] })}>Play a practice round</button>
          </div>
        </section>
      )}

      <div className="pz-list">
        {daily.map((p, i) => <PuzzleCard key={p.id} n={i + 1} puzzle={p} saved={outcomes[i]} onDone={o => finishDaily(i, o)} />)}
      </div>

      {!allDone && (
        <p className="small muted" style={{ marginTop: 18 }}>Want more right now? <button className="linklike" onClick={() => setPractice({ seed: `practice-${Date.now()}`, outcomes: [null, null, null] })}>Play a practice round</button>. Practice rounds don&apos;t change today&apos;s result.</p>
      )}

      {practice && (
        <section className="pz-practice" id="practice">
          <div className="pz-practice-head">
            <h2 style={{ margin: 0 }}>Practice round</h2>
            <button className="btn sm" onClick={() => setPractice({ seed: `practice-${Date.now()}`, outcomes: [null, null, null] })}>New round</button>
          </div>
          <div className="pz-list">
            {practicePuzzles.map((p, i) => <PuzzleCard key={p.id} n={i + 1} puzzle={p} saved={null} onDone={o => finishPractice(i, o)} />)}
          </div>
        </section>
      )}

      <p className="small muted" style={{ marginTop: 26 }}>Liked one? The patterns behind them are in the <Link href="/learn/dsa/">DSA path</Link>, with step-by-step visualizers.</p>
    </div>
  );
}

// ---------- one puzzle ----------

function PuzzleCard({ n, puzzle, saved, onDone }: { n: number; puzzle: Puzzle; saved: Outcome | null; onDone: (o: Outcome) => void }) {
  const [outcome, setOutcome] = useState<Outcome | null>(saved);
  useEffect(() => setOutcome(saved), [saved, puzzle.id]);
  const done = (o: Outcome) => { if (outcome) return; setOutcome(o); onDone(o); };
  const body = (() => {
    switch (puzzle.kind) {
      case 'guess': return <Guess p={puzzle} outcome={outcome} done={done} />;
      case 'trace': return <Choice p={puzzle} outcome={outcome} done={done} />;
      case 'grid': return <Grid p={puzzle} outcome={outcome} done={done} />;
      case 'order': return <Order p={puzzle} outcome={outcome} done={done} />;
      case 'bits': return <Bits p={puzzle} outcome={outcome} done={done} />;
      case 'bug': return <Bug p={puzzle} outcome={outcome} done={done} />;
    }
  })();
  return (
    <article className={`card pz-card ${outcome ? `pz-${outcome}` : ''}`} data-kind={puzzle.kind}>
      <div className="pz-card-head">
        <span className="pz-num">{n}</span>
        <div style={{ minWidth: 0 }}>
          <h3 className="pz-title">{puzzle.title}</h3>
          <div className="tiny muted">{puzzle.skill}</div>
        </div>
        {outcome && <span className={`pz-badge ${outcome}`}>{outcome === 'first' ? 'Solved first try' : outcome === 'solved' ? 'Solved' : 'Answer shown'}</span>}
      </div>
      <p className="pz-prompt">{puzzle.prompt}</p>
      {body}
      {outcome && <p className="pz-explain"><b>Why:</b> {puzzle.explain}</p>}
    </article>
  );
}

type Props<P> = { p: P; outcome: Outcome | null; done: (o: Outcome) => void };

/** Two tries for every puzzle except the number guess. */
function useTries(outcome: Outcome | null) {
  const [misses, setMisses] = useState(0);
  return { misses, miss: () => setMisses(m => m + 1), locked: outcome !== null };
}

function Note({ misses, outcome }: { misses: number; outcome: Outcome | null }) {
  if (outcome || misses === 0) return null;
  return <p className="pz-note" role="status">Not quite. You have one more try.</p>;
}

function Choice({ p, outcome, done }: Props<TracePuzzle>) {
  const { misses, miss, locked } = useTries(outcome);
  const [wrong, setWrong] = useState<number[]>([]);
  const pick = (i: number) => {
    if (locked || wrong.includes(i)) return;
    if (i === p.answer) done(misses ? 'solved' : 'first');
    else { setWrong(w => [...w, i]); if (misses) done('missed'); else miss(); }
  };
  return (
    <>
      <pre className="pz-code"><code>{p.code}</code></pre>
      <div className="pz-options">
        {p.options.map((o, i) => (
          <button key={o} className={`pz-opt mono ${locked && i === p.answer ? 'right' : ''} ${wrong.includes(i) ? 'wrong' : ''}`} onClick={() => pick(i)} disabled={locked}>{o}</button>
        ))}
      </div>
      <Note misses={misses} outcome={outcome} />
    </>
  );
}

function Bug({ p, outcome, done }: Props<BugPuzzle>) {
  const { misses, miss, locked } = useTries(outcome);
  const [wrong, setWrong] = useState<number[]>([]);
  const pick = (i: number) => {
    if (locked || wrong.includes(i) || !p.lines[i].trim()) return;
    if (i === p.answer) done(misses ? 'solved' : 'first');
    else { setWrong(w => [...w, i]); if (misses) done('missed'); else miss(); }
  };
  return (
    <>
      <div className="pz-lines" role="list">
        {p.lines.map((l, i) => (
          <button key={i} role="listitem" className={`pz-line ${locked && i === p.answer ? 'right' : ''} ${wrong.includes(i) ? 'wrong' : ''}`} onClick={() => pick(i)} disabled={locked} aria-label={`Line ${i + 1}: ${l.trim()}`}>
            <span className="pz-ln">{i + 1}</span><code>{l || ' '}</code>
          </button>
        ))}
      </div>
      <Note misses={misses} outcome={outcome} />
    </>
  );
}

const ISLAND_HUES = [168, 32, 210, 290, 95, 350, 55, 250, 130];

function Grid({ p, outcome, done }: Props<GridPuzzle>) {
  const { misses, miss, locked } = useTries(outcome);
  const [n, setN] = useState(0);
  const labels = useMemo(() => labelIslands(p.grid), [p.grid]);
  const check = () => {
    if (locked) return;
    if (n === p.answer) done(misses ? 'solved' : 'first');
    else if (misses) done('missed');
    else miss();
  };
  return (
    <>
      <div className="pz-grid" style={{ gridTemplateColumns: `repeat(${p.grid[0].length}, 1fr)` }} aria-label="Island map">
        {p.grid.flatMap((row, y) => row.map((v, x) => (
          <span key={`${y}-${x}`} className={`pz-cell ${v ? 'land' : ''}`}
            style={locked && v ? { background: `hsl(${ISLAND_HUES[(labels[y][x] - 1) % ISLAND_HUES.length]} 55% 55%)`, transitionDelay: `${(y + x) * 25}ms` } : undefined}>
            {locked && v && labels[y][x] && isFirstCell(labels, y, x) ? labels[y][x] : ''}
          </span>
        )))}
      </div>
      <div className="pz-row">
        <div className="pz-stepper">
          <button className="btn sm" onClick={() => setN(v => Math.max(0, v - 1))} disabled={locked} aria-label="One fewer">−</button>
          <output aria-live="polite">{locked ? p.answer : n}</output>
          <button className="btn sm" onClick={() => setN(v => Math.min(20, v + 1))} disabled={locked} aria-label="One more">+</button>
        </div>
        <button className="btn primary" onClick={check} disabled={locked}>Check</button>
      </div>
      <Note misses={misses} outcome={outcome} />
    </>
  );
}
function isFirstCell(labels: number[][], y: number, x: number) {
  const id = labels[y][x];
  for (let yy = 0; yy < labels.length; yy++) for (let xx = 0; xx < labels[0].length; xx++) if (labels[yy][xx] === id) return yy === y && xx === x;
  return false;
}

function Order({ p, outcome, done }: Props<OrderPuzzle>) {
  const { misses, miss, locked } = useTries(outcome);
  const [seq, setSeq] = useState<string[]>([]);
  const [marks, setMarks] = useState<boolean[] | null>(null);
  const shown = locked ? p.answer : seq;
  const left = p.items.filter(x => !seq.includes(x));
  const add = (x: string) => { if (!locked) { setSeq(s => [...s, x]); setMarks(null); } };
  const remove = (i: number) => { if (!locked) { setSeq(s => s.filter((_, j) => j !== i)); setMarks(null); } };
  const check = () => {
    if (locked || seq.length !== p.answer.length) return;
    if (seq.every((x, i) => x === p.answer[i])) done(misses ? 'solved' : 'first');
    else if (misses) done('missed');
    else { setMarks(seq.map((x, i) => x === p.answer[i])); miss(); }
  };
  return (
    <>
      {p.graph && <GraphView graph={p.graph} order={locked ? p.answer : seq} />}
      <div className="pz-seq" aria-label="Your order">
        {shown.length === 0 && <span className="tiny muted">Tap below to add, tap here to take one back.</span>}
        {shown.map((x, i) => (
          <button key={x} className={`pz-chip on ${marks ? (marks[i] ? 'right' : 'wrong') : ''} ${locked ? 'right' : ''}`} onClick={() => remove(i)} disabled={locked}>
            <span className="tiny">{i + 1}</span> {x}
          </button>
        ))}
      </div>
      {!locked && (
        <div className="pz-pool">
          {left.map(x => <button key={x} className="pz-chip" onClick={() => add(x)}>{x}</button>)}
        </div>
      )}
      {!locked && (
        <div className="pz-row">
          <button className="btn primary" onClick={check} disabled={seq.length !== p.answer.length}>Check</button>
          {seq.length > 0 && <button className="btn ghost sm" onClick={() => { setSeq([]); setMarks(null); }}>Clear</button>}
        </div>
      )}
      {marks && !locked && <p className="pz-note" role="status">Green ones are in the right place. You have one more try.</p>}
    </>
  );
}

function GraphView({ graph, order }: { graph: NonNullable<OrderPuzzle['graph']>; order: string[] }) {
  const R = 92, cx = 130, cy = 115;
  const pos = Object.fromEntries(graph.nodes.map((nd, i) => {
    const a = (i / graph.nodes.length) * Math.PI * 2 - Math.PI / 2;
    return [nd, [cx + R * Math.cos(a), cy + R * Math.sin(a)]];
  })) as Record<string, [number, number]>;
  return (
    <svg className="pz-graph" viewBox="0 0 260 230" role="img" aria-label={`Graph: ${graph.edges.map(([a, b]) => `${a}-${b}`).join(', ')}`}>
      {graph.edges.map(([a, b]) => <line key={a + b} x1={pos[a][0]} y1={pos[a][1]} x2={pos[b][0]} y2={pos[b][1]} />)}
      {graph.nodes.map(nd => {
        const k = order.indexOf(nd);
        return (
          <g key={nd} className={k >= 0 ? 'visited' : ''} transform={`translate(${pos[nd][0]} ${pos[nd][1]})`}>
            <circle r={17} />
            <text dy="5">{nd}</text>
            {k >= 0 && <text className="ord" x={15} y={-13}>{k + 1}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function Bits({ p, outcome, done }: Props<BitsPuzzle>) {
  const { misses, miss, locked } = useTries(outcome);
  const [bits, setBits] = useState<number[]>(Array(8).fill(0));
  const value = bits.reduce((v, b) => v * 2 + b, 0);
  const shown = locked ? bin8(p.target).split('').map(Number) : bits;
  const sym = p.op === 'AND' ? '&' : p.op === 'OR' ? '|' : '^';
  const check = () => {
    if (locked) return;
    if (value === p.target) done(misses ? 'solved' : 'first');
    else if (misses) done('missed');
    else miss();
  };
  return (
    <>
      <div className="pz-bits">
        <div className="pz-bitrow ref"><span className="lbl">{p.a}</span>{bin8(p.a).split('').map((b, i) => <span key={i} className={`bit ${b === '1' ? 'one' : ''}`}>{b}</span>)}</div>
        <div className="pz-bitrow ref"><span className="lbl">{sym} {p.b}</span>{bin8(p.b).split('').map((b, i) => <span key={i} className={`bit ${b === '1' ? 'one' : ''}`}>{b}</span>)}</div>
        <div className="pz-bitrow ans">
          <span className="lbl">= {locked ? p.target : value}</span>
          {shown.map((b, i) => (
            <button key={i} className={`bit sw ${b ? 'one' : ''}`} aria-pressed={!!b} aria-label={`Bit worth ${2 ** (7 - i)}`} disabled={locked}
              onClick={() => setBits(bs => bs.map((x, j) => (j === i ? 1 - x : x)))}>{b}</button>
          ))}
        </div>
        <div className="pz-bitrow place"><span className="lbl" />{[128, 64, 32, 16, 8, 4, 2, 1].map(v => <span key={v} className="bit place">{v}</span>)}</div>
      </div>
      {!locked && <div className="pz-row"><button className="btn primary" onClick={check}>Check</button></div>}
      <Note misses={misses} outcome={outcome} />
    </>
  );
}

function Guess({ p, outcome, done }: Props<GuessPuzzle>) {
  const [guesses, setGuesses] = useState<{ g: number; r: 'higher' | 'lower' | 'found' }[]>([]);
  const [text, setText] = useState('');
  const locked = outcome !== null;
  let lo = p.lo, hi = p.hi;
  for (const { g, r } of guesses) { if (r === 'higher') lo = Math.max(lo, g + 1); if (r === 'lower') hi = Math.min(hi, g - 1); }
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const g = Number(text);
    if (locked || !Number.isInteger(g) || g < p.lo || g > p.hi) return;
    const r = judgeGuess(p, g);
    const next = [...guesses, { g, r }];
    setGuesses(next);
    setText('');
    if (r === 'found') done(next.length <= p.par ? 'first' : 'solved');
  };
  const width = p.hi - p.lo + 1;
  return (
    <>
      <div className="pz-range" aria-hidden>
        <div className="pz-range-live" style={{ left: `${((locked ? p.target : lo) - p.lo) / width * 100}%`, width: `${Math.max(1, (locked ? 1 : hi - lo + 1)) / width * 100}%` }} />
        {guesses.map(({ g }, i) => <span key={i} className="pz-tick" style={{ left: `${(g - p.lo + 0.5) / width * 100}%` }} />)}
      </div>
      <div className="tiny muted pz-range-lbl"><span>{p.lo}</span><span>{locked ? `It was ${p.target}` : `Still possible: ${lo} to ${hi}`}</span><span>{p.hi}</span></div>
      {!locked && (
        <form className="pz-row" onSubmit={submit}>
          <input className="pz-input" inputMode="numeric" type="number" min={p.lo} max={p.hi} value={text} onChange={e => setText(e.target.value)} placeholder={`Try ${Math.floor((lo + hi) / 2)}`} aria-label="Your guess" />
          <button className="btn primary" type="submit">Guess</button>
          {guesses.length >= p.par && <button type="button" className="btn ghost sm" onClick={() => done('missed')}>Show the number</button>}
        </form>
      )}
      <div className="pz-guesses">
        {guesses.map(({ g, r }, i) => <span key={i} className={`pz-guess ${r}`}>{g} {r === 'found' ? '✓' : r === 'higher' ? '↑ higher' : '↓ lower'}</span>)}
      </div>
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>Guesses: {guesses.length} · target {p.par} or fewer</p>
    </>
  );
}
