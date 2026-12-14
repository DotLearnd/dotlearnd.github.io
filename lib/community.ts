'use client';
// Comments, interview experiences, reports, admin tools, admin-made content and reminder
// settings. Everything talks to Supabase straight from the browser; row level security in
// supabase/schema.sql decides who may read or change what. In local mode (no Supabase
// settings) every function here either returns nothing or throws a friendly error, and the
// components show an explanation instead.
import { cloudEnabled, supabase } from './supabase';

export const communityEnabled = cloudEnabled;

function sb() {
  const c = supabase();
  if (!c) throw new Error('This needs Korkai to be connected to its database, which this copy is not.');
  return c;
}

/** Turns a Supabase/Postgres error into a sentence a learner can act on. */
export function friendlyError(e: unknown): string {
  const err = e as { code?: string; message?: string } | null;
  const msg = err?.message || String(e);
  if (err?.code === '23505') return 'You have already done that.';
  if (err?.code === '42501' || /row-level security/i.test(msg)) return 'You are not allowed to do that. If your account was suspended, posting is turned off.';
  if (err?.code === '23514' || /check constraint/i.test(msg)) return 'Something in the form is too long, too short or not allowed. Please check it.';
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Could not reach the server. Check your connection and try again.';
  if (/JWT|not authenticated|Sign in/i.test(msg)) return 'Please sign in again.';
  return msg.length < 160 ? msg : 'Something went wrong. Please try again.';
}

// ---------- small helpers ----------

/** "just now", "5m ago", "3h ago", "2d ago", or a date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d > 300 ? 'numeric' : undefined });
}

/** Splits plain text into text and https links, so links can be rendered without any HTML. */
export function linkify(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  const re = /https:\/\/[^\s<>"'`]+/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let url = m[0];
    // Leave trailing punctuation outside the link: "see https://x.com/a." -> link without the dot.
    const trail = /[.,;:!?)\]}]+$/.exec(url);
    if (trail) url = url.slice(0, -trail[0].length);
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: url, href: url });
    last = m.index + url.length;
    re.lastIndex = last;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// ---------- who am I ----------

export interface Me {
  admin: boolean;
  banned: boolean;
}

export async function fetchMe(userId: string): Promise<Me> {
  const { data, error } = await sb().from('profiles').select('is_admin, banned').eq('id', userId).maybeSingle();
  if (error) throw error;
  return { admin: !!data?.is_admin, banned: !!data?.banned };
}

// ---------- comments ----------

export const COMMENT_MAX = 4000;

export interface CommentRow {
  id: number;
  target: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  author_handle: string | null;
  author_name: string;
  mine: boolean;
}

const COMMENT_COLS = 'id, target, body, created_at, edited_at, author_handle, author_name, mine';

/** Newest first. Pass the smallest id you have as `before` to get the next page. */
export async function listComments(target: string, opts: { before?: number; limit?: number } = {}): Promise<CommentRow[]> {
  if (!communityEnabled) return [];
  let q = sb().from('comments_public').select(COMMENT_COLS).eq('target', target).order('id', { ascending: false }).limit(opts.limit ?? 20);
  if (opts.before) q = q.lt('id', opts.before);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []) as CommentRow[];
}

export async function countComments(target: string): Promise<number> {
  if (!communityEnabled) return 0;
  const { count, error } = await sb().from('comments_public').select('id', { count: 'exact', head: true }).eq('target', target);
  if (error) throw error;
  return count || 0;
}

export async function postComment(target: string, body: string): Promise<CommentRow> {
  const text = body.trim();
  if (!text) throw new Error('Write something first.');
  if (text.length > COMMENT_MAX) throw new Error(`Comments can be up to ${COMMENT_MAX} characters.`);
  const ins = await sb().from('comments').insert({ target, body: text }).select('id').single();
  if (ins.error) throw ins.error;
  const { data, error } = await sb().from('comments_public').select(COMMENT_COLS).eq('id', ins.data.id).single();
  if (error) throw error;
  return data as CommentRow;
}

