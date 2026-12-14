# Korkai end-to-end test cases

Every user flow from the landing page to sign-in, learning, planning, community and admin.
"Auto" says whether a Playwright test in `e2e/` covers the case; the spec file is in brackets.
Cases marked **no** are manual, with the reason.

How to run: `npm run e2e` (needs Playwright browsers: `npx playwright install --with-deps chromium`).
Target site: `E2E_BASE_URL` (default `https://dotlearnd.github.io`). Results: `e2e-results/results.json`.

Account tests (AUTH-01..04, 07, 09, ACC-*, COM-*, REP-*, EXP-*) make two throwaway accounts,
`korkai-e2e-<run id>-a@example.com` and `-b@example.com`, with a random password made at run time.
They are **skipped** when Supabase would send a confirmation email (Confirm email is on) or when the
database tables do not exist yet. Everything they create is deleted at the end (posts first, then
`delete_my_account`); the log prints `E2E-CREATED:` for each thing made and `E2E-LEFTOVER:` for anything
that could not be removed.

Tests that are expected to fail today because of a known bug are marked **(bug)**.

## Landing, navigation and errors

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| PUB-01 | Landing page | Open `/` as a new visitor | Pitch heading, "Get started" and second call to action, no console errors. Also on a phone. | yes (public) |
| PUB-02 | Landing visualizer | On `/`, press Next / Previous on the demo | Step counter moves forward and back | yes (public) |
| PUB-03 | Side menu | Open each of the five sections (Today, Learn, Practice, Companies, Me), then click each page under it (Home, Planner, Courses, Paths, DSA path, Videos, Problems, Python, Mock interview, Company guides, Resume, Progress, Leaderboard, Settings) | Each opens its page with a heading, the page link is marked current | yes (public, 14 tests) |
| PUB-03b | Top bar search | Click the top bar search, then press Ctrl K on another page | Both open `/search/` | yes (public) |
| PUB-04 | 404 | Open `/no-such-page-e2e/` | HTTP 404, "Page not found" and "Go home" link that works | yes (public) |
| PUB-05 | Theme | Press the theme button, reload | Light theme applied and kept after reload | yes (public) |
| PUB-06 | Sign-in link | As a visitor, look at the top bar | "Sign in to sync" links to `/signin/` | yes (public) |
| CON-01 | Console health | Open 23 main pages (including `/code/`, the playground and an exercise) | HTTP 200, page renders, no uncaught errors and no React hydration errors (third-party noise ignored) | yes (public, 23 tests) |
| CON-02 | Dashboard health | Open `/` after setup | Dashboard renders without errors | yes (public) |

## Onboarding (setup wizard)

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| ONB-01 | Full setup | `/start/`: name, role Software engineer with the Backend focus, company Amazon, date in 45 days, 3 h/day, answer all 12 adaptive placement questions right | "You got 12 of 12 right", "Score 100 out of 100", "Advanced" with strengths listed, 45 days left, dashboard greets by first name, "Step 10 of", +20 points, profile saved with a handle and placementScore 100, extra courses include backend | yes (plan) |
| ONB-02 | Placement levels | First 2 answers right and the rest wrong (mouse); retake with the first 7 right, answered with the 1-4 keys and Enter | Beginner with topics to work on, then "You got 7 of 12 right" and Intermediate; the level override still works | yes (plan) |
| ONB-03 | Skip placement | Skip the quiz | Beginner, Step 1, no placement score saved | yes (plan) |
| ONB-04 | Back button | Go forward, then Back | Name, company and date are kept | yes (plan) |
| ONB-05 | Re-run setup **(bug)** | With a saved profile, open `/start/` directly | Fields show the saved profile | yes (plan); fails today: the wizard reads the profile before saved state loads |
| ONB-06 | Adaptive placement | Answer the first (medium) question wrong, press "Not sure" on the next, answer the third right | Starts on "Core"; a wrong answer shows "Not quite.", the explanation and the right option highlighted, and the next question is "Warm-up"; "Not sure" shows the answer; a right answer leads back up to "Core" | yes (plan) |

