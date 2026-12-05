const $ = (id) => document.getElementById(id);
let audio = $('audio'); // the song playing now; upcoming songs sit in their own elements in `preloaded`

/* ---------- storage & settings ---------- */

const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch { return d; }
  },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const DEFAULTS = {
  quality: 'high',
  resume: false,
  thumbsDownSkips: true,
  notify: false,
  batteryPause: 0,
  artLookup: true,
  accent: '#3b6bff',
  tint: true,
  sort: 'pandora',
  cardSize: 'medium',
  uiScale: 'auto',
  historyLen: 20,
  confirmDelete: true,
  shortcuts: true,
  closeAction: 'minimize',
  startMinimized: false,
  launchAtLogin: false,
  autoUpdate: true,
};
const settings = { ...DEFAULTS, ...store.get('settings', {}) };

const SCHEMA = [
  { title: 'Playback', rows: [
    { key: 'quality', label: 'Audio quality', desc: 'Applies to songs queued from now on.', type: 'seg',
      options: [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']] },
    { key: 'resume', label: 'Resume on launch', desc: 'Start your last station when the app opens.', type: 'toggle' },
    { key: 'thumbsDownSkips', label: 'Thumbs down skips', desc: 'Skip the song right after thumbing it down.', type: 'toggle' },
    { key: 'notify', label: 'Song notifications', desc: 'Show a desktop notification when the song changes.', type: 'toggle' },
    { key: 'batteryPause', label: 'Pause at low battery', desc: 'On a laptop running on battery, pause once the charge drops this low.', type: 'seg',
      options: [[0, 'Off'], [20, '20%'], [10, '10%']] },
  ] },
  { title: 'Stations', rows: [
    { key: 'sort', label: 'Sort stations', desc: 'Pinned stations always come first.', type: 'seg',
      options: [['pandora', 'Pandora'], ['az', 'A–Z'], ['recent', 'Recent']] },
    { key: 'historyLen', label: 'History length', desc: 'Songs kept in each station’s history.', type: 'seg',
      options: [[10, '10'], [20, '20'], [50, '50']] },
    { key: 'confirmDelete', label: 'Confirm before deleting', desc: 'Ask first when removing a station.', type: 'toggle' },
  ] },
  { title: 'Appearance', rows: [
    { key: 'accent', label: 'Accent colour', type: 'swatches',
      options: ['#3b6bff', '#8b5cf6', '#22c55e', '#ec4899', '#f97316', '#ef4444'] },
    { key: 'artLookup', label: 'Find missing covers', desc: 'When Pandora sends a song without working cover art, look it up with Apple’s iTunes Search (only the artist and title are sent). Otherwise the station’s art is used.', type: 'toggle' },
    { key: 'tint', label: 'Album colour backdrop', desc: 'Tint the page with the current album’s colour.', type: 'toggle' },
    { key: 'uiScale', label: 'Interface scale', desc: 'Auto shrinks the interface to fit small windows and leaves it at normal size otherwise. Pick a percentage to fix it.', type: 'seg',
      options: [['auto', 'Auto'], [0.85, '85%'], [1, '100%'], [1.15, '115%'], [1.3, '130%']] },
    { key: 'cardSize', label: 'Station card size', type: 'seg',
      options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] },
  ] },
  { title: 'System', rows: [
    { key: 'closeAction', label: 'When closing the window', desc: 'Music keeps playing in the background unless you quit. Tray needs a system tray (not shown on some Linux desktops).', type: 'seg',
      options: [['minimize', 'Minimize'], ['tray', 'Tray'], ['quit', 'Quit']] },
    { key: 'startMinimized', label: 'Start minimized', desc: 'Open in the background. With Tray, no window appears until you open it.', type: 'toggle' },
    { key: 'launchAtLogin', label: 'Launch at login', desc: 'Start Pandora when you sign in to your computer.', type: 'toggle' },
  ] },
  { title: 'Updates', rows: [
    { key: 'autoUpdate', label: 'Update automatically', desc: 'Check GitHub for new versions and install them when you quit.', type: 'toggle' },
    { type: 'update' },
  ] },
  { title: 'Keyboard', rows: [
    { key: 'shortcuts', label: 'Keyboard shortcuts', type: 'toggle' },
    { type: 'keys', keys: [['Space', 'Play / pause'], ['←', 'Previous song'], ['→', 'Skip'], ['↑', 'Thumbs up'], ['↓', 'Thumbs down'],
      ['M', 'Mute'], ['/', 'Search']] },
  ] },
];

const CARD_MIN = { small: '140px', medium: '176px', large: '224px' };

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function applySettings() {
  const root = document.documentElement.style;
  root.setProperty('--accent', settings.accent);
  root.setProperty('--accent-2', `color-mix(in srgb, ${settings.accent} 72%, white)`);
  root.setProperty('--card-min', CARD_MIN[settings.cardSize]);
  if (!settings.tint) root.setProperty('--tint', hexToRgb(settings.accent));
  store.set('settings', settings);
  applyScale(true);
  window.pandora.setBehavior({
    closeAction: settings.closeAction, startMinimized: settings.startMinimized, launchAtLogin: settings.launchAtLogin,
    autoUpdate: settings.autoUpdate,
  });
}

/* ---------- auto scaling ---------- */

// The interface is designed for roughly 1280x800. Windows smaller than that scale the whole UI down (page zoom)
// and also switch to the compact layouts in the stylesheet (body.mini / body.short).
const DESIGN_W = 1280;
const DESIGN_H = 800;
const MINI_BELOW = 720; // real window width (px) under which the sidebar becomes an icon rail
const SHORT_BELOW = 560; // real window height (px) under which vertical spacing tightens
let uiZoom = null; // zoom currently applied to the page

function autoZoom(w, h) {
  const fit = Math.min(w / DESIGN_W, h / DESIGN_H);
  // Never enlarge: a big window just gets more room. Shrink more slowly than the window so small windows stay readable.
  if (fit >= 1) return 1;
  return Math.max(0.65, 0.6 + 0.4 * Math.pow(fit, 0.6));
}

function applyScale(force = false) {
  // innerWidth/innerHeight are in zoomed CSS pixels; multiplying by the zoom gives the real window size.
  const w = window.innerWidth * (uiZoom || 1);
  const h = window.innerHeight * (uiZoom || 1);
  const z = Math.round((settings.uiScale === 'auto' ? autoZoom(w, h) : settings.uiScale) * 20) / 20;
  if (force || z !== uiZoom) {
    uiZoom = z;
    window.pandora.setZoom(z);
  }
  document.body.classList.toggle('mini', w < MINI_BELOW);
  document.body.classList.toggle('short', h < SHORT_BELOW);
}

let scaleTimer;
window.addEventListener('resize', () => {
  clearTimeout(scaleTimer);
  scaleTimer = setTimeout(applyScale, 80);
});

/* ---------- state ---------- */

const state = {
  stations: [],
  station: null,
  queue: [],
  history: [],
  track: null,
  pinned: store.get('pinned', []),
  lastPlayed: store.get('lastPlayed', {}),
  failures: 0,
  tuning: null, // station open on the tune page
  view: 'home',
  historyOpen: false, // whether the older History rows are expanded
};

const ICON = {
  play: '<path d="M8 5v14l11-7z"/>',
  pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  note: '<svg viewBox="0 0 24 24"><path d="M12 3v10.6A4 4 0 1 0 14 17V7h5V3z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" fill="none"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 11H7z"/></svg>',
  thumb: '<svg viewBox="0 0 24 24"><path d="M2 10h4v11H2zm6 11V10l4-8c1.7 0 3 1.3 3 3v3h5.2c1.3 0 2.2 1.2 1.9 2.4l-1.8 8A2 2 0 0 1 18.3 21z"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M16 3l5 5-3 1-3.5 3.5.5 4.5-1.5 1.5-3.5-3.5L5 21l-1-1 4.5-5.5L5 11l1.5-1.5 4.5.5L14.5 6.5z"/></svg>',
  playSmall: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
};

/* ---------- helpers ---------- */

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids) e.append(k);
  return e;
}

function svgNode(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content.firstChild;
}

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

async function api(promise) {
  const r = await promise;
  if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
  return r.data;
}

