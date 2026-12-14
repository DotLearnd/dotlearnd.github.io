// Korkai service worker: makes the app installable and readable offline.
// - Built files (_next/static) never change, so they are served from the cache first.
// - Pages are fetched fresh when online and kept for offline reading.
// - "Save for offline" on the DSA page asks this worker to store every article.
// - Streak reminders and the weekly summary arrive as push messages (see supabase/functions/reminders).
// The cache keeps its name from before the LearnD -> Korkai rename, so articles saved for
// offline reading survive the update.
const VERSION = 'learnd-v3';
const SCOPE = new URL(self.registration.scope).pathname; // "/" or "/korkai/"
const SHELL = ['', 'learn/', 'learn/dsa/', 'practice/', 'planner/', 'progress/', 'settings/', 'start/', 'companies/', 'resume/', 'offline.html', 'manifest.webmanifest', 'icons/korkai-192.png'].map(p => SCOPE + p);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
  return res;
}

async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    // A page that was never saved: say so plainly instead of showing a different page.
    if (req.mode === 'navigate') {
      const offline = await caches.match(SCOPE + 'offline.html');
      if (offline) return offline;
    }
    throw e;
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return; // Supabase, LeetCode etc. go straight to the network
  if (url.pathname.includes('/_next/static/') || url.pathname.includes('/icons/')) {
    event.respondWith(cacheFirst(req));
  } else {
    event.respondWith(networkFirst(req));
  }
});

// Store a list of pages (and the files each page needs) for offline reading.
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type !== 'precache' || !Array.isArray(data.urls)) return;
  const port = event.ports && event.ports[0];
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    let count = 0;
    for (const u of data.urls) {
      try {
        const res = await fetch(u, { cache: 'no-cache' });
        if (!res.ok) continue;
        await cache.put(u, res.clone());
        count++;
        // Also keep the page's own data file so in-app navigation works offline.
        const html = await res.text();
        const assets = [...html.matchAll(/(?:src|href)="([^"]+\/_next\/static\/[^"]+)"/g)].map(m => m[1]);
        await Promise.all(assets.map(a => caches.match(a).then(hit => hit || fetch(a).then(r => r.ok && cache.put(a, r))).catch(() => {})));
        const dir = u.replace(/\/?$/, '/');
        for (const f of ['index.txt', '__next._tree.txt']) fetch(dir + f).then(r => r.ok && cache.put(dir + f, r)).catch(() => {});
      } catch {}
    }
    port && port.postMessage({ ok: true, count });
  })().catch(err => port && port.postMessage({ error: String(err) })));
});

// ---------- push notifications ----------
// The reminders function sends JSON: { title, body, url, tag }. url is a path inside the app.
function inApp(url) {
  try {
    const u = new URL(url || '', self.registration.scope);
    return u.origin === self.location.origin && u.pathname.startsWith(SCOPE) ? u.href : self.registration.scope;
  } catch {
    return self.registration.scope;
  }
}

self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = String(data.title || 'Korkai').slice(0, 80);
  event.waitUntil(
    self.registration.showNotification(title, {
      body: String(data.body || 'Time for a little practice.').slice(0, 240),
      icon: SCOPE + 'icons/korkai-192.png',
      badge: SCOPE + 'icons/korkai-192.png',
      tag: data.tag || 'korkai-reminder',
      renotify: false,
      data: { url: inApp(data.url) },
    }),
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = inApp(event.notification.data && event.notification.data.url);
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).pathname.startsWith(SCOPE) && 'focus' in w) {
        if (w.url !== target && 'navigate' in w) {
          try { await w.navigate(target); } catch {}
        }
        return w.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
