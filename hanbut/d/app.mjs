import { encode, decode, withEntry, normalizeName, strip } from './chain.mjs';
import { dayNumber, boardFor, puzzle, createPlay, follow, undo, restart, canStep, nextNumber, isComplete } from './rules.mjs';
import { brush, soften } from './brush.mjs';
import { GA_ID } from './config.js';

const $ = s => document.querySelector(s);
const KEY = 'hanbut-web-v1';
const APP_STORE = 'https://apps.apple.com/app/id6815544432';
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.solkim.hanbut';
const INK = '#252B27', GRID = '#D4D6C9', WALL = '#737C64', PAPER = '#F6F2E8', NUM = '#30352E', RING = '#A6AB97', SEAL = '#9F493A';

const korean = /^ko\b/i.test(navigator.language || '');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const T = korean ? {
  day: n => `한붓 #${n}`, start: '시작', undo: '되돌리기', restart: '처음부터', next: n => `다음 ${n}`,
  flawless: '일필휘지', send: '보내기', getApp: '앱 받기', openApp: '앱에서 열기', copied: '복사됨',
  name: '이름', me: '나', friend: '친구', board: '오늘의 한붓', today: n => `오늘의 한붓 #${n}`,
  share: (n, time, flawless) => `한붓 #${n} · ${time}${flawless ? ' 🖌️ 일필휘지' : ''}`,
  rank: (rank, of) => `👥 ${of}명 중 ${rank}등`
} : {
  day: n => `Hanbut #${n}`, start: 'Start', undo: 'Undo', restart: 'Start over', next: n => `Next ${n}`,
  flawless: 'Flawless', send: 'Send', getApp: 'Get the app', openApp: 'Open in app', copied: 'Copied',
  name: 'Name', me: 'Me', friend: 'Friend', board: "Today's Hanbut", today: n => `Today's Hanbut #${n}`,
  share: (n, time, flawless) => `Hanbut #${n} · ${time}${flawless ? ' 🖌️ flawless' : ''}`,
  rank: (rank, of) => `👥 #${rank} of ${of}`
};

// ---------- analytics ----------
if (GA_ID) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  // The query carries friends' names, so only the bare page address is reported.
  window.gtag('config', GA_ID, { page_location: location.origin + location.pathname });
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
  document.head.append(s);
}
function track(name, params = {}) {
  (window.hanbutEvents ||= []).push([name, params]);
  if (GA_ID && window.gtag) window.gtag('event', name, params);
}

// ---------- state ----------
const today = dayNumber();
const raw = new URLSearchParams(location.search).get('r');
const chain = raw ? decode(raw) : null;
// A friend's link opens the friend's board: an earlier day when it was opened late, or tomorrow where the friend's
// calendar is ahead. Without a link (or with a broken one) the page is today's.
const linkDay = chain && chain.entries.length > 0 && chain.day >= 1 && chain.day <= today + 1 ? chain.day : null;
const day = linkDay ?? today;
const withFriends = linkDay !== null;
const shareBase = new URL('./', location.href).href;

const profile = readProfile();
let store = profile.days[day] ||= {};

let board = null, play = null, times = [], state = 'loading', pointerId = null, ticker = 0;

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s && typeof s === 'object' ? s : {}; } catch { return {}; }
}
// Saved as { name, days: { [day]: { result, play } } }, the newest 14 days. The first pages kept one day as
// { day, name, result, play }; that day is carried over.
function readProfile() {
  const s = load();
  const days = s.days && typeof s.days === 'object' && !Array.isArray(s.days) ? s.days : {};
  if (Number.isInteger(s.day) && (s.result || s.play) && !days[s.day]) days[s.day] = { result: s.result, play: s.play };
  return { name: typeof s.name === 'string' ? normalizeName(s.name) : '', days };
}
function save() {
  const days = {};
  Object.keys(profile.days).map(Number).filter(d => Number.isInteger(d) && (profile.days[d]?.result || profile.days[d]?.play))
    .sort((a, b) => b - a).slice(0, 14).forEach(d => { days[d] = profile.days[d]; });
  try { localStorage.setItem(KEY, JSON.stringify({ name: profile.name, days })); } catch {}
}

