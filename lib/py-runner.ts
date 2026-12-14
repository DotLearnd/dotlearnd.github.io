// Pure logic for the in-browser Python runner: no browser APIs here, so it is unit tested
// with node (and the generated Python is run with a real python3 in tests/python.test.ts).
//
// How a run works:
//   1. buildProgram() wraps the learner's code in a small Python "driver" program.
//   2. The Web Worker (public/py-worker.js) runs that program in Pyodide.
//   3. The driver compiles the learner's code as "main.py" (so line numbers match the editor),
//      runs it with input() fed from the Input box, captures print output, and (by mode)
//      records a line-by-line trace or runs test cases. It never raises: errors come back as
//      a traceback string inside a JSON result stored in the Python global `__korkai_result`.
//   4. parseResult() reads that JSON and cleanTraceback() turns a traceback into a short,
//      friendly message with the learner's line number and a one-line hint.

export type RunMode = 'run' | 'trace' | 'test';
export type Compare = 'exact' | 'groups';

export interface TestCase {
  args: unknown[];
  expected: unknown;
  hidden?: boolean;
}

export interface ProgramOptions {
  mode: RunMode;
  stdin?: string;
  /** test mode: the function to call and its cases. */
  fn?: string;
  cases?: TestCase[];
  compare?: Compare;
  /** trace mode: stop recording after this many steps. */
  traceLimit?: number;
}

export const TRACE_LIMIT = 2000;
export const OUTPUT_LIMIT = 100_000;
/** The file name the learner's code is compiled under; tracebacks point at it. */
export const USER_FILE = 'main.py';

/** A Python string literal for any JS string (JSON string escapes are valid Python escapes). */
export function pyStr(s: string): string {
  return JSON.stringify(s);
}

