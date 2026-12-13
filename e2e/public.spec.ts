// Public pages that need no account: landing, navigation, 404, search, company guides,
// and a check that no page throws or fails to hydrate.
import { test, expect, go, at, seed, onboardedState, readState } from './helpers';

// The side menu has five sections; each section's pages show under it once it is open.
const NAV: { section: string; label: string; path: string; h1: RegExp }[] = [
  { section: 'Learn', label: 'Courses', path: '/learn/', h1: /^Courses$/ },
  { section: 'Learn', label: 'Paths', path: '/paths/', h1: /^Paths$/ },
  { section: 'Learn', label: 'DSA path', path: '/learn/dsa/', h1: /Data structures and algorithms/ },
  { section: 'Learn', label: 'Videos', path: '/resources/', h1: /^Free resources$/ },
  { section: 'Practice', label: 'Problems', path: '/practice/', h1: /^Practice$/ },
  { section: 'Practice', label: 'Python', path: '/code/', h1: /^Python$/ },
  { section: 'Practice', label: 'Mock interview', path: '/mock/', h1: /Mock interview/ },
  { section: 'Companies', label: 'Company guides', path: '/companies/', h1: /Company guides/ },
  { section: 'Companies', label: 'Resume', path: '/resume/', h1: /Resume builder/ },
  { section: 'Today', label: 'Planner', path: '/planner/', h1: /^Planner$/ },
  { section: 'Me', label: 'Progress', path: '/progress/', h1: /^Progress$/ },
  { section: 'Me', label: 'Leaderboard', path: '/leaderboard/', h1: /^Leaderboard$/ },
  { section: 'Me', label: 'Settings', path: '/settings/', h1: /^Settings$/ },
  { section: 'Today', label: 'Home', path: '/', h1: /Prepare for your interview/ },
];

test.describe('Landing and navigation', () => {
  test('PUB-01 landing page shows the pitch and the two calls to action @mobile', async ({ page }) => {
    const res = await go(page, '/');
    expect(res?.status(), 'Home page should answer HTTP 200').toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: /Prepare for your interview/ }), 'Landing headline missing').toBeVisible();
    await expect(page.getByRole('link', { name: /Get started, it takes 3 minutes/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Browse / })).toBeVisible();
    await expect(page).toHaveTitle(/LearnD/);
    await page.getByRole('link', { name: /Get started, it takes 3 minutes/ }).click();
    await expect(page, 'Get started should open the setup wizard').toHaveURL(at('/start/'));
    await expect(page.getByRole('heading', { name: 'Welcome to LearnD' })).toBeVisible();
  });

  test('PUB-02 landing page visualizer steps forward and back', async ({ page }) => {
    await go(page, '/');
    const viz = page.getByRole('figure', { name: /^Visualizer:/ }).first();
    await expect(viz, 'The "Try a visualizer" demo is missing on the landing page').toBeVisible();
    const note = viz.locator('.viz-note');
    const first = await note.innerText();
    await viz.getByRole('button', { name: 'Next step' }).click();
    await expect(note, 'Next did not change the visualizer caption').not.toHaveText(first);
    await viz.getByRole('button', { name: 'Previous step' }).click();
    await expect(note).toHaveText(first);
  });

  for (const n of NAV) {
    test(`PUB-03 menu "${n.section}" then "${n.label}" opens ${n.path}`, async ({ page }) => {
      await go(page, n.section === 'Learn' ? '/practice/' : '/learn/');
      const nav = page.getByRole('complementary', { name: 'Main' }).getByRole('navigation');
      await nav.getByRole('link', { name: n.section, exact: true }).click();
      await nav.getByRole('link', { name: n.label, exact: true }).click();
      await expect(page, `Menu "${n.label}" went to the wrong address`).toHaveURL(at(n.path));
      await expect(page.getByRole('heading', { level: 1, name: n.h1 }).first(), `${n.path} has no matching page heading`).toBeVisible();
      await expect(nav.getByRole('link', { name: n.label, exact: true }), 'The current page is not highlighted in the menu').toHaveAttribute('aria-current', 'page');
    });
  }

  test('PUB-03b top bar search opens search, and Ctrl K does too', async ({ page }) => {
    await go(page, '/learn/');
    await page.getByRole('banner').getByRole('link', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(at('/search/'));
    await expect(page.getByRole('heading', { level: 1, name: /^Search$/ })).toBeVisible();
    await go(page, '/practice/');
    await page.getByRole('heading', { level: 1 }).first().click();
    await page.keyboard.press('Control+k');
    await expect(page, 'Ctrl K did not open search').toHaveURL(at('/search/'));
  });

  test('PUB-04 unknown address shows the 404 page with a way home', async ({ page }) => {
    const res = await go(page, '/this-page-does-not-exist-e2e/');
    expect(res?.status(), 'Unknown pages should answer HTTP 404').toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Go home' }).click();
    await expect(page).toHaveURL(at('/'));
  });

  test('PUB-05 theme starts light, switches to dark and stays after reload', async ({ page }) => {
    await go(page, '/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html'), 'Dark theme was not kept after a reload').toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('PUB-06 sign-in link in the top bar for visitors', async ({ page }) => {
    await go(page, '/');
    const cta = page.getByRole('link', { name: 'Sign in to sync' });
    await expect(cta, 'The top bar should offer "Sign in to sync" (Supabase is configured on the live site)').toBeVisible();
    await cta.click();
    await expect(page).toHaveURL(at('/signin/'));
  });
});

