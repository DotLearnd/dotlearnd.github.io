import Link from 'next/link';

export const metadata = { title: 'Privacy', description: 'What LearnD keeps about you, where it is kept, and how to remove it.' };

// Plain words on what the site stores. Keep this in step with the code: Store.tsx (local
// progress), lib/supabase.ts (accounts), lib/ai.ts (AI keys), ReminderSettings (reminders).
export default function Page() {
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <h1>Privacy</h1>
      <p className="muted">LearnD is free, has no ads and no paywall, and is open source under the MIT licence. This page says what it keeps about you and how to remove it.</p>

      <section className="card section">
        <h3>Without an account</h3>
        <p>You can use LearnD without signing in. Your progress, planner and settings are then saved only in this browser, on your device. Nothing is sent to LearnD.</p>
      </section>

      <section className="card section">
        <h3>With an account</h3>
        <p>If you sign in with an email and password, your progress is kept in sync through Supabase, the database LearnD runs on. It keeps your email for signing in, your profile (name, profile name, roles and companies you picked), your progress and activity, and any comments or reports you write. Every table is locked so that each person can read and change only their own private data.</p>
        <p>Your profile and points show on the leaderboard and on your public profile page unless you turn that off in <Link href="/settings/">Settings</Link>.</p>
      </section>

      <section className="card section">
        <h3>AI mock interview</h3>
        <p>The mock interview uses your own key from an AI provider you choose. The key is kept only in this browser and is sent only to that provider. It never goes to LearnD or its database. What you type in the interview goes to that provider, under its own privacy terms.</p>
      </section>

      <section className="card section">
        <h3>Reminders</h3>
        <p>Reminders are off unless you switch them on. If you do, LearnD can send you a streak nudge or a weekly summary by phone notification or email. Every email has a one-click unsubscribe link, and you can switch them off in Settings.</p>
      </section>

      <section className="card section">
        <h3>No tracking</h3>
        <p>LearnD has no ads and no analytics or tracking scripts. The site is hosted on GitHub Pages. The Python runner downloads its files from cdn.jsdelivr.net the first time you use it, and videos load from YouTube only when you press play.</p>
      </section>

      <section className="card section">
        <h3>Removing your data</h3>
        <p>In <Link href="/settings/">Settings</Link> you can download a copy of your progress, delete all your progress, or delete your account. Deleting your account removes your progress, comments and profile for good.</p>
        <p className="small muted">Questions about this page can go to the project on <a href="https://github.com/DotLearnd/dotlearnd.github.io/issues" target="_blank" rel="noopener noreferrer">GitHub</a>.</p>
      </section>
    </div>
  );
}
