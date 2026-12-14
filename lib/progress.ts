// Pure progress logic: state shape, points, streaks, badges. No browser APIs here,
// so it runs the same in tests, in the browser and when merging with the database.
import { ARTICLES, ALL_ITEMS, PROBLEMS, STEPS, POINTS, pointsForItem, keyFor, type Level } from './dsa';
import { MODULE_CONTENT, moduleArticles, moduleKey, parseModuleKey, hasContent } from './modules';
import { pointsForPyKey } from './py-exercises';
import { courseStatus } from './course';
import { moduleInfo, modulesFor } from './catalog';

export interface Profile {
  name: string;
  handle: string;
  roles: string[];
  companies: string[];
  extraModules: string[];
  level: Level | null;
  placementScore: number | null;
  interviewDate: string | null; // YYYY-MM-DD
  dailyHours: number;
  onboarded: boolean;
  isPublic: boolean;
  /** When the current plan started and how much work (minutes) was left then. */
  planStart: { day: string; minutes: number } | null;
}

export interface DoneEntry {
  at: string; // ISO time
  score?: number; // quizzes: best number correct
  of?: number;
}

export interface State {
  v: 1;
  profile: Profile;
  done: Record<string, DoneEntry>;
  activity: Record<string, number>; // YYYY-MM-DD -> things done that day
  updatedAt: string;
}

export const emptyProfile = (): Profile => ({
  name: '',
  handle: '',
  roles: [],
  companies: [],
  extraModules: [],
  level: null,
  placementScore: null,
  interviewDate: null,
  dailyHours: 2,
  onboarded: false,
  isPublic: true,
  planStart: null,
});

export const emptyState = (): State => ({
  v: 1,
  profile: emptyProfile(),
  done: {},
  activity: {},
  updatedAt: new Date(0).toISOString(),
});

/** Local calendar day, YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

// ---------- updates ----------

export function markDone(s: State, key: string, now = new Date(), extra: Partial<DoneEntry> = {}): State {
  const prev = s.done[key];
  const entry: DoneEntry = { at: prev?.at || now.toISOString(), ...extra };
  if (prev?.score !== undefined && extra.score !== undefined) entry.score = Math.max(prev.score, extra.score);
  const day = dayKey(now);
  const activity = { ...s.activity };
  if (!prev || extra.score !== undefined) activity[day] = (activity[day] || 0) + 1;
  return { ...s, done: { ...s.done, [key]: entry }, activity, updatedAt: now.toISOString() };
}

export function unmark(s: State, key: string, now = new Date()): State {
  if (!s.done[key]) return s;
  const done = { ...s.done };
  delete done[key];
  return { ...s, done, updatedAt: now.toISOString() };
}

/** Merge two copies of the state (this device and the cloud). Nothing done is ever lost. */
export function mergeStates(a: State, b: State): State {
  // A finished setup always beats an empty one (a new account's profile row is newer
  // than the setup done in this browser before signing in); otherwise the newer copy wins.
  const newer = a.profile.onboarded !== b.profile.onboarded ? (a.profile.onboarded ? a : b) : a.updatedAt >= b.updatedAt ? a : b;
  const done: Record<string, DoneEntry> = { ...a.done };
  for (const [k, v] of Object.entries(b.done)) {
    const cur = done[k];
    if (!cur) done[k] = v;
    else
      done[k] = {
        at: cur.at < v.at ? cur.at : v.at,
        score: cur.score !== undefined || v.score !== undefined ? Math.max(cur.score ?? 0, v.score ?? 0) : undefined,
        of: cur.of ?? v.of,
      };
    if (done[k].score === undefined) delete done[k].score;
    if (done[k].of === undefined) delete done[k].of;
  }
  const activity: Record<string, number> = { ...a.activity };
  for (const [d, n] of Object.entries(b.activity)) activity[d] = Math.max(activity[d] || 0, n);
  const updatedAt = a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt;
  const other = newer === a ? b : a;
  return { v: 1, profile: { ...newer.profile, handle: newer.profile.handle || other.profile.handle }, done, activity, updatedAt };
}