const DRIVER = String.raw`
import sys, json, traceback, builtins, io, copy, reprlib, types, time, inspect, linecache

def __korkai_run(SRC, MODE, STDIN, CASES_JSON, FN, COMPARE, TRACE_LIMIT, OUT_LIMIT):
    emit = globals().get('__korkai_emit')
    # Lets tracebacks show the learner's source lines (mtime None: linecache never drops it).
    linecache.cache['${USER_FILE}'] = (len(SRC), None, SRC.splitlines(True), '${USER_FILE}')
    CASES = json.loads(CASES_JSON)

    class Stream:
        encoding = 'utf-8'
        errors = 'strict'
        def __init__(self, kind):
            self.kind = kind
            self.parts = []
            self.size = 0
            self.cut = False
            self.pending = ''
        def writable(self):
            return True
        def isatty(self):
            return False
        def write(self, s):
            if not isinstance(s, str):
                raise TypeError('write() argument must be str, not ' + type(s).__name__)
            if self.size < OUT_LIMIT:
                piece = s[:OUT_LIMIT - self.size]
                self.parts.append(piece)
                self.size += len(piece)
                if len(piece) < len(s):
                    self.cut = True
                if emit is not None:
                    self.pending += piece
                    if '\n' in piece or len(self.pending) > 2000:
                        self.flush()
            elif s:
                self.cut = True
            return len(s)
        def flush(self):
            if emit is not None and self.pending:
                text = self.pending
                self.pending = ''
                emit(self.kind, text)
        def text(self):
            return ''.join(self.parts)

    short_r = reprlib.Repr()
    short_r.maxstring = 80
    short_r.maxother = 80
    short_r.maxlist = short_r.maxtuple = short_r.maxset = short_r.maxfrozenset = short_r.maxdeque = 12
    short_r.maxdict = 8
    short_r.maxlevel = 4
    long_r = reprlib.Repr()
    long_r.maxstring = 300
    long_r.maxother = 300
    long_r.maxlist = long_r.maxtuple = long_r.maxset = long_r.maxfrozenset = long_r.maxdeque = 40
    long_r.maxdict = 20
    long_r.maxlevel = 6

    def show(v, r=short_r):
        try:
            if isinstance(v, (types.FunctionType, types.BuiltinFunctionType)):
                try:
                    return v.__name__ + str(inspect.signature(v))
                except Exception:
                    return v.__name__ + '(...)'
            if isinstance(v, type):
                return 'class ' + v.__name__
            return r.repr(v)
        except Exception:
            return '<could not show this value>'

    def tb_text(e):
        text = ''.join(traceback.format_exception(type(e), e, e.__traceback__))
        return text[-8000:]

    out = Stream('out')
    err = Stream('err')
    result = {'stdout': '', 'stderr': '', 'cut': False, 'error': None, 'exit': None, 'vars': [],
              'trace': None, 'traceCut': False, 'tests': None, 'missing': None, 'ms': 0}

    def _input(prompt=''):
        out.write(str(prompt))
        line = sys.stdin.readline()
        if line == '':
            raise EOFError('input() was called but the Input box has no more lines')
        if line.endswith('\n'):
            line = line[:-1]
        out.write(line + '\n')
        return line

    def visible(name, v):
        return not name.startswith('__') and not isinstance(v, types.ModuleType) and v is not _input

    def snapshot(d, with_code=True):
        rows = []
        for k, v in list(d.items()):
            if not visible(k, v):
                continue
            if not with_code and (isinstance(v, (types.FunctionType, type))):
                continue
            rows.append({'name': k, 'type': type(v).__name__, 'repr': show(v)})
        return rows

    events = []
    tstate = {'n': 0, 'on': True}

    def depth(frame):
        d = 0
        f = frame.f_back
        while f is not None:
            if f.f_code.co_filename == '${USER_FILE}':
                d += 1
            f = f.f_back
        return d

    def local_trace(frame, event, arg):
        if not tstate['on']:
            return None
        if event in ('line', 'return'):
            if event == 'return' and frame.f_code.co_name == '<module>':
                return local_trace
            if tstate['n'] >= TRACE_LIMIT:
                tstate['on'] = False
                result['traceCut'] = True
                sys.settrace(None)
                return None
            tstate['n'] += 1
            ev = {'line': frame.f_lineno, 'fn': frame.f_code.co_name, 'depth': depth(frame),
                  'vars': snapshot(frame.f_locals, False), 'out': out.size}
            if event == 'return':
                ev['ret'] = show(arg)
            events.append(ev)
        return local_trace

    def global_trace(frame, event, arg):
        if not tstate['on'] or frame.f_code.co_filename != '${USER_FILE}':
            return None
        return local_trace

    def plain(v):
        if isinstance(v, tuple):
            return [plain(x) for x in v]
        if isinstance(v, list):
            return [plain(x) for x in v]
        if isinstance(v, dict):
            return {k: plain(x) for k, x in v.items()}
        return v

    def same(a, b):
        if isinstance(b, bool) or isinstance(a, bool):
            return isinstance(a, bool) and isinstance(b, bool) and a == b
        if isinstance(b, list):
            return isinstance(a, list) and len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
        if isinstance(b, dict):
            return isinstance(a, dict) and a.keys() == b.keys() and all(same(a[k], b[k]) for k in b)
        if isinstance(b, float) or isinstance(a, float):
            try:
                return abs(a - b) <= 1e-9 * max(1.0, abs(b))
            except Exception:
                return False
        return type(a) == type(b) and a == b

    def same_groups(a, b):
        try:
            norm = lambda g: sorted(sorted(x) for x in g)
            return isinstance(a, list) and all(isinstance(x, list) for x in a) and norm(a) == norm(b)
        except Exception:
            return False

    ns = {'__name__': 'solution' if MODE == 'test' else '__main__', '__builtins__': builtins}
    saved = (sys.stdout, sys.stderr, sys.stdin, builtins.input)
    sys.stdout, sys.stderr, sys.stdin = out, err, io.StringIO(STDIN)
    builtins.input = _input
    start = time.perf_counter()
    try:
        code = None
        try:
            code = compile(SRC, '${USER_FILE}', 'exec')
        except BaseException as e:
            result['error'] = tb_text(e)
        if code is not None:
            try:
                if MODE == 'trace':
                    events.append({'line': 0, 'fn': '<module>', 'depth': 0, 'vars': [], 'out': 0})
                    sys.settrace(global_trace)
                try:
                    exec(code, ns)
                finally:
                    sys.settrace(None)
            except SystemExit as e:
                result['exit'] = e.code if isinstance(e.code, (int, str)) or e.code is None else str(e.code)
            except BaseException as e:
                result['error'] = tb_text(e)
            if MODE == 'test' and result['error'] is None:
                f = ns.get(FN)
                if not callable(f):
                    result['missing'] = FN
                else:
                    rows = []
                    for case in CASES:
                        row = {'hidden': bool(case.get('hidden')),
                               'args': ', '.join(show(a, long_r) for a in case['args']),
                               'expected': show(case['expected'], long_r),
                               'got': None, 'passed': False, 'error': None}
                        try:
                            got = f(*copy.deepcopy(case['args']))
                        except BaseException as e:
                            row['error'] = tb_text(e)
                        else:
                            row['got'] = show(got, long_r)
                            g = plain(got)
                            row['passed'] = same_groups(g, case['expected']) if COMPARE == 'groups' else same(g, case['expected'])
                        rows.append(row)
                    result['tests'] = rows
    finally:
        result['ms'] = round((time.perf_counter() - start) * 1000)
        out.flush()
        err.flush()
        sys.stdout, sys.stderr, sys.stdin, builtins.input = saved
    result['vars'] = snapshot(ns)
    result['stdout'] = out.text()
    result['stderr'] = err.text()
    result['cut'] = out.cut or err.cut
    if MODE == 'trace':
        events.append({'line': 0, 'fn': '<module>', 'depth': 0, 'vars': snapshot(ns, False), 'out': out.size, 'end': True})
        result['trace'] = events
    return json.dumps(result)
`;