const fmt = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

/** An <img> that walks through candidate URLs when one fails. */
function art(urls, cls) {
  const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
  if (!list.length) return el('div', { className: `ph ${cls || ''}` }, svgNode(ICON.note));
  const img = el('img', { className: cls || '', loading: 'lazy', alt: '' });
  let i = 0;
  img.onerror = () => {
    if (++i < list.length) img.src = list[i];
    else img.replaceWith(el('div', { className: `ph ${cls || ''}` }, svgNode(ICON.note)));
  };
  img.src = list[0];
  return img;
}

function setArt(img, urls) {
  const list = (urls || []).filter(Boolean);
  let i = 0;
  img.onerror = () => {
    if (++i < list.length) img.src = list[i];
    else img.removeAttribute('src');
  };
  if (list.length) img.src = list[0];
  else img.removeAttribute('src');
}

/** Tints the backdrop with the album's average colour; falls back to the accent if the CDN blocks canvas reads. */
function tintFrom(urls) {
  const root = document.documentElement.style;
  const fallback = () => root.setProperty('--tint', hexToRgb(settings.accent));
  const url = (urls || [])[0];
  if (!settings.tint || !url) return fallback();
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 8;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 8, 8);
      const d = ctx.getImageData(0, 0, 8, 8).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      root.setProperty('--tint', `${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)}`);
    } catch { fallback(); }
  };
  img.onerror = fallback;
  img.src = url;
}

/* ---------- views ---------- */

const VIEWS = ['home', 'search', 'now', 'thumbs', 'settings', 'tune'];
let lastView = 'home';

function showView(name) {
  state.view = name;
  if (name !== 'search') lastView = name;
  for (const v of VIEWS) $(`view-${v}`).classList.toggle('hidden', v !== name);
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $('main').scrollTop = 0;
  // The Tune page has its own "Add variety" search; the main one would start a new station, so hide it there.
  $('main').classList.toggle('no-search', name === 'tune');
  if (name !== 'search' && $('searchInput').value) clearSearch();
  if (name === 'thumbs') { renderLibrary(); if (!library.loaded) syncLibrary(); }
}
document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const stationKind = (s) => (s.isQuickMix ? 'Shuffle' : s.isThumbprint ? 'Thumbprint' : 'Station');
const isPinned = (s) => state.pinned.includes(s.token);

function togglePin(s) {
  state.pinned = isPinned(s) ? state.pinned.filter((t) => t !== s.token) : [...state.pinned, s.token];
  store.set('pinned', state.pinned);
  renderStations();
}

/** Pinned stations first (in pin order), then the rest in the chosen sort order. */
function orderedStations() {
  const rest = state.stations.filter((s) => !isPinned(s));
  if (settings.sort === 'az') rest.sort((a, b) => a.name.localeCompare(b.name));
  else if (settings.sort === 'recent') rest.sort((a, b) => (state.lastPlayed[b.token] || 0) - (state.lastPlayed[a.token] || 0));
  const pinned = state.pinned.map((t) => state.stations.find((s) => s.token === t)).filter(Boolean);
  return { pinned, rest };
}

function renderStations() {
  const { pinned, rest } = orderedStations();

  const list = $('stationList');
  list.replaceChildren();
  const item = (s) => {
    const btn = el('button', { className: 'st' + (state.station?.token === s.token ? ' playing' : '') },
      art(s.artUrl),
      el('div', {}, el('div', { className: 'st-name', textContent: s.name }), el('div', { className: 'st-kind', textContent: stationKind(s) })));
    btn.addEventListener('click', () => playStation(s));
    btn.addEventListener('contextmenu', (e) => { e.preventDefault(); if (canTune(s)) openTune(s); });
    const pin = el('button', { className: 'pin' + (isPinned(s) ? ' on' : ''), title: isPinned(s) ? 'Unpin' : 'Pin to top' });
    pin.innerHTML = ICON.pin;
    pin.addEventListener('click', () => togglePin(s));
    const wrap = el('div', { className: 'st-wrap' }, btn, pin);
    if (canTune(s)) {
      const trash = el('button', { className: 'pin trash', title: 'Delete station' });
      trash.innerHTML = ICON.trash;
      trash.addEventListener('click', (e) => { e.stopPropagation(); removeStation(s); });
      wrap.classList.add('deletable');
      wrap.append(trash);
    }
    return wrap;
  };
  if (pinned.length) {
    list.append(el('div', { className: 'side-label', textContent: 'Pinned' }), ...pinned.map(item));
    list.append(el('div', { className: 'side-label', textContent: 'All stations' }));
  }
  list.append(...rest.map(item));

  const grid = $('stationGrid');
  grid.replaceChildren();
  for (const s of [...pinned, ...rest]) {
    const card = el('div', { className: 'card' },
      art(s.artUrl),
      el('div', { className: 'card-name', textContent: s.name }),
      el('div', { className: 'card-sub', textContent: stationKind(s) + (isPinned(s) ? ' • Pinned' : '') }));
    const fab = el('div', { className: 'fab' });
    fab.innerHTML = ICON.playSmall;
    const pin = el('button', { className: 'pin-card' + (isPinned(s) ? ' on' : ''), title: isPinned(s) ? 'Unpin' : 'Pin to top' });
    pin.innerHTML = ICON.pin;
    pin.addEventListener('click', (e) => { e.stopPropagation(); togglePin(s); });
    card.append(fab, pin);
    if (!s.isQuickMix && !s.isThumbprint) {
      const del = el('button', { className: 'del', title: 'Delete station' });
      del.innerHTML = ICON.close;
      del.addEventListener('click', (e) => { e.stopPropagation(); removeStation(s); });
      card.append(del);
    }
    card.addEventListener('click', () => playStation(s));
    card.addEventListener('contextmenu', (e) => { e.preventDefault(); if (canTune(s)) openTune(s); });
    grid.append(card);
  }
}

async function loadStations() {
  state.stations = await api(window.pandora.stations());
  // Shuffle/Thumbprint first, like Pandora does, then the rest as returned.
  state.stations.sort((a, b) => (b.isQuickMix - a.isQuickMix) || (b.isThumbprint - a.isThumbprint));
  state.pinned = state.pinned.filter((t) => state.stations.some((s) => s.token === t));
  renderStations();
}

/** Deletes a station after confirming (unless that's turned off in Settings). Resolves true if it was deleted. */
async function removeStation(s) {
  if (settings.confirmDelete && !confirm(`Delete station "${s.name}"?`)) return false;
  try {
    await api(window.pandora.deleteStation(s.token));
    if (state.station?.token === s.token) stopPlayback();
    if (state.tuning?.token === s.token) state.tuning = null;
    delete tuneCache[s.token];
    state.pinned = state.pinned.filter((t) => t !== s.token);
    store.set('pinned', state.pinned);
    await loadStations();
    toast(`Deleted ${s.name}`);
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}

/** opts: { onRemove, removeTitle } for an × button, { rateable } for thumbs buttons, { onPlay } for a play-again button. */
function trackRow(t, opts = {}) {
  const row = el('div', { className: 'row' },
    art(t.artUrls),
    el('div', { className: 't-text' },
      el('div', { className: 't-title', textContent: t.title }),
      el('div', { className: 't-sub', textContent: [t.artist, t.album].filter(Boolean).join(' \u2022 ') })));
  if (opts.badge) row.append(el('span', { className: 't-badge', textContent: opts.badge }));
  if (opts.rateable) row.append(rateButtons(t, opts.onPlay));
  if (opts.onPlay) row.addEventListener('dblclick', opts.onPlay);
  if (opts.onRemove) {
    const x = el('button', { className: 't-x', title: opts.removeTitle || 'Remove' });
    x.innerHTML = ICON.close;
    x.addEventListener('click', opts.onRemove);
    row.append(x);
  }
  return row;
}

function rateButtons(t, onPlay) {
  const wrap = el('div', { className: 't-rate' });
  if (onPlay) {
    const play = el('button', { className: 't-thumb t-play', title: 'Play again' });
    play.innerHTML = ICON.playSmall;
    play.addEventListener('click', (e) => { e.stopPropagation(); onPlay(); });
    wrap.append(play);
  }
  for (const [positive, name] of [[true, 'thumbs up'], [false, 'thumbs down']]) {
    const on = positive ? isLiked(t) : isDisliked(t);
    const b = el('button', { className: 't-thumb' + (positive ? '' : ' down') + (on ? ' on' : ''), title: on ? `Remove ${name}` : name });
    b.innerHTML = ICON.thumb;
    b.addEventListener('click', (e) => { e.stopPropagation(); rateTrack(t, positive); });
    wrap.append(b);
  }
  return wrap;
}

/* ---------- likes & dislikes ---------- */

// Pandora words the same song differently in a playlist and in your rated list ("Song (Remastered)",
// "Artist feat. X"), and gives every play a new track token. So a rating belongs to the song, matched on
// artist and title reduced to letters and digits without bracketed notes or a "feat." tail.
const BRACKETS = /[([][^)\]]*[)\]]/g;
const FEATURING = /\b(feat|featuring|ft)\b.*/;
const lettersOnly = (s) => s.replace(/[^\p{L}\p{N}]/gu, '');
function simplify(text) {
  const lower = String(text || '').toLowerCase();
  return lettersOnly(lower.replace(BRACKETS, ' ').replace(FEATURING, '')) || lettersOnly(lower);
}
const ratingKey = (t) => `${simplify(t.artist)}|${simplify(t.title)}`;

