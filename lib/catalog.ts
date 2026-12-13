// The LearnD catalogue: shared modules, and the 9 roles built from them.
// A module is written once and reused by every role that needs it, so a user can
// combine any roles, companies and subjects freely.
import { hasContent, fallbackName } from './modules';

export type ModuleStatus = 'live' | 'soon';

export interface Module {
  id: string;
  name: string;
  short: string;
  blurb: string;
  /** 'live' once the module has at least one article (DSA is always live). Derived, never typed by hand. */
  status: ModuleStatus;
  /** Planned stage in which the module was scheduled; only shown while a module has no content. */
  stage: number;
}

const CATALOGUE: Omit<Module, 'status'>[] = [
  { id: 'dsa', name: 'Data structures and algorithms', short: 'DSA', stage: 1,
    blurb: 'Patterns, visual walkthroughs and a path of nearly 600 problems, from Big-O to dynamic programming.' },
  { id: 'dbms', name: 'Databases and SQL', short: 'DBMS', stage: 2,
    blurb: 'Relational model, SQL from SELECT to window functions, normal forms, transactions and indexes.' },
  { id: 'os', name: 'Operating systems', short: 'OS', stage: 2,
    blurb: 'Processes, threads, scheduling, synchronisation, deadlocks and memory.' },
  { id: 'cn', name: 'Computer networks', short: 'CN', stage: 2,
    blurb: 'OSI and TCP/IP, HTTP, DNS, TLS and what happens when you type a URL.' },
  { id: 'oop', name: 'Object-oriented programming', short: 'OOP', stage: 2,
    blurb: 'Classes, the four pillars, SOLID and common design patterns.' },
  { id: 'lld', name: 'Low-level design', short: 'LLD', stage: 3,
    blurb: 'Turning requirements into classes: parking lot, elevator, splitwise and more.' },
  { id: 'hld', name: 'System design', short: 'HLD', stage: 3,
    blurb: 'Scaling, caching, queues, databases at scale and classic design questions.' },
  { id: 'projects', name: 'Build it: app projects', short: 'Build it', stage: 3,
    blurb: 'Learn by building six small apps, from a URL shortener to search autocomplete, with checkpoints and code in four languages.' },
  { id: 'backend', name: 'Backend engineering', short: 'Backend', stage: 3,
    blurb: 'APIs, auth, caching, concurrency, testing and production readiness.' },
  { id: 'frontend', name: 'Frontend engineering', short: 'Frontend', stage: 3,
    blurb: 'JavaScript in depth, the browser, React, performance and accessibility.' },
  { id: 'mobile', name: 'Mobile development', short: 'Mobile', stage: 4,
    blurb: 'Android and iOS fundamentals, app lifecycle and mobile architecture.' },
  { id: 'data-eng', name: 'Data engineering', short: 'Data eng', stage: 4,
    blurb: 'Pipelines, warehouses, Spark, batch and streaming, data modelling.' },
  { id: 'analytics', name: 'Data analysis and statistics', short: 'Analytics', stage: 4,
    blurb: 'Statistics, A/B tests, SQL for analysis, metrics and product sense.' },
  { id: 'ml', name: 'Machine learning and AI', short: 'ML / AI', stage: 4,
    blurb: 'Classic ML, deep learning, LLMs, evaluation and ML system design.' },
  { id: 'devops', name: 'DevOps, cloud and SRE', short: 'DevOps', stage: 4,
    blurb: 'Linux, containers, Kubernetes, CI/CD, cloud services and reliability.' },
  { id: 'security', name: 'Security', short: 'Security', stage: 4,
    blurb: 'Web security, OWASP Top 10, cryptography basics, threat modelling.' },
  { id: 'testing', name: 'Testing and QA automation', short: 'QA', stage: 4,
    blurb: 'Test design, automation frameworks, API and performance testing.' },
  { id: 'product', name: 'Product and technical PM', short: 'Product', stage: 4,
    blurb: 'Product sense, prioritisation, metrics and working with engineering.' },
  { id: 'ai-agents', name: 'AI agents and LLM engineering', short: 'AI agents', stage: 4,
    blurb: 'LLM calls, tool calling, agent patterns, MCP integrations, evals and guardrails.' },
  { id: 'fde', name: 'Forward deployed engineering', short: 'FDE', stage: 4,
    blurb: 'Working inside customer systems: discovery, scoping, integrations, debugging and FDE interviews.' },
  { id: 'gtm', name: 'GTM engineering', short: 'GTM', stage: 4,
    blurb: 'CRM data and APIs, enrichment, lead scoring and routing, AI outreach and measurement.' },
  { id: 'aptitude', name: 'Aptitude and reasoning', short: 'Aptitude', stage: 2,
    blurb: 'Quant, logical reasoning and verbal sections of online assessments.' },
  { id: 'behavioural', name: 'Behavioural interviews', short: 'Behavioural', stage: 5,
    blurb: 'STAR stories, leadership principles and common HR questions.' },
];