test.describe('Search', () => {
  test('SRCH-01 query in the address returns grouped results and links work', async ({ page }) => {
    await go(page, '/search/?q=binary%20search');
    const box = page.getByRole('searchbox', { name: 'Search articles and companies' });
    await expect(box, 'The ?q= value was not put into the search box').toHaveValue('binary search');
    await expect(page.getByRole('heading', { name: /Data structures and algorithms/ })).toBeVisible();
    const hit = page.getByRole('option', { name: /Binary search, and binary search on the answer/ });
    await expect(hit, 'Search for "binary search" did not list the Binary search article').toBeVisible();
    await hit.click();
    await expect(page).toHaveURL(at('/learn/dsa/binary-search/'));
    await expect(page.getByRole('heading', { level: 1, name: /Binary search/ })).toBeVisible();
  });

  test('SRCH-02 typing, keyboard selection and Enter open a result', async ({ page }) => {
    await go(page, '/search/');
    const box = page.getByRole('searchbox', { name: 'Search articles and companies' });
    await box.fill('indexes');
    await expect(page.getByRole('heading', { name: /Databases and SQL/ }), 'No DBMS results for "indexes"').toBeVisible();
    await box.press('Enter');
    await expect(page, 'Enter should open the first result').toHaveURL(/\/learn\/[a-z-]+\/[a-z0-9-]+\/$/);
  });

  test('SRCH-03 company results link to the company guide', async ({ page }) => {
    await go(page, '/search/?q=amazon');
    const group = page.locator('.search-group').filter({ has: page.getByRole('heading', { name: /^Companies/ }) });
    await expect(group, 'No Companies group for "amazon"').toBeVisible();
    await group.getByRole('option', { name: /^Amazon/ }).first().click();
    await expect(page).toHaveURL(at('/companies/amazon/'));
  });

  test('SRCH-04 nonsense query shows the empty message', async ({ page }) => {
    await go(page, '/search/?q=zzqxv-no-such-thing');
    await expect(page.getByText(/Nothing matches/)).toBeVisible();
  });
});

test.describe('Company guides', () => {
  test('COMP-01 list filters by name and opens a guide', async ({ page }) => {
    await go(page, '/companies/');
    await expect(page.getByRole('heading', { level: 1, name: /Company guides/ })).toBeVisible();
    await page.getByPlaceholder('Search companies or roles').fill('flipkart');
    await expect(page.locator('.company-name', { hasText: /^Flipkart$/ })).toBeVisible();
    await expect(page.locator('.company-name', { hasText: /^Zoho$/ }), 'Filter left unrelated companies visible').toHaveCount(0);
    await page.getByPlaceholder('Search companies or roles').fill('');
    await page.locator('a.company-card').filter({ has: page.locator('.company-name', { hasText: /^Amazon$/ }) }).click();
    await expect(page).toHaveURL(at('/companies/amazon/'));
    await expect(page.getByRole('heading', { level: 1, name: 'Amazon' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Interview experiences' })).toBeVisible();
  });

  test('COMP-02 "Add to my targets" marks the company and lists it first', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/companies/amazon/');
    await page.getByRole('button', { name: '+ Add to my targets' }).click();
    await expect(page.getByRole('button', { name: '✓ Target company' }), 'Toggle did not switch to "Target company"').toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Added to your target companies')).toBeVisible();
    expect((await readState(page)).profile.companies, 'Amazon not saved as a target company').toContain('amazon');
    await go(page, '/companies/');
    const mine = page.locator('section').filter({ hasText: 'Your target companies' });
    await expect(mine.locator('.company-name', { hasText: /^Amazon$/ }), 'Target companies section does not list Amazon').toBeVisible();
    await expect(mine.getByText('Target', { exact: true })).toBeVisible();
    await go(page, '/companies/amazon/');
    await page.getByRole('button', { name: '✓ Target company' }).click();
    await expect(page.getByRole('button', { name: '+ Add to my targets' })).toBeVisible();
    expect((await readState(page)).profile.companies).not.toContain('amazon');
  });

  test('COMP-03 signed-out visitors are asked to sign in to share an interview', async ({ page }) => {
    await go(page, '/companies/amazon/');
    const exp = page.locator('#experiences');
    await expect(exp.getByText(/Sign in.*to share your experience/), 'Signed-out prompt missing in Interview experiences').toBeVisible();
    await expect(exp.getByRole('button', { name: 'Share your experience' })).toHaveCount(0);
    // The list itself loads (or says it is empty) instead of spinning forever or erroring.
    await expect(exp.locator('.skeleton'), 'Interview experiences never finished loading').toHaveCount(0, { timeout: 15_000 });
    await expect(exp.getByRole('button', { name: 'Try again' }), 'Loading interview experiences failed with an error').toHaveCount(0);
  });
});

test.describe('Console health', () => {
  test.use({ failOnHydration: true });
  const PAGES = ['/', '/start/', '/learn/', '/learn/dsa/', '/learn/dsa/two-pointers/', '/learn/dbms/', '/learn/dbms/sql-basics/', '/practice/', '/planner/', '/progress/', '/search/', '/companies/', '/companies/amazon/', '/leaderboard/', '/settings/', '/signin/', '/mock/', '/resume/', '/admin/', '/u/?h=nobody-e2e', '/code/', '/code/playground/', '/code/pair-sum/'];
  for (const p of PAGES) {
    test(`CON-01 ${p} loads without uncaught or hydration errors`, async ({ page }) => {
      const res = await go(page, p);
      expect(res?.status(), `${p} should answer HTTP 200`).toBe(200);
      await expect(page.locator('.page').first()).toBeVisible();
      await page.waitForLoadState('networkidle').catch(() => {});
    });
  }
  test('CON-02 dashboard (after setup) loads without errors', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/');
    await expect(page.getByRole('heading', { name: "Today's plan" })).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
  });
});