## Accounts and sign-in

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| AUTH-01 | Create account | With local progress (1 article read), Create account with email + password | Signed in, no email needed; profile row has name, handle, onboarded, public, 10 points; progress row saved | yes (account) |
| AUTH-02 | Sign out | Settings > Sign out, reload | "Not signed in", sidebar shows "Sign in to sync" | yes (account) |
| AUTH-03 | Wrong password | Sign in with a wrong password | "That email and password don't match…" | yes (account) |
| AUTH-04 | Sign in elsewhere | New browser, sign in as A | A's progress and setup arrive, kept after reload; new and removed items sync both ways | yes (account) |
| AUTH-05 | Forgot password screen | "Forgot your password?" | Reset screen, button waits for an email, "Back to sign in" works. Reset email is **not** sent | yes (account, no account needed) |
| AUTH-06 | Google / GitHub | Look at the buttons | Both disabled with "Coming soon" | yes (account, no account needed) |
| AUTH-07 | Duplicate sign-up | Create account with A's email | "There's already an account with this email…" | yes (account) |
| AUTH-08 | Email confirmation and real reset email | Sign up with Confirm email on; request a reset for a real inbox; follow the link | Confirmation mail arrives; reset link opens "New password" and saves it | **no**: needs a real inbox; tests must never send email to a real address |
| AUTH-09 | Shared browser **(bug)** | Sign in as A, sign out, sign in as B in the same browser | B's account does not receive A's progress or name | yes (account); expected to fail: sign-out leaves A's progress in the browser and it is merged into B |
| AUTH-10 | Expired reset link | Open `/signin/?reset=1` while signed out | "This reset link has expired…" and "Send a new one" opens the reset screen | yes (account, no account needed) |
| AUTH-11 | OAuth sign-in | Continue with Google / GitHub | Signed in with the provider | **no**: disabled ("Coming soon"); needs real provider accounts once enabled |

## Learn

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| LRN-01 | Paths and courses | `/learn/` (courses grouped, Path > Course > Module > Lesson strip), `/paths/`, then `/paths/sde/`; old `/learn/?role=backend` | Courses grouped; 9 path cards; SDE path lists courses in order with "Free videos for this path"; old link moves to `/paths/sde/` | yes (learn) |
| LRN-10 | Free videos and links | Open a module's "Read and watch for this module" list; `/learn/ml/#resources`, play a video; lesson `/learn/ai-agents/llm-calls/`; `/resources/` filtered to GTM | Watch and read shows videos, free courses, blogs and docs; play loads the youtube-nocookie player; lesson shows 2 videos; GTM filter shows 3 videos | yes (learn) |
| LRN-02 | Module overview | `/learn/dbms/` | "0 of N lessons done", sections, the first lesson marked up next, "Start lesson 1" opens it | yes (learn) |
| LRN-03 | Animated diagram | DBMS article with a diagram: Next, Back, Reset, Play | Step counter "Step i of N" moves; Reset returns to start; Play advances | yes (learn) |
| LRN-04 | Mark as read | "Mark as read" on a module article | +10 points, "Read" badge, counted on the overview; unmark works | yes (learn) |
| LRN-05 | Module quiz | Answer every question | Score ring x/n, "Best score" saved and kept after reload; passing marks the article read | yes (learn) |
| LRN-06 | Discussion (visitor) | Scroll to Discussion while signed out | "Sign in to join the discussion", no Post button, list loads | yes (learn) |
| LRN-07 | Course and final test | `/learn/ai-agents/`: modules, practice link, then the final test | Practice lists "Fit a chat into the context budget"; final test has 15 questions; score saved and "Best x/15" kept after reload | yes (learn) |
| LRN-08 | Course complete | Every lesson read and final test 15/15 | "Course complete" banner; Progress shows "AI agents course" and "Course graduate" badges earned | yes (learn) |
| LRN-09 | Old roles move over | Saved roles backend, data-scientist, tpm | Roles become Software engineer and ML engineer; backend, product, hld, analytics added as extra courses; `/paths/` marks "Your path" | yes (learn) |
| DSA-01 | Code tabs | Switch language on a DSA article, reload | Every code block switches; choice remembered. Also on a phone | yes (learn) |
| DSA-02 | Visualizer | Next, Prev, Start, scrubber, Play, speed, custom input, bad input | Steps move; custom input runs; bad input shows an error | yes (learn) |
| DSA-03 | DSA path | `/learn/dsa/`, expand a step | Lists its articles and problems (Two Sum in step 3) | yes (learn) |
| DSA-04 | DSA quiz + practice | Article quiz, "Practice these" ticks | Score saved; ticks give points | yes (learn) |