// The clock runs only while the board is in play and the page is visible.
const clock = {
  acc: 0, since: null, running: false,
  start(acc = 0) { this.acc = acc; this.running = true; this.since = document.hidden ? null : performance.now(); },
  ms() { return this.acc + (this.since !== null ? performance.now() - this.since : 0); },
  pause() { if (this.since !== null) { this.acc += performance.now() - this.since; this.since = null; } },
  resume() { if (this.running && this.since === null && !document.hidden) this.since = performance.now(); },
  stop() { this.pause(); this.running = false; return this.acc; }
};

export const formatTime = seconds => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

// Stroke weight per cell from the time since the previous cell: 15 slow and heavy, 0 quick and light.
const weight = ms => ms <= 60 ? 0 : ms >= 700 ? 15 : Math.round((ms - 60) / 640 * 15);
function rhythmOf(t) {
  const r = t.map((at, i) => i ? weight(at - t[i - 1]) : 0);
  if (r.length) r[0] = r.length > 1 ? r[1] : 8;
  return r;
}

// ---------- seals and rows ----------
function seal(name, big) {
  const el = document.createElement('span');
  const chars = Array.from(name || '');
  el.className = 'seal' + (big ? ' big' : '');
  el.setAttribute('aria-hidden', 'true');
  if (!big) { el.textContent = chars[0] || '·'; return el; }
  el.dataset.len = String(Math.max(1, chars.length));
  const hangul = chars.length === 2 && /[ᄀ-ᇿ㄰-㆏가-힯一-鿿]/.test(name);
  const lines = chars.length <= 1 ? [chars[0] || '·'] : chars.length === 2 ? (hangul ? chars : [name]) : [chars.slice(0, 2).join(''), chars.slice(2).join('')];
  for (const line of lines) { const s = document.createElement('span'); s.textContent = line; el.append(s); }
  return el;
}

function row(entry, { rank, me } = {}) {
  const li = document.createElement('li');
  li.className = 'row' + (me ? ' me' : '') + (rank ? ' ranked' : '');
  if (rank) { const r = document.createElement('span'); r.className = 'rank'; r.textContent = rank; li.append(r); }
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = entry.name || (me ? T.me : T.friend);
  const time = document.createElement('span');
  time.className = 'time';
  time.textContent = formatTime(entry.seconds);
  const mark = document.createElement('span');
  mark.className = 'mark';
  if (entry.flawless) { mark.textContent = '🖌️'; mark.title = T.flawless; }
  li.append(seal(entry.name || (me ? T.me : ''), false), who, time, mark);
  return li;
}

const bySeconds = (a, b) => Math.floor(a.seconds) - Math.floor(b.seconds);

// A result card: the day, the time, the seal and the rhythm as one brush stroke.
function fillCard(prefix, entry) {
  $(`#${prefix}-day`).textContent = T.day(day);
  $(`#${prefix}-time`).textContent = formatTime(entry.seconds);
  const chip = $(`#${prefix}-chip`);
  chip.hidden = !entry.flawless;
  chip.textContent = '🖌️ ' + T.flawless;
  const slot = $(`#${prefix}-seal`);
  slot.replaceChildren();
  if (entry.name) slot.append(seal(entry.name, true));
  $(`#${prefix}-foot`).hidden = !entry.flawless && !entry.name;
  const canvas = $(`#${prefix}-stroke`);
  canvas.hidden = !entry.rhythm?.length;
  canvas.rhythm = entry.rhythm || [];
  requestAnimationFrame(() => drawRhythm(canvas));
}