export const MODULES: Module[] = CATALOGUE.map(m => ({ ...m, status: m.id === 'dsa' || hasContent(m.id) ? 'live' : 'soon' }));

/** True when the module has pages to open. */
export function isLive(id: string) {
  return id === 'dsa' || hasContent(id);
}

export interface Role {
  id: string;
  name: string;
  blurb: string;
  modules: string[];
  /** Optional focus subjects a learner can add to the role (for example backend for a software engineer). */
  focuses?: { module: string; label: string }[];
}

// Nine roles, kept few on purpose: overlapping titles share one role and pick a focus instead.
export const ROLES: Role[] = [
  { id: 'sde', name: 'Software engineer', blurb: 'Product engineering roles: SDE, backend, frontend, full stack, mobile and SDET.',
    modules: ['dsa', 'oop', 'dbms', 'os', 'cn', 'lld', 'hld', 'projects', 'aptitude', 'behavioural'],
    focuses: [
      { module: 'backend', label: 'Backend' },
      { module: 'frontend', label: 'Frontend' },
      { module: 'mobile', label: 'Mobile' },
      { module: 'testing', label: 'Testing and QA' },
    ] },
  { id: 'ai-engineer', name: 'AI engineer (agentic)', blurb: 'Building LLM features and agents: tools, RAG, MCP, evals and guardrails.',
    modules: ['dsa', 'ai-agents', 'ml', 'backend', 'dbms', 'hld', 'behavioural'] },
  { id: 'fde', name: 'Forward deployed engineer', blurb: 'Engineering at the customer: scoping, integrations and debugging other people\'s systems.',
    modules: ['dsa', 'fde', 'backend', 'dbms', 'ai-agents', 'cn', 'hld', 'behavioural'] },
  { id: 'gtm', name: 'GTM engineer', blurb: 'Code that finds and wins customers: CRM data, enrichment, scoring and AI outreach.',
    modules: ['gtm', 'dbms', 'analytics', 'ai-agents', 'backend', 'behavioural'] },
  { id: 'ml-engineer', name: 'ML engineer / data scientist', blurb: 'Models from data to production: statistics, classic ML, deep learning and ML systems.',
    modules: ['dsa', 'ml', 'analytics', 'dbms', 'hld', 'behavioural'] },
  { id: 'data-engineer', name: 'Data engineer', blurb: 'Pipelines, warehouses, Spark and streaming.',
    modules: ['dsa', 'dbms', 'data-eng', 'devops', 'hld', 'behavioural'] },
  { id: 'data-analyst', name: 'Data analyst', blurb: 'SQL, statistics, A/B tests and product metrics.',
    modules: ['dbms', 'analytics', 'aptitude', 'behavioural'] },
  { id: 'devops', name: 'Platform / DevOps / SRE', blurb: 'Linux, containers, Kubernetes, CI/CD, cloud and reliability.',
    modules: ['devops', 'os', 'cn', 'security', 'hld', 'dsa', 'behavioural'] },
  { id: 'security', name: 'Security engineer', blurb: 'Web and cloud security, threat modelling and secure design.',
    modules: ['security', 'cn', 'os', 'dsa', 'devops', 'behavioural'] },
];

// Roles from before the merge, and where a saved choice of one moves to.
const OLD_ROLES: Record<string, { role?: string; extra?: string[] }> = {
  backend: { role: 'sde', extra: ['backend'] },
  frontend: { role: 'sde', extra: ['frontend'] },
  fullstack: { role: 'sde', extra: ['frontend', 'backend'] },
  mobile: { role: 'sde', extra: ['mobile'] },
  qa: { role: 'sde', extra: ['testing'] },
  'data-scientist': { role: 'ml-engineer' },
  cloud: { role: 'devops' },
  tpm: { extra: ['product', 'hld', 'analytics'] },
};

/** Moves role ids saved before the merge to the current roles, keeping their subjects as extras. */
export function migrateRoles(roles: string[], extra: string[]): { roles: string[]; extraModules: string[] } {
  const r: string[] = [];
  const x = [...extra];
  for (const id of roles) {
    const old = OLD_ROLES[id];
    const to = old ? old.role : id;
    if (to && ROLES.some(role => role.id === to) && !r.includes(to)) r.push(to);
    for (const m of old?.extra || []) if (!x.includes(m)) x.push(m);
  }
  return { roles: r, extraModules: x };
}