// Rating key -> feedback id (empty when Pandora hasn't told us the id yet). Kept on disk so ratings show
// straight away after a restart, before the sync with Pandora finishes.
const ratings = { loved: store.get('loved', {}), banned: store.get('banned', {}) };
// Every thumbed song across your stations, as Pandora lists them: { id, title, artist, album, artUrls, stationToken, stationName }.
const library = { up: [], down: [], loading: false, loaded: false, view: 'up' };

const isLiked = (t) => !!t && ratingKey(t) in ratings.loved;
const isDisliked = (t) => !!t && ratingKey(t) in ratings.banned;

function saveRatings() {
  store.set('loved', ratings.loved);
  store.set('banned', ratings.banned);
}

/** Records ratings a song arrived with: Pandora marks playlist songs you've thumbed up, and older saved history carries its own. */
function noteRated(tracks) {
  let changed = false;
  for (const t of tracks) {
    if (!t.rating) continue;
    const key = ratingKey(t);
    const [mine, other] = t.rating > 0 ? [ratings.loved, ratings.banned] : [ratings.banned, ratings.loved];
    if (key in mine || key in other) continue;
    mine[key] = t.feedbackId || '';
    changed = true;
  }
  if (changed) saveRatings();
}

/**
 * Folds thumbs from Pandora into the saved ratings. Pandora is the source of truth and also supplies the
 * feedback ids needed to undo a rating. With `complete` (every station answered) the lists are replaced,
 * so a rating removed on the web or phone disappears here too.
 */
function mergeFeedback(up, down, complete = false) {
  const upIds = Object.fromEntries(up.map((f) => [ratingKey(f), f.id]));
  const downIds = Object.fromEntries(down.map((f) => [ratingKey(f), f.id]));
  const merge = (mine, fresh, other) => {
    const out = complete ? { ...fresh } : { ...mine, ...fresh };
    for (const k of Object.keys(other)) delete out[k];
    return out;
  };
  ratings.loved = merge(ratings.loved, upIds, downIds);
  ratings.banned = merge(ratings.banned, downIds, upIds);
  saveRatings();
}

// Before 1.0.13 a rating lived only on the saved History entry; read those once into the saved ratings.
if (!store.get('ratingsMigrated', false)) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('history:')) noteRated(store.get(k, []));
    }
  } catch {}
  store.set('ratingsMigrated', true);
}

const RATED_STATION_RETRIES = 1;

/** Pulls the thumbs from every station (four at a time, each retried once) into the library and saved ratings. */
async function syncLibrary() {
  if (library.loading) return library.loading;
  const stations = state.stations.filter((s) => !s.isQuickMix);
  if (!stations.length) return;
  library.loading = (async () => {
    renderLibrary();
    const results = [];
    let next = 0;
    const worker = async () => {
      while (next < stations.length) {
        const s = stations[next++];
        for (let attempt = 0; attempt <= RATED_STATION_RETRIES; attempt++) {
          try {
            const d = await api(window.pandora.stationDetail(s.token));
            const tag = (f) => ({ ...f, stationToken: s.token, stationName: s.name });
            results.push({ up: d.up.map(tag), down: d.down.map(tag) });
            break;
          } catch {}
        }
      }
    };
    await Promise.all([1, 2, 3, 4].map(worker));
    if (!results.length) { toast('Couldn\u2019t load your liked and disliked songs'); return; }
    const dedupe = (list) => [...new Map(list.map((f) => [ratingKey(f), f])).values()];
    library.up = dedupe(results.flatMap((r) => r.up));
    library.down = dedupe(results.flatMap((r) => r.down));
    library.loaded = true;
    mergeFeedback(library.up, library.down, results.length === stations.length);
    renderBar();
    renderNow();
  })().finally(() => { library.loading = false; renderLibrary(); });
  return library.loading;
}

/** A rating made on a song with no known feedback id (it arrived already rated): find the id on its station. */
async function findFeedbackId(t) {
  if (!t.stationToken) throw new Error('Pandora didn\u2019t say which station rated this song');
  const d = await api(window.pandora.stationDetail(t.stationToken));
  mergeFeedback(d.up, d.down);
  const key = ratingKey(t);
  const hit = [...d.up, ...d.down].find((f) => ratingKey(f) === key);
  if (!hit) throw new Error('Couldn\u2019t find that rating on Pandora');
  return hit.id;
}

function renderLibrary() {
  const liked = library.up.filter(isLiked);
  const disliked = library.down.filter(isDisliked);
  $('libUp').textContent = `Liked (${liked.length})`;
  $('libDown').textContent = `Disliked (${disliked.length})`;
  $('libUp').classList.toggle('on', library.view === 'up');
  $('libDown').classList.toggle('on', library.view === 'down');
  $('libSync').textContent = library.loading ? 'Syncing\u2026' : 'Sync';
  $('libSync').disabled = !!library.loading;
  const list = library.view === 'up' ? liked : disliked;
  const rows = list.map((f) => trackRow(f, {
    badge: f.stationName,
    onRemove: () => rateTrack(f, library.view === 'up'),
    removeTitle: library.view === 'up' ? 'Remove thumbs up' : 'Remove thumbs down',
  }));
  const empty = library.loading ? 'Loading your thumbs from Pandora\u2026' : library.view === 'up' ? 'Songs you thumb up show up here.' : 'Songs you thumb down show up here.';
  $('libList').replaceChildren(...(rows.length ? rows : [el('div', { className: 'none', textContent: empty })]));
}
$('libUp').addEventListener('click', () => { library.view = 'up'; renderLibrary(); });
$('libDown').addEventListener('click', () => { library.view = 'down'; renderLibrary(); });
$('libSync').addEventListener('click', () => syncLibrary());

// Up next shows this many songs; History shows this many and tucks the older ones behind "Show more".
const UP_NEXT_SHOWN = 5;
const HISTORY_SHOWN = 5;