function drawRhythm(canvas) {
  const r = canvas.rhythm;
  if (!r?.length || canvas.hidden) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const width = Math.max(22, Math.min(34, w * 0.085)), x0 = width * 0.7, x1 = w - width * 0.7, sub = 6;
  // A light blur over neighbouring cells reads as a hand easing on and off the brush, not as jitter.
  const soft = r.map((_, i) => {
    let sum = 0, total = 0;
    for (let k = -2; k <= 2; k++) if (r[i + k] !== undefined) { sum += r[i + k] * (3 - Math.abs(k)); total += 3 - Math.abs(k); }
    return sum / total;
  });
  const press = i => 0.35 + soft[Math.min(soft.length - 1, i)] / 15 * 0.85;
  const pts = [], steps = Math.max(1, (r.length - 1) * sub);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, f = t * (r.length - 1), a = Math.floor(f), u = (1 - Math.cos((f - a) * Math.PI)) / 2;
    pts.push({ x: x0 + (x1 - x0) * t, y: h / 2 + Math.sin(t * Math.PI * 1.6 + 0.4) * h * 0.11, p: press(a) * (1 - u) + press(a + 1) * u });
  }
  brush(g, pts, { width, opacity: 0.86, seed: 7 });
}

// ---------- board drawing ----------
const canvas = $('#board'), ctx = canvas.getContext('2d');
let view = { w: 0, dpr: 1 };

function resizeBoard() {
  const w = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
  if (!w || (w === view.w && dpr === view.dpr)) return;
  view = { w, dpr };
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * dpr);
  layers.clear();
  paint();
}

let frame = 0;
const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); }); };

