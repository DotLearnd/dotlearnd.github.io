import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MODULE_CONTENT, allModuleArticles, liveModuleIds, PLACEHOLDER, moduleRouteParams, articleRouteParams, moduleArticle, moduleNeighbours, moduleKey, parseModuleKey, startArticle, type ModuleContent } from '../lib/modules';
import { MODULES, isLive, roadmapFor, ROLES } from '../lib/catalog';
import { loadModuleArticle, loadModuleQuiz, moduleArticleSource, renderMarkdown, highlight, CODE_LANGS } from '../lib/markdown';
import { parseSeq, parseFlow } from '../lib/diagram';
import { emptyState, markDone, badges, counts, points, type State } from '../lib/progress';
import { buildPlan, interleave, theoryWork, type PlanEntry } from '../lib/planner';

// These tests run on whatever modules exist when they run, so they never depend on slugs.

test('every module article renders, with complete code tab groups', () => {
  for (const a of allModuleArticles) {
    const { segments, headings } = loadModuleArticle(a.module, a.slug);
    assert.ok(segments.length > 0, `${a.module}/${a.slug} renders`);
    assert.ok(headings.every(h => h.depth >= 2), `${a.module}/${a.slug} uses ## and ### headings`);
    for (const g of segments) {
      if (g.kind === 'code' && g.blocks.length > 1) assert.deepEqual(g.blocks.map(b => b.lang), [...CODE_LANGS], `${a.module}/${a.slug} code group order`);
      assert.notEqual(g.kind, 'viz', `${a.module}/${a.slug}: visualizers are for DSA only`);
    }
  }
});

test('every seq and flow block parses and becomes a diagram', () => {
  for (const a of allModuleArticles) {
    const src = moduleArticleSource(a.module, a.slug);
    const fences = [...src.matchAll(/^```(seq|flow)[^\n]*\n([\s\S]*?)^```\s*$/gm)];
    for (const f of fences) {
      const where = `${a.module}/${a.slug} (${f[1]})`;
      assert.doesNotThrow(() => (f[1] === 'seq' ? parseSeq(f[2]) : parseFlow(f[2])), where);
    }
    const drawn = loadModuleArticle(a.module, a.slug).segments.filter(s => s.kind === 'diagram').length;
    assert.equal(drawn, fences.length, `${a.module}/${a.slug} diagrams rendered`);
    assert.equal(a.diagrams, fences.length, `${a.module}/${a.slug} diagram count in the index`);
  }
});

test('every module quiz is valid', () => {
  for (const a of allModuleArticles) {
    const file = path.join(process.cwd(), 'content/modules', a.module, 'quizzes', `${a.slug}.json`);
    if (!fs.existsSync(file)) continue; // the content checker reports missing quizzes
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(Array.isArray(raw), `${a.module}/${a.slug} quiz is a list`);
    for (const [i, q] of raw.entries()) {
      const where = `${a.module}/${a.slug} question ${i + 1}`;
      assert.ok(typeof q.q === 'string' && q.q.length > 0, where);
      assert.equal(q.options.length, 4, where);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, where);
      assert.ok(typeof q.why === 'string' && q.why.length > 0, where);
    }
    assert.equal(loadModuleQuiz(a.module, a.slug).length, raw.length, `${a.module}/${a.slug} loader keeps every question`);
    assert.equal(a.quiz, raw.length, `${a.module}/${a.slug} quiz count in the index`);
  }
});

test('module routes: only modules with content, never DSA, every article reachable', () => {
  const mods = moduleRouteParams().map(p => p.module);
  if (!liveModuleIds.length) {
    // a static export needs one page per route: a placeholder that renders "not found"
    assert.deepEqual(mods, [PLACEHOLDER]);
    assert.deepEqual(articleRouteParams(), [{ module: PLACEHOLDER, slug: PLACEHOLDER }]);
    assert.equal(moduleArticle(PLACEHOLDER, PLACEHOLDER), undefined);
    return;
  }
  assert.deepEqual(mods, liveModuleIds);
  assert.equal(new Set(mods).size, mods.length);
  assert.ok(!mods.includes('dsa'));
  if (process.env.KORKAI_SAMPLES !== '1') assert.ok(mods.every(m => !m.startsWith('_')), 'scratch folders are not published');
  for (const m of MODULE_CONTENT) assert.ok(m.sections.length > 0 && m.sections.every(s => s.articles.length > 0), m.id);
  const arts = articleRouteParams();
  assert.equal(arts.length, allModuleArticles.length);
  assert.equal(new Set(arts.map(p => `${p.module}/${p.slug}`)).size, arts.length);
  for (const p of arts) {
    assert.ok(mods.includes(p.module), p.module);
    assert.ok(moduleArticle(p.module, p.slug), `${p.module}/${p.slug}`);
  }
  // prev/next walk the whole module in order
  for (const id of mods) {
    const list = allModuleArticles.filter(a => a.module === id);
    for (let i = 0; i < list.length; i++) {
      const { prev, next } = moduleNeighbours(id, list[i].slug);
      assert.equal(prev?.slug, list[i - 1]?.slug);
      assert.equal(next?.slug, list[i + 1]?.slug);
    }
  }
});

