# Korkai

Korkai (கொற்கை) is named after the ancient Pandya pearl port. It was called LearnD until December 2026.

Free interview prep, built for people preparing on their own. Calm teal on deep slate, live tiles that move, no ads and no paywall.

**Live at [dotlearnd.github.io](https://dotlearnd.github.io/)**

[![Korkai in 30 seconds](docs/showcase.gif)](https://dotlearnd.github.io/media/learnd-showcase.mp4)

The 32-second showcase video was made before the rename, so it still says LearnD. In full HD: [watch it](https://dotlearnd.github.io/media/learnd-showcase.mp4) or [open the file](public/media/learnd-showcase.mp4).

| Home | Daily puzzles |
| --- | --- |
| ![Home dashboard with live tiles](docs/dashboard.png) | ![Daily puzzles](docs/daily-puzzles.png) |
| **Courses** | **DSA path** |
| ![Courses](docs/courses.png) | ![DSA path](docs/dsa-path.png) |

<p align="center"><img src="docs/phone.png" alt="Korkai on a phone" width="300"></p>

**What is in it**

- Nine role paths (software engineer, AI engineer, forward deployed engineer, GTM engineer, ML engineer, data engineer, data analyst, platform and SRE, security engineer), each an ordered list of courses.
- 22 free courses with 223 lessons: every course has modules of short lessons, a quiz per lesson, practice, free videos and reading, a final test and a badge.
- A 19-step DSA path with 600+ items (579 problems with LeetCode links, plus concept checks), tagged Amazon, Blind 75 and Top 180, with original articles, code in Python, C++, Java and JavaScript, step-by-step visualizers and quizzes.
- Daily puzzles: three new puzzles a day for everyone (guess the number, predict the output, count the islands, BFS and DFS order, bits, spot the bug), with a puzzle streak, a shareable result and practice rounds.
- A placement quiz that starts you at the right level, an in-browser Python runner, and a planner built from your interview date and daily hours.
- Company guides for 32 companies, with interview experiences shared by learners (filter by role, result and year).
- Comments under articles, with reporting, automatic hiding after three reports, and an admin panel for moderation, users, stats and extra articles with quizzes.
- An AI mock interview (DSA, system design, low-level design, behavioural with Amazon's Leadership Principles, role-specific and HR) with a scorecard at the end. You bring your own API key (Anthropic, Gemini, OpenRouter, Groq, OpenAI and more); it stays in your browser.
- A resume builder with four original templates, print to PDF, copy as text or Markdown, a 30-point checklist and an optional AI review.
- Streaks, points, badges, an activity heatmap, one global leaderboard, public profiles, and daily reminders by phone notification or email with a Sunday summary.
- Installable on phones and laptops, with offline reading.

## What works without setup

With no Supabase project and no keys at all ("local mode"), Korkai still runs fully in the browser:

- every article, visualizer, quiz, the DSA path, subject modules, company guides, the planner and progress (saved in this browser);
- the resume builder and its checklist;
- the mock interview and resume review, once the learner pastes their own AI key.

These need the setup below, and say so on the page when it is missing: sign-in and sync across devices, the leaderboard and public profiles, comments, interview experiences, reports, the admin panel and its extra articles, and reminders.

## Run it on your computer

You need Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

Other commands:

```bash
npm test           # unit tests: progress, planner, content, visualizers
npm run lint       # type check
npm run build      # static site in out/
npm start          # serve out/ to try the installable app and offline mode
```

## Set up the full product (for SacD)

Do these once, in order. Each step says where to click. Nothing here costs money on the free tiers. Keep every key and password out of the code and out of chat; they only go into the dashboards named below.

**1. The Supabase project.** Already created: `https://dxnbmqaezqgsqsouqshb.supabase.co` (Mumbai is the best region for India if you ever make a new one).

**2. The tables (automatic).** The tables, security rules and functions live in [`supabase/migrations/`](supabase/migrations). With the Supabase GitHub integration connected to this repo, open **Project Settings → Integrations → GitHub**, set the working directory to `.` (the repo root, where the `supabase` folder is), set the production branch to `main` and turn on **Deploy to production**. Every merge to `main` then applies any new migration file. To change the database later, add a new file in `supabase/migrations/` (named `YYYYMMDDHHMMSS_what_changed.sql`) and copy the same change into [`supabase/schema.sql`](supabase/schema.sql), which is the readable full picture. If the integration is not on, you can still paste `supabase/schema.sql` into **SQL Editor → New query** and press **Run**; it is safe to run again and never deletes data.

**Leaderboard points are counted by the database.** The browser only saves what was done (progress and activity); Postgres adds up each learner's points, streak and solved problems, so nobody can send their own numbers. What each item is worth is in the table `item_points`, generated from the content in this repo into `supabase/migrations/*_item_points.sql`. If the GitHub integration is not on, paste these two files into **SQL Editor** once, in this order: [`20261211190000_server_points.sql`](supabase/migrations/20261211190000_server_points.sql), then [`20261211190100_item_points.sql`](supabase/migrations/20261211190100_item_points.sql) (pasting `supabase/schema.sql` also covers the first one). Whenever articles, quizzes or problems are added or changed, run `npm run gen:points`: it writes a new `*_item_points.sql` migration (only when something changed) that recounts everyone; `npm test` fails until it is up to date. Apply the new file like any migration (or paste it into SQL Editor).

**3. The two public values.** The site uses the **Project URL** and the **publishable** key (Supabase's new name for the old *anon public* key). Both are meant to be public, and the Pages workflow already has them. To override them, add repository **variables** (not secrets) named `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under **Settings → Secrets and variables → Actions → Variables**. For local development, create `.env.local` in this folder (git ignores it) from [`.env.example`](.env.example):

```
NEXT_PUBLIC_SUPABASE_URL=https://dxnbmqaezqgsqsouqshb.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
```

Every table has row-level security: people can only write their own rows, private profiles stay hidden, banned users cannot post, reports are visible only to their author and admins, and nobody can make themselves an admin. `supabase/tests/run-rls-tests.sh` checks all of this against a throwaway local Postgres (50 checks, including that points cannot be faked; run it as a normal user, not root).

**4. Turn on sign-in.**
- **Email and password** is the launch sign-in and works out of the box (Authentication → Providers → Email is on by default). People create an account, sign in, and can reset a forgotten password from the sign-in page. By default Supabase asks new users to confirm their email, and its built-in mail sender only sends a few emails an hour. Before launch either add your own SMTP under **Authentication → Emails → SMTP settings** (Resend's free tier works; see step 9), or turn off **Confirm email** under **Authentication → Providers → Email** so accounts work straight away (password resets still need email).
- **Google and GitHub** show as "Coming soon" on the sign-in page for now. To switch them on later, set them up as below, then put the two buttons in [`components/SignIn.tsx`](components/SignIn.tsx) back to calling `signInWith('google')` and `signInWith('github')` from `lib/supabase.ts`.
- **Google**: in Google Cloud Console create an OAuth client of type *Web application* and add `https://YOUR-PROJECT.supabase.co/auth/v1/callback` as an authorised redirect URI. Paste the client ID and secret into **Authentication → Providers → Google**.
- **GitHub**: in GitHub **Settings → Developer settings → OAuth Apps → New OAuth App**, use the same callback address. Paste the client ID and secret into **Authentication → Providers → GitHub**.

**5. Set the redirect URLs.** In **Authentication → URL Configuration** set **Site URL** to your live address `https://dotlearnd.github.io/` and add these **Redirect URLs**: `https://dotlearnd.github.io/**` and `http://localhost:3000/**`. (Before the move described in step 11 the address is `https://sachindots.github.io/learnd/`; add that too while you still use it.) Without this, Google, GitHub and email sign-in send people back to the wrong address.

**6. Make yourself the admin.** Sign in to the site once, then in **SQL Editor** run (with your own email):

```sql
update public.profiles set is_admin = true where id = (select id from auth.users where email = 'you@example.com');
```

Reload the site: an **Admin** link appears in the menu. From there you can handle reports, hide or delete posts, ban or unban users, see stats and publish extra articles with quizzes.

**7. Make the keys for phone notifications (VAPID).** On any computer with Node.js run `npx web-push generate-vapid-keys`. It prints a public key and a private key. The public key goes into the website (step 11) and into the function's secrets (step 8); the private key goes only into the function's secrets.

**8. Deploy the reminders function.** Install the Supabase CLI (`npm i -g supabase`, or use `npx supabase`), then from this folder:

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF      # the part before .supabase.co
supabase secrets set CRON_SECRET=make-up-a-long-random-string \
  VAPID_PUBLIC_KEY=your-public-key VAPID_PRIVATE_KEY=your-private-key \
  VAPID_SUBJECT=mailto:you@example.com \
  RESEND_API_KEY=your-resend-key REMINDER_FROM="Korkai <reminders@yourdomain.com>" \
  SITE_URL=https://dotlearnd.github.io
supabase functions deploy reminders --no-verify-jwt
```

You can also set the secrets in the dashboard under **Edge Functions → Secrets**. `--no-verify-jwt` is needed because the hourly job and the unsubscribe link do not carry a login; the `CRON_SECRET` protects the hourly run instead. Leave `RESEND_API_KEY` out if you only want phone notifications.

**9. Email with Resend (free tier).** Sign up at resend.com, add and verify a domain you own (it shows the DNS records to add), then create an API key and use it as `RESEND_API_KEY` above. `REMINDER_FROM` must use that verified domain. The free tier allows a limited number of emails per day, which is plenty to start. You can use the same Resend account as your SMTP sender in step 4.

**10. Run the reminders every hour.** In **SQL Editor** paste the block at the bottom of [`supabase/functions/reminders/index.ts`](supabase/functions/reminders/index.ts), replace `PASTE-THE-SAME-CRON_SECRET` with your `CRON_SECRET` and `YOUR-PROJECT` with your project ref, and run it. It turns on `pg_cron` and `pg_net`, stores the secret in Vault and schedules the call at minute 0 of every hour. Each learner gets their reminder at the hour they chose in Settings, in their own time zone, only if they have not studied yet that day; on Sundays they get the weekly summary instead if they turned it on.

**11. It is online with GitHub Pages (free).** The workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) builds the site and publishes it on every push to `main`. Pages must be set to **Settings → Pages → Source: GitHub Actions**. The repo's name decides the address and the workflow adapts by itself:
- a repo named `dotlearnd.github.io` inside the GitHub organization `Dotlearnd` is served at the root, `https://dotlearnd.github.io/`;
- any other repo, like `sachindots/learnd`, is served from a sub-folder, `https://sachindots.github.io/learnd/`.

To move to `dotlearnd.github.io`: in this repo open **Settings → General → Danger Zone → Transfer**, transfer it to the `Dotlearnd` organization, rename it to `dotlearnd.github.io` and make it public (**Settings → General → Repository name**). GitHub redirects the old repo address to the new one. After the move, set **Settings → Pages → Source: GitHub Actions** again in the new repo, re-connect the Supabase GitHub integration to the new repo, update the Supabase redirect URLs (step 5) and run the workflow. A repository variable `PAGES_BASE_PATH` overrides the automatic choice (`/` for the root).

For phone notifications, add the VAPID public key from step 7 as a repository variable named `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and run the workflow again from the **Actions** tab. Never put the VAPID private key, the Resend key or the service role key in the repo, in variables or in chat; they go only into Supabase's **Edge Functions → Secrets**.

**12. Check it.** Sign in, open **Settings → Reminders**, turn on phone notifications and email, and pick the current hour; within the hour you should get a nudge (only if you have not studied today). In **SQL Editor**, `select * from cron.job_run_details order by start_time desc limit 5;` shows whether the hourly job ran.

**About the AI features.** The mock interview and resume review need no setup from you. Each learner pastes their own key from Anthropic (console.anthropic.com) or an OpenAI-compatible service. The key is stored only in their browser and sent only to that provider, never to Supabase or to you.

## Free-tier notes (checked December 2026)

- Supabase free: 50,000 monthly active users, 500 MB database, 5 GB egress, 2 active projects. A free project pauses after a week with no activity; opening the dashboard wakes it.
- GitHub Pages: free for public repositories, with a soft limit of 100 GB of transfer a month and a 1 GB site size (Korkai is about 35 MB).
- Korkai is a static site, so hosting costs nothing per visitor; only sign-in, sync, community features and reminders touch Supabase.
- Supabase Edge Functions on the free plan include a monthly allowance of invocations far above the roughly 720 a month the hourly reminder job uses.
- Resend's free tier has daily and monthly sending limits; check its pricing page before a big launch.

## How it fits together

```
app/                 pages (Next.js app router, exported as a static site)
components/          UI: shell, store, visualizer, code tabs, quiz, planner …
content/dsa/         articles (Markdown), quizzes (JSON) and the path (path.json)
lib/                 pure logic: catalogue, DSA path, progress, planner, placement
lib/viz/             the step-by-step visualizers
content/companies/   company guides (Markdown)
supabase/schema.sql  database tables, security rules, admin and reminder functions
supabase/functions/  the hourly reminders Edge Function (Deno)
public/sw.js         offline support and push notifications
```

- Articles are Markdown with frontmatter. Four fenced code blocks in a row (python, cpp, java, javascript) become one tabbed block. A line `:::viz two-pointers` places a visualizer.
- `npm run build` checks every quiz and article before building.

## Known limits

- Points are counted in the browser and saved with the learner's own account, so a determined person could inflate their score. Fine for a friendly leaderboard; checks on the server can come later.
- There is no code runner on purpose: solve on LeetCode, tick it here.
- AI calls go straight from the learner's browser to their provider (Anthropic, Google Gemini, NVIDIA NIM, OpenCode Zen, OpenRouter, Groq, OpenAI, or any OpenAI-compatible URL; see `lib/ai-providers.ts`). Each provider must allow calls from web pages (CORS); `node scripts/probe-cors.mjs` checks them. NVIDIA's API is believed to refuse them, so the panel warns that it will not work yet.
- Reminders go out at minute 0 of each hour (UTC). In half-hour time zones such as India (UTC+5:30) they arrive 30 minutes into the chosen hour.
- The reminders function, push and email were written carefully but could not be run in the build environment; test them once with step 12.

## Licence and privacy

Korkai is open source under the [MIT licence](LICENSE). The [privacy page](https://dotlearnd.github.io/privacy/) (`app/privacy/page.tsx`) says in plain words what the site keeps; update it whenever what is stored changes.