export async function editComment(id: number, body: string): Promise<void> {
  const text = body.trim();
  if (!text) throw new Error('A comment cannot be empty.');
  if (text.length > COMMENT_MAX) throw new Error(`Comments can be up to ${COMMENT_MAX} characters.`);
  const { error } = await sb().from('comments').update({ body: text }).eq('id', id);
  if (error) throw error;
}

export async function deleteComment(id: number): Promise<void> {
  const { error } = await sb().from('comments').delete().eq('id', id);
  if (error) throw error;
}

// ---------- interview experiences ----------

export type ExperienceResult = 'offer' | 'reject' | 'pending' | 'unknown';
export const RESULT_LABEL: Record<ExperienceResult, string> = { offer: 'Got an offer', reject: 'Rejected', pending: 'Waiting to hear', unknown: 'Not shared' };

export interface ExperienceInput {
  role: string;
  year: number;
  location: string;
  result: ExperienceResult;
  difficulty: number | null;
  rounds: string;
  body: string;
}

export interface ExperienceRow extends ExperienceInput {
  id: number;
  company: string;
  created_at: string;
  edited_at: string | null;
  author_handle: string | null;
  author_name: string;
  mine: boolean;
}

const EXP_COLS = 'id, company, role, year, location, result, difficulty, rounds, body, created_at, edited_at, author_handle, author_name, mine';

export function checkExperience(e: ExperienceInput): string | null {
  if (!e.role.trim()) return 'Add the role you interviewed for.';
  if (e.role.length > 80) return 'Keep the role under 80 characters.';
  if (!(e.year >= 2000 && e.year <= 2100)) return 'Pick the year of the interview.';
  if (e.location.length > 80) return 'Keep the location under 80 characters.';
  if (e.rounds.length > 4000) return 'The rounds summary is too long (4,000 characters at most).';
  if (e.body.trim().length < 20) return 'Tell a little more about the interview (at least 20 characters).';
  if (e.body.length > 20000) return 'The write-up is too long (20,000 characters at most).';
  return null;
}

function cleanExperience(e: ExperienceInput) {
  return {
    role: e.role.trim(),
    year: e.year,
    location: e.location.trim() || null,
    result: e.result,
    difficulty: e.difficulty,
    rounds: e.rounds.trim() || null,
    body: e.body.trim(),
  };
}

export async function listExperiences(company: string, opts: { before?: number; limit?: number } = {}): Promise<ExperienceRow[]> {
  if (!communityEnabled) return [];
  let q = sb().from('experiences_public').select(EXP_COLS).eq('company', company).order('id', { ascending: false }).limit(opts.limit ?? 30);
  if (opts.before) q = q.lt('id', opts.before);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map(r => ({ ...r, location: r.location || '', rounds: r.rounds || '' })) as ExperienceRow[];
}

export async function postExperience(company: string, e: ExperienceInput): Promise<ExperienceRow> {
  const bad = checkExperience(e);
  if (bad) throw new Error(bad);
  const ins = await sb().from('experiences').insert({ company, ...cleanExperience(e) }).select('id').single();
  if (ins.error) throw ins.error;
  const { data, error } = await sb().from('experiences_public').select(EXP_COLS).eq('id', ins.data.id).single();
  if (error) throw error;
  return { ...data, location: data.location || '', rounds: data.rounds || '' } as ExperienceRow;
}

export async function editExperience(id: number, e: ExperienceInput): Promise<void> {
  const bad = checkExperience(e);
  if (bad) throw new Error(bad);
  const { error } = await sb().from('experiences').update(cleanExperience(e)).eq('id', id);
  if (error) throw error;
}

export async function deleteExperience(id: number): Promise<void> {
  const { error } = await sb().from('experiences').delete().eq('id', id);
  if (error) throw error;
}

// ---------- reports ----------

export type ReportTarget = 'comment' | 'experience';
export type ReportReason = 'spam' | 'abuse' | 'harassment' | 'off-topic' | 'misinformation' | 'personal-info' | 'other';
export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'spam', label: 'Spam or advertising' },
  { id: 'abuse', label: 'Rude or abusive' },
  { id: 'harassment', label: 'Harassment or hate' },
  { id: 'personal-info', label: "Shares someone's personal details" },
  { id: 'misinformation', label: 'Misleading or false' },
  { id: 'off-topic', label: 'Off-topic' },
  { id: 'other', label: 'Something else' },
];

