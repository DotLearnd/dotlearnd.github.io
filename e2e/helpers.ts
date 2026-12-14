// Shared helpers for the Korkai end-to-end suite.
//
// - `test` / `expect`: Playwright's, plus a fixture that fails a test when the page throws an
//   uncaught error (React hydration errors are reported separately, see `failOnHydration`).
// - `go`: opens an app path relative to E2E_BASE_URL, so the suite also works for a site
//   served from a sub-folder.
// - `seed*`: put a learner's state into localStorage before the app starts.
// - Supabase helpers for account tests: the account gate (skip when sign-up would send email
//   or the tables are missing), per-user clients, and the E2E-CREATED / E2E-LEFTOVER log lines.
import { test as base, expect, type Page, type BrowserContext, type TestInfo } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export { expect };

// ---------- where the site and its database live ----------

export const BASE_URL = withSlash(process.env.E2E_BASE_URL || 'https://dotlearnd.github.io');
export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://dxnbmqaezqgsqsouqshb.supabase.co').replace(/\/+$/, '');
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_KFuYMgeREFsoE8AHd6hsjg_zxut5Oub';

function withSlash(u: string) {
  return u.endsWith('/') ? u : `${u}/`;
}

/** Path part of the base URL without the trailing slash: "" for a root site, "/korkai" for a sub-folder. */
export const BASE_PATH = new URL(BASE_URL).pathname.replace(/\/$/, '');

