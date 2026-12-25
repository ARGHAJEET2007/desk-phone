// The screens of the phone app. What it knows and sends is in core.js.
'use strict';
const $ = (id) => document.getElementById(id), db = Core.store(), home = new URL('./', location.href.split(/[?#]/)[0]).href;
const net = () => (navigator.connection && navigator.connection.type) || '';
const find = openPictures((u, o) => fetch(u, o), '', true), core = Core.open({ db, fetch: (u, o) => fetch(u, o), clientId: self.CLIENT_ID || '', home, net });
let s = { at: 'today', shelf: 'college', sec: '' }, v = null, ops = [], ready = false, signed = false, trouble = '', syncing = false, part = {}, seenAt = 0, bigs = 'ask', sheetOpen = false, share = null, install = null, month = null, day = '';
function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null && k !== false)); return e; }
function btn(cls, go, ...kids) { const b = el('button', cls, ...kids); b.type = 'button'; b.onclick = go; return b; }
const NS = 'http://www.w3.org/2000/svg';
function svg(d, size = 22, w = 2) { const g = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); for (const [k, x] of Object.entries({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) g.setAttribute(k, x); p.setAttribute('d', d); g.append(p); return g; }
const I = { check: 'M5 12.5l4.5 4.5L19 7.5', go: 'M9 5l7 7-7 7', back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', today: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', cal: 'M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4', lib: 'M5 4h4v16H5zM9 4h4v16H9zM14 5l4-1 3 15.5-4 1z' };
// ---- dates, always this phone's own day
const pad = (n) => String(n).padStart(2, '0'), key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), date = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (n) => { const t = new Date(); return key(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n)); }, daysTo = (k) => Math.round((date(k) - date(key(new Date()))) / 864e5);
const say = (k) => { const n = daysTo(k); return n < -1 ? -n + ' days late' : n === -1 ? '1 day late' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n + ' days'; }, long = (k, o) => date(k).toLocaleDateString('en-GB', o || { weekday: 'long', day: 'numeric', month: 'long' });
const clock = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + pad(m) + (h < 12 ? ' am' : ' pm'); }, size = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'), tagOf = (n) => (/\.([a-z0-9]{1,5})$/i.exec(n) || ['', 'FILE'])[1].toUpperCase();
// ---- small things
let toastTimer = 0;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200); }
function go(next) { s = { ...s, ...next }; history.pushState(s, '', './'); draw(true); }
const leave = () => { if (history.length > 1 && history.state && history.state.at) history.back(); else go({ at: 'today' }); };
addEventListener('popstate', (e) => { if (!$('seen').hidden) closeSeen(); if (sheetOpen) { hideSheet(); return; } if (e.state && e.state.at) { s = e.state; draw(true); } });
function sheet(name, ...kids) { $('toast').hidden = true; const fresh = !sheetOpen; sheetOpen = true; $('sheet').setAttribute('aria-label', name); $('sheet').replaceChildren(el('h2', '', name), ...kids); $('shade').hidden = false; if (fresh) history.pushState({ sheet: true }, '', './'); const f = $('sheet').querySelector('[data-first]'); if (f) f.focus(); }
function hideSheet() { sheetOpen = false; $('shade').hidden = true; $('sheet').replaceChildren(); draw(); }
const shut = () => (sheetOpen ? new Promise((yes) => { addEventListener('popstate', () => yes(), { once: true }); history.back(); }) : Promise.resolve());
$('off').onclick = shut; addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
function chips(list, on, pick) { const box = el('div', 'chips'); for (const [k, t] of list) { const b = btn('', () => { for (const x of box.children) x.setAttribute('aria-pressed', String(x === b)); pick(k); }, t); b.setAttribute('aria-pressed', String(k === on)); box.append(b); } return box; }
function toggle(name, small, get, set) { const b = btn('switch', () => { set(!get()); b.setAttribute('aria-checked', String(get())); }, el('span', 'g', name, el('small', '', small)), el('i')); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(get())); return b; }
// ---- changes and syncing
async function load() { ops = await db.queue.all(); v = Core.view(await db.get('list'), ops, await db.files.keys(), await db.get('wants') || {}); signed = await core.signedIn(); await pictures(); seenAt = (await db.get('synced')) || 0; ready = true; }
// The pictures this phone has, ready to show.
const pics = new Map(), mine = new Map(); let own = {};      // mine: found by the phone itself
async function pictures() { const have = new Set(await db.get('covers') || []); for (const [n, u] of pics) if (!have.has(n)) { URL.revokeObjectURL(u); pics.delete(n); } for (const n of have) if (!pics.has(n)) { const b = await db.get('cover:' + n); if (b) pics.set(n, URL.createObjectURL(b)); }
  own = await db.get('own') || {}; for (const [k, u] of mine) if (!own[k]) { URL.revokeObjectURL(u); mine.delete(k); } for (const k of Object.keys(own)) if (own[k].kept && !mine.has(k)) { const b = await db.get('own:' + k); if (b) mine.set(k, URL.createObjectURL(b)); } }