export async function reportPost(type: ReportTarget, id: number, reason: ReportReason, details: string): Promise<'ok' | 'already'> {
  const { error } = await sb().from('reports').insert({ target_type: type, target_id: id, reason, details: details.trim().slice(0, 1000) || null });
  if (error) {
    if (error.code === '23505') return 'already';
    throw error;
  }
  return 'ok';
}

// ---------- admin ----------

export interface AdminStats {
  users: number;
  new_this_week: number;
  active_today: number;
  active_week: number;
  public_profiles: number;
  banned: number;
  comments: number;
  comments_week: number;
  experiences: number;
  hidden_posts: number;
  open_reports: number;
  push_subscribers: number;
  email_reminders: number;
  content_published: number;
}

export async function adminStats(): Promise<AdminStats> {
  const { data, error } = await sb().rpc('admin_stats');
  if (error) throw error;
  return data as AdminStats;
}

export interface PostRef {
  type: ReportTarget;
  id: number;
  /** Where the post lives, e.g. 'article:dbms/indexes' or 'amazon'. */
  place: string;
  body: string;
  extra?: string;
  hidden: boolean;
  created_at: string;
  user_id: string;
  author: string | null;
  author_banned: boolean;
}

export interface ReportRow {
  id: number;
  target_type: ReportTarget;
  target_id: number;
  reason: ReportReason;
  details: string | null;
  status: 'open' | 'dismissed' | 'actioned';
  created_at: string;
  reporter: string;
}

async function handlesFor(ids: string[]): Promise<Record<string, { handle: string | null; banned: boolean }>> {
  const uniq = [...new Set(ids)].filter(Boolean);
  if (!uniq.length) return {};
  const { data, error } = await sb().rpc('admin_handles', { ids: uniq });
  if (error) throw error;
  const out: Record<string, { handle: string | null; banned: boolean }> = {};
  for (const r of (data || []) as { id: string; handle: string | null; banned: boolean }[]) out[r.id] = { handle: r.handle, banned: r.banned };
  return out;
}

async function postsByIds(comments: number[], experiences: number[]): Promise<Record<string, PostRef>> {
  const out: Record<string, PostRef> = {};
  const [c, e] = await Promise.all([
    comments.length ? sb().from('comments').select('id, target, body, hidden, created_at, user_id').in('id', comments) : Promise.resolve({ data: [], error: null }),
    experiences.length ? sb().from('experiences').select('id, company, role, year, body, hidden, created_at, user_id').in('id', experiences) : Promise.resolve({ data: [], error: null }),
  ]);
  if (c.error) throw c.error;
  if (e.error) throw e.error;
  const users = await handlesFor([...(c.data || []), ...(e.data || [])].map((r: any) => r.user_id));
  for (const r of (c.data || []) as any[])
    out[`comment:${r.id}`] = { type: 'comment', id: r.id, place: r.target, body: r.body, hidden: r.hidden, created_at: r.created_at, user_id: r.user_id, author: users[r.user_id]?.handle ?? null, author_banned: !!users[r.user_id]?.banned };
  for (const r of (e.data || []) as any[])
    out[`experience:${r.id}`] = { type: 'experience', id: r.id, place: r.company, body: r.body, extra: `${r.role} · ${r.year}`, hidden: r.hidden, created_at: r.created_at, user_id: r.user_id, author: users[r.user_id]?.handle ?? null, author_banned: !!users[r.user_id]?.banned };
  return out;
}

