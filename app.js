'use strict';
/* Sim Golf League (same app as McClurg Golf Sim)
   One shared state file (golfers, leagues, matches, settings) stored by /api/state.
   Anyone can create matches and leagues and enter scores. The admin password unlocks
   golfers, handicaps, settings, reopening finished matches and deleting things.
   The server enforces the same rules (api/_rules.js). */

// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = p => p + Math.random().toString(36).slice(2, 9);
const r2 = x => Math.round(x * 100) / 100;
const fmt = (x, d = 2) => x == null || isNaN(x) ? '—' : String(Number(Number(x).toFixed(d)));
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoOf(new Date());
const dateOf = iso => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (iso, n) => { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const dateLabel = (iso, wd) => iso ? dateOf(iso).toLocaleDateString(undefined, wd ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: dateOf(iso).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }) : '';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const ICONS = {
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4l12 4-12 4"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  shuffle: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-7.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

// ---------- rules ----------
const FORMATS = {
  alt: { name: 'Alternate shot', entry: 'team', sizes: [2], blurb: 'Partners take turns hitting one ball' },
  scramble: { name: 'Scramble', entry: 'team', sizes: [2, 3, 4], blurb: 'Everyone hits, the team plays the best shot' },
  bestball: { name: 'Best ball', entry: 'player', sizes: [2, 3, 4], blurb: 'Everyone plays their own ball, the team counts the best net' },
  stroke: { name: 'Stroke play', entry: 'team', sizes: [1], blurb: 'Every golfer plays for themselves' },
};
const DEFAULT_SETTINGS = {
  title: 'Sim Golf League',
  holes: 9,
  hcpMode: 'net',          // net | gross
  rounding: 'exact',       // exact | round
  altRule: '6040',         // 6040 | 50
  scramble: { 2: [35, 15], 3: [30, 20, 10], 4: [25, 20, 15, 10] },
  bestball: 85,
  stroke: 95,
};
const SEED = {
  rev: 0,
  state: {
    settings: DEFAULT_SETTINGS,
    golfers: [
      ['Ben Ambos', 15], ['Mason McClurg', 9], ['Miles McClurg', 14.5], ['Eli Hadden', 8], ['Cole Barhorst', 22],
      ['Cade Beam', 9.5], ['Seth Clayton', 13], ['Cade Gingerich', 17], ['Owen', 7],
    ].map(([name, hcp], i) => ({ id: 'g' + (i + 1), name, hcp, active: true, manual: [] })),
    leagues: [],
    matches: [],
  },
};
const rulesFrom = s => ({ hcpMode: s.hcpMode, rounding: s.rounding, altRule: s.altRule, scramble: clone(s.scramble), bestball: s.bestball, stroke: s.stroke });

// ---------- state ----------
let S = clone(SEED.state), REV = 0;
let PASS = null; try { PASS = localStorage.getItem('mgs.pass'); } catch (e) { }
const isAdmin = () => !!PASS;
const ui = { draft: null, editGolfer: null, lastSync: null, syncing: false, error: null };

const G = id => S.golfers.find(x => x.id === id);
const gname = id => G(id)?.name ?? 'Removed golfer';
const activeGolfers = () => S.golfers.filter(x => x.active !== false && !x.deleted).sort((a, b) => a.name.localeCompare(b.name));
const holeF = holes => holes === 18 ? 1 : 0.5;

// ---------- handicap math ----------
function hcpOf(m, gid) { const v = m.done && m.hcps && m.hcps[gid] != null ? m.hcps[gid] : G(gid)?.hcp; return Number(v) || 0; }
const rnd = (m, x) => m.rules.rounding === 'round' ? Math.round(x) : r2(x);
function scramblePct(R, n) {
  if (n === 1) return [100];
  if (R.scramble[n]) return R.scramble[n];
  const base = R.scramble[4] || [25, 20, 15, 10];
  return Array.from({ length: n }, (_, i) => base[i] ?? 0);
}
function teamCalc(m, t) {
  const R = m.rules, net = R.hcpMode === 'net', pre = m.holes === 9 ? '9-hole: ' : '';
  const ids = t.players.map(p => p.gid);
  const ph = ids.map(id => hcpOf(m, id) * holeF(m.holes));
  if (m.format === 'bestball') {
    const rows = t.players.map((p, i) => {
      const h = net ? rnd(m, ph[i] * R.bestball / 100) : 0;
      return { gid: p.gid, gross: p.gross, hcp: h, net: p.gross == null ? null : r2(p.gross - h) };
    });
    const complete = rows.length > 0 && rows.every(r => r.net != null);
    const best = complete ? rows.reduce((a, b) => b.net < a.net ? b : a) : null;
    return { rows, complete, gross: best ? best.gross : null, hcp: best ? best.hcp : null, net: best ? best.net : null, best: best?.gid,
      math: net ? `${pre}${R.bestball}% of each golfer's handicap, best net counts` : 'Gross scores, best score counts' };
  }
  let h = 0, math = 'Gross scores, no handicap';
  if (net && m.done && t.hcpLocked != null) {
    // Weeks finished in the old app keep the team handicap they were scored with
    h = t.hcpLocked; math = `Team handicap when this week was scored = ${fmt(h)}`;
  } else if (net && ph.length) {
    const s = [...ph].sort((a, b) => a - b);
    if (m.format === 'alt') {
      if (s.length === 2 && R.altRule === '6040') { h = .6 * s[0] + .4 * s[1]; math = `60% × ${fmt(s[0])} + 40% × ${fmt(s[1])}`; }
      else { h = s.reduce((a, b) => a + b, 0) / s.length; math = s.length === 2 ? `50% × (${fmt(s[0])} + ${fmt(s[1])})` : `average of ${s.map(x => fmt(x)).join(', ')}`; }
    } else if (m.format === 'scramble') {
      // Short-handed teams (made with the rotation rule) count as full size: one golfer
      // hits twice each shot, taking turns, so the extra slot is the team's average handicap.
      const full = m.shortRule === 'rotate' ? Math.max(s.length, ...m.teams.map(x => x.players.length)) : s.length;
      const avg = s.reduce((a, b) => a + b, 0) / s.length;
      const padded = [...s, ...Array(full - s.length).fill(avg)].sort((a, b) => a - b);
      const pc = scramblePct(R, padded.length);
      h = padded.reduce((a, x, i) => a + x * (pc[i] || 0) / 100, 0);
      math = padded.map((x, i) => `${pc[i] || 0}% × ${fmt(x)}`).join(' + ') + (full > s.length ? ` (extra shot counted at the team average, ${fmt(avg)})` : '');
    } else {
      h = s[0] * R.stroke / 100; math = `${R.stroke}% × ${fmt(s[0])}`;
    }
    h = rnd(m, h);
    math = `${pre}${math} = ${fmt(h)}`;
  }
  return { complete: t.gross != null, gross: t.gross, hcp: h, net: t.gross == null ? null : r2(t.gross - h), math };
}
function results(m) {
  const calc = m.teams.map((t, i) => ({ i, t, ...teamCalc(m, t) }));
  if (!calc.length || !calc.every(c => c.complete)) return { calc, ranked: null };
  const ranked = [...calc].sort((a, b) => a.net - b.net);
  ranked.forEach(c => { c.place = ranked.findIndex(x => x.net === c.net) + 1; c.bonus = 0; c.final = c.net; });
  return { calc, ranked };
}
const teamLabel = (m, i) => m.format === 'stroke' ? gname(m.teams[i].players[0]?.gid) : 'Team ' + LETTERS[i];
const teamNames = (m, t) => t.players.map(p => esc(gname(p.gid))).join(' & ');
function finished(m) { return results(m).ranked; }

// Every finished round, per golfer
function allRounds() {
  const out = [];
  for (const m of S.matches) {
    if (!m.done) continue;
    const { ranked } = results(m);
    if (!ranked) continue;
    for (const c of ranked) for (const p of c.t.players) {
      const own = m.format === 'bestball' ? c.rows.find(r => r.gid === p.gid) : null;
      out.push({ gid: p.gid, m, team: c.i, gross: own ? own.gross : c.gross, net: c.net, final: c.final, bonus: c.bonus, place: c.place, of: ranked.length, holes: m.holes, date: m.date });
    }
  }
  return out;
}
function rank(rows, key) {
  rows.sort((a, b) => a[key] - b[key] || b.n - a.n);
  rows.forEach((r, i) => { r.rank = i && rows[i - 1][key] === r[key] ? rows[i - 1].rank : i + 1; });
  return rows;
}
function standings(l) {
  const rec = {};
  for (const r of allRounds()) if (r.m.leagueId === l.id) (rec[r.gid] ??= []).push(r);
  const rows = Object.entries(rec).map(([gid, rs]) => {
    const n = rs.length, avg = k => rs.reduce((a, r) => a + r[k], 0) / n;
    return { gid, n, ag: avg('gross'), an: avg('net'), tb: rs.reduce((a, r) => a + r.bonus, 0), score: r2(avg('final')), member: l.golferIds.includes(gid) };
  });
  return { members: rank(rows.filter(r => r.member), 'score'), subs: rank(rows.filter(r => !r.member), 'score') };
}

// ---------- teams & schedules ----------
function teamSizes(n, size) {
  if (size <= 1) return Array(n).fill(1);
  const k = Math.max(1, Math.floor(n / size)), base = Math.floor(n / k), extra = n % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}
function chunk(ids, sizes) { const out = []; let at = 0; for (const s of sizes) { out.push(ids.slice(at, at + s)); at += s; } return out; }
function balanced(ids, size) {
  const sizes = teamSizes(ids.length, size), teams = sizes.map(() => []);
  const sorted = [...ids].sort((a, b) => (G(a)?.hcp ?? 0) - (G(b)?.hcp ?? 0));
  let dir = 1, t = 0;
  for (const id of sorted) {
    let guard = 0;
    while (teams[t].length >= sizes[t] && guard++ < 50) { t += dir; if (t >= teams.length) { t = teams.length - 1; dir = -1; } if (t < 0) { t = 0; dir = 1; } }
    teams[t].push(id);
    t += dir; if (t >= teams.length) { t = teams.length - 1; dir = -1; } else if (t < 0) { t = 0; dir = 1; }
  }
  return teams;
}
function rotation(ids, size, weeks) {
  const sizes = teamSizes(ids.length, size);
  if (size <= 1) return Array.from({ length: weeks }, () => ids.map(id => [id]));
  if (size === 2 && ids.length % 2 === 0) {           // circle method: every pair exactly once per cycle
    const p = shuffle(ids), fixed = p[0], rot = p.slice(1), n = p.length;
    return Array.from({ length: weeks }, (_, w) => {
      const k = w % (n - 1), r = rot.slice(k).concat(rot.slice(0, k));
      const pairs = [[fixed, r[0]]];
      for (let i = 1; i < n / 2; i++) pairs.push([r[i], r[n - 1 - i]]);
      return pairs;
    });
  }
  const seen = {}, key = (a, b) => a < b ? a + '|' + b : b + '|' + a, out = [];
  for (let w = 0; w < weeks; w++) {                    // greedy: fewest repeat partners
    let best = null, bestCost = Infinity;
    for (let tries = 0; tries < 400; tries++) {
      const teams = chunk(shuffle(ids), sizes);
      let cost = 0;
      for (const t of teams) for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) cost += (seen[key(t[i], t[j])] || 0) ** 2;
      if (cost < bestCost) { bestCost = cost; best = teams; if (!cost) break; }
    }
    for (const t of best) for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) seen[key(t[i], t[j])] = (seen[key(t[i], t[j])] || 0) + 1;
    out.push(best);
  }
  return out;
}
const makeMatchTeams = groups => groups.map(ids => ({ id: uid('t'), players: ids.map(gid => ({ gid, gross: null })), gross: null }));