/** Opens an in-app path such as "/learn/dsa/" (relative to the base URL). */
export async function go(page: Page, path: string) {
  const res = await page.goto(path.replace(/^\//, ''));
  return res;
}

/** Regex that matches the page URL for an in-app path, e.g. at('/learn/') */
export function at(path: string) {
  const p = (BASE_PATH + path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^https?://[^/]+${p}(?:[?#].*)?$`);
}

// ---------- run identity and test accounts ----------

/** One id per run, so two runs never share accounts. global-setup sets it for every worker. */
export function runId(): string {
  const id = process.env.E2E_RUN_ID;
  if (!id) throw new Error('E2E_RUN_ID is missing: global-setup did not run (start the suite with `npm run e2e`).');
  return id;
}

export interface TestUser {
  key: 'a' | 'b';
  email: string;
  password: string;
}

export function testUser(key: 'a' | 'b'): TestUser {
  const password = process.env[`E2E_PASSWORD_${key.toUpperCase()}`];
  if (!password) throw new Error('E2E passwords are missing: global-setup did not run (start the suite with `npm run e2e`).');
  return { key, email: `korkai-e2e-${runId()}-${key}@example.com`, password };
}

export function created(what: string) {
  console.log(`E2E-CREATED: ${what}`);
}
export function leftover(what: string) {
  console.log(`E2E-LEFTOVER: ${what}`);
}

// ---------- page error fixture ----------

/** Noise that is not Korkai's fault. */
const IGNORED_ERRORS: RegExp[] = [
  /ResizeObserver loop/i,
  /AbortError/i,
  /The user aborted a request/i,
  /Non-Error promise rejection captured/i,
  /chrome-extension:\/\//i,
];

/** React's minified hydration errors (418, 419, 422, 423, 425) and their dev text. */
export const HYDRATION = /Minified React error #(418|419|422|423|425)|Hydration failed|hydrat(ing|ion) .*mismatch|did not match/i;

export interface ErrorWatch {
  errors: string[];
  hydration: string[];
}

/** Collects uncaught page errors on any page (also pages opened from extra contexts). */
export function watchErrors(page: Page, allow: RegExp[] = []): ErrorWatch {
  const w: ErrorWatch = { errors: [], hydration: [] };
  page.on('pageerror', e => {
    const msg = `${e.name || 'Error'}: ${e.message}`.slice(0, 500);
    if (IGNORED_ERRORS.some(r => r.test(msg)) || allow.some(r => r.test(msg))) return;
    const where = (() => { try { return new URL(page.url()).pathname; } catch { return page.url(); } })();
    if (HYDRATION.test(msg)) w.hydration.push(`${msg} (on ${where})`);
    else w.errors.push(`${msg} (on ${where})`);
  });
  return w;
}

export function assertNoPageErrors(w: ErrorWatch, testInfo: TestInfo, failOnHydration = false) {
  if (w.hydration.length) {
    testInfo.annotations.push({ type: 'hydration-error', description: w.hydration.join(' | ') });
    console.log(`HYDRATION-ERROR in "${testInfo.title}": ${w.hydration[0]}`);
  }
  expect(w.errors, `The page threw uncaught errors:\n${w.errors.join('\n')}`).toEqual([]);
  if (failOnHydration) expect(w.hydration, `React hydration errors (server HTML differs from the first client render):\n${w.hydration.join('\n')}`).toEqual([]);
}

type Fixtures = {
  /** Extra error messages a test expects (e.g. fetch failures while offline). */
  allowPageErrors: RegExp[];
  /** Fail on React hydration errors too (only the dedicated console test sets this). */
  failOnHydration: boolean;
  errorWatch: ErrorWatch;
};

export const test = base.extend<Fixtures>({
  allowPageErrors: [[], { option: true }],
  failOnHydration: [false, { option: true }],
  errorWatch: async ({ page, allowPageErrors }, use) => {
    await use(watchErrors(page, allowPageErrors));
  },
  page: async ({ page, allowPageErrors, failOnHydration }, use, testInfo) => {
    const w = watchErrors(page, allowPageErrors);
    await use(page);
    assertNoPageErrors(w, testInfo, failOnHydration);
  },
});

// ---------- learner state in localStorage ----------

export const STATE_KEY = 'korkai:v1';

/** Local calendar day (YYYY-MM-DD), `offset` days from today. The browser runs in the same time zone. */
export function day(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dd}`;
}

export interface SeedProfile {
  name?: string;
  handle?: string;
  roles?: string[];
  companies?: string[];
  extraModules?: string[];
  level?: 'beginner' | 'intermediate' | 'advanced' | null;
  placementScore?: number | null;
  interviewDate?: string | null;
  dailyHours?: number;
  onboarded?: boolean;
  isPublic?: boolean;
  planStart?: { day: string; minutes: number } | null;
}

/** A learner who finished the setup wizard: SDE role, beginner, interview in 30 days, 2 hours a day. */
export function onboardedState(profile: SeedProfile = {}, done: Record<string, { at: string; score?: number; of?: number }> = {}, activity: Record<string, number> = {}) {
  return {
    v: 1,
    profile: {
      name: 'E2E Tester',
      handle: '',
      roles: ['sde'],
      companies: [],
      extraModules: [],
      level: 'beginner',
      placementScore: null,
      interviewDate: day(30),
      dailyHours: 2,
      onboarded: true,
      isPublic: true,
      planStart: { day: day(0), minutes: 6000 },
      ...profile,
    },
    done,
    activity,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Writes the learner state (and any extra localStorage keys) once, before the first page of this
 * tab loads. Later reloads keep whatever the app saved, so persistence can be tested.
 */
export async function seed(target: Page | BrowserContext, state: object | null, extra: Record<string, string> = {}) {
  await target.addInitScript(([s, more]) => {
    try {
      if (window.top !== window || sessionStorage.getItem('korkai-e2e-seeded')) return;
      if (s) localStorage.setItem('korkai:v1', s);
      for (const [k, v] of Object.entries(more)) localStorage.setItem(k, v);
      sessionStorage.setItem('korkai-e2e-seeded', '1');
    } catch { /* about:blank has no storage */ }
  }, [state ? JSON.stringify(state) : '', extra] as const);
}

export async function readState(page: Page): Promise<any> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('korkai:v1') || 'null'));
}

/** Sets an <input type=range> the way a learner dragging it would (React listens to "input"). */
export async function setRange(page: Page, selector: string, value: number) {
  await page.locator(selector).first().evaluate((el, v) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

/** Accept every confirm() the app shows (delete comment, delete progress, ...). */
export function acceptDialogs(page: Page) {
  page.on('dialog', d => d.accept().catch(() => {}));
}

// ---------- Supabase (account tests) ----------

export function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export interface SignedIn {
  sb: SupabaseClient;
  id: string;
  user: TestUser;
}

/** Signs a test user in with supabase-js (for setup, cleanup and direct RLS checks). Returns null if the account does not exist. */
export async function signInApi(user: TestUser): Promise<SignedIn | null> {
  const sb = anonClient();
  const { data, error } = await sb.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error || !data.user) {
    if (error && !/invalid login credentials/i.test(error.message)) throw new Error(`Signing in ${user.email} through the API failed: ${error.message}`);
    return null;
  }
  return { sb, id: data.user.id, user };
}

/** Signs the test user in, creating the account first when it does not exist yet. Only call after accountGate() said ok. */
export async function ensureUser(user: TestUser): Promise<SignedIn> {
  const existing = await signInApi(user);
  if (existing) return existing;
  const sb = anonClient();
  const { data, error } = await sb.auth.signUp({ email: user.email, password: user.password });
  if (error) throw new Error(`Creating test account ${user.email} failed: ${error.message}`);
  if (!data.session || !data.user) throw new Error(`Supabase created ${user.email} but returned no session: email confirmation must be on, although /auth/v1/settings said autoconfirm.`);
  created(`account ${user.email} ${data.user.id}`);
  return { sb, id: data.user.id, user };
}

export type Gate = { ok: true } | { ok: false; reason: string };

let gate: Promise<Gate> | null = null;

/**
 * Whether tests that need an account may run. Never signs anyone up: it only reads the public
 * auth settings and checks that the tables exist.
 */
export function accountGate(): Promise<Gate> {
  if (!gate) gate = checkGate();
  return gate;
}

async function checkGate(): Promise<Gate> {
  const headers = { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}` };
  let settings: any;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    if (!r.ok) return { ok: false, reason: `Could not read Supabase auth settings (HTTP ${r.status}), so account tests are skipped` };
    settings = await r.json();
  } catch (e) {
    return { ok: false, reason: `Could not reach Supabase (${(e as Error).message}), so account tests are skipped` };
  }
  if (settings?.mailer_autoconfirm !== true) return { ok: false, reason: 'Confirm email is on in Supabase, so sign-up would send a confirmation email' };
  if (settings?.disable_signup === true) return { ok: false, reason: 'Sign-ups are turned off in Supabase (Authentication > Sign In / Providers)' };
  if (settings?.external && settings.external.email === false) return { ok: false, reason: 'The email provider is turned off in Supabase, so email and password accounts cannot be made' };
  for (const table of ['profiles', 'progress', 'activity', 'comments', 'experiences', 'reports', 'leaderboard', 'public_profiles', 'comments_public', 'experiences_public']) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&limit=1`, { headers });
    const body = await r.text();
    if (r.status === 404 || /PGRST205|42P01|does not exist|Could not find the table/i.test(body))
      return { ok: false, reason: `Database tables are not created yet (Supabase GitHub integration has not applied the migration): ${table} is missing` };
  }
  return { ok: true };
}

/** Call in test.beforeEach of every account test. */
export async function skipWithoutAccounts() {
  const g = await accountGate();
  test.skip(!g.ok, g.ok ? '' : g.reason);
}

/** Deletes every comment and experience the user wrote, logging anything that stays. */
export async function deleteUserPosts(u: SignedIn) {
  for (const table of ['comments', 'experiences'] as const) {
    try {
      const { data, error } = await u.sb.from(table).select('id').eq('user_id', u.id);
      if (error) throw error;
      for (const row of data || []) {
        const del = await u.sb.from(table).delete().eq('id', row.id);
        if (del.error) leftover(`${table.slice(0, -1)} ${row.id} by ${u.user.email} (${del.error.message})`);
      }
    } catch (e) {
      leftover(`${table} by ${u.user.email} (could not list them: ${(e as Error).message})`);
    }
  }
}

/** Waits until the app has saved this learner's state to the cloud and returns the profile row. */
export async function cloudProfile(u: SignedIn): Promise<any> {
  const { data, error } = await u.sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
  if (error) throw new Error(`Reading the profile row failed: ${error.message}`);
  return data;
}

export async function cloudProgressKeys(u: SignedIn): Promise<string[]> {
  const { data, error } = await u.sb.from('progress').select('item_key').eq('user_id', u.id);
  if (error) throw new Error(`Reading progress rows failed: ${error.message}`);
  return (data || []).map((r: any) => r.item_key);
}

// ---------- UI flows used by several specs ----------

/** Signs in through the Korkai sign-in page and waits for the signed-in message. */
export async function uiSignIn(page: Page, user: TestUser) {
  await go(page, '/signin/');
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click();
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel(/^Password/).fill(user.password);
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText(/You.re signed in as/), `Signing in as ${user.email} through the sign-in page did not work`).toBeVisible({ timeout: 20_000 });
}

/** Waits for the app's cloud sync to settle (the hidden sync status says "Synced to your account"). */
export async function waitForSync(page: Page) {
  await expect(page.locator('.sync-status'), 'The app never finished saving to the account (status still says Saving or shows an error)').toContainText('Synced to your account', { timeout: 20_000 });
}
