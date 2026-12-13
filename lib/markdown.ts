// Server-side (build-time) rendering of LearnD articles.
// Markdown becomes a list of segments: plain HTML, tabbed code groups, visualizers
// (DSA) and animated diagrams (```seq and ```flow blocks, used by subject modules).
import fs from 'node:fs';
import path from 'node:path';
import { Marked, type Token, type Tokens } from 'marked';
import hljs from 'highlight.js/lib/core';
import python from 'highlight.js/lib/languages/python';
import cpp from 'highlight.js/lib/languages/cpp';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import sql from 'highlight.js/lib/languages/sql';
import bash from 'highlight.js/lib/languages/bash';
import yaml from 'highlight.js/lib/languages/yaml';
import json from 'highlight.js/lib/languages/json';
import http from 'highlight.js/lib/languages/http';
import typescript from 'highlight.js/lib/languages/typescript';
import kotlin from 'highlight.js/lib/languages/kotlin';
import swift from 'highlight.js/lib/languages/swift';
import go from 'highlight.js/lib/languages/go';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import plaintext from 'highlight.js/lib/languages/plaintext';
import xml from 'highlight.js/lib/languages/xml';
import type { ArticleMeta } from './dsa';
import { parseSeq, parseFlow, type SeqDiagram, type FlowDiagram } from './diagram';
import type { Q } from '@/components/Quiz';

hljs.registerLanguage('python', python);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('java', java);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('json', json);
hljs.registerLanguage('http', http);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('kotlin', kotlin);
hljs.registerLanguage('swift', swift);
hljs.registerLanguage('go', go);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('plaintext', plaintext);
hljs.registerLanguage('xml', xml);
hljs.registerAliases(['html'], { languageName: 'xml' });
hljs.registerAliases(['text', 'txt'], { languageName: 'plaintext' });

export const CODE_LANGS = ['python', 'cpp', 'java', 'javascript'] as const;

export type Segment =
  | { kind: 'html'; html: string }
  | { kind: 'code'; blocks: { lang: string; html: string; raw: string }[] }
  | { kind: 'viz'; id: string }
  | { kind: 'diagram'; diagram: SeqDiagram | FlowDiagram };

export const DIAGRAM_LANGS = ['seq', 'flow'] as const;

export interface Heading {
  id: string;
  text: string;
  depth: number;
}