// ---------- derived numbers ----------

export function points(s: State): number {
  let total = 0;
  for (const [key, e] of Object.entries(s.done)) {
    if (key.startsWith('a:')) total += POINTS.article;
    else if (key.startsWith('q:')) total += (e.score || 0) * POINTS.quizCorrect;
    else if (key === 'placement') total += POINTS.placement;
    else if (key.startsWith('py:')) total += pointsForPyKey(key);
    else if (key.startsWith('p:')) {
      const item = ALL_ITEMS.find(i => i.key === key.slice(2));
      if (item) total += pointsForItem(item);
    }
  }
  return total;
}

export function streaks(activity: Record<string, number>, today = dayKey()): { current: number; longest: number } {
  const days = Object.keys(activity).filter(d => activity[d] > 0).sort();
  let longest = 0;
  let run = 0;
  let prev = '';
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  // The current streak survives until the end of today, so a streak from yesterday still counts.
  let current = 0;
  let cursor = activity[today] ? today : addDays(today, -1);
  while (activity[cursor] > 0) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest: Math.max(longest, current) };
}

const DSA_ARTICLE_KEYS = new Set(ARTICLES.map(a => keyFor.article(a.slug)));

/** Counts of finished work. `articles` and `quizzes` cover DSA and every subject module. */
export function counts(s: State) {
  const keys = Object.keys(s.done);
  const problemKeys = new Set(PROBLEMS.map(p => keyFor.item(p.key)));
  return {
    articles: keys.filter(k => k.startsWith('a:')).length,
    dsaArticles: keys.filter(k => DSA_ARTICLE_KEYS.has(k)).length,
    moduleArticles: keys.filter(k => k.startsWith('a:') && parseModuleKey(k)).length,
    moduleQuizzes: keys.filter(k => k.startsWith('q:') && parseModuleKey(k)).length,
    problems: keys.filter(k => problemKeys.has(k)).length,
    items: keys.filter(k => k.startsWith('p:')).length,
    quizzes: keys.filter(k => k.startsWith('q:')).length,
    python: keys.filter(k => k.startsWith('py:')).length,
  };
}

export function stepProgress(s: State, stepN: number) {
  const step = STEPS.find(x => x.n === stepN);
  if (!step) return { done: 0, total: 0 };
  const total = step.items.length;
  const done = step.items.filter(i => s.done[keyFor.item(i.key)]).length;
  return { done, total };
}

export interface Badge {
  id: string;
  name: string;
  desc: string;
  icon: string;
  earned: boolean;
}