function renderNow() {
  const t = state.track;
  $('nowEmpty').classList.toggle('hidden', !!t);
  $('nowBody').classList.toggle('hidden', !t);
  if (!t) return;

  const s = state.station;
  $('stationArt').replaceChildren(art(s.artUrl));
  $('stationName').textContent = s.name;
  $('tuneBtn').classList.toggle('hidden', !canTune(s));
  $('stationMeta').textContent = `${stationKind(s)}${isPinned(s) ? ' • Pinned' : ''} • ${state.history.length + 1} songs this session`;

  setArt($('heroArt'), t.artUrls);
  $('heroTitle').textContent = t.title;
  $('heroArtist').textContent = t.artist;
  $('heroAlbum').textContent = t.album;
  const rating = $('heroRating');
  rating.replaceChildren();
  if (isLiked(t)) rating.append(svgNode(ICON.thumb), 'You thumbed this up');
  else if (isDisliked(t)) rating.append(svgNode(ICON.thumb), 'You thumbed this down');
  rating.classList.toggle('down', isDisliked(t));
  renderSleep();

  const up = state.queue.slice(0, UP_NEXT_SHOWN).map((q) => trackRow(q, { rateable: true }));
  $('upNext').replaceChildren(...(up.length ? up : [el('div', { className: 'none', textContent: 'Loading more songs…' })]));
  const shown = state.historyOpen ? state.history : state.history.slice(0, HISTORY_SHOWN);
  const hist = shown.map((h) => trackRow(h, { rateable: true, onPlay: () => replayTrack(h) }));
  const hidden = state.history.length - HISTORY_SHOWN;
  if (hidden > 0) {
    const more = el('button', { className: 'more-btn', textContent: state.historyOpen ? 'Show less' : `Show ${hidden} more` });
    more.addEventListener('click', () => { state.historyOpen = !state.historyOpen; renderNow(); });
    hist.push(more);
  }
  $('history').replaceChildren(...(hist.length ? hist : [el('div', { className: 'none', textContent: 'Songs you’ve heard will show up here.' })]));
}

function renderBar() {
  const t = state.track;
  $('barTitle').textContent = t ? t.title : 'Nothing playing';
  $('barArtist').textContent = t ? t.artist : '';
  setArt($('barArt'), t?.artUrls);
  $('upBtn').classList.toggle('on', isLiked(t));
  $('downBtn').classList.toggle('on', isDisliked(t));
  $('upBtn').disabled = $('downBtn').disabled = $('skipBtn').disabled = $('barTiredBtn').disabled = !t;
  document.title = t ? `${t.title} • ${t.artist}` : 'Pandora';
}

/* ---------- playback ---------- */

const historyKey = (s) => `history:${s.token}`;

function saveHistory() {
  if (state.station) store.set(historyKey(state.station), state.history.slice(0, settings.historyLen));
}

// Keep at least this many songs queued (and buffering) ahead of the one playing.
const QUEUE_TARGET = 5;

// Pandora's stream links stop working after a while; a queue older than this is thrown away and fetched again.
const STALE_MS = 25 * 60 * 1000;
let filling = null; // { station, promise } while a playlist request is in flight

/** Asks Pandora for more songs. Callers that arrive mid-request wait for it instead of seeing an empty queue. */
function fillQueue() {
  const station = state.station;
  if (!station) return Promise.resolve();
  if (filling?.station === station) return filling.promise;
  const promise = (async () => {
    try {
      const tracks = await api(window.pandora.playlist(station.token, settings.quality));
      const fetchedAt = Date.now();
      if (state.station === station) {
        const fresh = tracks.map((t) => ({ ...t, fetchedAt }));
        state.queue.push(...fresh);
        noteRated(fresh);
        preloadUpcoming();
        fresh.forEach(ensureArt);
      }
    } finally {
      if (filling?.promise === promise) filling = null;
    }
  })();
  filling = { station, promise };
  return promise;
}

function stopPlayback() {
  setSleep(0);
  clearPreload();
  audio.pause();
  audio.removeAttribute('src');
  Object.assign(state, { station: null, track: null, queue: [], history: [] });
  pushNowPlaying();
  renderBar();
  renderNow();
  renderStations();
}

async function playStation(s) {
  clearPreload();
  state.station = s;
  state.queue = [];
  state.history = store.get(historyKey(s), []);
  state.track = null;
  state.failures = 0;
  state.lastPlayed[s.token] = Date.now();
  store.set('lastPlayed', state.lastPlayed);
  store.set('lastStation', s.token);
  renderStations();
  try {
    await fillQueue();
    await next(false);
    showView('now');
  } catch (e) { toast(e.message); }
}

async function next(record = true, autoplay = true) {
  if (!state.station) return;
  if (state.queue.length && Date.now() - state.queue[0].fetchedAt > STALE_MS) {
    state.queue = [];
    clearPreload();
  }
  if (state.queue.length === 0) await fillQueue();
  const t = state.queue.shift();
  if (!t) { toast('Pandora has nothing more to play right now'); return; }
  if (record && state.track) {
    state.history.unshift(state.track);
    state.history = state.history.slice(0, settings.historyLen);
    saveHistory();
  }
  state.track = t;
  startTrack(t, autoplay);
  renderBar();
  renderNow();
  tintFrom(t.artUrls);
  updateMediaSession();
  ensureArt(t);
  if (autoplay) notifyTrack(t);
  pushNowPlaying();
  if (state.queue.length < QUEUE_TARGET) fillQueue().then(renderNow).catch(() => {});
}

function notifyTrack(t) {
  if (!settings.notify || !('Notification' in window)) return;
  try { new Notification(t.title, { body: `${t.artist} • ${t.album}`, icon: t.artUrls[0], silent: true }); } catch {}
}

/** Plays a song from History again. The current song moves into History; an expired stream link falls back to the station. */
function replayTrack(t) {
  if (t === state.track) {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }
  state.history = state.history.filter((h) => h !== t);
  if (state.track) state.history.unshift(state.track);
  state.history = state.history.slice(0, settings.historyLen);
  t.replayed = true;
  state.track = t;
  state.failures = 0;
  saveHistory();
  startTrack(t);
  renderBar();
  renderNow();
  tintFrom(t.artUrls);
  updateMediaSession();
  pushNowPlaying();
}

/**
 * The Replay button: restarts the song once it has played a few seconds, otherwise steps back to the song
 * before it. The song you left goes back to the front of Up next, so pressing Skip returns to it.
 */
function previousTrack() {
  if (!state.track) return;
  if (audio.currentTime > 3 || !state.history.length) {
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return;
  }
  const prev = state.history.shift();
  state.queue.unshift(state.track);
  prev.replayed = true;
  state.track = prev;
  state.failures = 0;
  saveHistory();
  startTrack(prev);
  preloadUpcoming();
  renderBar();
  renderNow();
  tintFrom(prev.artUrls);
  updateMediaSession();
  pushNowPlaying();
}

async function skip() {
  try { await next(); } catch (e) { toast(e.message); }
}

/**
 * Thumbs up/down any song we hold a token for: the current one, upcoming ones, or ones already played.
 * Rating the same way again removes the rating. The rating lives on the track so it also shows in saved history.
 */
async function rateTrack(t, positive) {
  if (!t) return;
  const key = ratingKey(t);
  // Read the maps fresh after every await: a sync or lookup in between replaces them.
  const mine = () => (positive ? ratings.loved : ratings.banned);
  const other = () => (positive ? ratings.banned : ratings.loved);
  const wasCurrent = t === state.track;
  let skipNow = false;
  try {
    if (key in mine()) {
      // Library rows are Pandora's own feedback entries, so their id is the feedback id.
      const id = mine()[key] || (t.stationName && t.id ? t.id : await findFeedbackId(t));
      await api(window.pandora.unrate(id));
      delete mine()[key];
      toast(positive ? 'Thumbs up removed' : 'Thumbs down removed');
    } else {
      const feedbackId = await api(window.pandora.rate(t.stationToken, t.id, positive));
      mine()[key] = feedbackId || '';
      delete other()[key];
      const station = state.stations.find((s) => s.token === t.stationToken);
      const entry = { id: feedbackId || '', title: t.title, artist: t.artist, album: t.album, artUrls: t.artUrls, stationToken: t.stationToken, stationName: station?.name || '' };
      const [add, drop] = positive ? [library.up, library.down] : [library.down, library.up];
      if (!add.some((f) => ratingKey(f) === key)) add.unshift(entry);
      const at = drop.findIndex((f) => ratingKey(f) === key);
      if (at >= 0) drop.splice(at, 1);
      if (positive) {
        toast('Thumbs up. We\u2019ll play more like this.');
      } else {
        const i = state.queue.indexOf(t);
        if (i >= 0) {
          // A song you thumbed down before it played shouldn't play at all.
          state.queue.splice(i, 1);
          releasePreload(t.id);
          if (state.queue.length < QUEUE_TARGET) fillQueue().then(renderNow).catch(() => {});
          toast('Got it. That one won\u2019t play.');
        } else if (wasCurrent && settings.thumbsDownSkips) {
          skipNow = true;
          toast('Got it. Skipping and playing less like this.');
        } else {
          toast('Got it. We\u2019ll play less like this.');
        }
      }
    }
    saveRatings();
    renderBar();
    renderNow();
    renderLibrary();
    if (skipNow) await skip();
  } catch (e) { toast(e.message); }
}