function line(x1, y1, x2, y2, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function paint() {
  if (!board || !view.w) return;
  const { w: W, dpr } = view, n = board.size, c = W / n;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const edge = 0.75;
  for (let i = 0; i <= n; i++) {
    const at = Math.min(W - edge, Math.max(edge, i * c)), outer = i === 0 || i === n;
    line(at, edge, at, W - edge, GRID, outer ? 1.5 : 0.65);
    line(edge, at, W - edge, at, GRID, outer ? 1.5 : 0.65);
  }
  if (state === 'arrive' || !play) return;
  drawInk(play.path, n, c);
  const inset = Math.max(5, c * 0.1);
  for (let r = 0; r < n; r++) for (let col = 0; col < n - 1; col++) if (board.hWalls[r * (n - 1) + col]) {
    const x = (col + 1) * c; line(x, r * c + inset, x, (r + 1) * c - inset, PAPER, 7); line(x, r * c + inset, x, (r + 1) * c - inset, WALL, 2.8);
  }
  for (let r = 0; r < n - 1; r++) for (let col = 0; col < n; col++) if (board.vWalls[r * n + col]) {
    const y = (r + 1) * c; line(col * c + inset, y, (col + 1) * c - inset, y, PAPER, 7); line(col * c + inset, y, (col + 1) * c - inset, y, WALL, 2.8);
  }
  const radius = Math.min(22, c * 0.28), font = Math.max(15, Math.min(22, c * 0.29)), onPath = new Set(play.path);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${font}px Pretendard, -apple-system, system-ui, sans-serif`;
  board.numbers.forEach((num, i) => {
    if (!num) return;
    const x = (i % n + 0.5) * c, y = (Math.floor(i / n) + 0.5) * c, ring = onPath.has(i) ? 2 : 1.2;
    ctx.fillStyle = num === 1 ? SEAL : onPath.has(i) ? NUM : RING;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.beginPath(); ctx.arc(x, y, radius - ring, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = NUM;
    ctx.fillText(String(num), x, y + font * 0.04);
  });
}

// The path is one brush stroke through the cell centres. brush() lays a stamp every 1.25px, which is too
// slow to repeat for a whole 7×7 path on every move, so the stroke is cached in per-cell pieces. Each piece
// holds exactly the stamps brush() would draw there in one pass (same travel, same taper), and ink of one
// colour composites the same in any order, so the pieces add up to the single-pass stroke.
const layers = new Map(), STOP = Symbol('stop');
const pressure = w => 0.74 + w / 15 * 0.44;

function onlyStamps(target, edgeAlpha, from, to) {
  let n = -1, on = false;
  return {
    save() { target.save(); },
    restore() { target.restore(); },
    set fillStyle(v) { target.fillStyle = v; },
    set globalAlpha(a) {
      if (a === edgeAlpha) { n++; if (n >= to) throw STOP; on = n >= from; }
      if (on) target.globalAlpha = a;
    },
    beginPath() { if (on) target.beginPath(); },
    ellipse(x, y, rx, ry, rot, a0, a1) { if (on) target.ellipse(x, y, rx, ry, rot, a0, a1); },
    fill() { if (on) target.fill(); }
  };
}

function drawInk(path, n, c) {
  if (!path.length) return;
  const { dpr } = view, rhythm = rhythmOf(times.slice(0, path.length));
  const opts = { width: c * 0.38, opacity: 0.86, seed: 13 };
  const p = i => pressure(rhythm[i] ?? 8);
  const centers = path.map((cell, i) => ({ x: (cell % n + 0.5) * c, y: (Math.floor(cell / n) + 0.5) * c, p: p(i) }));
  if (path.length === 1) { brush(ctx, centers, opts); return; }
  const S = soften(centers), L = S.length, m = path.length;
  const before = [0];
  for (let i = 1; i < L; i++) before[i] = before[i - 1] + Math.max(1, Math.ceil(Math.hypot(S[i].x - S[i - 1].x, S[i].y - S[i - 1].y) / 1.25));
  const margin = opts.width * 0.8 + 4, used = new Set();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let j = 1; j < m; j++) {
    const last = j === m - 1, s0 = last ? L - 1 : 8 * (j - 1) + 1, s1 = last ? L - 1 : 8 * j;
    const key = `${j}|${path.slice(0, j + 2).join(',')}|${p(j - 1)},${p(j)}|${last ? 1 : 0}`;
    used.add(key);
    let layer = layers.get(key);
    if (layer) { layers.delete(key); layers.set(key, layer); }
    else {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = s0 - 1; i <= s1; i++) { x0 = Math.min(x0, S[i].x); y0 = Math.min(y0, S[i].y); x1 = Math.max(x1, S[i].x); y1 = Math.max(y1, S[i].y); }
      const bx = Math.floor((x0 - margin) * dpr), by = Math.floor((y0 - margin) * dpr);
      const piece = document.createElement('canvas');
      piece.width = Math.ceil((x1 + margin) * dpr) - bx; piece.height = Math.ceil((y1 + margin) * dpr) - by;
      const g = piece.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, -bx, -by);
      try { brush(onlyStamps(g, opts.opacity * 0.025, before[s0 - 1], before[s1]), last ? S : S.slice(0, s1 + 2), opts); }
      catch (e) { if (e !== STOP) throw e; g.restore(); }
      layer = { piece, bx, by };
      layers.set(key, layer);
    }
    ctx.drawImage(layer.piece, layer.bx, layer.by);
  }
  ctx.restore();
  if (layers.size > 240) for (const key of layers.keys()) { if (layers.size <= 120) break; if (!used.has(key)) layers.delete(key); }
}

// ---------- play ----------
function cellAt(e) {
  const r = canvas.getBoundingClientRect(), n = board.size;
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return -1;
  return Math.floor(y * n) * n + Math.floor(x * n);
}

function moved(before) {
  const path = play.path;
  let keep = 0;
  while (keep < before.length && keep < path.length && before[keep] === path[keep]) keep++;
  times.length = keep;
  const now = clock.ms(), prev = keep ? times[keep - 1] : now, added = path.length - keep;
  // Cells crossed in one move share its time evenly, so a quick sweep stays light.
  for (let q = 1; q <= added; q++) times.push(prev + (now - prev) * q / added);
  if (play.done) return finish();
  keepProgress();
  updatePlay();
  schedule();
}

function act(e) {
  if (!play || play.done) return;
  const before = play.path.slice();
  let changed = false;
  // pointerdown has no coalesced list in Chrome; moves may carry several points since the last frame.
  const list = e.type === 'pointermove' ? e.getCoalescedEvents?.() : null;
  for (const ev of list?.length ? list : [e]) {
    const cell = cellAt(ev);
    if (cell >= 0 && follow(play, cell)) changed = true;
    if (play.done) break;
  }
  if (changed) moved(before);
}

canvas.addEventListener('pointerdown', e => {
  if (state !== 'play' || pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
  pointerId = e.pointerId;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  e.preventDefault();
  act(e);
});
canvas.addEventListener('pointermove', e => { if (e.pointerId === pointerId) act(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(type, e => { if (e.pointerId === pointerId) { pointerId = null; keepProgress(); } });
// No page scroll, pull-to-refresh or long-press menu while the brush is down.
for (const type of ['touchstart', 'touchmove'])
  canvas.addEventListener(type, e => { if (state === 'play') e.preventDefault(); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('keydown', e => {
  if (state !== 'play' || !play || play.done) return;
  const n = board.size, delta = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (delta === undefined) return;
  e.preventDefault();
  const head = play.path.at(-1) ?? board.numbers.indexOf(1), dest = play.path.length ? head + delta : head;
  if (dest < 0 || dest >= board.total || (Math.abs(delta) === 1 && Math.floor(dest / n) !== Math.floor(head / n))) return;
  const before = play.path.slice();
  if (follow(play, dest)) moved(before);
});

$('#undo').addEventListener('click', () => {
  if (state === 'play' && undo(play)) { times.length = play.path.length; keepProgress(); updatePlay(); schedule(); }
});
$('#restart').addEventListener('click', () => {
  if (state === 'play' && play.path.length && restart(play)) { times.length = 0; keepProgress(); updatePlay(); schedule(); }
});

function updatePlay() {
  $('#next').textContent = T.next(nextNumber(board, play.path));
  $('#undo').disabled = $('#restart').disabled = play.path.length === 0;
}

function tick() {
  $('#clock').textContent = formatTime(clock.ms() / 1000);
}

function keepProgress() {
  if (state !== 'play' || !play || play.done) return;
  store.play = { ms: Math.round(clock.ms()), path: play.path.slice(), times: times.map(Math.round), removed: play.removed };
  save();
}

function begin(saved) {
  play = createPlay(board);
  times = [];
  if (saved) {
    for (const cell of Array.isArray(saved.path) ? saved.path : []) {
      if (!canStep(board, play.path, cell)) break;
      play.path.push(cell);
    }
    if (isComplete(board, play.path)) play.path.pop();
    times = play.path.map((_, i) => Number(saved.times?.[i]) || 0);
    play.removed = Math.max(0, Number(saved.removed) || 0);
  }
  clock.start(saved ? Math.max(0, Number(saved.ms) || 0) : 0);
  setState('play');
  updatePlay();
  tick();
  clearInterval(ticker);
  let beat = 0;
  ticker = setInterval(() => { tick(); if (++beat % 8 === 0) keepProgress(); }, 250);
  keepProgress();
  canvas.focus({ preventScroll: true });
  schedule();
}

function finish() {
  clearInterval(ticker);
  const ms = clock.stop(), seconds = ms / 1000;
  store.result = { seconds: Math.round(seconds * 100) / 100, flawless: play.removed === 0, rhythm: rhythmOf(times) };
  delete store.play;
  save();
  track('web_complete', { seconds: Math.floor(seconds), flawless: store.result.flawless });
  tick();
  paint();
  $('#next').textContent = '';
  setTimeout(showDone, reduced ? 350 : 900);
}

// ---------- screens ----------
function setState(next) {
  state = next;
  document.body.dataset.state = next;
  $('#game').hidden = next === 'done';
  $('#done').hidden = next !== 'done';
  $('#chain').hidden = next !== 'arrive' || !chain || !chain.entries.length;
  $('#clock').hidden = next !== 'play';
  $('#controls').hidden = next !== 'play';
  $('#start').hidden = next !== 'arrive';
  $('#bar').hidden = next === 'arrive' && withFriends;
  $('#bar-day').textContent = next === 'play' ? `#${day}` : T.day(day);
  $('#today').hidden = next !== 'done' || day === today;
  canvas.tabIndex = next === 'play' ? 0 : -1;
  canvas.setAttribute('aria-label', next === 'play' ? T.board : '');
  openAppLink();
  schedule();
}

function showArrive() {
  const rows = $('#chain-rows');
  rows.replaceChildren();
  if (withFriends) {
    const entries = chain.entries, lead = entries[entries.length - 1];
    $('#lead').hidden = false;
    $('#chain-day').hidden = true;
    fillCard('lead', lead);
    for (const e of entries.slice(0, -1).sort(bySeconds)) rows.append(row(e));
  } else if (chain && chain.entries.length) {
    $('#lead').hidden = true;
    $('#chain-day').hidden = false;
    $('#chain-day').textContent = T.day(chain.day);
    for (const e of chain.entries.slice().sort(bySeconds)) rows.append(row(e));
  }
  setState('arrive');
}

function myEntry() {
  const r = store.result;
  return { name: profile.name || '', seconds: Math.floor(r.seconds), flawless: !!r.flawless, hint: false, rhythm: Array.isArray(r.rhythm) ? r.rhythm : [] };
}
const friends = () => withFriends ? chain.entries.filter(e => !profile.name || e.name !== profile.name) : [];
const sharedChain = () => withEntry(withFriends ? chain : { day, entries: [] }, myEntry());

function showDone() {
  setState('done');
  renderDone();
}

// Friends' entries and mine, fastest first; a flawless run goes first on ties, and mine after an equal friend.
function standings() {
  const others = friends();
  if (!others.length) return [];
  const all = others.map(e => ({ e, me: false })).concat([{ e: myEntry(), me: true }]);
  all.sort((a, b) => bySeconds(a.e, b.e) || (b.e.flawless ? 1 : 0) - (a.e.flawless ? 1 : 0) || (a.me ? 1 : 0) - (b.me ? 1 : 0));
  return all;
}

// What is sent with the link: the day and time, the stroke as bars, and my place among friends.
function shareText() {
  const r = store.result, lines = [T.share(day, formatTime(r.seconds), r.flawless)];
  const bars = strip(r.rhythm);
  if (bars) lines.push(bars);
  const all = standings();
  if (all.length > 1) lines.push(T.rank(all.findIndex(x => x.me) + 1, all.length));
  return lines.join('\n');
}

function renderDone() {
  const me = myEntry();
  fillCard('done', me);
  const all = standings(), list = $('#ranking');
  list.replaceChildren();
  list.hidden = all.length === 0;
  all.forEach((x, i) => list.append(row(x.e, { rank: i + 1, me: x.me })));
  $('#send').textContent = T.send;
  openAppLink();
}

function openAppLink() {
  const a = $('#open-app');
  const payload = state === 'done' && store.result ? encode(sharedChain()) : chain ? raw : '';
  a.href = 'hanbut://daily' + (payload ? '?r=' + payload : '');
  // The app opens today's board or an earlier day (in 지난 한붓) from a link, but not a day ahead.
  a.hidden = state === 'play' || state === 'loading' || day > today;
}

// ---------- sending and the app ----------
const nameInput = $('#name');
function clipName() {
  const points = Array.from(nameInput.value);
  let cut = points;
  while (cut.length > 4 || new TextEncoder().encode(cut.join('')).length > 12) cut = cut.slice(0, -1);
  if (cut.length !== points.length) nameInput.value = cut.join('');
}
nameInput.addEventListener('input', e => { if (!e.isComposing) clipName(); });
nameInput.addEventListener('compositionend', clipName);
$('#name-form').addEventListener('submit', e => { e.preventDefault(); send(); });
$('#send').addEventListener('click', send);

async function send() {
  if (!store.result) return;
  if (!profile.name) {
    const form = $('#name-form');
    if (form.hidden) { form.hidden = false; nameInput.focus(); return; }
    const name = normalizeName(nameInput.value);
    if (!name) { nameInput.focus(); form.classList.remove('nudge'); void form.offsetWidth; form.classList.add('nudge'); return; }
    profile.name = name;
    save();
    form.hidden = true;
    nameInput.blur();
    renderDone();
  }
  const url = shareBase + '?r=' + encode(sharedChain());
  const text = shareText();
  if (navigator.share) {
    try { await navigator.share({ text, url }); track('web_share', { method: 'share' }); return; }
    catch (e) { if (e?.name === 'AbortError') return; }
  }
  if (await copy(text + '\n' + url)) {
    track('web_share', { method: 'copy' });
    const b = $('#send');
    b.textContent = T.copied;
    setTimeout(() => { b.textContent = T.send; }, 1800);
  }
}

async function copy(value) {
  try { await navigator.clipboard.writeText(value); return true; } catch {}
  const area = document.createElement('textarea');
  area.value = value; area.setAttribute('readonly', ''); area.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
  document.body.append(area); area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  area.remove();
  return ok;
}

function storeLinks() {
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const link = (href, label, storeName, cls) => {
    const a = document.createElement('a');
    a.href = href; a.textContent = label; a.className = cls; a.rel = 'noopener';
    a.addEventListener('click', () => track('app_cta', { store: storeName }));
    return a;
  };
  const slot = $('#get-app');
  if (ios) slot.append(link(APP_STORE, T.getApp, 'app_store', 'secondary'));
  else if (android) slot.append(link(GOOGLE_PLAY, T.getApp, 'google_play', 'secondary'));
  else {
    slot.classList.add('both');
    slot.append(link(APP_STORE, 'App Store', 'app_store', 'secondary'), link(GOOGLE_PLAY, 'Google Play', 'google_play', 'secondary'));
  }
}

$('#open-app').addEventListener('click', () => track('app_open_link'));

$('#start').addEventListener('click', () => {
  if (dayNumber() !== today) { location.reload(); return; }
  track('web_start');
  begin(null);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clock.pause(); keepProgress(); return; }
  clock.resume();
  if (state !== 'play' && dayNumber() !== today) location.reload();
});
window.addEventListener('pagehide', keepProgress);
window.addEventListener('resize', () => { for (const c of document.querySelectorAll('canvas.stroke')) drawRhythm(c); });
new ResizeObserver(resizeBoard).observe($('#board-wrap'));

// ---------- start ----------
async function init() {
  document.documentElement.lang = korean ? 'ko' : 'en';
  $('#start').textContent = T.start;
  $('#undo').querySelector('span:last-child').textContent = T.undo;
  $('#restart').querySelector('span:last-child').textContent = T.restart;
  $('#open-app').textContent = T.openApp;
  $('#today').textContent = T.today(today);
  $('#today').href = shareBase;
  nameInput.placeholder = T.name;
  nameInput.setAttribute('aria-label', T.name);
  storeLinks();
  if (raw) track('link_open', { chain_size: chain ? chain.entries.length : 0, same_day: !!chain && chain.day === today });
  const data = await (await fetch('boards.json')).json();
  board = puzzle(boardFor(data.levels, day));
  save();
  if (store.result && Number.isFinite(store.result.seconds)) showDone();
  else if (store.play) begin(store.play);
  else showArrive();
  resizeBoard();
  document.fonts?.load(`600 20px Pretendard`).then(() => { schedule(); for (const c of document.querySelectorAll('canvas.stroke')) drawRhythm(c); }, () => {});
}
init();