const GSPRO_RELEVANT = 'ActivePlayer:|Selected Course:|Hole out|Gimmie distance|AllPlayersHoledOut|Round Is Complete|End Round Button Click|Updating teammate score|Skipping hole|counted on wrong hole';
// ---------- sync ----------
const API = 'api/state';
// Converts the league saved by the old app (api/league) into this app's format.
// Every golfer, sub, week, gross score and locked team handicap is kept.
function fromOldLeague(o) {
  const st = clone(SEED.state);
  st.settings = { ...clone(DEFAULT_SETTINGS), title: o.name || 'Sim Golf League', holes: o.holes || 9, altRule: o.fmt === '50' ? '50' : '6040' };
  st.golfers = [...(o.players || []), ...(o.subs || [])].map(p => ({ id: p.id, name: p.name, hcp: Number(p.hcp) || 0, active: true, manual: [] }));
  const rules = rulesFrom(st.settings), bonus = [], start = o.start || today();
  const lg = { id: 'league1', name: o.name || 'Sim Golf League', start, weeks: (o.weeks || []).length, format: 'alt', size: 2, holes: o.holes || 9,
    golferIds: (o.players || []).map(p => p.id), pairing: 'rotate', rules, bonus, created: Date.now() };
  st.leagues = [lg];
  st.matches = (o.weeks || []).map(w => ({
    id: 'league1-w' + w.n, leagueId: lg.id, week: w.n, name: 'Week ' + w.n, date: addDays(start, 7 * (w.n - 1)), format: 'alt', holes: lg.holes,
    rules: clone(rules), bonus: [...bonus], done: !!w.done,
    teams: w.teams.map((t, i) => {
      const team = { id: `league1-w${w.n}-t${i}`, gross: t.gross ?? null,
        players: t.slots.map((slot, k) => { const sub = t.fill && t.fill[k]; return sub ? { gid: sub, for: slot, gross: null } : { gid: slot, gross: null }; }) };
      if (w.done && t.hcp != null) team.hcpLocked = t.hcp;
      return team;
    }),
    ...(w.done ? { hcps: Object.fromEntries(w.teams.flatMap((t, i) => t.slots.map((s, k) => (t.fill && t.fill[k]) || s)).map(id => [id, Number([...(o.players || []), ...(o.subs || [])].find(p => p.id === id)?.hcp) || 0])) } : {}),
  }));
  return st;
}
function cacheState() { try { localStorage.setItem('mgs.cache', JSON.stringify({ rev: REV, state: S })); } catch (e) { } }
function normalize(st) {
  st.settings = { ...clone(DEFAULT_SETTINGS), ...(st.settings || {}) };
  st.golfers ||= []; st.leagues ||= []; st.matches ||= [];
  st.golfers.forEach(x => { x.manual ||= []; if (x.active == null) x.active = true; });
  return st;
}
async function load() {
  try {
    const r = await fetch(API + '?t=' + Date.now(), { cache: 'no-store' });
    if (r.status === 404) {
      // Nothing saved by this app yet: bring over the league from the old app
      let old = null;
      try { const o = await fetch('api/league?t=' + Date.now(), { cache: 'no-store' }); if (o.ok) old = await o.json(); } catch (x) { }
      S = normalize(old && Array.isArray(old.players) ? fromOldLeague(old) : clone(SEED.state)); REV = 0;
    }
    else if (r.ok) { const j = await r.json(); S = normalize(j.state); REV = j.rev; }
    else throw new Error('HTTP ' + r.status);
    ui.lastSync = new Date(); ui.error = null; cacheState(); return true;
  } catch (e) {
    try { const c = JSON.parse(localStorage.getItem('mgs.cache')); if (c && REV === 0 && !ui.lastSync) { S = normalize(c.state); REV = c.rev; } } catch (x) { }
    ui.error = 'offline'; return false;
  }
}
/* Apply a change. It shows right away, then saves. If someone else saved first,
   the change is replayed on top of their version. */
// Saves run one at a time so quick score entries don't trip over each other.
let queue = Promise.resolve();
function commit(mutate, okMsg) { const run = queue.then(() => commitNow(mutate, okMsg)); queue = run.catch(() => { }); return run; }
// Placement bonus was removed. Admin saves erase what's left of it from the data.
function eraseBonus(st) { delete st.settings.bonus; st.leagues.forEach(l => { delete l.bonus; }); st.matches.forEach(m => { delete m.bonus; }); }
async function commitNow(mutateFn, okMsg) {
  const mutate = st => { mutateFn(st); if (PASS) eraseBonus(st); };
  const before = clone(S), beforeRev = REV;
  const draft = clone(S); mutate(draft); S = draft; render();
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (PASS) headers['x-admin-pass'] = PASS;
      const r = await fetch(API, { method: 'PUT', headers, body: JSON.stringify({ rev: REV, state: S }) });
      if (r.ok) { const j = await r.json(); REV = j.rev; ui.lastSync = new Date(); cacheState(); if (okMsg) toast(okMsg); render(); return true; }
      if (r.status === 409) { const j = await r.json(); const fresh = normalize(j.state); REV = j.rev; mutate(fresh); S = fresh; continue; }
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { setPass(null); toast('Admin password expired. Unlock again in Settings'); }
      else toast(j.error || 'Could not save');
      break;
    } catch (e) { toast('Could not save. Check your connection'); break; }
  }
  S = before; REV = beforeRev; render(); return false;
}
function setPass(p) { PASS = p; try { p ? localStorage.setItem('mgs.pass', p) : localStorage.removeItem('mgs.pass'); } catch (e) { } document.body.classList.toggle('admin', !!p); }
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2800); }

// Pick up other people's changes: when the app comes back into view and every 20 s while open.
async function poll() {
  if (document.visibilityState !== 'visible' || ui.syncing) return;
  const a = document.activeElement;
  if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
  ui.syncing = true; const rev = REV; await load(); ui.syncing = false;
  if (REV !== rev) render();
}
document.addEventListener('visibilitychange', poll);
setInterval(poll, 20000);
// While a GSPro-linked match is open, check for new holes every 6 seconds
setInterval(() => { const r = route(), lk = S.settings.gspro; if (r.path === 'match' && lk && lk.matchId === r.id) poll(); }, 6000);

// ---------- routing ----------
const NAV = [['#/', 'Home', 'home'], ['#/matches', 'Matches', 'flag'], ['#/leagues', 'Leagues', 'trophy'], ['#/golfers', 'Golfers', 'users'], ['#/settings', 'Settings', 'sliders']];
function route() { const h = location.hash || '#/'; const [path, ...rest] = h.slice(2).split('/'); return { path: path || '', id: rest[0] }; }
function render() {
  const { path, id } = route();
  document.title = (S.settings.title || 'Sim Golf League');
  $('#brandname').textContent = S.settings.title || 'Sim Golf League';
  const section = { '': '#/', match: '#/matches', matches: '#/matches', 'new-match': '#/matches', league: '#/leagues', leagues: '#/leagues', 'new-league': '#/leagues', golfer: '#/golfers', golfers: '#/golfers', settings: '#/settings' }[path] || '#/';
  $('#tabs').innerHTML = NAV.map(([h, l, i]) => `<a href="${h}" ${h === section ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></a>`).join('');
  const view = { '': home, matches, match: matchView, 'new-match': newMatch, leagues, league: leagueView, 'new-league': newLeague, golfers, golfer: golferView, settings }[path] || home;
  const y = window.scrollY;
  $('#app').innerHTML = view(id);
  window.scrollTo(0, y);
}
let lastPath = null;
window.addEventListener('hashchange', () => {
  const p = route().path; if (p !== lastPath) { ui.draft = null; ui.editGolfer = null; ui.hcpAsk = null; }
  lastPath = p; render(); window.scrollTo(0, 0); $('#app').focus({ preventScroll: true });
});

// ---------- shared bits ----------
const back = (href, label) => `<a class="back" href="${href}">${icon('left')}${esc(label)}</a>`;
const formatLine = m => [FORMATS[m.format]?.name, `${m.holes} holes`, m.rules.hcpMode === 'net' ? 'Net' : 'Gross'].join(' · ');
function matchTitle(m) { const l = m.leagueId && S.leagues.find(x => x.id === m.leagueId); return l ? `${l.name} · Week ${m.week}` : (m.name || 'Match'); }
function winnerLine(m) {
  const rk = finished(m); if (!rk) return '';
  const w = rk.filter(c => c.place === 1);
  return w.map(c => m.format === 'stroke' ? gname(c.t.players[0].gid) : c.t.players.map(p => gname(p.gid).split(' ')[0]).join(' & ')).join(', ');
}
function matchRow(m) {
  const st = m.done ? `<span class="tag ok">Final</span>` : (m.teams.some(t => t.gross != null || t.players.some(p => p.gross != null)) ? '<span class="tag">In progress</span>' : '<span class="tag">Not started</span>');
  const w = m.done ? `Won by ${esc(winnerLine(m))}` : `${m.teams.reduce((a, t) => a + t.players.length, 0)} golfers · ${esc(FORMATS[m.format].name)}`;
  return `<a href="#/match/${m.id}"><div class="grow"><div class="title">${esc(matchTitle(m))}</div><div class="small sub">${esc(dateLabel(m.date, true))} · ${w}</div></div>${st}${icon('right', 'chev')}</a>`;
}
const sortedMatches = () => [...S.matches].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.week || 0) - (a.week || 0));