const rate = (positive) => rateTrack(state.track, positive);

function togglePlay() {
  if (!state.track) return;
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}

$('playBtn').addEventListener('click', togglePlay);
$('skipBtn').addEventListener('click', skip);
$('upBtn').addEventListener('click', () => rate(true));
$('downBtn').addEventListener('click', () => rate(false));
$('replayBtn').addEventListener('click', previousTrack);
$('refreshBtn').addEventListener('click', () => loadStations().catch((e) => toast(e.message)));

/** Wires an audio element's events to the player; events from any element that isn't the current one are ignored. */
function wireAudio(a) {
  const live = (fn) => (e) => { if (a === audio) fn(e); };
  a.addEventListener('play', live(syncPlayIcon));
  a.addEventListener('pause', live(syncPlayIcon));
  a.addEventListener('playing', live(() => { window.dispatchEvent(new Event('pandora:playing')); waitingForNetwork = false; state.failures = 0; if (state.track) delete state.track.replayed; }));
  a.addEventListener('ended', live(() => {
    if (sleep.endOfSong) { setSleep(0); next(true, false).catch((e) => toast(e.message)); toast('Sleep timer: stopped after that song'); }
    else skip();
  }));
  a.addEventListener('timeupdate', live(updateTime));
  a.addEventListener('durationchange', live(updateTime));
  a.addEventListener('error', live(() => {
    if (!state.track) return;
    const err = a.error;
    const names = { 1: 'aborted', 2: 'network error', 3: 'could not decode', 4: 'format or URL not supported' };
    console.error('audio error', err, state.track.audioUrl);
    if (state.track.replayed) {
      delete state.track.replayed;
      toast('That song\u2019s stream has expired, so it can\u2019t be replayed. Back to the station.');
      skip();
      return;
    }
    // Offline: wait for the connection instead of burning through the queue.
    if (!navigator.onLine) {
      waitingForNetwork = true;
      toast('Connection lost. Playback picks up again when it\u2019s back.');
      return;
    }
    state.failures++;
    // Several songs failing usually means their links expired together; fetch fresh ones.
    if (state.failures >= 2) { state.queue = []; clearPreload(); }
    if (state.failures >= 3) {
      a.pause();
      toast(`Playback keeps failing (${names[err?.code] || 'unknown error'}). Stopped.`);
      return;
    }
    toast(`Stream failed (${names[err?.code] || 'unknown'}), trying the next song`);
    skip();
  }));
}
wireAudio(audio);

function updateTime() {
  const d = audio.duration;
  $('curTime').textContent = fmt(audio.currentTime);
  $('durTime').textContent = fmt(d);
  $('seekFill').style.width = d ? `${(audio.currentTime / d) * 100}%` : '0';
}

/* Preloading: every queued song gets its own element that starts buffering right away, so a skip or the
   end of a song switches to audio that is already downloading instead of waiting on the network. */
const preloaded = new Map(); // track id -> HTMLAudioElement

function createAudio(url) {
  const a = new Audio();
  a.preload = 'auto';
  a.volume = audio.volume;
  a.muted = audio.muted;
  wireAudio(a);
  a.src = url;
  return a;
}

function discardAudio(a) {
  a.pause();
  a.removeAttribute('src');
  a.load(); // aborts any download still in flight
}

function preloadUpcoming() {
  for (const t of state.queue) if (!preloaded.has(t.id)) preloaded.set(t.id, createAudio(t.audioUrl));
}

function releasePreload(id) {
  const a = preloaded.get(id);
  if (!a) return;
  discardAudio(a);
  preloaded.delete(id);
}

function clearPreload() {
  for (const id of [...preloaded.keys()]) releasePreload(id);
}

function startTrack(t, autoplay = true) {
  const prev = audio;
  let a = preloaded.get(t.id);
  preloaded.delete(t.id);
  if (a?.error) { discardAudio(a); a = null; }
  if (!a) a = createAudio(t.audioUrl);
  a.volume = prev.volume;
  a.muted = prev.muted;
  audio = a;
  if (prev !== a) discardAudio(prev);
  updateTime();
  if (!autoplay) { syncPlayIcon(); return; }
  // AbortError is a skip mid-load; NotSupportedError is a dead stream, which the element's error event reports.
  a.play().catch((e) => { if (e.name !== 'AbortError' && e.name !== 'NotSupportedError') toast(`Couldn\u2019t start playback: ${e.message}`); });
}

function pushNowPlaying() {
  const t = state.track;
  window.pandora.nowPlaying({ title: t?.title || '', artist: t?.artist || '', playing: !!t && !audio.paused });
}

window.pandora.onCommand((cmd) => {
  if (cmd === 'toggle') togglePlay();
  else if (cmd === 'next') skip();
  else if (cmd === 'like') rate(true);
  else if (cmd === 'tired') tiredOfSong();
});

function syncPlayIcon() {
  $('playIcon').innerHTML = audio.paused ? ICON.play : ICON.pause;
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
  pushNowPlaying();
}

/** A draggable progress/volume bar. */
function bindBar(bar, onValue) {
  const at = (e) => {
    const r = bar.getBoundingClientRect();
    onValue(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
  };
  bar.addEventListener('pointerdown', (e) => {
    bar.setPointerCapture(e.pointerId);
    at(e);
    const move = (ev) => at(ev);
    const stop = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', stop);
      bar.removeEventListener('pointercancel', stop);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', stop);
    bar.addEventListener('pointercancel', stop);
  });
}
function setVolume(p, save = true) {
  audio.volume = p;
  $('volFill').style.width = `${p * 100}%`;
  if (save) store.set('volume', p);
}
bindBar($('seekBar'), (p) => { if (audio.duration) audio.currentTime = p * audio.duration; });
bindBar($('volBar'), (p) => { audio.muted = false; setVolume(p); });
setVolume(store.get('volume', 0.8), false);
document.querySelector('.vol-icon').addEventListener('click', toggleMute);

function toggleMute() {
  audio.muted = !audio.muted;
  $('volFill').style.width = audio.muted ? '0' : `${audio.volume * 100}%`;
}

// Media keys and the OS "now playing" widget (MPRIS on Linux, SMTC on Windows).
function updateMediaSession() {
  if (!('mediaSession' in navigator) || !state.track) return;
  const t = state.track;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title, artist: t.artist, album: t.album,
    artwork: t.artUrls.slice(0, 1).map((src) => ({ src, sizes: '500x500' })),
  });
}
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('play', () => audio.play());
  navigator.mediaSession.setActionHandler('pause', () => audio.pause());
  navigator.mediaSession.setActionHandler('nexttrack', skip);
  navigator.mediaSession.setActionHandler('previoustrack', previousTrack);
  navigator.mediaSession.setActionHandler('seekto', (d) => { if (audio.duration && d.seekTime != null) audio.currentTime = d.seekTime; });
}

// A focused button would otherwise also be "clicked" by Space when the key is released.
window.addEventListener('keyup', (e) => {
  if (settings.shortcuts && e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) e.preventDefault();
});