## Practice

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| PRAC-01 | Tick a problem | Search Two Sum, tick it, filter Done / To do, reload | +10 points, "1 solved", filters correct, saved | yes (learn) |
| PRAC-02 | Filters | Difficulty Hard, nonsense search | List narrows; "No problems match" | yes (learn) |
| PRAC-03 | Discuss (visitor) | Press Discuss on Two Sum | Panel "Discuss: Two Sum" opens, sign-in prompt, list loads | yes (learn) |
| PRAC-04 | LeetCode link | Problem link | Opens leetcode.com in a new tab | yes (learn) |

## Python in the browser

These load Pyodide (about 10 MB) from cdn.jsdelivr.net on the first run, so they need internet and allow up to 90 s for it.

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| PY-01 | Solve an exercise | `/code/`, open "Pair with target sum", type a correct solution, Check answer, reload | "All N tests passed", no failing rows, "Solved! +10 points.", `py:pair-sum` saved; code kept after reload | yes (python) |
| PY-02 | Wrong answer | "Best sum of k in a row": a wrong function, Check answer | "x of y visible tests passed"; failing rows show Expected and Got | yes (python) |
| PY-03 | Friendly error | Playground: `print(totl)` on line 2, Run | "NameError on line 2", the message, a Hint; line 2 marked in the gutter | yes (python) |
| PY-04 | Stop | Playground: `while True: pass`, Run, Stop | "You stopped the program.", Run enabled again | yes (python) |
| PY-05 | Time limit | Playground: an endless loop, Run | "Time limit reached" after 10 s; the next run works (Python loads again) | yes (python) |
| PY-06 | Step through | Playground: 3 lines, Debug, Next, Last; Variables | "Line 1/2: about to run", locals `a int 2`, current line highlighted, "Finished" with output 6; Variables lists `b` | yes (python) |
| PY-07 | input() | Playground: Input box "Ada", `input()` program, Run | Output "Hi Ada" | yes (python) |
| PY-08 | Try it in Python | Two pointers article (Python tab), "Try it in Python" | Playground opens with the article's code and a note | yes (python) |
| PY-09 | Offline / CDN blocked | Run with no internet | "Python could not be loaded" with a connection hint | **no**: the suite runs online; the message is covered by unit tests of the runner (tests/py-worker.test.ts) |

## Planner and progress

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| PLAN-01 | Planner | Open `/planner/`, change date and hours | Today block with items; days left and load update | yes (plan) |
| PLAN-02 | Tick in plan | Tick the first problem in the plan | Points toast, saved | yes (plan) |
| PLAN-03 | Behind schedule | Plan started 10 days ago with nothing done | "You're a little behind."; "Reset my pace from today" clears it | yes (plan) |
| PLAN-04 | Behind on dashboard | Same, open `/` | Dashboard shows the notice | yes (plan) |
| PLAN-05 | No date | No interview date | "No date set", next 14 days shown | yes (plan) |
| PROG-01 | Progress page | Seed 1 article + 1 easy problem over 3 days | 20 points, 3-day streak, heatmap "3 active days", First step + Warming up badges | yes (plan) |
| PROG-02 | First badge | Finish first item | "Badge earned: First step" toast, streak 1 | yes (plan) |

