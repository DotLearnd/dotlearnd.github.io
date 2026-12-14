// Daily puzzles: three small, interactive puzzles a day, the same for everyone on the same date.
// Everything here is pure and seeded by the date, so a day's puzzles never change and tests can
// check every answer. The page that plays them is components/DailyPuzzles.tsx.

export type PuzzleKind = 'guess' | 'trace' | 'grid' | 'order' | 'bits' | 'bug';

interface Base {
  id: string;
  kind: PuzzleKind;
  title: string;
  /** One line on the skill it trains. */
  skill: string;
  prompt: string;
  explain: string;
}
export interface GuessPuzzle extends Base { kind: 'guess'; lo: number; hi: number; target: number; par: number }
export interface TracePuzzle extends Base { kind: 'trace'; code: string; options: string[]; answer: number }
export interface GridPuzzle extends Base { kind: 'grid'; grid: number[][]; answer: number }
export interface OrderPuzzle extends Base { kind: 'order'; items: string[]; answer: string[]; graph?: { nodes: string[]; edges: [string, string][] }; listing?: string }
export interface BitsPuzzle extends Base { kind: 'bits'; a: number; b: number; op: 'AND' | 'OR' | 'XOR'; target: number }
export interface BugPuzzle extends Base { kind: 'bug'; lines: string[]; answer: number }
export type Puzzle = GuessPuzzle | TracePuzzle | GridPuzzle | OrderPuzzle | BitsPuzzle | BugPuzzle;

/** How a puzzle went: right first time, right after a miss, or not solved. */
export type Outcome = 'first' | 'solved' | 'missed';

export const PUZZLE_EPOCH = '2026-12-13';
export const KINDS: PuzzleKind[] = ['guess', 'trace', 'grid', 'order', 'bits', 'bug'];

// ---------- seeded randomness ----------

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function rng(seed: string) {
  let a = hashString(seed) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)];
  const shuffle = <T,>(xs: readonly T[]): T[] => {
    const out = xs.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return { next, int, pick, shuffle };
}
type Rng = ReturnType<typeof rng>;

/** Puzzle number for a day: day one is #1. */
export function puzzleNumber(day: string): number {
  const [y1, m1, d1] = PUZZLE_EPOCH.split('-').map(Number);
  const [y2, m2, d2] = day.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
}

/** The three kinds for a day. Over six days every kind shows up three times. */
export function kindsFor(day: string): PuzzleKind[] {
  const n = ((puzzleNumber(day) - 1) % 6 + 6) % 6;
  return [KINDS[n], KINDS[(n + 1) % 6], KINDS[(n + 3) % 6]];
}

/** Today's three puzzles. `seed` defaults to the day; practice rounds pass their own seed. */
export function puzzlesFor(day: string, seed = day): Puzzle[] {
  const kinds = seed === day ? kindsFor(day) : rng(seed + ':kinds').shuffle(KINDS).slice(0, 3);
  return kinds.map((k, i) => makePuzzle(k, `${seed}:${i}:${k}`));
}

export function makePuzzle(kind: PuzzleKind, seed: string): Puzzle {
  const r = rng(seed);
  switch (kind) {
    case 'guess': return makeGuess(r, seed);
    case 'trace': return makeTrace(r, seed);
    case 'grid': return makeGrid(r, seed);
    case 'order': return makeOrder(r, seed);
    case 'bits': return makeBits(r, seed);
    case 'bug': return makeBug(r, seed);
  }
}

// ---------- guess the number (binary search) ----------

function makeGuess(r: Rng, id: string): GuessPuzzle {
  const hi = r.pick([100, 100, 200, 500]);
  const par = Math.ceil(Math.log2(hi + 1));
  return {
    id, kind: 'guess', title: 'Find the number', skill: 'Binary search',
    lo: 1, hi, target: r.int(1, hi), par,
    prompt: `I'm thinking of a number from 1 to ${hi}. After each guess I'll say higher or lower. Can you find it in ${par} guesses or fewer?`,
    explain: `Guess the middle of what's left every time and you halve the range with each guess. ${hi} numbers need at most ${par} halvings, because 2^${par} = ${2 ** par}. That is binary search, O(log n).`,
  };
}

