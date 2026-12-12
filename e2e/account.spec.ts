// Accounts: sign-up, sign-in, sign-out, sync, profile settings, leaderboard, public profiles,
// admin refusal and row level security. Uses the two test accounts (A and B), which are
// deleted in global-teardown. Skipped when sign-up would send email or the tables are missing.
import type { Browser, Page } from '@playwright/test';
import {
  test, expect, go, at, seed, onboardedState, readState, day, uiSignIn, waitForSync, watchErrors, assertNoPageErrors,
  testUser, signInApi, anonClient, cloudProfile, cloudProgressKeys, skipWithoutAccounts, accountGate, BASE_URL, created,
} from './helpers';
import { handles, setupB, signedIn, NAME_A, NAME_B, KEY_A, KEY_B } from './accounts';

async function newPage(browser: Browser) {
  const context = await browser.newContext({ baseURL: BASE_URL, reducedMotion: 'reduce' });
  const page = await context.newPage();
  return { context, page, watch: watchErrors(page) };
}

async function openSettings(page: Page) {
  await go(page, '/settings/');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
}

test.describe('Sign-in page (no account needed)', () => {
  test('AUTH-05 forgot-password screen opens and goes back', async ({ page }) => {
    await go(page, '/signin/');
    await page.getByRole('button', { name: 'Forgot your password?' }).click();
    await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel(/^Password/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Email me a reset link' }), 'Reset button should wait for an email').toBeDisabled();
    await page.getByLabel('Email').fill('someone@example.com');
    await expect(page.getByRole('button', { name: 'Email me a reset link' })).toBeEnabled();
    // Not submitted: that would send a real email.
    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('AUTH-06 Google and GitHub buttons are disabled and say "Coming soon"', async ({ page }) => {
    await go(page, '/signin/');
    for (const p of ['Google', 'GitHub']) {
      const b = page.getByRole('button', { name: new RegExp(`Continue with ${p}`) });
      await expect(b).toBeVisible();
      await expect(b, `${p} sign-in should be disabled for now`).toBeDisabled();
      await expect(b).toContainText('Coming soon');
    }
  });

  test('AUTH-10 a reset link that expired shows a clear message', async ({ page }) => {
    await go(page, '/signin/?reset=1');
    await expect(page.getByRole('heading', { name: 'New password' })).toBeVisible();
    await expect(page.getByText(/This reset link has expired or was already used/)).toBeVisible();
    await page.getByRole('button', { name: 'Send a new one' }).click();
    await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible();
  });
});

test.describe('Accounts', () => {
  test.describe.configure({ mode: 'serial' });
  const H = () => handles();

  test.beforeAll(async () => {
    const g = await accountGate();
    if (!g.ok) return;
    await setupB();
  });
  test.beforeEach(async () => { await skipWithoutAccounts(); });

  test('AUTH-01 create an account; progress made before signing up moves to the account', async ({ page }) => {
    const A = testUser('a');
    const at0 = new Date().toISOString();
    await seed(page, onboardedState({ name: NAME_A, handle: H().a }, { [KEY_A]: { at: at0 } }, { [day(0)]: 1 }));
    await go(page, '/signin/');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible();
    await page.getByLabel('Email').fill(A.email);
    await page.getByLabel(/^Password/).fill(A.password);
    const existed = !!(await signInApi(A));
    await page.locator('form').getByRole('button', { name: 'Create account' }).click();
    if (existed) {
      // A retry of this test: the account was made on the first attempt. Sign in instead.
      test.info().annotations.push({ type: 'note', description: 'Account A already existed (retry); signed in instead of signing up.' });
      await expect(page.getByText(/already an account with this email/)).toBeVisible();
      await page.getByRole('button', { name: 'Sign in', exact: true }).first().click();
      await page.getByLabel('Email').fill(A.email);
      await page.getByLabel(/^Password/).fill(A.password);
      await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click();
    }
    await expect(page.getByText(`You're signed in as ${A.email}`), 'Sign-up did not sign the new account in (is email confirmation on?)').toBeVisible({ timeout: 20_000 });
    const a = await signedIn('a');
    if (!existed) created(`account ${A.email} ${a.id}`);
    await waitForSync(page);
    await expect.poll(() => cloudProgressKeys(a), { message: 'Progress made before signing up was not saved to the new account', timeout: 20_000 }).toContain(KEY_A);
    const row = await cloudProfile(a);
    expect(row, 'No profile row for the new account (sign-up trigger missing?)').toBeTruthy();
    expect(row).toMatchObject({ onboarded: true, display_name: NAME_A, handle: H().a, is_public: true });
    expect(row.points, 'The database did not count 10 points from the saved progress').toBe(10);
    await expect(page.getByRole('link', { name: 'Your account' }), 'Avatar link missing after sign-in').toBeVisible();
  });

  test('AUTH-03 wrong password shows a helpful error', async ({ page }) => {
    await go(page, '/signin/');
    await page.getByLabel('Email').fill(testUser('a').email);
    await page.getByLabel(/^Password/).fill('definitely-not-the-password');
    await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText(/email and password don.t match/), 'No clear message for a wrong password').toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/You.re signed in/)).toHaveCount(0);
  });

  test('AUTH-07 signing up with an email that already has an account says so', async ({ page }) => {
    await go(page, '/signin/');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await page.getByLabel('Email').fill(testUser('a').email);
    await page.getByLabel(/^Password/).fill('another-password-123');
    await page.locator('form').getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText(/already an account with this email/), 'Duplicate sign-up did not explain that the account exists').toBeVisible({ timeout: 15_000 });
  });

  test('AUTH-04 sign in on a new browser: account progress arrives and survives a reload', async ({ page }) => {
    await uiSignIn(page, testUser('a'));
    await waitForSync(page);
    await go(page, '/learn/testing/security-and-accessibility-testing/');
    await expect(page.locator('.badge', { hasText: /^Read$/ }), 'Article read on the first device is not marked read after signing in elsewhere').toBeVisible();
    expect((await readState(page)).done[KEY_A], 'Account progress not copied into this browser').toBeTruthy();
    expect((await readState(page)).profile.onboarded, 'Setup from the account not applied').toBe(true);
    await expect(page.locator('.stat-pill[title="Points"]')).toContainText('10');
    await page.reload();
    await expect(page.getByRole('link', { name: 'Your account' }), 'Signed out by a reload').toBeVisible();
    await expect(page.locator('.badge', { hasText: /^Read$/ })).toBeVisible();
    // Something new on this device reaches the account.
    await go(page, '/learn/dsa/binary-search/');
    await page.getByRole('button', { name: 'Mark as read' }).click();
    const a = await signedIn('a');
    await expect.poll(() => cloudProgressKeys(a), { message: 'New progress did not sync to the account', timeout: 20_000 }).toContain('a:binary-search');
    // Unmarking removes it from the account too.
    await page.getByRole('button', { name: 'Mark as unread' }).click();
    await expect.poll(() => cloudProgressKeys(a), { message: 'Unmarking did not remove the item from the account', timeout: 20_000 }).not.toContain('a:binary-search');
  });

  test('ACC-01 profile name must be unique; a free one saves to the account', async ({ page }) => {
    await uiSignIn(page, testUser('a'));
    await openSettings(page);
    const box = page.getByLabel(/Profile name \(for your public link\)/);
    await box.fill(H().b);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('That name is taken. Try another.'), "Taking B's profile name was not refused").toBeVisible();
    await box.fill(H().a2);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    const a = await signedIn('a');
    await expect.poll(async () => (await cloudProfile(a)).handle, { message: 'New profile name did not reach the account', timeout: 20_000 }).toBe(H().a2);
  });

  test('ACC-02 renaming in Settings syncs to the account', async ({ page }) => {
    await uiSignIn(page, testUser('a'));
    await openSettings(page);
    await page.getByLabel('Name', { exact: true }).fill(`${NAME_A} Renamed`);
    const a = await signedIn('a');
    await expect.poll(async () => (await cloudProfile(a)).display_name, { message: 'Name change did not sync', timeout: 20_000 }).toBe(`${NAME_A} Renamed`);
    await page.getByLabel('Name', { exact: true }).fill(NAME_A);
    await expect.poll(async () => (await cloudProfile(a)).display_name, { timeout: 20_000 }).toBe(NAME_A);
  });

  test('ACC-03 reminders section renders for a signed-in learner and push degrades gracefully', async ({ page }) => {
    await uiSignIn(page, testUser('a'));
    await openSettings(page);
    const rem = page.locator('section', { has: page.getByRole('heading', { name: 'Reminders' }) });
    await expect(rem.getByText('Phone notifications', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(rem.getByText('Email reminders', { exact: true })).toBeVisible();
    await expect(rem.getByText('Weekly summary', { exact: true })).toBeVisible();
    await expect(rem.getByLabel('Remind me at')).toBeVisible();
    const known = /On for this device|Get a notification on this phone|blocked for LearnD|cannot receive notifications|not set up on this copy|work on the live site/;
    await expect(rem.getByText(known), 'Phone notification status is stuck or unknown').toBeVisible({ timeout: 15_000 });
    const turnOn = rem.getByRole('button', { name: 'Turn on' });
    if (await turnOn.isVisible()) {
      // Headless browsers refuse the permission prompt: the page must explain it, not break.
      await turnOn.click();
      await expect(rem.getByText(known)).toBeVisible();
      await expect(rem.getByRole('button', { name: 'Asking…' })).toHaveCount(0, { timeout: 15_000 });
    }
    const a = await signedIn('a');
    const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    await expect.poll(async () => (await cloudProfile(a)).time_zone, { message: 'Reminder time zone was not saved from this device', timeout: 15_000 }).toBe(zone);
  });

  test('ACC-04 a private profile is hidden from the leaderboard and its page says "private"', async ({ page, browser }) => {
    await uiSignIn(page, testUser('a'));
    await openSettings(page);
    const pub = page.getByRole('checkbox', { name: /Show my profile publicly/ });
    await expect(pub).toBeChecked();
    await pub.uncheck();
    const a = await signedIn('a');
    await expect.poll(async () => (await cloudProfile(a)).is_public, { message: 'Private setting did not sync', timeout: 20_000 }).toBe(false);
    const handle = (await cloudProfile(a)).handle;
    const anon = anonClient();
    const lb = await anon.from('leaderboard').select('handle').eq('handle', handle);
    expect(lb.data, 'Private profile still listed in the leaderboard view').toEqual([]);
    const pp = await anon.from('public_profiles').select('handle').eq('handle', handle);
    expect(pp.data, 'Private profile still in public_profiles').toEqual([]);
    const prog = await anon.from('progress').select('item_key').eq('user_id', a.id);
    expect(prog.data, "A private learner's progress is readable by anyone").toEqual([]);

    const v = await newPage(browser);
    await go(v.page, `/u/?h=${handle}`);
    await expect(v.page.getByRole('heading', { name: 'This profile is private' }), 'Private profile page does not say it is private').toBeVisible();
    await go(v.page, '/leaderboard/');
    await expect(v.page.getByRole('table')).toBeVisible();
    await expect(v.page.getByRole('link', { name: NAME_A }), 'Private learner shown on the leaderboard page').toHaveCount(0);
    assertNoPageErrors(v.watch, test.info());
    await v.context.close();

    await go(page, '/leaderboard/');
    await expect(page.locator('.lb-me .big-number')).toHaveText('Private');
    await expect(page.getByText(/Your profile is private/)).toBeVisible();
    // Back to public for the next tests.
    await openSettings(page);
    await page.getByRole('checkbox', { name: /Show my profile publicly/ }).check();
    await expect.poll(async () => (await cloudProfile(a)).is_public, { timeout: 20_000 }).toBe(true);
  });

  test('ACC-05 leaderboard lists public learners with points; my row is highlighted', async ({ page }) => {
    await uiSignIn(page, testUser('a'));
    await go(page, '/leaderboard/');
    const table = page.getByRole('table');
    await expect(table, 'Leaderboard table did not load').toBeVisible();
    const rowB = table.getByRole('row').filter({ hasText: `@${H().b}` });
    await expect(rowB, 'Public learner B is not on the leaderboard').toBeVisible();
    await expect(rowB).toContainText(NAME_B);
    await expect(rowB.getByRole('cell').nth(2)).toHaveText('10');
    const a = await signedIn('a');
    const handle = (await cloudProfile(a)).handle;
    const rowA = table.getByRole('row').filter({ hasText: `@${handle}` });
    await expect(rowA, 'Signed-in learner A (public, 10 points) is not on the leaderboard').toBeVisible();
    await expect(rowA).toHaveClass(/\bme\b/);
    await expect(page.locator('.lb-me .big-number'), 'Own rank not shown').toHaveText(/^#\d+$/);
    await rowB.getByRole('link').first().click();
    await expect(page).toHaveURL(at(`/u/?h=${H().b}`));
  });

  test('ACC-06 public profile page shows points, streak and badges', async ({ page }) => {
    await go(page, `/u/?h=${H().b}`);
    await expect(page.getByRole('heading', { level: 1, name: NAME_B }), "B's public profile did not load").toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(`@${H().b}`)).toBeVisible();
    await expect(page.locator('.kpi', { hasText: 'Points' }).locator('.big-number')).toHaveText('10');
    await expect(page.locator('.kpi', { hasText: 'Current streak' }).locator('.big-number')).toHaveText('1');
    await expect(page.locator('.badge-card.earned', { hasText: 'First step' }), 'Earned badge not shown on the public profile').toBeVisible();
    await expect(page.getByRole('button', { name: /Share profile/ })).toBeVisible();
    await go(page, '/u/?h=no-such-learner-e2e');
    await expect(page.getByText(/couldn.t find a profile called @no-such-learner-e2e/)).toBeVisible();
  });

  test('ACC-07 admin page and admin functions refuse a normal learner', async ({ page, browser }) => {
    const v = await newPage(browser);
    await go(v.page, '/admin/');
    await expect(v.page.getByText(/Sign in.*with an admin account/), 'Signed-out visitors should be asked to sign in').toBeVisible();
    await v.context.close();

    await uiSignIn(page, testUser('a'));
    await go(page, '/admin/');
    await expect(page.getByText('Not allowed. This page is for LearnD admins.'), 'A normal learner reached the admin panel').toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('complementary', { name: 'Main' }).getByRole('link', { name: 'Admin' }), 'Admin link shown to a normal learner').toHaveCount(0);

    const a = await signedIn('a');
    const b = await signedIn('b');
    const calls: [string, Record<string, unknown>][] = [
      ['admin_stats', {}],
      ['admin_users', { q: '', lim: 5 }],
      ['admin_set_banned', { uid: b.id, flag: true }],
      ['admin_handles', { ids: [b.id] }],
    ];
    for (const [fn, args] of calls) {
      const { data, error } = await a.sb.rpc(fn, args);
      expect(error, `${fn} answered a normal learner: ${JSON.stringify(data)?.slice(0, 200)}`).not.toBeNull();
    }
    const bRow = await cloudProfile(b);
    expect(bRow.banned, 'A normal learner managed to ban another learner').toBe(false);
  });

  test('ACC-08 row level security keeps learners out of each other\'s data', async () => {
    const a = await signedIn('a');
    const b = await signedIn('b');
    const read = await a.sb.from('profiles').select('id, interview_date').eq('id', b.id);
    expect(read.data, "A can read B's private profile row").toEqual([]);
    const upd = await a.sb.from('profiles').update({ display_name: 'hacked by e2e' }).eq('id', b.id).select('id');
    expect(upd.data ?? [], "A could update B's profile").toEqual([]);
    expect((await cloudProfile(b)).display_name).toBe(NAME_B);
    await a.sb.from('profiles').update({ is_admin: true }).eq('id', a.id);
    expect((await cloudProfile(a)).is_admin, 'A learner made themselves an admin').toBe(false);
    await a.sb.from('profiles').update({ banned: true }).eq('id', a.id);
    expect((await cloudProfile(a)).banned, 'A learner could change their own banned flag').toBe(false);
    const ins = await a.sb.from('progress').insert({ user_id: b.id, item_key: 'a:e2e-rls-check', done_at: new Date().toISOString() });
    expect(ins.error, "A could write progress into B's account").not.toBeNull();
    const before = (await cloudProgressKeys(b)).length;
    await a.sb.from('progress').delete().eq('user_id', b.id);
    expect((await cloudProgressKeys(b)).length, "A could delete B's progress").toBe(before);
    const anon = anonClient();
    const all = await anon.from('profiles').select('id').limit(5);
    expect(all.data ?? [], 'Anyone can list profile rows').toEqual([]);
  });

  test('AUTH-02 sign out from Settings', async ({ page }) => {
    await uiSignIn(page, testUser('a'));
    await openSettings(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByText(/Not signed in/), 'Settings still shows the account after signing out').toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in to sync' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Your account' })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText(/Not signed in/), 'Signed in again after a reload').toBeVisible();
  });

  test('AUTH-09 on a shared browser, signing out of A and into B does not copy A\'s progress into B', async ({ page }) => {
    await uiSignIn(page, testUser('a'));
    await waitForSync(page);
    await openSettings(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByText(/Not signed in/)).toBeVisible();
    await uiSignIn(page, testUser('b'));
    await waitForSync(page).catch(() => {});
    const b = await signedIn('b');
    await page.waitForTimeout(3000); // let the debounced save run
    const keys = await cloudProgressKeys(b);
    const row = await cloudProfile(b);
    expect(keys, "A's progress was saved into B's account after switching accounts in one browser").not.toContain(KEY_A);
    expect(row.display_name, "A's name was written over B's profile after switching accounts").toBe(NAME_B);
    expect(keys).toContain(KEY_B);
  });
});
