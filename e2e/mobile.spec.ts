// Phone-sized smoke tests (the "phone" project runs every test tagged @mobile).
import { test, expect, go, at, seed, onboardedState } from './helpers';

test.describe('Phone', () => {
  test('MOB-01 bottom tabs open the five sections and the page row switches pages @mobile', async ({ page }) => {
    await go(page, '/');
    const tabs = page.getByRole('navigation', { name: 'Quick links' });
    await expect(tabs, 'No bottom tabs on a phone-sized screen').toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Main' }), 'The side menu should be hidden on a phone').toBeHidden();
    await tabs.getByRole('link', { name: 'Learn', exact: true }).click();
    await expect(page).toHaveURL(at('/learn/'));
    await expect(page.getByRole('heading', { level: 1, name: 'Courses' })).toBeVisible();
    await expect(tabs.getByRole('link', { name: 'Learn', exact: true })).toHaveAttribute('aria-current', 'page');
    // The open section's pages sit in a row under the top bar.
    const row = page.getByRole('navigation', { name: 'Learn pages' });
    await row.getByRole('link', { name: 'Paths', exact: true }).click();
    await expect(page).toHaveURL(at('/paths/'));
    await expect(page.getByRole('heading', { level: 1, name: 'Paths' })).toBeVisible();
    await expect(row.getByRole('link', { name: 'Paths', exact: true })).toHaveAttribute('aria-current', 'page');
    await tabs.getByRole('link', { name: 'Companies', exact: true }).click();
    await expect(page).toHaveURL(at('/companies/'));
    await page.getByRole('navigation', { name: 'Companies pages' }).getByRole('link', { name: 'Resume', exact: true }).click();
    await expect(page).toHaveURL(at('/resume/'));
    await tabs.getByRole('link', { name: 'Me', exact: true }).click();
    await expect(page).toHaveURL(at('/progress/'));
  });

  test('MOB-02 an article is readable: no sideways scrolling, code and quiz fit @mobile', async ({ page }) => {
    await go(page, '/learn/dsa/two-pointers/');
    await expect(page.getByRole('heading', { level: 1, name: 'Two pointers' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `The page scrolls sideways by ${overflow}px on a phone`).toBeLessThanOrEqual(1);
    await expect(page.locator('.code-tabs').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark as read' })).toBeVisible();
  });

  test('MOB-03 module article with a diagram fits the screen @mobile', async ({ page }) => {
    await go(page, '/learn/dbms/sql-basics/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `The page scrolls sideways by ${overflow}px on a phone`).toBeLessThanOrEqual(1);
    const fig = page.getByRole('figure', { name: /(Sequence|Flow) diagram/ }).first();
    await fig.getByRole('button', { name: 'Next step' }).click();
    await expect(fig.locator('.count')).toHaveText(/^Step 1 of/);
  });

  test('MOB-04 dashboard and planner work on a phone @mobile', async ({ page }) => {
    await seed(page, onboardedState());
    await go(page, '/');
    await expect(page.getByRole('heading', { name: "Today's plan" })).toBeVisible();
    await expect(page.locator('.stat-pill[title="Points"]')).toBeVisible();
    await go(page, '/planner/');
    await expect(page.locator('.day.today')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `Planner scrolls sideways by ${overflow}px on a phone`).toBeLessThanOrEqual(1);
  });
});