window.addEventListener('keydown', (e) => {
  if (!settings.shortcuts || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') clearSearch(); return; }
  if (e.repeat) return;
  const handled = {
    Space: togglePlay, ArrowLeft: previousTrack, ArrowRight: skip, ArrowUp: () => rate(true), ArrowDown: () => rate(false),
    KeyM: toggleMute, Slash: () => $('searchInput').focus(),
  }[e.code];
  if (handled) { e.preventDefault(); handled(); }
});

/* ---------- tired, share ---------- */

async function tiredOfSong() {
  const t = state.track;
  if (!t) return;
  try {
    await api(window.pandora.sleepSong(t.id));
    toast('Got it. Pandora won\u2019t play this song for about a month.');
    if (state.track === t) await skip();
  } catch (e) { toast(e.message); }
}

function shareText(t, station) {
  const lines = [`\u266A ${t.title}${t.artist ? ` \u2014 ${t.artist}` : ''}`];
  if (t.album) lines.push(`Album: ${t.album}`);
  if (station?.name) lines.push(`Station: ${station.name}`);
  lines.push('Heard on Pandora');
  if (t.shareUrl) lines.push(t.shareUrl);
  return lines.join('\n');
}

$('tiredBtn').addEventListener('click', tiredOfSong);
$('barTiredBtn').addEventListener('click', tiredOfSong);
$('shareBtn').addEventListener('click', () => {
  if (!state.track) return;
  window.pandora.copyText(shareText(state.track, state.station));
  toast('Song details copied. Paste them anywhere to share.');
});

/* ---------- sleep timer ---------- */

const SLEEP_OPTIONS = [[15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [90, '1 hour 30'], ['end', 'End of this song']];
const sleep = { endsAt: 0, endOfSong: false, timer: null, tick: null };

function setSleep(choice) {
  clearTimeout(sleep.timer);
  clearInterval(sleep.tick);
  Object.assign(sleep, { endsAt: 0, endOfSong: false, timer: null, tick: null });
  if (choice === 'end') {
    sleep.endOfSong = true;
  } else if (choice > 0) {
    sleep.endsAt = Date.now() + choice * 60000;
    sleep.timer = setTimeout(() => {
      setSleep(0);
      audio.pause();
      toast('Sleep timer: paused');
    }, choice * 60000);
    sleep.tick = setInterval(renderSleep, 15000);
  }
  renderSleep();
}

function renderSleep() {
  const b = $('sleepBtn');
  const left = sleep.endsAt ? Math.max(1, Math.ceil((sleep.endsAt - Date.now()) / 60000)) : 0;
  b.textContent = sleep.endOfSong ? 'Sleep: end of song' : left ? `Sleep: ${left} min` : 'Sleep timer';
  b.classList.toggle('on', sleep.endOfSong || !!left);
}

function openSleepMenu() {
  const menu = $('sleepMenu');
  if (!menu.classList.contains('hidden')) { menu.classList.add('hidden'); return; }
  const active = sleep.endOfSong || sleep.endsAt;
  const items = [...SLEEP_OPTIONS, ...(active ? [[0, 'Turn off']] : [])].map(([val, label]) => {
    const b = el('button', { textContent: label, role: 'menuitem', className: val === 'end' && sleep.endOfSong ? 'on' : '' });
    b.addEventListener('click', () => {
      menu.classList.add('hidden');
      setSleep(val);
      toast(val === 0 ? 'Sleep timer off' : val === 'end' ? 'Pausing after this song' : `Pausing in ${label}`);
    });
    return b;
  });
  menu.replaceChildren(...items);
  menu.classList.remove('hidden');
}
$('sleepBtn').addEventListener('click', (e) => { e.stopPropagation(); openSleepMenu(); });
document.addEventListener('click', (e) => { if (!e.target.closest('.sleep-wrap')) $('sleepMenu').classList.add('hidden'); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('sleepMenu').classList.add('hidden'); });

/* ---------- low battery ---------- */

let batteryTripped = false; // pause once per discharge, not again every time the level ticks down
if (navigator.getBattery) {
  navigator.getBattery().then((b) => {
    const check = () => {
      if (b.charging) { batteryTripped = false; return; }
      const pct = Math.round(b.level * 100);
      if (!settings.batteryPause || batteryTripped || pct > settings.batteryPause || audio.paused) return;
      batteryTripped = true;
      audio.pause();
      toast(`Paused: battery at ${pct}%`);
    };
    b.addEventListener('levelchange', check);
    b.addEventListener('chargingchange', check);
    window.addEventListener('pandora:playing', check);
  }).catch(() => {});
}

/* ---------- connection drops ---------- */

let waitingForNetwork = false;
window.addEventListener('online', () => {
  const t = state.track;
  // Resume a song that failed or stalled while offline, from where it stopped.
  if (!t || !(waitingForNetwork || (!audio.paused && audio.readyState < 3))) return;
  waitingForNetwork = false;
  const at = audio.currentTime;
  preloaded.delete(t.id);
  startTrack(t);
  audio.addEventListener('loadedmetadata', () => { if (at > 0) audio.currentTime = at; }, { once: true });
  toast('Back online');
});

/* ---------- cover art ---------- */

/** Resolves true if the image at url actually loads. */
function imageLoads(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const done = (ok) => { clearTimeout(timer); img.onload = img.onerror = null; resolve(ok); };
    const timer = setTimeout(() => done(false), 8000);
    img.onload = () => done(img.naturalWidth > 0);
    img.onerror = () => done(false);
    img.src = url;
  });
}

/**
 * Makes sure a song has a cover that loads: Pandora's own art first, then (if allowed) a lookup by artist and
 * title, then the station's art. Updates whatever is showing the song once it settles.
 */
async function ensureArt(t) {
  if (!t || t.artChecked) return;
  t.artChecked = true;
  const station = state.station;
  let good = null;
  for (const url of t.artUrls || []) if (await imageLoads(url)) { good = url; break; }
  if (good) {
    if (good === t.artUrls[0]) return;
    t.artUrls = [good];
  } else {
    let found = null;
    if (settings.artLookup && t.artist && t.title) {
      try { found = await api(window.pandora.lookupArt(t.artist, t.title)); } catch {}
    }
    t.artUrls = found ? [found] : station?.artUrl ? [station.artUrl] : [];
  }
  if (t === state.track) {
    renderBar();
    tintFrom(t.artUrls);
    updateMediaSession();
    saveHistory();
  }
  renderNow();
}

/* ---------- search ---------- */

let searchTimer;
function clearSearch() {
  $('searchInput').value = '';
  $('searchClear').classList.add('hidden');
  $('searchResults').replaceChildren();
  if (state.view === 'search') showView(lastView);
}
$('searchClear').addEventListener('click', clearSearch);
$('searchInput').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  const text = e.target.value.trim();
  $('searchClear').classList.toggle('hidden', !e.target.value);
  if (text.length < 2) { if (!text) clearSearch(); return; }
  searchTimer = setTimeout(() => runSearch(text), 300);
});

async function runSearch(text) {
  try {
    const r = await api(window.pandora.search(text));
    if ($('searchInput').value.trim() !== text) return;
    const out = $('searchResults');
    out.replaceChildren();
    const groups = [['Artists', r.artists], ['Songs', r.songs], ['Genres', r.genres]];
    out.append(el('p', { className: 'muted res-note', textContent: 'Picking a result starts a new station. To add music to a station you already have, open it and choose Tune station.' }));
    for (const [label, hits] of groups) {
      if (!hits.length) continue;
      out.append(el('h3', { className: 'section-title', textContent: label }));
      for (const h of hits.slice(0, 8)) {
        const row = el('button', { className: 'result' },
          el('div', {}, el('div', { className: 'r-title', textContent: h.title }), el('div', { className: 'r-sub', textContent: h.subtitle })),
          el('span', { className: 'r-add', textContent: 'Start new station' }));
        row.addEventListener('click', () => createStation(h));
        out.append(row);
      }
    }
    if (!out.childNodes.length) out.append(el('div', { className: 'empty', textContent: `No matches for “${text}”` }));
    for (const v of VIEWS) $(`view-${v}`).classList.toggle('hidden', v !== 'search');
    state.view = 'search';
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
  } catch (e) { toast(e.message); }
}

async function createStation(hit) {
  try {
    const before = new Set(state.stations.map((s) => s.token));
    await api(window.pandora.createStation(hit.token));
    await loadStations();
    clearSearch();
    const fresh = state.stations.filter((s) => !before.has(s.token));
    // Pandora hands back an existing station for an artist you already have, so there may be nothing new.
    const made = fresh[0] || state.stations.find((s) => s.name.toLowerCase().includes(hit.title.toLowerCase()));
    toast(`Created ${hit.title}`);
    if (made) playStation(made); else showView('home');
  } catch (e) { toast(e.message); }
}

/* ---------- tune station ---------- */

const canTune = (s) => !!s && !s.isQuickMix && !s.isThumbprint;
let tuneFrom = 'home';
let tuneSearchTimer;

