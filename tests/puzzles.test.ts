import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUGS, KINDS, bfsOrder, countIslands, dfsOrder, judgeGuess, kindsFor, makePuzzle, puzzleNumber, puzzleStreak, puzzlesFor, shareText, type Puzzle } from '../lib/puzzles';
import { addDays } from '../lib/progress';

test('a day always gets the same three puzzles', () => {
  const a = puzzlesFor('2026-12-20');
  const b = puzzlesFor('2026-12-20');
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.notDeepEqual(puzzlesFor('2026-12-21'), a);
});

test('every kind shows up three times in six days, never twice on one day', () => {
  const seen: Record<string, number> = {};
  for (let i = 0; i < 6; i++) {
    const kinds = kindsFor(addDays('2026-12-13', i));
    assert.equal(new Set(kinds).size, 3);
    for (const k of kinds) seen[k] = (seen[k] || 0) + 1;
  }
  for (const k of KINDS) assert.equal(seen[k], 3, k);
});

test('puzzle numbers start at 1 on launch day', () => {
  assert.equal(puzzleNumber('2026-12-13'), 1);
  assert.equal(puzzleNumber('2027-01-01'), 20);
});

test('generated puzzles are well formed', () => {
  for (let i = 0; i < 300; i++) {
    for (const k of KINDS) {
      const p: Puzzle = makePuzzle(k, `t${i}`);
      assert.ok(p.title && p.prompt && p.explain, `${k} ${i} has text`);
      if (p.kind === 'trace') { assert.equal(p.options.length, 4); assert.equal(new Set(p.options).size, 4); assert.ok(p.answer >= 0); }
      if (p.kind === 'grid') { assert.equal(countIslands(p.grid), p.answer); assert.ok(p.answer >= 1); }
      if (p.kind === 'order') { assert.deepEqual([...p.items].sort(), [...p.answer].sort()); }
      if (p.kind === 'bits') { assert.ok(p.target > 0 && p.target < 256); }
      if (p.kind === 'guess') { assert.ok(p.target >= p.lo && p.target <= p.hi); assert.ok(2 ** p.par >= p.hi); }
      if (p.kind === 'bug') { assert.ok(p.lines[p.answer].trim().length > 0); }
    }
  }
});

test('graph orders', () => {
  const adj = { A: ['B', 'C'], B: ['A', 'D'], C: ['A', 'D'], D: ['B', 'C'] };
  assert.deepEqual(bfsOrder(['A', 'B', 'C', 'D'], adj, 'A'), ['A', 'B', 'C', 'D']);
  assert.deepEqual(dfsOrder(adj, 'A'), ['A', 'B', 'D', 'C']);
});

test('islands touching only at a corner are separate', () => {
  assert.equal(countIslands([[1, 0], [0, 1]]), 2);
  assert.equal(countIslands([[1, 1], [0, 1]]), 1);
});

test('guess feedback', () => {
  const p = { ...(makePuzzle('guess', 'g') as any), target: 40 };
  assert.equal(judgeGuess(p, 10), 'higher');
  assert.equal(judgeGuess(p, 50), 'lower');
  assert.equal(judgeGuess(p, 40), 'found');
});

test('every bug points at a real line', () => {
  for (const b of BUGS) assert.ok(b.code.split('\n')[b.line]?.trim(), b.title);
});

test('share text and puzzle streak', () => {
  assert.equal(shareText('2026-12-13', ['first', 'solved', 'missed']), 'LearnD daily #1 2/3\n🟩🟨⬛\nhttps://dotlearnd.github.io/daily/');
  const keys = ['z:2026-12-11', 'z:2026-12-12', 'z:2026-12-13', 'a:x', 'z:2026-12-09'];
  assert.equal(puzzleStreak(keys, '2026-12-13', addDays), 3);
  assert.equal(puzzleStreak(keys, '2026-12-14', addDays), 3);
  assert.equal(puzzleStreak(keys, '2026-12-15', addDays), 0);
});
