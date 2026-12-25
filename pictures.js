// Finds the picture for a name in the place that fits its section: shows and anime on TVmaze, books on Open Library, the rest on Wikipedia. All are free and need no key.
// Shared by the PC and the phone; phone/pictures.js is a copy, and a test checks that they stay the same.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.openPictures = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const plain = (s) => String(s).normalize('NFKD').toLowerCase().replace(/\p{M}+/gu, (m) => (/^[\u0300-\u036f]+$/.test(m) ? '' : m)).replace(/&/g, ' and ').replace(/['\u2019]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
// How many letters have to change to turn one word into the other.
function steps(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
// 1 = the same name, 0 = something else. A small typing mistake and a missing subtitle are fine.
function alike(typed, name) {
  const a = plain(typed), b = plain(name); if (!a || !b) return 0; if (a === b) return 1;
  if (a.length > 2 && b.startsWith(a + ' ')) return 0.9; if (b.length > 3 && a.startsWith(b + ' ')) return 0.8;
  const words = b.split(' '), mine = a.split(' '); if (mine.length > 1 && mine.every((w) => words.includes(w))) return 0.8;
  const near = (x) => 1 - steps(a, x) / Math.max(a.length, x.length), head = words.slice(0, mine.length).join(' '); return a.length > 4 ? Math.max(near(b) >= 0.8 ? 0.78 : 0, head.length > 4 && near(head) >= 0.88 ? 0.76 : 0) : 0;
}
const FILM = /\b(film|movie)\b/i, SCREEN = /\b(film|movie|series|show|sitcom|miniseries|anime|manga|television|tv|documentary|podcast|drama|franchise)\b/i;
// What Wikipedia has to say about a page before its picture is used, so a book is never taken for a film.
const BOOK = /\b(novel|novella|book|textbook|manga|comics?|memoir|autobiography|biography|anthology|light novel|short stories)\b/i, GAME = /\bgames?\b/i, MUSIC = /\b(album|song|single|ep|mixtape|soundtrack|band|singer|rapper|musician|composer|musical group|duo)\b/i;
// Other words Wikipedia uses for the same thing.
const ALSO = [['car', 'automobile', 'sedan', 'suv', 'hatchback', 'coupe', 'vehicle', 'supercar', 'roadster', 'carmaker'], ['bike', 'motorcycle', 'motorbike', 'bicycle', 'scooter', 'cruiser'], ['place', 'city', 'town', 'village', 'country', 'state', 'district', 'island', 'temple', 'fort', 'monument', 'park', 'beach', 'mountain', 'lake', 'waterfall', 'palace', 'region', 'site', 'hill station', 'municipality', 'capital'], ['recipe', 'food', 'dish', 'cuisine', 'dessert', 'bread', 'soup', 'drink', 'snack', 'sweet', 'cake', 'curry', 'sauce'], ['phone', 'smartphone', 'mobile'], ['drone', 'uav', 'quadcopter', 'unmanned', 'multirotor'], ['app', 'application', 'software', 'service', 'website'], ['plane', 'aircraft', 'airliner', 'airplane', 'fighter'], ['watch', 'wristwatch', 'smartwatch', 'chronograph'], ['person', 'people', 'actor', 'actress', 'scientist', 'politician', 'engineer', 'writer', 'player', 'cricketer', 'footballer', 'physicist'], ['animal', 'mammal', 'bird', 'reptile', 'fish', 'species', 'breed', 'insect'], ['laptop', 'computer', 'notebook'], ['language', 'programming language'], ['camera', 'dslr', 'mirrorless'], ['anime', 'manga']];
function wordFor(thing) { const all = String(thing).split(' '), last = all[all.length - 1], group = ALSO.filter((g) => g.includes(last)).flat(), esc = (w) => w.replace(/[^\p{L}\p{M}\p{N} ]/gu, '\\$&'); return new RegExp('(?<![\\p{L}\\p{N}])(' + [...new Set([last, ...group])].map(esc).join('|') + ')(s|es)?(?![\\p{L}\\p{N}])', 'iu'); }
const HOSTS = ['static.tvmaze.com', 'upload.wikimedia.org', 'covers.openlibrary.org'];

// page: true on the phone, where a web page may not say who it is and Wikipedia wants to be told that it is one.
function openPictures(fetch, version, page) {
  const headers = page ? {} : { 'User-Agent': 'DesktopWidgets/' + version + ' (personal Windows desktop app)', Accept: 'application/json' }, extra = page ? { credentials: 'omit' } : {};
  async function ask(url) { const r = await fetch(url, { headers, ...extra, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('answer ' + r.status); return r.json(); }
  async function shows(title, anime) {
    const list = [].concat(await ask('https://api.tvmaze.com/search/shows?q=' + encodeURIComponent(title))).filter((x) => x && x.show && x.show.name && x.show.image && x.show.image.medium), isAnime = (s) => [].concat(s.genres || []).includes('Anime');
    const best = list.map((x, i) => ({ s: x.show, fit: alike(title, x.show.name), i })).filter((x) => x.fit > 0.7).map((x) => ({ ...x, fit: x.fit + (anime && isAnime(x.s) ? 0.25 : 0) })).sort((a, b) => b.fit - a.fit || a.i - b.i)[0];
    // Found by another title, such as "Shingeki no Kyojin" for Attack on Titan.
    const other = !best && list[0] && list[0].score >= 0.5 && (!anime || isAnime(list[0].show)) ? list[0].show : null, s = best ? best.s : other; return s ? { image: s.image.medium, found: s.name } : null;
  }
  // On Open Library: the same title, the edition most people have first. found is the writer.
  async function books(title) {
    const d = await ask('https://openlibrary.org/search.json?' + new URLSearchParams({ q: title, limit: '12', fields: 'title,author_name,cover_i,edition_count' })), list = [].concat(d.docs || []).filter((x) => x && x.title && Number(x.cover_i) > 0);
    const best = list.map((x, i) => ({ x, i, fit: Math.max(alike(title, x.title), alike(title, x.title + ' ' + [].concat(x.author_name || [])[0])) })).filter((x) => x.fit > 0.7).sort((a, b) => b.fit - a.fit || a.i - b.i)[0];
    return best ? { image: 'https://covers.openlibrary.org/b/id/' + Number(best.x.cover_i) + '-L.jpg', found: String([].concat(best.x.author_name || [])[0] || best.x.title) } : null;
  }
  // kind: what the page has to be about. add: a word that helps the search. loose: one word of a longer name is enough, such as Mustang for Ford Mustang.
  async function wiki(title, kind, add, loose) {
    const year = (/\((\d{4})\)\s*$/.exec(title) || [])[1], name = title.replace(/\s*\(\d{4}\)\s*$/, '');
    const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: name + (year ? ' ' + year : '') + (add ? ' ' + add : ''), gsrlimit: '8', gsrenablerewrites: '1', prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '330', pilicense: 'any', ...(page ? { origin: '*' } : {}) });
    const d = await ask('https://en.wikipedia.org/w/api.php?' + q), pages = [].concat((d.query && d.query.pages) || []);
    const best = pages.filter((p) => p.thumbnail && p.thumbnail.source && (kind.test(p.description || '') || kind.test((/\(([^)]*)\)$/.exec(p.title) || [])[1] || ''))).map((p) => { const t = p.title.replace(/\s*\([^)]*\)$/, ''); const near = alike(name, t) || (loose && plain(name).length > 2 && plain(t).split(' ').includes(plain(name)) ? 0.72 : 0); return { p, t, fit: near + (year && (p.title + ' ' + p.description).includes(year) ? 0.3 : 0) }; })
      .filter((x) => x.fit > 0.7).sort((a, b) => b.fit - a.fit || a.p.index - b.p.index)[0]; return best ? { image: best.p.thumbnail.source, found: best.t } : null;
  }
  return {
    // {image, found}, or null when nothing fits. Fails only when a place could not be asked, so it can be tried again.
    // kind: what the section holds (see watch.js); thing: its own word when it goes by its name, such as "car".
    async find(title, kind, thing) {
      const film = () => wiki(title, FILM, 'film'), screen = () => wiki(title, SCREEN, ''), show = () => shows(title, kind === 'anime'); let broken = null;
      const looks = { movie: [film, show, screen], anime: [show, screen], series: [show, screen], book: [() => books(title), () => wiki(title, BOOK, 'book')], game: [() => wiki(title, GAME, 'game')], music: [() => wiki(title, MUSIC, 'album'), () => wiki(title, MUSIC, '')], video: [], name: thing ? [() => wiki(title, wordFor(thing), thing, true)] : [] }[kind] || [];
      for (const look of looks) { try { const r = await look(); if (r) return r; } catch (e) { broken = broken || e; } }
      if (broken) throw broken; return null;
    },
    // A picture file, only from places this app knows.
    async load(address, hosts = HOSTS) {
      const u = new URL(address); if (u.protocol !== 'https:' || !hosts.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) return null;
      const r = await fetch(u.href, { headers: { 'User-Agent': headers['User-Agent'] }, signal: AbortSignal.timeout(20000) }); if (!r.ok) { if (r.status === 404) return null; throw new Error('answer ' + r.status); }
      const b = Buffer.from(await r.arrayBuffer()), type = b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b.subarray(0, 4).toString('latin1') === '\x89PNG' ? 'png' : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'webp' : '';
      return type && b.length < 4e6 ? { data: b, type } : null;
    }
  };
}
return Object.assign(openPictures, { alike, wordFor });
});