/** Reports grouped by post, newest first, with the reported text. */
export async function adminReports(status: 'open' | 'dismissed' | 'actioned' = 'open'): Promise<{ post: PostRef | null; type: ReportTarget; id: number; reports: ReportRow[] }[]> {
  const { data, error } = await sb().from('reports').select('id, target_type, target_id, reason, details, status, created_at, reporter').eq('status', status).order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  const rows = (data || []) as ReportRow[];
  const groups = new Map<string, { type: ReportTarget; id: number; reports: ReportRow[] }>();
  for (const r of rows) {
    const k = `${r.target_type}:${r.target_id}`;
    if (!groups.has(k)) groups.set(k, { type: r.target_type, id: r.target_id, reports: [] });
    groups.get(k)!.reports.push(r);
  }
  const all = [...groups.values()];
  const posts = await postsByIds(all.filter(g => g.type === 'comment').map(g => g.id), all.filter(g => g.type === 'experience').map(g => g.id));
  return all.map(g => ({ ...g, post: posts[`${g.type}:${g.id}`] || null }));
}

export async function setReportsStatus(type: ReportTarget, id: number, status: 'open' | 'dismissed' | 'actioned'): Promise<void> {
  const { error } = await sb().from('reports').update({ status }).eq('target_type', type).eq('target_id', id).eq('status', 'open');
  if (error) throw error;
}

export async function adminSetHidden(type: ReportTarget, id: number, hidden: boolean): Promise<void> {
  const { error } = await sb().from(type === 'comment' ? 'comments' : 'experiences').update({ hidden }).eq('id', id);
  if (error) throw error;
}

export async function adminDeletePost(type: ReportTarget, id: number): Promise<void> {
  const { error } = await sb().from(type === 'comment' ? 'comments' : 'experiences').delete().eq('id', id);
  if (error) throw error;
}

/** The newest comments and experiences, hidden ones included. */
export async function adminRecentPosts(kind: ReportTarget, onlyHidden = false, limit = 50): Promise<PostRef[]> {
  const table = kind === 'comment' ? 'comments' : 'experiences';
  let q = sb().from(table).select('id').order('id', { ascending: false }).limit(limit);
  if (onlyHidden) q = q.eq('hidden', true);
  const { data, error } = await q;
  if (error) throw error;
  const ids = (data || []).map((r: any) => r.id as number);
  const posts = await postsByIds(kind === 'comment' ? ids : [], kind === 'experience' ? ids : []);
  return ids.map(id => posts[`${kind}:${id}`]).filter(Boolean);
}

export interface AdminUser {
  id: string;
  handle: string | null;
  display_name: string | null;
  points: number;
  streak: number;
  solved: number;
  created_at: string;
  last_active: string | null;
  is_public: boolean;
  is_admin: boolean;
  banned: boolean;
}

export async function adminUsers(q: string): Promise<AdminUser[]> {
  const { data, error } = await sb().rpc('admin_users', { q: q.trim(), lim: 100 });
  if (error) throw error;
  return (data || []) as AdminUser[];
}

export async function adminSetBanned(userId: string, banned: boolean): Promise<void> {
  const { error } = await sb().rpc('admin_set_banned', { uid: userId, flag: banned });
  if (error) throw error;
}

// ---------- admin-made content ----------

export type ContentLevel = 'beginner' | 'intermediate' | 'advanced';
export interface QuizQuestion { q: string; options: string[]; answer: number; why: string }

export interface ContentItem {
  id: string;
  module_id: string;
  slug: string;
  title: string;
  summary: string;
  level: ContentLevel;
  body: string;
  quiz: QuizQuestion[];
  published: boolean;
  updated_at: string;
}

export type ContentDraft = Omit<ContentItem, 'id' | 'updated_at'> & { id?: string };

const CONTENT_COLS = 'id, module_id, slug, title, summary, level, body, quiz, published, updated_at';

export function contentSlug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

export function checkContent(d: ContentDraft): string | null {
  if (!d.title.trim()) return 'Give it a title.';
  if (!/^[a-z0-9-]{1,80}$/.test(d.slug)) return 'The short name (slug) can use lower-case letters, numbers and dashes.';
  if (!d.module_id) return 'Pick a subject.';
  if (d.summary.length > 400) return 'Keep the summary under 400 characters.';
  for (const [i, q] of d.quiz.entries()) {
    if (!q.q.trim()) return `Question ${i + 1} has no text.`;
    if (q.options.length !== 4 || q.options.some(o => !o.trim())) return `Question ${i + 1} needs four answers.`;
    if (!(q.answer >= 0 && q.answer < 4)) return `Pick the right answer for question ${i + 1}.`;
  }
  return null;
}