/** Feedback for one guess. */
export function judgeGuess(p: GuessPuzzle, g: number): 'higher' | 'lower' | 'found' {
  return g === p.target ? 'found' : g < p.target ? 'higher' : 'lower';
}

// ---------- predict the output (trace) ----------

function makeTrace(r: Rng, id: string): TracePuzzle {
  const maker = r.pick([traceRangeSum, traceStack, traceSlice, traceCount, traceBitwise, traceWhileHalve]);
  const { code, right, wrong, explain, skill } = maker(r);
  const options = uniqueOptions(r, right, wrong);
  return { id, kind: 'trace', title: 'Predict the output', skill, prompt: 'What does this Python code print?', code, options, answer: options.indexOf(right), explain };
}

function uniqueOptions(r: Rng, right: string, wrong: string[]): string[] {
  const seen = new Set([right]);
  const pool: string[] = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  let k = 1;
  while (pool.length < 3) {
    const n = Number(right);
    const filler = Number.isFinite(n) ? String(n + k * (k % 2 ? 1 : -1) * 2) : `${right} ${k}`;
    if (!seen.has(filler)) { seen.add(filler); pool.push(filler); }
    k++;
  }
  return r.shuffle([right, ...pool.slice(0, 3)]);
}

const pyList = (xs: (number | string)[]) => `[${xs.map(x => (typeof x === 'string' ? `'${x}'` : String(x))).join(', ')}]`;
const sumRange = (a: number, b: number, s: number) => { let t = 0; for (let i = a; s > 0 ? i < b : i > b; i += s) t += i; return t; };

function traceRangeSum(r: Rng) {
  const a = r.int(0, 4);
  const s = r.pick([1, 2, 3]);
  const b = a + s * r.int(3, 6) + r.int(0, s - 1);
  const right = String(sumRange(a, b, s));
  return {
    skill: 'Loops and range()',
    code: `total = 0\nfor i in range(${a}, ${b}${s > 1 ? `, ${s}` : ''}):\n    total += i\nprint(total)`,
    right,
    wrong: [String(sumRange(a, b + 1, s)), String(sumRange(a + s, b, s)), String(sumRange(a, b, 1)), String(sumRange(a, b - s, s))],
    explain: `range(${a}, ${b}${s > 1 ? `, ${s}` : ''}) starts at ${a}, steps by ${s} and stops before ${b}, so it gives ${rangeList(a, b, s).join(', ')}. Their sum is ${right}.`,
  };
}
const rangeList = (a: number, b: number, s: number) => { const out: number[] = []; for (let i = a; i < b; i += s) out.push(i); return out; };

function traceStack(r: Rng) {
  const ops: string[] = [];
  const stack: number[] = [];
  const queue: number[] = [];
  const pushed: number[] = [];
  let v = r.int(1, 5);
  const n = r.int(6, 8);
  for (let i = 0; i < n; i++) {
    const canPop = stack.length > 0 && i > 1;
    if (canPop && r.next() < 0.38) { ops.push('items.pop()'); stack.pop(); queue.shift(); }
    else { v += r.int(1, 4); ops.push(`items.append(${v})`); stack.push(v); queue.push(v); pushed.push(v); }
  }
  if (stack.length > 0 && (!ops.includes('items.pop()') || stack.join() === queue.join())) { ops.push('items.pop()'); stack.pop(); queue.shift(); }
  if (stack.length === 0) { v += 2; ops.push(`items.append(${v})`); stack.push(v); queue.push(v); }
  const right = pyList(stack);
  return {
    skill: 'Stacks (last in, first out)',
    code: `items = []\n${ops.join('\n')}\nprint(items)`,
    right,
    wrong: [pyList(queue), pyList(stack.slice().reverse()), pyList(pushed.slice(-stack.length - 1)), pyList(stack.slice(0, -1))],
    explain: `A Python list used with append() and pop() is a stack: pop() always removes the newest item. Following each line leaves ${right}.`,
  };
}