test('catalogue status follows content', () => {
  for (const m of MODULES) {
    if (m.id === 'dsa') assert.equal(m.status, 'live');
    else assert.equal(m.status, liveModuleIds.includes(m.id) ? 'live' : 'soon', m.id);
    assert.equal(isLive(m.id), m.status === 'live');
  }
});

test('role roadmaps keep every module and put fundamentals first', () => {
  for (const r of ROLES) {
    const order = roadmapFor(r.id).map(m => m.id);
    assert.deepEqual([...order].sort(), [...r.modules].sort(), r.id);
    const b = order.indexOf('behavioural');
    if (b >= 0) assert.equal(b, order.length - 1, `${r.id}: behavioural last`);
  }
  assert.deepEqual(roadmapFor('sde').slice(0, 5).map(m => m.id), ['dsa', 'oop', 'dbms', 'os', 'cn']);
});

test('extra highlight languages and diagram fences render', () => {
  for (const l of ['sql', 'bash', 'yaml', 'json', 'http', 'typescript', 'kotlin', 'swift', 'go', 'dockerfile', 'text'])
    assert.doesNotThrow(() => highlight('SELECT 1;', l), l);
  assert.match(highlight('SELECT id FROM t;', 'sql'), /hljs-keyword/);
  const { segments } = renderMarkdown('Intro\n\n```seq\nA -> B: hi\nB --> A: ok\n```\n\n```flow\nX -> Y -> Z: go\nZ -> X: back\n```\n\nEnd');
  const ds = segments.filter(s => s.kind === 'diagram');
  assert.equal(ds.length, 2);
  // a broken block falls back to plain code instead of breaking the page
  const broken = renderMarkdown('```seq\nnot a message\n```');
  assert.equal(broken.segments.filter(s => s.kind === 'diagram').length, 0);
  assert.equal(broken.segments[0].kind, 'html');
});

test('module progress keys', () => {
  assert.equal(moduleKey.article('dbms', 'indexes'), 'a:dbms/indexes');
  assert.equal(moduleKey.quiz('dbms', 'indexes'), 'q:dbms/indexes');
  assert.deepEqual(parseModuleKey('q:dbms/indexes'), { kind: 'quiz', module: 'dbms', slug: 'indexes' });
  assert.equal(parseModuleKey('a:binary-search'), null);
  assert.equal(parseModuleKey('p:two-sum'), null);
});

// ---------- progress and badges ----------

const at = new Date('2026-12-10T10:00:00');

test('module articles and quizzes count toward points, counts and streaks', () => {
  let s = markDone(emptyState(), moduleKey.article('dbms', 'x'), at);
  s = markDone(s, moduleKey.quiz('dbms', 'x'), at, { score: 5, of: 6 });
  const c = counts(s);
  assert.equal(c.articles, 1);
  assert.equal(c.moduleArticles, 1);
  assert.equal(c.dsaArticles, 0);
  assert.equal(c.quizzes, 1);
  assert.equal(points(s), 10 + 5 * 4);
  assert.equal(s.activity['2026-12-10'], 2);
});