/**
 * The Python source the worker runs. It defines the driver, calls it with the learner's code
 * and stores the JSON result in the global `__korkai_result`.
 */
export function buildProgram(code: string, opts: ProgramOptions): string {
  const cases = opts.mode === 'test' ? opts.cases || [] : [];
  const args = [
    pyStr(code),
    pyStr(opts.mode),
    pyStr(opts.stdin || ''),
    pyStr(JSON.stringify(cases)),
    pyStr(opts.fn || ''),
    pyStr(opts.compare || 'exact'),
    String(Math.max(1, Math.floor(opts.traceLimit ?? TRACE_LIMIT))),
    String(OUTPUT_LIMIT),
  ];
  return `${DRIVER}\n__korkai_result = __korkai_run(${args.join(', ')})\n`;
}

// ---------- results ----------

export interface VarRow {
  name: string;
  type: string;
  repr: string;
}

export interface TraceStep {
  line: number;
  fn: string;
  depth: number;
  vars: VarRow[];
  /** Characters of output printed before this step. */
  out: number;
  ret?: string;
  end?: boolean;
}

export interface TestRow {
  hidden: boolean;
  args: string;
  expected: string;
  got: string | null;
  passed: boolean;
  error: string | null;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  cut: boolean;
  error: string | null;
  exit: number | string | null;
  vars: VarRow[];
  trace: TraceStep[] | null;
  traceCut: boolean;
  tests: TestRow[] | null;
  missing: string | null;
  ms: number;
}

export function parseResult(json: string): RunResult {
  const r = JSON.parse(json) as Partial<RunResult>;
  return {
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    cut: !!r.cut,
    error: r.error ?? null,
    exit: r.exit ?? null,
    vars: Array.isArray(r.vars) ? r.vars : [],
    trace: Array.isArray(r.trace) ? r.trace : null,
    traceCut: !!r.traceCut,
    tests: Array.isArray(r.tests) ? r.tests : null,
    missing: r.missing ?? null,
    ms: typeof r.ms === 'number' ? r.ms : 0,
  };
}

// ---------- friendly errors ----------

export interface FriendlyError {
  type: string;
  message: string;
  /** Line in the learner's code (the innermost main.py frame), or null when unknown. */
  line: number | null;
  /** The learner's own frames, outermost first. */
  frames: { line: number; fn: string | null }[];
  hint: string | null;
  /** One line, e.g. "NameError on line 3: name 'x' is not defined". */
  summary: string;
  /** The traceback with Pyodide's and the runner's own frames removed. */
  cleaned: string;
}