function traceSlice(r: Rng) {
  const xs = Array.from({ length: 7 }, (_, i) => (i + 1) * r.int(1, 3) + i);
  const kind = r.int(0, 2);
  if (kind === 0) {
    const i = r.int(1, 3);
    const j = r.int(i + 2, 6);
    const right = pyList(xs.slice(i, j));
    return {
      skill: 'List slicing',
      code: `nums = ${pyList(xs)}\nprint(nums[${i}:${j}])`, right,
      wrong: [pyList(xs.slice(i, j + 1)), pyList(xs.slice(i - 1, j)), pyList(xs.slice(i - 1, j - 1))],
      explain: `nums[${i}:${j}] starts at index ${i} (the first index is 0) and stops before index ${j}, so you get ${j - i} items: ${right}.`,
    };
  }
  if (kind === 1) {
    const k = r.int(2, 3);
    const right = pyList(xs.slice(-k));
    return {
      skill: 'Negative indexes',
      code: `nums = ${pyList(xs)}\nprint(nums[-${k}:])`, right,
      wrong: [pyList(xs.slice(0, k)), pyList(xs.slice(-k - 1)), pyList(xs.slice(-k).reverse())],
      explain: `A negative index counts from the end, so nums[-${k}:] is the last ${k} items: ${right}.`,
    };
  }
  const step = 2;
  const right = pyList(xs.slice().reverse().filter((_, i) => i % step === 0));
  return {
    skill: 'Slices with a step',
    code: `nums = ${pyList(xs)}\nprint(nums[::-${step}])`, right,
    wrong: [pyList(xs.filter((_, i) => i % step === 0)), pyList(xs.slice().reverse()), pyList(xs.slice().reverse().filter((_, i) => i % step === 1))],
    explain: `A step of -${step} walks backwards from the last item, taking every second one: ${right}.`,
  };
}

function traceCount(r: Rng) {
  const word = r.pick(['banana', 'mississippi', 'abracadabra', 'committee', 'bookkeeper', 'referee', 'assessment']);
  const counts: Record<string, number> = {};
  for (const ch of word) counts[ch] = (counts[ch] || 0) + 1;
  const letters = Object.keys(counts);
  const ask = r.pick(letters.filter(l => counts[l] > 1));
  const right = String(counts[ask]);
  return {
    skill: 'Counting with a dictionary',
    code: `counts = {}\nfor ch in "${word}":\n    counts[ch] = counts.get(ch, 0) + 1\nprint(counts["${ask}"])`,
    right,
    wrong: [String(counts[ask] + 1), String(counts[ask] - 1), String(letters.length), String(word.length)],
    explain: `counts.get(ch, 0) returns 0 the first time a letter is seen, so each letter's count goes up by one per appearance. "${ask}" appears ${right} times in "${word}".`,
  };
}

function traceBitwise(r: Rng) {
  const a = r.int(5, 30);
  const b = r.int(3, 20);
  const op = r.pick(['&', '|', '^'] as const);
  const val = op === '&' ? a & b : op === '|' ? a | b : a ^ b;
  const right = String(val);
  const name = op === '&' ? 'AND keeps bits set in both' : op === '|' ? 'OR keeps bits set in either' : 'XOR keeps bits set in exactly one';
  return {
    skill: 'Bit manipulation',
    code: `a = ${a}   # ${a.toString(2).padStart(5, '0')}\nb = ${b}   # ${b.toString(2).padStart(5, '0')}\nprint(a ${op} b)`,
    right,
    wrong: [String(a & b), String(a | b), String(a ^ b), String(a + b)],
    explain: `${name}. ${a.toString(2).padStart(5, '0')} ${op} ${b.toString(2).padStart(5, '0')} = ${val.toString(2).padStart(5, '0')}, which is ${val}.`,
  };
}