test('all-rounder and theory buff badges', () => {
  let s = emptyState();
  for (const m of ['dbms', 'os', 'cn', 'oop']) s = markDone(s, moduleKey.article(m, 'a'), at);
  const earned = (st: State) => Object.fromEntries(badges(st, '2026-12-10').map(b => [b.id, b.earned]));
  assert.equal(earned(s)['all-rounder'], false);
  s = markDone(s, 'a:binary-search', at); // DSA counts as one subject
  assert.equal(earned(s)['all-rounder'], true);
  assert.equal(earned(s)['reader-all'], false);
  let t = emptyState();
  for (let i = 0; i < 19; i++) t = markDone(t, moduleKey.quiz('os', `s${i}`), at, { score: 4, of: 6 });
  t = markDone(t, moduleKey.quiz('os', 'low'), at, { score: 3, of: 6 }); // 50%: does not count
  assert.equal(earned(t)['theory-buff'], false);
  t = markDone(t, moduleKey.quiz('os', 's19'), at, { score: 6, of: 6 });
  assert.equal(earned(t)['theory-buff'], true);
});

test('subject cleared and system thinker follow the content', () => {
  const b = badges(emptyState(), '2026-12-10');
  assert.ok(b.some(x => x.id === 'subject-cleared'));
  assert.equal(b.some(x => x.id === 'system-thinker'), liveModuleIds.includes('hld'));
  const m = MODULE_CONTENT[0];
  if (!m) return;
  let s = emptyState();
  for (const sec of m.sections) for (const a of sec.articles) s = markDone(s, moduleKey.article(m.id, a.slug), at);
  assert.equal(badges(s, '2026-12-10').find(x => x.id === 'subject-cleared')?.earned, true);
});

test('start here skips to the reader level, then falls back', () => {
  const m = MODULE_CONTENT[0];
  if (!m) return;
  const list = allModuleArticles.filter(a => a.module === m.id);
  assert.equal(startArticle({}, m.id, 'beginner')?.slug, list[0].slug);
  const adv = list.find(a => a.level === 'advanced');
  if (adv) assert.equal(startArticle({}, m.id, 'advanced')?.slug, adv.slug);
  const done: Record<string, unknown> = {};
  for (const a of list) done[moduleKey.article(m.id, a.slug)] = { at: '' };
  assert.equal(startArticle(done, m.id, 'beginner')?.slug, list[0].slug); // all read: start again
});

// ---------- planner: theory mixed with DSA ----------

const FIXTURE: ModuleContent[] = [
  {
    id: 'dbms',
    sections: [
      { title: 'Foundations', blurb: '', articles: [
        { slug: 'relational-model', title: 'Relational model', summary: '', level: 'beginner', minutes: 12, quiz: 6, diagrams: 0 },
        { slug: 'sql-basics', title: 'SQL basics', summary: '', level: 'beginner', minutes: 14, quiz: 6, diagrams: 1 },
      ] },
      { title: 'Going deeper', blurb: '', articles: [
        { slug: 'indexes', title: 'Indexes', summary: '', level: 'intermediate', minutes: 15, quiz: 6, diagrams: 1 },
        { slug: 'mvcc', title: 'MVCC internals', summary: '', level: 'advanced', minutes: 18, quiz: 6, diagrams: 1 },
      ] },
    ],
  },
  {
    id: 'os',
    sections: [
      { title: 'Processes', blurb: '', articles: [
        { slug: 'processes', title: 'Processes and threads', summary: '', level: 'beginner', minutes: 12, quiz: 0, diagrams: 0 },
        { slug: 'schedulers', title: 'Schedulers', summary: '', level: 'advanced', minutes: 16, quiz: 6, diagrams: 0 },
      ] },
    ],
  },
  { id: 'hld', sections: [{ title: 'Basics', blurb: '', articles: [{ slug: 'scaling', title: 'Scaling', summary: '', level: 'beginner', minutes: 10, quiz: 6, diagrams: 2 }] }] },
];

function learner(p: Partial<State['profile']>): State {
  const s = emptyState();
  s.profile = { ...s.profile, onboarded: true, level: 'beginner', ...p };
  return s;
}