async function act(what, text) { await core.add(what); await load(); draw(); if (text) toast(text); send(); if (what.do === 'watch-add') hunt(); }
function send() { sync(); if (navigator.serviceWorker && 'SyncManager' in self) navigator.serviceWorker.ready.then((r) => r.sync.register('send')).catch(() => {}); }
const TROUBLE = { offline: 'No internet', full: 'Google Drive is full', signin: 'Sign in again', busy: 'Drive is not answering' };
let timer = 0, again = false;
async function sync() {
  if (!signed || !self.CLIENT_ID) return; if (syncing) { again = true; return; } syncing = true; clearTimeout(timer); draw();
  const failed = new Set(ops.filter((o) => o.failed).map((o) => o.id));
  try { do { again = false; await navigator.locks.request('dw-sync', () => core.sync((op, p) => { part[op.id] = p; draw(); })); trouble = ''; } while (again); } catch (e) { trouble = TROUBLE[e.kind] ? e.kind : 'busy'; if (!e.kind) console.error(e); }
  hunt(); syncing = false; part = {}; await load(); const bad = ops.find((o) => o.failed && !failed.has(o.id)); if (bad) toast(bad.failed); draw();
  clearTimeout(timer); if (!document.hidden && trouble !== 'signin') timer = setTimeout(sync, trouble ? 60000 : ops.some((o) => o.sent) || Object.keys((await db.get('wants')) || {}).length ? 15000 : 60000);
}
addEventListener('online', sync); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); else clearTimeout(timer); });
// Pictures for new names, in the background.
async function hunt() { try { if (navigator.onLine && await navigator.locks.request('dw-look', { ifAvailable: true }, (l) => l && core.look(Watch, find))) { await load(); draw(); } } catch (e) { console.error(e); } }
const waiting = () => ops.filter((o) => !o.failed && o.do !== 'got' && o.do !== 'want');
// ---- parts
function syncBtn() { const n = waiting().length, bad = trouble || ops.some((o) => o.failed); return btn('sync', () => go({ at: 'sync' }), el('span', 'dot' + (bad || n ? ' hot' : '')), ops.some((o) => o.failed) ? 'Look here' : trouble && trouble !== 'offline' ? TROUBLE[trouble] : n ? n + ' waiting' : trouble ? 'Offline' : syncing ? 'Checking' : 'Up to date'); }
const head = (t) => el('header', '', el('h1', '', t), syncBtn());
const head2 = (t, sub) => { const b = btn('icon back', leave, svg(I.back, 24, 2.4)); b.setAttribute('aria-label', 'Back'); return el('header', '', b, el('h1', 's', t, sub ? el('small', 'cut', sub) : null)); };
function tick(x, flip, hint) { const b = btn('row' + (x.done ? ' on' : ''), flip, el('span', 'tick', x.done ? svg(I.check, 16, 3) : ''), el('span', 'g', x.title), hint); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', String(!!x.done)); return b; }
const due = (x) => (x.date && !x.done ? el('span', 'r' + (daysTo(x.date) <= 3 ? ' hot' : ''), say(x.date)) : null);
const line = (at, t) => el('div', 'row', el('span', 'at', at), el('span', 'g', t));
const onDay = (k) => Core.deadlines(v).filter((d) => d.date === k).map((d) => ['Due' + (d.time ? ' ' + clock(d.time) : ''), d.title + (d.from ? ', ' + d.from : '')]).concat(v.events.filter((e) => e.date <= k && (e.end || e.date) >= k).sort((a, b) => (a.time || '').localeCompare(b.time || '')).map((e) => [e.date === k && e.time ? clock(e.time) : 'All day', e.title]));
// ---- Today
const PAGES = {
  today() {
    const now = key(new Date()), d = Core.deadlines(v)[0], out = [head('Today'), el('p', 'soft', long(now))];
    if (d) { const n = daysTo(d.date); out.push(btn('next', () => (d.book ? openBook(d.book) : go({ at: 'cal' })), el('span', 'g', el('small', '', 'Next deadline'), el('b', '', d.title), el('small', '', (d.from ? d.from + ', due ' : 'Due ') + (n >= 0 && n < 7 ? long(d.date, { weekday: 'long' }) : long(d.date, { day: 'numeric', month: 'long' })))), el('span', 'n', el('b', '', String(Math.abs(n))), el('small', '', n < 0 ? 'days late' : n === 1 ? 'day' : 'days')))); } else out.push(el('div', 'next free', el('span', 'g', el('b', '', 'Nothing due'), el('small', '', 'You are all caught up'))));
    const own = v.deadlines.filter((x) => !x.done && x !== d).slice(0, 6), todo = v.todos.filter((x) => !x.done).sort((a, b) => (a.date || '9').localeCompare(b.date || '9')).concat(v.todos.filter((x) => x.done)), n = s.all ? todo.length : 8;
    if (own.length) out.push(el('h2', '', 'Other deadlines'), el('div', 'card', ...own.map((x) => tick(x, () => act({ do: 'deadline-done', on: x.id, done: !x.done }), due(x)))));
    out.push(el('h2', '', 'To-do'), todo.length ? el('div', 'card', ...todo.slice(0, n).map((x) => tick(x, () => act({ do: 'todo-done', on: x.id, done: !x.done }), due(x)))) : el('p', 'soft', 'Nothing to do. Add one with the red button.'));
    if (todo.length > n) out.push(btn('big q full', () => { s.all = true; draw(); }, 'Show all ' + todo.length));
    const ev = onDay(now).filter((x) => !x[0].startsWith('Due')); out.push(el('h2', '', 'Calendar'), ev.length ? el('div', 'card', ...ev.map((x) => line(...x))) : el('p', 'soft', 'No events today.')); return out;
  },
  cal() {
    const now = new Date(), m = month || new Date(now.getFullYear(), now.getMonth(), 1), count = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), pick = day || key(now), move = (n) => () => { month = new Date(m.getFullYear(), m.getMonth() + n, 1); day = key(month.getMonth() === now.getMonth() && month.getFullYear() === now.getFullYear() ? now : month); draw(); };
    const arrow = (d, n, t) => { const b = btn('icon', move(n), svg(d, 22, 2.4)); b.setAttribute('aria-label', t); return b; }, grid = el('div', 'cal', ...'MTWTFSS'.split('').map((x) => el('i', '', x)));
    for (let i = 1; i <= count; i++) { const k = key(new Date(m.getFullYear(), m.getMonth(), i)), has = onDay(k).length, b = btn((k === key(now) ? 'now ' : '') + (has ? 'has' : ''), () => { day = k; draw(); }, el('span', '', String(i))); if (i === 1) b.style.gridColumnStart = String((m.getDay() + 6) % 7 + 1); b.setAttribute('aria-pressed', String(k === pick)); b.setAttribute('aria-label', long(k) + (has ? ', ' + has + ' on this day' : '')); grid.append(b); }
    const l = onDay(pick), g = el('a', 'big q', 'Google Calendar'); g.href = 'https://calendar.google.com/calendar/r'; g.target = '_blank'; g.rel = 'noreferrer'; Object.assign(g.style, { display: 'grid', placeItems: 'center', textDecoration: 'none', padding: '0' });
    return [el('header', '', el('h1', '', m.toLocaleDateString('en-GB', { month: 'long', ...(m.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })), arrow(I.back, -1, 'Month before'), arrow(I.go, 1, 'Next month')), grid, el('h2', '', long(pick)), l.length ? el('div', 'card', ...l.map((x) => line(...x))) : el('p', 'soft', 'Nothing on this day.'), el('div', 'two', btn('big', () => form('due', { date: daysTo(pick) >= 0 ? pick : '' }), 'Add deadline'), g)];
  },
  lib() {
    const C = ['#b51b2e', '#4c3b41', '#e3d6d1', '#2f4f70', '#3d5a45', '#8a3f55', '#7a5a2c'], sh = v.shelves.find((x) => x.id === s.shelf) || v.shelves[0], all = Core.deadlines(v); if (!sh) return [head('Library'), el('p', 'soft', 'Your PC has not sent its Library yet.')];
    const books = v.shelves.map((x, i) => {
      const d = x.id === 'college' && all.find((y) => (x.books || []).some((b) => b.id === y.book)), n = x.sections ? x.sections.reduce((a, y) => a + y.items.filter((z) => z.status < 2).length, 0) : x.id === 'projects' ? x.books.length : 0, note = d ? (daysTo(d.date) < 0 ? '!' : daysTo(d.date) + 'd') : n ? String(n) : '';
      const b = btn('bk' + (x === sh ? ' on' : ''), () => { s.shelf = x.id; history.replaceState(s, '', './'); draw(); }, el('span', '', el('b', '', x.name))), t = document.createElementNS(NS, 'svg'); b.style.cssText = 'height:' + [196, 178, 188, 170, 182, 174, 190][i % 7] + 'px;--c:' + (x.locked ? '#33202a' : C[i % 7]) + ';color:' + (!x.locked && i % 7 === 2 ? '#26141a' : '#fff'); b.setAttribute('aria-pressed', String(x === sh)); b.setAttribute('aria-label', x.name);
      t.setAttribute('viewBox', '0 0 100 20'); t.setAttribute('preserveAspectRatio', 'none'); t.setAttribute('aria-hidden', 'true'); for (const [p, f, o] of [['M0 8L4 0H96L100 8Q50 15 0 8Z', 'var(--c)', 1], ['M0 8L4 0H96L100 8Q50 15 0 8Z', '#000', 0.28], ['M6 7L8.5 1.2H91.5L94 7Q50 12.5 6 7Z', '#ded5d1', 1]]) { const q = document.createElementNS(NS, 'path'); q.setAttribute('d', p); q.style.fill = f; q.style.fillOpacity = o; t.append(q); } b.append(t); if (note) b.append(el('em', d ? 'd' : '', note)); return b;
    });
    const row = (t, sub, hint, open) => btn('row', open, el('span', 'g', el('b', 'cut', t), el('small', 'cut', sub)), hint, svg(I.go, 18, 2.2)), out = [head('Library'), el('div', 'shelf', ...books), el('div', 'board'), el('div', 'sub', el('h2', '', sh.name), el('small', '', sh.locked ? 'Locked' : sh.id === 'college' ? v.semester : ''))];
    if (sh.locked) out.push(el('div', 'card pad row', svg(I.lock, 24), el('span', 'g', 'This shelf stays on your PC. Its files are never sent to your phone or to Drive.')));
    else if (sh.sections) out.push(el('div', 'list', ...sh.sections.map((x) => row(x.name, x.items.length + ' in the list', null, () => go({ at: 'sec', sec: x.id })))));
    else { const l = (sh.books || []).map((b) => { const d = b.items.filter((i) => i.date && !i.done).sort((a, c) => a.date.localeCompare(c.date))[0]; return row(b.code, sh.id === 'projects' && b.items.length ? b.items.filter((i) => i.done).length + ' of ' + b.items.length + ' done' : b.name || b.files.length + (b.files.length === 1 ? ' file' : ' files'), d ? due(d) : null, () => go({ at: 'sec', sec: b.id })); }); out.push(l.length ? el('div', 'list', ...l) : el('p', 'soft', 'Nothing here yet. Add sections on your PC.')); }
    return out;
  },
  sec() {
    const x = place(s.sec); if (!x) return [head2('Library'), el('p', 'soft', 'That section is no longer there.')]; const { shelf, b } = x;
    if (b.items && shelf.sections) { const VERB = { book: 'Reading', game: 'Playing', music: 'Listening', name: 'Doing', ask: 'Doing' }[b.kind] || 'Watching'; return [head2(b.name, shelf.name), ...(b.items.length ? [el('div', '', ...b.items.map((i) => { const p = btn('pill s' + i.status, () => act({ do: 'watch-status', on: i.id, status: (i.status + 1) % 3 }), ['Want', VERB, 'Done'][i.status]); p.setAttribute('aria-label', i.title + ': ' + p.textContent + '. Tap to change'); return el('div', 'row w', cover(i, b.kind), el('span', 'g', el('b', '', i.title), foundFor(i, b.kind)), p); }))] : [el('p', 'soft', 'Nothing here yet.')]), btn('big q full', () => form('name', { place: b.id }), 'Add to ' + b.name)]; }
    const out = [head2(b.code, b.name || shelf.name)], items = b.items.slice().sort((p, q) => !!p.done - !!q.done || (p.date || '9').localeCompare(q.date || '9'));
    if (shelf.type === 'files') { const a = btn('add', () => form('task', { place: b.id }), svg(I.plus, 18, 2.6), 'Add'); a.setAttribute('aria-label', shelf.id === 'college' ? 'Add an assignment' : 'Add a task'); out.push(el('div', 'hd', el('h2', '', shelf.id === 'college' ? 'Assignments' : 'Tasks'), a)); if (!items.length) out.push(el('p', 'soft', 'Nothing here yet.')); }
    if (items.length) out.push(el('div', 'card', ...items.map((i) => tick(i, () => act({ do: 'item-done', book: b.id, on: i.id, done: !i.done }), due(i)))));
    if (b.files.length) out.push(el('h2', '', 'Files'), el('div', 'card', ...b.files.map((f) => btn('row', () => fileSheet(b, f), el('span', 'tag ' + tagOf(f.n), tagOf(f.n)), el('span', 'g cut', f.n), el('span', 'r' + (f.state === 'waiting' ? ' hot' : ''), { waiting: 'Waiting', coming: 'Coming', phone: 'On phone', pc: 'On PC' }[f.state])))));
    if (b.notes.length) out.push(el('h2', '', 'Notes'), ...b.notes.map((n) => btn('note', () => noteSheet(b, n), el('b', 'cut', n.title), el('span', '', n.text || 'Empty'))));
    if (shelf.type !== 'files' && !b.files.length && !b.notes.length) out.push(el('p', 'soft', 'Nothing here yet.')); out.push(btn('big q full', () => add(b.id), 'Add to ' + b.code)); return out;
  },
  sync() {
    const fails = ops.filter((o) => o.failed), w = waiting(), at = v.at || 0, big = trouble === 'offline' ? 'No internet' : trouble ? TROUBLE[trouble] : syncing ? 'Checking' : w.length ? 'Waiting for your PC' : 'Up to date';
    const ago = (t) => (key(new Date(t)) === key(new Date()) ? '' : long(key(new Date(t)), { day: 'numeric', month: 'short' }) + ', ') + clock(pad(new Date(t).getHours()) + ':' + pad(new Date(t).getMinutes())), out = [head2('Phone and PC')];
    out.push(el('div', 'card pad', el('b', '', big), el('p', 'soft', trouble === 'offline' ? 'You can keep working. Your changes go out by themselves when you are back online.' : trouble === 'signin' ? 'Google wants you to sign in once more. Nothing is lost.' : at ? 'Your PC last checked in at ' + ago(at) + '.' : 'Your PC has not checked in yet. Connect it in Hub, Settings, Phone.')));
    if (trouble === 'signin') out.push(btn('big full', signIn, 'Sign in with Google'));
    if (fails.length) out.push(el('h2', '', 'Did not work'), ...fails.map((o) => el('div', 'card pad', el('b', 'cut', name(o)), el('p', 'soft', o.failed), el('div', 'two', btn('big', async () => { await core.retry(o); await load(); draw(); send(); }, 'Try again'), btn('big q', async () => { await db.queue.del(o.id); await load(); draw(); }, 'Remove')))));
    if (w.length) out.push(el('h2', '', 'Waiting'), el('div', 'card', ...w.map((o) => el('div', 'row', el('span', 'g', el('span', 'cut', name(o)), part[o.id] != null ? barOf(part[o.id]) : null), el('span', 'r', o.sent ? 'In Drive' : o.wifi && o.size > Core.BIG && net() !== 'wifi' ? 'For Wi-Fi' : o.size != null ? size(o.size) : 'On phone')))), el('p', 'soft', 'In Drive means it waits there until your PC is on. After that it is removed from Drive.'));
    out.push(el('h2', '', 'Files bigger than 100 MB'), chips([['ask', 'Ask me'], ['wifi', 'Wi-Fi only'], ['send', 'Always send']], bigs, (k) => { bigs = k; db.set('bigs', k); }));
    if (install) out.push(btn('big full', async () => { install.prompt(); await install.userChoice; install = null; draw(); }, 'Add to home screen')); out.push(btn('big q full', sync, 'Check now'), btn('big q full', () => sheet('Sign out?', el('p', 'soft', (w.length ? w.length + ' waiting changes stay on this phone. ' : '') + 'Files you got from the PC stay on this phone.'), el('div', 'two', btn('big', async () => { shut(); await core.signOut(); await load(); draw(); }, 'Sign out'), btn('big q', shut, 'Cancel'))), 'Sign out')); return out;
  },
  share() {
    if (!share || !share.files.length) return [head2('Save to Library'), el('p', 'soft', 'Nothing was shared. Try sharing the file again.')];
    const shelves = v.shelves.filter((x) => x.books && x.books.length); if (!shelves.length) return [head2('Save to Library'), el('p', 'soft', 'Your PC has not sent its Library yet. The file stays here until then.')];
    const sh = shelves.find((x) => x.id === share.shelf) || shelves[0], b = sh.books.find((x) => x.id === share.book) || sh.books[0], total = share.files.reduce((n, f) => n + f.blob.size, 0), one = share.files[0];
    return [head2('Save to Library'), el('div', 'card pad row', el('span', 'tag ' + tagOf(one.name), tagOf(one.name)), el('span', 'g', el('b', 'cut', one.name), el('small', '', size(total) + (share.files.length > 1 ? ', ' + share.files.length + ' files' : '')))), el('h2', '', share.files.length > 1 ? 'Names' : 'Name'), nameBoxes(share.files), el('h2', '', 'Bookshelf'), chips(shelves.map((x) => [x.id, x.name]), sh.id, (k) => { share.shelf = k; share.book = ''; draw(); }),
      el('h2', '', 'Section'), el('div', 'card', ...sh.books.map((x) => { const r = btn('row radio' + (x === b ? ' on' : ''), () => { share.book = x.id; draw(); }, el('span', 'tick'), el('span', 'g', el('b', 'cut', x.code), el('small', 'cut', x.name || x.files.length + ' files'))); r.setAttribute('role', 'radio'); r.setAttribute('aria-checked', String(x === b)); return r; })), keepSwitch(share), btn('big full', () => { const x = share; sendFiles(x.files, b, x.keep, () => { share = null; db.inbox.del('now'); history.replaceState({ at: 'sec', shelf: sh.id, sec: b.id }, '', './'); s = { at: 'sec', shelf: sh.id, sec: b.id }; draw(true); }); }, 'Save in ' + b.code)];
  }
};
const barOf = (p) => { const i = el('i'); i.style.width = Math.round(p * 100) + '%'; return el('div', 'bar', i); };
const name = (o) => o.title || o.name || { 'todo-done': 'To-do ticked', 'item-done': 'Task ticked', 'deadline-done': 'Deadline ticked', 'rename-file': 'New name', 'watch-status': 'Watchlist change' }[o.do] || 'A change';
const keepSwitch = (o) => toggle('Keep a copy in Drive', 'Off: it leaves Drive once your PC has it', () => !!o.keep, (y) => { o.keep = y; });
function place(id) { for (const shelf of v.shelves) for (const b of (shelf.books || shelf.sections || [])) if (b.id === id) return { shelf, b }; return null; }
function openBook(id) { const x = place(id); if (x) go({ at: 'sec', shelf: x.shelf.id, sec: id }); }
// The name that belongs to the picture, or the writer of a book, so a wrong match is easy to see.
function foundFor(x, kind) { const o = own[Core.lookKey(kind, x)], f = x.found || (o && o.found) || ''; return f && Watch.plain(f) !== Watch.plain(x.title) ? el('small', 'cut', f) : null; }
function cover(x, kind) { const o = own[Core.lookKey(kind, x)], src = pics.get(x.pic) || mine.get(Core.lookKey(kind, x)) || (o && o.addr) || ''; if (!src) return drawn(x.title); const g = new Image(); g.alt = ''; g.className = 'cv' + (kind === 'video' || /^https:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//.test(x.url || '') ? ' wide' : ''); g.onerror = () => g.replaceWith(drawn(x.title)); g.referrerPolicy = 'no-referrer'; g.src = src; return g; }
function drawn(t) { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; const c = [['#7fa6a0', '#2f4f4b', '#f3ead2'], ['#e0b04e', '#a8481f', '#fbe9bd'], ['#2f4f70', '#1b3049', '#e8a86a'], ['#8a3f55', '#4a1d2c', '#f0b79c']][h % 4], g = document.createElementNS(NS, 'svg'), put = (tag, o) => { const e = document.createElementNS(NS, tag); for (const [k, x] of Object.entries(o)) e.setAttribute(k, x); g.append(e); }; for (const [k, x] of Object.entries({ width: 52, height: 76, viewBox: '0 0 100 146', 'aria-hidden': 'true' })) g.setAttribute(k, x); put('path', { d: 'M0 0H100V146H0Z', fill: c[0] }); put('circle', { cx: 28 + (h >>> 7) % 46, cy: 52, r: 15, fill: c[2] }); put('path', { d: ['M0 106L34 76L62 98L100 62V146H0Z', 'M0 146V92C28 72 46 118 100 80V146Z', 'M0 146L50 74L100 146Z', 'M0 74L100 118V146H0Z'][(h >>> 4) % 4], fill: c[1] }); return g; }
// ---- adding
function add(book) {
  const kinds = [['To-do', 'todo', 'M4 5h16v15H4zM8 12.5l3 3 5-6'], ['Deadline', 'due', 'M6 21V4h12l-3 4.5 3 4.5H6'], ['File', 'file', 'M6 3h8l4 4v14H6zM14 3v4h4'], ['Photo', 'photo', 'M3 7h4l2-3h6l2 3h4v13H3zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7'], ['Note', 'note', 'M5 4h14v10l-6 6H5zM13 20v-6h6'], ['Watchlist', 'name', 'M4 5h16v11H4zM8 20h8M10.5 8v5l4-2.5z']];
  sheet('Add', el('div', 'kinds', ...kinds.map(([t, k, d]) => btn('', () => (k === 'file' || k === 'photo' ? choose(k, book) : form(k, { place: book })), svg(d, 24), t))));
}
function choose(k, book) { const i = document.createElement('input'); i.type = 'file'; if (k === 'photo') i.accept = 'image/*'; i.multiple = true; i.onchange = () => { const files = [...i.files].map((f) => ({ name: f.name, blob: f })); if (files.length) form('file', { files, place: book }); }; i.click(); }
function form(k, o = {}) {
  const college = v.shelves[0] && (v.shelves[0].books || []).some((b) => b.id === o.place), T = { task: college ? ['New assignment', 'What is the assignment?'] : ['New task', 'What needs doing?'], todo: ['New to-do', 'What needs doing?'], due: ['New deadline', 'What is due?'], note: ['New note', 'Title'], name: ['Add to Watchlist', 'Name or link'], file: [o.files && o.files.length > 1 ? 'Send ' + o.files.length + ' files' : 'Send a file', ''] }[k];
  const spots = k === 'todo' ? [] : v.shelves.filter((x) => (k === 'name' ? x.sections : x.books && (!['due', 'task'].includes(k) || x.type === 'files'))).flatMap((x) => (x.sections || x.books).map((b) => [b.id, b.name && x.sections ? b.name : b.code])); if (k === 'due') spots.push(['', 'No subject']);
  if (k !== 'todo' && !spots.length) { toast('Your PC has not sent its Library yet'); shut(); return; }
  const inn = el('input'), more = el('textarea'), dt = el('input'), state = { place: o.place && spots.some((x) => x[0] === o.place) ? o.place : s.at === 'sec' && spots.some((x) => x[0] === s.sec) ? s.sec : (spots[0] || [''])[0], keep: false, date: o.date || (k === 'due' ? plus(3) : '') }; inn.placeholder = T[1]; inn.setAttribute('aria-label', T[1]); inn.dataset.first = ''; inn.maxLength = k === 'name' ? 2000 : 300; inn.value = o.text || ''; more.rows = 6; more.placeholder = 'Write a note'; more.setAttribute('aria-label', 'Note'); more.style.marginTop = '10px';
  dt.type = 'date'; dt.value = state.date; dt.min = plus(0); dt.setAttribute('aria-label', 'Date'); dt.style.marginTop = '8px'; const quick = chips([...(k === 'todo' || k === 'task' ? [['', 'No date'], [plus(0), 'Today']] : []), [plus(1), 'Tomorrow'], [plus(3), '3 days'], [plus(7), '1 week']], state.date, (x) => { state.date = x; dt.value = x; }); dt.onchange = () => { state.date = dt.value; for (const b of quick.children) b.setAttribute('aria-pressed', 'false'); };
  const save = btn('big full', async () => {
    const t = inn.value.trim(); if (k === 'file') { sendFiles(o.files, place(state.place).b, state.keep, () => {}); return; } if (!t && !(k === 'note' && more.value.trim())) { toast('Type a name first'); inn.focus(); return; } if (k === 'due' && !state.date) { toast('Choose a date'); return; } save.disabled = true;
    let show = '', url = ''; if (k === 'name') { const sec = place(state.place).b, r = Watch.parse(t, [{ id: sec.id, name: sec.name, kind: sec.kind }], sec.id, sec.id); if (r.bad) { save.disabled = false; toast(r.bad); return; } show = r.title; url = r.url; }
    const w = { task: { do: 'item-add', book: state.place, title: t, date: state.date || null }, todo: { do: 'todo-add', title: t, date: state.date || null }, due: state.place ? { do: 'item-add', book: state.place, title: t, date: state.date } : { do: 'deadline-add', title: t, date: state.date }, note: { do: 'note-add', book: state.place, title: t || more.value.trim().slice(0, 40), text: more.value }, name: { do: 'watch-add', section: state.place, title: t, show, url } }[k]; await shut(); await act(w, 'Saved');
  }, 'Save');
  sheet(T[0], ...(k === 'file' ? [nameBoxes(o.files)] : [inn]), ...(k === 'note' ? [more] : []), ...(k === 'todo' || k === 'due' || k === 'task' ? [el('h3', '', 'Due'), quick, dt] : []), ...(spots.length ? [el('h3', '', 'Where'), chips(spots, state.place, (x) => { state.place = x; })] : []), ...(k === 'file' ? [keepSwitch(state)] : []), save);
}
// One box for each file. The ending stays behind it.
function nameBoxes(files) {
  return el('div', 'names', ...files.map((f, n) => { const i = el('input'), e = Core.ending(f.name || 'File'); if (f.typed == null) f.typed = (f.name || 'File').slice(0, (f.name || 'File').length - e.length); i.value = f.typed; i.maxLength = 120; i.setAttribute('aria-label', files.length > 1 ? 'Name of file ' + (n + 1) : 'Name of the file'); i.oninput = () => { f.typed = i.value; }; i.onfocus = () => i.select(); return el('label', 'nm', i, el('span', '', e)); }));
}
async function sendFiles(files, b, keep, after) {
  files = files.map((f) => ({ ...f, name: Core.rename(f.name || 'File', f.typed == null ? f.name || 'File' : f.typed) })); if (files.some((f) => !f.name)) { toast('Type a name first'); return; }
  const large = files.filter((f) => f.blob.size > Core.BIG), done = async (wifi) => { try { for (const f of files) await core.add({ do: 'file', book: b.id, name: f.name || 'File', blob: f.blob, keep: !!keep, wifi: wifi || undefined }); } catch (e) { toast('There is not enough space on this phone for that'); return; } await shut(); after(); await load(); draw(); toast('Saved. It goes to ' + b.code + ' on your PC'); send(); };
  if (!large.length || bigs !== 'ask' || net() === 'wifi') return done(bigs === 'wifi' || undefined);
  sheet('This is large: ' + size(large.reduce((n, f) => n + f.blob.size, 0)), el('p', 'soft', 'Sending it now uses that much mobile data.'), el('div', 'two', btn('big', () => done(false), 'Send now'), btn('big q', () => done(true), 'Wait for Wi-Fi')));
}
// ---- one file, one note
async function fileSheet(b, f) {
  const k = b.id + '|' + f.n, line = (t) => el('p', 'soft', t); if (f.state === 'waiting') { sheet(f.n, line('It is on its way to your PC. The original stays where it was on your phone.')); return; } if (f.state === 'coming') { sheet(f.n, line('Your PC is sending it. This needs your PC to be on.')); return; }
  const ren = btn('big q full', () => renameSheet(b, f), 'Rename'); if (f.state === 'pc') { const get = btn('big full', async () => { shut(); await act({ do: 'want', book: b.id, name: f.n }, 'Asked your PC for it'); }, 'Get on phone'); sheet(f.n, line(size(f.s) + ', on your PC. Your PC has to be on to send it.'), get, ren); return; }
  const x = await db.files.get(k); if (!x) { await load(); draw(); return; } const type = TYPES[tagOf(x.name).toLowerCase()] || x.blob.type || 'application/octet-stream', file = new File([x.blob], x.name, { type }), can = navigator.canShare && navigator.canShare({ files: [file] });
  sheet(x.name, line(size(x.size) + ', on your phone and your PC'), ...(/^(image|video|audio)\//.test(type) ? [btn('big full', () => see(file, type), 'Open')] : []), ...(can ? [btn('big full' + (/^(image|video|audio)\//.test(type) ? ' q' : ''), () => navigator.share({ files: [file] }).catch(() => {}), 'Share or open in another app')] : []), btn('big q full', () => { const a = el('a'), u = URL.createObjectURL(file); a.href = u; a.download = x.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }, 'Save to Downloads'), ren, btn('big q full', async () => { await db.files.del(k); await load(); shut(); toast('Removed from this phone. It is still on your PC'); }, 'Remove from phone'));
}
function renameSheet(b, f) {
  const x = { name: f.n }, box = nameBoxes([x]); sheet('Rename file', box, btn('big full', async () => {
    const to = Core.rename(f.n, x.typed); if (!to) { toast('Type a name first'); return; } if (b.files.some((y) => y !== f && y.n.toLowerCase() === to.toLowerCase())) { toast(to + ' is already here'); return; } await shut(); if (to === f.n) return; await core.moveFile(b.id, f.n, to); await act({ do: 'rename-file', book: b.id, name: f.n, to }, 'Renamed');
  }, 'Rename')); box.querySelector('input').focus();
}
const TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', txt: 'text/plain', csv: 'text/csv' };
let shown = '';
function see(file, type) { shown = URL.createObjectURL(file); const m = el(type.startsWith('image') ? 'img' : 'video'); m.src = shown; if (m.tagName === 'VIDEO') m.controls = m.autoplay = true; else m.alt = file.name; const x = btn('', closeSeen, svg(I.x, 24, 2.4)); x.setAttribute('aria-label', 'Close'); $('seen').replaceChildren(m, x); $('seen').hidden = false; }
function closeSeen() { $('seen').hidden = true; $('seen').replaceChildren(); if (shown) URL.revokeObjectURL(shown); shown = ''; }
function noteSheet(b, n) {
  if (n.cut) { sheet(n.title, el('p', 'soft', 'This note is long, so you can only change it on your PC.'), el('p', '', n.text)); $('sheet').lastChild.style.whiteSpace = 'pre-wrap'; return; }
  const t = el('input'), x = el('textarea'); t.value = n.title; t.maxLength = 120; t.setAttribute('aria-label', 'Title'); x.value = n.text; x.rows = 11; x.style.marginTop = '10px'; x.setAttribute('aria-label', 'Note'); sheet('Note', t, x, btn('big full', async () => { shut(); if (t.value !== n.title || x.value !== n.text) await act({ do: 'note-edit', book: b.id, on: n.id, title: t.value.trim() || 'Note', text: x.value, base: n.at }, 'Saved'); }, 'Save'));
}
// ---- the frame
async function signIn() { try { location.href = await core.begin(false); } catch (e) { toast('That did not work. Try again'); } }
function hello() {
  if (!self.CLIENT_ID) return [el('div', 'hello', el('h1', '', 'Almost ready'), el('p', 'soft', 'Connect Google Drive on your PC first, in Hub, Settings, Phone. Then upload the phone folder again, so this page knows your sign-in.'))];
  return [el('div', 'hello', el('h1', '', 'Your widgets, on your phone'), el('p', 'soft', 'To-dos, deadlines, notes, Watchlist and files. Sign in with the same Google account as on your PC. The app sees only the files it makes in your Drive, not your other files or your mail.'), btn('big full', signIn, 'Sign in with Google'), install ? btn('big q full', async () => { install.prompt(); await install.userChoice; install = null; draw(); }, 'Add to home screen') : null, (() => { const a = el('a', 'soft', 'Privacy'); a.href = 'privacy.html'; Object.assign(a.style, { display: 'block', textAlign: 'center', padding: '16px' }); return a; })())];
}
const tabs = [['today', 'Today', I.today], ['cal', 'Calendar', I.cal], ['lib', 'Library', I.lib]];
// Not while you are typing: then it waits until you leave the box.
function draw(top) {
  if (!ready) return; if (!top && document.activeElement && document.activeElement.tagName === 'INPUT' && $('main').contains(document.activeElement)) { later = true; return; } const m = $('main'), y = m.scrollTop, inShelf = m.querySelector('.shelf'), x = inShelf ? inShelf.scrollLeft : 0; if (!signed && s.at !== 'share') { $('nav').hidden = true; m.replaceChildren(...hello()); return; }
  $('nav').hidden = false; $('nav').replaceChildren(...tabs.map(([k, t, d]) => { const b = btn('tab', () => go({ at: k, all: false }), svg(d, 24), t); if (s.at === k || (k === 'lib' && s.at === 'sec')) b.setAttribute('aria-current', 'page'); return b; }), (() => { const b = btn('', () => add(s.at === 'sec' ? s.sec : ''), svg(I.plus, 26, 2.6)); b.id = 'plus'; b.setAttribute('aria-label', 'Add'); return b; })());
  const focus = document.activeElement && m.contains(document.activeElement) ? [...m.querySelectorAll('button')].indexOf(document.activeElement) : -1; m.replaceChildren(...(PAGES[s.at] || PAGES.today)()); m.scrollTop = top ? 0 : y; const n = m.querySelector('.shelf'); if (n && !top) n.scrollLeft = x; if (focus >= 0 && !top) { const b = m.querySelectorAll('button')[focus]; if (b) b.focus({ preventScroll: true }); }
}
let later = false; $('main').addEventListener('focusout', () => { if (later) setTimeout(() => { if (later) { later = false; draw(); } }, 250); });
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install = e; draw(); });
(async () => {
  if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('message', async () => { await load(); draw(); }); } if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const q = new URLSearchParams(location.search), back = await core.finish(location.href); if (back === 'again') { location.replace(await core.begin(false)); return; } bigs = (await db.get('bigs')) || 'ask'; await load();
  const box = await db.inbox.get('now'); if (box && (box.files.length || box.text) && Date.now() - box.at < 864e5) share = { ...box, keep: false }; else if (box) db.inbox.del('now');
  if (q.get('share') && share && share.files.length) { history.replaceState({ at: 'today' }, '', './'); s = { ...s, at: 'share' }; history.pushState(s, '', './'); } else history.replaceState(s, '', './'); draw(true); if (back) toast(back); if (q.get('share') === 'failed') toast('That could not be read. Try sharing it again');
  if (share && !share.files.length) { const t = share.text; share = null; await db.inbox.del('now'); if (q.get('share') && signed) form('name', { text: (/https?:\/\/\S+/.exec(t) || [t])[0] }); }
  if (signed && await core.needs() && navigator.onLine && await db.get('implicit') && Date.now() - ((await db.get('silent')) || 0) > 300000) { await db.set('silent', Date.now()); location.replace(await core.begin(true)); return; } sync();
})();