function traceWhileHalve(r: Rng) {
  const n = r.pick([20, 37, 50, 64, 100, 129, 1000]);
  let x = n;
  let steps = 0;
  while (x > 1) { x = Math.floor(x / 2); steps++; }
  const right = String(steps);
  return {
    skill: 'Logarithmic loops',
    code: `n = ${n}\nsteps = 0\nwhile n > 1:\n    n //= 2\n    steps += 1\nprint(steps)`,
    right,
    wrong: [String(steps + 1), String(steps - 1), String(Math.floor(n / 2))],
    explain: `Halving ${n} with //= 2 reaches 1 after ${steps} steps. Loops that halve the input run about log2(n) times, which is why binary search is O(log n).`,
  };
}

// ---------- count the islands (grid DFS/BFS) ----------

export function countIslands(grid: number[][]): number {
  const seen = grid.map(row => row.map(() => false));
  let n = 0;
  for (let r = 0; r < grid.length; r++)
    for (let c = 0; c < grid[0].length; c++) {
      if (!grid[r][c] || seen[r][c]) continue;
      n++;
      const stack = [[r, c]];
      seen[r][c] = true;
      while (stack.length) {
        const [y, x] = stack.pop()!;
        for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ny = y + dy, nx = x + dx;
          if (ny >= 0 && nx >= 0 && ny < grid.length && nx < grid[0].length && grid[ny][nx] && !seen[ny][nx]) { seen[ny][nx] = true; stack.push([ny, nx]); }
        }
      }
    }
  return n;
}

/** Island number for each land cell (1, 2, 3...), 0 for water. Used to colour the answer. */
export function labelIslands(grid: number[][]): number[][] {
  const out = grid.map(row => row.map(() => 0));
  let n = 0;
  for (let r = 0; r < grid.length; r++)
    for (let c = 0; c < grid[0].length; c++) {
      if (!grid[r][c] || out[r][c]) continue;
      n++;
      const stack = [[r, c]];
      out[r][c] = n;
      while (stack.length) {
        const [y, x] = stack.pop()!;
        for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ny = y + dy, nx = x + dx;
          if (ny >= 0 && nx >= 0 && ny < grid.length && nx < grid[0].length && grid[ny][nx] && !out[ny][nx]) { out[ny][nx] = n; stack.push([ny, nx]); }
        }
      }
    }
  return out;
}

function makeGrid(r: Rng, id: string): GridPuzzle {
  const size = r.pick([6, 7]);
  for (let tries = 0; ; tries++) {
    const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => (r.next() < 0.43 ? 1 : 0)));
    const n = countIslands(grid);
    // Make sure at least one pair of land cells touches only at a corner: the classic trap.
    let corner = false;
    for (let y = 0; y + 1 < size; y++) for (let x = 0; x + 1 < size; x++)
      if ((grid[y][x] && grid[y + 1][x + 1] && !grid[y][x + 1] && !grid[y + 1][x]) || (grid[y][x + 1] && grid[y + 1][x] && !grid[y][x] && !grid[y + 1][x + 1])) corner = true;
    if ((n >= 4 && n <= 9 && corner) || tries > 200) {
      return {
        id, kind: 'grid', title: 'Count the islands', skill: 'Graphs on a grid (DFS/BFS)', grid, answer: n,
        prompt: 'Teal squares are land. Land joined up, down, left or right forms one island. Squares that only touch at a corner are separate. How many islands are there?',
        explain: `There are ${n} islands. The code version scans every cell; when it finds unvisited land it adds one and floods the whole island with DFS or BFS so it's never counted twice. That is LeetCode 200, Number of Islands, in O(rows × columns).`,
      };
    }
  }
}

// ---------- put it in order (BFS, DFS, growth rates) ----------

const GROWTH = ['O(1)', 'O(log n)', 'O(√n)', 'O(n)', 'O(n log n)', 'O(n²)', 'O(2ⁿ)', 'O(n!)'];

