// The offline helper of the locked copy. It only looks after the few plain files that open the page (below), keeps to its own folder, and keeps them
// in the page's own store (IndexedDB), not in the cache: another page on the same address may clear every cache it doesn't know.
// The game itself, still locked, is kept by index.html. Nothing here knows the code.
'use strict';
const SHELL = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'], HOME = new URL('./', self.location).href, URLS = SHELL.map(f => new URL(f, HOME).href);
const db = () => new Promise((r, j) => { const q = indexedDB.open('papersound-files', 1); q.onupgradeneeded = () => { for (const s of ['files', 'meta', 'shell']) if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s); }; q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); q.onblocked = () => j(new Error('blocked')); });
const get = async (k) => { const d = await db(); try { return await new Promise((r, j) => { const q = d.transaction('shell').objectStore('shell').get(k); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); }); } finally { d.close(); } };
const put = async (k, v) => { const d = await db(); try { return await new Promise((r, j) => { const t = d.transaction('shell', 'readwrite'); t.objectStore('shell').put(v, k); t.oncomplete = r; t.onerror = t.onabort = () => j(t.error); }); } finally { d.close(); } };
const bring = async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok || r.redirected && r.url !== u) throw new Error('not there'); const v = { type: r.headers.get('content-type') || '', body: await r.arrayBuffer() }; await put(u, v); return v; };
self.addEventListener('install', e => { e.waitUntil(Promise.all(URLS.map(bring)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return;
  const u = q.url.split(/[?#]/)[0], k = u === HOME + 'index.html' ? HOME : u;
  // the link somebody was sent (get/) is the same page under another name: always the newest one, and with no internet the one that is on the phone
  if (u === HOME + 'get/' || u === HOME + 'get/index.html') { e.respondWith(fetch(q).then(r => r.ok ? r : Promise.reject(), () => Promise.reject()).catch(() => get(HOME).catch(() => null).then(v => v ? new Response(v.body, { headers: { 'content-type': v.type } }) : fetch(q)))); return; }
  if (!URLS.includes(k)) return;   // everything else goes its usual way
  // what is on the phone opens at once; a fresh copy is fetched behind it, for the next time
  e.respondWith(get(k).catch(() => null).then(v => {
    if (!v) return fetch(q);
    e.waitUntil(bring(k).catch(() => { }));
    return new Response(v.body, { headers: { 'content-type': v.type } });
  }));
});