const SEED_SECTIONS = [
  ['artist', 'tuneArtists', 'countArtists', 'No artists yet. Search above to add one.'],
  ['song', 'tuneSongs', 'countSongs', 'No songs yet. Search above to add one.'],
  ['genre', 'tuneGenres', 'countGenres', ''],
];
const tuneCache = {}; // station token -> last detail, so reopening a station shows something immediately
const tuneSeen = {}; // station token -> seed ids already shown, so only genuinely new ones get highlighted
let tuneSig = '';
let tuneQueueTimer;

function openTune(s) {
  state.tuning = s;
  if (state.view !== 'tune') tuneFrom = state.view === 'search' ? lastView : state.view;
  showView('tune');
  $('tuneArt').replaceChildren(art(s.artUrl));
  $('tuneName').value = s.name;
  $('tuneSave').classList.add('hidden');
  $('tuneSearch').value = '';
  $('tuneResults').replaceChildren();
  state.tuneDetail = tuneCache[s.token] || null;
  tuneSig = '';
  if (state.tuneDetail) renderTune();
  else for (const id of ['tuneArtists', 'tuneSongs', 'tuneUp', 'tuneDown']) $(id).replaceChildren(el('div', { className: 'none', textContent: 'Loading\u2026' }));
  refreshTune();
}

const sameSeed = (a, b) => {
  const x = a.name.toLowerCase();
  const y = b.name.toLowerCase();
  return a.kind === b.kind && (x === y || x.includes(y) || y.includes(x));
};

const tuneNone = (text) => el('div', { className: 'none', textContent: text });

function seedRow(x) {
  const sub = x.kind === 'song' ? x.subtitle : '';
  const row = trackRow({ title: x.name, artist: sub, album: '', artUrls: x.artUrl ? [x.artUrl] : [] },
    x.pending || x.placeholder ? { badge: x.pending ? 'Adding\u2026' : 'Added' } : { onRemove: () => dropFromTune('seeds', x, () => window.pandora.removeSeed(x.id), `Removed ${x.name}`), removeTitle: 'Remove from station' });
  if (x.pending) row.classList.add('pending');
  if (x.fresh) row.classList.add('fresh');
  return row;
}

function renderTune() {
  const d = state.tuneDetail;
  if (!d) return;
  for (const [kind, listId, countId, empty] of SEED_SECTIONS) {
    const seeds = d.seeds.filter((x) => x.kind === kind);
    if (kind === 'genre') $('tuneGenresWrap').classList.toggle('hidden', !seeds.length);
    $(countId).textContent = seeds.length || '';
    $(listId).replaceChildren(...(seeds.length ? seeds.map(seedRow) : [tuneNone(empty)]));
  }
  const unrate = (list, f) => async () => {
    const r = await window.pandora.unrate(f.id);
    if (r.ok) {
      delete (list === 'up' ? ratings.loved : ratings.banned)[ratingKey(f)];
      saveRatings();
      renderBar();
      renderNow();
    }
    return r;
  };
  const thumbRows = (list, items, label) => items.map((f) => trackRow(f,
    { onRemove: () => dropFromTune(list, f, unrate(list, f), 'Rating removed'), removeTitle: label }));
  const up = thumbRows('up', d.up, 'Remove thumbs up');
  const down = thumbRows('down', d.down, 'Remove thumbs down');
  $('tuneUp').replaceChildren(...(up.length ? up : [tuneNone('Songs you thumb up will show here.')]));
  $('tuneDown').replaceChildren(...(down.length ? down : [tuneNone('Songs you thumb down will show here.')]));
}

/** Fetches the station's detail quietly and only redraws if something actually changed. */
async function refreshTune(keepPlaceholders = false) {
  const s = state.tuning;
  if (!s) return;
  try {
    const d = await api(window.pandora.stationDetail(s.token));
    mergeFeedback(d.up, d.down);
    if (state.tuning !== s) return;
    const sig = JSON.stringify([d.seeds, d.up, d.down]);
    // Rows we added ourselves stay until Pandora's own copy shows up (placeholders only for the first sync).
    const mine = (state.tuneDetail?.seeds || []).filter((p) => p.pending || p.placeholder);
    const pending = mine.filter((p) => (p.pending || keepPlaceholders) && !d.seeds.some((x) => sameSeed(p, x)));
    if (sig === tuneSig && !mine.length) return;
    tuneSig = sig;
    const seen = tuneSeen[s.token];
    for (const x of d.seeds) x.fresh = !!seen && !seen.has(x.id);
    tuneSeen[s.token] = new Set(d.seeds.map((x) => x.id));
    d.seeds.push(...pending);
    state.tuneDetail = tuneCache[s.token] = d;
    renderTune();
  } catch (e) { toast(e.message); }
}

/** After a change, rebuild the upcoming songs (once, however many changes came in) so it takes effect. */
function syncQueue(s) {
  clearTimeout(tuneQueueTimer);
  tuneQueueTimer = setTimeout(() => {
    if (state.station?.token !== s.token) return;
    state.queue = [];
    clearPreload();
    fillQueue().then(renderNow).catch(() => {});
  }, 700);
}

/** Removes a row immediately, then tells Pandora; puts the row back if Pandora refuses. */
async function dropFromTune(list, item, call, message) {
  const s = state.tuning;
  const d = state.tuneDetail;
  const at = d[list].indexOf(item);
  if (at < 0) return;
  d[list].splice(at, 1);
  renderTune();
  try {
    await api(call());
    toast(message);
    syncQueue(s);
    refreshTune();
  } catch (e) {
    if (state.tuneDetail === d) { d[list].splice(Math.min(at, d[list].length), 0, item); renderTune(); }
    toast(e.message);
  }
}

/** Adds a search result to the station: it shows up straight away as "Adding...", then is replaced by the real seed. */
async function addToTune(hit) {
  const s = state.tuning;
  const d = state.tuneDetail || (state.tuneDetail = tuneCache[s.token] = { seeds: [], up: [], down: [] });
  const pending = { id: `pending:${hit.token}`, kind: hit.kind, name: hit.title, subtitle: hit.kind === 'song' ? hit.subtitle : '', artUrl: null, pending: true };
  d.seeds.push(pending);
  $('tuneSearch').value = '';
  $('tuneResults').replaceChildren();
  renderTune();
  try {
    await api(window.pandora.addSeed(s.token, hit.token));
    pending.pending = false;
    pending.placeholder = true; // Pandora accepted it; keep the row until its own copy of the seed arrives
    renderTune();
    toast(`Added ${hit.title}`);
    syncQueue(s);
    await refreshTune(true);
    setTimeout(() => refreshTune(), 1500); // drops the placeholder if Pandora listed the seed under another name
  } catch (e) {
    const cur = state.tuneDetail;
    if (cur) { cur.seeds = cur.seeds.filter((x) => x !== pending); renderTune(); }
    toast(e.message);
  }
}

$('tuneBtn').addEventListener('click', () => openTune(state.station));
$('tuneDelete').addEventListener('click', async () => {
  if (await removeStation(state.tuning)) showView('home');
});
$('tuneBack').addEventListener('click', () => showView(tuneFrom));

