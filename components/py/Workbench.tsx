'use client';
// The Python workbench: editor, Run / Debug / Stop / Check answer, and the panels for output,
// variables, the step-through debugger and test results. Used by the playground and by every
// exercise page.
import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useStore, usePersisted } from '../Store';
import { CodeEditor, type EditorHandle } from './CodeEditor';
import { cleanTraceback, summarizeTests, type RunMode, type RunResult, type TestRow, type FriendlyError } from '@/lib/py-runner';
import { pyRunner, RUN_LIMIT_MS, type Phase, type Outcome } from '@/lib/py-client';
import { pyKey, pyPoints, type PyExercise } from '@/lib/py-exercises';

export const HANDOFF_KEY = 'korkai:py-handoff';

type Tab = 'output' | 'vars' | 'debug' | 'tests';

interface Props {
  /** localStorage name for this editor's code, e.g. "py:code:pair-sum". */
  storageName: string;
  starter: string;
  exercise?: PyExercise;
  /** Playground: accept code sent from an article's "Try it in Python" button. */
  acceptHandoff?: boolean;
}

function ErrorBox({ err, onGo }: { err: FriendlyError; onGo?: (line: number) => void }) {
  return (
    <div className="py-error" role="alert">
      <div className="row between wrap" style={{ gap: 8 }}>
        <strong className="py-error-title">{err.type}{err.line !== null ? ` on line ${err.line}` : ''}</strong>
        {err.line !== null && onGo && <button className="btn sm" onClick={() => onGo(err.line!)}>Go to line {err.line}</button>}
      </div>
      {err.message && <p className="py-error-msg">{err.message}</p>}
      {err.hint && <p className="py-hint"><span className="py-hint-label">Hint</span> {err.hint}</p>}
      {err.cleaned.includes('\n') && (
        <details className="py-tb">
          <summary>Traceback</summary>
          <pre>{err.cleaned}</pre>
        </details>
      )}
    </div>
  );
}

function OutputText({ out, err, empty }: { out: string; err: string; empty: string }) {
  if (!out && !err) return <p className="small faint" style={{ margin: 0 }}>{empty}</p>;
  return (
    <pre className="py-out">
      {out}
      {err && <span className="py-stderr">{err}</span>}
    </pre>
  );
}

