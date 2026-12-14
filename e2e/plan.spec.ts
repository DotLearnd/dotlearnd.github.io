// Setup wizard, dashboard, planner, progress and badges, and the local parts of Settings.
// Everything here is stored in this browser only (no account).
import type { Page } from '@playwright/test';
import { test, expect, go, at, seed, onboardedState, readState, setRange, day, acceptDialogs } from './helpers';
import { PLACEMENT, QUIZ_LENGTH } from '../lib/placement';

/**
 * Answers the adaptive placement quiz: the first `correct` questions right, the rest wrong.
 * The questions come in an order that depends on the answers, so each one is looked up by the
 * id the quiz puts on its box (data-qid). `keyboard` answers with the 1-4 keys and Enter.
 */
async function takePlacement(page: Page, correct: number, { keyboard = false } = {}) {
  const quiz = page.locator('.quiz.placement');
  for (let i = 0; i < QUIZ_LENGTH; i++) {
    await expect(page.getByText(`Question ${i + 1} of ${QUIZ_LENGTH}`, { exact: true }), `Placement quiz did not reach question ${i + 1}`).toBeVisible();
    const id = await quiz.getAttribute('data-qid');
    const q = PLACEMENT.find(x => x.id === id);
    expect(q, `Unknown placement question id ${id}`).toBeTruthy();
    const pick = i < correct ? q!.answer : (q!.answer + 1) % q!.options.length;
    if (keyboard) await page.keyboard.press(String(pick + 1));
    else await quiz.locator('button.option').nth(pick).click();
    await expect(quiz.locator('.pq-feedback')).toContainText(i < correct ? 'Correct.' : 'Not quite.');
    await expect(quiz.locator('button.option.right'), 'The right option should be highlighted after answering').toHaveCount(1);
    const last = i + 1 >= QUIZ_LENGTH;
    if (keyboard) await page.keyboard.press('Enter');
    else await page.getByRole('button', { name: last ? 'See my result' : 'Next question' }).click();
  }
}

