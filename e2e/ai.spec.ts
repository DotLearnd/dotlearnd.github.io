// Mock interview and resume builder. The AI provider is FAKE: every request to
// api.anthropic.com is answered by page.route with a canned server-sent-events stream in the
// format lib/ai.ts parses. No real key is ever used and nothing leaves the test browser.
import type { Page, Request, Route } from '@playwright/test';
import { test, expect, go } from './helpers';

const FAKE_KEY = 'sk-ant-e2e-fake-key-not-real';
const ANTHROPIC = 'https://api.anthropic.com/v1/messages';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

/** A streaming Messages API reply that says `text`, split into a few deltas. */
function sse(text: string, stop = 'end_turn') {
  const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const parts = text.match(/[\s\S]{1,40}/g) || [];
  return [
    ev('message_start', { message: { id: 'msg_e2e', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 1 } } }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ev('ping', {}),
    ...parts.map(p => ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: p } })),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 42 } }),
    ev('message_stop', {}),
  ].join('');
}

interface Fake {
  calls: { body: any; headers: Record<string, string> }[];
}

/**
 * Answers Anthropic calls. `reply` picks the text from the request body (system prompt and
 * messages), or returns { status, json } for an error.
 */
async function fakeAnthropic(page: Page, reply: (body: any, n: number) => string | { status: number; json: object }): Promise<Fake> {
  const fake: Fake = { calls: [] };
  await page.route(ANTHROPIC, async (route: Route, req: Request) => {
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = req.postDataJSON();
    fake.calls.push({ body, headers: req.headers() });
    const r = reply(body, fake.calls.length);
    if (typeof r === 'string') return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache' }, body: sse(r) });
    return route.fulfill({ status: r.status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(r.json) });
  });
  return fake;
}

/** Fails the test if the fake key is ever sent anywhere other than api.anthropic.com. */
function guardKey(page: Page) {
  const leaks: string[] = [];
  page.on('request', req => {
    if (req.url().startsWith('https://api.anthropic.com/')) return;
    const blob = `${req.url()} ${JSON.stringify(req.headers())} ${req.postData() || ''}`;
    if (blob.includes(FAKE_KEY)) leaks.push(req.url());
  });
  return () => expect(leaks, `The API key was sent somewhere other than the AI provider: ${leaks.join(', ')}`).toEqual([]);
}

/**
 * Picks Anthropic and types the fake key. Works whether the provider picker is buttons, a
 * segmented control, radios or a dropdown: it looks for the control by its "Anthropic" label.
 */
async function useAnthropic(page: Page) {
  const change = page.getByRole('button', { name: 'Change AI settings' });
  if (await change.isVisible().catch(() => false)) await change.click();
  const dropdown = page.locator('select').filter({ has: page.locator('option', { hasText: /Anthropic/ }) });
  if (await dropdown.count()) {
    const value = await dropdown.first().locator('option', { hasText: /Anthropic/ }).first().getAttribute('value');
    await dropdown.first().selectOption(value ?? { label: (await dropdown.first().locator('option', { hasText: /Anthropic/ }).first().innerText()).trim() });
  } else {
    const control = page.getByRole('button', { name: /Anthropic/ })
      .or(page.getByRole('radio', { name: /Anthropic/ }))
      .or(page.getByRole('tab', { name: /Anthropic/ }))
      .or(page.getByRole('option', { name: /Anthropic/ }));
    await expect(control.first(), 'Could not find an "Anthropic" provider choice in the AI settings').toBeVisible();
    await control.first().click();
  }
  const key = page.getByLabel(/API key/i).or(page.getByPlaceholder(/sk-ant/)).first();
  await expect(key, 'No API key box in the AI settings').toBeVisible();
  await key.fill(FAKE_KEY);
}

const QUESTION_1 = 'Hi, thanks for joining. **First question:** given an array of integers, return the indices of two numbers that add up to a target. How would you approach it?';
const QUESTION_2 = 'Good. What is the time and space complexity of that approach, and what edge cases would you test?';
const FEEDBACK = [
  '## Overall',
  '7/10 · Lean yes. Clear approach with a hash map; complexity explained well.',
  '',
  '## Scores',
  '| Area | Score (1-5) | Comment |',
  '| --- | --- | --- |',
  '| Problem solving | 4 | Found the O(n) approach quickly |',
  '| Communication | 3 | Could narrate more |',
  '',
  '## Strengths',
  '- Used a hash map',
  '',
  '## What to improve',
  '- Talk through edge cases earlier',
  '',
  '## Next steps',
  '- Practise two pointers',
].join('\n');

