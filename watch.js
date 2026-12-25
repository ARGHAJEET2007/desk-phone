// Things to watch: reads what you typed or pasted, and says where a thing opens. Shared by the app, the windows and the tests.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.Watch = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FIRST = [['anime', 'Anime', 'anime'], ['movies', 'Movies', 'movie'], ['youtube', 'YouTube', 'video']].map(([id, name, kind]) => ({ id, name, kind }));
  // What a section can hold: its name in the list, one of it, and the middle status. 'name' goes by the name of the section itself, such as Cars.
  const KINDS = { anime: ['Anime', 'anime', 'Watching'], movie: ['Movies', 'movie', 'Watching'], series: ['Series', 'show', 'Watching'], video: ['Videos', 'video', 'Watching'], book: ['Books', 'book', 'Reading'], game: ['Games', 'game', 'Playing'], music: ['Music', 'album', 'Listening'], name: ['As named', '', 'Doing'], ask: ['Choose what it holds', '', 'Doing'] };
  const WORDS = { book: 'book novel manga comic textbook read reading ebook', anime: 'anime', movie: 'movie film cinema', series: 'series show tv drama documentary kdrama', game: 'game gaming', music: 'music song album playlist', video: 'youtube video tutorial lecture course' };
  const VAGUE = 'my the a an and of to for in new old best top list wishlist watchlist favourite favorite fav random other misc stuff thing item later todo want section test'.split(' ');
  const single = (w) => (['series', 'news'].includes(w) ? w : ['movies', 'cookies', 'selfies'].includes(w) ? w.slice(0, -1) : /[^aeiou]ies$/.test(w) ? w.slice(0, -3) + 'y' : /(ch|sh|ss|us|x)es$/.test(w) ? w.slice(0, -2) : /[^su]s$/.test(w) ? w.slice(0, -1) : w);
  const words = (name) => String(name).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map(single);
  // "Cars" -> "car", "My drone parts" -> "drone part", "Favourites" -> nothing
  const thing = (name) => words(name).filter((w) => !VAGUE.includes(w) && !/^\d+$/.test(w)).join(' ');
  function guess(name) { for (const w of words(name).reverse()) for (const k of Object.keys(WORDS)) if (WORDS[k].split(' ').includes(w)) return k; return thing(name) ? 'name' : 'ask'; }
  const one = (s) => (s && s.kind === 'name' ? thing(s.name) : s && KINDS[s.kind] ? KINDS[s.kind][1] : '');      // one of what is in this section: "book", "car"
  const status = (s, n) => ['Want', (KINDS[s && s.kind] || KINDS.ask)[2], 'Done'][n];
  const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  // Only https addresses with a real host name. http is changed to https.
  function address(s) {
    let u; try { u = new URL(/^https?:\/\//i.test(s) ? s.replace(/^http:/i, 'https:') : 'https://' + s); } catch (_) { return ''; }
    return u.protocol === 'https:' && /\.[a-z\u00a1-\uffff-]{2,}$/i.test(u.hostname) && !u.username && !u.password && u.href.length <= 2000 ? u.href : '';
  }
  const hostOf = (url) => { try { return new URL(url).hostname.toLowerCase().replace(/^(www|m)\./, ''); } catch (_) { return ''; } };
  // A video, short or playlist, whose title YouTube can tell. Not a channel or a search page.
  function isVideo(url) {
    const h = hostOf(url); let u; try { u = new URL(url); } catch (_) { return false; }
    if (h === 'youtu.be') return u.pathname.length > 5;
    return (h === 'youtube.com' || h === 'music.youtube.com') && (/^\/(shorts|live)\/[\w-]{6,}/.test(u.pathname) || (u.pathname === '/watch' && u.searchParams.has('v')) || (u.pathname === '/playlist' && u.searchParams.has('list')));
  }
  // "…/series/GYEXQKJG6/vinland-saga" -> "Vinland Saga"
  function nameFrom(url) {
    const u = new URL(url), parts = u.pathname.split('/').map((p) => { try { return decodeURIComponent(p); } catch (_) { return p; } }).filter(Boolean), last = parts.reverse().find((p) => /[a-z\u00a1-\uffff]{3}/i.test(p) && /[-_ ]|^[a-z]+$/i.test(p) && !/^(watch|series|title|movie|film|video|index)$/i.test(p));
    return last ? last.replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').trim().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()).slice(0, 200) : hostOf(url);
  }
  // text -> {title, url, section, wait} or {bad}. wait: the real title still has to come from YouTube.
  // chosen: the section that is open; last: the one used last.
  function parse(text, sections, chosen, last) {
    let t = String(text || '').replace(/\s+/g, ' ').trim(), section = null;
    const tag = /(?:^|\s)#([\p{L}\p{M}\p{N}_-]+)$/u.exec(t);
    if (tag) {
      const k = plain(tag[1]), near = sections.filter((s) => plain(s.name).startsWith(k)); section = sections.find((s) => plain(s.name) === k) || (k && near.length === 1 ? near[0] : null);
      if (!section) return { bad: 'There is no section called ' + tag[1] + '.' };
      t = t.slice(0, tag.index).trim();
    }
    const word = t.split(' ').find((w) => /^https?:\/\//i.test(w) || /^(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S+$/i.test(w)), url = word ? address(word) : '';
    if (word && !url) return { bad: 'That link does not look right.' };
    const own = (word ? t.replace(word, ' ').replace(/\s+/g, ' ').trim() : t).slice(0, 200);
    if (!own && !url) return { bad: 'Paste a link or type a name first.' };
    const by = (id) => sections.find((s) => s.id === id), h = hostOf(url), site = h === 'youtu.be' || h.endsWith('youtube.com') ? 'video' : h.endsWith('crunchyroll.com') ? 'anime' : '';
    section = section || by(chosen) || (site && sections.find((s) => s.kind === site)) || by(last) || sections[0];
    const wait = !own && isVideo(url); return { title: own || (wait ? 'YouTube video' : nameFrom(url)), url, section: section.id, wait };
  }
  // A link opens as it is. A name opens a web search for what its section holds: "Dune book". Videos are looked for on YouTube.
  function opens(x, section) {
    if (x.url) return x.url; const q = encodeURIComponent, k = section ? section.kind : 'ask';
    if (k === 'video') return 'https://www.youtube.com/results?search_query=' + q(x.title);
    const w = k === 'music' ? 'music' : k === 'series' ? 'series' : one(section); return 'https://www.google.com/search?q=' + q(x.title) + (w ? '%20' + q(w) : '');
  }
  // The name to look for a picture with; nothing when a link did not tell its name.
  const lookFor = (x) => (x.title === 'YouTube video' || (x.url && x.title === hostOf(x.url)) ? '' : x.title);
  const rank = [1, 0, 2], order = (a, b) => rank[a.status] - rank[b.status] || b.at - a.at;      // watching, then want, then done; the newest first
  return { FIRST, KINDS, guess, thing, one, status, plain, address, isVideo, parse, opens, lookFor, order };
});
