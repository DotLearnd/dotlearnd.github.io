'use client';
// A course's final test: up to 15 questions drawn from every lesson's quiz, a new mix
// each attempt. The best score is kept under q:<module>/final-test; passing it (70%) with
// every lesson read completes the course.
import Link from 'next/link';
import { useState } from 'react';
import { useStore } from './Store';
import { Quiz, type Q } from './Quiz';
import { courseStatus, finalKey, passMark, pickFinal } from '@/lib/course';
import { POINTS } from '@/lib/dsa';

interface Pool { slug: string; title: string; questions: Q[] }

export function FinalTest({ id, name, short, length, pools }: { id: string; name: string; short: string; length: number; pools: Pool[] }) {
  const { ready, state, markDone } = useStore();
  const [attempt, setAttempt] = useState(0);
  const [questions, setQuestions] = useState<Q[] | null>(null);
  const [result, setResult] = useState<{ score: number; of: number } | null>(null);
  const status = courseStatus(ready ? state.done : {}, id);
  const pass = passMark(length);

  const start = () => {
    setQuestions(pickFinal(pools, length).map(x => x.q));
    setResult(null);
    setAttempt(a => a + 1);
  };

  const finish = (score: number, of: number) => {
    const prevBest = state.done[finalKey(id)]?.score ?? 0;
    markDone(finalKey(id), { score, of }, Math.max(0, score - prevBest) * POINTS.quizCorrect || undefined);
    setResult({ score, of });
  };

  const left = status.lessons - status.read;
  return (
    <div className="page">
      <nav className="small muted" style={{ marginBottom: 14 }} aria-label="Breadcrumb">
        <Link href="/learn/">Courses</Link> <span className="faint">/</span> <Link href={`/learn/${id}/`}>{short}</Link> <span className="faint">/</span> <span>Final test</span>
      </nav>
      <h1 style={{ marginBottom: 6 }}>Final test: {name}</h1>
      {length === 0 ? (
        <p className="muted">This course has no quizzes yet, so there is no final test.</p>
      ) : (
        <>
          <p className="muted" style={{ maxWidth: '64ch' }}>
            {length} questions drawn from every lesson in the course, a new mix each time. Get {pass} or more right to pass.
            Pass it with every lesson read and the course is complete.
          </p>
          <div className="row wrap" style={{ gap: 8, marginBottom: 16 }}>
            <span className="badge">{length} questions</span>
            <span className="badge">Pass mark {pass}/{length}</span>
            {ready && status.best !== null && <span className={`badge ${status.passed ? 'green' : ''}`}>Best {status.best}/{length}{status.passed ? ' · passed' : ''}</span>}
          </div>

          {result && (
            <div className={`card final-result ${result.score >= pass ? 'pass' : ''}`} role="status" style={{ marginBottom: 16 }}>
              <strong style={{ display: 'block', fontSize: '1.05rem' }}>
                {result.score >= pass ? `Passed with ${result.score} of ${result.of}.` : `${result.score} of ${result.of}. The pass mark is ${pass}.`}
              </strong>
              <span className="small muted">
                {status.complete
                  ? `Course complete. Your ${short} course badge is on your Progress page.`
                  : result.score >= pass
                    ? `Read the ${left} lesson${left === 1 ? '' : 's'} you have left to complete the course.`
                    : 'Go back over the lessons whose questions you missed, then take a new test.'}
              </span>
              <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                <button className="btn sm" onClick={start}>Take a new test</button>
                <Link className="btn sm" href={`/learn/${id}/`}>Back to the course</Link>
                {status.complete && <Link className="btn primary sm" href="/progress/">See your badge</Link>}
              </div>
            </div>
          )}

          {questions ? (
            <div className="card" key={attempt}>
              <Quiz questions={questions} onFinish={finish} title={`Final test: ${short}`} doneLabel="Same questions again" />
            </div>
          ) : (
            <div className="card start-here">
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="label">{status.best === null ? 'Ready when you are' : 'Try again'}</div>
                <strong style={{ display: 'block' }}>{left > 0 ? `${left} of ${status.lessons} lessons still to read` : 'Every lesson read'}</strong>
                <span className="small muted">You can take the test any time; it counts for the course once every lesson is read too.</span>
              </div>
              <button className="btn primary" onClick={start}>Start the final test</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
