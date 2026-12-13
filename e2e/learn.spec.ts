// Learning flows: subject roadmap, module overview, articles (code tabs, animated diagrams,
// visualizers, mark as read, quizzes), the DSA path and the Practice page.
import type { Locator, Page } from '@playwright/test';
import { test, expect, go, at, seed, onboardedState, readState } from './helpers';
import fs from 'node:fs';
import path from 'node:path';

/** Every lesson slug of a course, read from the built content so new lessons need no test change. */
function courseLessons(id: string): string[] {
  const mod = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'modules', id, 'module.json'), 'utf8'));
  return mod.sections.flatMap((s: { articles: string[] }) => s.articles);
}

/** Answers every question of the quiz on the page by picking option A, and returns how many were right. */
async function answerQuiz(page: Page, quiz: Locator): Promise<{ score: number; of: number }> {
  const counter = quiz.getByText(/Question 1 of (\d+)/);
  await expect(counter, 'Quiz did not start at question 1').toBeVisible();
  const of = Number((await counter.innerText()).match(/of (\d+)/)![1]);
  let score = 0;
  for (let i = 0; i < of; i++) {
    await expect(quiz.getByText(`Question ${i + 1} of ${of}`)).toBeVisible();
    const a = quiz.locator('button.option').first();
    await a.click();
    await expect(quiz.locator('.explain'), 'No explanation after answering').toBeVisible();
    if ((await a.getAttribute('class'))?.includes('right')) score++;
    await quiz.getByRole('button', { name: i + 1 >= of ? 'See my score' : 'Next question' }).click();
  }
  return { score, of };
}

