// Checks whether each AI provider in lib/ai-providers.ts answers calls made from a web page.
// Sends the same CORS preflight (OPTIONS) a browser would send from Korkai's live address,
// with no key, and prints one line per provider:
//   CORS <id> status=<n> allow-origin=<…> allow-headers=<…> verdict=ok|blocked
// Usage: node scripts/probe-cors.mjs [origin]
// Needs Node 22.18 or later, which imports .ts files directly (a MODULE_TYPELESS_PACKAGE_JSON warning is harmless).
import { PROVIDERS, chatUrl, requestHeaderNames } from '../lib/ai-providers.ts';

const ORIGIN = process.argv[2] || 'https://dotlearnd.github.io';

function allows(list, wanted) {
  const have = (list || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  // Per the Fetch spec a '*' allows every header except Authorization, which must be listed by name.
  return wanted.every(h => have.includes(h.toLowerCase()) || (have.includes('*') && h.toLowerCase() !== 'authorization'));
}

async function probe(p) {
  const url = chatUrl(p);
  const headers = requestHeaderNames(p);
  let status = 0;
  let allowOrigin = '';
  let allowHeaders = '';
  let error = '';
  try {
    const res = await fetch(url, {
      method: 'OPTIONS',
      headers: {
        Origin: ORIGIN,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': headers.join(','),
      },
      signal: AbortSignal.timeout(15000),
    });
    status = res.status;
    allowOrigin = res.headers.get('access-control-allow-origin') || '';
    allowHeaders = res.headers.get('access-control-allow-headers') || '';
  } catch (e) {
    error = e?.cause?.code || e?.name || 'error';
  }
  const originOk = allowOrigin === '*' || allowOrigin === ORIGIN;
  const ok = status >= 200 && status < 300 && originOk && allows(allowHeaders, headers);
  const show = v => (v ? v.replace(/\s+/g, '') : '-');
  const line = `CORS ${p.id} status=${status || (error ? `error(${error})` : 0)} allow-origin=${show(allowOrigin)} allow-headers=${show(allowHeaders)} verdict=${ok ? 'ok' : 'blocked'}`;
  return { p, ok, line, error };
}

const results = await Promise.all(PROVIDERS.filter(p => p.baseUrl).map(probe));
for (const r of results) console.log(r.line);

const reached = results.filter(r => !r.error);
const differ = reached.filter(r => r.p.browser !== 'unknown' && (r.p.browser === 'ok') !== r.ok);
const unknown = reached.filter(r => r.p.browser === 'unknown');
const unreachable = results.filter(r => r.error);
if (unreachable.length) console.log(`\nCould not reach (network, not CORS): ${unreachable.map(r => r.p.id).join(', ')}`);
if (differ.length) console.log(`\nDiffers from lib/ai-providers.ts: ${differ.map(r => `${r.p.id} (listed ${r.p.browser})`).join(', ')}`);
if (unknown.length) console.log(`Listed as unknown in lib/ai-providers.ts: ${unknown.map(r => `${r.p.id} (probe says ${r.ok ? 'ok' : 'blocked'})`).join(', ')}`);