function VarTable({ rows, empty }: { rows: { name: string; type: string; repr: string }[]; empty: string }) {
  if (!rows.length) return <p className="small faint" style={{ margin: 0 }}>{empty}</p>;
  return (
    <div className="table-wrap" style={{ margin: 0 }}>
      <table className="table py-vars">
        <thead><tr><th>Name</th><th>Type</th><th>Value</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.name}><td><code>{r.name}</code></td><td className="muted">{r.type}</td><td><code className="py-val">{r.repr}</code></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TestList({ rows, fn, onGo }: { rows: TestRow[]; fn: string; onGo: (line: number) => void }) {
  const s = summarizeTests(rows);
  const visible = rows.filter(r => !r.hidden);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <p className={`py-test-sum ${s.allPassed ? 'ok' : 'bad'}`} role="status">
        {s.allPassed
          ? `All ${rows.length} tests passed`
          : `${s.visiblePassed} of ${s.visible} visible tests passed${s.hidden ? ` · hidden tests: ${s.hiddenPassed} of ${s.hidden} passed` : ''}`}
      </p>
      <ol className="py-tests">
        {visible.map((r, i) => {
          const err = r.error ? cleanTraceback(r.error) : null;
          return (
            <li key={i} className={r.passed ? 'pass' : 'fail'}>
              <div className="row between wrap" style={{ gap: 8 }}>
                <code className="py-call">{fn}({r.args})</code>
                <span className={`badge ${r.passed ? 'green' : 'red'}`}>{r.passed ? 'Passed' : 'Failed'}</span>
              </div>
              <div className="py-test-io small">
                <span className="muted">Expected</span> <code>{r.expected}</code>
                {err ? (
                  <><span className="muted">Error</span> <span className="py-test-err">{err.summary}{err.line !== null && <> <button className="link-btn" onClick={() => onGo(err.line!)}>go to line {err.line}</button></>}</span></>
                ) : (
                  <><span className="muted">Got</span> <code>{r.got}</code></>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {s.hidden > 0 && <p className="small muted" style={{ margin: 0 }}>Hidden tests check edge cases: {s.hiddenPassed} of {s.hidden} passed.</p>}
    </div>
  );
}

function Stepper({ result, index, setIndex }: { result: RunResult; index: number; setIndex: (n: number) => void }) {
  const steps = result.trace || [];
  const n = steps.length;
  const step = steps[Math.min(index, n - 1)];
  if (!step) return <p className="small faint">No steps were recorded.</p>;
  const where = step.end
    ? 'Finished: the values left at the end'
    : step.line === 0
      ? 'Start: nothing has run yet'
      : step.ret !== undefined
        ? `Line ${step.line}: ${step.fn}() returns ${step.ret}`
        : `Line ${step.line}${step.fn !== '<module>' ? ` in ${step.fn}()` : ''}: about to run`;
  const outSoFar = result.stdout.slice(0, step.out);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="py-step-controls">
        <button className="btn sm" onClick={() => setIndex(0)} disabled={index === 0} aria-label="First step">First</button>
        <button className="btn sm" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0}>Prev</button>
        <button className="btn sm primary" onClick={() => setIndex(Math.min(n - 1, index + 1))} disabled={index >= n - 1}>Next</button>
        <button className="btn sm" onClick={() => setIndex(n - 1)} disabled={index >= n - 1} aria-label="Last step">Last</button>
        <input type="range" min={0} max={n - 1} value={index} onChange={e => setIndex(Number(e.target.value))} aria-label="Step" className="py-scrub" />
      </div>
      <p className="py-step-where" aria-live="polite">
        <span className="badge gold tnum">Step {index + 1} of {n}</span> {where}
        {step.depth > 1 && <span className="small faint"> · call depth {step.depth}</span>}
      </p>
      <div>
        <div className="panel-label">{step.fn === '<module>' ? 'Variables' : `Local variables of ${step.fn}()`}</div>
        <VarTable rows={step.vars} empty="No variables yet." />
      </div>
      <div>
        <div className="panel-label">Output so far</div>
        <OutputText out={outSoFar} err="" empty="Nothing printed yet." />
      </div>
      {result.traceCut && <p className="small muted" style={{ margin: 0 }}>Only the first {n - 2} steps were recorded; the program kept running without the debugger.</p>}
    </div>
  );
}

export function Workbench({ storageName, starter, exercise, acceptHandoff }: Props) {
  const { isDone, markDone, ready } = useStore();
  const [code, setCode, codeLoaded] = usePersisted<string>(storageName, starter);
  const [stdin, setStdin] = usePersisted<string>(`${storageName}:stdin`, '');
  const [phase, setPhase] = useState<Phase>('idle');
  const [live, setLive] = useState({ out: '', err: '' });
  const [result, setResult] = useState<RunResult | null>(null);
  const [outcome, setOutcome] = useState<Outcome['kind'] | null>(null);
  const [failure, setFailure] = useState<{ error: string; loading: boolean } | null>(null);
  const [mode, setMode] = useState<RunMode>('run');
  const [tab, setTab] = useState<Tab>(exercise ? 'tests' : 'output');
  const [stepIndex, setStepIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [note, setNote] = useState('');
  const [solvedNow, setSolvedNow] = useState(false);
  const editor = useRef<EditorHandle>(null);
  const keysId = useId();
  const startedAt = useRef(0);

  // Code sent from an article ("Try it in Python") replaces the playground's code once.
  useEffect(() => {
    if (!acceptHandoff || !codeLoaded) return;
    try {
      const sent = sessionStorage.getItem(HANDOFF_KEY);
      if (sent) {
        sessionStorage.removeItem(HANDOFF_KEY);
        setCode(sent);
        setNote('Code copied from the article. If it only defines functions, add a call at the bottom, for example print(...), then press Run.');
      }
    } catch { /* storage blocked */ }
  }, [acceptHandoff, codeLoaded, setCode]);

  useEffect(() => {
    if (phase !== 'running') return;
    startedAt.current = Date.now();
    setElapsed(0);
    const t = setInterval(() => setElapsed(Date.now() - startedAt.current), 250);
    return () => clearInterval(t);
  }, [phase]);

  const busy = phase !== 'idle';
  const key = exercise ? pyKey(exercise.id) : null;
  const done = !!(key && ready && isDone(key));

  const run = async (m: RunMode) => {
    if (busy) return;
    setMode(m);
    setResult(null);
    setOutcome(null);
    setFailure(null);
    setLive({ out: '', err: '' });
    setStepIndex(0);
    setSolvedNow(false);
    setTab(m === 'test' ? 'tests' : m === 'trace' ? 'debug' : 'output');
    const cases = exercise ? [...exercise.tests, ...exercise.hidden.map(h => ({ ...h, hidden: true }))] : [];
    const o = await pyRunner().run(
      code,
      { mode: m, stdin, fn: exercise?.fn, cases, compare: exercise?.compare },
      {
        onPhase: setPhase,
        onOutput: (kind, text) => setLive(l => (kind === 'err' ? { ...l, err: l.err + text } : { ...l, out: l.out + text })),
      },
    );
    setOutcome(o.kind);
    if (o.kind === 'done') {
      setResult(o.result);
      if (m === 'trace' && o.result.trace) setStepIndex(Math.min(1, o.result.trace.length - 1));
      if (m === 'test' && exercise && key && o.result.tests && !o.result.error && summarizeTests(o.result.tests).allPassed) {
        if (!isDone(key)) {
          markDone(key, {}, pyPoints(exercise));
          setSolvedNow(true);
        }
      }
    } else if (o.kind === 'failed') {
      setFailure({ error: o.error, loading: o.loading });
    }
  };

  const stop = () => pyRunner().stop();
  const reset = () => {
    if (code !== starter && !window.confirm('Replace your code with the starting code?')) return;
    setCode(starter);
    setResult(null);
    setOutcome(null);
    setNote('');
  };

  const err = useMemo(() => (result?.error ? cleanTraceback(result.error) : null), [result]);
  const steps = result?.trace || null;
  const curStep = steps && tab === 'debug' ? steps[Math.min(stepIndex, steps.length - 1)] : null;
  const goTo = (line: number) => editor.current?.focusLine(line);
  const out = result ? result.stdout : live.out;
  const errText = result ? result.stderr : live.err;

  const status = (() => {
    if (phase === 'loading') return 'Loading Python (about 10 MB, first time only)…';
    if (phase === 'running') return `${mode === 'test' ? 'Checking' : mode === 'trace' ? 'Recording steps' : 'Running'}… ${(elapsed / 1000).toFixed(1)} s`;
    if (outcome === 'timeout') return `Time limit: stopped after ${RUN_LIMIT_MS / 1000} seconds.`;
    if (outcome === 'stopped') return 'Stopped.';
    if (outcome === 'failed') return failure?.loading ? 'Python could not be loaded.' : 'The run failed.';
    if (result) return err ? `Finished with an error after ${result.ms} ms.` : result.exit !== null && result.exit !== 0 ? `Exited with code ${result.exit}.` : `Finished in ${result.ms} ms.`;
    return 'Press Run to start. Python runs in your browser; nothing is sent to a server.';
  })();

  const tabs: { id: Tab; label: string }[] = [
    { id: 'output', label: 'Output' },
    { id: 'vars', label: 'Variables' },
    { id: 'debug', label: 'Step through' },
    ...(exercise ? [{ id: 'tests' as Tab, label: 'Tests' }] : []),
  ];

  return (
    <div className="py-bench">
      <div className="py-left">
        <div className="py-toolbar" role="toolbar" aria-label="Python actions">
          <button className="btn primary sm" onClick={() => run('run')} disabled={busy} title="Run (Ctrl+Enter)">Run</button>
          <button className="btn sm" onClick={() => run('trace')} disabled={busy} title="Run and record each line, then step through">Debug</button>
          {exercise && <button className="btn sm" onClick={() => run('test')} disabled={busy}>Check answer</button>}
          <button className="btn sm danger-btn" onClick={stop} disabled={!busy}>Stop</button>
          <span className="spacer" />
          <button className="btn ghost sm" onClick={reset} disabled={busy}>{exercise ? 'Reset code' : 'Reset'}</button>
        </div>
        <CodeEditor
          ref={editor}
          value={code}
          onChange={setCode}
          onRun={() => run('run')}
          currentLine={curStep && curStep.line > 0 ? curStep.line : null}
          errorLine={err?.line ?? null}
          describedBy={keysId}
        />
        <p id={keysId} className="tiny faint py-keys">Tab indents · Shift+Tab dedents · Ctrl+Enter runs · Esc then Tab leaves the editor. Your code is saved in this browser.</p>
        {note && <p className="callout small" style={{ margin: '0 0 10px' }}>{note}</p>}
        <details className="py-stdin">
          <summary>Input for input() {stdin ? <span className="badge">{stdin.split('\n').filter(Boolean).length} lines</span> : null}</summary>
          <textarea value={stdin} onChange={e => setStdin(e.target.value)} rows={3} spellCheck={false} aria-label="Program input, one line per input() call" placeholder="One line per input() call" />
        </details>
      </div>

      <div className="py-right">
        <p className={`py-status ${phase !== 'idle' ? 'busy' : ''}`} role="status" aria-live="polite">{status}</p>
        <div className="seg py-tabs" role="group" aria-label="Show">
          {tabs.map(t => (
            <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
        <div className="py-panel" role="region" aria-label={tabs.find(t => t.id === tab)?.label}>
          {tab === 'output' && (
            <div className="stack" style={{ gap: 12 }}>
              <OutputText out={out} err={errText} empty={busy ? 'Waiting for output…' : 'Output appears here.'} />
              {result?.cut && <p className="small muted" style={{ margin: 0 }}>Output was cut after 100,000 characters.</p>}
              {err && <ErrorBox err={err} onGo={goTo} />}
              {outcome === 'timeout' && (
                <div className="py-error" role="alert">
                  <strong className="py-error-title">Time limit reached</strong>
                  <p className="py-error-msg">The program ran for more than {RUN_LIMIT_MS / 1000} seconds, so it was stopped.</p>
                  <p className="py-hint"><span className="py-hint-label">Hint</span> Look for a loop that never ends: a while condition that never becomes False, or a counter you forgot to change. Python loads again on the next run.</p>
                </div>
              )}
              {outcome === 'stopped' && <p className="small muted" style={{ margin: 0 }}>You stopped the program. Python loads again on the next run.</p>}
              {failure && (
                <div className="py-error" role="alert">
                  <strong className="py-error-title">{failure.loading ? 'Python could not be loaded' : 'Something went wrong'}</strong>
                  <p className="py-error-msg">{failure.loading ? 'Check your internet connection and try again. The first run downloads about 10 MB from cdn.jsdelivr.net.' : failure.error}</p>
                </div>
              )}
            </div>
          )}
          {tab === 'vars' && (
            <div className="stack" style={{ gap: 10 }}>
              <VarTable rows={result?.vars || []} empty={busy ? 'Running…' : 'Run your code to see the variables it leaves behind: name, type and value.'} />
              {err && <p className="small muted" style={{ margin: 0 }}>The program stopped with {err.type} on line {err.line ?? '?'}; these are the values at that moment.</p>}
            </div>
          )}
          {tab === 'debug' && (
            result?.trace ? (
              <>
                <Stepper result={result} index={stepIndex} setIndex={setStepIndex} />
                {err && <div style={{ marginTop: 12 }}><ErrorBox err={err} onGo={goTo} /></div>}
              </>
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                <p className="small muted" style={{ margin: 0 }}>Press <strong>Debug</strong> to run your code while recording each line. Then step forward and back: the editor highlights the line about to run, and you see the variables at that moment.</p>
                <p className="small faint" style={{ margin: 0 }}>Best for small programs: up to 2,000 steps are recorded.</p>
                {mode === 'trace' && err && <ErrorBox err={err} onGo={goTo} />}
              </div>
            )
          )}
          {tab === 'tests' && exercise && (
            result?.tests ? (
              <>
                {(solvedNow || done) && summarizeTests(result.tests).allPassed && (
                  <p className="py-solved">{solvedNow ? `Solved! +${pyPoints(exercise)} points.` : 'Solved. This exercise is already marked done.'}</p>
                )}
                <TestList rows={result.tests} fn={exercise.fn} onGo={goTo} />
              </>
            ) : result?.missing ? (
              <div className="py-error" role="alert">
                <strong className="py-error-title">No function called {exercise.fn}</strong>
                <p className="py-error-msg">The tests call <code>{exercise.fn}(...)</code>. Keep the name from the starting code.</p>
              </div>
            ) : err && mode === 'test' ? (
              <>
                <p className="py-test-sum bad">Your code stopped before the tests could run.</p>
                <ErrorBox err={err} onGo={goTo} />
              </>
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                <p className="small muted" style={{ margin: 0 }}>Press <strong>Check answer</strong> to run {exercise.tests.length} visible and {exercise.hidden.length} hidden tests.</p>
                {done && <p className="small" style={{ margin: 0 }}><span className="badge green">Solved</span> You already solved this one.</p>}
                {outcome === 'timeout' && <p className="small" style={{ margin: 0, color: 'var(--red)' }}>Time limit reached: a test never finished. Look for a loop that never ends.</p>}
              </div>
            )
          )}
        </div>
        {!exercise && (
          <p className="small faint" style={{ marginTop: 12 }}>Want tests to check your code? Try the <Link href="/code/">Python exercises</Link>.</p>
        )}
      </div>
    </div>
  );
}