export function bfsOrder(nodes: string[], adj: Record<string, string[]>, start: string): string[] {
  const seen = new Set([start]);
  const out: string[] = [];
  const q = [start];
  while (q.length) {
    const u = q.shift()!;
    out.push(u);
    for (const v of adj[u]) if (!seen.has(v)) { seen.add(v); q.push(v); }
  }
  return out.length === nodes.length ? out : out;
}

export function dfsOrder(adj: Record<string, string[]>, start: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const go = (u: string) => { seen.add(u); out.push(u); for (const v of adj[u]) if (!seen.has(v)) go(v); };
  go(start);
  return out;
}

function makeOrder(r: Rng, id: string): OrderPuzzle {
  const variant = r.pick(['bfs', 'dfs', 'growth'] as const);
  if (variant === 'growth') {
    const picked = r.shuffle(GROWTH).slice(0, 5);
    const answer = GROWTH.filter(g => picked.includes(g));
    return {
      id, kind: 'order', title: 'Slowest to fastest growth', skill: 'Big-O', items: r.shuffle(picked), answer,
      prompt: 'Tap these running times in order, from the one that grows slowest (best for big inputs) to the one that grows fastest.',
      explain: `The order is ${answer.join(' < ')}. For n = 1,000,000: log n is about 20, n log n about 20 million, n² a trillion, and 2ⁿ or n! never finish.`,
    };
  }
  const nodes = 'ABCDEFG'.split('').slice(0, r.pick([6, 7]));
  const edges: [string, string][] = [];
  const has = (a: string, b: string) => edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  for (let i = 1; i < nodes.length; i++) edges.push([nodes[r.int(0, i - 1)], nodes[i]]);
  for (let k = 0; k < 2; k++) {
    const a = r.pick(nodes), b = r.pick(nodes);
    if (a !== b && !has(a, b)) edges.push([a, b]);
  }
  const adj: Record<string, string[]> = Object.fromEntries(nodes.map(n => [n, [] as string[]]));
  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
  for (const n of nodes) adj[n].sort();
  const answer = variant === 'bfs' ? bfsOrder(nodes, adj, 'A') : dfsOrder(adj, 'A');
  const listing = nodes.map(n => `${n}: ${adj[n].join(', ')}`).join('\n');
  return {
    id, kind: 'order', skill: variant === 'bfs' ? 'Breadth-first search' : 'Depth-first search',
    title: variant === 'bfs' ? 'BFS visiting order' : 'DFS visiting order',
    items: r.shuffle(nodes), answer, graph: { nodes, edges }, listing,
    prompt: `Start at A and run ${variant === 'bfs' ? 'breadth-first search (a queue)' : 'depth-first search (recursion)'}. Neighbours are visited in alphabetical order. Tap the nodes in the order they are visited.`,
    explain: variant === 'bfs'
      ? `BFS visits A, then all of A's neighbours, then their unvisited neighbours, level by level: ${answer.join(' → ')}. Mark a node seen when you add it to the queue, not when you take it out.`
      : `DFS goes as deep as it can before backing up: from A it follows the first unvisited neighbour each time, and backtracks when stuck: ${answer.join(' → ')}.`,
  };
}

// ---------- flip the bits ----------

function makeBits(r: Rng, id: string): BitsPuzzle {
  const op = r.pick(['AND', 'OR', 'XOR'] as const);
  let a = 0, b = 0, target = 0;
  do {
    a = r.int(20, 255);
    b = r.int(20, 255);
    target = op === 'AND' ? a & b : op === 'OR' ? a | b : a ^ b;
  } while (target === 0 || target === a || target === b);
  const sym = op === 'AND' ? '&' : op === 'OR' ? '|' : '^';
  return {
    id, kind: 'bits', title: `Flip the bits: ${op}`, skill: 'Bit manipulation', a, b, op, target,
    prompt: `Switch the 8 bits on or off to show ${a} ${sym} ${b}.`,
    explain: `${op === 'AND' ? 'AND gives 1 only where both numbers have a 1' : op === 'OR' ? 'OR gives 1 where either number has a 1' : 'XOR gives 1 where exactly one number has a 1'}. ${bin8(a)} ${sym} ${bin8(b)} = ${bin8(target)}, which is ${target}.`,
  };
}
export const bin8 = (n: number) => n.toString(2).padStart(8, '0');