test.describe('Learn roadmap and modules', () => {
  test('LRN-01 courses are grouped, paths list the roles and a path shows its courses in order', async ({ page }) => {
    await go(page, '/learn/');
    await expect(page.getByRole('heading', { level: 1, name: 'Courses' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'How LearnD is organised' })).toContainText('Path');
    await expect(page.getByRole('region', { name: 'Core computer science' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Data and AI' }).getByRole('link', { name: /AI agents and LLM engineering/ })).toBeVisible();
    await page.getByRole('link', { name: /Pick a path for your role/ }).click();
    await expect(page).toHaveURL(at('/paths/'));
    await expect(page.getByRole('heading', { level: 1, name: 'Paths' })).toBeVisible();
    for (const name of ['Software engineer', 'AI engineer (agentic)', 'Forward deployed engineer', 'GTM engineer']) {
      await expect(page.getByRole('link', { name: new RegExp(name.replace(/[()]/g, '\\$&')) }).first(), `${name} path missing`).toBeVisible();
    }
    await page.getByRole('link', { name: /^Software engineer/ }).first().click();
    await expect(page).toHaveURL(at('/paths/sde/'));
    await expect(page.getByRole('heading', { level: 1, name: 'Software engineer' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Courses in order' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Free videos for this path' }).locator('.video-card').first()).toBeVisible();
    await page.getByRole('region', { name: 'Software engineer path' }).getByRole('link', { name: /Databases and SQL/ }).click();
    await expect(page).toHaveURL(at('/learn/dbms/'));
    // Old role links still work.
    await go(page, '/learn/?role=backend');
    await expect(page).toHaveURL(at('/paths/sde/'));
  });

  test('LRN-10 a course shows free videos and links, and a video plays in the page', async ({ page }) => {
    await go(page, '/learn/ai-agents/');
    const modReads = page.locator('details.module-reading').first();
    await modReads.locator('summary').click();
    await expect(modReads.getByRole('link').first()).toBeVisible();
    await page.getByRole('navigation', { name: 'In this course' }).getByRole('link', { name: /Watch and read/ }).click();
    const res = page.locator('#resources');
    await expect(res.getByRole('heading', { name: 'Videos' })).toBeVisible();
    await expect(res.locator('.video-card', { hasText: 'Andrej Karpathy' }).first()).toBeVisible();
    await expect(res.getByRole('heading', { name: 'Free courses and books' })).toBeVisible();
    await expect(res.getByRole('link', { name: /Agentic AI/ })).toHaveAttribute('href', /deeplearning\.ai/);
    await expect(res.getByRole('heading', { name: 'Blogs and docs' })).toBeVisible();
    const first = res.locator('.video-card').first();
    await first.getByRole('button', { name: /^Play / }).click();
    await expect(first.locator('iframe'), 'Pressing play should load the YouTube player').toHaveAttribute('src', /youtube-nocookie\.com\/embed\//);
    // A lesson shows its own videos under the article.
    await go(page, '/learn/ai-agents/llm-calls-for-engineers/');
    await expect(page.getByRole('region', { name: 'Watch' }).locator('.video-card')).toHaveCount(2);
    // The Videos page filters by course.
    await go(page, '/resources/');
    await expect(page.getByRole('heading', { level: 1, name: 'Free resources' })).toBeVisible();
    await page.getByRole('group', { name: 'Course' }).getByRole('button', { name: 'GTM', exact: true }).click();
    await expect(page.locator('.video-card')).toHaveCount(3);
  });

  test('LRN-02 module overview shows progress, sections and a "Start lesson 1" button', async ({ page }) => {
    await go(page, '/learn/dbms/');
    await expect(page.getByRole('heading', { level: 1, name: 'Databases and SQL' })).toBeVisible();
    await expect(page.locator('.course-progress')).toContainText(/0 of \d+ lessons done/);
    await expect(page.locator('.mod-section').first(), 'Module has no sections').toBeVisible();
    await expect(page.locator('.lesson-row.is-next'), 'The first lesson is not marked up next').toHaveCount(1);
    await page.locator('.course-progress').getByRole('link', { name: 'Start lesson 1' }).click();
    await expect(page).toHaveURL(/\/learn\/dbms\/[a-z0-9-]+\/$/);
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Databases and SQL' })).toBeVisible();
  });

  test('LRN-03 module article: animated diagram Next, Back, Reset and Play', async ({ page }) => {
    await go(page, '/learn/dbms/sql-basics/');
    await expect(page.getByRole('heading', { level: 1, name: /SQL basics/ })).toBeVisible();
    const fig = page.getByRole('figure', { name: /(Sequence|Flow) diagram/ }).first();
    await expect(fig, 'No animated diagram on the SQL basics article').toBeVisible();
    const count = fig.locator('.count');
    await expect(count).toHaveText(/^Start · \d+ steps?$/);
    const total = Number((await count.innerText()).match(/(\d+) step/)![1]);
    await fig.getByRole('button', { name: 'Next step' }).click();
    await expect(count, 'Next did not move the diagram to step 1').toHaveText(`Step 1 of ${total}`);
    if (total > 1) {
      await fig.getByRole('button', { name: 'Next step' }).click();
      await expect(count).toHaveText(`Step 2 of ${total}`);
      await fig.getByRole('button', { name: 'Previous step' }).click();
      await expect(count, 'Back did not go one step back').toHaveText(`Step 1 of ${total}`);
    }
    await fig.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(count, 'Reset did not go back to the start').toHaveText(/^Start/);
    await fig.getByRole('button', { name: 'Play' }).click();
    await expect(fig.getByRole('button', { name: 'Pause' }), 'Play did not switch to Pause').toBeVisible();
    await expect(count, 'Playing did not advance the diagram').toHaveText(/^Step \d+ of/, { timeout: 15_000 });
    // Keyboard: the figure is focusable and the arrow keys step it.
    await fig.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(count).toHaveText(/^Start/);
    await fig.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect(count).toHaveText(`Step 1 of ${total}`);
  });

  test('LRN-04 module article: mark as read gives points and counts on the overview', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/learn/dbms/sql-basics/');
    await page.getByRole('button', { name: 'Mark as read' }).click();
    await expect(page.getByText('+10 points'), 'No "+10 points" toast after marking as read').toBeVisible();
    await expect(page.locator('.badge', { hasText: /^Read$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark as unread' })).toBeVisible();
    expect((await readState(page)).done['a:dbms/sql-basics'], 'Read mark not saved').toBeTruthy();
    await go(page, '/learn/dbms/');
    await expect(page.locator('.course-progress')).toContainText(/1 of \d+ lessons done/);
    await expect(page.locator('.lesson-row.is-done'), 'The read lesson is not marked done').toHaveCount(1);
    await expect(page.locator('.stat-pill[title="Points"]')).toContainText('10');
    // Unmark again
    await go(page, '/learn/dbms/sql-basics/');
    await page.getByRole('button', { name: 'Mark as unread' }).click();
    await expect(page.getByRole('button', { name: 'Mark as read' })).toBeVisible();
    expect((await readState(page)).done['a:dbms/sql-basics']).toBeUndefined();
  });

  test('LRN-05 module article quiz: answer every question, score shown, best score kept after reload', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/learn/dbms/sql-basics/');
    const section = page.locator('#quiz');
    await section.scrollIntoViewIfNeeded();
    const { score, of } = await answerQuiz(page, section.locator('.quiz'));
    await expect(section.locator('.ring'), 'Final score ring shows the wrong score').toHaveText(`${score}/${of}`);
    await expect(section.getByText(`Best score: ${score}/${of}`)).toBeVisible();
    const s = await readState(page);
    expect(s.done['q:dbms/sql-basics'], 'Quiz result not saved').toMatchObject({ score, of });
    if (score >= Math.ceil(of * 0.6)) expect(s.done['a:dbms/sql-basics'], 'Passing the quiz should also mark the article as read').toBeTruthy();
    await page.reload();
    await expect(page.locator('#quiz').getByText(`Best score: ${score}/${of}`), 'Best score lost after reload').toBeVisible();
  });

  test('LRN-07 a subject is a course: modules, numbered lessons, practice, and a final test that keeps the best score', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/learn/ai-agents/');
    await expect(page.getByRole('heading', { level: 1, name: 'AI agents and LLM engineering' })).toBeVisible();
    await expect(page.getByText(/^Course · \d+ modules · \d+ lessons · \d+ exercises · final test · about \d+ h$/), 'Course summary line missing').toBeVisible();
    await expect(page.locator('.chapter-no', { hasText: 'Module 1' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Lesson 1: / }), 'Lessons are not numbered').toBeVisible();
    const practice = page.locator('#practice');
    await expect(practice.getByRole('link', { name: /Fit a chat into the context budget/ }), 'Course practice exercise missing').toBeVisible();
    await page.locator('#final-test').getByRole('link', { name: /Take the final test/ }).click();
    await expect(page).toHaveURL(at('/learn/ai-agents/final-test/'));
    await expect(page.getByRole('heading', { level: 1, name: /Final test: AI agents/ })).toBeVisible();
    await page.getByRole('button', { name: 'Start the final test' }).click();
    const { score, of } = await answerQuiz(page, page.locator('.quiz'));
    expect(of, 'The final test should ask 15 questions').toBe(15);
    await expect(page.locator('.final-result')).toBeVisible();
    const s = await readState(page);
    expect(s.done['q:ai-agents/final-test'], 'Final test score not saved').toMatchObject({ score, of });
    await page.reload();
    await expect(page.getByText(`Best ${score}/${of}`, { exact: false }), 'Best final test score lost after reload').toBeVisible();
  });

  test('LRN-08 reading every lesson and passing the final test completes the course and earns its badge', async ({ page }) => {
    const lessons = courseLessons('ai-agents');
    const at0 = new Date().toISOString();
    const done: Record<string, { at: string; score?: number; of?: number }> = { 'q:ai-agents/final-test': { at: at0, score: 15, of: 15 } };
    for (const l of lessons) done[`a:ai-agents/${l}`] = { at: at0 };
    await seed(page, onboardedState({ roles: ['ai-engineer'] }, done, { [at0.slice(0, 10)]: 6 }));
    await go(page, '/learn/ai-agents/');
    await expect(page.locator('.course-done'), 'Course complete banner missing').toContainText('Course complete');
    await go(page, '/progress/');
    const badge = page.locator('.badge-card', { hasText: 'AI agents course' });
    await expect(badge, 'Course badge missing on the Progress page').toBeVisible();
    await expect(badge).toHaveClass(/earned/);
    await expect(page.locator('.badge-card', { hasText: 'Course graduate' })).toHaveClass(/earned/);
  });

  test('LRN-09 roles saved before the merge move to the new roles', async ({ page }) => {
    await seed(page, onboardedState({ roles: ['backend', 'data-scientist', 'tpm'], extraModules: [] }));
    await go(page, '/paths/');
    await expect(page.getByRole('heading', { level: 1, name: 'Paths' })).toBeVisible();
    await expect.poll(async () => (await readState(page)).profile.roles, { message: 'Old roles were not moved' }).toEqual(['sde', 'ml-engineer']);
    const s = await readState(page);
    for (const m of ['backend', 'product', 'hld', 'analytics']) expect(s.profile.extraModules, `${m} should stay in the plan as a subject`).toContain(m);
    await expect(page.locator('.path-card', { hasText: 'Your path' }).first()).toContainText('Software engineer');
  });

  test('LRN-06 discussion under an article asks visitors to sign in', async ({ page }) => {
    await go(page, '/learn/dbms/sql-basics/');
    const disc = page.locator('#discussion');
    await disc.scrollIntoViewIfNeeded();
    await expect(disc.getByRole('heading', { name: /Discussion/ })).toBeVisible();
    await expect(disc.getByText(/Sign in.*to join the discussion/), 'Signed-out prompt missing under the article').toBeVisible();
    await expect(disc.getByRole('button', { name: 'Post comment' })).toHaveCount(0);
    await expect(disc.locator('.skeleton'), 'Comments never finished loading').toHaveCount(0, { timeout: 15_000 });
    await expect(disc.getByRole('button', { name: 'Try again' }), 'Loading comments failed').toHaveCount(0);
  });
});

test.describe('DSA articles', () => {
  test('DSA-01 code tabs switch language everywhere and remember the choice @mobile', async ({ page }) => {
    await go(page, '/learn/dsa/two-pointers/');
    const tabs = page.locator('.code-tabs').first().getByRole('tablist');
    await expect(tabs.getByRole('tab', { name: 'Python', exact: true })).toHaveAttribute('aria-selected', 'true');
    await tabs.getByRole('tab', { name: 'Java', exact: true }).click();
    await expect(tabs.getByRole('tab', { name: 'Java', exact: true }), 'Clicking Java did not select it').toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.code-tabs').first().locator('code')).toHaveClass(/lang-java/);
    const all = page.locator('.code-tabs');
    const n = await all.count();
    for (let i = 0; i < n; i++) await expect(all.nth(i).getByRole('tab', { name: 'Java', exact: true }), `Code box ${i + 1} did not follow the language choice`).toHaveAttribute('aria-selected', 'true');
    await page.reload();
    await expect(page.locator('.code-tabs').first().getByRole('tab', { name: 'Java', exact: true }), 'Language choice not remembered after reload').toHaveAttribute('aria-selected', 'true');
    await go(page, '/learn/dsa/binary-search/');
    await expect(page.locator('.code-tabs').first().getByRole('tab', { name: 'Java', exact: true }), 'Language choice not used on another article').toHaveAttribute('aria-selected', 'true');
  });

  test('DSA-02 visualizer: Next, Prev, Start, scrubber, Play and custom input', async ({ page }) => {
    await go(page, '/learn/dsa/two-pointers/');
    const viz = page.getByRole('figure', { name: /^Visualizer:/ }).first();
    await viz.scrollIntoViewIfNeeded();
    const note = viz.locator('.viz-note');
    const scrub = viz.getByRole('slider', { name: 'Step' });
    await expect(scrub).toHaveValue('0');
    const first = await note.innerText();
    await viz.getByRole('button', { name: 'Next step' }).click();
    await expect(scrub, 'Next did not advance the visualizer').toHaveValue('1');
    await expect(note).not.toHaveText(first);
    await viz.getByRole('button', { name: 'Next step' }).click();
    await viz.getByRole('button', { name: 'Previous step' }).click();
    await expect(scrub).toHaveValue('1');
    await viz.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(scrub).toHaveValue('0');
    await viz.getByRole('button', { name: '2×', exact: true }).click();
    await viz.getByRole('button', { name: 'Play' }).click();
    await expect(viz.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect.poll(async () => Number(await scrub.inputValue()), { message: 'Play did not advance the visualizer', timeout: 10_000 }).toBeGreaterThan(0);
    await viz.getByRole('button', { name: 'Pause' }).click();
    const input = viz.locator('.viz-input input');
    if (await input.count()) {
      await input.fill('not numbers at all ###');
      await viz.getByRole('button', { name: 'Use this' }).click();
      // Bad input must show a message (or be read sensibly) instead of crashing the page.
      await expect(viz.getByRole('alert').or(note), 'Visualizer showed nothing after bad input').toBeVisible();
      await viz.getByRole('button', { name: 'Reset', exact: true }).click();
      await expect(viz.getByRole('alert'), 'Reset did not restore the example input').toHaveCount(0);
      await expect(scrub).toHaveValue('0');
    }
  });

  test('DSA-03 DSA path expands a step and lists its articles and problems', async ({ page }) => {
    await go(page, '/learn/dsa/');
    await expect(page.getByRole('heading', { level: 1, name: 'Data structures and algorithms' })).toBeVisible();
    await expect(page.getByText('Not placed')).toBeVisible();
    const step3 = page.locator('#step-3');
    const head = step3.locator('button.step-head');
    if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
    await expect(head).toHaveAttribute('aria-expanded', 'true');
    await expect(step3.getByRole('checkbox', { name: 'Mark Two Sum as done', exact: true }), 'Step 3 does not list Two Sum').toBeVisible();
    await expect(step3.locator('a.article-card').first()).toBeVisible();
    await step3.locator('a.article-card').first().click();
    await expect(page).toHaveURL(/\/learn\/dsa\/[a-z0-9-]+\/$/);
  });

  test('DSA-04 DSA article quiz and "Practice these" ticks', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/learn/dsa/two-pointers/');
    const quiz = page.locator('#quiz .quiz');
    await quiz.scrollIntoViewIfNeeded();
    const { score, of } = await answerQuiz(page, quiz);
    await expect(page.locator('#quiz').getByText(`Best score: ${score}/${of}`)).toBeVisible();
    const practice = page.locator('section', { has: page.getByRole('heading', { name: 'Practice these' }) });
    const box = practice.getByRole('checkbox').first();
    await box.check();
    await expect(box).toBeChecked();
    await expect(page.getByText(/\+\d+ points/).first()).toBeVisible();
  });
});

test.describe('Practice', () => {
  test('PRAC-01 search, tick a problem, filter by Done', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/practice/');
    await expect(page.getByRole('heading', { level: 1, name: 'Practice' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search problems' }).fill('Two Sum');
    const box = page.getByRole('checkbox', { name: 'Mark Two Sum as done', exact: true });
    await expect(box, 'Search did not find Two Sum').toBeVisible();
    await box.check();
    await expect(page.getByText('+10 points'), 'Easy problem should give 10 points').toBeVisible();
    await expect(page.getByText(/· 1 solved/)).toBeVisible();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Mark Two Sum as done', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'To do', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Mark Two Sum as done', exact: true }), 'Solved problem still listed under To do').toHaveCount(0);
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await page.reload();
    expect((await readState(page)).done['p:two-sum'], 'Tick not saved').toBeTruthy();
  });

  test('PRAC-02 difficulty and list filters narrow the problems', async ({ page }) => {
    await go(page, '/practice/');
    const summary = page.getByText(/^\d+ problems · \d+ solved$/);
    const all = Number((await summary.innerText()).match(/^(\d+)/)![1]);
    await page.getByRole('combobox', { name: 'Difficulty' }).selectOption('Hard');
    await expect.poll(async () => Number((await summary.innerText()).match(/^(\d+)/)![1]), { message: 'Hard filter did not narrow the list' }).toBeLessThan(all);
    await expect(page.locator('.item-row .diff-Easy')).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Difficulty' }).selectOption('all');
    await page.getByRole('searchbox', { name: 'Search problems' }).fill('zzqx-no-problem');
    await expect(page.getByText('No problems match. Try clearing a filter.')).toBeVisible();
  });

  test('PRAC-03 Discuss opens the problem discussion with a sign-in prompt', async ({ page }) => {
    await go(page, '/practice/');
    await page.getByRole('searchbox', { name: 'Search problems' }).fill('Two Sum');
    const row = page.locator('.item-row').filter({ has: page.getByRole('checkbox', { name: 'Mark Two Sum as done', exact: true }) });
    await row.getByRole('button', { name: 'Discuss' }).click();
    await expect(row.getByRole('button', { name: 'Discuss' })).toHaveAttribute('aria-expanded', 'true');
    const talk = page.locator('.problem-talk');
    await expect(talk.getByRole('heading', { name: /Discuss: Two Sum/ }), 'Discussion panel did not open').toBeVisible();
    await expect(talk.getByText(/Sign in.*to join the discussion/)).toBeVisible();
    await expect(talk.locator('.skeleton'), 'Problem comments never finished loading').toHaveCount(0, { timeout: 15_000 });
  });

  test('PRAC-04 LeetCode links open LeetCode in a new tab', async ({ page }) => {
    await go(page, '/practice/');
    await page.getByRole('searchbox', { name: 'Search problems' }).fill('Two Sum');
    const row = page.locator('.item-row').filter({ has: page.getByRole('checkbox', { name: 'Mark Two Sum as done', exact: true }) });
    const lc = row.getByRole('link', { name: /LeetCode/ });
    await expect(lc).toHaveAttribute('href', /leetcode\.com\/problems\/two-sum/);
    await expect(lc).toHaveAttribute('target', '_blank');
    await expect(lc).toHaveAttribute('rel', /noopener/);
  });
});
