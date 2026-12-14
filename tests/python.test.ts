// The Python runner's pure parts: friendly errors, the generated driver program, and the
// exercises. When python3 is installed, the generated program is run for real (CPython;
// the site runs the same program in Pyodide), which checks every exercise's tests against
// its reference solution.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildProgram, cleanTraceback, parseResult, summarizeTests, pyStr, HINTS, USER_FILE, type ProgramOptions, type RunResult } from '../lib/py-runner';
import { PY_EXERCISES, pyKey, pyPoints, pointsForPyKey } from '../lib/py-exercises';
import { PY_SOLUTIONS } from '../lib/py-solutions';
import { ARTICLES, POINTS } from '../lib/dsa';
import { moduleArticle } from '../lib/modules';
import { emptyState, markDone, points, counts } from '../lib/progress';

// ---------- friendly errors ----------

const PYODIDE_NAME_ERROR = `Traceback (most recent call last):
  File "/lib/python312.zip/_pyodide/_base.py", line 597, in eval_code_async
    await CodeRunner(
  File "/lib/python312.zip/_pyodide/_base.py", line 411, in run_async
    coroutine = eval(self.code, globals, locals)
                ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "<exec>", line 212, in __korkai_run
  File "main.py", line 7, in <module>
    print(totl)
          ^^^^
NameError: name 'totl' is not defined. Did you mean: 'total'?
`;

test('a Pyodide traceback becomes a short message with the learner\'s line', () => {
  const e = cleanTraceback(PYODIDE_NAME_ERROR);
  assert.equal(e.type, 'NameError');
  assert.equal(e.line, 7);
  assert.equal(e.message, "name 'totl' is not defined. Did you mean: 'total'?");
  assert.equal(e.summary, "NameError on line 7: name 'totl' is not defined. Did you mean: 'total'?");
  assert.equal(e.hint, HINTS.NameError);
  assert.deepEqual(e.frames, [{ line: 7, fn: '<module>' }]);
  // Pyodide's and the runner's own frames are gone; the learner's line and source stay.
  assert.ok(!e.cleaned.includes('_pyodide'));
  assert.ok(!e.cleaned.includes('<exec>'));
  assert.ok(e.cleaned.includes('Line 7'));
  assert.ok(e.cleaned.includes('print(totl)'));
});

test('the innermost frame of the learner\'s code is the line reported', () => {
  const tb = `Traceback (most recent call last):
  File "<exec>", line 200, in __korkai_run
  File "main.py", line 9, in <module>
    print(average([]))
  File "main.py", line 3, in average
    return sum(xs) / len(xs)
           ~~~~~~~~^~~~~~~~~
ZeroDivisionError: division by zero`;
  const e = cleanTraceback(tb);
  assert.equal(e.type, 'ZeroDivisionError');
  assert.equal(e.line, 3);
  assert.deepEqual(e.frames.map(f => f.line), [9, 3]);
  assert.ok(e.cleaned.includes('Line 3, in average()'));
  assert.ok(e.hint);
});

test('syntax and indentation errors point at their line', () => {
  const syn = cleanTraceback(`Traceback (most recent call last):
  File "<exec>", line 180, in __korkai_run
  File "main.py", line 2
    if x > 1
            ^
SyntaxError: expected ':'`);
  assert.equal(syn.type, 'SyntaxError');
  assert.equal(syn.line, 2);
  assert.equal(syn.message, "expected ':'");
  const ind = cleanTraceback(`  File "main.py", line 4
    return x
    ^^^^^^
IndentationError: expected an indented block after function definition on line 3`);
  assert.equal(ind.type, 'IndentationError');
  assert.equal(ind.line, 4);
  assert.match(ind.hint!, /indent/);
});

test('every common error has a hint, and unknown ones have none', () => {
  for (const t of ['NameError', 'IndentationError', 'TypeError', 'IndexError', 'KeyError', 'ZeroDivisionError', 'RecursionError']) {
    assert.ok(cleanTraceback(`${t}: boom`).hint, t);
  }
  const custom = cleanTraceback('Traceback (most recent call last):\n  File "main.py", line 1, in <module>\nMyError');
  assert.equal(custom.type, 'MyError');
  assert.equal(custom.message, '');
  assert.equal(custom.hint, null);
  assert.equal(custom.summary, 'MyError on line 1');
  const dotted = cleanTraceback('json.decoder.JSONDecodeError: Expecting value: line 1 column 1 (char 0)');
  assert.equal(dotted.type, 'JSONDecodeError');
  assert.equal(dotted.line, null, 'no main.py frame means no line');
});

test('an error with no learner frame (inside the runner) has no line number', () => {
  const e = cleanTraceback('Traceback (most recent call last):\n  File "<exec>", line 5, in <module>\nMemoryError');
  assert.equal(e.line, null);
  assert.equal(e.summary, 'MemoryError');
});