test.describe('Mock interview (fake AI provider)', () => {
  test('AI-01 Start is disabled until a key is set; the key stays in this browser', async ({ page }) => {
    await go(page, '/mock/');
    await expect(page.getByRole('heading', { level: 1, name: 'Mock interview' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Start interview/ }), 'Start should be disabled without a key').toBeDisabled();
    await expect(page.getByText('Add your AI key above to start.')).toBeVisible();
    await useAnthropic(page);
    await expect(page.getByRole('button', { name: /Start interview/ })).toBeEnabled();
    const stored = await page.evaluate(() => Object.entries(localStorage).filter(([, v]) => v.includes('sk-ant-e2e')).map(([k]) => k));
    expect(stored.length, 'The key should be saved in this browser (localStorage)').toBeGreaterThan(0);
    expect(stored.every(k => k.startsWith('korkai:')), `Key stored under unexpected names: ${stored.join(', ')}`).toBe(true);
    await page.reload();
    await expect(page.getByRole('button', { name: /Start interview/ }), 'Key not remembered after reload').toBeEnabled();
    // Forget my key
    await useAnthropicOpen(page);
    await page.getByRole('button', { name: 'Forget my key' }).click();
    await expect(page.getByRole('button', { name: /Start interview/ })).toBeDisabled();
    expect(await page.evaluate(() => Object.values(localStorage).some(v => v.includes('sk-ant-e2e'))), 'Forget my key left the key in storage').toBe(false);
  });

  test('AI-02 full interview: question, answer, follow-up, scorecard', async ({ page }) => {
    const checkKey = guardKey(page);
    const fake = await fakeAnthropic(page, (body, n) => {
      if (/senior interview coach/.test(body.system)) return FEEDBACK;
      return n === 1 ? QUESTION_1 : QUESTION_2;
    });
    await go(page, '/mock/');
    await useAnthropic(page);
    await page.getByRole('button', { name: 'DSA / coding' }).click();
    await page.getByLabel('Company (optional)').selectOption({ label: 'Amazon' });
    await page.getByRole('button', { name: /Start interview/ }).click();

    const chat = page.locator('.mock-chat');
    await expect(chat.locator('.mock-msg.them').first(), 'The interviewer\'s first question did not appear').toContainText('First question');
    await expect(chat.locator('.mock-msg.them strong').first(), 'Markdown in the reply was not rendered').toHaveText('First question:');
    expect(fake.calls.length).toBe(1);
    const first = fake.calls[0];
    expect(first.headers['x-api-key'], 'Request did not carry the key the learner typed').toBe(FAKE_KEY);
    expect(first.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(first.body).toMatchObject({ stream: true, model: expect.stringMatching(/^claude-/) });
    expect(first.body.system, 'Interviewer prompt should mention the chosen company').toContain('Amazon');
    expect(first.body.messages[0]).toMatchObject({ role: 'user' });

    await expect(page.getByRole('button', { name: 'Finish and get feedback' }), 'Finish should wait for at least one answer').toBeDisabled();
    await page.getByLabel('Your answer').fill('I would use a hash map from value to index and look up target minus x as I go.');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(chat.locator('.mock-msg.me'), 'My answer is not shown in the chat').toContainText('hash map from value to index');
    await expect(chat.locator('.mock-msg.them').nth(1), 'Follow-up question did not appear').toContainText('time and space complexity');
    expect(fake.calls[1].body.messages.map((m: any) => m.role), 'Conversation history not sent in order').toEqual(['user', 'assistant', 'user']);
    await expect(page.locator('.mock-timer')).toContainText('/ 30:00');

    await page.getByRole('button', { name: 'Finish and get feedback' }).click();
    const card = page.locator('.mock-feedback');
    await expect(card.getByRole('heading', { name: 'Your scorecard' })).toBeVisible();
    await expect(card.getByRole('heading', { name: 'Overall' }), 'Scorecard sections not rendered').toBeVisible();
    await expect(card.getByRole('table'), 'Scores table not rendered').toBeVisible();
    await expect(card.getByRole('cell', { name: 'Problem solving' })).toBeVisible();
    expect(fake.calls[2].body.messages[0].content, 'Feedback request should include the transcript').toContain('hash map from value to index');
    await expect(page.getByRole('button', { name: 'New interview' })).toBeVisible();

    // The finished interview survives a reload.
    await page.reload();
    await expect(page.locator('.mock-feedback').getByRole('heading', { name: 'Overall' }), 'Finished interview lost after reload').toBeVisible();
    checkKey();
  });

  test('AI-03 a rejected key shows a clear error and Try again works', async ({ page }) => {
    let fail = true;
    await fakeAnthropic(page, () => (fail ? { status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } } : QUESTION_1));
    await go(page, '/mock/');
    await useAnthropic(page);
    await page.getByRole('button', { name: /Start interview/ }).click();
    await expect(page.getByText(/Anthropic rejected the key \(401\)/), 'No clear message for a rejected key').toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.mock-msg.them').first()).toContainText('First question');
  });

  test('AI-04 AI replies cannot inject HTML or script links', async ({ page }) => {
    let dialogs = 0;
    page.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
    await fakeAnthropic(page, () => 'Hello <img src=x onerror="alert(1)"> and [click me](javascript:alert(2)) and <script>alert(3)</script>');
    await go(page, '/mock/');
    await useAnthropic(page);
    await page.getByRole('button', { name: /Start interview/ }).click();
    const msg = page.locator('.mock-msg.them').first();
    await expect(msg).toContainText('Hello');
    await expect(msg.locator('img, script'), 'Raw HTML from the AI was rendered as elements').toHaveCount(0);
    await expect(msg.locator('a[href^="javascript:"]'), 'A javascript: link from the AI was made clickable').toHaveCount(0);
    await msg.getByText('click me').click().catch(() => {});
    await page.waitForTimeout(300);
    expect(dialogs, 'Script from the AI reply ran').toBe(0);
  });

  test('AI-05 Start over clears the interview', async ({ page }) => {
    page.on('dialog', d => d.accept().catch(() => {}));
    await fakeAnthropic(page, () => QUESTION_1);
    await go(page, '/mock/');
    await useAnthropic(page);
    await page.getByRole('button', { name: /Start interview/ }).click();
    await expect(page.locator('.mock-msg.them').first()).toContainText('First question');
    await page.getByRole('button', { name: 'Start over' }).click();
    await expect(page.getByRole('heading', { name: 'Set up your interview' })).toBeVisible();
  });
});