// ---------- spot the bug ----------

interface BugDef { title: string; prompt: string; code: string; line: number; explain: string; skill: string }

export const BUGS: BugDef[] = [
  { skill: 'Binary search', title: 'Binary search that never ends', prompt: 'This binary search hangs forever on some inputs. Tap the buggy line.', line: 7,
    code: `def binary_search(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid\n        else:\n            hi = mid - 1\n    return -1`,
    explain: 'lo = mid can leave lo where it was, so the range stops shrinking. Since nums[mid] is already known to be too small, move past it: lo = mid + 1.' },
  { skill: "Kadane's algorithm", title: 'Maximum subarray', prompt: 'This should return the largest sum of a contiguous subarray. It is wrong for [-3, -1, -2]. Tap the buggy line.', line: 1,
    code: `def max_subarray(nums):\n    best = 0\n    cur = 0\n    for x in nums:\n        cur = max(x, cur + x)\n        best = max(best, cur)\n    return best`,
    explain: 'Starting best at 0 means an all-negative list returns 0, a sum no subarray has. Start with best = nums[0] (or float("-inf")) so the answer is -1.' },
  { skill: 'Linked lists', title: 'Reverse a linked list', prompt: 'This loses most of the list. Tap the buggy line.', line: 6,
    code: `def reverse(head):\n    prev = None\n    cur = head\n    while cur:\n        cur.next = prev\n        prev = cur\n        cur = cur.next\n    return prev`,
    explain: 'By the time cur = cur.next runs, cur.next has already been changed to prev, so the loop stops after one node. Save nxt = cur.next before rewiring, then set cur = nxt.' },
  { skill: 'Hash maps', title: 'Two Sum', prompt: 'two_sum([3, 5], 6) returns [0, 0], using the same item twice. Tap the buggy line.', line: 3,
    code: `def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        seen[x] = i\n        if target - x in seen:\n            return [seen[target - x], i]\n    return []`,
    explain: 'The number is stored before the check, so 3 finds itself as its own partner. Check target - x first, then store seen[x] = i.' },
  { skill: 'Stacks', title: 'Valid parentheses', prompt: 'is_valid("((") returns True. Tap the buggy line.', line: 9,
    code: `def is_valid(s):\n    pairs = {')': '(', ']': '[', '}': '{'}\n    stack = []\n    for ch in s:\n        if ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n        else:\n            stack.append(ch)\n    return True`,
    explain: 'Brackets still open at the end are never checked. The string is valid only if nothing is left open: return not stack.' },
  { skill: 'Dynamic programming', title: 'Climbing stairs', prompt: 'climb(n) should count the ways to climb n stairs taking 1 or 2 steps. climb(2) returns 3 instead of 2. Tap the buggy line.', line: 4,
    code: `def climb(n):\n    if n <= 1:\n        return 1\n    a, b = 1, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return b`,
    explain: 'a and b already hold the answers for 0 and 1 stairs, so only n - 1 more steps are needed. With range(n) the loop runs once too often: use range(n - 1).' },
  { skill: 'Sliding window', title: 'Best window of size k', prompt: 'This should return the largest sum of k items in a row. Tap the buggy line.', line: 4,
    code: `def max_sum_k(nums, k):\n    window = sum(nums[:k])\n    best = window\n    for i in range(k, len(nums)):\n        window += nums[i] - nums[i - k + 1]\n        best = max(best, window)\n    return best`,
    explain: 'When nums[i] joins the window, the item leaving is nums[i - k], the oldest one. nums[i - k + 1] is still inside the window.' },
  { skill: 'Two pointers', title: 'Merge two sorted lists', prompt: 'merge([1, 5, 9], [2, 3]) returns [1, 2, 3]. Tap the buggy line.', line: 8,
    code: `def merge(a, b):\n    i = j = 0\n    out = []\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]:\n            out.append(a[i]); i += 1\n        else:\n            out.append(b[j]); j += 1\n    return out`,
    explain: 'The loop stops when one list runs out, and whatever is left in the other is dropped. Return out + a[i:] + b[j:].' },
  { skill: "Floyd's cycle detection", title: 'Does the list loop?', prompt: 'This says every list of two or more nodes has a cycle. Tap the buggy line.', line: 4,
    code: `def has_cycle(head):\n    slow = fast = head\n    while fast and fast.next:\n        slow = slow.next\n        fast = fast.next\n        if slow is fast:\n            return True\n    return False`,
    explain: 'Both pointers move one step, so they are always on the same node. The fast pointer must move two steps: fast = fast.next.next.' },
  { skill: 'Prefix sums', title: 'Range sum', prompt: 'range_sum(nums, i, j) should add nums[i] to nums[j], both included. Tap the buggy line.', line: 4,
    code: `def range_sum(nums, i, j):\n    prefix = [0]\n    for x in nums:\n        prefix.append(prefix[-1] + x)\n    return prefix[j] - prefix[i]`,
    explain: 'prefix[k] is the sum of the first k items, so prefix[j] stops before nums[j]. To include it, use prefix[j + 1] - prefix[i].' },
  { skill: 'Two pointers', title: 'Palindrome check', prompt: 'is_palindrome("abba") crashes. Tap the buggy line.', line: 1,
    code: `def is_palindrome(s):\n    l, r = 0, len(s)\n    while l < r:\n        if s[l] != s[r]:\n            return False\n        l += 1\n        r -= 1\n    return True`,
    explain: 'len(s) is one past the last index, so s[r] raises IndexError. The right pointer must start at len(s) - 1.' },
  { skill: 'Python lists', title: 'Remove the even numbers', prompt: 'remove_evens([2, 4, 5]) returns [4, 5]. Tap the buggy line.', line: 1,
    code: `def remove_evens(nums):\n    for x in nums:\n        if x % 2 == 0:\n            nums.remove(x)\n    return nums`,
    explain: 'Removing items from the list you are looping over shifts everything left, so the loop skips the item after each removal. Build a new list: [x for x in nums if x % 2].' },
  { skill: 'Python gotchas', title: 'A basket that remembers', prompt: 'add_item("pen") then add_item("cup") returns ["pen", "cup"]. Each call should start with an empty basket. Tap the buggy line.', line: 0,
    code: `def add_item(item, basket=[]):\n    basket.append(item)\n    return basket`,
    explain: 'A default value is created once, when the function is defined, so every call shares the same list. Use basket=None and create the list inside: if basket is None: basket = [].' },
  { skill: 'Binary search', title: 'First bad version', prompt: 'This crashes with "list indices must be integers". Tap the buggy line.', line: 3,
    code: `def first_bad(n, is_bad):\n    lo, hi = 1, n\n    while lo < hi:\n        mid = (lo + hi) / 2\n        if is_bad(mid):\n            hi = mid\n        else:\n            lo = mid + 1\n    return lo`,
    explain: 'In Python 3, / always gives a float, such as 2.5. Use integer division: mid = (lo + hi) // 2.' },
  { skill: 'Python gotchas', title: 'A board with one mark', prompt: 'make_board(3) should put a 1 only in the top-left corner, but every row gets one. Tap the buggy line.', line: 1,
    code: `def make_board(n):\n    board = [[0] * n] * n\n    board[0][0] = 1\n    return board`,
    explain: '[[0] * n] * n repeats one inner list n times, so every row is the same object. Build separate rows: [[0] * n for _ in range(n)].' },
  { skill: 'Heaps', title: 'Kth largest', prompt: 'kth_largest([3, 1, 5, 4], 2) should return 4. Tap the buggy line.', line: 7,
    code: `import heapq\ndef kth_largest(nums, k):\n    heap = []\n    for x in nums:\n        heapq.heappush(heap, x)\n        if len(heap) > k:\n            heapq.heappop(heap)\n    return heap[-1]`,
    explain: 'The heap keeps the k largest numbers with the smallest of them at heap[0]. heap[-1] is just the last slot in the array, not a useful value. Return heap[0].' },
  { skill: 'Recursion', title: 'Fast power', prompt: 'power(2, 3) crashes with "unsupported operand type(s) for *: NoneType". Tap the buggy line.', line: 6,
    code: `def power(x, n):\n    if n == 0:\n        return 1\n    half = power(x, n // 2)\n    if n % 2 == 0:\n        return half * half\n    half * half * x`,
    explain: 'The odd case works out the value but never returns it, so power(x, 1) returns None and the caller then multiplies None. Write return half * half * x.' },
  { skill: 'Design', title: 'Min stack', prompt: 'push(1), push(1), pop(), then get_min() crashes. Tap the buggy line.', line: 6,
    code: `class MinStack:\n    def __init__(self):\n        self.items, self.mins = [], []\n    def push(self, x):\n        self.items.append(x)\n        # remember x if it is a new minimum\n        if not self.mins or x < self.mins[-1]:\n            self.mins.append(x)\n    def pop(self):\n        x = self.items.pop()\n        if x == self.mins[-1]:\n            self.mins.pop()\n        return x\n    def get_min(self):\n        return self.mins[-1]`,
    explain: 'A second 1 is not pushed onto mins, but popping a 1 removes the only 1 from mins. Push equal values too: x <= self.mins[-1].' },
  { skill: 'Hashing', title: 'Anagram check', prompt: 'is_anagram("aab", "abb") returns True. Tap the buggy line.', line: 3,
    code: `def is_anagram(a, b):\n    if len(a) != len(b):\n        return False\n    return set(a) == set(b)`,
    explain: 'A set drops repeats, so it only checks which letters appear, not how many times. Compare counts instead: Counter(a) == Counter(b), or sorted(a) == sorted(b).' },
  { skill: 'Arrays', title: 'Move zeroes to the end', prompt: 'move_zeroes([0, 1, 0, 3]) returns [1, 3, 0, 3]. Tap the buggy line.', line: 6,
    code: `def move_zeroes(nums):\n    w = 0\n    for x in nums:\n        if x != 0:\n            nums[w] = x\n            w += 1\n    return nums`,
    explain: 'The non-zero numbers move to the front, but the old values after position w are never cleared. Before returning, fill the rest with zeros: for i in range(w, len(nums)): nums[i] = 0.' },
];

