// The DSA learning path: 19 steps, each with its articles, problems and quizzes.
import pathData from '@/content/dsa/path.json';
import index from '@/content/generated/index.json';

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type Level = 'beginner' | 'intermediate' | 'advanced';

export interface PathItem {
  key: string;
  title: string;
  kind: 'problem' | 'concept';
  difficulty?: Difficulty;
  lc?: string;
  note?: string;
  tags?: string[];
}

export interface Step {
  n: number;
  id: string;
  title: string;
  blurb: string;
  items: PathItem[];
}

export interface ArticleMeta {
  slug: string;
  file: string;
  group: 'fundamentals' | 'patterns';
  order: number;
  title: string;
  summary: string;
  level: Level;
  minutes: number;
  problems: string[];
  viz: string[];
  quiz: number;
}

export const STEPS: Step[] = pathData.steps as Step[];
export const ARTICLES: ArticleMeta[] = index.articles as ArticleMeta[];

/** Which articles teach each step, in reading order. */
export const STEP_ARTICLES: Record<string, string[]> = {
  'basics-complexity-maths-and-recursion': ['how-to-think-like-a-programmer', 'time-and-space-complexity', 'language-toolkit-for-dsa', 'maths-for-dsa', 'number-theory', 'recursion'],
  'sorting-and-hashing': ['sorting', 'hashing-and-counting'],
  'arrays-easy': ['two-pointers'],
  'arrays-medium-and-hard': ['array-classics', 'prefix-sums', 'matrix-patterns', 'intervals', 'segment-and-fenwick-trees'],
  'binary-search': ['binary-search'],
  strings: ['string-matching'],
  'linked-list': ['linked-lists'],
  'recursion-and-backtracking': ['backtracking'],
  'bit-manipulation': ['bit-manipulation'],
  'stack-and-queue': ['stacks-and-monotonic-stack', 'queues-and-deques'],
  'sliding-window-and-two-pointers': ['sliding-window'],
  'heaps-and-priority-queues': ['heaps-and-top-k'],
  greedy: ['greedy'],
  'binary-trees': ['binary-tree-traversals'],
  'binary-search-trees': ['binary-search-trees'],
  graphs: ['graphs-bfs-dfs-topological-sort', 'union-find-and-shortest-paths', 'advanced-graphs'],
  'dynamic-programming': ['dynamic-programming', 'dp-on-sequences', 'dp-on-grids', 'knapsack-patterns', 'dp-on-strings', 'dp-state-machines-and-intervals'],
  tries: ['tries'],
  'design-style-data-structures': ['design-data-structures'],
};

/** The step each placement level starts at; earlier steps stay available as review. */
export const START_STEP: Record<Level, number> = { beginner: 1, intermediate: 4, advanced: 10 };

export const LEVEL_LABEL: Record<Level, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const TAG_LABEL: Record<string, string> = {
  amazon: 'Amazon',
  blind75: 'Blind 75',
  sde: 'Top 180',
};

export function articleBySlug(slug: string) {
  return ARTICLES.find(a => a.slug === slug);
}

export function stepArticles(step: Step): ArticleMeta[] {
  return (STEP_ARTICLES[step.id] || []).map(s => articleBySlug(s)).filter(Boolean) as ArticleMeta[];
}

export function stepForArticle(slug: string): Step | undefined {
  return STEPS.find(s => (STEP_ARTICLES[s.id] || []).includes(slug));
}

export const ALL_ITEMS: PathItem[] = STEPS.flatMap(s => s.items);
export const PROBLEMS: PathItem[] = ALL_ITEMS.filter(i => i.kind === 'problem');

export function itemByKey(key: string) {
  return ALL_ITEMS.find(i => i.key === key);
}

// Progress keys: one flat namespace shared by local storage and the database.
export const keyFor = {
  article: (slug: string) => `a:${slug}`,
  item: (key: string) => `p:${key}`,
  quiz: (slug: string) => `q:${slug}`,
};

export function leetcodeUrl(slug: string) {
  return `https://leetcode.com/problems/${slug}/`;
}

export function searchUrl(title: string) {
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(title + ' explained');
}

/** Minutes a learner usually needs for one item. Used by the planner. */
export function itemMinutes(item: PathItem): number {
  if (item.kind === 'concept') return 10;
  return item.difficulty === 'Easy' ? 20 : item.difficulty === 'Medium' ? 35 : 50;
}

export const POINTS = {
  article: 10,
  concept: 5,
  Easy: 10,
  Medium: 20,
  Hard: 30,
  quizCorrect: 4,
  placement: 20,
};

export function pointsForItem(item: PathItem) {
  if (item.kind === 'concept') return POINTS.concept;
  return POINTS[item.difficulty || 'Easy'];
}