/** Opens the full AI settings form when it is collapsed. */
async function useAnthropicOpen(page: Page) {
  const change = page.getByRole('button', { name: 'Change AI settings' });
  if (await change.isVisible().catch(() => false)) await change.click();
}

test.describe('Resume builder', () => {
  test('RES-01 typing updates the preview and is kept after reload', async ({ page }) => {
    await go(page, '/resume/');
    await expect(page.getByRole('heading', { level: 1, name: 'Resume builder' })).toBeVisible();
    await page.getByLabel('Full name').fill('Asha E2E Example');
    await page.getByLabel('Headline').fill('Backend Engineer');
    const sheet = page.getByRole('article', { name: 'Resume preview' });
    await expect(sheet.getByRole('heading', { level: 1 }), 'Preview did not show the typed name').toHaveText('Asha E2E Example');
    await expect(sheet).toContainText('Backend Engineer');
    await page.reload();
    await expect(page.getByLabel('Full name'), 'Resume not kept after reload').toHaveValue('Asha E2E Example');
  });

  test('RES-02 Preview view, print button and print stylesheet', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__printed = 0;
      window.print = () => { w.__printed++; w.__printTitle = document.title; };
    });
    await go(page, '/resume/');
    await page.getByLabel('Full name').fill('Print Tester');
    // Wide screens show the editor and the preview side by side, with no Edit/Preview switch.
    const previewBtn = page.getByRole('button', { name: 'Preview', exact: true });
    if (await previewBtn.isVisible()) {
      await previewBtn.click();
      await expect(page.locator('.rb-layout')).toHaveClass(/view-preview/);
    }
    await expect(page.getByRole('article', { name: 'Resume preview' })).toBeVisible();
    await page.getByRole('button', { name: /Print \/ Save as PDF/ }).click();
    expect(await page.evaluate(() => (window as any).__printed), 'Print button did not open the print dialog').toBe(1);
    expect(await page.evaluate(() => (window as any).__printTitle), 'The PDF file name should come from the resume name').toBe('Print-Tester-Resume');
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('article', { name: 'Resume preview' }), 'Resume sheet hidden when printing').toBeVisible();
    await expect(page.locator('.rb-toolbar'), 'Editor toolbar should be hidden when printing').toBeHidden();
    await expect(page.locator('.sidebar'), 'Sidebar should be hidden when printing').toBeHidden();
    await page.emulateMedia({ media: 'screen' });
  });

  test('RES-03 checklist ticks are saved', async ({ page }) => {
    await go(page, '/resume/');
    await page.getByRole('tab', { name: 'Checklist' }).click();
    const first = page.locator('.rb-check input[type=checkbox]').first();
    await first.check();
    await page.reload();
    await page.getByRole('tab', { name: 'Checklist' }).click();
    await expect(page.locator('.rb-check input[type=checkbox]').first(), 'Checklist tick lost after reload').toBeChecked();
  });

  test('RES-04 AI review streams a review from the (fake) provider', async ({ page }) => {
    const checkKey = guardKey(page);
    const fake = await fakeAnthropic(page, () => '## First impression\nSolid backend resume. 7/10.\n\n## Fix first\n- Add numbers to your bullets');
    await go(page, '/resume/');
    await page.getByRole('tab', { name: 'AI review' }).click();
    await useAnthropic(page);
    await page.getByLabel('Job description (optional)').fill('Backend engineer, Java, Kafka');
    await page.getByRole('button', { name: 'Review my resume' }).click();
    await expect(page.getByRole('heading', { name: 'First impression' }), 'Review did not appear').toBeVisible();
    await expect(page.getByText('Add numbers to your bullets')).toBeVisible();
    expect(fake.calls[0].body.system).toMatch(/tech recruiter/);
    expect(fake.calls[0].body.messages[0].content).toContain('<job_description>');
    await expect(page.getByRole('button', { name: 'Review again' })).toBeVisible();
    checkKey();
  });
});
