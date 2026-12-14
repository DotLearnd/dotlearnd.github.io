// Builds content/generated/index.json from the Markdown articles and quiz files.
// Runs before `next dev` and `next build` (see package.json), so pages and the
// planner share one list of articles without reading the file system in the browser.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = path.join(root, 'content/dsa/articles');
const qdir = path.join(root, 'content/dsa/quizzes');

export function parseFrontmatter(src) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(src);
  if (!m) return { data: {}, body: src };
  const data = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    data[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { data, body: src.slice(m[0].length) };
}

const articles = [];
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort()) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  const { data, body } = parseFrontmatter(src);
  const fm = /^([fp])(\d+)-(.+)\.md$/.exec(file);
  if (!fm) throw new Error('bad article file name ' + file);
  const slug = fm[3];
  const qfile = path.join(qdir, slug + '.json');
  const quiz = fs.existsSync(qfile) ? JSON.parse(fs.readFileSync(qfile, 'utf8')) : [];
  for (const [i, q] of quiz.entries()) {
    if (!q.q || !Array.isArray(q.options) || q.answer < 0 || q.answer >= q.options.length)
      throw new Error(`bad quiz question ${slug} #${i}`);
  }
  articles.push({
    slug,
    file,
    group: fm[1] === 'f' ? 'fundamentals' : 'patterns',
    order: Number(fm[2]),
    title: data.title,
    summary: data.summary || '',
    level: data.level || 'beginner',
    minutes: Number(data.minutes) || 10,
    problems: (data.problems || '').split(',').map(s => s.trim()).filter(Boolean),
    viz: [...body.matchAll(/^:::viz\s+([\w-]+)\s*$/gm)].map(x => x[1]),
    quiz: quiz.length,
  });
}
fs.mkdirSync(path.join(root, 'content/generated'), { recursive: true });
fs.writeFileSync(path.join(root, 'content/generated/index.json'), JSON.stringify({ articles }, null, 1));
console.log(`content: ${articles.length} articles, ${articles.reduce((a, b) => a + b.quiz, 0)} quiz questions`);

// ---------- subject modules and company guides ----------
// content/modules/<id>/ holds module.json, articles/<slug>.md and quizzes/<slug>.json.
// Writers fill these folders over time, so anything missing or half-written is skipped
// here (scripts/check-modules.ts reports the problems). Folders whose names start with
// "_" are scratch space and are left out, unless KORKAI_SAMPLES=1 is set (used to try
// the engine with a sample module).
const modRoot = path.join(root, 'content/modules');
const withSamples = process.env.KORKAI_SAMPLES === '1';
const visible = name => !name.startsWith('.') && (withSamples || !name.startsWith('_'));
const LEVELS = ['beginner', 'intermediate', 'advanced'];

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

const modules = [];
// Free reading links from each lesson's "## Further reading" list, gathered per course so
// a course page can show its blogs and docs in one place.
const reading = {};
function furtherReading(body) {
  const m = /^## Further reading\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(body);
  if (!m) return [];
  const out = [];
  for (const x of m[1].matchAll(/^[-*]\s+\[([^\]]+)\]\((https:\/\/[^)\s]+)\)(.*)$/gm)) {
    out.push({ title: x[1].trim(), url: x[2], note: x[3].replace(/^[\s,.:;-]+/, '').replace(/\.$/, '').trim() });
  }
  return out;
}
const modDirs = fs.existsSync(modRoot)
  ? fs.readdirSync(modRoot).filter(d => visible(d) && d !== 'dsa' && fs.statSync(path.join(modRoot, d)).isDirectory()).sort()
  : [];
for (const id of modDirs) {
  const dirPath = path.join(modRoot, id);
  const mod = readJson(path.join(dirPath, 'module.json'));
  if (!mod || !Array.isArray(mod.sections)) continue;
  const seen = new Set();
  const sections = [];
  for (const s of mod.sections) {
    if (!s || !Array.isArray(s.articles)) continue;
    const list = [];
    for (const slug of s.articles) {
      if (typeof slug !== 'string' || seen.has(slug) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) continue;
      const file = path.join(dirPath, 'articles', slug + '.md');
      if (!fs.existsSync(file)) continue;
      seen.add(slug);
      const { data, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
      for (const r of furtherReading(body)) {
        const list = (reading[id] ||= []);
        if (!list.some(x => x.url === r.url)) list.push({ ...r, lesson: slug });
      }
      const quiz = readJson(path.join(dirPath, 'quizzes', slug + '.json'));
      list.push({
        slug,
        title: data.title || slug.replace(/-/g, ' '),
        summary: data.summary || '',
        level: LEVELS.includes(data.level) ? data.level : 'beginner',
        minutes: Number(data.minutes) || 10,
        quiz: Array.isArray(quiz) ? quiz.length : 0,
        diagrams: [...body.matchAll(/^```(seq|flow)\s*$/gm)].length,
      });
    }
    if (list.length) sections.push({ title: String(s.title || 'Articles'), blurb: String(s.blurb || ''), articles: list });
  }
  if (sections.length) modules.push({ id, sections });
}
fs.writeFileSync(path.join(root, 'content/generated/modules.json'), JSON.stringify({ modules }, null, 1));
fs.writeFileSync(path.join(root, 'content/generated/reading.json'), JSON.stringify({ reading }, null, 1));

const compRoot = path.join(root, 'content/companies');
const companies = [];
if (fs.existsSync(compRoot)) {
  for (const file of fs.readdirSync(compRoot).filter(f => f.endsWith('.md') && visible(f)).sort()) {
    const { data } = parseFrontmatter(fs.readFileSync(path.join(compRoot, file), 'utf8'));
    const id = file.replace(/\.md$/, '');
    if (!data.name) continue;
    companies.push({
      id,
      name: data.name,
      group: data.group || '',
      summary: data.summary || '',
      updated: data.updated || '',
      roles: (data.roles || '').split(',').map(s => s.trim()).filter(Boolean),
    });
  }
}
fs.writeFileSync(path.join(root, 'content/generated/companies.json'), JSON.stringify({ companies }, null, 1));
const modArticles = modules.reduce((a, m) => a + m.sections.reduce((b, s) => b + s.articles.length, 0), 0);
console.log(`content: ${modules.length} subject module(s) with ${modArticles} articles, ${companies.length} company guide(s)`);
