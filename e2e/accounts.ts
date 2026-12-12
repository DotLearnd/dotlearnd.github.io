// The two shared test accounts (A and B) and their known starting data.
// Only used after accountGate() said sign-up sends no email.
import { created, day, ensureUser, runId, signInApi, testUser, type SignedIn } from './helpers';

/** Public handles for this run: short, unique per run and valid for the database check (^[a-z0-9_-]{3,24}$). */
export function handles() {
  const d = runId().replace(/\D/g, '').slice(-10) || '0';
  return { a: `e2ea${d}`, b: `e2eb${d}`, a2: `e2ea${d}x` };
}

export const NAME_A = 'E2E Alpha';
export const NAME_B = 'E2E Bravo';
/** A's local progress before sign-up (moves to the account) and B's progress. */
// A lesson from the newest batch, so ACC-01 also checks that the latest points SQL file was applied.
export const KEY_A = 'a:testing/security-and-accessibility-testing';
export const KEY_B = 'a:how-to-think-like-a-programmer';

/** B: created through the API, public, 10 points from one read article and a 1-day streak.
 *  The database counts the points and streak from the progress and activity rows below. */
export async function setupB(): Promise<SignedIn> {
  const b = await ensureUser(testUser('b'));
  const now = new Date().toISOString();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const up = await b.sb.from('profiles').update({ handle: handles().b, display_name: NAME_B, is_public: true, onboarded: true, roles: ['sde'], level: 'beginner', time_zone: timeZone, updated_at: now }).eq('id', b.id).select('id');
  if (up.error || !up.data?.length) throw new Error(`Setting up test account B's profile failed: ${up.error?.message || 'no profile row (the sign-up trigger did not create one)'}`);
  const p = await b.sb.from('progress').upsert({ user_id: b.id, item_key: KEY_B, done_at: now }, { onConflict: 'user_id,item_key' });
  if (p.error) throw new Error(`Saving B's progress failed: ${p.error.message}`);
  const a = await b.sb.from('activity').upsert({ user_id: b.id, day: day(0), count: 1 }, { onConflict: 'user_id,day' });
  if (a.error) throw new Error(`Saving B's activity failed: ${a.error.message}`);
  return b;
}

/** A through the API: makes the account if the UI sign-up test did not run, and makes it public with a known name. */
export async function setupA(): Promise<SignedIn> {
  const a = await ensureUser(testUser('a'));
  const row = await a.sb.from('profiles').select('handle, display_name, is_public').eq('id', a.id).maybeSingle();
  const patch: Record<string, unknown> = { is_public: true, display_name: NAME_A };
  if (!row.data?.handle || /^learner/.test(row.data.handle)) patch.handle = handles().a;
  const up = await a.sb.from('profiles').update(patch).eq('id', a.id);
  if (up.error) throw new Error(`Setting up test account A's profile failed: ${up.error.message}`);
  return a;
}

export async function signedIn(key: 'a' | 'b'): Promise<SignedIn> {
  const u = await signInApi(testUser(key));
  if (!u) throw new Error(`Test account ${key.toUpperCase()} does not exist (an earlier step that creates it failed)`);
  return u;
}

export { created };
