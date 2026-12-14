// Installable app and offline reading: manifest and icons, service worker, "Save for offline",
// then reading a saved article with the network switched off.
import { test, expect, go, BASE_URL, SUPABASE_URL } from './helpers';

test.describe('PWA and offline', () => {
  test('PWA-01 manifest loads and every icon exists', async ({ page, request }) => {
    await go(page, '/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href, 'The page has no <link rel="manifest">').toBeTruthy();
    const manifestUrl = new URL(href!, page.url()).toString();
    const res = await request.get(manifestUrl);
    expect(res.status(), `Manifest ${manifestUrl} did not load`).toBe(200);
    const m = await res.json();
    expect(m).toMatchObject({ name: expect.stringContaining('Korkai'), short_name: 'Korkai', display: 'standalone' });
    expect(m.icons?.length, 'Manifest lists no icons').toBeGreaterThan(0);
    expect(m.icons.some((i: any) => i.sizes === '512x512'), 'A 512x512 icon is needed to install the app').toBe(true);
    for (const icon of m.icons) {
      const url = new URL(icon.src, manifestUrl).toString();
      const r = await request.get(url);
      expect(r.status(), `Icon ${url} is missing`).toBe(200);
      expect(r.headers()['content-type'], `Icon ${url} is not an image`).toMatch(/^image\//);
    }
    const start = new URL(m.start_url, manifestUrl).toString();
    expect((await request.get(start)).status(), 'Manifest start_url does not load').toBe(200);
  });

  test('PWA-02 service worker registers for the whole site', async ({ page }) => {
    await go(page, '/');
    const scope = await page.evaluate(() => Promise.race([
      navigator.serviceWorker.ready.then(r => r.scope),
      new Promise<string>(r => setTimeout(() => r('timeout'), 20_000)),
    ]));
    expect(scope, 'Service worker never became ready').not.toBe('timeout');
    expect(scope, 'Service worker scope should be the site root').toBe(BASE_URL);
  });

  test.describe('offline reading', () => {
    test.use({ allowPageErrors: [/Failed to fetch|NetworkError|ERR_INTERNET_DISCONNECTED|Load failed|ChunkLoadError|Loading chunk/i] });

    test('PWA-03 "Save for offline" on a module, then a saved article opens with no network', async ({ page, context }) => {
      await go(page, '/learn/dbms/');
      await page.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 20_000))]));
      // Make sure this page is controlled by the worker (first visit may not be until a reload).
      if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
      await page.getByRole('button', { name: 'Save for offline' }).click();
      const status = page.getByRole('status').filter({ hasText: /Saved|offline|failed|needs/i });
      await expect(status, '"Save for offline" did not report success').toHaveText(/Saved \d+ pages/, { timeout: 60_000 });
      const saved = Number((await status.innerText()).match(/Saved (\d+)/)![1]);
      expect(saved, 'No pages were saved for offline reading').toBeGreaterThan(1);

      await context.setOffline(true);
      expect(await page.evaluate(async url => {
        try { await fetch(url, { cache: 'no-store' }); return 'online'; } catch { return 'offline'; }
      }, `${SUPABASE_URL}/auth/v1/health`), 'The browser is still online; offline emulation did not apply').toBe('offline');

      await go(page, '/learn/dbms/sql-basics/');
      await expect(page.getByRole('heading', { level: 1, name: /SQL basics/ }), 'Saved article did not open offline').toBeVisible();
      await expect(page.locator('.prose'), 'Saved article opened offline without its text').toContainText(/SELECT/i);
      // Moving inside the app offline also works for saved pages.
      await go(page, '/learn/dbms/');
      await expect(page.getByRole('heading', { level: 1, name: 'Databases and SQL' })).toBeVisible();
      await context.setOffline(false);
    });

    test('PWA-04 a page visited once opens again offline', async ({ page, context }) => {
      await go(page, '/');
      await page.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 20_000))]));
      if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
      await go(page, '/learn/dsa/two-pointers/');
      await expect(page.getByRole('heading', { level: 1, name: 'Two pointers' })).toBeVisible();
      await context.setOffline(true);
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Two pointers' }), 'A visited article did not reopen offline').toBeVisible();
      await context.setOffline(false);
    });
  });
});