function decodeEntities(s: string) {
  return s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function highlight(code: string, lang: string) {
  if (hljs.getLanguage(lang)) return hljs.highlight(code, { language: lang }).value;
  return escapeHtml(code);
}

function makeMarked(headings: Heading[]) {
  const m = new Marked();
  m.use({
    renderer: {
      heading(this: any, { tokens, depth, text }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        let id = slugify(text);
        let n = 2;
        while (headings.some(h => h.id === id)) id = `${slugify(text)}-${n++}`;
        headings.push({ id, text: decodeEntities(inner.replace(/<[^>]+>/g, '')), depth });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
      },
      link(this: any, { href, title, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        const external = /^https?:\/\//.test(href);
        const t = title ? ` title="${escapeHtml(title)}"` : '';
        return external
          ? `<a href="${escapeHtml(href)}"${t} target="_blank" rel="noopener noreferrer">${inner}<span class="ext" aria-hidden="true">↗</span></a>`
          : `<a href="${escapeHtml(href)}"${t}>${inner}</a>`;
      },
      code({ text, lang }: Tokens.Code) {
        const l = (lang || 'text').trim();
        return `<pre class="code single"><code class="hljs lang-${escapeHtml(l)}">${highlight(text, l)}</code></pre>\n`;
      },
      table(this: any, token: Tokens.Table) {
        const head = token.header.map(c => `<th${c.align ? ` style="text-align:${c.align}"` : ''}>${this.parser.parseInline(c.tokens)}</th>`).join('');
        const body = token.rows
          .map(r => '<tr>' + r.map(c => `<td${c.align ? ` style="text-align:${c.align}"` : ''}>${this.parser.parseInline(c.tokens)}</td>`).join('') + '</tr>')
          .join('');
        return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>\n`;
      },
    },
  });
  return m;
}

export function renderMarkdown(body: string): { segments: Segment[]; headings: Heading[] } {
  const headings: Heading[] = [];
  const marked = makeMarked(headings);
  const tokens = marked.lexer(body);
  const segments: Segment[] = [];
  let pending: Token[] = [];
  const flush = () => {
    if (!pending.length) return;
    const list = Object.assign(pending, { links: (tokens as any).links });
    segments.push({ kind: 'html', html: marked.parser(list as any) });
    pending = [];
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'paragraph') {
      const m = /^:::viz\s+([\w-]+)\s*$/.exec(t.text.trim());
      if (m) {
        flush();
        segments.push({ kind: 'viz', id: m[1] });
        continue;
      }
    }
    if (t.type === 'code' && (t.lang === 'seq' || t.lang === 'flow')) {
      // An animated diagram. If it cannot be read, show its source so the page still works
      // (scripts/check-modules.ts and the tests report the error).
      try {
        const diagram = t.lang === 'seq' ? parseSeq(t.text) : parseFlow(t.text);
        flush();
        segments.push({ kind: 'diagram', diagram });
        continue;
      } catch {
        /* falls through to a plain code block */
      }
    }
    if (t.type === 'code' && (CODE_LANGS as readonly string[]).includes(t.lang || '')) {
      flush();
      const blocks: { lang: string; html: string; raw: string }[] = [];
      let j = i;
      while (j < tokens.length) {
        const c = tokens[j];
        if (c.type === 'space') { j++; continue; }
        if (c.type !== 'code' || !(CODE_LANGS as readonly string[]).includes(c.lang || '')) break;
        if (blocks.some(b => b.lang === c.lang)) break; // a second python block starts a new group
        blocks.push({ lang: c.lang!, html: highlight(c.text, c.lang!), raw: c.text });
        j++;
      }
      segments.push({ kind: 'code', blocks });
      i = j - 1;
      continue;
    }
    pending.push(t);
  }
  flush();
  return { segments, headings };
}

const ARTICLE_DIR = path.join(process.cwd(), 'content/dsa/articles');

export function loadArticle(meta: ArticleMeta) {
  const src = fs.readFileSync(path.join(ARTICLE_DIR, meta.file), 'utf8');
  const body = src.replace(/^---\n[\s\S]*?\n---\n?/, '');
  return renderMarkdown(body);
}

export function loadQuiz(slug: string) {
  const file = path.join(process.cwd(), 'content/dsa/quizzes', `${slug}.json`);
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, 'utf8')) as { q: string; options: string[]; answer: number; why: string }[];
}

// ---------- subject modules ----------

const MODULE_DIR = path.join(process.cwd(), 'content/modules');

export function stripFrontmatter(src: string) {
  return src.replace(/^---\n[\s\S]*?\n---\n?/, '');
}

/** Renders content/modules/<module>/articles/<slug>.md. */
export function loadModuleArticle(module: string, slug: string) {
  const src = fs.readFileSync(path.join(MODULE_DIR, module, 'articles', `${slug}.md`), 'utf8');
  return renderMarkdown(stripFrontmatter(src));
}

/** The raw Markdown body of a module article (used by tests and the checker). */
export function moduleArticleSource(module: string, slug: string) {
  return stripFrontmatter(fs.readFileSync(path.join(MODULE_DIR, module, 'articles', `${slug}.md`), 'utf8'));
}

/** content/modules/<module>/quizzes/<slug>.json; only well-formed questions are kept, so a half-written quiz never breaks a page. */
export function loadModuleQuiz(module: string, slug: string): Q[] {
  const file = path.join(MODULE_DIR, module, 'quizzes', `${slug}.json`);
  if (!fs.existsSync(file)) return [];
  let raw: unknown;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; }
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (q): q is Q =>
      q && typeof q.q === 'string' && Array.isArray(q.options) && q.options.length >= 2 &&
      Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length,
  ).map(q => ({ q: q.q, options: q.options.map(String), answer: q.answer, why: String(q.why || ''), ...(q.code ? { code: String(q.code) } : {}) }));
}