// ---------- home ----------
function home() {
  const open = sortedMatches().filter(m => !m.done);
  const nextLeagueWeek = S.leagues.map(l => S.matches.filter(m => m.leagueId === l.id && !m.done).sort((a, b) => a.week - b.week)[0]).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))[0];
  const oneOffOpen = open.filter(m => !m.leagueId);
  const recent = sortedMatches().filter(m => m.done).slice(0, 5);
  const lg = nextLeagueWeek && S.leagues.find(l => l.id === nextLeagueWeek.leagueId);
  let leagueCard = '';
  if (lg) {
    const st = standings(lg).members.slice(0, 5);
    leagueCard = `<div class="section"><div class="head"><h2>${esc(lg.name)}</h2><a class="btn sm quiet" href="#/league/${lg.id}">Full standings</a></div>
      <div class="grid2">
        <a class="card" href="#/match/${nextLeagueWeek.id}" style="text-decoration:none;display:grid;gap:16px;align-content:start">
          <div class="row"><div><div class="small sub">Up next · ${esc(dateLabel(nextLeagueWeek.date, true))}</div><h3>Week ${nextLeagueWeek.week} of ${lg.weeks}</h3></div><span class="spacer"></span><span class="btn sm primary">Enter scores</span></div>
          <div class="stack" style="gap:6px">${nextLeagueWeek.teams.map((t, i) => `<div class="row small" style="gap:8px"><span class="mono muted" style="width:16px">${nextLeagueWeek.format === 'stroke' ? '' : LETTERS[i]}</span><span>${teamNames(nextLeagueWeek, t)}</span></div>`).join('')}</div>
        </a>
        ${st.length ? `<div class="card flush"><table class="card-table"><thead><tr><th>#</th><th>Golfer</th><th class="r">Score</th></tr></thead><tbody>
          ${st.map(r => `<tr><td class="place">${r.rank}</td><td class="who">${esc(gname(r.gid))}</td><td class="r"><span class="cell ${r.rank === 1 ? 'win' : ''}">${fmt(r.score)}</span></td></tr>`).join('')}</tbody></table></div>`
        : `<div class="empty"><h3>No scores yet</h3><p class="small">Standings show up after week 1 is final</p></div>`}
      </div></div>`;
  }
  return `<div class="pagehead"><div><h1>Who's playing today</h1><p class="sub meta">Set up a one-off match or run a season with weekly matchups</p></div></div>
    <div class="grid2">
      <a class="card" href="#/new-match" style="text-decoration:none;display:grid;gap:8px;align-content:start"><div class="row">${icon('flag')}<h3>New match</h3></div><p class="small sub">Pick golfers, make teams and play today</p></a>
      <a class="card" href="#/new-league" style="text-decoration:none;display:grid;gap:8px;align-content:start"><div class="row">${icon('trophy')}<h3>New league</h3></div><p class="small sub">Set the rules once and get a weekly schedule with new partners</p></a>
    </div>
    ${leagueCard}
    ${oneOffOpen.length ? `<div class="section"><div class="head"><h2>In progress</h2></div><div class="list">${oneOffOpen.map(matchRow).join('')}</div></div>` : ''}
    <div class="section"><div class="head"><h2>Recent results</h2>${recent.length ? '<a class="btn sm quiet" href="#/matches">All matches</a>' : ''}</div>
    ${recent.length ? `<div class="list">${recent.map(matchRow).join('')}</div>` : `<div class="empty"><h3>No finished matches yet</h3><p class="small">Results from every match and league week land here</p></div>`}</div>`;
}

// ---------- matches ----------
function matches() {
  const all = sortedMatches(), open = all.filter(m => !m.done), done = all.filter(m => m.done);
  return `<div class="pagehead"><div><h1>Matches</h1><p class="sub meta">${S.matches.length} total · ${done.length} final</p></div><a class="btn primary" href="#/new-match">${icon('plus')}New match</a></div>
    ${!all.length ? `<div class="empty"><h3>No matches yet</h3><p class="small">Start a one-off match, or create a league to schedule a season</p><div class="row"><a class="btn primary" href="#/new-match">New match</a><a class="btn" href="#/new-league">New league</a></div></div>` : ''}
    ${open.length ? `<div class="section" style="margin-top:0"><div class="head"><h2>Open</h2></div><div class="list">${open.map(matchRow).join('')}</div></div>` : ''}
    ${done.length ? `<div class="section"><div class="head"><h2>Final</h2></div><div class="list">${done.map(matchRow).join('')}</div></div>` : ''}`;
}

