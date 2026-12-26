// Keeps the app itself on the phone so it opens without internet, takes what other apps share with it, and sends waiting changes in the background.
importScripts('config.js', 'core.js', 'watch.js', 'pictures.js');
const V = 'dw-0.19.0', SHELL = ['./', 'app.js', 'core.js', 'watch.js', 'pictures.js', 'config.js', 'manifest.webmanifest', 'sora.woff2', 'icon-192.png'];
const db = Core.store(), home = new URL('./', self.registration.scope).href, core = Core.open({ db, fetch: (u, o) => fetch(u, o), clientId: self.CLIENT_ID, home, net: () => (navigator.connection && navigator.connection.type) || '' });
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (u.origin !== location.origin || u.pathname.endsWith('/privacy.html')) return;
  if (e.request.method === 'POST' && u.href === new URL('share', home).href) { e.respondWith(shared(e.request)); return; }
  if (e.request.method === 'GET' && u.href.startsWith(home)) e.respondWith(caches.open(V).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
async function shared(req) {
  try {
    const f = await req.formData(), files = f.getAll('files').filter((x) => x && typeof x === 'object').map((x) => ({ name: x.name || 'File', blob: x }));
    await db.inbox.put('now', { files, text: [f.get('title'), f.get('text'), f.get('url')].filter((x) => typeof x === 'string' && x).join(' ').slice(0, 2000), at: Date.now() });
  } catch (_) { return Response.redirect(home + '?share=failed', 303); }
  return Response.redirect(home + '?share=1', 303);
}
self.addEventListener('sync', (e) => { if (e.tag === 'send' && self.CLIENT_ID) e.waitUntil(navigator.locks.request('dw-sync', async () => { const r = await core.sync(); if (r.held) { await new Promise((y) => setTimeout(y, Math.min(r.held, 8000) + 50)); await core.sync(); } }).then(() => navigator.locks.request('dw-look', () => core.look(Watch, openPictures((u, o) => fetch(u, o), '', true)))).then(async () => { for (const c of await self.clients.matchAll()) c.postMessage('synced'); })); });