// ---------- the generated program ----------

test('pyStr makes valid Python string literals', () => {
  assert.equal(pyStr('a"b\\c\nd'), '"a\\"b\\\\c\\nd"');
  assert.equal(pyStr("it's"), '"it\'s"');
});

test('the program embeds the code, mode, input and cases as literals', () => {
  const code = 'print("hi")\nx = """tricky \\n quotes"""\n';
  const src = buildProgram(code, { mode: 'test', stdin: 'a\nb', fn: 'f', cases: [{ args: [1, [2]], expected: 3 }], compare: 'groups' });
  assert.ok(src.includes('def __korkai_run('));
  assert.ok(src.trimEnd().endsWith(')'));
  const call = src.slice(src.lastIndexOf('__korkai_result = __korkai_run('));
  assert.ok(call.includes(JSON.stringify(code)), 'code is passed as a JSON string literal');
  assert.ok(call.includes(JSON.stringify('test')));
  assert.ok(call.includes(JSON.stringify('a\nb')));
  assert.ok(call.includes(JSON.stringify(JSON.stringify([{ args: [1, [2]], expected: 3 }]))));
  assert.ok(call.includes('"groups"'));
  assert.ok(src.includes(`'${USER_FILE}'`), 'code is compiled as main.py');
  // Outside test mode no cases are sent.
  const run = buildProgram(code, { mode: 'run', cases: [{ args: [], expected: 1 }] });
  assert.ok(run.slice(run.lastIndexOf('__korkai_run(')).includes(JSON.stringify('[]')));
});

test('parseResult fills in missing fields', () => {
  const r = parseResult('{"stdout":"hi\\n","ms":3}');
  assert.equal(r.stdout, 'hi\n');
  assert.equal(r.error, null);
  assert.deepEqual(r.vars, []);
  assert.equal(r.trace, null);
  assert.equal(r.tests, null);
});

test('summarizeTests counts visible and hidden tests', () => {
  const row = (hidden: boolean, passed: boolean) => ({ hidden, passed, args: '', expected: '', got: '', error: null });
  assert.deepEqual(summarizeTests([row(false, true), row(false, false), row(true, true)]), { visible: 2, visiblePassed: 1, hidden: 1, hiddenPassed: 1, allPassed: false });
  assert.equal(summarizeTests([row(false, true), row(true, true)]).allPassed, true);
  assert.equal(summarizeTests([]).allPassed, false);
});

// ---------- exercises ----------

test('every exercise is well formed', () => {
  const ids = new Set<string>();
  const slugs = new Set(ARTICLES.map(a => a.slug));
  assert.ok(PY_EXERCISES.length >= 8 && PY_EXERCISES.length <= 40, 'between 8 and 40 exercises');
  for (const e of PY_EXERCISES) {
    assert.match(e.id, /^[a-z0-9-]+$/, e.id);
    assert.ok(!ids.has(e.id), `duplicate id ${e.id}`);
    ids.add(e.id);
    if (e.module) assert.ok(moduleArticle(e.module, e.article), `${e.id}: unknown article ${e.module}/${e.article}`);
    else assert.ok(slugs.has(e.article), `${e.id}: unknown article ${e.article}`);
    assert.match(e.fn, /^[a-z_][a-z0-9_]*$/);
    assert.ok(new RegExp(`^def ${e.fn}\\(`, 'm').test(e.starter), `${e.id}: starter defines ${e.fn}`);
    assert.ok(e.tests.length >= 3 && e.tests.length <= 6, `${e.id}: 3 to 6 visible tests`);
    assert.ok(e.hidden.length >= 2 && e.hidden.length <= 4, `${e.id}: 2 to 4 hidden tests`);
    for (const c of [...e.tests, ...e.hidden]) {
      assert.ok(Array.isArray(c.args), `${e.id}: args is a list`);
      assert.ok(c.expected !== undefined, `${e.id}: expected is set`);
      assert.doesNotThrow(() => JSON.stringify(c));
    }
    const sol = PY_SOLUTIONS[e.id];
    assert.ok(sol, `${e.id}: has a reference solution`);
    assert.ok(new RegExp(`^def ${e.fn}\\(`, 'm').test(sol), `${e.id}: solution defines ${e.fn}`);
    assert.ok(!e.starter.includes(sol.trim()), `${e.id}: the starter does not contain the solution`);
  }
  assert.deepEqual(Object.keys(PY_SOLUTIONS).sort(), [...ids].sort(), 'no solution without an exercise');
});