export async function adminListContent(): Promise<ContentItem[]> {
  const { data, error } = await sb().from('content_items').select(CONTENT_COLS).order('updated_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data || []) as ContentItem[];
}

export async function saveContent(d: ContentDraft): Promise<ContentItem> {
  const bad = checkContent(d);
  if (bad) throw new Error(bad);
  const row = {
    module_id: d.module_id,
    slug: d.slug,
    title: d.title.trim(),
    summary: d.summary.trim(),
    level: d.level,
    body: d.body,
    quiz: d.quiz.map(q => ({ q: q.q.trim(), options: q.options.map(o => o.trim()), answer: q.answer, why: q.why.trim() })),
    published: d.published,
  };
  const res = d.id
    ? await sb().from('content_items').update(row).eq('id', d.id).select(CONTENT_COLS).single()
    : await sb().from('content_items').insert(row).select(CONTENT_COLS).single();
  if (res.error) {
    if (res.error.code === '23505') throw new Error('Another item in this subject already uses that short name.');
    throw res.error;
  }
  return res.data as ContentItem;
}

export async function deleteContent(id: string): Promise<void> {
  const { error } = await sb().from('content_items').delete().eq('id', id);
  if (error) throw error;
}

/** Published items for one subject (admins also see drafts, which the UI filters out). */
export async function listPublishedContent(moduleId: string): Promise<ContentItem[]> {
  if (!communityEnabled) return [];
  const { data, error } = await sb().from('content_items').select(CONTENT_COLS).eq('module_id', moduleId).eq('published', true).order('title');
  if (error) throw error;
  return (data || []) as ContentItem[];
}

export async function getContent(id: string): Promise<ContentItem | null> {
  if (!communityEnabled) return null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await sb().from('content_items').select(CONTENT_COLS).eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as ContentItem) || null;
}

// ---------- reminders ----------

export interface ReminderSettings {
  email_reminders: boolean;
  push_reminders: boolean;
  reminder_hour: number;
  time_zone: string;
  weekly_summary: boolean;
}

export async function loadReminderSettings(userId: string): Promise<ReminderSettings | null> {
  const { data, error } = await sb().from('profiles').select('email_reminders, push_reminders, reminder_hour, time_zone, weekly_summary').eq('id', userId).maybeSingle();
  if (error) throw error;
  return (data as ReminderSettings) || null;
}

export async function saveReminderSettings(userId: string, patch: Partial<ReminderSettings>): Promise<void> {
  const { error } = await sb().from('profiles').update(patch).eq('id', userId);
  if (error) throw error;
}

export async function savePushSubscription(sub: PushSubscriptionJSON): Promise<void> {
  if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error('The browser gave an incomplete push subscription.');
  const { error } = await sb().rpc('save_push_subscription', { p_endpoint: sub.endpoint, p_keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  if (error) throw error;
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  const { error } = await sb().from('push_subscriptions').delete().eq('endpoint', endpoint);
  if (error) throw error;
}

/** The unsubscribe link in reminder emails lands on Settings with ?unsubscribe=<token>. */
export async function unsubscribeByToken(token: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return false;
  const { data, error } = await sb().rpc('unsubscribe_email', { token });
  if (error) throw error;
  return !!data;
}

// ---------- profiles and ranking ----------

export async function profileVisibility(handle: string): Promise<'public' | 'private' | 'missing'> {
  if (!communityEnabled) return 'missing';
  const { data, error } = await sb().rpc('profile_visibility', { h: handle });
  if (error) throw error;
  return (data as 'public' | 'private' | 'missing') || 'missing';
}

/** Your place on the leaderboard, and the points, streak and solved count the database counted for you. */
export interface MyRank {
  rank: number | null;
  of: number;
  points?: number | null;
  streak?: number | null;
  longest?: number | null;
  solved?: number | null;
}

export async function myRank(): Promise<MyRank> {
  const { data, error } = await sb().rpc('my_rank');
  if (error) throw error;
  return (data as MyRank) || { rank: null, of: 0 };
}