## Search and companies

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| SRCH-01 | Search by address | `/search/?q=binary%20search` | Grouped results; links open | yes (public) |
| SRCH-02 | Keyboard | Type, arrow keys, Enter | Selected result opens | yes (public) |
| SRCH-03 | Company result | Search a company | Links to its guide | yes (public) |
| SRCH-04 | No results | Nonsense query | Empty message | yes (public) |
| COMP-01 | Company list | Filter "flipkart", open Amazon | Filter works; guide opens with Interview experiences | yes (public) |
| COMP-02 | Target toggle | "+ Add to my targets", then remove | "✓ Target company", listed first under "Your target companies"; removal saved | yes (public) |
| COMP-03 | Experiences (visitor) | Open a company guide | Sign-in prompt, no Share button, list loads without error | yes (public) |
| EXP-01 | Share experience | As A on Zoho: share with a too-short write-up, then a proper one; visitor views; edit; delete | Too-short refused with a clear message; post live with difficulty and rounds; visitors see it without Edit; edit shows "· edited"; delete removes it | yes (community) |

## Comments and reports

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| COM-01 | Article comment | As A: post, reload, edit, delete | Shown with A's name, no Report on own comment, kept after reload, "· edited", deleted from database | yes (community) |
| COM-02 | Problem comment | As A: Discuss on Two Sum, post, delete | Saved under `problem:two-sum`, deleted | yes (community) |
| REP-01 | Report | A posts; B reports it as spam | "Reported" + thanks toast; B sees own report, A and visitors see none; comment stays visible after 1 report; second report by B refused; A cannot change report status or move the comment; deleting the comment removes its reports | yes (community) |
| REP-02 | Report (visitor) | Visitor presses Report | "Sign in to report a post" | yes (community) |
| REP-03 | Auto-hide after 3 reports | 3 different accounts report one post | Post hidden from everyone but admins | **no**: needs a third account; the brief limits runs to two test accounts |
| REP-04 | Banned learner | Admin bans a learner | "Posting is turned off for your account" | **no**: needs an admin account |

## Settings, leaderboard and public profiles

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| SET-01 | Profile basics | Change name, goals, level | Saved in the browser | yes (plan) |
| SET-02 | Handle on direct load **(bug)** | Open `/settings/` directly with a saved handle | Profile name box shows it | yes (plan); fails today: box is empty because its value is read before saved state loads |
| SET-03 | Handle validation | Type "ab", then a valid name | "Use at least 3 letters or numbers." then "Saved." | yes (plan) |
| SET-04 | Theme in Settings | Pick Light, reload | Kept | yes (plan) |
| SET-05 | Reminders (visitor) | Open Settings signed out | Reminders section asks to sign in | yes (plan) |
| SET-06 | Export / import / reset | Download, Delete all progress, Import, import a bad file | Valid export; "Progress cleared"; "Progress imported" brings it back; "That file is not a Korkai export" | yes (plan) |
| ACC-01 | Handle uniqueness | As A, save B's handle, then a free one | "That name is taken. Try another."; free one "Saved." and stored in the account | yes (account) |
| ACC-02 | Name sync | Rename in Settings | Profile row updated | yes (account) |
| ACC-03 | Reminders (signed in) | Open Settings; press Turn on if offered | Rows for phone, email, weekly, hour; notification status explained (headless browser refuses permission gracefully); time zone saved | yes (account) |
| ACC-04 | Private profile | Untick "Show my profile publicly" | Not in leaderboard / public_profiles, progress unreadable by visitors, `/u/?h=` says "This profile is private", own rank "Private"; switched back | yes (account) |
| ACC-05 | Leaderboard | Open `/leaderboard/` as A | B and A listed with points, own row highlighted, rank "#n", link opens profile | yes (account) |
| ACC-06 | Public profile | `/u/?h=<B>`; unknown handle | Name, 10 points, streak 1, "First step" badge, Share button; unknown handle message | yes (account) |
| ACC-07 | Admin refused | Visitor and A open `/admin/`; A calls admin RPCs | "Sign in with an admin account" / "Not allowed…", no Admin link; all admin functions return an error; B not banned | yes (account) |
| ACC-08 | Row level security | A tries to read/update B's profile, make self admin or banned, write/delete B's progress; visitor lists profiles | All refused or no effect | yes (account) |
| ACC-09 | Email reminders on | Tick Email reminders, wait for the hour | Reminder email arrives; unsubscribe link works | **no**: sends real email; unsubscribe token only exists in the email |
| ACC-10 | Phone notifications on | Allow notifications on a real phone | Push arrives at the chosen hour | **no**: needs a real device and permission prompt |
| ACC-11 | Delete my account | Settings delete account | Account and all its data removed | partly: teardown calls `delete_my_account` on both test accounts and logs leftovers; no UI test (UI not in the repo yet) |