function makeBug(r: Rng, id: string): BugPuzzle {
  const b = r.pick(BUGS);
  return { id, kind: 'bug', title: `Spot the bug: ${b.title}`, skill: b.skill, prompt: b.prompt, lines: b.code.split('\n'), answer: b.line, explain: b.explain };
}

// ---------- results ----------

export const OUTCOME_EMOJI: Record<Outcome, string> = { first: '🟩', solved: '🟨', missed: '⬛' };

export function shareText(day: string, outcomes: Outcome[], url = 'https://dotlearnd.github.io/daily/'): string {
  const solved = outcomes.filter(o => o !== 'missed').length;
  return `Korkai daily #${puzzleNumber(day)} ${solved}/${outcomes.length}\n${outcomes.map(o => OUTCOME_EMOJI[o]).join('')}\n${url}`;
}

/** Puzzle-day streak from the progress keys z:YYYY-MM-DD (any finished day counts). */
export function puzzleStreak(doneKeys: string[], today: string, addDays: (d: string, n: number) => string): number {
  const days = new Set(doneKeys.filter(k => k.startsWith('z:')).map(k => k.slice(2)));
  let cur = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cur)) { n++; cur = addDays(cur, -1); }
  return n;
}

export const keyForDay = (day: string) => `z:${day}`;
