// What the phone does without its screens: keeps your changes, sends them to Drive, and reads the PC's list. Shared by the page, its background part and the tests.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Core = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file', API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files', TOKEN = 'https://oauth2.googleapis.com/token', AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
  const CHUNK = 4 * 1024 * 1024, BIG = 100e6, HASH = 200e6, FOLDER = 'DesktopWidgets';
  const oops = (kind, text) => Object.assign(new Error(text), { kind });
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rnd = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
  const sum = async (blob) => (blob.size > HASH ? '' : hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())));

  // The PC's list with your waiting changes on top. ops: from the oldest to the newest.
  function view(list, ops, files = [], wants = {}) {
    const v = JSON.parse(JSON.stringify(list || { applied: [], made: {}, errors: [], ready: [], shelves: [], deadlines: [], todos: [], events: [] })), done = new Set(v.applied), made = v.made || {};
    const real = (id) => (String(id).startsWith('new:') && made[id.slice(4)]) || id, books = v.shelves.flatMap((s) => s.books || []), secs = v.shelves.flatMap((s) => s.sections || []);
    const book = (id) => books.find((b) => b.id === real(id)), at = (l, id) => (l || []).find((x) => x.id === real(id) || x.id === id), low = (x) => String(x).toLowerCase(), hasDir = (b, d) => (b.dirs || []).some((x) => low(x) === low(d)), bin = (title, from, tag) => { v.bin = [{ id: '', title, tag: tag || '', from, left: 14, wait: true }].concat(v.bin || []); };
    for (const b of books) for (const f of b.files) f.k = f.n;
    for (const o of ops) {
      if (done.has(o.id) || o.failed) continue; const id = 'new:' + o.id, b = o.book && book(o.book), when = o.done ? o.at : null; let x;
      if (o.do === 'todo-add') v.todos.unshift({ id, title: o.title, date: o.date || null, time: null, done: null, wait: true });
      else if (o.do === 'deadline-add') v.deadlines.push({ id, title: o.title, date: o.date, time: null, done: null, wait: true });
      else if (o.do === 'todo-done') { if ((x = at(v.todos, o.on))) Object.assign(x, { done: when, wait: true }); }
      else if (o.do === 'deadline-done') { if ((x = at(v.deadlines, o.on))) Object.assign(x, { done: when, wait: true }); }
      else if (o.do === 'item-add') { if (b) b.items.push({ id, title: o.title, date: o.date || null, time: null, done: null, wait: true }); }
      else if (o.do === 'item-done') { if (b && (x = at(b.items, o.on))) Object.assign(x, { done: when, wait: true }); }
      else if (o.do === 'note-add') { if (b) b.notes.unshift({ id, title: o.title || 'Note', text: o.text || '', at: o.at, wait: true }); }
      else if (o.do === 'note-edit') { if (b && (x = at(b.notes, o.on))) Object.assign(x, { title: o.title || 'Note', text: o.text || '', wait: true }); }
      else if (o.do === 'watch-add') { const s = secs.find((y) => y.id === o.section); if (s) s.items.push({ id, title: o.show || o.title, status: 0, url: o.url || '', wait: true }); }
      else if (o.do === 'rename-file') { if (b && (x = b.files.find((f) => f.n === o.name))) Object.assign(x, { n: o.to, wait: true }); }
      else if (o.do === 'watch-status') { for (const s of secs) if ((x = at(s.items, o.on))) Object.assign(x, { status: o.status, wait: true }); }
      else if (o.do === 'folder-add') { if (b && !hasDir(b, o.name)) b.dirs = (b.dirs || []).concat(o.name); }
      else if (o.do === 'folder-rename') { if (b) { b.dirs = (b.dirs || []).map((d) => (d === o.dir ? o.name : d)); for (const f of b.files) if (dirOf(f.n) === o.dir) f.n = join(o.name, baseOf(f.n)); } }
      else if (o.do === 'folder-cut') { if (b && hasDir(b, o.dir)) { b.dirs = b.dirs.filter((d) => d !== o.dir); b.files = b.files.filter((f) => dirOf(f.n) !== o.dir); bin(o.dir, b.code, 'Folder'); } }
      else if (o.do === 'files-move') { if (b) for (const f of b.files) if (o.names.includes(f.n)) f.n = join(o.dir, baseOf(f.n)); }
      else if (o.do === 'files-cut') { if (b) { for (const f of b.files) if (o.names.includes(f.n)) bin(baseOf(f.n), [b.code, dirOf(f.n)].filter(Boolean).join(', ')); b.files = b.files.filter((f) => !o.names.includes(f.n)); } }
      else if (o.do === 'item-cut') { if (b && (x = at(b.items, o.on))) { b.items = b.items.filter((y) => y !== x); bin(x.title, b.code); } }
      else if (o.do === 'note-cut') { if (b && (x = at(b.notes, o.on))) { b.notes = b.notes.filter((y) => y !== x); bin(x.title, b.code, 'Note'); } }
      else if (o.do === 'watch-cut') { for (const s of secs) if ((x = at(s.items, o.on))) { s.items = s.items.filter((y) => y !== x); bin(x.title, s.name); } }
      else if (o.do === 'bin-keep') v.bin = (v.bin || []).filter((y) => y.id !== o.on);
      else if (o.do === 'file') { if (b) b.files.push({ n: join(o.dir && hasDir(b, o.dir) ? o.dir : '', o.name), s: o.size, state: 'waiting', op: o.id }); }
    }
    const here = new Set(files), coming = new Set(Object.values(wants).map((w) => w.book + '|' + w.name));
    for (const b of books) for (const f of b.files) if (!f.state) { const k = b.id + '|' + f.n; f.state = here.has(k) || here.has(b.id + '|' + f.k) ? 'phone' : coming.has(k) ? 'coming' : 'pc'; }
    return v;
  }
  // A file in a folder is called 'Photos/Wing.jpg'.
  const dirOf = (n) => (n.includes('/') ? n.slice(0, n.indexOf('/')) : ''), baseOf = (n) => n.slice(n.indexOf('/') + 1), join = (d, n) => (d ? d + '/' + n : n);
  const MEDIA = /\.(jpe?g|png|webp|gif|bmp|avif|heic|mp4|m4v|mov|webm|mkv|avi|wmv)$/i, isMedia = (n) => MEDIA.test(n), isVideo = (n) => /\.(mp4|m4v|mov|webm|mkv|avi|wmv)$/i.test(n);
  // A name for a folder, as Windows takes it. '' when nothing was typed.
  const folderName = (t) => { const n = String(t || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[.$~\s]+/, '').slice(0, 40).replace(/[. ]+$/, ''); return /[\p{L}\p{N}]/u.test(n) ? n : ''; };
  // A new name for a file; its ending stays. '' when nothing was typed.
  const ending = (n) => (/\.[^.\s]{1,15}$/.exec(n) || [''])[0];
  function rename(old, typed) { const e = ending(old); let t = String(typed || '').trim(); if (e && t.toLowerCase().endsWith(e.toLowerCase())) t = t.slice(0, -e.length); t = t.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); return /[\p{L}\p{N}]/u.test(t) ? t + e : ''; }
  // What makes two searches the same one.
  const lookKey = (kind, x) => kind + '|' + (x.url || '') + '|' + x.title;
  // The picture YouTube has for a video.
  function videoPic(url) { let u; try { u = new URL(url); } catch (_) { return ''; } const h = u.hostname.replace(/^(www|m|music)\./, ''), id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? u.searchParams.get('v') || (/^\/(?:shorts|live)\/([\w-]+)/.exec(u.pathname) || [])[1] : ''; return /^[\w-]{6,20}$/.test(id || '') ? 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' : ''; }
  // Everything with a date that is still open, the nearest first.
  function deadlines(v) {
    const all = v.deadlines.map((d) => ({ ...d, book: '', from: '' })); for (const s of v.shelves) for (const b of s.books || []) for (const i of b.items) if (i.date) all.push({ ...i, book: b.id, from: b.code });
    return all.filter((d) => !d.done).sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')));
  }

  // db: get(k), set(k, v), del(k) for small things; queue: all(), put(op), del(id); files: keys(), put(key, x), get(key), del(key)
  function open({ db, fetch, clientId, home, net = () => '', now = Date.now }) {
    // ---- sign-in. The code goes back to this page only, and is worth nothing without the check that never leaves the phone.
    async function begin(silent) {
      const check = rnd(48), state = rnd(18), plain = await db.get('implicit'); await db.set('signing', { check, state });
      const p = { client_id: clientId, redirect_uri: home, scope: SCOPE, state, ...(plain ? { response_type: 'token' } : { response_type: 'code', access_type: 'offline', code_challenge: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(check))), code_challenge_method: 'S256' }) };
      if (silent) p.prompt = 'none'; else if (!plain) p.prompt = 'consent'; return AUTH + '?' + new URLSearchParams(p);
    }
    async function token(form) {
      let r; try { r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, ...form }).toString() }); } catch (_) { throw oops('offline', 'no connection'); }
      let j = {}; try { j = await r.json(); } catch (_) { /* below */ } if (r.ok && j.access_token) return j; throw Object.assign(oops(r.status >= 500 || r.status === 429 ? 'busy' : 'signin', 'sign-in answered ' + r.status), { code: j.error || '', secret: /client_secret/i.test(j.error_description || '') || j.error === 'invalid_client' });
    }
    const keep = (j, refresh) => db.set('auth', { access: j.access_token, until: now() + ((Number(j.expires_in) || 3600) - 120) * 1000, refresh: j.refresh_token || refresh || '' });
    // Google sent you back here. Gives '' when signed in, 'again' to go round once more, or what went wrong.
    async function finish(url) {
      const u = new URL(url), p = new URLSearchParams(u.hash.slice(1)); for (const [k, x] of u.searchParams) if (!p.has(k)) p.set(k, x); if (!p.has('state') || !(p.has('code') || p.has('access_token') || p.has('error'))) return null;
      const s = await db.get('signing'); await db.del('signing'); if (!s || s.state !== p.get('state')) return 'That sign-in was not started here. Try again.'; if (p.has('error')) return p.get('error') === 'access_denied' ? 'You did not allow it on Google\u2019s page.' : 'Sign in to go on.';
      let j; if (p.has('access_token')) j = { access_token: p.get('access_token'), expires_in: p.get('expires_in'), scope: p.get('scope') };
      else { try { j = await token({ grant_type: 'authorization_code', code: p.get('code'), code_verifier: s.check, redirect_uri: home }); } catch (e) { if (e.secret) { await db.set('implicit', true); return 'again'; } return e.kind === 'offline' ? 'No internet. Try again when you are online.' : 'Google did not accept the sign-in. Try again.'; } }
      if (!String(j.scope || '').split(/[ +]/).includes(SCOPE)) return 'The box for Google Drive was not ticked. Sign in again and tick it.'; await keep(j); return '';
    }
    async function bearer() {
      const a = await db.get('auth'); if (!a) throw oops('signin', 'not signed in'); if (a.access && now() < a.until) return a.access; if (!a.refresh) throw oops('signin', 'the sign-in is over');
      const j = await token({ grant_type: 'refresh_token', refresh_token: a.refresh }); await keep(j, a.refresh); return j.access_token;
    }
    async function call(url, o = {}, again = true) {
      const t = await bearer(); let r; try { r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + t } }); } catch (_) { throw oops('offline', 'no connection'); }
      if (r.status === 401) { const a = await db.get('auth'); if (a) await db.set('auth', { ...a, until: 0 }); if (again && a && a.refresh) return call(url, o, false); throw oops('signin', 'the sign-in is over'); } if (r.ok || (o.fine || []).includes(r.status)) return r;
      let why = ''; try { why = (await r.json()).error.errors[0].reason; } catch (_) { /* none given */ } throw oops(/storageQuota/i.test(why) ? 'full' : r.status === 404 ? 'gone' : 'busy', 'Drive answered ' + r.status);
    }
    const body = (x) => ({ headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(x) });
    const find = async (q) => (await (await call(API + '?' + new URLSearchParams({ q: 'trashed=false and ' + q, orderBy: 'createdTime', pageSize: '50', fields: 'files(id,name,modifiedTime,size)' }))).json()).files || [];
    async function folder() { let id = await db.get('folder'); if (id) return id; const f = (await find("mimeType='application/vnd.google-apps.folder' and name='" + FOLDER + "'"))[0]; id = f ? f.id : (await (await call(API + '?fields=id', { method: 'POST', ...body({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json()).id; await db.set('folder', id); return id; }
    async function write(name, data) {
      const mark = 'dw' + rnd(12).replace(/\W/g, ''), text = '--' + mark + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name, parents: [await folder()] }) + '\r\n--' + mark + '\r\nContent-Type: application/json\r\n\r\n' + JSON.stringify(data) + '\r\n--' + mark + '--';
      try { await call(UP + '?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + mark }, body: text }); } catch (e) { if (e.kind === 'gone') await db.del('folder'); throw e; }
    }
    // In pieces of 4 MB. After a break it goes on where Google says it stopped.
    async function upload(op, tell) {
      const b = op.blob, size = b.size, put = async (head, part) => { try { return await fetch(op.up, { method: 'PUT', headers: { 'Content-Range': head }, body: part }); } catch (_) { throw oops('offline', 'no connection'); } }; let from = 0, r = null;
      if (op.up) { r = await put('bytes */' + size); if (r.status === 404 || r.status === 410) { op.up = ''; r = null; } }
      if (!op.up) { let s; try { s = await call(UP + '?uploadType=resumable&fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(size) }, body: JSON.stringify({ name: op.name, parents: [await folder()] }) }); } catch (e) { if (e.kind === 'gone') await db.del('folder'); throw e; } op.up = s.headers.get('location'); if (!op.up) throw oops('busy', 'no upload address'); await db.queue.put(op); }
      for (;;) {
        if (r) { if (r.ok) return (await r.json()).id; if (r.status !== 308) { op.up = ''; await db.queue.put(op); throw oops('busy', 'the upload stopped with ' + r.status); } const m = /-(\d+)$/.exec(r.headers.get('range') || ''); from = m ? Number(m[1]) + 1 : 0; }
        tell(op, size ? from / size : 0); const to = Math.min(size, from + CHUNK); r = await put(size ? 'bytes ' + from + '-' + (to - 1) + '/' + size : 'bytes */0', b.slice(from, to));
      }
    }
    // One change you made. It is written on the phone first, so it is never lost.
    let last = 0;
    async function add(what) { last = Math.max(last + 1, now()); const op = { dw: 1, id: rnd(16), n: last, at: now(), ...what }; if (op.blob) op.size = op.blob.size; if (op.do === 'want') await db.set('wants', { ...await db.get('wants'), [op.id]: { book: op.book, name: op.name, at: now() } }); await db.queue.put(op); return op; }
    const holds = async (op) => op.blob && op.size > BIG && op.wifi && net() !== 'wifi' && net() !== '';

    async function moveFile(book, from, to) { if (from === to) return; const x = await db.files.get(book + '|' + from); if (!x) return; await db.files.put(book + '|' + to, { ...x, name: baseOf(to) }); await db.files.del(book + '|' + from); }
    // Every file of a folder on this phone, when the folder gets another name.
    async function moveFolder(book, from, to) { for (const k of await db.files.keys()) if (k.startsWith(book + '|' + from + '/')) await moveFile(book, k.slice(book.length + 1), to + k.slice(book.length + 1 + from.length)); }
    // A small copy of a photo: from this phone, or else from Drive. null when it cannot be had now.
    const getting = new Map();
    async function photo(mark, id) {
      const k = 'photo:' + mark, x = await db.files.get(k); if (x) return x.blob; if (!id) return null; if (getting.has(k)) return getting.get(k);
      const run = (async () => { const r = await call(API + '/' + encodeURIComponent(id) + '?alt=media'); let b; try { b = await r.arrayBuffer(); } catch (_) { throw oops('offline', 'the download stopped'); } if (!b.byteLength) return null; const blob = new Blob([b], { type: 'image/jpeg' }); try { await db.files.put(k, { blob, name: '', size: blob.size, at: now() }); } catch (_) { /* no space: it still shows now */ } return blob; })().finally(() => getting.delete(k)); getting.set(k, run); return run;
    }
    // Copies nobody uses any more leave the phone. On Wi-Fi the missing ones are fetched, so they also show without internet.
    async function photos(list) {
      const all = new Map(); for (const s of list.shelves) for (const b of s.books || []) for (const f of b.files) if (f.p) all.set(f.p, f.pid); const have = new Set((await db.files.keys()).filter((k) => k.startsWith('photo:')).map((k) => k.slice(6)));
      for (const m of have) if (!all.has(m)) await db.files.del('photo:' + m); if (net() !== 'wifi') return; const todo = [...all].filter(([m]) => !have.has(m)).slice(0, 60);
      for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(async ([m, id]) => { try { await photo(m, id); } catch (e) { if (e.kind === 'offline' || e.kind === 'signin') throw e; } }));
    }
    // The phone looks for a picture itself, in the same places as the PC, so the PC can be off. Each name is looked for once.
    // Watch, find: see watch.js and pictures.js. Gives true when something new was found.
    async function look(Watch, find) {
      const v = view(await db.get('list'), await db.queue.all()), own = { ...await db.get('own') }, need = new Map(), have = new Set(await db.get('covers') || []); let news = false;
      for (const sh of v.shelves) for (const c of sh.sections || []) for (const x of c.items) if (!have.has(x.pic) && !x.none) need.set(lookKey(c.kind, x), { x, c });
      for (const k of Object.keys(own)) if (!need.has(k)) { delete own[k]; await db.del('own:' + k); }
      await db.set('own', own);
      for (const [k, { x, c }] of need) {
        const was = own[k]; if (was && (!was.bad || was.bad >= 5 || now() - was.at < 3600000)) continue; let r = null;
        try {
          const vid = videoPic(x.url), name = Watch.lookFor(x); if (vid) r = { image: vid, found: '' }; else if (name && c.kind !== 'ask' && !Watch.isVideo(x.url)) r = await find.find(name, c.kind, Watch.thing(c.name));
          let blob = null, addr = r ? r.image.replace(/^(https:\/\/covers\.openlibrary\.org\/.+)-L\.jpg$/, '$1-M.jpg') : '';
          // Some places only let a page show a picture, not keep it. Then its address is kept, and it shows while you are online.
          if (addr) { try { const g = await fetch(addr, { credentials: 'omit', signal: AbortSignal.timeout(20000) }); if (g.ok) { const b = await g.blob(); if (/^image\//.test(b.type) && b.size > 500 && b.size < 4e6) blob = b; } } catch (_) { /* shown from its address */ } }
          if (blob) await db.set('own:' + k, blob); own[k] = { at: now(), found: r ? r.found || '' : '', addr: blob ? '' : addr, kept: !!blob }; if (r) news = true;
        } catch (_) { own[k] = { at: now(), bad: ((was && was.bad) || 0) + 1 }; }
        await db.set('own', own);
      }
      return news;
    }
    // Watchlist pictures: only the ones this phone does not have yet, four at a time. One that is missing never stops the rest.
    async function covers(list) {
      const all = new Map(); for (const s of list.shelves) for (const c of s.sections || []) for (const x of c.items) if (x.pic && x.picId) all.set(x.pic, x.picId);
      const have = new Set(await db.get('covers') || []), todo = [...all].filter(([n]) => !have.has(n)), note = () => db.set('covers', [...have]);
      for (const n of [...have]) if (!all.has(n)) { await db.del('cover:' + n); have.delete(n); } await note();
      for (let i = 0; i < todo.length; i += 4) {
        await Promise.all(todo.slice(i, i + 4).map(async ([n, id]) => { let r; try { r = await call(API + '/' + encodeURIComponent(id) + '?alt=media'); } catch (e) { if (e.kind === 'offline' || e.kind === 'signin') throw e; return; } let b; try { b = await r.arrayBuffer(); } catch (_) { throw oops('offline', 'the download stopped'); } if (b.byteLength) { await db.set('cover:' + n, new Blob([b], { type: 'image/jpeg' })); have.add(n); } })); await note();
      }
    }
    // One round: send, read, fetch what the PC put ready. tell(op, part) while something large is sent.
    async function sync(tell = () => {}) {
      let held = 0; for (const op of await db.queue.all()) {
        if (op.hold && !op.sent && !op.failed && op.hold > now()) { held = op.hold - now(); break; }      // you can still take it back; what came after it waits too
        if (op.sent || op.failed || await holds(op)) continue;
        if (op.do === 'file' && !op.drive) { if (op.sha === undefined) { op.sha = await sum(op.blob); await db.queue.put(op); } op.drive = await upload(op, tell); await db.queue.put(op); }
        const { blob, up, drive, sent, wifi, hold, undo, ...plain } = op; await write('change-' + op.id + '.json', op.do === 'file' ? { ...plain, blob: drive } : plain); op.sent = true; await db.queue.put(op);
      }
      const f = (await find("name='list.json'")).sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime))[0]; let list = await db.get('list');
      if (f && (await db.get('listAt')) !== f.id + f.modifiedTime) { const j = await (await call(API + '/' + f.id + '?alt=media')).json(); if (j && j.dw === 1 && Array.isArray(j.shelves)) { list = j; await db.set('list', j); await db.set('listAt', f.id + f.modifiedTime); } }
      if (!list) return { list: null, held };
      const applied = new Set(list.applied), wants = { ...await db.get('wants') }; let changed = false;
      for (const op of await db.queue.all()) if (applied.has(op.id)) {
        const bad = list.errors.find((e) => e.id === op.id); if (op.do === 'rename-file' && !op.failed) await moveFile(op.book, op.to, bad ? op.name : (list.made || {})[op.id] || op.to);      // the copy on this phone goes by the name the PC gave it
        const got = (list.made || {})[op.id]; if (op.do === 'folder-rename' && !op.failed) await moveFolder(op.book, op.name, bad ? op.dir : got || op.name);
        if (op.do === 'files-move' && !op.failed) { let to = {}; try { to = JSON.parse(got || '{}'); } catch (_) { /* as it was asked */ } for (const n of op.names) await moveFile(op.book, join(op.dir, baseOf(n)), bad ? n : to[n] || join(op.dir, baseOf(n))); }
        if ((op.do === 'files-cut' || op.do === 'folder-cut') && !bad) for (const k of await db.files.keys()) if (op.names ? op.names.some((n) => k === op.book + '|' + n) : k.startsWith(op.book + '|' + op.dir + '/')) await db.files.del(k);
        if (op.do === 'want' && bad) { delete wants[op.id]; changed = true; }
        if (bad && !op.failed) await db.queue.put({ ...op, failed: bad.text }); else if (!bad) await db.queue.del(op.id);
      }
      for (const r of list.ready) {
        const w = wants[r.want]; if (!w) continue; let res; try { res = await call(API + '/' + encodeURIComponent(r.id) + '?alt=media'); } catch (e) { if (e.kind !== 'gone') throw e; delete wants[r.want]; changed = true; continue; }
        let blob; try { blob = await res.blob(); } catch (_) { throw oops('offline', 'the download stopped'); } if (blob.size !== r.size || (r.sha && blob.size <= HASH && await sum(blob) !== r.sha)) throw oops('busy', 'the download was not complete');
        await db.files.put(w.book + '|' + w.name, { blob, name: r.name, size: r.size, at: now() }); delete wants[r.want]; changed = true; await db.set('wants', wants);
        await call(API + '/' + encodeURIComponent(r.id), { method: 'DELETE', fine: [404] }); await add({ do: 'got', want: r.want });
      }
      const queued = new Set((await db.queue.all()).map((o) => o.id)), ready = new Set(list.ready.map((r) => r.want)); for (const k of Object.keys(wants)) if (applied.has(k) && !queued.has(k) && !ready.has(k)) { delete wants[k]; changed = true; }
      if (changed) await db.set('wants', wants); await covers(list); await photos(list); await db.set('synced', now()); return { list, held, more: (await db.queue.all()).some((o) => !o.sent && !o.failed) };
    }
    return { begin, finish, add, sync, look, moveFile, moveFolder, photo, signedIn: async () => !!(await db.get('auth')), needs: async () => { const a = await db.get('auth'); return !a || (!a.refresh && now() >= a.until); },
      signOut: async () => { const a = await db.get('auth'); await db.del('auth'); for (const k of ['list', 'listAt', 'folder', 'wants']) await db.del(k); for (const n of await db.get('covers') || []) await db.del('cover:' + n); await db.del('covers'); for (const k of Object.keys(await db.get('own') || {})) await db.del('own:' + k); await db.del('own'); for (const k of await db.files.keys()) if (k.startsWith('photo:')) await db.files.del(k); if (a) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'token=' + encodeURIComponent(a.refresh || a.access) }).catch(() => {}); },
      retry: async (op) => { const { failed, sent, drive, up, sha, hold, ...x } = op; await db.queue.del(op.id); return add({ ...x, id: rnd(16) }); } };
  }

  // The phone's own storage.
  function store(name = 'desktopwidgets') {
    let base; const ready = () => base || (base = new Promise((yes, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of ['kv', 'queue', 'files', 'inbox']) r.result.createObjectStore(s); }; r.onsuccess = () => yes(r.result); r.onerror = () => { base = null; no(r.error); }; }));
    const run = async (s, mode, f) => { const d = await ready(); return new Promise((yes, no) => { const t = d.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => yes(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
    const kit = (s) => ({ get: (k) => run(s, 'readonly', (o) => o.get(k)), put: (k, v) => run(s, 'readwrite', (o) => o.put(v, k)), del: (k) => run(s, 'readwrite', (o) => o.delete(k)), keys: () => run(s, 'readonly', (o) => o.getAllKeys()), all: () => run(s, 'readonly', (o) => o.getAll()) }), kv = kit('kv'), q = kit('queue');
    return { get: kv.get, set: kv.put, del: kv.del, queue: { all: async () => (await q.all()).sort((a, b) => a.n - b.n), put: (op) => q.put(op.id, op), del: q.del }, files: kit('files'), inbox: kit('inbox') };
  }
  return { view, deadlines, dirOf, baseOf, join, isMedia, isVideo, folderName, rename, ending, lookKey, videoPic, open, store, BIG };
});