## Admin

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| ADM-01 | Admin dashboard | Sign in as an admin, open `/admin/` | Stats, users, reports load | **no**: needs a real admin account; tests never make admins |
| ADM-02 | Moderation | Dismiss / action a report, hide / unhide a post, ban / unban | Changes apply and show to learners | **no**: same reason |

## AI features (fake provider; no real key is ever used)

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| AI-01 | AI settings | `/mock/`: Start disabled; pick Anthropic, enter a fake key; reload; Forget my key | Start enabled, key only in this browser, forgotten on request | yes (ai) |
| AI-02 | Mock interview | Fake Anthropic streams replies | Question, answer, follow-up, scorecard; key sent only to api.anthropic.com | yes (ai) |
| AI-03 | Rejected key | Fake 401 | Clear error; Try again works | yes (ai) |
| AI-04 | Injection | Fake reply with HTML / javascript: links | Shown as text, no script runs | yes (ai) |
| AI-05 | Start over | Press Start over | Interview cleared | yes (ai) |
| RES-01 | Resume builder | Type fields, reload | Preview updates; kept | yes (ai) |
| RES-02 | Print | Preview, Print | Print called with a file title; print stylesheet hides the app | yes (ai) |
| RES-03 | Checklist | Tick items, reload | Kept | yes (ai) |
| RES-04 | AI review | Fake provider | Review streams in | yes (ai) |
| AI-06 | Real providers | Use a real key for each provider (Anthropic, OpenAI, Gemini, NIM, OpenRouter, Groq, custom) | Replies stream | **no**: real keys cost money and must never be in tests |
| RES-05 | Real PDF | Save as PDF from the print dialog | One clean page | **no**: browser print dialog / PDF output is not automatable in headless runs |

## Offline app (PWA)

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| PWA-01 | Manifest | Fetch manifest and icons | Valid, every icon loads, start_url in scope | yes (pwa) |
| PWA-02 | Service worker | Open site | Worker ready, scope is the whole site | yes (pwa) |
| PWA-03 | Save for offline | `/learn/dbms/` "Save for offline", go offline, open an article | Article renders offline | yes (pwa) |
| PWA-04 | Visited page offline | Visit, go offline, reload | Page renders | yes (pwa) |
| PWA-05 | Install | Install to home screen (Android / iPhone) | App opens standalone | **no**: install prompts are not available to automation |

## Phone layout

| ID | Flow | Steps | Expected | Auto |
|---|---|---|---|---|
| MOB-01 | Bottom tabs and page row | Pixel 7: tap the Learn tab, then Paths in the page row, then the Companies tab and Resume, then the Me tab | The side menu is hidden; tabs open the five sections and mark the current one; the row under the top bar switches pages in the section | yes (mobile) |
| MOB-02 | Article | Open a DSA article | No sideways scroll; code and quiz fit | yes (mobile) |
| MOB-03 | Diagram | Module article with a diagram | Fits the screen | yes (mobile) |
| MOB-04 | Dashboard / planner | Open both | Usable, no overflow | yes (mobile) |

## Latest live run (Dec 11, 2026, commit 10c5003)

97 passed, 2 failed, 19 skipped, against https://dotlearnd.github.io/.

- Failed: LRN-06 and COMP-03. The Supabase project has no Korkai tables yet, so comments and interview experiences cannot load.
- Skipped: every account and community test (AUTH, ACC, COM, REP, EXP). "Confirm email" is on, and the tests never send confirmation mail to real addresses. They also need the tables.
- To unblock: run supabase/schema.sql in Supabase > SQL Editor (or relink the Supabase GitHub integration to this repo with "Deploy to production" on), and turn off Authentication > Sign In / Providers > Email > Confirm email while testing.