test('theory work follows the learner modules in module and section order', () => {
  const s = learner({ roles: ['data-analyst'] }); // dbms, analytics, aptitude, behavioural
  const t = theoryWork(s, '', FIXTURE);
  assert.ok(t.every(e => e.module === 'dbms'), 'only the learner modules');
  assert.deepEqual(t.filter(e => e.type === 'article').map(e => e.key), ['a:dbms/relational-model', 'a:dbms/sql-basics', 'a:dbms/indexes', 'a:dbms/mvcc']);
  assert.equal(t[1].key, 'q:dbms/relational-model', 'quiz follows its article');
  assert.equal(t[0].moduleName, 'Databases and SQL');
  assert.equal(t[0].href, '/learn/dbms/relational-model/');
  // extra modules are added; DSA is never planned twice
  const extra = theoryWork(learner({ roles: ['data-analyst'], extraModules: ['os', 'dsa'] }), '', FIXTURE);
  assert.ok(extra.some(e => e.module === 'os'));
  assert.ok(extra.every(e => e.module !== 'dsa'));
  // finished work leaves
  const read = markDone(s, 'a:dbms/relational-model', at);
  assert.ok(!theoryWork(read, '', FIXTURE).some(e => e.key === 'a:dbms/relational-model'));
});

test('a typical day mixes DSA and theory, about one theory item per two DSA items', () => {
  const s = learner({ roles: ['sde'], dailyHours: 3, interviewDate: '2027-09-01' });
  const plan = buildPlan(s, '2026-12-11', { modules: FIXTURE });
  assert.equal(plan.focused, false);
  const first = plan.days[0].entries;
  assert.ok(first.some(e => e.module), 'day one has theory');
  assert.ok(first.some(e => !e.module), 'day one has DSA');
  const all = plan.days.flatMap(d => d.entries);
  const head = all.slice(0, 18);
  const theoryUnits = head.filter(e => e.module && e.type === 'article').length;
  const dsa = head.filter(e => !e.module).length;
  assert.ok(theoryUnits >= 3 && dsa >= 2 * theoryUnits - 2 && dsa <= 2 * theoryUnits + 4, `mix: ${theoryUnits} theory, ${dsa} DSA`);
  // theory keeps module and section order (sde: oop, dbms, os, cn, lld, hld …; catalogue order)
  const order = all.filter(e => e.module && e.type === 'article').map(e => e.key);
  assert.deepEqual(order, ['a:dbms/relational-model', 'a:dbms/sql-basics', 'a:dbms/indexes', 'a:dbms/mvcc', 'a:os/processes', 'a:os/schedulers', 'a:hld/scaling']);
  for (const d of plan.days) assert.ok(d.minutes <= 180 || d.entries.length === 1);
});

test('focus mode keeps beginner and intermediate theory and drops advanced theory', () => {
  const s = learner({ roles: ['sde'], dailyHours: 1, interviewDate: '2026-12-17' });
  const plan = buildPlan(s, '2026-12-11', { modules: FIXTURE });
  assert.equal(plan.focused, true);
  const roomy = buildPlan(learner({ roles: ['sde'], dailyHours: 8, interviewDate: '2029-12-17' }), '2026-12-11', { modules: FIXTURE, horizon: 5000 });
  const keptAll = roomy.days.flatMap(d => d.entries).filter(e => e.module);
  assert.ok(keptAll.some(e => e.level === 'advanced'), 'advanced theory is planned when there is time');
  // In focus mode the plan's scope (all days up to the interview) holds no advanced theory.
  const focusedWork = interleave([], theoryWork(s, '', FIXTURE)).filter(e => e.level !== 'advanced');
  const planned = plan.days.flatMap(d => d.entries).filter(e => e.module);
  assert.ok(planned.every(e => e.level !== 'advanced'));
  assert.ok(planned.length > 0 && planned.every(e => focusedWork.some(f => f.key === e.key)));
});

test('interleave pairs each article with its quiz and keeps leftovers', () => {
  const d = (k: string): PlanEntry => ({ type: 'item', key: `p:${k}`, title: k, minutes: 20, href: '', stepTitle: '' });
  const th = (k: string, type: 'article' | 'quiz'): PlanEntry => ({ type, key: `${type === 'article' ? 'a' : 'q'}:m/${k}`, title: k, minutes: 10, href: '', stepTitle: '', module: 'm', level: 'beginner' });
  const out = interleave([d('1'), d('2'), d('3'), d('4'), d('5')], [th('x', 'article'), th('x', 'quiz'), th('y', 'article'), th('z', 'article'), th('w', 'quiz')]);
  assert.deepEqual(out.map(e => e.key), ['p:1', 'p:2', 'a:m/x', 'q:m/x', 'p:3', 'p:4', 'a:m/y', 'p:5', 'a:m/z', 'q:m/w']);
  assert.deepEqual(interleave([], []), []);
});
