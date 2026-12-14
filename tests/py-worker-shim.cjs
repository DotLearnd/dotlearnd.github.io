// Test helper for tests/py-worker.test.ts: runs public/py-worker.js in a Node worker thread
// with a stand-in for Pyodide that runs the program with a real python3 instead.
const { parentPort, workerData } = require('node:worker_threads');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const vm = require('node:vm');

const self = { postMessage: m => parentPort.postMessage(m), onmessage: null };
const loaded = [];

function importScripts(url) {
  if (workerData.failLoad) throw new Error('NetworkError: could not load ' + url);
  loaded.push(url);
}

async function loadPyodide({ indexURL }) {
  const globals = new Map();
  return {
    indexURL,
    globals: { get: k => globals.get(k), set: (k, v) => globals.set(k, v) },
    async loadPackagesFromImports() {},
    runPython(src) {
      const out = execFileSync(workerData.python, ['-I', '-c', src + '\nimport sys\nsys.__stdout__.write("@@R@@" + __korkai_result)\n'], { encoding: 'utf8', timeout: 8000 });
      // Like Pyodide, hand any printed text to the emit hook so streaming is exercised too.
      const result = out.slice(out.lastIndexOf('@@R@@') + 5);
      const emit = globals.get('__korkai_emit');
      const parsed = JSON.parse(result);
      if (emit && parsed.stdout) emit('out', parsed.stdout);
      globals.set('__korkai_result', result);
    },
  };
}

const ctx = vm.createContext({ self, importScripts, loadPyodide, console });
vm.runInContext(fs.readFileSync(workerData.script, 'utf8'), ctx, { filename: 'py-worker.js' });
parentPort.on('message', data => {
  if (data && data.type === 'loaded?') return parentPort.postMessage({ type: 'loaded', urls: loaded });
  self.onmessage && self.onmessage({ data });
});