test('solving an exercise earns the points of a problem of that difficulty', () => {
  const easy = PY_EXERCISES.find(e => e.difficulty === 'Easy')!;
  const medium = PY_EXERCISES.find(e => e.difficulty === 'Medium')!;
  assert.equal(pyPoints(easy), POINTS.Easy);
  assert.equal(pyPoints(medium), POINTS.Medium);
  let s = markDone(emptyState(), pyKey(easy.id), new Date('2026-12-10T10:00:00'));
  s = markDone(s, pyKey(medium.id), new Date('2026-12-10T11:00:00'));
  assert.equal(points(s), POINTS.Easy + POINTS.Medium);
  assert.equal(counts(s).python, 2);
  assert.equal(counts(s).problems, 0, 'Python exercises are not LeetCode problems');
  assert.equal(pointsForPyKey('py:nope'), 0);
});

// ---------- running the program with a real Python ----------

const PY = ['python3', 'python'].find(cmd => spawnSync(cmd, ['--version']).status === 0);
const dir = mkdtempSync(join(tmpdir(), 'korkai-py-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let n = 0;

function runPy(code: string, opts: ProgramOptions): RunResult {
  const file = join(dir, `prog${++n}.py`);
  writeFileSync(file, buildProgram(code, opts) + '\nimport sys\nsys.__stdout__.write("\\n@@RESULT@@" + __korkai_result)\n');
  const r = spawnSync(PY!, ['-I', file], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(r.status, 0, r.stderr);
  const at = r.stdout.lastIndexOf('@@RESULT@@');
  assert.ok(at >= 0, 'the program stored a result');
  return parseResult(r.stdout.slice(at + '@@RESULT@@'.length));
}

const skip = PY ? false : 'python3 is not installed';

test('run mode: output, input() lines and the variables left behind', { skip }, () => {
  const r = runPy('name = input("Name? ")\nnums = [3, 1, 2]\nnums.sort()\nprint("hi", name, nums)\ndef f(a, b=2):\n    return a\n', { mode: 'run', stdin: 'Ada\n' });
  assert.equal(r.error, null);
  assert.equal(r.stdout, 'Name? Ada\nhi Ada [1, 2, 3]\n');
  const vars = Object.fromEntries(r.vars.map(v => [v.name, v]));
  assert.deepEqual(vars.nums, { name: 'nums', type: 'list', repr: '[1, 2, 3]' });
  assert.equal(vars.name.repr, "'Ada'");
  assert.equal(vars.f.type, 'function');
  assert.equal(vars.f.repr, 'f(a, b=2)');
});

test('run mode: a NameError comes back with the learner\'s line', { skip }, () => {
  const r = runPy('total = 0\nfor i in range(3):\n    total += i\nprint(totl)\n', { mode: 'run' });
  const e = cleanTraceback(r.error!);
  assert.equal(e.type, 'NameError');
  assert.equal(e.line, 4);
  assert.ok(e.cleaned.includes('print(totl)'));
  assert.equal(r.vars.find(v => v.name === 'total')?.repr, '3', 'variables are kept up to the error');
});

test('run mode: syntax errors, input() with no lines, exit() and a long output', { skip }, () => {
  const syn = cleanTraceback(runPy('def f(:\n    pass\n', { mode: 'run' }).error!);
  assert.equal(syn.type, 'SyntaxError');
  assert.equal(syn.line, 1);
  const ind = cleanTraceback(runPy('def f():\nreturn 1\n', { mode: 'run' }).error!);
  assert.equal(ind.type, 'IndentationError');
  assert.equal(ind.line, 2);
  const eof = cleanTraceback(runPy('a = input()\nb = input()\n', { mode: 'run', stdin: 'one' }).error!);
  assert.equal(eof.type, 'EOFError');
  assert.equal(eof.line, 2);
  const ex = runPy('print("bye")\nexit(3)\nprint("never")\n', { mode: 'run' });
  assert.equal(ex.exit, 3);
  assert.equal(ex.stdout, 'bye\n');
  const big = runPy('for i in range(40000):\n    print("line", i)\n', { mode: 'run' });
  assert.equal(big.cut, true);
  assert.equal(big.stdout.length, 100_000);
  const rec = cleanTraceback(runPy('def f(n):\n    return f(n + 1)\nf(0)\n', { mode: 'run' }).error!);
  assert.equal(rec.type, 'RecursionError');
  assert.equal(rec.line, 2);
});

test('trace mode: records each line with its locals, return values and output so far', { skip }, () => {
  const r = runPy('def double(x):\n    y = x * 2\n    return y\n\na = double(4)\nprint(a)\n', { mode: 'trace' });
  assert.equal(r.error, null);
  const t = r.trace!;
  assert.equal(t[0].line, 0, 'starts before the first line');
  assert.ok(t[t.length - 1].end, 'ends with the final state');
  assert.deepEqual(t.filter(s => s.line > 0 && s.ret === undefined).map(s => s.line), [1, 5, 2, 3, 6]);
  const inside = t.find(s => s.fn === 'double' && s.line === 3)!;
  assert.deepEqual(inside.vars.map(v => `${v.name}=${v.repr}`), ['x=4', 'y=8']);
  assert.equal(inside.depth, 1);
  const ret = t.find(s => s.ret !== undefined)!;
  assert.equal(ret.ret, '8');
  assert.equal(t[t.length - 2].out, 0, 'nothing printed before the print line runs');
  assert.equal(t[t.length - 1].out, 2);
  assert.ok(!t.some(s => s.vars.some(v => v.name === 'double')), 'functions are left out of step locals');
});

test('trace mode stops recording at the limit but the program finishes', { skip }, () => {
  const r = runPy('s = 0\nfor i in range(5000):\n    s += i\nprint(s)\n', { mode: 'trace', traceLimit: 50 });
  assert.equal(r.traceCut, true);
  assert.equal(r.trace!.length, 52, 'start + 50 steps + end');
  assert.equal(r.stdout, '12497500\n');
});

test('test mode: pass, fail, errors, missing function and strict booleans', { skip }, () => {
  const cases = [
    { args: [2, 3], expected: 5 },
    { args: [[1], [2]], expected: [1, 2] },
    { args: [1, 'x'], expected: 0, hidden: true },
  ];
  const r = runPy('def add(a, b):\n    return a + b\nprint("top level runs as a module")\nif __name__ == "__main__":\n    print("but not the demo")\n', { mode: 'test', fn: 'add', cases });
  assert.equal(r.stdout, 'top level runs as a module\n');
  assert.deepEqual(r.tests!.map(t => t.passed), [true, true, false]);
  assert.equal(r.tests![0].args, '2, 3');
  assert.equal(r.tests![1].got, '[1, 2]');
  assert.equal(r.tests![2].hidden, true);
  const err = cleanTraceback(r.tests![2].error!);
  assert.equal(err.type, 'TypeError');
  assert.equal(err.line, 2);

  const tuple = runPy('def pair():\n    return (1, 2)\n', { mode: 'test', fn: 'pair', cases: [{ args: [], expected: [1, 2] }] });
  assert.equal(tuple.tests![0].passed, true, 'a tuple matches an expected list');
  const bools = runPy('def ok():\n    return 1\n', { mode: 'test', fn: 'ok', cases: [{ args: [], expected: true }] });
  assert.equal(bools.tests![0].passed, false, '1 is not True');
  const missing = runPy('def other():\n    pass\n', { mode: 'test', fn: 'add', cases });
  assert.equal(missing.missing, 'add');
  assert.equal(missing.tests, null);
  const mutate = runPy('def pop(xs):\n    xs.pop()\n    return len(xs)\n', { mode: 'test', fn: 'pop', cases: [{ args: [[1, 2]], expected: 1 }, { args: [[1, 2]], expected: 1 }] });
  assert.deepEqual(mutate.tests!.map(t => t.passed), [true, true], 'each test gets its own copy of the arguments');
});

test('every reference solution passes all of its tests, and every starter fails some', { skip }, () => {
  for (const e of PY_EXERCISES) {
    const cases = [...e.tests, ...e.hidden.map(h => ({ ...h, hidden: true }))];
    const opts: ProgramOptions = { mode: 'test', fn: e.fn, cases, compare: e.compare };
    const good = runPy(PY_SOLUTIONS[e.id], opts);
    assert.equal(good.error, null, `${e.id}: solution raised ${good.error}`);
    const failed = good.tests!.filter(t => !t.passed).map(t => `${e.fn}(${t.args}) expected ${t.expected} got ${t.got} ${t.error || ''}`);
    assert.deepEqual(failed, [], `${e.id}: reference solution fails`);
    const starter = runPy(e.starter, opts);
    assert.equal(starter.error, null, `${e.id}: starter raised ${starter.error}`);
    assert.equal(starter.stdout, '', `${e.id}: the starter's demo does not run during tests`);
    assert.ok(!summarizeTests(starter.tests!).allPassed, `${e.id}: the starter must not pass`);
  }
});

test('groups compare ignores the order of groups and of words in a group', { skip }, () => {
  const e = PY_EXERCISES.find(x => x.compare === 'groups')!;
  const shuffled = PY_SOLUTIONS[e.id] + '\n_orig = ' + e.fn + '\ndef ' + e.fn + '(words):\n    return [list(reversed(g)) for g in reversed(_orig(words))]\n';
  const r = runPy(shuffled, { mode: 'test', fn: e.fn, cases: e.tests, compare: 'groups' });
  assert.ok(r.tests!.every(t => t.passed));
  const exact = runPy(shuffled, { mode: 'test', fn: e.fn, cases: [e.tests[0]], compare: 'exact' });
  assert.equal(exact.tests![0].passed, false);
});