$('tuneName').addEventListener('input', () => {
  $('tuneSave').classList.toggle('hidden', $('tuneName').value.trim() === state.tuning.name || !$('tuneName').value.trim());
});
$('tuneName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('tuneSave').click(); });
$('tuneSave').addEventListener('click', async () => {
  const s = state.tuning;
  const name = $('tuneName').value.trim();
  try {
    await api(window.pandora.renameStation(s.token, name));
    s.name = name;
    if (state.station?.token === s.token) state.station.name = name;
    $('tuneSave').classList.add('hidden');
    renderStations();
    renderNow();
    toast('Station renamed');
  } catch (e) { toast(e.message); }
});

$('tuneSearch').addEventListener('input', (e) => {
  clearTimeout(tuneSearchTimer);
  const text = e.target.value.trim();
  if (text.length < 2) { $('tuneResults').replaceChildren(); return; }
  tuneSearchTimer = setTimeout(async () => {
    try {
      const r = await api(window.pandora.search(text));
      if ($('tuneSearch').value.trim() !== text) return;
      const out = [];
      for (const [label, hits] of [['Artists', r.artists.slice(0, 4)], ['Songs', r.songs.slice(0, 4)], ['Genres', r.genres.slice(0, 2)]]) {
        if (!hits.length) continue;
        out.push(el('div', { className: 'res-label', textContent: label }));
        for (const h of hits) {
          const row = el('button', { className: 'result' },
            el('div', {}, el('div', { className: 'r-title', textContent: h.title }), el('div', { className: 'r-sub', textContent: h.subtitle })),
            el('span', { className: 'r-add', textContent: 'Add to station' }));
          row.addEventListener('click', () => addToTune(h));
          out.push(row);
        }
      }
      $('tuneResults').replaceChildren(...(out.length ? out : [tuneNone('No matches')]));
    } catch (err) { toast(err.message); }
  }, 300);
});

/* ---------- settings page ---------- */

function renderSettings() {
  const body = $('settingsBody');
  body.replaceChildren();
  const rerender = () => { applySettings(); renderSettings(); renderStations(); tintFrom(state.track?.artUrls); };

  for (const group of SCHEMA) {
    const card = el('div', { className: 'set-card' });
    for (const row of group.rows) {
      if (row.type === 'update') {
        card.append(updateRow());
        continue;
      }
      if (row.type === 'keys') {
        const keys = el('div', { className: 'keys' });
        for (const [k, d] of row.keys) keys.append(el('kbd', { textContent: k }), el('span', { textContent: d }));
        card.append(keys);
        continue;
      }
      const label = el('div', {}, el('div', { className: 'set-label', textContent: row.label }));
      if (row.desc) label.append(el('div', { className: 'set-desc', textContent: row.desc }));
      let control;
      if (row.type === 'toggle') {
        control = el('button', { className: 'switch' + (settings[row.key] ? ' on' : ''), role: 'switch', ariaChecked: String(!!settings[row.key]), ariaLabel: row.label });
        control.addEventListener('click', () => { settings[row.key] = !settings[row.key]; rerender(); });
      } else if (row.type === 'seg') {
        control = el('div', { className: 'seg' });
        for (const [val, text] of row.options) {
          const b = el('button', { className: settings[row.key] === val ? 'on' : '', textContent: text });
          b.addEventListener('click', () => { settings[row.key] = val; rerender(); });
          control.append(b);
        }
      } else {
        control = el('div', { className: 'swatches' });
        for (const c of row.options) {
          const b = el('button', { className: 'swatch' + (settings[row.key] === c ? ' on' : ''), title: c });
          b.style.background = c;
          b.addEventListener('click', () => { settings[row.key] = c; rerender(); if (!settings.tint) tintFrom(); });
          control.append(b);
        }
      }
      card.append(el('div', { className: 'set-row' }, label, control));
    }
    body.append(el('div', { className: 'set-group' }, el('h3', { textContent: group.title }), card));
  }

  const action = (label, desc, btnText, fn, danger) => {
    const b = el('button', { className: 'set-btn' + (danger ? ' danger' : ''), textContent: btnText });
    b.addEventListener('click', fn);
    return el('div', { className: 'set-row' },
      el('div', {}, el('div', { className: 'set-label', textContent: label }), el('div', { className: 'set-desc', textContent: desc })), b);
  };
  body.append(el('div', { className: 'set-group' }, el('h3', { textContent: 'Library & account' }),
    el('div', { className: 'set-card' },
      action('Unpin all stations', `${state.pinned.length} pinned`, 'Unpin all', () => {
        state.pinned = []; store.set('pinned', []); renderStations(); renderSettings(); toast('Unpinned');
      }),
      action('Clear listening history', 'Removes the saved history for every station.', 'Clear', () => {
        for (const s of state.stations) store.set(historyKey(s), []);
        state.history = []; renderNow(); toast('History cleared');
      }),
      action('Reset settings', 'Restore every option above to its default.', 'Reset', () => {
        Object.assign(settings, DEFAULTS); applySettings(); renderSettings(); renderStations(); tintFrom(state.track?.artUrls);
      }),
      action('Log out', 'Forget your saved login on this computer.', 'Log out', logout, true))));
}

let updateInfo = { state: 'idle' };

function updateText(u) {
  switch (u.state) {
    case 'checking': return 'Checking for updates\u2026';
    case 'downloading': return `Downloading ${u.latest || 'update'}${u.percent ? ` (${u.percent}%)` : ''}\u2026`;
    case 'ready': return `Version ${u.latest} is ready to install.`;
    case 'current': return 'You\u2019re on the latest version.';
    case 'error': return `Update check failed: ${u.message || 'unknown error'}`;
    case 'dev': return 'Updates only work in the installed app.';
    default: return 'Not checked yet.';
  }
}

function updateRow() {
  const label = el('div', {}, el('div', { className: 'set-label', textContent: `Pandora ${updateInfo.version || ''}`.trim() }),
    el('div', { className: 'set-desc', id: 'updateText', textContent: updateText(updateInfo) }));
  const ready = updateInfo.state === 'ready';
  const b = el('button', { className: 'set-btn', textContent: ready ? 'Restart & install' : 'Check now', disabled: ['checking', 'downloading'].includes(updateInfo.state) });
  b.addEventListener('click', () => (ready ? window.pandora.installUpdate() : window.pandora.checkUpdates()));
  return el('div', { className: 'set-row' }, label, b);
}

window.pandora.onUpdate((u) => {
  const was = updateInfo.state;
  updateInfo = u;
  if (state.view === 'settings') renderSettings();
  if (u.state === 'ready' && was !== 'ready') toast(`Update ${u.latest} downloaded. Restart from Settings to install.`);
});
window.pandora.updateStatus().then((u) => { updateInfo = u; if (state.view === 'settings') renderSettings(); });

async function logout() {
  stopPlayback();
  ratings.loved = {};
  ratings.banned = {};
  saveRatings();
  Object.assign(library, { up: [], down: [], loaded: false });
  await window.pandora.logout();
  $('app').classList.add('hidden');
  $('login').classList.remove('hidden');
}

/* ---------- resizable sidebar ---------- */

const SIDE_MIN = 200;
const SIDE_MAX = 480;
const SIDE_DEFAULT = 280;

function setSideWidth(px, save = true) {
  const w = Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(px)));
  document.documentElement.style.setProperty('--side-w', `${w}px`);
  if (save) store.set('sideWidth', w);
}

(() => {
  setSideWidth(store.get('sideWidth', SIDE_DEFAULT), false);
  const handle = $('sideResizer');
  handle.addEventListener('pointerdown', (e) => {
    handle.setPointerCapture(e.pointerId);
    handle.classList.add('dragging');
    document.body.classList.add('resizing');
    const move = (ev) => setSideWidth(ev.clientX - 8 - 4, false);
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.classList.remove('dragging');
      document.body.classList.remove('resizing');
      setSideWidth(parseInt(getComputedStyle(document.documentElement).getPropertyValue('--side-w'), 10));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up, { once: true });
  });
  handle.addEventListener('dblclick', () => setSideWidth(SIDE_DEFAULT));
})();

/* ---------- auth ---------- */

async function enterApp() {
  $('login').classList.add('hidden');
  $('app').classList.remove('hidden');
  $('greeting').textContent = greeting();
  try {
    await loadStations();
  } catch (e) {
    toast(`Couldn\u2019t load your stations: ${e.message}`);
  }
  renderBar();
  renderNow();
  renderSettings();
  syncLibrary().catch(() => {});
  const last = settings.resume && state.stations.find((s) => s.token === store.get('lastStation', null));
  if (last) playStation(last);
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  $('loginError').textContent = '';
  try {
    await api(window.pandora.login($('email').value.trim(), $('password').value));
    $('password').value = '';
    await enterApp();
  } catch (err) {
    $('loginError').textContent = err.message || 'Login failed';
  } finally { btn.disabled = false; }
});

(async () => {
  applySettings();
  syncPlayIcon();
  const r = await window.pandora.savedLogin();
  if (r.ok && r.data) return enterApp();
  $('login').classList.remove('hidden');
  // Saved credentials that no longer work (or no connection) shouldn't just silently drop you at the login form.
  if (!r.ok) $('loginError').textContent = r.error || '';
})();