async function wizardToPlacement(page: Page, name = 'E2E Tester') {
  await go(page, '/start/');
  await expect(page.getByRole('heading', { name: 'Welcome to Korkai' })).toBeVisible();
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await expect(next, 'Next should be disabled until a name is typed').toBeDisabled();
  await page.getByLabel('What should I call you?').fill(name);
  await next.click();
  // Goal: SDE is picked by default; add a company and an extra subject.
  await expect(page.getByRole('heading', { name: 'What are you preparing for?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Software engineer', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const focus = page.getByRole('group', { name: 'Software engineer focus' });
  await expect(focus, 'Software engineer should offer a focus').toBeVisible();
  await focus.getByRole('button', { name: 'Backend', exact: true }).click();
  await expect(focus.getByRole('button', { name: 'Backend', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Amazon', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Amazon', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await next.click();
  // Timeline
  await expect(page.getByRole('heading', { name: 'When is your interview?' })).toBeVisible();
  await page.getByLabel('Interview or test date').fill(day(45));
  await setRange(page, 'input[type=range]', 3);
  await expect(page.getByText(/Hours a day you can study:\s*3/)).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Quick placement quiz' })).toBeVisible();
}

test.describe('Setup wizard', () => {
  test('ONB-01 full setup with a perfect placement score puts the learner at Advanced and shows the plan on the dashboard', async ({ page }) => {
    await wizardToPlacement(page);
    await takePlacement(page, QUIZ_LENGTH);
    await expect(page.getByRole('heading', { name: `You got ${QUIZ_LENGTH} of ${QUIZ_LENGTH} right` })).toBeVisible();
    await expect(page.getByText('Score 100 out of 100')).toBeVisible();
    await expect(page.getByText(/That puts you at\s*Advanced/), 'Perfect score should place the learner at Advanced').toBeVisible();
    await expect(page.getByText('Going well'), 'A perfect run should list strengths').toBeVisible();
    await expect(page.getByText(/Your path starts at step 10/)).toBeVisible();
    await page.getByRole('button', { name: 'See my plan' }).click();
    await expect(page.getByRole('heading', { name: /Your plan is ready, E2E/ })).toBeVisible();
    await expect(page.locator('.kpi', { hasText: 'Days left' }).locator('.big-number')).toHaveText('45');
    await page.getByRole('button', { name: 'Start learning' }).click();

    await expect(page, 'Start learning should open the dashboard').toHaveURL(at('/'));
    await expect(page.getByRole('heading', { level: 1, name: /, E2E/ }), 'Dashboard greeting should use the first name').toBeVisible();
    await expect(page.getByText(/45 days to your interview/)).toBeVisible();
    await expect(page.getByRole('heading', { name: "Today's plan" })).toBeVisible();
    await expect(page.locator('.card', { hasText: "Today's plan" }).locator('a.article-card').first(), "Today's plan has no items").toBeVisible();
    await expect(page.locator('.card', { hasText: 'You are here' })).toContainText('Step 10 of');
    await expect(page.locator('.stat-pill[title="Points"]'), 'Placement quiz should give 20 points').toContainText('20');
    const s = await readState(page);
    expect(s.profile.extraModules, 'The Backend focus should add the backend course').toContain('backend');
    expect(s.profile).toMatchObject({ name: 'E2E Tester', roles: ['sde'], companies: ['amazon'], level: 'advanced', placementScore: 100, dailyHours: 3, interviewDate: day(45), onboarded: true });
    expect(s.profile.handle, 'A public handle should be made up during setup').toMatch(/^[a-z0-9-]{3,24}$/);
    expect(s.done.placement).toMatchObject({ score: 100, of: 100 });
  });

  test('ONB-02 a weak placement score starts at Beginner, a middling one at Intermediate', async ({ page }) => {
    await wizardToPlacement(page);
    await takePlacement(page, 2);
    await expect(page.getByText(/That puts you at\s*Beginner/)).toBeVisible();
    await expect(page.getByText(/Your path starts at step 1:/)).toBeVisible();
    await expect(page.getByText('Worth a closer look'), 'A weak run should list topics to work on').toBeVisible();
    await page.getByRole('button', { name: 'Retake quiz' }).click();
    // The retake is answered from the keyboard (1-4, then Enter).
    await takePlacement(page, 7, { keyboard: true });
    await expect(page.getByRole('heading', { name: `You got 7 of ${QUIZ_LENGTH} right` })).toBeVisible();
    await expect(page.getByText(/That puts you at\s*Intermediate/), 'The first 7 right (one medium, then six hard) should be Intermediate').toBeVisible();
    await expect(page.getByText(/Your path starts at step 4/)).toBeVisible();
    // The learner can override the level.
    await page.getByRole('button', { name: 'Advanced', exact: true }).click();
    await expect(page.getByText(/Your path starts at step 10/)).toBeVisible();
  });

  test('ONB-03 skipping the placement quiz starts at Beginner', async ({ page }) => {
    await wizardToPlacement(page);
    await page.getByRole('button', { name: 'Skip and start from the beginning' }).click();
    await expect(page.getByRole('heading', { name: /Your plan is ready/ })).toBeVisible();
    await page.getByRole('button', { name: 'Start learning' }).click();
    await expect(page.locator('.card', { hasText: 'You are here' })).toContainText('Step 1 of');
    const s = await readState(page);
    expect(s.profile.level).toBe('beginner');
    expect(s.done.placement, 'Skipping must not record a placement score').toBeUndefined();
  });

  test('ONB-06 the placement quiz adapts to answers and explains each one', async ({ page }) => {
    await wizardToPlacement(page);
    const quiz = page.locator('.quiz.placement');
    await expect(page.getByText(`Question 1 of ${QUIZ_LENGTH}`, { exact: true })).toBeVisible();
    await expect(quiz.locator('.pq-tier'), 'The quiz should start on a medium question').toHaveText('Core');
    // A wrong answer: feedback names the right option and highlights it, and the next question is easier.
    const firstId = await quiz.getAttribute('data-qid');
    const first = PLACEMENT.find(x => x.id === firstId)!;
    const wrong = (first.answer + 1) % first.options.length;
    await quiz.locator('button.option').nth(wrong).click();
    await expect(quiz.locator('button.option').nth(wrong)).toHaveAttribute('aria-pressed', 'true');
    await expect(quiz.locator('button.option').nth(first.answer)).toHaveClass(/\bright\b/);
    await expect(quiz.locator('.pq-feedback')).toContainText('Not quite.');
    await expect(quiz.locator('.pq-feedback')).toContainText(first.why);
    await page.getByRole('button', { name: 'Next question' }).click();
    await expect(page.getByText(`Question 2 of ${QUIZ_LENGTH}`, { exact: true })).toBeVisible();
    await expect(quiz.locator('.pq-tier'), 'A wrong answer should lead to an easier question').toHaveText('Warm-up');
    // "Not sure" counts as wrong and shows the answer.
    await page.getByRole('button', { name: 'Not sure, show me' }).click();
    await expect(quiz.locator('.pq-feedback')).toContainText('No problem.');
    await expect(quiz.locator('button.option.right')).toHaveCount(1);
    await page.getByRole('button', { name: 'Next question' }).click();
    // A right answer leads to a harder question.
    await expect(page.getByText(`Question 3 of ${QUIZ_LENGTH}`, { exact: true })).toBeVisible();
    await expect(quiz.locator('.pq-tier')).toHaveText('Warm-up');
    const thirdId = await quiz.getAttribute('data-qid');
    const third = PLACEMENT.find(x => x.id === thirdId)!;
    await quiz.locator('button.option').nth(third.answer).click();
    await expect(quiz.locator('.pq-feedback')).toContainText('Correct.');
    await page.getByRole('button', { name: 'Next question' }).click();
    await expect(quiz.locator('.pq-tier'), 'A right answer should lead to a harder question').toHaveText('Core');
  });

  test('ONB-04 Back keeps what was entered', async ({ page }) => {
    await wizardToPlacement(page, 'Backtrack');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByLabel('Interview or test date')).toHaveValue(day(45));
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Amazon', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByLabel('What should I call you?')).toHaveValue('Backtrack');
  });

  test('ONB-05 running setup again (direct load of /start/) starts from the saved profile', async ({ page }) => {
    // Settings links to /start/ ("Run the setup again"). The wizard should show what the learner chose before.
    await seed(page, onboardedState({ name: 'Returning Learner', companies: ['google'], interviewDate: day(20) }));
    await go(page, '/start/');
    await expect(page.getByLabel('What should I call you?'), 'Wizard opened on a direct load ignores the saved name (fields read before the saved state loads)').toHaveValue('Returning Learner');
  });
});

test.describe('Dashboard and planner', () => {
  test('PLAN-01 planner shows today with items and reacts to the date and hours', async ({ page }) => {
    await seed(page, onboardedState({ interviewDate: day(30), dailyHours: 2 }));
    await go(page, '/planner/');
    await expect(page.getByRole('heading', { level: 1, name: 'Planner' })).toBeVisible();
    const today = page.locator('.day.today');
    await expect(today, 'No "Today" block in the plan').toBeVisible();
    await expect(today.locator('.day-head')).toContainText('Today');
    await expect(today.locator('.item-row').first()).toBeVisible();
    const kpi = page.locator('.kpi', { hasText: 'Work left' });
    await expect(kpi).toContainText('30 study days left');
    await page.getByLabel('Interview date').fill(day(10));
    await expect(kpi, 'Changing the interview date did not update the days left').toContainText('10 study days left');
    await setRange(page, 'input[type=range]', 6);
    await expect(page.getByText(/Hours a day:\s*6/)).toBeVisible();
    const s = await readState(page);
    expect(s.profile.interviewDate).toBe(day(10));
    expect(s.profile.dailyHours).toBe(6);
  });

  test('PLAN-02 ticking a problem in the plan marks it done and gives points', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/planner/');
    // The first days of a beginner plan can be reading only, so take the first problem anywhere in the plan.
    const first = page.locator('.day input[type=checkbox]').first();
    await expect(first, 'The plan has no problem to tick').toBeVisible();
    // A ticked item leaves the plan (the rest moves up), so click it once by its own label.
    const label = (await first.getAttribute('aria-label'))!;
    await page.getByLabel(label, { exact: true }).click();
    await expect(page.getByText(/\+\d+ points/).first(), 'No points toast after ticking a plan item').toBeVisible();
    const s = await readState(page);
    expect(Object.keys(s.done).some(k => k.startsWith('p:')), 'Ticked item not saved').toBe(true);
  });

  test('PLAN-03 behind schedule: the plan says so and "Reset my pace from today" re-plans', async ({ page }) => {
    // Plan started 29 days ago with little work, interview tomorrow: far behind the even pace.
    await seed(page, onboardedState({ interviewDate: day(1), planStart: { day: day(-29), minutes: 600 } }));
    await go(page, '/planner/');
    await expect(page.getByText("You're a little behind."), 'Behind-schedule notice missing').toBeVisible();
    await page.getByRole('button', { name: 'Reset my pace from today' }).click();
    await expect(page.getByText("You're a little behind."), 'Re-planning did not clear the behind notice').toHaveCount(0);
    expect((await readState(page)).profile.planStart.day).toBe(day(0));
    await go(page, '/');
    await expect(page.getByText(/a little behind/)).toHaveCount(0);
  });

  test('PLAN-04 dashboard shows the behind notice too', async ({ page }) => {
    await seed(page, onboardedState({ interviewDate: day(1), planStart: { day: day(-29), minutes: 600 } }));
    await go(page, '/');
    await expect(page.getByText(/You.re a little behind/)).toBeVisible();
  });

  test('PLAN-05 no interview date: planner shows the next 14 days', async ({ page }) => {
    await seed(page, onboardedState({ interviewDate: null, planStart: null }));
    await go(page, '/planner/');
    await expect(page.getByText('No date set')).toBeVisible();
    await expect(page.getByText(/Showing the next 14 days/)).toBeVisible();
  });
});

test.describe('Progress, streaks and badges', () => {
  test('PROG-01 points, streak, heatmap and badges reflect saved work', async ({ page }) => {
    const at = new Date().toISOString();
    await seed(page, onboardedState({}, { 'a:two-pointers': { at }, 'p:two-sum': { at } }, { [day(0)]: 1, [day(-1)]: 2, [day(-2)]: 1 }));
    await go(page, '/progress/');
    await expect(page.locator('.kpi', { hasText: 'Points' }).locator('.big-number'), 'Article (10) + Easy problem (10) should be 20 points').toHaveText('20');
    await expect(page.locator('.kpi', { hasText: 'Streak' }).locator('.big-number'), '3 days in a row should be a 3-day streak').toHaveText('3');
    await expect(page.getByRole('img', { name: /3 active days/ }), 'Heatmap should count 3 active days').toBeVisible();
    await expect(page.locator('.badge-card.earned', { hasText: 'First step' })).toBeVisible();
    await expect(page.locator('.badge-card.earned', { hasText: 'Warming up' }), '3-day streak badge not earned').toBeVisible();
    await expect(page.locator('.badge-card.earned', { hasText: 'On fire' })).toHaveCount(0);
    await expect(page.locator('.stat-pill[title="Day streak"]')).toContainText('3');
  });

  test('PROG-02 first finished item unlocks the "First step" badge with a toast', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/learn/dsa/how-to-think-like-a-programmer/');
    await page.getByRole('button', { name: 'Mark as read' }).click();
    await expect(page.getByText('Badge earned: First step'), 'No badge toast for the first finished item').toBeVisible();
    await go(page, '/progress/');
    await expect(page.locator('.badge-card.earned', { hasText: 'First step' })).toBeVisible();
    await expect(page.locator('.kpi', { hasText: 'Streak' }).locator('.big-number')).toHaveText('1');
  });
});

test.describe('Settings (this browser)', () => {
  test('SET-01 profile name, goals and level save to this browser', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/settings/');
    await page.getByLabel('Name', { exact: true }).fill('Renamed Tester');
    await page.locator('section', { has: page.getByRole('heading', { name: 'Goal', exact: true }) }).getByRole('button', { name: 'Google', exact: true }).click();
    await page.locator('section', { has: page.getByRole('heading', { name: 'Goal', exact: true }) }).getByRole('button', { name: 'Intermediate', exact: true }).click();
    await page.reload();
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Renamed Tester');
    const s = await readState(page);
    expect(s.profile.name).toBe('Renamed Tester');
    expect(s.profile.companies).toContain('google');
    expect(s.profile.level).toBe('intermediate');
  });

  test('SET-02 profile name field shows the saved handle on a direct load', async ({ page }) => {
    await seed(page, onboardedState({ handle: 'e2e-handle-check' }));
    await go(page, '/settings/');
    await expect(page.getByLabel(/Profile name \(for your public link\)/), 'Handle box is empty on a direct load of Settings (its value is read before the saved state loads)').toHaveValue('e2e-handle-check');
  });

  test('SET-03 handle is cleaned and too-short handles are refused', async ({ page }) => {
    await seed(page, onboardedState({ handle: 'old-handle' }));
    await go(page, '/settings/');
    const box = page.getByLabel(/Profile name \(for your public link\)/);
    await box.fill('ab');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Use at least 3 letters or numbers.')).toBeVisible();
    await box.fill('My Cool Handle!!');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    await expect(box).toHaveValue('my-cool-handle');
    expect((await readState(page)).profile.handle).toBe('my-cool-handle');
  });

  test('SET-04 theme choice in Settings persists after reload', async ({ page }) => {
    await go(page, '/settings/');
    const look = page.locator('section', { has: page.getByRole('heading', { name: 'Look', exact: true }) });
    await look.getByRole('button', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(look.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('SET-05 reminders section explains that an account is needed', async ({ page }) => {
    await go(page, '/settings/');
    const rem = page.locator('section', { has: page.getByRole('heading', { name: 'Reminders' }) });
    await expect(rem, 'Reminders section missing').toBeVisible();
    await expect(rem.getByText(/Sign in.*to get a nudge/)).toBeVisible();
  });

  test('SET-06 download, import and delete progress', async ({ page }) => {
    acceptDialogs(page);
    const at = new Date().toISOString();
    await seed(page, onboardedState({ name: 'Exporter' }, { 'a:two-pointers': { at } }, { [day(0)]: 1 }));
    await go(page, '/settings/');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download my progress' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^korkai-progress-\d{4}-\d{2}-\d{2}\.json$/);
    const file = await download.path();
    const fs = await import('node:fs');
    const exported = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(exported, 'Export is not a Korkai state file').toMatchObject({ v: 1, profile: { name: 'Exporter' } });
    expect(exported.done['a:two-pointers']).toBeTruthy();

    await page.getByRole('button', { name: 'Delete all progress' }).click();
    await expect(page.getByText('Progress cleared')).toBeVisible();
    expect(Object.keys((await readState(page)).done)).toHaveLength(0);

    await page.locator('input[type=file]').setInputFiles({ name: 'progress.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported)) });
    await expect(page.getByText('Progress imported')).toBeVisible();
    expect((await readState(page)).done['a:two-pointers'], 'Import did not bring the progress back').toBeTruthy();

    await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await expect(page.getByText('That file is not a Korkai export')).toBeVisible();
  });
});