function resultsTable(m, ranked) {
  return `<div class="card flush scroll"><table class="card-table"><thead><tr><th>Place</th><th>${m.format === 'stroke' ? 'Golfer' : 'Team'}</th><th class="r">Gross</th><th class="r">Hcp</th><th class="r">Net</th></tr></thead><tbody>
    ${ranked.map(c => `<tr><td class="place">${c.place}</td><td class="who">${m.format === 'stroke' ? esc(gname(c.t.players[0].gid)) : `Team ${LETTERS[c.i]}<small>${teamNames(m, c.t)}</small>`}</td>
      <td class="r">${c.gross}</td><td class="r">${c.hcp == null ? '—' : fmt(c.hcp)}</td><td class="r"><span class="cell ${c.place === 1 ? 'win' : ''}">${fmt(c.net)}</span></td></tr>`).join('')}
  </tbody></table></div>`;
}
function matchView(id) {
  const m = S.matches.find(x => x.id === id);
  if (!m) return `${back('#/matches', 'Matches')}<div class="empty"><h3>Match not found</h3><p class="small">It may have been deleted</p></div>`;
  const l = m.leagueId && S.leagues.find(x => x.id === m.leagueId);
  const { calc, ranked } = results(m), f = FORMATS[m.format], locked = m.done;
  const inMatch = new Set(m.teams.flatMap(t => t.players.map(p => p.gid)));
  const swapSel = (ti, pi, p) => {
    if (locked) return '';
    const opts = activeGolfers().filter(x => x.id === p.gid || !inMatch.has(x.id));
    if (opts.length < 2) return '';
    return `<select class="swap" aria-label="Swap ${esc(gname(p.gid))} for another golfer" onchange="swapPlayer('${m.id}',${ti},${pi},this.value)">
      ${opts.map(x => `<option value="${x.id}" ${x.id === p.gid ? 'selected' : ''}>${x.id === p.gid ? 'Swap' : esc(x.name)}</option>`).join('')}</select>`;
  };
  const cards = calc.map((c, ti) => {
    const t = c.t, place = ranked && ranked.find(r => r.i === ti);
    const players = t.players.map((p, pi) => {
      const subFor = p.for ? `<div class="small muted">Sub for ${esc(gname(p.for))}</div>` : '';
      const own = f.entry === 'player' ? `<label class="sr" for="g-${ti}-${pi}">Gross for ${esc(gname(p.gid))}</label><input id="g-${ti}-${pi}" class="input score" inputmode="numeric" type="number" min="1" max="200" value="${p.gross ?? ''}" ${locked ? 'disabled' : ''} onchange="setGross('${m.id}',${ti},${pi},this.value)">` : '';
      const ph = hcpOf(m, p.gid);
      const rowNet = f.entry === 'player' && c.rows ? c.rows[pi] : null;
      return `<div class="who-row"><div class="grow"><div>${esc(gname(p.gid))}</div><div class="small muted">Hcp <span class="mono">${fmt(ph)}</span></div>${subFor}${rowNet && rowNet.net != null ? `<div class="small muted">Net <span class="mono">${fmt(rowNet.net)}</span>${c.best === p.gid ? ' · counts' : ''}</div>` : ''}</div>${swapSel(ti, pi, p)}${own}</div>`;
    }).join('');
    const teamInput = f.entry === 'team' ? `<div class="row"><label for="tg-${ti}" class="small" style="font-weight:500">${m.format === 'stroke' ? 'Gross' : 'Team gross'}</label><input id="tg-${ti}" class="input score" inputmode="numeric" type="number" min="1" max="200" value="${t.gross ?? ''}" ${locked ? 'disabled' : ''} onchange="setTeamGross('${m.id}',${ti},this.value)"><span class="spacer"></span><span class="small sub">Net</span><span class="cell">${c.net == null ? '—' : fmt(c.net)}</span></div>`
      : `<div class="row"><span class="small sub">Team net</span><span class="spacer"></span><span class="cell">${c.net == null ? '—' : fmt(c.net)}</span></div>`;
    return `<div class="card team"><div class="tname"><h3>${m.format === 'stroke' ? 'Golfer' : 'Team ' + LETTERS[ti]}</h3>${place ? `<span class="tag ${place.place === 1 ? 'ok' : ''}">Place ${place.place}${place.bonus ? ` · bonus −${fmt(place.bonus)}` : ''}</span>` : (c.hcp != null && f.entry === 'team' && m.rules.hcpMode === 'net' ? `<span class="tag">Hcp ${fmt(c.hcp)}</span>` : '')}</div>
      ${m.format === 'scramble' && m.shortRule === 'rotate' && t.players.length < Math.max(...m.teams.map(x => x.players.length)) ? `<p class="small" style="margin:0"><span class="tag">Short a golfer</span> One of you hits twice on every shot. Take turns each hole</p>` : ''}
      <div>${players}</div><div class="math">${esc(c.math)}</div>${teamInput}</div>`;
  }).join('');
  const allIn = !!ranked;
  const actions = locked
    ? (isAdmin() ? `<button class="btn" onclick="reopenMatch('${m.id}')">Reopen to edit</button>` : `<span class="small muted">Final. An admin can reopen it</span>`)
    : `<button class="btn primary" ${allIn ? '' : 'disabled'} onclick="finishMatch('${m.id}')">${icon('check')}Finish match</button>${allIn ? '' : '<span class="small muted">Enter every score to finish</span>'}`;
  return `${l ? back('#/league/' + l.id, l.name) : back('#/matches', 'Matches')}
    <div class="pagehead"><div><h1>${esc(l ? 'Week ' + m.week : (m.name || 'Match'))}</h1><p class="sub meta">${esc(dateLabel(m.date, true))} · ${esc(formatLine(m))}</p></div>
      <div class="row">${locked ? '<span class="tag ok">Final</span>' : ''}</div></div>
    ${ranked ? `<div class="section" style="margin-top:0"><div class="head"><h2>${locked ? 'Results' : 'Standings so far'}</h2></div>${resultsTable(m, ranked)}</div>` : ''}
    <div class="section" ${ranked ? '' : 'style="margin-top:0"'}><div class="head"><h2>Scores</h2><span class="small muted">${esc(f.blurb)}</span></div><div class="grid2">${cards}</div></div>
    ${scorecard(m)}
    ${gsproCard(m)}
    <div class="section row no-print">${actions}<span class="spacer"></span>${isAdmin() ? `<button class="btn danger" onclick="deleteMatch('${m.id}')">${icon('trash')}Delete match</button>` : ''}</div>`;
}
// ---------- GSPro live scoring ----------
// The connector on the sim PC reads GSPro's log and sends it to /api/gspro, which fills in
// hole scores for the match linked here (settings.gspro). Holes live on team.holes (or each
// golfer's holes in best ball) and the gross is their total.
const gsLink = () => S.settings.gspro || null;
const holesOf = x => x && x.holes ? Object.keys(x.holes).map(Number) : [];
function scorecard(m) {
  const rows = [];
  m.teams.forEach((t, i) => {
    const label = m.format === 'stroke' ? gname(t.players[0]?.gid) : 'Team ' + LETTERS[i];
    if (m.format === 'bestball') t.players.forEach(p => rows.push({ label: gname(p.gid), sub: label, src: p }));
    else rows.push({ label, sub: m.format === 'stroke' ? '' : t.players.map(p => gname(p.gid).split(' ')[0]).join(' & '), src: t });
  });
  const holes = [...new Set(rows.flatMap(r => holesOf(r.src)))].sort((a, b) => a - b);
  if (!holes.length) return '';
  const lk = gsLink(), live = lk && lk.matchId === m.id && !m.done;
  return `<div class="section"><div class="head"><h2>Scorecard</h2><span class="small muted">${live ? `Live from GSPro${lk.lastAt ? ' · updated ' + new Date(lk.lastAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}` : 'From GSPro'}</span></div>
    <div class="card flush scroll"><table class="card-table"><thead><tr><th>${m.format === 'bestball' ? 'Golfer' : m.format === 'stroke' ? 'Golfer' : 'Team'}</th>${holes.map(h => `<th class="c">${h}</th>`).join('')}<th class="r">Total</th><th class="r">Thru</th></tr></thead><tbody>
    ${rows.map(r => { const hs = r.src.holes || {}; const n = holesOf(r.src).length; return `<tr><td class="who">${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</td>${holes.map(h => `<td class="c">${hs[h] ?? '<span class="muted">·</span>'}</td>`).join('')}<td class="r"><b>${n ? Object.values(hs).reduce((a, b) => a + b, 0) : '—'}</b></td><td class="r">${n}${n < m.holes ? '' : ''}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}
function gsproTargets(m) {
  if (m.format === 'bestball') return m.teams.flatMap((t, i) => t.players.map((p, j) => ({ v: `t${i}.${j}`, label: `${gname(p.gid)} (Team ${LETTERS[i]})` })));
  return m.teams.map((t, i) => ({ v: 't' + i, label: m.format === 'stroke' ? gname(t.players[0]?.gid) : `Team ${LETTERS[i]} · ${t.players.map(p => gname(p.gid).split(' ')[0]).join(' & ')}` }));
}
function gsproDefaultSlots(m) { const tg = gsproTargets(m); const n = Math.max(tg.length, m.teams.reduce((a, t) => a + t.players.length, 0)); return Array.from({ length: n }, (_, i) => tg[i]?.v || ''); }
function gsproCard(m) {
  if (m.done || !isAdmin()) {
    const lk = gsLink();
    return lk && lk.matchId === m.id && !m.done ? `<p class="small muted section" style="margin-top:16px">Scores for this match come in live from GSPro</p>` : '';
  }
  const lk = gsLink(), linked = lk && lk.matchId === m.id, other = lk && lk.matchId && !linked ? S.matches.find(x => x.id === lk.matchId) : null;
  if (!linked) return `<div class="section no-print"><div class="card row"><div style="flex:1;min-width:220px"><h3>Score from GSPro</h3><p class="small sub">Hole scores fill in live while you play, as long as the GSPro connector is running on the sim PC (see Settings)${other && !other.done ? `. This moves live scoring off ${esc(matchTitle(other))}` : ''}</p></div><button class="btn" onclick="linkGspro('${m.id}')">Use GSPro for this match</button></div></div>`;
  const tg = gsproTargets(m), slots = lk.slots || [];
  return `<div class="section no-print"><div class="card stack" style="gap:12px">
    <div class="row"><h3 style="flex:1">GSPro live scoring is on</h3><button class="btn sm" onclick="unlinkGspro()">Turn off</button></div>
    <p class="small sub">In GSPro, add players in this order. Each one's hole scores go where it says. ${m.format === 'scramble' || m.format === 'alt' ? 'If you enter a team as one GSPro player, map it once; if each golfer is their own GSPro player, map all of them to the team.' : ''}</p>
    <div class="stack" style="gap:8px">${slots.map((v, i) => `<label class="row small" style="gap:12px"><span class="mono" style="width:96px">GSPro player ${i + 1}</span>
      <select class="input" style="height:40px;max-width:360px" onchange="setGsproSlot(${i},this.value)"><option value="" ${!v ? 'selected' : ''}>Not in this match</option>${tg.map(t => `<option value="${t.v}" ${t.v === v ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>`).join('')}</div>
    <p class="small muted">${lk.lastAt ? `Last update from GSPro ${new Date(lk.lastAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${lk.course ? ' · ' + esc(lk.course.replace(/_gsp$/, '').replace(/_/g, ' ')) : ''}` : 'Waiting for the first hole from GSPro'}</p>
  </div></div>`;
}
window.linkGspro = id => { const m = S.matches.find(x => x.id === id); commit(st => { st.settings.gspro = { matchId: id, slots: gsproDefaultSlots(m) }; }, 'GSPro live scoring on'); };
window.unlinkGspro = () => commit(st => { delete st.settings.gspro; }, 'GSPro live scoring off');
window.setGsproSlot = (i, v) => commit(st => { const g = st.settings.gspro; if (g) { g.slots = [...(g.slots || [])]; g.slots[i] = v; } });
const num = v => { const n = parseInt(v, 10); return isNaN(n) ? null : n; };
const findM = (st, id) => st.matches.find(x => x.id === id);
window.setTeamGross = (id, ti, v) => commit(st => { const m = findM(st, id); if (m && !m.done) m.teams[ti].gross = num(v); });
window.setGross = (id, ti, pi, v) => commit(st => { const m = findM(st, id); if (m && !m.done) m.teams[ti].players[pi].gross = num(v); });
window.swapPlayer = (id, ti, pi, gid) => commit(st => {
  const m = findM(st, id); if (!m || m.done) return; const p = m.teams[ti].players[pi]; if (p.gid === gid) return;
  if (m.leagueId) { const orig = p.for || p.gid; p.for = gid === orig ? undefined : orig; if (!p.for) delete p.for; }
  p.gid = gid;
});
window.finishMatch = id => commit(st => {
  const m = findM(st, id); if (!m) return;
  m.hcps = {}; m.teams.forEach(t => t.players.forEach(p => { m.hcps[p.gid] = Number(G(p.gid)?.hcp) || 0; }));
  m.done = true;
  if (PASS && st.settings.gspro && st.settings.gspro.matchId === id) delete st.settings.gspro;
}, 'Match finished');
window.reopenMatch = id => commit(st => { const m = findM(st, id); if (m) { m.done = false; delete m.hcps; } }, 'Reopened');
window.deleteMatch = id => {
  const m = S.matches.find(x => x.id === id); if (!m) return;
  if (!confirm(`Delete ${matchTitle(m)}? Its scores will be removed from everyone's history.`)) return;
  const to = m.leagueId ? '#/league/' + m.leagueId : '#/matches';
  commit(st => { st.matches = st.matches.filter(x => x.id !== id); }, 'Match deleted').then(ok => ok && (location.hash = to));
};

// ---------- new match / new league ----------
function freshDraft(kind) {
  const s = S.settings;
  return { kind, name: '', date: today(), format: kind === 'league' ? 'alt' : 'scramble', size: kind === 'league' ? 2 : 2, holes: s.holes, hcpMode: s.hcpMode,
    golfers: [], assign: {},  weeks: null, pairing: 'rotate' };
}
const D = () => ui.draft;
function draftTeams(d) {
  const n = Math.max(...Object.values(d.assign).map(Number), -1) + 1;
  const teams = Array.from({ length: n }, () => []);
  d.golfers.forEach(id => { const t = d.assign[id]; if (t != null) teams[t].push(id); });
  return teams.filter(t => t.length);
}
/* Fairest teams: try every reasonable split and keep the one where the teams' handicaps,
   worked out with the chosen format's own allowance (and team size), are closest together.
   Uneven teams (2 v 3) work the same way: each team's allowance depends on its size,
   so matching the final team handicaps is what makes the teams even. */
function teamStrength(format, holes, ids, full) {
  const R = { ...rulesFrom(S.settings), hcpMode: 'net', rounding: 'exact' };
  if (format === 'bestball') return ids.reduce((a, id) => a + (Number(G(id)?.hcp) || 0) * holeF(holes) * R.bestball / 100, 0) / Math.max(ids.length, 1);
  const m = { format, holes, rules: R, done: false, shortRule: 'rotate', teams: [{ players: Array.from({ length: full || ids.length }, () => ({})) }] };
  return teamCalc(m, { players: ids.map(gid => ({ gid })), gross: null }).hcp;
}
function fairCost(format, holes, teams) {
  const full = Math.max(...teams.map(t => t.length));
  const h = teams.map(t => teamStrength(format, holes, t, full));
  const mean = h.reduce((a, b) => a + b, 0) / h.length;
  return { h, spread: Math.max(...h) - Math.min(...h), cost: (Math.max(...h) - Math.min(...h)) * 1000 + h.reduce((a, x) => a + (x - mean) ** 2, 0) };
}
const splitKey = teams => teams.map(t => [...t].sort().join(',')).sort().join('|');
function fairestOptions(ids, size, format, holes) {
  const sizes = teamSizes(ids.length, size);
  if (sizes.length < 2) return [chunk(ids, sizes)];
  const found = new Map();
  const climb = start => {
    let teams = start.map(t => [...t]), best = fairCost(format, holes, teams).cost, improved = true;
    while (improved) {
      improved = false;
      for (let a = 0; a < teams.length; a++) for (let b = a + 1; b < teams.length; b++)
        for (let i = 0; i < teams[a].length; i++) for (let j = 0; j < teams[b].length; j++) {
          [teams[a][i], teams[b][j]] = [teams[b][j], teams[a][i]];
          const c = fairCost(format, holes, teams).cost;
          if (c < best - 1e-9) { best = c; improved = true; } else [teams[a][i], teams[b][j]] = [teams[b][j], teams[a][i]];
        }
    }
    found.set(splitKey(teams), { teams, cost: best });
  };
  climb(chunk(ids, sizes));
  for (let r = 0; r < 150; r++) climb(chunk(shuffle(ids), sizes));
  const all = [...found.values()].sort((a, b) => a.cost - b.cost);
  return all.filter(x => x.cost <= all[0].cost + 1e-6).map(x => x.teams);
}
function autoAssign(d, how) {
  if (how === 'balance' && d.format !== 'stroke' && d.golfers.length > 2) {
    const opts = fairestOptions(d.golfers, d.size, d.format, d.holes);
    d.fairTurn = how === 'balance' && d.fairAgain ? (d.fairTurn || 0) + 1 : 0; d.fairAgain = false;
    const pick = opts[d.fairTurn % opts.length];
    d.fairCount = opts.length;
    d.assign = {}; pick.forEach((g, i) => g.forEach(id => { d.assign[id] = i; })); return;
  }
  const groups = how === 'shuffle' ? chunk(shuffle(d.golfers), teamSizes(d.golfers.length, d.size)) : balanced(d.golfers, d.size);
  d.assign = {}; groups.forEach((g, i) => g.forEach(id => { d.assign[id] = i; }));
}
function golferPicker(d) {
  return `<div class="chips" role="group" aria-label="Golfers">${activeGolfers().map(x => `<button type="button" class="chip" aria-pressed="${d.golfers.includes(x.id)}" onclick="toggleGolfer('${x.id}')">${esc(x.name)}<span class="mono">${fmt(x.hcp)}</span></button>`).join('')}</div>
    ${activeGolfers().length ? '' : '<p class="hint">No golfers yet. Add them on the Golfers page</p>'}`;
}
function formatPicker(d) {
  return `<div class="opts" role="group" aria-label="Format">${Object.entries(FORMATS).map(([k, f]) => `<button type="button" class="opt" aria-pressed="${d.format === k}" onclick="setDraft('format','${k}')"><b>${f.name}</b><span>${f.blurb}</span></button>`).join('')}</div>`;
}
const seg = (key, opts, val) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" aria-pressed="${String(val) === String(v)}" onclick="setDraft('${key}',${JSON.stringify(v).replace(/"/g, "'")})">${l}</button>`).join('')}</div>`;
function fairnessLine(d, teams) {
  if (d.format === 'stroke' || teams.length < 2) return '';
  const { h, spread } = fairCost(d.format, d.holes, teams);
  const sizes = teams.map(t => t.length), uneven = Math.max(...sizes) !== Math.min(...sizes);
  const what = d.format === 'bestball' ? 'Average handicap per golfer' : 'Team handicaps';
  let note = spread < 0.005 ? 'Dead even' : `${fmt(spread)} stroke${spread === 1 ? '' : 's'} apart`;
  if (d.fairCount > 1) note += ` · ${d.fairCount} equally fair splits, tap Fairest teams again for another`;
  const warn = uneven && d.format === 'bestball' ? '<p class="small err" style="margin-top:4px">In best ball the bigger team has more balls to pick from, so uneven teams favor it. Scramble or alternate shot handle uneven teams better</p>'
    : uneven && d.format === 'scramble' ? `<p class="small muted" style="margin-top:4px">Short-handed teams hit the same number of shots: one golfer hits twice on every shot, and they take turns each hole. For handicaps, that extra shot counts at the team's average</p>`
    : uneven ? `<p class="small muted" style="margin-top:4px">Alternate shot is one ball either way, so the bigger team only spreads the shots over more golfers</p>` : '';
  return `<div style="margin-top:4px"><p class="small"><span class="sub">${what}</span> <span class="mono">${h.map(x => fmt(x)).join(' · ')}</span> <span class="muted">· ${note}</span></p>${warn}</div>`;
}
function teamPreview(d, rulesObj) {
  const teams = draftTeams(d);
  if (!teams.length) return '';
  const fake = { format: d.format, holes: d.holes, rules: rulesObj, teams: makeMatchTeams(teams), done: false, shortRule: 'rotate' };
  return `<div class="grid2" style="margin-top:12px">${teams.map((t, i) => {
    const c = teamCalc(fake, fake.teams[i]);
    return `<div class="card tight team"><div class="tname"><h3>${d.format === 'stroke' ? 'Golfer' : 'Team ' + LETTERS[i]}</h3>${c.hcp != null && FORMATS[d.format].entry === 'team' && d.hcpMode === 'net' ? `<span class="tag">Hcp ${fmt(c.hcp)}</span>` : ''}</div>
      <div>${t.map(id => `<div class="who-row"><div class="grow">${esc(gname(id))} <span class="mono muted small">${fmt(G(id)?.hcp)}</span></div>
        ${d.format === 'stroke' ? '' : `<select class="input" style="height:36px;width:auto;font-size:14px" aria-label="Team for ${esc(gname(id))}" onchange="moveGolfer('${id}',this.value)">${teams.map((_, j) => `<option value="${j}" ${j === i ? 'selected' : ''}>Team ${LETTERS[j]}</option>`).join('')}<option value="${teams.length}">New team</option></select>`}</div>`).join('')}</div>
      <div class="math">${esc(c.math)}</div></div>`;
  }).join('')}</div>${fairnessLine(d, teams)}`;
}
function newMatch() {
  if (!ui.draft || ui.draft.kind !== 'match') ui.draft = freshDraft('match');
  const d = D(), f = FORMATS[d.format], R = { ...rulesFrom(S.settings), hcpMode: d.hcpMode };
  if (!f.sizes.includes(d.size)) d.size = f.sizes[0];
  const sel = d.golfers.length;
  return `${back('#/matches', 'Matches')}<div class="pagehead"><div><h1>New match</h1><p class="sub meta">Pick who's playing, how you're playing, and the teams</p></div></div>
  <div class="stack" style="gap:24px">
    <div class="card stack" style="gap:16px"><h2>Golfers <span class="muted mono small">${sel} picked</span></h2>${golferPicker(d)}</div>
    <div class="card stack" style="gap:16px"><h2>Format</h2>${formatPicker(d)}
      <div class="row" style="gap:24px">
        ${f.sizes.length > 1 ? `<div class="stack" style="gap:6px"><span class="small" style="font-weight:500">Team size</span>${seg('size', f.sizes.map(s => [s, s + ' golfers']), d.size)}</div>` : ''}
        <div class="stack" style="gap:6px"><span class="small" style="font-weight:500">Holes</span>${seg('holes', [[9, '9'], [18, '18']], d.holes)}</div>
        <div class="stack" style="gap:6px"><span class="small" style="font-weight:500">Scoring</span>${seg('hcpMode', [['net', 'Net'], ['gross', 'Gross']], d.hcpMode)}</div>
      </div>
    </div>
    <div class="card stack" style="gap:12px">
      <div class="row"><h2>${d.format === 'stroke' ? 'Lineup' : 'Teams'}</h2><span class="spacer"></span>
        ${d.format === 'stroke' ? '' : `<button class="btn sm" ${sel < 2 ? 'disabled' : ''} onclick="assign('balance')">${icon('scale')}Fairest teams</button><button class="btn sm" ${sel < 2 ? 'disabled' : ''} onclick="assign('shuffle')">${icon('shuffle')}Random</button>`}</div>
      ${sel < 2 ? '<p class="hint">Pick at least 2 golfers</p>' : teamPreview(d, R)}
    </div>
    <div class="row"><label class="field" style="flex:1;min-width:200px"><span>Name <span class="muted" style="font-weight:400">(optional)</span></span><input class="input" placeholder="Match · ${esc(dateLabel(d.date))}" value="${esc(d.name)}" oninput="ui.draft.name=this.value"></label>
      <label class="field" style="width:180px"><span>Date</span><input class="input" type="date" value="${d.date}" onchange="ui.draft.date=this.value"></label></div>
    <div class="row"><button class="btn primary lg" ${sel < 2 ? 'disabled' : ''} onclick="createMatch()">Start match</button><a class="btn quiet" href="#/matches">Cancel</a></div>
  </div>`;
}
window.toggleGolfer = id => { const d = D(); d.golfers = d.golfers.includes(id) ? d.golfers.filter(x => x !== id) : [...d.golfers, id]; if (!d.weeksTouched) d.weeks = null; if (d.kind === 'match' || d.pairing === 'fixed') autoAssign(d, 'balance'); render(); };
window.setDraft = (k, v) => { const d = D(); d[k] = v; if (k === 'format') { d.size = FORMATS[v].sizes[0]; } if (['format', 'size', 'pairing'].includes(k) && d.golfers.length) autoAssign(d, 'balance'); if (k === 'size' || k === 'format' || k === 'pairing') d.weeks = null; render(); };
window.assign = how => { if (how === 'balance') D().fairAgain = true; autoAssign(D(), how); render(); };
window.moveGolfer = (id, t) => { const d = D(); d.fairCount = 0; d.assign[id] = Number(t); const teams = draftTeams(d); d.assign = {}; teams.forEach((g, i) => g.forEach(x => { d.assign[x] = i; })); render(); };
const parseBonus = s => String(s).split(/[,\s]+/).map(Number).filter(x => !isNaN(x) && x >= 0).slice(0, 26);
window.createMatch = () => {
  const d = D(), teams = d.format === 'stroke' ? d.golfers.map(id => [id]) : draftTeams(d);
  if (!teams.length) return toast('Pick golfers first');
  const m = { id: uid('m'), name: d.name.trim() || `Match · ${dateLabel(d.date)}`, date: d.date, format: d.format, holes: d.holes,
    rules: { ...rulesFrom(S.settings), hcpMode: d.hcpMode }, bonus: [], teams: makeMatchTeams(teams), done: false, shortRule: 'rotate', created: Date.now() };
  ui.draft = null;
  commit(st => { st.matches.push(m); }, 'Match started').then(ok => ok && (location.hash = '#/match/' + m.id));
};

// ---------- leagues ----------
function leagues() {
  return `<div class="pagehead"><div><h1>Leagues</h1><p class="sub meta">Seasons with set rules and a weekly schedule</p></div><a class="btn primary" href="#/new-league">${icon('plus')}New league</a></div>
  ${S.leagues.length ? `<div class="list">${[...S.leagues].sort((a, b) => b.start.localeCompare(a.start)).map(l => {
    const ms = S.matches.filter(m => m.leagueId === l.id), done = ms.filter(m => m.done).length;
    const lead = standings(l).members[0];
    return `<a href="#/league/${l.id}"><div class="grow"><div class="title">${esc(l.name)}</div><div class="small sub">${esc(FORMATS[l.format].name)} · ${done} of ${ms.length} weeks played${lead ? ` · Leader ${esc(gname(lead.gid))}` : ''}</div></div><span class="tag ${done === ms.length && ms.length ? 'ok' : ''}">${done === ms.length && ms.length ? 'Complete' : 'Week ' + Math.min(done + 1, ms.length)}</span>${icon('right', 'chev')}</a>`;
  }).join('')}</div>` : `<div class="empty"><h3>No leagues yet</h3><p class="small">Pick the golfers and rules once, and get a week-by-week schedule with standings</p><div class="row"><a class="btn primary" href="#/new-league">New league</a></div></div>`}`;
}
function newLeague() {
  if (!ui.draft || ui.draft.kind !== 'league') ui.draft = freshDraft('league');
  const d = D(), f = FORMATS[d.format], R = { ...rulesFrom(S.settings), hcpMode: d.hcpMode };
  if (!f.sizes.includes(d.size)) d.size = f.sizes[0];
  const n = d.golfers.length;
  const perfect = d.size === 2 && n >= 4 && n % 2 === 0;
  if (d.weeks == null) d.weeks = d.pairing === 'rotate' && perfect ? n - 1 : 6;
  const sizes = n ? teamSizes(n, d.size) : [];
  const uneven = d.size > 1 && sizes.some(s => s !== d.size);
  return `${back('#/leagues', 'Leagues')}<div class="pagehead"><div><h1>New league</h1><p class="sub meta">Set the rules once. Every week becomes a match you score like any other</p></div></div>
  <div class="stack" style="gap:24px">
    <div class="card fields"><label class="field" style="grid-column:1/-1"><span>League name</span><input class="input" placeholder="Winter league" value="${esc(d.name)}" oninput="ui.draft.name=this.value"></label>
      <label class="field"><span>First week</span><input class="input" type="date" value="${d.date}" onchange="ui.draft.date=this.value"></label>
      <label class="field"><span>Weeks</span><input class="input mono" type="number" min="1" max="52" value="${d.weeks}" onchange="ui.draft.weeks=Math.max(1,Math.min(52,parseInt(this.value)||1));ui.draft.weeksTouched=true;render()"></label></div>
    <div class="card stack" style="gap:16px"><h2>Golfers <span class="muted mono small">${n} picked</span></h2>${golferPicker(d)}</div>
    <div class="card stack" style="gap:16px"><h2>Format</h2>${formatPicker(d)}
      <div class="row" style="gap:24px">
        ${f.sizes.length > 1 ? `<div class="stack" style="gap:6px"><span class="small" style="font-weight:500">Team size</span>${seg('size', f.sizes.map(s => [s, s + ' golfers']), d.size)}</div>` : ''}
        <div class="stack" style="gap:6px"><span class="small" style="font-weight:500">Holes</span>${seg('holes', [[9, '9'], [18, '18']], d.holes)}</div>
        <div class="stack" style="gap:6px"><span class="small" style="font-weight:500">Scoring</span>${seg('hcpMode', [['net', 'Net'], ['gross', 'Gross']], d.hcpMode)}</div>
      </div>
    </div>
    ${d.format === 'stroke' ? '' : `<div class="card stack" style="gap:16px"><h2>Teams</h2>
      ${seg('pairing', [['rotate', 'New partners each week'], ['fixed', 'Same teams all season']], d.pairing)}
      <p class="small sub">${d.pairing === 'rotate' ? (perfect ? `With ${n} golfers in pairs, ${n - 1} weeks gives everyone every partner exactly once.` : 'Partners are mixed each week so repeats are as rare as possible.') : 'Teams stay together all season. Balance them or move golfers between teams.'}</p>
      ${uneven && n ? `<p class="small err">${n} golfers don't split evenly into teams of ${d.size}, so some teams will have ${Math.max(...sizes)}</p>` : ''}
      ${d.pairing === 'fixed' && n >= 2 ? `<div class="row"><button class="btn sm" onclick="assign('balance')">${icon('scale')}Fairest teams</button><button class="btn sm" onclick="assign('shuffle')">${icon('shuffle')}Random</button></div>${teamPreview(d, R)}` : ''}
    </div>`}
    <div class="row"><button class="btn primary lg" ${n < 2 ? 'disabled' : ''} onclick="createLeague()">Create league</button><a class="btn quiet" href="#/leagues">Cancel</a>${n < 2 ? '<span class="hint">Pick at least 2 golfers</span>' : ''}</div>
  </div>`;
}
window.createLeague = () => {
  const d = D(); if (d.golfers.length < 2) return;
  const name = d.name.trim() || `League · ${dateLabel(d.date)}`;
  const l = { id: uid('l'), name, start: d.date, weeks: d.weeks, format: d.format, size: d.size, holes: d.holes, golferIds: [...d.golfers], pairing: d.format === 'stroke' ? 'rotate' : d.pairing,
    rules: { ...rulesFrom(S.settings), hcpMode: d.hcpMode }, bonus: [], created: Date.now() };
  const weeks = d.format === 'stroke' ? rotation(d.golfers, 1, d.weeks) : d.pairing === 'fixed' ? Array.from({ length: d.weeks }, () => draftTeams(d)) : rotation(d.golfers, d.size, d.weeks);
  const ms = weeks.map((groups, w) => ({ id: uid('m'), leagueId: l.id, week: w + 1, name: `Week ${w + 1}`, date: addDays(d.date, 7 * w), format: l.format, holes: l.holes, rules: clone(l.rules), bonus: [], teams: makeMatchTeams(groups), done: false, shortRule: 'rotate' }));
  ui.draft = null;
  commit(st => { st.leagues.push(l); st.matches.push(...ms); }, 'League created').then(ok => ok && (location.hash = '#/league/' + l.id));
};
function leagueView(id) {
  const l = S.leagues.find(x => x.id === id);
  if (!l) return `${back('#/leagues', 'Leagues')}<div class="empty"><h3>League not found</h3></div>`;
  const ms = S.matches.filter(m => m.leagueId === l.id).sort((a, b) => a.week - b.week), done = ms.filter(m => m.done).length;
  const { members, subs } = standings(l);
  const tbl = (rows, withMissing) => `<div class="card flush scroll"><table class="card-table"><thead><tr><th>#</th><th>Golfer</th><th class="r">Rounds</th><th class="r">Avg gross</th><th class="r">Score</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td class="place">${r.rank}</td><td class="who"><a href="#/golfer/${r.gid}" style="text-decoration:none">${esc(gname(r.gid))}</a></td><td class="r">${r.n}</td><td class="r">${fmt(r.ag)}</td><td class="r"><span class="cell ${r.rank === 1 ? 'win' : ''}">${fmt(r.score)}</span></td></tr>`).join('')}
    ${!withMissing ? '' : l.golferIds.filter(g => !members.some(r => r.gid === g)).map(g => `<tr><td class="place">—</td><td class="who">${esc(gname(g))}</td><td class="r">0</td><td class="r">—</td><td class="r"><span class="cell">—</span></td></tr>`).join('')}
  </tbody></table></div>`;
  return `${back('#/leagues', 'Leagues')}
  <div class="pagehead"><div><h1>${esc(l.name)}</h1><p class="sub meta">${esc(FORMATS[l.format].name)} · ${l.holes} holes · ${l.rules.hcpMode === 'net' ? 'Net' : 'Gross'} · ${done} of ${ms.length} weeks played</p></div></div>
  <div class="section" style="margin-top:0"><div class="head"><h2>Standings</h2><span class="small muted">Score is the average net. Lowest wins</span></div>
    ${tbl(members, true)}
    ${subs.length ? `<div class="section" style="margin-top:24px"><div class="head"><h3>Subs</h3></div>${tbl(subs, false)}</div>` : ''}</div>
  <div class="section"><div class="head"><h2>Schedule</h2></div><div class="list">${ms.map(m => {
    const rk = finished(m);
    return `<a href="#/match/${m.id}"><span class="mono muted" style="width:56px">Wk ${m.week}</span><div class="grow"><div class="title small">${m.teams.map((t, i) => `<span style="white-space:nowrap">${l.format === 'stroke' ? '' : LETTERS[i] + ': '}${teamNames(m, t)}</span>`).join('<span class="muted"> · </span>')}</div><div class="small sub">${esc(dateLabel(m.date, true))}${rk ? ` · Won by ${esc(winnerLine(m))}` : ''}</div></div>${m.done ? '<span class="tag ok">Final</span>' : ''}${icon('right', 'chev')}</a>`;
  }).join('')}</div></div>
  ${isAdmin() ? `<div class="section row no-print"><button class="btn" onclick="renameLeague('${l.id}')">Rename</button><button class="btn" onclick="addWeek('${l.id}')">${icon('plus')}Add a week</button><span class="spacer"></span><button class="btn danger" onclick="deleteLeague('${l.id}')">${icon('trash')}Delete league</button></div>` : ''}`;
}
window.renameLeague = id => { const l = S.leagues.find(x => x.id === id); const n = prompt('League name', l?.name); if (n && n.trim()) commit(st => { st.leagues.find(x => x.id === id).name = n.trim(); }, 'Renamed'); };
window.addWeek = id => commit(st => {
  const l = st.leagues.find(x => x.id === id); const ms = st.matches.filter(m => m.leagueId === id); const w = ms.length + 1;
  const groups = l.format === 'stroke' ? l.golferIds.map(g => [g]) : l.pairing === 'fixed' && ms[0] ? ms[0].teams.map(t => t.players.map(p => p.for || p.gid)) : rotation(l.golferIds, l.size, 1)[0];
  l.weeks = w;
  st.matches.push({ id: uid('m'), leagueId: id, week: w, name: `Week ${w}`, date: addDays(l.start, 7 * (w - 1)), format: l.format, holes: l.holes, rules: clone(l.rules), bonus: [], teams: makeMatchTeams(groups), done: false, shortRule: 'rotate' });
}, 'Week added');
window.deleteLeague = id => {
  const l = S.leagues.find(x => x.id === id); if (!l) return;
  if (!confirm(`Delete ${l.name} and all of its weeks? This can't be undone.`)) return;
  commit(st => { st.leagues = st.leagues.filter(x => x.id !== id); st.matches = st.matches.filter(m => m.leagueId !== id); }, 'League deleted').then(ok => ok && (location.hash = '#/leagues'));
};

// ---------- golfers ----------
function golferStats(gid) {
  const rs = allRounds().filter(r => r.gid === gid);
  const man = (G(gid)?.manual || []).map(x => ({ manual: true, ...x }));
  const nine = [...rs.filter(r => r.holes === 9).map(r => r.gross), ...man.filter(x => x.holes === 9).map(x => x.gross)];
  return { rs, man, rounds: rs.length + man.length, avg9: nine.length ? nine.reduce((a, b) => a + b, 0) / nine.length : null, best9: nine.length ? Math.min(...nine) : null, wins: rs.filter(r => r.place === 1).length };
}
function golfers() {
  const list = S.golfers.filter(x => !x.deleted).sort((a, b) => (b.active !== false) - (a.active !== false) || a.name.localeCompare(b.name));
  return `<div class="pagehead"><div><h1>Golfers</h1><p class="sub meta">Handicaps are 18-hole course handicaps. 9-hole rounds use half</p></div>${isAdmin() ? `<button class="btn primary" onclick="ui.editGolfer='new';render()">${icon('plus')}Add golfer</button>` : ''}</div>
  ${ui.editGolfer === 'new' ? golferForm(null) : ''}
  ${!list.length ? `<div class="empty"><h3>No golfers yet</h3><p class="small">${isAdmin() ? 'Add everyone who plays, with their 18-hole handicap' : 'An admin adds golfers. Unlock in Settings'}</p>${isAdmin() && ui.editGolfer !== 'new' ? `<div class="row"><button class="btn primary" onclick="ui.editGolfer='new';render()">${icon('plus')}Add golfer</button></div>` : ''}</div>` : `<div class="card flush scroll"><table class="card-table"><thead><tr><th>Golfer</th><th class="r">Hcp</th><th class="r">9-hole</th><th class="r">Rounds</th><th class="r">Avg 9</th><th class="r">Wins</th></tr></thead><tbody>
    ${list.map(x => { const s = golferStats(x.id); return `<tr><td class="who"><a href="#/golfer/${x.id}" style="text-decoration:none">${esc(x.name)}</a>${x.active === false ? '<small>Inactive</small>' : ''}</td><td class="r"><span class="cell">${fmt(x.hcp)}</span></td><td class="r">${fmt(x.hcp / 2)}</td><td class="r">${s.rounds}</td><td class="r">${fmt(s.avg9, 1)}</td><td class="r">${s.wins}</td></tr>`; }).join('')}
  </tbody></table></div>`}
  ${isAdmin() || !list.length ? '' : `<p class="hint" style="margin-top:12px">Adding golfers and changing handicaps needs the admin password in <a href="#/settings">Settings</a></p>`}`;
}
function golferForm(x) {
  return `<form class="card fields" style="margin-bottom:16px" onsubmit="saveGolfer(event,'${x ? x.id : ''}')">
    <label class="field"><span>Name</span><input class="input" name="name" required autocomplete="off" value="${esc(x?.name ?? '')}"></label>
    <label class="field"><span>Handicap (18 holes)</span><input class="input mono" name="hcp" type="number" step="0.1" min="-10" max="54" required inputmode="decimal" value="${x?.hcp ?? ''}"></label>
    <div class="row" style="grid-column:1/-1"><button class="btn primary">${x ? 'Save' : 'Add golfer'}</button><button type="button" class="btn quiet" onclick="ui.editGolfer=null;render()">Cancel</button>
      ${x ? `<span class="spacer"></span><button type="button" class="btn" onclick="toggleActive('${x.id}')">${x.active === false ? 'Make active' : 'Make inactive'}</button><button type="button" class="btn danger" onclick="deleteGolfer('${x.id}')">${icon('trash')}Delete golfer</button>` : ''}</div>
  </form>`;
}
// Finished matches a golfer played in (their handicap is locked into each one)
const finishedWith = id => S.matches.filter(m => m.done && m.teams.some(t => t.players.some(p => p.gid === id)));
window.saveGolfer = (e, id) => {
  e.preventDefault(); const f = new FormData(e.target); const name = String(f.get('name')).trim(), hcp = parseFloat(f.get('hcp'));
  if (!name || isNaN(hcp)) return;
  ui.editGolfer = null;
  const x = id && G(id);
  if (x && Number(x.hcp) !== hcp && finishedWith(id).length) { ui.hcpAsk = { id, name, hcp, from: Number(x.hcp) }; render(); return; }
  commit(st => { if (id) { const x = st.golfers.find(g => g.id === id); x.name = name; x.hcp = hcp; } else st.golfers.push({ id: uid('g'), name, hcp, active: true, manual: [] }); }, id ? 'Saved' : 'Golfer added');
};
/* Handicap change for a golfer with finished rounds.
   'future': finished matches keep the handicap they were scored with.
   'all':    finished matches are rescored with the new handicap, which can change past
             results, league weeks and standings. */
function hcpAskCard() {
  const a = ui.hcpAsk, ms = finishedWith(a.id), lg = ms.filter(m => m.leagueId).length;
  return `<div class="card stack" style="gap:12px;margin-bottom:16px;border-color:var(--line2)" role="dialog" aria-labelledby="hcpq">
    <h3 id="hcpq">Change ${esc(a.name)}'s handicap from ${fmt(a.from)} to ${fmt(a.hcp)}</h3>
    <p class="small sub">${esc(a.name)} has ${ms.length} finished round${ms.length === 1 ? '' : 's'}${lg ? `, ${lg} of them league week${lg === 1 ? '' : 's'}` : ''}. Which rounds should use the new handicap?</p>
    <div class="opts">
      <button type="button" class="opt" onclick="applyHcp('future')"><b>Future rounds only</b><span>Finished rounds keep the handicap they were scored with. Past results and standings stay the same</span></button>
      <button type="button" class="opt" onclick="applyHcp('all')"><b>All rounds, including past ones</b><span>Rescores every finished round with ${fmt(a.hcp)}. Past results${lg ? ', league weeks and standings' : ''} can change</span></button>
    </div>
    <div><button type="button" class="btn quiet" onclick="ui.hcpAsk=null;render()">Cancel</button></div>
  </div>`;
}
// Weeks scored in the old app saved only the team handicap, and each golfer's handicap
// for those weeks was filled in later from their current one. Before rescoring, work out
// the partner's real handicap that week: of the two readings that reproduce the saved team
// handicap, keep the one that lands on a real handicap (whole or half stroke).
function altSolve(h, known, rule) {           // other golfer's 9-hole handicap, or null
  if (rule === '50') { const y = 2 * h - known; return y >= 0 ? y : null; }
  const hi = (h - .6 * known) / .4, lo = (h - .4 * known) / .6;
  return hi >= known - 1e-9 ? hi : lo >= 0 && lo <= known + 1e-9 ? lo : null;
}
function partnerFromLock(m, t, gid) {
  const other = t.players.find(p => p.gid !== gid);
  if (m.format !== 'alt' || t.players.length !== 2 || !other) return null;
  const f = holeF(m.holes), rec = m.hcps || {}, h = t.hcpLocked, rule = m.rules.altRule;
  const x = (rec[gid] ?? Number(G(gid)?.hcp) ?? 0) * f, y = (rec[other.gid] ?? Number(G(other.gid)?.hcp) ?? 0) * f;
  const [lo, hi] = x < y ? [x, y] : [y, x];
  const now = rule === '50' ? (lo + hi) / 2 : .6 * lo + .4 * hi;
  if (Math.abs(now - h) < .006) return null;                      // recorded values already match
  const off = v => { const z = v / f * 2; return Math.abs(z - Math.round(z)); };
  const xs = altSolve(h, y, rule), ys = altSolve(h, x, rule);      // fix one, solve the other
  if (xs != null && (ys == null || off(xs) <= off(ys))) return null; // partner's recorded value fits
  return ys == null ? null : { gid: other.gid, hcp: r2(ys / f) };
}
window.applyHcp = scope => {
  const a = ui.hcpAsk; if (!a) return; ui.hcpAsk = null;
  commit(st => {
    const x = st.golfers.find(g => g.id === a.id); x.name = a.name; x.hcp = a.hcp;
    if (scope !== 'all') return;
    for (const m of st.matches) {
      if (!m.done || !m.teams.some(t => t.players.some(p => p.gid === a.id))) continue;
      m.hcps ||= {};
      for (const t of m.teams) {
        if (!t.players.some(p => p.gid === a.id) || t.hcpLocked == null) continue;
        const partner = partnerFromLock(m, t, a.id);
        if (partner) m.hcps[partner.gid] = partner.hcp;
        delete t.hcpLocked;
      }
      m.hcps[a.id] = a.hcp;
    }
  }, scope === 'all' ? 'Handicap changed for all rounds' : 'Handicap changed for future rounds');
};
// Golfers with no matches are removed for good. Golfers who have played stay in those
// results (so standings and history don't change) but leave the golfer list and pickers.
window.deleteGolfer = id => {
  const x = G(id); if (!x) return;
  const played = S.matches.filter(m => m.teams.some(t => t.players.some(p => p.gid === id || p.for === id))).length;
  const msg = played
    ? `Delete ${x.name}? They're in ${played} match${played === 1 ? '' : 'es'}. Those results stay as they are, but ${x.name} leaves the golfer list and can't be picked again.`
    : `Delete ${x.name}? This can't be undone.`;
  if (!confirm(msg)) return;
  ui.editGolfer = null;
  commit(st => {
    if (played) { const g = st.golfers.find(g => g.id === id); g.deleted = true; g.active = false; }
    else { st.golfers = st.golfers.filter(g => g.id !== id); st.leagues.forEach(l => { l.golferIds = l.golferIds.filter(g => g !== id); }); }
  }, `${x.name} deleted`).then(ok => ok && route().path === 'golfer' && (location.hash = '#/golfers'));
};
window.toggleActive = id => { ui.editGolfer = null; commit(st => { const x = st.golfers.find(g => g.id === id); x.active = x.active === false; }, 'Saved'); };
function golferView(id) {
  const x = G(id);
  if (!x) return `${back('#/golfers', 'Golfers')}<div class="empty"><h3>Golfer not found</h3></div>`;
  const s = golferStats(id);
  const hist = [...s.rs.map(r => ({ date: r.date, what: `<a href="#/match/${r.m.id}" style="text-decoration:none">${esc(matchTitle(r.m))}</a>`, fmt: FORMATS[r.m.format].name, holes: r.holes, gross: r.gross, net: r.net, place: `${r.place} of ${r.of}` })),
    ...s.man.map(mm => ({ date: mm.date, what: esc(mm.note || 'Past round'), fmt: 'Entered by admin', holes: mm.holes, gross: mm.gross, net: null, place: '', mid: mm.id }))]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return `${back('#/golfers', 'Golfers')}
  <div class="pagehead"><div><h1>${esc(x.name)}</h1><p class="sub meta">${x.deleted ? 'Deleted · ' : x.active === false ? 'Inactive · ' : ''}Handicap ${fmt(x.hcp)} · ${fmt(x.hcp / 2)} for 9 holes</p></div>
    ${isAdmin() && !x.deleted && ui.editGolfer !== id ? `<button class="btn" onclick="ui.editGolfer='${id}';render()">Edit golfer</button>` : ''}</div>
  ${ui.hcpAsk?.id === id ? hcpAskCard() : ui.editGolfer === id ? golferForm(x) : ''}
  <div class="statrow">
    <div class="card stat"><div class="k">Handicap</div><div class="v">${fmt(x.hcp)}</div></div>
    <div class="card stat"><div class="k">Rounds</div><div class="v">${s.rounds}</div></div>
    <div class="card stat"><div class="k">Avg gross, 9 holes</div><div class="v">${fmt(s.avg9, 1)}</div></div>
    <div class="card stat"><div class="k">Best gross, 9 holes</div><div class="v">${fmt(s.best9)}</div></div>
    <div class="card stat"><div class="k">Wins</div><div class="v">${s.wins}</div></div>
  </div>
  <div class="section"><div class="head"><h2>Scores</h2><span class="small muted">Raw gross. Team formats show the team's score</span></div>
  ${hist.length ? `<div class="card flush scroll"><table class="card-table"><thead><tr><th>Date</th><th>Match</th><th>Format</th><th class="r">Holes</th><th class="r">Gross</th><th class="r">Net</th><th class="r">Place</th>${isAdmin() ? '<th></th>' : ''}</tr></thead><tbody>
    ${hist.map(h => `<tr><td class="small" style="white-space:nowrap">${esc(dateLabel(h.date))}</td><td>${h.what}</td><td class="small sub">${esc(h.fmt)}</td><td class="r">${h.holes}</td><td class="r"><span class="cell">${h.gross}</span></td><td class="r">${h.net == null ? '—' : fmt(h.net)}</td><td class="r">${h.place}</td>${isAdmin() ? `<td class="r">${h.mid ? `<button class="btn sm quiet" aria-label="Delete this score" onclick="delManual('${id}','${h.mid}')">${icon('trash')}</button>` : ''}</td>` : ''}</tr>`).join('')}
  </tbody></table></div>` : `<div class="empty"><h3>No rounds yet</h3><p class="small">Scores show up here after each finished match</p></div>`}
  ${isAdmin() ? `<form class="card fields" style="margin-top:16px" onsubmit="addManual(event,'${id}')"><h3 style="grid-column:1/-1">Add a past score</h3>
    <label class="field"><span>Date</span><input class="input" type="date" name="date" value="${today()}" required></label>
    <label class="field"><span>Holes</span><select class="input" name="holes"><option value="9">9</option><option value="18">18</option></select></label>
    <label class="field"><span>Gross</span><input class="input mono" type="number" name="gross" min="1" max="200" required inputmode="numeric"></label>
    <label class="field"><span>Note</span><input class="input" name="note" placeholder="Course or event" autocomplete="off"></label>
    <div style="grid-column:1/-1"><button class="btn">Add score</button></div></form>` : ''}</div>`;
}
window.addManual = (e, id) => {
  e.preventDefault(); const f = new FormData(e.target);
  const rec = { id: uid('s'), date: String(f.get('date')), holes: Number(f.get('holes')), gross: parseInt(f.get('gross'), 10), note: String(f.get('note') || '').trim() };
  if (isNaN(rec.gross)) return;
  commit(st => { st.golfers.find(g => g.id === id).manual.push(rec); }, 'Score added');
};
window.delManual = (id, sid) => { if (confirm('Delete this score?')) commit(st => { const x = st.golfers.find(g => g.id === id); x.manual = x.manual.filter(m => m.id !== sid); }, 'Score deleted'); };

// ---------- settings ----------
function settings() {
  const s = S.settings, ad = isAdmin(), dis = ad ? '' : 'disabled';
  const sel = (key, opts) => `<select class="input" ${dis} onchange="setSetting('${key}',this.value)">${opts.map(([v, l]) => `<option value="${v}" ${String(s[key]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const pct = (path, val) => `<input class="input mono" type="number" min="0" max="100" step="1" inputmode="numeric" ${dis} value="${val}" onchange="setSetting('${path}',this.value)">`;
  return `<div class="pagehead"><div><h1>Settings</h1><p class="sub meta">Defaults for new matches and leagues. Anyone can see them; changes need the admin password</p></div></div>
  ${ad ? `<div class="card row" style="margin-bottom:24px">${icon('unlock')}<div class="grow" style="flex:1"><h3>Admin unlocked</h3><p class="small sub">You can edit golfers, handicaps and settings, reopen finished matches and delete things</p></div><button class="btn" onclick="lockAdmin()">${icon('lock')}Lock</button></div>`
    : `<form class="card stack" style="gap:12px;margin-bottom:24px" onsubmit="unlock(event)"><div class="row">${icon('lock')}<h3>Admin</h3></div>
      <label class="field" style="max-width:320px"><span>Password</span><input class="input" id="pw" type="password" autocomplete="current-password" inputmode="numeric" aria-describedby="pwerr"></label>
      <p id="pwerr" class="err" role="alert">${ui.pwErr ? esc(ui.pwErr) : ''}</p><div><button class="btn primary">Unlock</button></div></form>`}
  <div class="stack" style="gap:24px">
    <div class="card fields"><h2 style="grid-column:1/-1">General</h2>
      <label class="field"><span>Site name</span><input class="input" ${dis} value="${esc(s.title)}" onchange="setSetting('title',this.value)"></label>
      <label class="field"><span>Default holes</span>${sel('holes', [[9, '9 holes'], [18, '18 holes']])}</label>
      <label class="field"><span>Default scoring</span>${sel('hcpMode', [['net', 'Net (with handicaps)'], ['gross', 'Gross']])}</label>
      <label class="field"><span>Handicap decimals</span>${sel('rounding', [['exact', 'Keep decimals'], ['round', 'Round to whole strokes']])}</label>
    </div>
    <div class="card stack" style="gap:16px"><h2>Handicap allowances</h2><p class="small sub">How each format turns golfers' handicaps into strokes. Defaults follow the World Handicap System; 3-person scramble has no official number. New matches copy these, so finished rounds never change</p>
      <div class="fields">
        <label class="field"><span>Alternate shot</span>${sel('altRule', [['6040', '60% low + 40% high'], ['50', '50% of combined']])}</label>
        <label class="field"><span>Best ball, % of each</span>${pct('bestball', s.bestball)}</label>
        <label class="field"><span>Stroke play, % of handicap</span>${pct('stroke', s.stroke)}</label>
      </div>
      ${[2, 3, 4].map(n => `<div class="stack" style="gap:6px"><span class="small" style="font-weight:500">Scramble, ${n} golfers <span class="muted" style="font-weight:400">(lowest handicap first)</span></span><div class="row" style="gap:8px">${(s.scramble[n] || []).map((v, i) => `<div style="width:84px">${pct(`scramble.${n}.${i}`, v)}</div>`).join('')}<span class="small muted">%</span></div></div>`).join('')}
    </div>
    <div class="card stack" style="gap:12px"><h2>GSPro live scoring</h2>
      <p class="small sub">A small program on the sim PC reads GSPro's log and sends each player's hole scores here as they finish. Turn it on for a match from that match's page</p>
      ${ad ? `<ol class="small" style="margin:0;padding-left:20px;display:grid;gap:4px"><li>On the sim PC, download the connector below and save it anywhere, like the Desktop</li><li>Double-click it. If Windows warns about it, choose More info, then Run anyway</li><li>Leave its window open while you play. It shows each update it sends</li></ol>
        <div><button class="btn primary" onclick="downloadConnector()">Download GSPro connector</button></div>
        <p class="hint">It has this site's admin password in it, so keep it on the sim PC</p>` : '<p class="hint">An admin downloads the connector after unlocking</p>'}
    </div>
    <div class="card row"><div style="flex:1"><h3>Backup</h3><p class="small sub">Download everything as one file</p></div><button class="btn" onclick="downloadBackup()">Download</button>${ad ? `<button class="btn" onclick="document.getElementById('restore').click()">Restore</button><input id="restore" type="file" accept="application/json" hidden onchange="restore(this)">` : ''}</div>
    <p class="sync">${ui.lastSync ? 'Synced ' + ui.lastSync.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ui.error ? 'Offline, showing saved copy' : ''} · rev ${REV}</p>
  </div>`;
}
window.setSetting = (path, v) => commit(st => {
  const s = st.settings, p = path.split('.');
  if (p[0] === 'scramble') { s.scramble[p[1]][Number(p[2])] = Math.max(0, Math.min(100, parseFloat(v) || 0)); return; }
  if (['holes', 'bestball', 'stroke'].includes(p[0])) s[p[0]] = Math.max(0, parseFloat(v) || 0);
  else s[p[0]] = String(v).trim() || DEFAULT_SETTINGS[p[0]];
}, 'Saved');
window.unlock = async e => {
  e.preventDefault(); const pw = $('#pw').value.trim(); if (!pw) return;
  try {
    const r = await fetch('api/auth', { method: 'POST', headers: { 'x-admin-pass': pw } });
    if (r.ok) {
      setPass(pw); ui.pwErr = null; toast('Admin unlocked');
      // First unlock on a brand-new site saves the starting golfer list
      if (REV === 0 && !ui.error) await commit(() => { }, 'Golfers saved. Ready to play');
    }
    else ui.pwErr = r.status === 401 ? 'Wrong password' : 'Could not check the password. Try again';
  } catch (x) { ui.pwErr = 'You seem to be offline'; }
  render();
};
window.lockAdmin = () => { setPass(null); render(); toast('Locked'); };
// The connector: one double-clickable .cmd (a batch header that runs the PowerShell below it),
// so nothing needs installing on the sim PC. It sends only the scoring lines of the current round.
window.downloadConnector = () => {
  if (!PASS) return;
  const site = location.origin, q = s => String(s).replace(/'/g, "''");
  const ps = [
    "<# : batch launcher",
    "@echo off",
    "title GSPro live scoring",
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((Get-Content -LiteralPath '%~f0') -join [char]10)"`,
    "pause",
    "goto :EOF",
    ": end batch / begin powershell #>",
    `$Site = '${q(site)}'`,
    `$Pass = '${q(PASS)}'`,
    `$Relevant = '${q(GSPRO_RELEVANT)}'`,
    "$Dir = Join-Path $env:USERPROFILE 'AppData\\LocalLow\\GSPro\\GSPro'",
    "function Get-GsproLog { Get-ChildItem -LiteralPath $Dir -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -in @('output_log.txt','Player.log') } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }",
    "$buf = New-Object System.Collections.Generic.List[string]",
    "$file = $null; $pos = 0; $carry = ''; $dirty = $false; $lastPost = [datetime]::MinValue; $waiting = $false",
    "Write-Host \"GSPro live scoring for $Site\" -ForegroundColor Green",
    "Write-Host 'Leave this window open while you play. Close it when you are done.'",
    "while ($true) {",
    "  $log = Get-GsproLog",
    "  if (-not $log) { if (-not $waiting) { Write-Host \"Waiting for GSPro to start (looking in $Dir)\"; $waiting = $true }; Start-Sleep -Seconds 5; continue }",
    "  $waiting = $false",
    "  if ($file -ne $log.FullName) { $file = $log.FullName; $pos = 0; $carry = ''; $buf.Clear(); Write-Host \"Reading $file\" }",
    "  if ($log.Length -lt $pos) { $pos = 0; $carry = ''; $buf.Clear(); Write-Host 'GSPro restarted' }",
    "  if ($log.Length -gt $pos) {",
    "    try {",
    "      $fs = [System.IO.File]::Open($file, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]'ReadWrite, Delete')",
    "      try { [void]$fs.Seek($pos, [System.IO.SeekOrigin]::Begin); $sr = New-Object System.IO.StreamReader($fs); $text = $sr.ReadToEnd(); $pos = $fs.Position } finally { $fs.Close() }",
    "      $parts = ($carry + $text) -split \"\`r?\`n\"",
    "      $carry = $parts[-1]",
    "      for ($i = 0; $i -lt $parts.Length - 1; $i++) {",
    "        $l = $parts[$i].Trim()",
    "        if ($l -match '^Selected Course:') { $buf.Clear() }",
    "        if ($l -match $Relevant) { $buf.Add($l); $dirty = $true }",
    "      }",
    "    } catch { Write-Host \"Could not read the GSPro log: $($_.Exception.Message)\" -ForegroundColor Yellow }",
    "  }",
    "  if ($dirty -and ((Get-Date) - $lastPost).TotalSeconds -ge 3) {",
    "    $lastPost = Get-Date",
    "    try {",
    "      $body = @{ lines = $buf.ToArray() } | ConvertTo-Json -Compress",
    "      $r = Invoke-RestMethod -Uri \"$Site/api/gspro\" -Method Post -Headers @{ 'x-admin-pass' = $Pass } -ContentType 'application/json; charset=utf-8' -Body $body -TimeoutSec 20",
    "      $dirty = $false",
    "      $when = (Get-Date).ToString('h:mm:ss tt')",
    "      if (-not $r.linked) { Write-Host \"$when  GSPro is being read, but no match is set to score from GSPro. Turn it on from the match page\" -ForegroundColor Yellow }",
    "      elseif ($r.changed) { Write-Host \"$when  Scores updated for $($r.match)\" -ForegroundColor Green }",
    "      else { Write-Host \"$when  Up to date ($($r.match))\" }",
    "    } catch { Write-Host \"Could not reach the site: $($_.Exception.Message). Will retry\" -ForegroundColor Yellow }",
    "  }",
    "  Start-Sleep -Seconds 1",
    "}",
  ].join('\r\n') + '\r\n';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ps], { type: 'application/octet-stream' }));
  a.download = (S.settings.title || 'Golf').replace(/[^A-Za-z0-9]+/g, '-') + '-GSPro-Connector.cmd'; a.click();
  toast('Connector downloaded');
};
window.downloadBackup = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' })); a.download = `golf-sim-backup-${today()}.json`; a.click(); };
window.restore = inp => {
  const f = inp.files[0]; if (!f) return; const rd = new FileReader();
  rd.onload = () => { try { const d = normalize(JSON.parse(rd.result)); if (!Array.isArray(d.golfers)) throw 0; if (confirm('Replace everything with this backup?')) commit(st => { Object.assign(st, d); }, 'Backup restored'); } catch (x) { toast('That file is not a backup from this app'); } };
  rd.readAsText(f); inp.value = '';
};

// ---------- boot ----------
(async function boot() {
  if (/^#admin\b/.test(location.hash)) history.replaceState(null, '', '#/settings');
  document.body.classList.toggle('admin', isAdmin());
  try { const c = JSON.parse(localStorage.getItem('mgs.cache')); if (c?.state) { S = normalize(c.state); REV = c.rev; } } catch (e) { }
  lastPath = route().path; render();
  await load(); render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
})();
