// Offline cache for Finanztresor. Caches only the app's own static files – never any user data.
// Integrity: every file is pinned by its SHA-256 hash (injected at build time). A cached response that
// does not match – e.g. because another page on the same origin overwrote Cache Storage – is never
// served; the cache is purged and the authentic file is fetched again.
const CACHE = 'finanztresor-RmvBWmuxL0mo';
const HASHES = {"index.html":"RmvBWmuxL0mo5sVCewcNdPpWzH+3CfrdH0EHocJU1Lc=","manifest.webmanifest":"Ew8fOzTlQwlxST7mJC3MMP2xzcZlGwyqJWyEVOQ8yiU=","icon.svg":"kW88dUXqUUng0Cz9F0w7EL5+AW9IT+9TFi4opKRIcUI=","icon-192.png":"7wZf+wrYa6UL7KYk5V1RQoLX5toBoWDeNNGDva+bV5I=","icon-512.png":"Y9etM1Tt/1v1DRyO+aFdZsFiGM8VjBXHS1dDvr5/c+E=","icon-maskable-512.png":"LSlq1HrFTGt6SMqDgO1Khr4DgM/0h6aRv5jGtlb7RU8=","apple-touch-icon.png":"4xvnDYKSdkHM5u/hhLKJ3eOWRDfCNJAZyv0f04gPRtY="};
const scopeUrl = () => self.registration.scope;
const nameOf = url => { const u = new URL(url); u.search = ''; u.hash = ''; const rel = u.href.startsWith(scopeUrl()) ? u.href.slice(scopeUrl().length) : null; return rel === '' ? 'index.html' : rel; };
async function digest(res) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer()));
  let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s);
}
async function fetchVerified(name) {
  const res = await fetch(new URL(name, scopeUrl()), { cache: 'no-store' });
  if (!res.ok || (await digest(res)) !== HASHES[name]) throw new Error('integrity mismatch: ' + name);
  return res;
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const name of Object.keys(HASHES)) await c.put(new URL(name, scopeUrl()), await fetchVerified(name));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const name = nameOf(req.url);
  if (!name || !Object.hasOwn(HASHES, name)) return; // not ours – let the browser handle it
  e.respondWith((async () => {
    try {
      const c = await caches.open(CACHE);
      const hit = await c.match(new URL(name, scopeUrl()));
      if (hit && (await digest(hit)) === HASHES[name]) return hit;
      if (hit) await Promise.all((await caches.keys()).map(k => caches.delete(k))); // tampered cache → purge everything
      const fresh = await fetchVerified(name);
      await (await caches.open(CACHE)).put(new URL(name, scopeUrl()), fresh.clone());
      return fresh;
    } catch {
      return fetch(req); // network copy (e.g. a newer deploy); the page's own CSP still applies
    }
  })());
});