/** Role names for saved ids, old ones included. */
export function roleName(id: string): string | undefined {
  const to = OLD_ROLES[id]?.role ?? id;
  return ROLES.find(r => r.id === to)?.name;
}

export interface Company { id: string; name: string; group: 'big-tech' | 'product-india' | 'services' }

export const COMPANIES: Company[] = [
  ...['Amazon', 'Google', 'Microsoft', 'Meta', 'Apple', 'Adobe', 'Atlassian', 'Uber', 'Walmart', 'Salesforce', 'Oracle', 'Goldman Sachs']
    .map(n => ({ id: slug(n), name: n, group: 'big-tech' as const })),
  ...['Flipkart', 'Swiggy', 'Zomato', 'Razorpay', 'PhonePe', 'Paytm', 'CRED', 'Meesho', 'Zepto', 'Freshworks', 'Zoho', 'InMobi']
    .map(n => ({ id: slug(n), name: n, group: 'product-india' as const })),
  ...['TCS', 'Infosys', 'Wipro', 'Accenture', 'Cognizant', 'Capgemini', 'HCLTech', 'Tech Mahindra']
    .map(n => ({ id: slug(n), name: n, group: 'services' as const })),
];

export const COMPANY_GROUPS: Record<Company['group'], string> = {
  'big-tech': 'Big tech',
  'product-india': 'Indian product companies',
  services: 'Service companies',
};

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function moduleById(id: string) {
  return MODULES.find(m => m.id === id);
}

/** The catalogue entry, or a plain one for a content folder the catalogue does not list. */
export function moduleInfo(id: string): Module {
  return moduleById(id) || { id, name: fallbackName(id), short: fallbackName(id), blurb: '', status: hasContent(id) ? 'live' : 'soon', stage: 0 };
}

/** The roles whose paths include a module. */
export function rolesUsing(id: string): Role[] {
  return ROLES.filter(r => r.modules.includes(id));
}

// A sensible study order for a role: fundamentals first, then the role's own subjects,
// then design, then aptitude and behavioural prep. Within a tier the role's own order holds.
const TIER: Record<string, number> = {
  dsa: 0, oop: 0, dbms: 0, os: 0, cn: 0,
  lld: 2, hld: 2,
  aptitude: 3,
  behavioural: 4,
};

export function roadmapFor(roleId: string): Module[] {
  const role = ROLES.find(r => r.id === roleId);
  if (!role) return [];
  const tier = (id: string) => TIER[id] ?? 1;
  return role.modules
    .map((id, i) => ({ id, i }))
    .sort((a, b) => tier(a.id) - tier(b.id) || a.i - b.i)
    .map(x => moduleById(x.id))
    .filter(Boolean) as Module[];
}

/** The modules a user studies: union of their roles' modules plus any picked by hand, in catalogue order. */
export function modulesFor(roleIds: string[], extra: string[] = []): Module[] {
  const wanted = new Set(extra);
  for (const r of ROLES) if (roleIds.includes(r.id)) r.modules.forEach(m => wanted.add(m));
  if (wanted.size === 0) MODULES.forEach(m => wanted.add(m.id));
  return MODULES.filter(m => wanted.has(m.id));
}

/** How the Courses page groups the catalogue. Every course belongs to one group. */
export const COURSE_GROUPS: { id: string; name: string; blurb: string; courses: string[] }[] = [
  { id: 'core', name: 'Core computer science', blurb: 'The fundamentals every software interview checks.', courses: ['dsa', 'oop', 'dbms', 'os', 'cn'] },
  { id: 'engineering', name: 'Software design and engineering', blurb: 'Designing, building, shipping and securing real systems.', courses: ['lld', 'hld', 'backend', 'frontend', 'mobile', 'testing', 'devops', 'security'] },
  { id: 'build', name: 'Learn by building', blurb: 'Small apps you build step by step, each one a system design question in miniature.', courses: ['projects'] },
  { id: 'data-ai', name: 'Data and AI', blurb: 'Machine learning, LLMs and agents, data pipelines and analysis.', courses: ['ai-agents', 'ml', 'data-eng', 'analytics'] },
  { id: 'field', name: 'Customer-facing and product roles', blurb: 'The newer roles that sit between engineering and customers.', courses: ['fde', 'gtm', 'product'] },
  { id: 'prep', name: 'Interview rounds', blurb: 'Aptitude tests and behavioural rounds.', courses: ['aptitude', 'behavioural'] },
];

export function courseGroup(id: string) {
  return COURSE_GROUPS.find(g => g.courses.includes(id));
}