export const HINTS: Record<string, string> = {
  NameError: 'A name is used before it is given a value, or it is misspelled. Check the spelling and that it is assigned above this line (names are case-sensitive).',
  UnboundLocalError: 'This function assigns to the variable, so Python treats it as local everywhere in the function. Give it a value before reading it, or pass it in as a parameter.',
  IndentationError: 'Python uses indentation for blocks: after a line ending in ":" indent the next lines by 4 spaces, and keep lines in the same block lined up.',
  TabError: 'Tabs and spaces are mixed in the indentation. Use 4 spaces everywhere (the Tab key here inserts spaces).',
  SyntaxError: 'Python could not read this line. Look for a missing ":", bracket, quote or comma here or at the end of the line above.',
  TypeError: 'A value has the wrong type for this operation, for example adding a str to an int, or calling a function with the wrong number of arguments.',
  IndexError: 'An index is outside the list or string. Valid indexes run from 0 to len(x) - 1, so check loop bounds and empty lists.',
  KeyError: 'The key is not in the dictionary. Check with "key in d" first, or use d.get(key, default).',
  ZeroDivisionError: 'Something was divided by zero. Check the divisor (often a length or a count) before dividing.',
  RecursionError: 'The function called itself too many times. Make sure the base case is reached and returns, and that each call moves towards it.',
  AttributeError: 'This value does not have that method or attribute. Check its type (for example a list has append, a str does not) and the spelling.',
  ValueError: 'The type is right but the value is not, for example int("abc") or unpacking the wrong number of items.',
  EOFError: 'input() ran out of lines. Add one line per input() call to the Input box.',
  ModuleNotFoundError: 'This module is not available here. The standard library works; most other packages do not.',
  AssertionError: 'An assert statement was false. Print the values it compares to see why.',
};

const FRAME = /^\s*File "([^"]*)", line (\d+)(?:, in (.+))?\s*$/;
const EXC_LINE = /^([A-Za-z_][\w.]*)(?::\s?(.*))?$/;

/** Turns a Python (or Pyodide) traceback into a short message about the learner's own code. */
export function cleanTraceback(tb: string): FriendlyError {
  const lines = tb.replace(/\r\n/g, '\n').replace(/\s+$/, '').split('\n');
  // The exception line: the last line that is not indented and looks like "Type: message".
  let excAt = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (!l || /^\s/.test(l)) continue;
    if (/^(Traceback|During handling|The above exception)/.test(l)) continue;
    if (EXC_LINE.test(l)) { excAt = i; break; }
  }
  let type = 'Error';
  let message = '';
  if (excAt >= 0) {
    const m = EXC_LINE.exec(lines[excAt])!;
    type = m[1].split('.').pop() || m[1];
    message = (m[2] || '').trim();
  } else {
    message = lines.filter(Boolean).pop()?.trim() || '';
  }
  // Keep only frames from the learner's file, with the source lines and markers under them.
  const frames: FriendlyError['frames'] = [];
  const kept: string[] = [];
  const upTo = excAt >= 0 ? excAt : lines.length;
  for (let i = 0; i < upTo; i++) {
    const m = FRAME.exec(lines[i]);
    if (!m) continue;
    if (m[1] !== USER_FILE) continue;
    const fn = m[3] ? m[3].trim() : null;
    frames.push({ line: Number(m[2]), fn });
    kept.push(`  Line ${m[2]}${fn && fn !== '<module>' ? `, in ${fn}()` : ''}`);
    // The source line, the ^^^ markers and "[Previous line repeated N more times]" follow a frame.
    for (let j = i + 1; j < upTo && !FRAME.test(lines[j]) && /^\s/.test(lines[j]); j++) kept.push(lines[j]);
  }
  const line = frames.length ? frames[frames.length - 1].line : null;
  const hint = HINTS[type] || null;
  const where = line !== null ? ` on line ${line}` : '';
  const summary = `${type}${where}${message ? `: ${message}` : ''}`;
  const cleaned = [...kept, `${type}${message ? `: ${message}` : ''}`].join('\n');
  return { type, message, line, frames, hint, summary, cleaned };
}

/** Summary of a test run, counting visible and hidden tests separately. */
export function summarizeTests(rows: TestRow[]) {
  const vis = rows.filter(r => !r.hidden);
  const hid = rows.filter(r => r.hidden);
  return {
    visible: vis.length,
    visiblePassed: vis.filter(r => r.passed).length,
    hidden: hid.length,
    hiddenPassed: hid.filter(r => r.passed).length,
    allPassed: rows.length > 0 && rows.every(r => r.passed),
  };
}
