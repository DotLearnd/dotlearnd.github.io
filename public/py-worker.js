/* Korkai Python runner: runs learners' Python with Pyodide inside this Web Worker, so a slow
 * or endless program never freezes the page. The page stops a run by terminating the worker.
 *
 * The page (lib/py-client.ts) sends { type: 'run', id, indexURL, src, user }:
 *   src   the full program built by lib/py-runner.ts buildProgram() (a driver around the code)
 *   user  the learner's own code, only used to find packages it imports (e.g. numpy)
 * and gets back, in order:
 *   { type: 'loading', id }                  Pyodide is being downloaded (first run only)
 *   { type: 'started', id }                  the program is running (the time limit starts)
 *   { type: 'out', id, kind, text }          printed output as it happens (kind 'out' or 'err')
 *   { type: 'done', id, result }             the driver's JSON result (see parseResult)
 *   { type: 'fatal', id, error, loading }    Pyodide failed to load, or the driver itself failed
 */
'use strict';

var ALLOWED = 'https://cdn.jsdelivr.net/pyodide/';
var STREAM_LIMIT = 100000; // characters of live output per run; the full result still arrives at the end
var pyodide = null;
var current = { id: 0, sent: 0, cut: false };

function emit(kind, text) {
  var t = String(text);
  if (current.sent >= STREAM_LIMIT) return;
  if (current.sent + t.length > STREAM_LIMIT) t = t.slice(0, STREAM_LIMIT - current.sent);
  current.sent += t.length;
  self.postMessage({ type: 'out', id: current.id, kind: String(kind) === 'err' ? 'err' : 'out', text: t });
}

async function load(indexURL) {
  if (typeof indexURL !== 'string' || indexURL.indexOf(ALLOWED) !== 0) throw new Error('Python can only be loaded from ' + ALLOWED);
  importScripts(indexURL + 'pyodide.js');
  // eslint-disable-next-line no-undef
  var py = await loadPyodide({ indexURL: indexURL, stdout: function () {}, stderr: function () {} });
  py.globals.set('__korkai_emit', emit);
  return py;
}

self.onmessage = async function (e) {
  var msg = e.data || {};
  if (msg.type !== 'run') return;
  var id = msg.id;
  var stage = 'loading';
  try {
    if (!pyodide) {
      self.postMessage({ type: 'loading', id: id });
      pyodide = await load(msg.indexURL);
    }
    stage = 'packages';
    // Standard library only by default; also fetch Pyodide packages the code imports (numpy etc.).
    try {
      if (msg.user) await pyodide.loadPackagesFromImports(String(msg.user));
    } catch (err) {
      /* an unknown import fails later with a normal ModuleNotFoundError */
    }
    stage = 'running';
    current = { id: id, sent: 0 };
    self.postMessage({ type: 'started', id: id });
    pyodide.runPython(String(msg.src));
    var result = pyodide.globals.get('__korkai_result');
    self.postMessage({ type: 'done', id: id, result: String(result) });
  } catch (err) {
    self.postMessage({ type: 'fatal', id: id, error: String((err && err.message) || err), loading: stage === 'loading' });
  }
};
