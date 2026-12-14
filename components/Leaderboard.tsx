'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from './Store';
import { cloudEnabled, fetchLeaderboard, type LeaderRow } from '@/lib/supabase';
import { myRank, type MyRank } from '@/lib/community';

/** The learner's own place: rank (when public), points, streak and badges. Signed in, the
 *  points and streak are the ones the database counted, the same numbers the board shows. */
function MyCard({ rank }: { rank: MyRank | null }) {
  const store = useStore();
  const { state, user, badges } = store;
  const points = user && rank?.points != null ? rank.points : store.points;
  const streak = user && rank?.streak != null ? rank.streak : store.streak;
  const earned = badges.filter(b => b.earned).length;
  const handle = state.profile.handle;
  const label = !cloudEnabled ? 'Local' : !user ? 'Not signed in' : !state.profile.isPublic ? 'Private' : rank?.rank ? `#${rank.rank}` : rank ? 'Unranked' : '…';
  return (
    <div className="card lb-me section">
      <div className="lb-me-rank">
        <span className="label">Your rank</span>
        <span className="big-number">{label}</span>
        {rank?.rank && rank.of ? <span className="small muted">of {rank.of} learners</span> : null}
      </div>
      <div className="lb-me-stats">
        <div><span className="label">Points</span><b>{points}</b></div>
        <div><span className="label">Streak</span><b>{streak}</b></div>
        <div><span className="label">Badges</span><b>{earned}/{badges.length}</b></div>
      </div>
      {user && handle ? <Link className="btn ghost sm" href={`/u/?h=${handle}`}>View profile</Link> : null}
    </div>
  );
}

export function Leaderboard() {
  const { state, user, points, streak, sync } = useStore();
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [err, setErr] = useState(false);
  const [rank, setRank] = useState<MyRank | null>(null);
  useEffect(() => {
    if (!cloudEnabled) return;
    fetchLeaderboard().then(setRows).catch(() => setErr(true));
  }, []);
  useEffect(() => {
    if (!cloudEnabled || !user || sync === 'saving') return;
    myRank().then(setRank).catch(() => setRank(null));
  }, [user, sync, state.profile.isPublic]);
  const me = state.profile.handle;
  return (
    <div className="page">
      <h1 style={{ marginBottom: 4 }}>Leaderboard</h1>
      <p className="muted">One global ranking by points. Only public profiles appear.</p>
      <MyCard rank={rank} />
      {!cloudEnabled ? (
        <div className="empty">The leaderboard goes live once Korkai is connected to its database. Your points ({points}) are counted already.</div>
      ) : err ? (
        <div className="empty">I couldn&apos;t load the leaderboard just now. Check your connection and try again.</div>
      ) : rows === null ? (
        <div className="skeleton" style={{ height: 260 }} />
      ) : (
        <>
          {!user && <div className="callout small" style={{ marginBottom: 14 }}><Link href="/signin/">Sign in</Link> to join the leaderboard with your {points} points.</div>}
          {rows.length === 0 ? <div className="empty">No one is on the board yet. Be the first.</div> : (
            <div className="card table-wrap" style={{ padding: 0 }}>
              <table className="table">
                <thead><tr><th>#</th><th>Learner</th><th>Points</th><th>Streak</th><th>Solved</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.handle} className={r.handle === me ? 'me' : ''}>
                      <td className={`lb-rank ${i < 3 ? 'top' : ''}`}>{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td>
                      <td><Link href={`/u/?h=${r.handle}`}>{r.display_name || r.handle}</Link> <span className="tiny faint">@{r.handle}</span></td>
                      <td><strong>{r.points}</strong></td><td>{r.streak}</td><td>{r.solved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {user && !state.profile.isPublic && <p className="small muted">Your profile is private, so you&apos;re not listed. You can change that in <Link href="/settings/">Settings</Link>.</p>}
          {user && streak === 0 && <p className="small muted">Tip: a daily streak counts in the ranking too.</p>}
        </>
      )}
    </div>
  );
}
