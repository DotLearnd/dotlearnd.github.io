// Python in the browser (/code/): exercises with tests, the playground, friendly errors,
// Stop and the time limit, the step-through debugger, input() and "Try it in Python".
// These load Pyodide (about 10 MB) from cdn.jsdelivr.net, so they need internet and time.
import type { Page } from '@playwright/test';
import { test, expect, go, at, seed, readState } from './helpers';

const LOAD = 90_000; // first run downloads Python

test.describe.configure({ timeout: 180_000 });

function editor(page: Page) {
  return page.getByRole('textbox', { name: 'Python code' });
}

function panel(page: Page) {
  return page.locator('.py-panel');
}

async function runAndWait(page: Page, button: 'Run' | 'Debug' | 'Check answer') {
  await page.getByRole('button', { name: button, exact: true }).click();
  // Wait for the run to finish (Run is enabled again once nothing is running).
  await expect(page.getByRole('button', { name: 'Run', exact: true }), 'Python did not finish loading and running').toBeEnabled({ timeout: LOAD });
}

const PAIR_SUM = `def pair_with_sum(nums, target):
    i, j = 0, len(nums) - 1
    while i < j:
        s = nums[i] + nums[j]
        if s == target:
            return [i, j]
        if s < target:
            i += 1
        else:
            j -= 1
    return []
`;

test.describe('Python', () => {
  test('PY-01 an exercise checks a correct answer and marks it solved', async ({ page }) => {
    await go(page, '/code/');
    await expect(page.getByRole('heading', { level: 1, name: 'Python' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Playground/ })).toBeVisible();
    await page.getByRole('link', { name: 'Pair with target sum' }).click();
    await expect(page).toHaveURL(at('/code/pair-sum/'));
    await expect(page.getByRole('heading', { level: 1, name: 'Pair with target sum' })).toBeVisible();
    await editor(page).fill(PAIR_SUM);
    await runAndWait(page, 'Check answer');
    await expect(panel(page).getByText(/^All \d+ tests passed$/), 'The correct answer did not pass every test').toBeVisible();
    await expect(panel(page).locator('.py-tests li.fail')).toHaveCount(0);
    await expect(panel(page).getByText('Solved! +10 points.')).toBeVisible();
    const s = await readState(page);
    expect(s.done['py:pair-sum'], 'Solving did not save progress').toBeTruthy();
    // Code is kept in the browser.
    await page.reload();
    await expect(editor(page)).toHaveValue(PAIR_SUM);
  });

  test('PY-02 a wrong answer shows expected and got for failing tests', async ({ page }) => {
    await go(page, '/code/window-sum/');
    await editor(page).fill('def max_window_sum(nums, k):\n    return sum(nums[:k])\n');
    await runAndWait(page, 'Check answer');
    await expect(panel(page).getByText(/visible tests passed/)).toBeVisible();
    const fail = panel(page).locator('.py-tests li.fail').first();
    await expect(fail).toContainText('Expected');
    await expect(fail).toContainText('Got');
    await expect(fail.getByText('Failed')).toBeVisible();
  });

  test('PY-03 a NameError shows a friendly message with the line number and a hint', async ({ page }) => {
    await go(page, '/code/playground/');
    await editor(page).fill('total = 1\nprint(totl)\n');
    await runAndWait(page, 'Run');
    const err = panel(page).getByRole('alert');
    await expect(err).toContainText('NameError on line 2');
    await expect(err).toContainText("name 'totl' is not defined");
    await expect(err).toContainText('Hint');
    await expect(err).toContainText(/used before it is given a value/);
    await expect(page.locator('.py-gutter .err'), 'The error line is not marked in the editor').toHaveText('2');
  });

  test('PY-04 Stop ends an endless loop', async ({ page }) => {
    await go(page, '/code/playground/');
    await editor(page).fill('while True:\n    pass\n');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /^Running…/ }), 'The program never started').toBeVisible({ timeout: LOAD });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByText('You stopped the program.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
  });

  test('PY-05 the time limit stops an endless loop', async ({ page }) => {
    await go(page, '/code/playground/');
    await editor(page).fill('n = 0\nwhile n >= 0:\n    n += 1\n');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(panel(page).getByText('Time limit reached'), 'The endless loop was not stopped by the time limit').toBeVisible({ timeout: LOAD + 20_000 });
    // Python loads again and the next run works.
    await editor(page).fill('print("again")\n');
    await runAndWait(page, 'Run');
    await expect(panel(page).locator('.py-out')).toHaveText('again');
  });

  test('PY-06 Debug steps through lines with variables', async ({ page }) => {
    await go(page, '/code/playground/');
    await editor(page).fill('a = 2\nb = a * 3\nprint(b)\n');
    await runAndWait(page, 'Debug');
    const where = panel(page).locator('.py-step-where');
    await expect(where).toContainText('Line 1: about to run');
    await panel(page).getByRole('button', { name: 'Next' }).click();
    await expect(where).toContainText('Line 2: about to run');
    await expect(panel(page).locator('.py-vars tbody')).toHaveText(/a\s*int\s*2/);
    await expect(page.locator('.py-gutter .cur'), 'The current line is not highlighted').toHaveText('2');
    await panel(page).getByRole('button', { name: 'Last step' }).click();
    await expect(where).toContainText('Finished');
    await expect(panel(page).locator('.py-out')).toHaveText('6');
    await page.getByRole('button', { name: 'Variables', exact: true }).click();
    await expect(panel(page).locator('.py-vars tbody')).toContainText('b');
    await expect(panel(page).locator('.py-vars tbody')).toContainText('6');
  });

  test('PY-07 input() reads lines from the Input box', async ({ page }) => {
    await go(page, '/code/playground/');
    await editor(page).fill('name = input("Name? ")\nprint("Hi", name)\n');
    await page.getByText('Input for input()').click();
    await page.getByRole('textbox', { name: /Program input/ }).fill('Ada');
    await runAndWait(page, 'Run');
    await expect(panel(page).locator('.py-out')).toContainText('Hi Ada');
  });

  test('PY-08 "Try it in Python" opens an article\'s code in the playground', async ({ page }) => {
    await seed(page, null, { 'korkai:lang': 'python' });
    await go(page, '/learn/dsa/two-pointers/');
    await page.getByRole('button', { name: 'Try it in Python' }).first().click();
    await expect(page).toHaveURL(at('/code/playground/'));
    await expect(page.getByText(/Code copied from the article/)).toBeVisible();
    await expect(editor(page)).toHaveValue(/def /);
  });
});