export function badges(s: State, today = dayKey()): Badge[] {
  const c = counts(s);
  const { longest } = streaks(s.activity, today);
  const tagged = (tag: string) => PROBLEMS.filter(p => p.tags?.includes(tag));
  const allDone = (items: { key: string }[]) => items.length > 0 && items.every(i => s.done[keyFor.item(i.key)]);
  const quizScores = Object.entries(s.done).filter(([k]) => k.startsWith('q:')).map(([, e]) => e);
  const list: Omit<Badge, 'earned'>[] = [];
  const earned: Record<string, boolean> = {};
  const add = (id: string, name: string, desc: string, icon: string, ok: boolean) => {
    list.push({ id, name, desc, icon });
    earned[id] = ok;
  };
  add('first-step', 'First step', 'Finish anything on Korkai', '✦', Object.keys(s.done).length > 0);
  add('placed', 'Placed', 'Take the placement quiz', '◎', !!s.done['placement']);
  add('reader-5', 'Reader', 'Read 5 articles', '❏', c.articles >= 5);
  add('reader-all', 'Bookworm', `Read all ${ARTICLES.length} DSA articles`, '❐', c.dsaArticles >= ARTICLES.length);
  add('solver-10', 'Solver', 'Solve 10 problems', '✓', c.problems >= 10);
  add('solver-50', 'Grinder', 'Solve 50 problems', '✔', c.problems >= 50);
  add('solver-150', 'Problem crusher', 'Solve 150 problems', '★', c.problems >= 150);
  add('quiz-ace', 'Quiz ace', 'Score full marks on a quiz', '◆', quizScores.some(e => e.of && e.score === e.of));
  add('quiz-10', 'Quizzer', 'Take 10 quizzes', '◇', c.quizzes >= 10);
  add('streak-3', 'Warming up', 'A 3-day streak', '♨', longest >= 3);
  add('streak-7', 'On fire', 'A 7-day streak', '🔥', longest >= 7);
  add('streak-30', 'Unstoppable', 'A 30-day streak', '☄', longest >= 30);
  add('step-done', 'Step cleared', 'Finish every item in one step', '▲', STEPS.some(st => allDone(st.items)));
  add('blind75', 'Blind 75', 'Solve every Blind 75 problem', '⬢', allDone(tagged('blind75')));
  add('amazon', 'Amazon ready', 'Solve every Amazon-reported problem', '⬡', allDone(tagged('amazon')));
  // Subject modules
  const readAll = (id: string) => {
    const list = moduleArticles(id);
    return list.length > 0 && list.every(a => s.done[moduleKey.article(id, a.slug)]);
  };
  const touched = new Set<string>();
  for (const k of Object.keys(s.done)) {
    if (DSA_ARTICLE_KEYS.has(k)) touched.add('dsa');
    const m = parseModuleKey(k);
    if (m?.kind === 'article') touched.add(m.module);
  }
  const passed = Object.entries(s.done).filter(([k, e]) => parseModuleKey(k)?.kind === 'quiz' && e.of && (e.score ?? 0) >= e.of * 0.6).length;
  add('subject-cleared', 'Subject cleared', 'Read every article in one subject other than DSA', '▣', MODULE_CONTENT.some(m => readAll(m.id)));
  add('all-rounder', 'All-rounder', 'Read at least one article in 5 different subjects', '✺', touched.size >= 5);
  add('theory-buff', 'Theory buff', 'Pass 20 subject quizzes with 60% or more', '◈', passed >= 20);
  if (hasContent('hld')) add('system-thinker', 'System thinker', 'Read every system design article', '⌘', readAll('hld'));
  // Courses: one badge for each course in the learner's plan or already completed.
  const complete = MODULE_CONTENT.filter(m => courseStatus(s.done, m.id).complete).map(m => m.id);
  add('course-1', 'Course graduate', 'Complete a course: read every lesson and pass its final test', '🎓', complete.length >= 1);
  add('course-5', 'Five courses', 'Complete 5 courses', '✪', complete.length >= 5);
  const plan = s.profile.onboarded ? modulesFor(s.profile.roles, s.profile.extraModules).map(m => m.id) : [];
  for (const m of MODULE_CONTENT) {
    if (!plan.includes(m.id) && !complete.includes(m.id)) continue;
    const name = moduleInfo(m.id).short;
    add(`course:${m.id}`, `${name} course`, `Read every ${name} lesson and pass its final test`, '✓', complete.includes(m.id));
  }
  return list.map(b => ({ ...b, earned: earned[b.id] }));
}

/** Last `weeks` weeks of activity as columns of 7 days (Sunday first), oldest first. */
export function heatmap(activity: Record<string, number>, weeks = 26, today = dayKey()) {
  const [y, m, d] = today.split('-').map(Number);
  const todayDate = new Date(y, m - 1, d);
  const start = addDays(today, -(weeks - 1) * 7 - todayDate.getDay());
  const cols: { day: string; n: number; future: boolean }[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(start, w * 7 + i);
      col.push({ day, n: activity[day] || 0, future: day > today });
    }
    cols.push(col);
  }
  return cols;
}

/** Tidy a handle the user typed: lower case letters, numbers and dashes. */
export function cleanHandle(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
}

export function makeHandle(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'learner';
  return base + Math.floor(1000 + Math.random() * 9000);
}
