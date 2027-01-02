/* ◉ ORBS mockup. One tap per option; everything redraws from S. Data: data/SYM/DAY.json (packed by the
   research script): k strikes, t seconds from t0, s spot x100, g0/gA/v0/vA per minute per strike in $0.1M
   (g0 = nearest expiry, gA = all stored expiries). */
"use strict";
const S = { steady: (() => { try { return localStorage.getItem("ph_steady") !== "0"; } catch (e) { return true; } })(), delta: false, view: (() => { try { return localStorage.getItem("ph_view") || "orbs"; } catch (e) { return "orbs"; } })(), sym: "SPY", tri: false, day: null, nodes: 5, exp: "0", greek: "g", clamp: 0.1, tf: 3, pops: true,
            rp: false, cur: null, play: false, speed: 5 };
// v5.89 SPX ♛ ON SPY: the chip on the SPY chart shows or hides the SPX King line (remembered, off at first)
S.spxLine = (() => { try { return localStorage.getItem("ph_spx_line") === "1"; } catch (e) { return false; } })();
const EST = 5 * 3600;            // December: ET = UTC-5, so the time axis reads ET
const POP = { x: 2, w: 15, share: 0.10, lo: 0.15, hi: 1.5 };  // the rule tested in the research
const DATA = {}, PANES = [];
/* v6.06: true while nobody can see this page: the app is in the background, the sheet holding it is closed, or ALERT STUDIO
   covers the 🔨 FORGE tab. Live polling and ▶ play skip those ticks, and the day is refreshed on the first visible tick. */
function offScreen() {
  if (document.hidden) return true;
  try {
    for (let w = window; w.frameElement; w = w.parent) {
      const f = w.frameElement;
      if (!f.getClientRects().length) return true;
      const pd = f.ownerDocument;
      if (pd.body && pd.body.classList.contains("studio-lock") && !f.closest("#studioSheet")) return true;
    }
  } catch (e) {}
  return false;
}
let IDX = null;

const $ = id => document.getElementById(id);
const fmtM = v => { const a = Math.abs(v) / 10; return (v < 0 ? "−" : "+") + "$" + (a >= 1000 ? (a / 1000).toFixed(2) + "B" : a >= 100 ? a.toFixed(0) + "M" : a.toFixed(1) + "M"); };
const fmtK = k => (k % 1 ? k.toFixed(1) : String(k));
const hm = sec => { const d = new Date((sec) * 1000); return `${d.getUTCHours() % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };

// v5.56 🔴 LIVE: today's maps from the app's own server (/api/phoenix, built from the snapshots the bot stores), same
// format as the stored days. Uses the server address and key the app saved (same site, same storage).
// v5.94: read on every call, so a server address or key saved after FORGE opened is used without a reload
const SRV = () => { try { const u = (localStorage.getItem("gexvex_server") || "").trim().replace(/\s+/g, "").replace(/^(?:https?:\/*)+/i, "").replace(/[\/?#].*$/, "").toLowerCase().replace(/^(?=.)/, "https://"); return u ? { u, k: (localStorage.getItem("gexvex_server_key") || "").trim() } : null; } catch (e) { return null; } };
const api = (p, q = "") => { const s = SRV() || { u: "", k: "" }; return `${s.u}${p}?key=${encodeURIComponent(s.k)}${q}`; };
// v5.94: a request that hangs (a tablet that slept, a network switch) gives up after 10 s, so the next check can run
const fetchT = (u, o = {}, ms = 10000) => { const c = typeof AbortController !== "undefined" ? new AbortController() : null, t = c && setTimeout(() => c.abort(), ms);
  return fetch(u, c ? { ...o, signal: c.signal } : o).finally(() => { if (t) clearTimeout(t); }); };
let LIVE = null;   // {date, syms: Set}
// v6.40: every session the server has snapshots for (/api/phoenix/days), so days after the bundled ones can be picked
let SDAYS = [];
async function srvDays() {
  if (!SRV() || (srvDays.at && Date.now() - srvDays.at < 600000)) return; srvDays.at = Date.now();
  try { const r = await fetchT(api("/api/phoenix/days"), { cache: "no-store" }), j = r.ok ? await r.json() : null;
    if (j && Array.isArray(j.days)) { SDAYS = j.days.filter(x => /^\d{4}-\d\d-\d\d$/.test(x)); try { rows(); PANES.forEach(P => P.d && ladder(P)); } catch (e) {} } } catch (e) { srvDays.at = 0; }
}
const DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
const todayET = () => DAY_FMT.format(new Date());
const LV = { err: "" };   // v5.94: why today's maps aren't here (shown on the chart while it sits on a stored day)
async function liveIdx() {
  const was = LIVE; let building = false;
  if (!SRV()) LV.err = "no server set in the app";
  else try { const r = await fetchT(api("/api/phoenix/index"), { cache: "no-store" }), j = r.ok ? await r.json() : null;
    if (j && j.date && j.syms?.length) { LIVE = { date: j.date, syms: new Set(j.syms) }; LV.err = ""; srvDays(); }
    else { building = !!j?.building; LV.err = r.status === 401 ? "server refused the key" : building ? "server is building today" : r.ok ? "no maps yet today" : `server error ${r.status}`; }
  } catch (e) { LV.err = "server unreachable"; }
  // v5.73: server still building (e.g. just restarted): ask again soon. v5.94: also with no server set (it may be saved later)
  if (!LIVE) { clearTimeout(liveIdx.t); liveIdx.t = setTimeout(liveIdx, building ? 5000 : 20000); }
  // v5.73 / v5.94: PHOENIX sits on a stored day it fell back to (no live data when it opened, or the date rolled):
  // go to today as soon as today's maps answer, unless a day was picked by hand
  if (LIVE && IDX && S.day && !S.dayPicked && !LINK.day && S.day !== LIVE.date && (LIVE.syms.has(S.tri ? "SPY" : S.sym))) {
    S.day = LIVE.date; S.cur = null; S.play = false; S.rp = false;
    try { rows(); wl(); draw(true); } catch (e) {}
  } else if (LIVE && !was) { try { wl(); } catch (e) {} }
  else { try { PANES.forEach(P => P.d && ladder(P)); } catch (e) {} }   // repaint the NOT LIVE chip with the latest reason (ladder also redraws the 🧬 HUNT card)
}
// v5.94: ⚠ NOT LIVE chip: one press checks the server again
window.liveRetry = async () => { flash("Checking the server for today's maps…"); await liveIdx();
  if (!LIVE) flash(`Still no live maps: ${LV.err}. TERMINAL keeps working from the Gist.`); };
// v5.94: back from the background (iPad asleep, app switched) or back online: check again; a day picked by hand
// more than 10 minutes ago lets go, so FORGE can't stay on an old day after you come back
const VIS = { hid: 0 };
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { VIS.hid = Date.now(); return; }
  if (VIS.hid && Date.now() - VIS.hid > 600000 && !LINK.day && !S.rp) S.dayPicked = false;
  VIS.hid = 0; if (IDX) liveIdx();
});
addEventListener("online", () => { if (IDX) liveIdx(); });
const isLive = (sym, day) => !!(LIVE && day === LIVE.date && LIVE.syms.has(sym));
// v5.83 opened from a 🧪 Studio backtest: ?sym=&day=&at=<ET minute of day>&view=  (paused in replay at that minute)
const LINK = (() => { const q = new URLSearchParams(location.search); return { sym: (q.get("sym") || "").toUpperCase(), day: q.get("day") || "", at: +q.get("at") || 0, lab: q.get("lab") || "", view: q.get("view") || "", embed: q.get("embed") === "1" }; })();
const daysOf = sym => { const d = (IDX[sym] || []).slice(); if (LIVE && LIVE.syms.has(sym) && !d.includes(LIVE.date)) d.push(LIVE.date);
  if (LIVE && LIVE.syms.has(sym)) { for (const x of SDAYS) if (!d.includes(x) && x <= LIVE.date) d.push(x); d.sort(); }
  if (LINK.day && sym === LINK.sym && !d.includes(LINK.day)) { d.push(LINK.day); d.sort(); } return d; };
const hasSym = sym => !!(IDX[sym] || (LIVE && LIVE.syms.has(sym)) || (LINK.sym && sym === LINK.sym));
// v5.83: a past day that isn't bundled comes from the server (/api/phoenix?sym=&date=, built once there, 202 while building)
async function pastDay(sym, day) {
  for (let n = 0; n < 40; n++) {
    const r = await fetchT(api("/api/phoenix", `&sym=${encodeURIComponent(sym)}&date=${day}`), {}, 20000);   // v7.09: a stalled ask gives up
    if (r.status === 202) { if (!n) flash(`The server is building ${sym} for ${day.slice(5).replace("-", "/")}, one moment…`); await new Promise(ok => setTimeout(ok, 4000)); continue; }
    if (!r.ok) throw new Error(r.status); return r.json();
  }
  throw new Error("server still building " + day);
}
// v7.07 speed: today's map is no longer downloaded whole every 30 s. The first read gets the day; each later read asks
// only for the minutes after the last one it has (?since=<its time>) and adds them, so a refresh is a few KB instead of
// the whole day. A server without ?since sends the whole day as before, and that answer simply replaces the copy.
const RAW = {};   // sym+day -> the day's map as the server sends it (whole, merged), kept apart from what prep() adds
function mergeGrid(o, j) {
  if (j.date !== o.date || !Array.isArray(j.t)) return j;
  const out = { ...o, ...j, t0: o.t0 };
  if (!j.t.length) return { ...out, k: o.k, t: o.t, s: o.s, g0: o.g0, gA: o.gA, v0: o.v0, vA: o.vA };
  const m0 = Math.floor((j.t0 + j.t[0]) / 60);   // first minute in the answer: it replaces that minute and later ones
  let n = o.t.length; while (n > 0 && Math.floor((o.t0 + o.t[n - 1]) / 60) >= m0) n--;
  const same = j.k.length <= o.k.length && j.k.every(k => o.k.includes(k));
  const ks = same ? o.k : [...new Set([...o.k, ...j.k])].sort((a, b) => a - b);
  const at = new Map(ks.map((k, i) => [k, i])), oi = o.k.map(k => at.get(k)), ji = j.k.map(k => at.get(k));
  const widen = (row, idx) => { const r = new Array(ks.length).fill(0); for (let x = 0; x < idx.length; x++) r[idx[x]] = row[x]; return r; };
  const old = (rows) => same ? rows.slice(0, n) : rows.slice(0, n).map(r => widen(r, oi));
  const add = (rows) => rows.map(r => widen(r, ji));
  out.k = ks; out.t = o.t.slice(0, n).concat(j.t.map(x => j.t0 + x - o.t0)); out.s = o.s.slice(0, n).concat(j.s);
  for (const f of ["g0", "gA", "v0", "vA"]) out[f] = old(o[f]).concat(add(j[f]));
  delete out.since; return out;
}
function liveGrid(sym, day) {
  const key = sym + day, o = RAW[key], since = o && o.date === day && o.t.length ? o.t0 + o.t[o.t.length - 1] : 0;
  return fetchT(api("/api/phoenix", `&sym=${encodeURIComponent(sym)}${since ? `&since=${since}` : ""}`), { cache: "no-store" }, 20000)   // v7.09: gives up after 20 s, retried 5 s later
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(j => { const m = o && since && j.since != null ? mergeGrid(o, j) : j; RAW[key] = m; return { ...m }; });
}
async function load(sym, day) {
  const key = sym + day;
  if (!DATA[key]) DATA[key] = (isLive(sym, day)
    ? liveGrid(sym, day)
    : (IDX[sym] || []).includes(day) || !SRV() ? fetch(`data/${sym}/${day}.json`).then(r => r.json()) : pastDay(sym, day)).then(prep).catch(e => { delete DATA[key]; throw e; });
  return DATA[key];
}
// ET offset for a timestamp (EST or EDT), so the time axis reads ET in any month
// v7.07 speed: one formatter, and the answer kept per UTC hour (New York changes clocks on a UTC hour), instead of a new
// Intl.DateTimeFormat on every call (the top cost when a day's candles are built)
const ET_FMT = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const ET_OFF = new Map();
const etOff = ts => { const h = Math.floor(ts / 3600), hit = ET_OFF.get(h); if (hit !== undefined) return hit + (ts - Math.floor(ts));   // a fraction of a second stays, as before
  const b = h * 3600, p = Object.fromEntries(ET_FMT.formatToParts(new Date(b * 1000)).map(x => [x.type, x.value]));
  const off = b - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) / 1000;
  if (ET_OFF.size > 5000) ET_OFF.clear(); ET_OFF.set(h, off); return off + (ts - Math.floor(ts)); };
function prep(d) {
  const off = etOff(d.t0);
  d.T = d.t.map(x => d.t0 + x - off);          // chart seconds (ET shown as UTC)
  d.P = d.s.map(x => x / 100);
  d.pops = {};                                  // per matrix key: [{i, j}] minute index, strike index
  return d;
}
function mat(d) { return d[(S.greek === "g" ? "g" : "v") + (S.exp === "0" ? "0" : "A")]; }
// v7.29 (Jardey 01-01: "Make it longer than 15 minutes. Let's try an hour"): the ladder's white tick, its +% / −% tag and
// the flow strip's dark part and dashed outline (bot.js) look back LAD_BACK minutes. Δ mode, the rails, the ⚡ pop and
// the flow BUILDING ×n tag keep their own 15-min windows.
const LAD_BACK = 60;
// the last row at or before `min` minutes before row i, by the rows' own times (a missed minute can't shift it); the
// day's first row when the day is younger than that
function rowAgo(d, i, min) { const t = d.T[i] - min * 60; let a = i; while (a > 0 && d.T[a] > t) a--; return a; }
// v7.31 (Jardey 1-2: "can I get the oi change for the day listed on the sidebar where it lists the gamma exposure"): each
// ladder row also shows how much open interest changed today, in contracts (calls + puts): this morning's OI minus
// yesterday's, from the bot's live 0DTE 40 block (oi / poi per strike). OI is set once a day, so the number holds all
// day; only today's live maps have it (a past day or a ticker outside the 0DTE 40 list shows none). 0DTE = the ladder's
// own expiry; ALL = the expiries the block carries (the nearest, up to 4).
const LOI = { key: "", map: null };
function ladOi(P) {
  const d = P.d; if (!d || !LIVE || S.day !== LIVE.date || typeof huLive !== "function") return null;
  const L = huLive(), b = L && L.zero40 && L.zero40.blocks ? L.zero40.blocks[P.sym] : null; if (!b) return null;
  const exps = (b.exps || [b]).filter(e => e && Array.isArray(e.k) && Array.isArray(e.oi) && Array.isArray(e.poi));
  const use = S.exp === "0" ? exps.filter(e => e.exp === d.exp0) : exps; if (!use.length) return null;
  const key = [P.sym, S.day, S.exp, d.exp0, b.ts || "", use.length].join("|"); if (LOI.key === key) return LOI.map;
  const map = new Map();
  for (const e of use) e.k.forEach((k, j) => { const oi = e.oi[j], po = e.poi[j]; if (oi == null || po == null) return;
    const r = map.get(+k) || { d: 0, p: 0 }; r.d += oi - po; r.p += po; map.set(+k, r); });
  LOI.key = key; LOI.map = map; return map;
}
const fmtOi = v => { const a = Math.abs(v), t = a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : a >= 1e4 ? Math.round(a / 1e3) + "K" : a >= 1e3 ? (a / 1e3).toFixed(1) + "K" : String(Math.round(a));
  return `OI ${v > 0 ? "+" : v < 0 ? "−" : ""}${t}`; };
const oiCol = v => v > 0 ? "#4ade80" : v < 0 ? "#f87171" : "#94a3b8";
function popsOf(d) {
  const key = S.greek + S.exp;
  if (d.pops[key]) return d.pops[key];
  const M = mat(d), out = [], done = new Set();
  for (let i = POP.w; i < M.length; i++) {
    const tot = M[i].reduce((a, x) => a + Math.abs(x), 0) || 1, sp = d.P[i];
    for (let j = 0; j < d.k.length; j++) {
      if (done.has(j)) continue;
      const a = Math.abs(M[i][j]), b = Math.abs(M[i - POP.w][j]);
      if (!b || a < POP.share * tot || a < POP.x * b) continue;
      const dist = Math.abs(d.k[j] - sp) / sp * 100;
      if (dist < POP.lo || dist > POP.hi) continue;
      done.add(j); out.push({ i, j });
    }
  }
  return (d.pops[key] = out);
}
// v5.72 fast candles. Each minute is, best first: Massive's real 1-minute bar (15 min delayed on this plan, so it
// covers everything older than ~15 min), else the map's price plus the 5-second option-quote ticks in that minute.
// Ticks past the last map minute extend the chart to now. Ticks are only used live, never in replay.
const RB = {};   // sym+day -> {at, m: {chart minute: {o,h,l,c}}}
const chartT = ts => ts - etOff(ts);
async function fastBars(P) {
  if (!SRV() || !P?.sym) return;
  const key = P.sym + S.day, hit = RB[key], today = LIVE && S.day === LIVE.date;
  if (hit && (!today || Date.now() - hit.at < 60000)) return;
  RB[key] = { at: Date.now(), m: hit ? hit.m : {} };
  try {
    const j = await fetchT(api("/api/phoenix/bars", `&sym=${encodeURIComponent(P.sym)}&date=${S.day}`), { cache: "no-store" }, 10000).then(r => r.ok ? r.json() : null);   // v7.09: the chart doesn't wait on a stalled ask
    if (!j || !j.bars) return;
    const m = {};
    for (const b of j.bars) { const t = chartT(b.t); m[t - (t % 60)] = { o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; }   // v6.78 volume kept for the flag anchor
    RB[key] = { at: Date.now(), m };
  } catch (e) {}
}
function candles(d, upto, P) {
  const rb = P && RB[P.sym + S.day]?.m, live = P && !S.rp && isLive(P.sym, S.day) && P.tkKey === P.sym + S.day;
  const tk = live ? P.tk || [] : [], out = []; let bar = null, ti = 0;
  const add = (t0, o, h, l, c, last) => {
    const t = t0 - (t0 % (S.tf * 60));
    if (!bar || bar.time !== t) { bar = { time: t, open: o, high: h, low: l, close: c, last }; out.push(bar); }
    else { bar.high = Math.max(bar.high, h); bar.low = Math.min(bar.low, l); bar.close = c; bar.last = last; }
  };
  const n = Math.min(upto, d.T.length - 1);
  for (let i = 0; i <= n; i++) {
    const t = d.T[i] - (d.T[i] % 60), r = rb && rb[t];
    while (ti < tk.length && tk[ti].t < t) ti++;
    if (r) { add(t, r.o, r.h, r.l, r.c, i); while (ti < tk.length && tk[ti].t < t + 60) ti++; continue; }
    let o = d.P[i], h = o, l = o, c = o;
    while (ti < tk.length && tk[ti].t < t + 60) { const p = tk[ti++].p; h = Math.max(h, p); l = Math.min(l, p); c = p; }
    add(t, o, h, l, c, i);
  }
  for (; ti < tk.length; ti++) { const x = tk[ti], t = x.t - (x.t % 60); if (n >= 0 && t <= d.T[n]) continue; add(t, x.p, x.p, x.p, x.p, n); }
  return out;
}
// every 5 s on a live day: one option-quote price per open pane, then only the last candle is touched
async function fastTick() {
  if (!SRV() || S.rp || offScreen()) return;
  const panes = PANES.filter(P => P.d && isLive(P.sym, S.day));
  await Promise.all(panes.map(async P => {
    const key = P.sym + S.day; if (P.tkKey !== key) { P.tkKey = key; P.tk = []; }
    const ref = P.tk.length ? P.tk[P.tk.length - 1].p : P.d.P[P.d.P.length - 1];
    try {
      const j = await fetch(api("/api/phoenix/tick", `&sym=${encodeURIComponent(P.sym)}&exp=${P.d.exp0 || ""}&ref=${ref || ""}`), { cache: "no-store" }).then(r => r.ok ? r.json() : null);
      if (!j || !j.px || !j.t) return;
      const t = chartT(j.t); if (P.tk.length && P.tk[P.tk.length - 1].t >= t) return;
      P.tk.push({ t, p: j.px }); const cut = t - 20 * 60; while (P.tk.length && P.tk[0].t < cut) P.tk.shift();
      const nb = candles(P.d, P.d.T.length - 1, P);
      if (S.rp || !nb.length) return;
      if (nb.length === P.bars.length && nb[nb.length - 1].time === P.bars[P.bars.length - 1]?.time) P.se.update(nb[nb.length - 1]);
      else if (nb.length === P.bars.length + 1) P.se.update(nb[nb.length - 1]);
      else P.se.setData(nb);
      P.bars = nb; P.sent = nb.length; P.lastT = nb[nb.length - 1].time;
      const px = P.el.querySelector(".ph .px"); if (px) px.textContent = j.px.toFixed(2);
      if (P.sk) spxChip(P);
      P.prim.req && P.prim.req();
    } catch (e) {}
  }));
}
// the nodes to draw on one candle: top N by size, small ones clamped away
function nodesAt(d, i) {
  const row = mat(d)[i]; if (!row) return [];
  let mx = 0; for (const x of row) mx = Math.max(mx, Math.abs(x));
  const all = row.map((v, j) => ({ j, k: d.k[j], v })).filter(n => n.v && Math.abs(n.v) >= S.clamp * mx);
  all.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  return all.slice(0, S.nodes).map((n, r) => ({ ...n, king: r === 0 }));
}

const DNA_TAB = /[?&]dna=1/.test(location.search);   // v6.38 🧬 PHOENIX DNA tab
// v6.39 🧬 replay in the DNA tab: blank slots to the close, so the time axis always shows the whole session
function dnaRest(P) {
  const d = P.d, st = S.tf * 60, b = P.bars, T = d.T; if (!b.length) return [];
  const day0 = T[0] - (T[0] % 86400), end = isLive(P.sym, S.day) && S.day === todayET() ? Math.max(day0 + 16 * 3600, T[T.length - 1]) : T[T.length - 1];
  const out = []; for (let t = b[b.length - 1].time + st; t <= end - (end % st); t += st) out.push({ time: t }); return out;
}
const dnaDateS = day => { const [, m, dd] = day.split("-"); return `${["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][new Date(day + "T12:00:00Z").getUTCDay()]} ${+m}/${+dd}`; };   // v6.70 phones: "Mo 12/28"
const dnaDate = day => new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
// v6.47 PHX DNA's MORE menu: expiry, map, candle and the Floor Rolls switch, out of the way of the chart
let DMORE = false;
window.dnaMoreTog = () => { DMORE = !DMORE; dnaMore(); };
function dnaMore() {
  let el = document.getElementById("dmore");
  if (!el) { el = document.createElement("div"); el.id = "dmore"; document.body.appendChild(el); }
  el.hidden = !DMORE;
  if (!DMORE) { el.innerHTML = ""; return; }
  const ft = typeof HUNT !== "undefined" && HUNT.ftight;
  el.innerHTML = `<div class="dm-h"><b>MORE</b><button onclick="dnaMoreTog()" aria-label="Close">✕</button></div>`
    + `<div class="dm-r"><small>EXP</small>${seg([["0", "0DTE"], ["A", "ALL"]], S.exp, "setExp")}</div>`
    + `<div class="dm-r"><small>MAP</small>${seg([["g", "GEX"], ["v", "VEX"]], S.greek, "setGreek")}</div>`
    + `<div class="dm-r"><small>CANDLE</small>${seg([[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"]], S.tf, "setTf")}</div>`
    + `<div class="dm-r"><small>FLOOR ROLLS</small>${seg([[0, "Normal"], [1, "Tight"]], ft ? 1 : 0, "setFtight")}</div>`
    + `<div class="dm-r"><small>ROLLS SHOWN</small>${seg([[0, "All"], [1, "With regime"]], typeof HUNT !== "undefined" && HUNT.rflt ? 1 : 0, "setRflt")}</div>`
    + `<div class="dm-r"><small>FLOW</small>${seg([[1, "On"], [0, "Off"]], typeof HUNT !== "undefined" && HUNT.fon ? 1 : 0, "setFlowOn")}</div>`
    + `<div class="dm-r"><small>LANES</small>${seg([["none", "None"], ["strip", "One strip"], ["old", "Old 3"]], typeof HUNT !== "undefined" ? HUNT.lanes : "none", "setLanes")}</div>`
    + `<div class="dm-r"><small>ENTRY MARKS</small>${seg([[0, "Off"], [1, "On"]], typeof HUNT !== "undefined" && HUNT.marks ? 1 : 0, "setMarks")}</div>`
    + `<div class="dm-r"><small>SKIP NEEDS</small>${seg([[2, "2 churns"], [3, "3 churns"]], typeof HUNT !== "undefined" ? HUNT.churn : 3, "setChurn")}</div>`
    + `<p class="dm-n">${ft ? "Tight: a new floor must hold 10 min (not 5) and move at least 2 strikes (not 1)." : "Normal: a new floor counts after holding 5 min. Tight waits 10 min and needs a 2-strike move."}</p><p class="dm-n">${typeof HUNT !== "undefined" && HUNT.rflt ? "With regime: positive gamma at the open shows ceiling roll-ups only; negative shows floor roll-downs only." : "All: every ceiling and floor roll shows in the narrator."}</p><p class="dm-n">Flow: $25K+ prints at each strike (0-2 DTE), saved from Dec 21. BULL = calls bought + puts sold; BEAR = puts bought + calls sold. SKIP needs that many churn letters in the node's last 5 days.</p>`
    + (window.dpMoreHtml ? dpMoreHtml() : "");   // v6.66 🧬 PANES (dpanes.js)
}
// v6.57 PHX DNA: tap the ticker for a drop-down of the app's watch lists (Jardey 12-28: "click on that and have a
// drop-down menu shoot down with all the tickers in the watch list"). Same lists as TERMINAL; viewing another list here
// doesn't change the app's active one. Greyed = no map (not in the bot's 0DTE 40 scan). The pick is kept for next time.
const SD = { open: false, list: null };
const sdOk = t => /^[A-Z0-9.^\/-]{1,12}$/.test(t);
const sdEsc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
window.dnaSymTog = () => { SD.open = !SD.open; if (SD.open) { SD.list = null; if (DMORE) dnaMoreTog(); } sdDraw(); };
window.sdList = n => { SD.list = n; sdDraw(); };
function sdDraw() {
  let el = document.getElementById("sdDrop"); const P = PANES[0];
  const hb = P && P.el.querySelector(".ph-sym"); if (hb) hb.classList.toggle("on", SD.open);
  if (!SD.open || !P) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "sdDrop"; document.body.appendChild(el); }
  el.style.top = Math.round(P.el.querySelector(".ph").getBoundingClientRect().bottom + 2) + "px";
  const Ls = lsAll(), L = Ls.find(x => x.name === SD.list) || lsCur(), cur = S.tri ? "" : P.sym;
  const IX = ["SPY", "QQQ", "IWM"], t = (L.t || []).map(x => String(x).trim().toUpperCase()).filter((x, i, a) => sdOk(x) && a.indexOf(x) === i);
  const chip = v => { const has = hasSym(v), lv = has && LIVE && LIVE.syms.has(v);
    return `<button class="sd-c${v === cur ? " on" : ""}${has ? "" : " off"}"${has ? ` onclick="dnaSym('${v}')"` : " disabled"}>${v}<i class="${lv ? "lv" : ""}">${lv ? "● live" : has ? "○ past" : "no map"}</i></button>`; };
  const off = t.filter(v => !hasSym(v)).length;
  el.innerHTML = `<div class="sd-h"><b>TICKER</b><button onclick="dnaSymTog()" aria-label="Close">✕</button></div>`
    + (Ls.length > 1 ? `<div class="sd-tabs">${Ls.map(x => `<button class="sd-t${x.name === L.name ? " on" : ""}" data-n="${sdEsc(x.name)}" onclick="sdList(this.dataset.n)">${sdEsc(x.name)}</button>`).join("")}</div>` : "")
    + `<div class="sd-l"><small class="sd-k">${sdEsc(L.name)} · ${t.length} ticker${t.length === 1 ? "" : "s"}</small>`
    + (t.length ? `<div class="sd-g">${t.map(chip).join("")}</div>` : `<p class="sd-n">This list is empty. Add tickers in the app's LISTS.</p>`)
    + (IX.some(v => !t.includes(v)) ? `<small class="sd-k">INDEX</small><div class="sd-g">${IX.filter(v => !t.includes(v)).map(chip).join("")}</div>` : "")
    + `<p class="sd-n">● live today · ○ past days only${off ? ` · ${off} greyed: no map, not in the bot's 0DTE 40 scan` : ""}</p></div>`;
}
window.dnaSym = async v => {
  SD.open = false; sdDraw();
  const P0 = PANES[0]; if (!P0 || (v === P0.sym && !S.tri)) return;
  if (!hasSym(v)) { flash(`No map for ${v}: it isn't in the bot's 0DTE 40 scan.`); return; }
  const at = S.rp && P0.d && S.cur != null ? P0.d.T[Math.min(S.cur, P0.d.T.length - 1)] : null, day0 = S.day;
  S.hl = null; S.tri = false; S.sym = v; S.play = false;
  const ds = daysOf(v); if (!ds.includes(S.day)) S.day = ds[ds.length - 1];
  S.cur = S.rp ? 0 : null;   // REPLAY, LIVE or CLOSED stays as it was
  PANES.forEach(p => p.key = "");
  try { localStorage.setItem("ph_dna_sym", v); } catch (e) {}
  rows(); await draw(true);
  if (S.rp && at != null && S.day === day0 && PANES[0]?.d) { const T = PANES[0].d.T, i = T.findIndex(x => x >= at); seek(i < 0 ? T.length - 1 : i); }   // a replay stays on its minute
};
// v6.85 ◀ ▶ beside the ticker (Jardey 12-29: "just an arrow on each side"): one tap to the ticker before or after, in the
// drop-down's order (the active watch list, then SPY QQQ IWM if they aren't in it), skipping tickers with no map, wrapping round.
const dnaSeq = () => { const L = lsCur() || { t: [] }, IX = ["SPY", "QQQ", "IWM"];
  const t = (L.t || []).map(x => String(x).trim().toUpperCase()).filter((x, i, a) => sdOk(x) && a.indexOf(x) === i);
  return t.concat(IX.filter(v => !t.includes(v))).filter(hasSym); };
window.dnaSymStep = dir => { if (!PANES[0]) return;
  const q = dnaSeq(), cur = S.tri ? "" : S.sym; if (!q.length) return;
  let i = q.indexOf(cur); i = i < 0 ? (dir > 0 ? 0 : q.length - 1) : (i + dir + q.length) % q.length;
  if (q[i] !== cur) dnaSym(q[i]); };
document.addEventListener("click", ev => { if (SD.open && !ev.composedPath().some(n => n.id === "sdDrop" || (n.classList && n.classList.contains("ph-sym")))) { SD.open = false; sdDraw(); } });
// v6.46 ◀ ▶ beside the day: one tap to the session before or after, no list to open
window.dnaStep = dir => { const ds = daysOf(PANES[0].sym), j = ds.indexOf(S.day) + dir; if (j >= 0 && j < ds.length) dnaDay(ds[j]); };
window.dnaDay = v => { S.dayPicked = true; S.day = v; S.rp = !(isLive(S.tri ? "SPY" : S.sym, v) && v === todayET()); S.play = false; S.cur = S.rp ? 0 : null; PANES.forEach(p => p.key = ""); rows(); draw(true); };
function makePane(sym) {
  const el = document.createElement("div"); el.className = "pane";
  // v6.66 🧬 PHX DNA: every part sits in a pane of its own (header + body), arranged by dpanes.js like TERMINAL's panes
  const dp = (k, b) => `<section class="dp" data-k="${k}" hidden><div class="dp-h"></div><div class="dp-b">${b}</div></section>`;
  el.innerHTML = DNA_TAB ? `<div class="ph"></div><div class="dbar" hidden></div><div class="dps"><div class="dcol dL">`
      + dp("chart", `<div class="ch"><button class="spxk" hidden onclick="togSpx()"></button></div><div class="hunt"></div>`) + dp("tp", `<div class="tpw tps-pane"></div>`) + dp("gv35", `<div class="gvw"></div>`) + dp("cb", `<div class="cbx"></div>`) + dp("narr", `<div class="nrw"></div>`) + dp("bargain", `<div class="bgw"></div>`) + dp("gh", `<div class="ghw"></div>`)
      + dp("flow", `<div class="fsw fsx"></div>`) + dp("nodes", `<div class="lad"></div>`) + dp("vix", `<div class="vxw hu-bd"></div>`)
      + `</div><div class="dcol dC"></div><div class="dcol dR"></div></div><div class="dp-sw"></div>`
    : `<div class="ph"></div><div class="ch"><button class="spxk" hidden onclick="togSpx()"></button></div><div class="lad"></div><div class="hunt"></div>`;   // 🎯 HUNT card (hunt.js), shown only in the 🧬 PHOENIX DNA tab
  $("panes").appendChild(el);
  const ch = LightweightCharts.createChart(el.querySelector(".ch"), {
    autoSize: true, layout: { background: { color: "#000" }, textColor: "#94a3b8", fontFamily: "Roboto Mono", fontSize: 11 },
    grid: { vertLines: { color: "#0b1220" }, horzLines: { color: "#0b1220" } },
    rightPriceScale: { borderColor: "#1d283b" }, timeScale: { borderColor: "#1d283b", timeVisible: true, secondsVisible: false, rightOffset: ["profile", "combo", "orbs"].includes(S.view) ? 16 : 4 },
    crosshair: { mode: 0 }, handleScroll: true, handleScale: true,   // 🧬 v6.62/v6.63/v7.15: see the touch handling under makePane
    // v7.15: a finger held still on the chart (~¼ s, easy to do on a node) shows the crosshair, and the chart kept it up after
    // the finger lifted, until the next tap: every drag in between only moved the crosshair, so the chart wouldn't pan and
    // the page wouldn't scroll from it. Now the crosshair goes as the finger lifts and the next drag moves the chart.
    trackingMode: { exitMode: 0 } });
  const se = ch.addCandlestickSeries({ upColor: "#22c55e", downColor: "#ef4444", wickUpColor: "#22c55e", wickDownColor: "#ef4444", borderVisible: false, priceLineColor: "#facc15",
    ...(DNA_TAB ? { autoscaleInfoProvider: f => { const r = f(); if (!r || !r.priceRange) return r; const lo = r.priceRange.minValue, hi = r.priceRange.maxValue, mid = (lo + hi) / 2, h = Math.max(1.5, (hi - lo) / 2);
      return { ...r, priceRange: { minValue: mid - h, maxValue: mid + h } }; } } : {}) });   // 🧬 at the open of a replay the scale shows at least $3, not a few cents
  const P = { sym, el, ch, se, d: null, bars: [], key: "" };
  // v6.63 🧬 v6.62 turned the chart's own up-down drag off so the page scrolls, but the chart applies that to its price
  // scale too, so the price scale on the right could no longer be dragged to stretch it (Jardey 12-28).
  // v7.15 (Jardey 01-01: dragging on the nodes wouldn't move the chart, he had to find a spot with no heat map). v6.63 turned
  // the up-down drag off for every finger that landed on the candles, and then the chart took a drag only when it was nearly
  // flat: anything steeper than about 1 in 2 scrolled the page, and the chart couldn't be moved up or down at all. Now the
  // up-down drag stays on and the chart waits for the finger's first move: a drag that goes nearly straight up or down
  // (within about 30°) still scrolls the page, and every other drag grabs the chart and moves it any way, candles, nodes and
  // heat map alike. The chart makes the same choice on that same move (5 px), and this listener runs just before it.
  if (DNA_TAB) { const box = el.querySelector(".ch"), vDrag = v => { if (P.vDrag !== v) { P.vDrag = v; ch.applyOptions({ handleScroll: { vertTouchDrag: v } }); } };
    let t0 = null;   // where a one-finger drag on the candles began, until its direction is known
    box.addEventListener("touchstart", e => { const t = e.touches[0], r = box.getBoundingClientRect(), w = ch.priceScale("right").width();
      t0 = e.touches.length === 1 && t && !(w > 0 && t.clientX >= r.right - w) ? { id: t.identifier, x: t.pageX, y: t.pageY } : null;
      if (!t0) vDrag(true); }, { capture: true, passive: true });
    box.addEventListener("touchmove", e => { if (!t0) return; const t = [...e.touches].find(x => x.identifier === t0.id); if (!t || e.touches.length !== 1) { t0 = null; vDrag(true); return; }
      const dx = Math.abs(t.pageX - t0.x), dy = Math.abs(t.pageY - t0.y); if (dx + dy < 5) return;
      t0 = null; vDrag(!(dy > 1.73 * dx)); }, { capture: true, passive: true });
    const lift = e => { if (!e.touches.length) { t0 = null; vDrag(true); } };
    box.addEventListener("touchend", lift, { capture: true, passive: true }); box.addEventListener("touchcancel", lift, { capture: true, passive: true }); }
  // orbs: drawn by the chart itself on every repaint, so they never lag a resize or scroll
  const prim = {
    req: null,
    attached(p) { this.req = p.requestUpdate; }, detached() { this.req = null; },
    updateAllViews() {},
    // v5.89: the SPX King's SPY price on the price scale (SPY pane only, while the chip shows)
    priceAxisViews() { const k = P.sk; if (!k) return [];
      return [{ coordinate: () => P.se.priceToCoordinate(k.v) ?? -100, text: () => `♛${k.v.toFixed(2)}`, textColor: () => "#fde68a", backColor: () => "#1c1606", visible: () => P.se.priceToCoordinate(k.v) != null, tickVisible: () => true }]; },
    paneViews() { return [{ zOrder: () => "bottom", renderer: () => ({ draw: tgt => tgt.useMediaCoordinateSpace(({ context: c, mediaSize: m }) => paint(P, c, m)) }) }]; },
  };
  se.attachPrimitive(prim); P.prim = prim;
  PANES.push(P);
  if (DNA_TAB && window.dpApply) dpApply();   // v6.66 panes (dpanes.js; on the first pane it runs once that file loads)
  return P;
}
// v5.84: the 🧪 Studio alert this screen was opened for: a dashed line on its candle + a 🔔 tag
function fireMark(P, c, m) {
  const d = P.d, i = d.T.findIndex(t => { const x = new Date(t * 1000); return x.getUTCHours() * 60 + x.getUTCMinutes() >= LINK.at; });
  if (i < 0) return;
  let b = null; for (const x of P.bars) { if (x.time <= d.T[i]) b = x; else break; }
  if (!b) return;
  const x = P.ch.timeScale().timeToCoordinate(b.time); if (x == null) return;
  const y = d.s && d.s[i] ? P.se.priceToCoordinate(d.s[i] / 100) : null;
  c.save(); c.strokeStyle = "#f0abfc"; c.lineWidth = 1.5; c.setLineDash([5, 4]);
  c.beginPath(); c.moveTo(x, 0); c.lineTo(x, m.height); c.stroke(); c.setLineDash([]);
  if (y != null) { c.fillStyle = "#f0abfc"; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.strokeStyle = "#000"; c.lineWidth = 1.5; c.stroke(); }
  const hh = Math.floor(LINK.at / 60), mm = LINK.at % 60;
  const t = `🔔 ${(hh % 12) || 12}:${String(mm).padStart(2, "0")}${LINK.lab ? " " + LINK.lab : ""}`;
  c.font = "700 11px 'Roboto Mono', monospace"; const w = c.measureText(t).width + 12, lx = Math.min(Math.max(2, x - w / 2), m.width - w - 70);
  c.fillStyle = "#2e1065"; c.fillRect(lx, 4, w, 20); c.strokeStyle = "#f0abfc"; c.strokeRect(lx + .5, 4.5, w - 1, 19);
  c.fillStyle = "#fff"; c.fillText(t, lx + 6, 18); c.restore();
}
function paint(P, c, m) {
  const d = P.d; P.boxes = []; if (!d || !P.bars.length) return;
  const ts = P.ch.timeScale(), vr = ts.getVisibleLogicalRange();
  const M = mat(d); let dayMax = 0;
  for (const row of M) for (const x of row) dayMax = Math.max(dayMax, Math.abs(x));
  if (!dayMax) return;
  const barW = Math.max(2, ts.options().barSpacing || 6);
  const from = vr ? Math.max(0, Math.floor(vr.from) - 1) : 0, to = vr ? Math.min(P.bars.length - 1, Math.ceil(vr.to) + 1) : P.bars.length - 1;
  const Y = k => P.se.priceToCoordinate(k);
  // vertical extent of each strike's band: halfway to its neighbours
  const band = j => { const k = d.k[j], lo = j > 0 ? (d.k[j - 1] + k) / 2 : k - (d.k[1] - d.k[0]) / 2, hi = j < d.k.length - 1 ? (k + d.k[j + 1]) / 2 : k + (k - d.k[j - 1]) / 2;
    const y1 = Y(hi), y2 = Y(lo); return y1 == null || y2 == null ? null : [Math.min(y1, y2), Math.abs(y2 - y1)]; };
  const V = S.view;
  if (LINK.at && P.sym === LINK.sym && S.day === LINK.day) fireMark(P, c, m);
  if (S.hl && S.hl.sym === P.sym) {   // v5.55 FORGE: the strike tapped in REAPER
    const y = Y(S.hl.k);
    if (y != null) { c.save(); c.setLineDash([6, 4]); c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, y); c.lineTo(m.width, y); c.stroke();
      c.setLineDash([]); c.font = "700 11px 'Roboto Mono', monospace"; const t = `◆ ${fmtK(S.hl.k)}`, w = c.measureText(t).width + 10;
      c.fillStyle = "#0f172a"; c.fillRect(4, y - 9, w, 18); c.strokeStyle = "#fff"; c.strokeRect(4.5, y - 8.5, w - 1, 17); c.fillStyle = "#fff"; c.fillText(t, 9, y + 4); c.restore(); }
  }
  if (S.delta && (V === "rails" || V === "profile" || V === "combo")) deltaHeat(P, c, M, from, to, barW, band, 0.5);
  if (V === "heat" || V === "change") {
    let dMax = 0;
    if (V === "change") for (let i = 15; i < M.length; i++) for (let j = 0; j < d.k.length; j++) dMax = Math.max(dMax, Math.abs(Math.abs(M[i][j]) - Math.abs(M[i - 15][j])));
    for (let b = from; b <= to; b++) {
      const bar = P.bars[b], x = ts.timeToCoordinate(bar.time); if (x == null) continue;
      const i = bar.last, row = M[i];
      let mx = 0; for (const v of row) mx = Math.max(mx, Math.abs(v));
      for (let j = 0; j < d.k.length; j++) {
        const v = row[j]; if (!v) continue;
        let a, col;
        if (V === "heat") { if (Math.abs(v) < S.clamp * mx) continue; a = Math.pow(Math.abs(v) / dayMax, 0.55); col = v > 0 ? "34,211,238" : "168,85,247"; }
        else { if (i < 15 || !dMax) continue; const dv = Math.abs(v) - Math.abs(M[i - 15][j]); a = Math.pow(Math.abs(dv) / dMax, 0.6); if (a < 0.08) continue; col = dv > 0 ? "74,222,128" : "248,113,113"; }
        const bd = band(j); if (!bd) continue;
        c.fillStyle = `rgba(${col},${Math.min(0.85, a * 0.9).toFixed(3)})`;
        c.fillRect(x - barW / 2, bd[0], barW + 0.5, Math.max(1, bd[1] - 0.5));
      }
    }
    if (V === "heat") rails(P, c, m, from, to, barW, { kingOnly: true });
  } else if (V === "rails") {
    rails(P, c, m, from, to, barW, { delta: S.delta });
    if (S.delta) building(P, c, M, from, to, m);
  } else if (V === "profile" || V === "combo" || V === "orbs") {
    // v5.69: ORBS also gets the profile bars, in the empty space right of the last candle (like RAILS + PROFILE)
    if (V === "orbs") {
      const rMax = Math.min(16, Math.max(5, barW * 1.6));
      for (let b = from; b <= to; b++) {
        const bar = P.bars[b], x = ts.timeToCoordinate(bar.time); if (x == null) continue;
        for (const n of nodesAt(d, bar.last)) {
          const y = Y(n.k); if (y == null || y < -20 || y > m.height + 20) continue;
          const r = 1.5 + rMax * Math.sqrt(Math.abs(n.v) / dayMax);
          c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
          c.fillStyle = n.v > 0 ? "rgba(34,211,238,.55)" : "rgba(168,85,247,.6)"; c.fill();
          if (n.king) { c.lineWidth = 1.6; c.strokeStyle = "#facc15"; c.stroke(); }
        }
      }
    }
    const i = P.bars[P.bars.length - 1].last, row = M[i], ago = M[S.delta ? Math.max(0, i - 15) : rowAgo(d, i, LAD_BACK)];   // v7.29 tick = an hour ago (Δ keeps 15 min)
    let mx = 0; for (const v of row) mx = Math.max(mx, Math.abs(v), 0);
    for (const v of ago) mx = Math.max(mx, Math.abs(v));
    const combo = V === "combo" || V === "orbs", x0 = m.width - (DNA_TAB ? 21 : 4);   // v6.76 PHX DNA keeps a skinny 18px column on the right for the node icons
    if (V === "combo") rails(P, c, m, from, to, barW, { delta: S.delta });
    // in the combo, bars stay in the empty space right of the last candle so they never cover price
    const xl = ts.timeToCoordinate(P.bars[P.bars.length - 1].time);
    const W = combo && xl != null ? Math.max(26, Math.min(m.width * 0.16, x0 - xl - 8)) : m.width * 0.2;
    const top = row.map((v, j) => ({ j, v })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, combo ? Math.min(3, S.nodes) : S.nodes).map(n => n.j);
    const labels = []; let kMax = 0; for (const v of row) kMax = Math.max(kMax, Math.abs(v));
    const OIM = S.delta ? null : ladOi(P);   // v7.31 today's OI change per strike
    for (let j = 0; j < d.k.length; j++) {
      const bd = band(j); if (!bd || bd[0] > m.height || bd[0] + bd[1] < 0) continue;
      const h = Math.max(2, bd[1] - 2), y = bd[0] + 1;
      const wNow = W * Math.abs(row[j]) / mx, wAgo = W * Math.abs(ago[j]) / mx;
      if (S.delta) {   // solid = what stayed, bright green = added in 15 min, red outline = lost in 15 min
        const base = Math.min(wNow, wAgo);
        if (base > 0.5) { c.fillStyle = row[j] > 0 ? "rgba(34,211,238,.7)" : "rgba(168,85,247,.75)"; c.fillRect(x0 - base, y, base, h); }
        if (wNow > wAgo + 0.5) { c.fillStyle = "rgba(74,222,128,.95)"; c.fillRect(x0 - wNow, y, wNow - wAgo, h); }
        if (wAgo > wNow + 0.5) { c.strokeStyle = "rgba(248,113,113,.9)"; c.lineWidth = 1.2; c.setLineDash([3, 2]); c.strokeRect(x0 - wAgo + 0.5, y + 0.5, wAgo - wNow - 1, h - 1); c.setLineDash([]); }
      } else {   // REAPER bars: dark track, fill fading from slate to cyan (+γ) / purple (−γ), white tick = 1 hour ago (v7.29)
        if (!row[j] && !ago[j]) continue;
        const kingRow = Math.abs(row[j]) === kMax && kMax > 0, big = h >= 15, fh = big ? Math.max(5, Math.round(h * 0.5)) : h;
        c.fillStyle = "#0f172a"; c.fillRect(x0 - W, y, W, h);
        if (wNow > 0.5) {
          const gr = c.createLinearGradient(x0, 0, x0 - wNow, 0); gr.addColorStop(0, "#3b528b"); gr.addColorStop(1, row[j] < 0 ? "#a855f7" : "#22d3ee");
          c.fillStyle = gr; c.fillRect(x0 - wNow, y, wNow, fh);
        }
        if (wAgo > 0.5) { c.fillStyle = "rgba(229,231,235,.75)"; c.fillRect(x0 - wAgo - 1, y, 2, fh); }
        if (kingRow) { c.strokeStyle = "#facc15"; c.lineWidth = 1.5; c.strokeRect(x0 - W + 0.75, y + 0.75, W - 1.5, h - 1.5); }
        // v7.31: the second line reads "61% of king · OI +2.1K"; the flow strip under the bar starts right of that text
        const oiR = OIM && OIM.get(+d.k[j]), oiT = oiR ? fmtOi(oiR.d) : "", pc = Math.round(Math.abs(row[j]) / (kMax || 1) * 100);
        let pcT = kingRow ? "👑 king" : `${pc}% of king`, rsv = 104;
        if (oiT && h >= 24) { c.font = "600 10px Roboto Mono, monospace";
          if (c.measureText(`${pcT} · ${oiT}`).width > W - 8) pcT = kingRow ? "👑" : `${pc}%`;   // a narrow ladder: "61% · OI +2.1K"
          rsv = Math.max(104, Math.ceil(c.measureText(`${pcT} · ${oiT}`).width) + 12); }
        if (window.botLadFlow) try { botLadFlow(P, c, d.k[j], x0, W, y, h, fh, big, rsv); } catch (e) {}   // v6.76 🌊 strike flow under the GexVex bar (PHX DNA)
        {  // v5.59: how much this strike grew or shrank in the last hour (15 min before v7.29), e.g. +36% (green) / −52% (red), NEW for a fresh one
          const a = Math.abs(ago[j]), b = Math.abs(row[j]), ch = a ? (b / a - 1) * 100 : null;
          const t = ch == null ? (b >= 0.1 * kMax ? "NEW" : "") : Math.abs(ch) >= 15 && Math.max(a, b) >= 0.05 * kMax ? `${ch > 0 ? "+" : "−"}${Math.min(999, Math.round(Math.abs(ch)))}%` : "";
          if (t && !DNA_TAB) { c.font = `800 ${h >= 14 ? 10.5 : 9}px Roboto Mono, monospace`; c.textAlign = "right"; c.textBaseline = "middle";
            const tw = c.measureText(t).width, tx = x0 - W - 3; c.fillStyle = "rgba(5,7,10,.85)"; c.fillRect(tx - tw - 3, y + h / 2 - 7, tw + 5, 14);
            c.fillStyle = ch == null || ch > 0 ? "#4ade80" : "#f87171"; c.fillText(t, tx, y + h / 2 + 0.5); }
        }
        const vt = `${kingRow ? "★ " : ""}${fmtK(d.k[j])} ${fmtM(row[j])}`;
        c.font = `800 ${h >= 24 ? 12 : 10.5}px Roboto Mono, monospace`;
        if (big && W >= c.measureText(vt).width + 40) {   // value bold white at the outer end; % of king underneath, like REAPER's ladder
          const vw = c.measureText(vt).width;
          c.textBaseline = "middle"; c.textAlign = "left"; c.shadowColor = "#000"; c.shadowBlur = 3; c.fillStyle = "#fff";
          c.fillText(vt, x0 - W + 4, y + fh / 2 + 0.5);
          if (h >= 24) { c.font = "600 10px Roboto Mono, monospace"; c.fillStyle = "#cbd5e1"; c.fillText(pcT, x0 - W + 4, y + h - 6);
            if (oiT) { const pw = c.measureText(`${pcT} · `).width; c.fillStyle = "#64748b"; c.fillText("·", x0 - W + 4 + c.measureText(`${pcT} `).width, y + h - 6);
              c.font = "800 10px Roboto Mono, monospace"; c.fillStyle = oiCol(oiR.d); c.fillText(oiT, x0 - W + 4 + pw, y + h - 6); } }
          else if (oiT) {   // a short row has one line: the OI change goes after the value when it fits
            c.font = "800 9.5px Roboto Mono, monospace"; const ow = c.measureText(oiT).width;
            if (W >= vw + ow + 48) { c.fillStyle = oiCol(oiR.d); c.fillText(oiT, x0 - W + 4 + vw + 8, y + fh / 2 + 0.5); }
          }
          c.shadowBlur = 0;
        }
        continue;
      }
      if (top.includes(j) && Math.abs(row[j]) > 0) {
        const gr = Math.abs(ago[j]) ? Math.abs(row[j]) / Math.abs(ago[j]) : null;
        c.font = "700 11px Roboto Mono, monospace"; c.textAlign = "right"; c.textBaseline = "middle";
        const dv = (Math.abs(row[j]) - Math.abs(ago[j])) * Math.sign(row[j] || 1);
        const txt = S.delta ? `${fmtK(d.k[j])} ${fmtM(row[j])}  ${Math.abs(row[j]) >= Math.abs(ago[j]) ? "+" : "−"}$${(Math.abs(Math.abs(row[j]) - Math.abs(ago[j])) / 10).toFixed(0)}M 15m` : `${fmtK(d.k[j])} ${fmtM(row[j])}${gr ? (gr >= 1 ? " ▲" : " ▼") + gr.toFixed(1) + "×" : ""}`;
        const col = S.delta ? (Math.abs(row[j]) >= Math.abs(ago[j]) ? "#4ade80" : "#f87171") : "#fff";
        if (combo) { labels.push([x0 - Math.max(wNow, wAgo) - 6, y + h / 2, txt, col]); continue; }
        const tw = c.measureText(txt).width; c.fillStyle = "rgba(0,0,0,.75)"; c.fillRect(x0 - Math.max(wNow, wAgo) - 10 - tw, y + h / 2 - 8, tw + 6, 16);
        c.fillStyle = col; c.fillText(txt, x0 - Math.max(wNow, wAgo) - 7, y + h / 2);
      }
    }
    if (combo) { c.font = "700 10.5px Roboto Mono, monospace"; for (const [x, y, t, col] of labels) if (xl == null || x - c.measureText(t).width - 10 > xl) place(P, c, m, x, y, t, col === "#fff" ? "#e2e8f0" : col, "rgba(5,7,10,.95)", "r"); }
    else rails(P, c, m, from, to, barW, { kingOnly: true });
  } else {
    const rMax = Math.min(16, Math.max(5, barW * 1.6));
    for (let b = from; b <= to; b++) {
      const bar = P.bars[b], x = ts.timeToCoordinate(bar.time); if (x == null) continue;
      for (const n of nodesAt(d, bar.last)) {
        const y = Y(n.k); if (y == null || y < -20 || y > m.height + 20) continue;
        const r = 1.5 + rMax * Math.sqrt(Math.abs(n.v) / dayMax);
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
        c.fillStyle = n.v > 0 ? "rgba(34,211,238,.55)" : "rgba(168,85,247,.6)"; c.fill();
        if (n.king) { c.lineWidth = 1.6; c.strokeStyle = "#facc15"; c.stroke(); }
      }
    }
  }
  flipLine(P, c, m, from, to, barW);
  if (S.spxLine) spxLine(P, c, m, from, to, barW);
  if (S.pops && V !== "profile" && !DNA_TAB) {   // the 🧬 DNA tab skips the ⚡ pops and % tags so the HUNT lines stay readable
    const last = P.bars[P.bars.length - 1].last;
    c.font = "700 12px Roboto Mono, monospace"; c.textAlign = "center"; c.textBaseline = "middle";
    for (const p of popsOf(d)) {
      if (p.i > last) continue;
      const t = d.T[p.i] - (d.T[p.i] % (S.tf * 60)), x = ts.timeToCoordinate(t), y = Y(d.k[p.j]);
      if (x == null || y == null) continue;
      const a = Math.abs(mat(d)[p.i][p.j]), b = Math.abs(mat(d)[p.i - POP.w][p.j]) || 1;
      const pt = `⚡${fmtK(d.k[p.j])} ${(a / b).toFixed(1)}×`; c.font = "800 10px Roboto Mono, monospace"; const tw = c.measureText(pt).width;
      c.fillStyle = "rgba(5,7,10,.85)"; c.fillRect(x - tw / 2 - 3, y - 17, tw + 6, 14); c.fillStyle = "#facc15"; c.fillText(pt, x, y - 10);
      c.strokeStyle = "rgba(250,204,21,.6)"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y - 3); c.lineTo(x, y); c.stroke();
    }
  }
  if (window.huntPaint) huntPaint(P, c, m);   // v6.37 🎯 HUNT lanes, play lines and touch plays
}
// v5.67: γ FLIP, the same flip REAPER shows (bot zero40.py): the midpoint between two neighbouring strikes where GEX
// changes sign, the one nearest spot. From GEX (0DTE or ALL as picked), per candle; strikes with no GEX are skipped.
function flipAt(d, i) {
  const G = d[S.exp === "0" ? "g0" : "gA"]?.[i]; if (!G) return null;
  const sp = d.P[i]; let pk = null, pg = 0, best = null;
  for (let j = 0; j < d.k.length; j++) {
    const g = G[j] || 0; if (!g) continue;
    if (pk != null && pg * g < 0) { const f = (pk + d.k[j]) / 2; if (best == null || Math.abs(f - sp) < Math.abs(best - sp)) best = f; }
    pk = d.k[j]; pg = g;
  }
  return best;
}
function flipLine(P, c, m, from, to, barW) {
  const d = P.d, ts = P.ch.timeScale(), Y = k => P.se.priceToCoordinate(k);
  // steadied like the rails: a new flip level only counts once it has held for 3 candles
  if (P.flipKey !== P.key + S.exp + P.bars.length) { const F = []; let hold = null;
    for (let b = 0; b < P.bars.length; b++) { const v = flipAt(d, P.bars[b].last), p = F[b - 1];
      if (b === 0 || p == null) { F.push(v); hold = null; continue; }
      if (v === p) { F.push(p); hold = null; continue; }
      hold = hold && hold.v === v ? { v, n: hold.n + 1 } : { v, n: 1 }; F.push(hold.n >= 3 ? v : p); }
    P.flips = F; P.flipKey = P.key + S.exp + P.bars.length; }
  c.save(); c.strokeStyle = "#fb923c"; c.lineWidth = 1.6; c.setLineDash([6, 4]); c.beginPath();
  let started = false, last = null;
  for (let b = from; b <= to; b++) {
    const f = P.flips[b], x = ts.timeToCoordinate(P.bars[b].time), y = f == null ? null : Y(f);
    if (x == null || y == null) { started = false; continue; }
    if (!started || (last && last[1] !== y)) { c.moveTo(x - barW / 2, y); started = true; } else c.lineTo(x - barW / 2, y);
    c.lineTo(x + barW / 2, y); last = [x, y, f];
  }
  c.stroke(); c.setLineDash([]);
  if (last) { const t = `γ FLIP ${last[2].toFixed(2)}`; c.font = "800 10px Roboto Mono, monospace"; const tw = c.measureText(t).width;
    const tx = Math.min(last[0] + 6, m.width - tw - 8), ty = Math.max(9, Math.min(m.height - 9, last[1]));
    c.fillStyle = "rgba(5,7,10,.9)"; c.fillRect(tx - 3, ty - 8, tw + 6, 16); c.strokeStyle = "#fb923c"; c.lineWidth = 1; c.strokeRect(tx - 3, ty - 8, tw + 6, 16);
    c.fillStyle = "#fb923c"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t, tx, ty + 0.5); }
  c.restore();
}
// Δ layer: the CHANGE heat, faded, behind the rails or the profile
function deltaHeat(P, c, M, from, to, barW, band, k) {
  const d = P.d, ts = P.ch.timeScale(); let dMax = 0;
  for (let i = 15; i < M.length; i++) for (let j = 0; j < d.k.length; j++) dMax = Math.max(dMax, Math.abs(Math.abs(M[i][j]) - Math.abs(M[i - 15][j])));
  if (!dMax) return;
  for (let b = from; b <= to; b++) {
    const bar = P.bars[b], x = ts.timeToCoordinate(bar.time), i = bar.last; if (x == null || i < 15) continue;
    for (let j = 0; j < d.k.length; j++) {
      const dv = Math.abs(M[i][j]) - Math.abs(M[i - 15][j]), a = Math.pow(Math.abs(dv) / dMax, 0.6); if (a < 0.12) continue;
      const bd = band(j); if (!bd) continue;
      c.fillStyle = `rgba(${dv > 0 ? "74,222,128" : "248,113,113"},${(a * k).toFixed(3)})`;
      c.fillRect(x - barW / 2, bd[0], barW + 0.5, Math.max(1, bd[1] - 0.5));
    }
  }
}
// "BUILDING": where the most gamma was added in the last 15 min, tagged with the dollars (spaced so tags don't pile up)
// One label placer for flags and tags: keeps each box inside the pane and nudges it down/up until it
// doesn't overlap a box already drawn this frame.
function place(P, c, m, x, y, txt, col, bg, anchor) {
  const w = c.measureText(txt).width + 8, h = 16, B = P.boxes || (P.boxes = []);
  let x0 = anchor === "c" ? x - w / 2 : anchor === "r" ? x - w : x + 3; x0 = Math.max(2, Math.min(m.width - w - (anchor === "r" ? 2 : 60), x0));
  const hit = yy => B.some(b => x0 < b.x + b.w + 2 && x0 + w + 2 > b.x && yy - 8 < b.y + b.h + 2 && yy + 8 + 2 > b.y);
  const clampY = yy => Math.max(10, Math.min(m.height - 10, yy));
  let yy = clampY(y);
  for (const dy of [0, 18, -18, 36, -36, 54, -54]) { const t = clampY(y + dy); if (!hit(t)) { yy = t; break; } if (dy === -54) return; }
  B.push({ x: x0, y: yy - 8, w, h });
  c.fillStyle = bg; c.fillRect(x0, yy - 8, w, h); c.strokeStyle = col; c.lineWidth = 1; c.strokeRect(x0 + 0.5, yy - 7.5, w - 1, h - 1);
  c.fillStyle = col; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(txt, x0 + 4, yy);
}
function building(P, c, M, from, to, m) {
  const d = P.d, ts = P.ch.timeScale(); let dMax = 0, lastX = -1e9;
  for (let i = 15; i < M.length; i++) for (let j = 0; j < d.k.length; j++) dMax = Math.max(dMax, Math.abs(M[i][j]) - Math.abs(M[i - 15][j]));
  c.font = "700 10.5px Roboto Mono, monospace"; c.textBaseline = "middle"; c.textAlign = "left";
  for (let b = from; b <= to; b++) {
    const bar = P.bars[b], x = ts.timeToCoordinate(bar.time), i = bar.last; if (x == null || i < 15 || x - lastX < 110) continue;
    let bj = -1, bv = 0;
    for (let j = 0; j < d.k.length; j++) { const dv = Math.abs(M[i][j]) - Math.abs(M[i - 15][j]); if (dv > bv) { bv = dv; bj = j; } }
    if (bj < 0 || bv < 0.35 * dMax) continue;
    const y = P.se.priceToCoordinate(d.k[bj]); if (y == null) continue;
    place(P, c, m, x, y - 14, `+$${(bv / 10).toFixed(0)}M ${fmtK(d.k[bj])}`, "#4ade80", "rgba(5,20,10,.92)", "c"); lastX = x;
  }
}
// RAILS: per candle, the King, the ceiling (biggest node above price) and the floor (biggest below), held for
// 3 candles before a change counts, so a one-snapshot flicker doesn't draw a roll. Shaded range between them,
// and a flag at every King move and roll.
// v5.68 STEADY (default on): a new King / ceiling / floor must be 20% bigger than the current one to take over, and
// price must clear a strike by 0.25% before it switches between ceiling and floor; then it still has to hold 3 candles.
// Replayed on 64 ticker-days (Dec 2-11) this cuts the changes by about 60% (King 7.5 → 3.3, ceiling 8.8 → 3.8,
// floor 7.1 → 2.9 a day). STEADY off = the plain biggest strike each candle, held 3 candles.
const ST = { lead: 1.2, buf: 0.0025 };
function railsOf(P) {
  const d = P.d, M = mat(d), out = [], hold = {}, cur = { K: -1, C: -1, F: -1 };
  for (let b = 0; b < P.bars.length; b++) {
    const bar = P.bars[b], row = M[bar.last], px = d.P[bar.last]; let mx = 0;
    for (const v of row) mx = Math.max(mx, Math.abs(v));
    const big = j => j >= 0 && Math.abs(row[j]) && Math.abs(row[j]) >= Math.max(0.1, S.clamp) * mx;   // tiny far strikes never become a rail
    const side = { K: () => true,
      C: j => S.steady && j === cur.F ? false : d.k[j] > px || (S.steady && j === cur.C && d.k[j] > px * (1 - ST.buf)),   // one strike, one side
      F: j => S.steady && j === cur.C ? false : d.k[j] < px || (S.steady && j === cur.F && d.k[j] < px * (1 + ST.buf)) };
    const pick = {};
    for (const f of ["K", "C", "F"]) {
      let w = -1; for (let j = 0; j < row.length; j++) if (big(j) && side[f](j) && (w < 0 || Math.abs(row[j]) > Math.abs(row[w]))) w = j;
      // steady: the current one stays while it is still valid and the challenger is not 20% bigger
      if (S.steady && w >= 0 && cur[f] >= 0 && w !== cur[f] && big(cur[f]) && side[f](cur[f]) && Math.abs(row[w]) < ST.lead * Math.abs(row[cur[f]])) w = cur[f];
      pick[f] = w;
    }
    const nx = {};
    for (const f of ["K", "C", "F"]) {
      const v = pick[f];
      if (b === 0 || cur[f] < 0) { nx[f] = v; hold[f] = null; continue; }
      if (v === cur[f]) { nx[f] = v; hold[f] = null; continue; }
      hold[f] = hold[f] && hold[f].v === v ? { v, n: hold[f].n + 1 } : { v, n: 1 };
      nx[f] = hold[f].n >= 3 ? v : cur[f];
    }
    Object.assign(cur, nx); out.push({ ...nx });
  }
  return out;
}
function rails(P, c, m, from, to, barW, o) {
  const d = P.d, ts = P.ch.timeScale(), R = railsOf(P), Y = k => P.se.priceToCoordinate(k);
  const M = mat(d);
  const line = (f, col, w) => {
    if (!o.delta) {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath(); let started = false, py = null;
      for (let b = from; b <= to; b++) {
        const j = R[b][f], x = ts.timeToCoordinate(P.bars[b].time); if (j < 0 || x == null) { started = false; continue; }
        const y = Y(d.k[j]); if (y == null) continue;
        if (!started) { c.moveTo(x - barW / 2, y); started = true; } else if (py !== y) c.lineTo(x - barW / 2, y);
        c.lineTo(x + barW / 2, y); py = y;
      }
      c.stroke(); return;
    }
    // Δ on: each candle's piece of the rail is thick when that node grew 1.2x+ in 15 min, thin and dashed when it shrank
    let py = null, px = null;
    for (let b = from; b <= to; b++) {
      const j = R[b][f], x = ts.timeToCoordinate(P.bars[b].time); if (j < 0 || x == null) { py = null; continue; }
      const y = Y(d.k[j]); if (y == null) continue;
      const i = P.bars[b].last, now = Math.abs(M[i][j]), ago = Math.abs(M[Math.max(0, i - 15)][j]) || 1, g = now / ago;
      c.strokeStyle = col; c.globalAlpha = g <= 0.8 ? 0.45 : 1; c.lineWidth = g >= 1.2 ? w + 2.5 : g <= 0.8 ? 1.2 : w;
      c.setLineDash(g <= 0.8 ? [4, 3] : []);
      c.beginPath();
      if (py != null && py !== y) { c.moveTo(px, py); c.lineTo(x - barW / 2, py); c.lineTo(x - barW / 2, y); } else c.moveTo(x - barW / 2, y);
      c.lineTo(x + barW / 2 + 0.5, y); c.stroke();
      py = y; px = x + barW / 2;
    }
    c.setLineDash([]); c.globalAlpha = 1;
  };
  if (!o.kingOnly) {
    for (let b = from; b <= to; b++) {   // the range between floor and ceiling
      const r = R[b], x = ts.timeToCoordinate(P.bars[b].time); if (r.C < 0 || r.F < 0 || x == null) continue;
      const y1 = Y(d.k[r.C]), y2 = Y(d.k[r.F]); if (y1 == null || y2 == null) continue;
      c.fillStyle = "rgba(148,163,184,.07)"; c.fillRect(x - barW / 2, y1, barW + 0.5, y2 - y1);
    }
    line("C", "#f87171", 2); line("F", "#4ade80", 2);
  }
  line("K", "#facc15", o.kingOnly ? 2 : 3);
  if (o.kingOnly) return;
  // flags where a rail moved
  c.font = "700 10.5px Roboto Mono, monospace"; c.textBaseline = "middle";
  const tag = (x, y, txt, col) => place(P, c, m, x, y, txt, col, "rgba(5,7,10,.9)");
  const lastX = {}, room = (f, x) => { if (lastX[f] != null && x - lastX[f] < 95) return false; lastX[f] = x; return true; };  // no label pile-ups
  for (let b = Math.max(1, from); b <= to; b++) {
    const r = R[b], p = R[b - 1], x = ts.timeToCoordinate(P.bars[b].time); if (x == null) continue;
    if (r.K !== p.K && r.K >= 0 && p.K >= 0 && room("K", x)) { const y = Y(d.k[r.K]); y != null && tag(x, y, `♛ ${fmtK(d.k[p.K])}→${fmtK(d.k[r.K])}`, "#facc15"); }
    if (r.C !== p.C && r.C >= 0 && p.C >= 0 && room("C", x)) { const y = Y(d.k[r.C]); y != null && tag(x, y - 12, `ceil ${d.k[r.C] > d.k[p.C] ? "▲" : "▼"} ${fmtK(d.k[r.C])}`, "#f87171"); }
    if (r.F !== p.F && r.F >= 0 && p.F >= 0 && room("F", x)) { const y = Y(d.k[r.F]); y != null && tag(x, y + 12, `floor ${d.k[r.F] > d.k[p.F] ? "▲" : "▼"} ${fmtK(d.k[r.F])}`, "#4ade80"); }
  }
}
// v5.89 SPX ♛ ON SPY: SPX often has a different King than SPY. The SPX King here is PHOENIX's own King rule (railsOf:
// STEADY, 3-candle hold, the GEX/VEX and 0DTE/ALL picked) run on SPX's map, matched to the SPY candles by time, and
// put in SPY dollars with that minute's ratio (SPX level × SPY ÷ SPX, the same live ratio Trinity uses in the app).
function spxKing(P) {
  const d = P.d, dx = P.dx; if (P.sym !== "SPY" || !d || !dx || !P.bars.length) return null;
  const tEnd = d.T[P.bars[P.bars.length - 1].last]; let n = -1;
  for (let i = 0; i < dx.T.length && dx.T[i] <= tEnd; i++) n = i;
  if (n < 0) return null;
  const xb = candles(dx, n, null), R = railsOf({ d: dx, bars: xb }), at = new Map(xb.map((b, i) => [b.time, i]));
  const pts = P.bars.map(b => { const i = at.get(b.time); if (i == null || R[i].K < 0) return null;
    const spx = dx.P[xb[i].last], spy = d.P[b.last]; if (!spx || !spy) return null;
    const k = dx.k[R[i].K]; return { k, v: +(k * spy / spx).toFixed(2) }; });
  let e = pts.length - 1; while (e >= 0 && !pts[e]) e--;
  if (e < 0) return null;
  let s = e; while (s > 0 && pts[s - 1] && pts[s - 1].k === pts[e].k) s--;
  return { pts, k: pts[e].k, v: pts[e].v, since: P.bars[s].time };
}
function spxChip(P) {
  const b = P.el.querySelector(".spxk"), k = P.sk; if (!b) return;
  if (!k) { b.hidden = true; return; }
  const px = P.bars[P.bars.length - 1].close, gap = k.v - px, up = gap >= 0;
  b.hidden = false; b.classList.toggle("on", !!S.spxLine);
  b.innerHTML = `<b>SPX ♛${fmtK(k.k)} = ${k.v.toFixed(2)}</b><i>${up ? "▲ +" : "▼ −"}${Math.abs(gap).toFixed(2)} ${up ? "over" : "under"} price · since ${hm(k.since)}</i>`;
}
// the line: where the SPX King sat each candle, in SPY dollars; stepped like the rails, dashed pale gold on a dark halo
function spxLine(P, c, m, from, to, barW) {
  const k = P.sk; if (!k) return;
  const ts = P.ch.timeScale(), seg = [];
  let cur = null;
  for (let b = from; b <= Math.min(to, k.pts.length - 1); b++) {
    const p = k.pts[b], x = ts.timeToCoordinate(P.bars[b].time), y = p ? P.se.priceToCoordinate(p.v) : null;
    if (x == null || y == null) { cur = null; continue; }
    if (!cur) { cur = [[x - barW / 2, y]]; seg.push(cur); } else if (cur[cur.length - 1][1] !== y) cur.push([x - barW / 2, y]);
    cur.push([x + barW / 2, y]);
  }
  c.save(); c.lineJoin = "round";
  for (const [w, col, dash] of [[4.5, "rgba(0,0,0,.75)", []], [2, "#fde68a", [6, 4]]]) {
    c.lineWidth = w; c.strokeStyle = col; c.setLineDash(dash);
    for (const s of seg) { c.beginPath(); s.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
  }
  c.restore();
}
window.togSpx = () => { S.spxLine = !S.spxLine; try { localStorage.setItem("ph_spx_line", S.spxLine ? "1" : "0"); } catch (e) {}
  PANES.forEach(P => { spxChip(P); P.prim.req && P.prim.req(); }); legend(); };
function ladder(P) {
  const d = P.d; if (!d) return;
  const i = Math.min(S.rp && S.cur != null ? S.cur : d.T.length - 1, d.T.length - 1);
  const row = mat(d)[i], prev = mat(d)[Math.max(0, i - 15)];
  const tot = row.reduce((a, x) => a + Math.abs(x), 0) || 1;
  const popSet = new Set(popsOf(d).filter(p => p.i <= i && p.i > i - 30).map(p => p.j));
  const ns = nodesAt(d, i).sort((a, b) => b.k - a.k);
  const notLive = P === PANES[0] && !d.live && !LIVE && !S.dayPicked && !LINK.day && !S.rp;   // v5.94: fell back to a stored day
  if (DNA_TAB && P === PANES[0]) {   // 🧬 the DNA tab's header: LIVE or REPLAY, the day (pick another), price and time
    const ds = daysOf(P.sym).slice().reverse(), live = isLive(P.sym, S.day) && S.day === todayET();
    P.el.querySelector(".ph").innerHTML = `<button class="ph-ts" onclick="dnaSymStep(-1)" aria-label="Previous ticker">◀</button><button class="ph-sym${SD.open ? " on" : ""}" onclick="dnaSymTog()" aria-label="Pick a ticker from your watch list">${P.sym}<i>▾</i></button><button class="ph-ts" onclick="dnaSymStep(1)" aria-label="Next ticker">▶</button>${S.rp ? `<span class="ph-m rp">⏪ REPLAY</span>` : live ? `<span class="ph-m lv">●<span class="ph-lt"> LIVE</span></span>` : `<span class="ph-m">○<span class="ph-lt"> CLOSED</span></span>`}`
      + `<button class="ph-st" onclick="dnaStep(-1)" aria-label="Day before"${ds.indexOf(S.day) >= ds.length - 1 ? " disabled" : ""}>◀</button>`
      + `<select class="ph-day" onchange="dnaDay(this.value)" aria-label="Day">${ds.map(x => `<option value="${x}"${x === S.day ? " selected" : ""}>${LIVE && x === LIVE.date && x === todayET() ? "● " : ""}${innerWidth <= 430 ? dnaDateS(x) : dnaDate(x)}</option>`).join("")}</select>`
      + `<button class="ph-st" onclick="dnaStep(1)" aria-label="Day after"${ds.indexOf(S.day) <= 0 ? " disabled" : ""}>▶</button>`
      + `<span class="px">${d.P[i].toFixed(2)}</span><span class="mu">${hm(d.T[i])} ET</span>`
      + `<button class="ph-rp${S.rp ? " on" : ""}" onclick="setRp(${S.rp ? 0 : 1})">${S.rp ? (live ? "● GO LIVE" : `✕<span class="ph-rt"> END</span>`) : `⏪<span class="ph-rt"> REPLAY</span>`}</button>` + (window.blBtn ? blBtn(P.sym) : "") + `<button class="ph-more${DMORE ? " on" : ""}" onclick="dnaMoreTog()">MORE ▾</button>`;
  } else
  P.el.querySelector(".ph").innerHTML = `<b>${P.sym}</b>${d.live ? `<span class="lv">● LIVE</span>` : ""}${notLive ? `<button class="ph-nl" onclick="liveRetry()" title="${LV.err || "no live data"}">⚠ NOT LIVE · ${d.date.slice(5)} · ${LV.err || "no live data"} ↻</button>` : ""}<span class="px">${d.P[i].toFixed(2)}</span><span class="mu">${hm(d.T[i])} ET · ${S.exp === "0" ? "0DTE " + d.exp0.slice(5) : `all ${d.nexp} expiries`} · ${S.greek === "g" ? "GEX" : "VEX"}</span>${P === PANES[0] ? `<button class="ph-rp${S.rp ? " on" : ""}" onclick="setRp(${S.rp ? 0 : 1})">${S.rp ? "✕ REPLAY" : "⏪ REPLAY"}</button>` : ""}`;
  // v5.52: one tap = an alert. The bell row holds the King and the ceiling / floor rails at this moment; every node card is a bell too.
  const rl = P.bars.length ? railsOf(P)[P.bars.length - 1] : {}, at = j => j != null && j >= 0 ? d.k[j] : null;
  const fq = flipAt(d, i), fk = fq == null ? null : Math.round(fq * 100) / 100;
  const bells = [["♛ KING", at(rl.K), "k"], ["▲ CEILING", at(rl.C), "c"], ["▼ FLOOR", at(rl.F), "f"], ["γ FLIP", fk, "x"]].filter(b => b[1] != null)
    .map(([l, k, c]) => `<button class="bl ${c}" onclick="phAlert('${P.sym}',${k},'${l.slice(2).toLowerCase()}')">🔔 ${l} ${fmtK(k)}</button>`).join("");
  P.el.querySelector(".lad").innerHTML = (bells ? `<div class="bells">${bells}</div>` : "") + ns.map(n => {
    const pv = Math.abs(prev[n.j]) || 0, gr = pv ? Math.abs(n.v) / pv : null;
    return `<div class="nd ${n.v > 0 ? "p" : "n"} ${n.king ? "k" : ""}" onclick="phAlert('${P.sym}',${n.k},'${n.king ? "king" : "node"}')" title="alert when price crosses ${fmtK(n.k)}"><b>🔔 ${n.king ? "♛ " : ""}${fmtK(n.k)}</b> ${fmtM(n.v)} <i>${Math.round(Math.abs(n.v) / tot * 100)}%</i>`
      + `${gr ? ` <span class="${gr >= 1 ? "up" : "dn"}">${gr >= 1 ? "▲" : "▼"}${gr.toFixed(1)}× 15m</span>` : ""}${popSet.has(n.j) ? ` <span class="pop">⚡</span>${d.live ? popTag(P.sym, n.k) : ""}` : ""}</div>`;
  }).join("") || `<span class="mu">no nodes</span>`;
  if (window.huntCard) huntCard(P);   // v6.37 🎯 HUNT card
}
// v5.52: one-tap alert: "price crosses this level", saved as one of your 🎯 MY ALERTS rules by the app (phone only, never Discord)
window.phAlert = (sym, px, what) => {
  if (window.parent === window) { flash("Open PHOENIX from the app's tab to set alerts."); return; }
  window.parent.postMessage({ gexvex: "alert", sym, px, what }, location.origin);
};
function flash(t) {
  let el = $("flash"); if (!el) { el = document.createElement("div"); el.id = "flash"; document.body.appendChild(el); }
  el.textContent = t; el.className = "on"; clearTimeout(flash.t); flash.t = setTimeout(() => el.className = "", 3200);
}
window.addEventListener("message", e => { if (e.origin === location.origin && e.data?.gexvex === "alert-ok") flash(e.data.msg); });
async function draw(resetView) {
  const syms = S.tri ? ["SPX", "SPY", "QQQ"] : [S.sym];
  if (PANES.map(p => p.sym).join() !== syms.join()) {
    const dk = $("dock"); if (dk && dk.closest(".pane")) $("panes").after(dk);   // v6.57: PHX DNA keeps the replay bar inside the pane; save it before the pane goes
    PANES.splice(0).forEach(p => { p.ch.remove(); p.el.remove(); });
    $("panes").className = "panes " + (syms.length > 1 ? "n3" : "n1");
    syms.forEach(makePane); resetView = true;
  }
  const tok = (draw.tok = (draw.tok || 0) + 1), panes = PANES.slice();
  // v7.07 speed: the map and the 1-minute bars are fetched side by side (the bars don't need the map), not one after the other
  await Promise.all(panes.map(P => Promise.all([(async () => { try { P.d = await load(P.sym, S.day); } catch (e) { if (!P.d || P.d.date !== S.day) P.d = null; } })(), fastBars(P)])).concat(
    panes.filter(P => P.sym === "SPY").map(async P => { P.dx = await load("SPX", S.day).catch(() => null); })));   // v5.89 SPX ♛ ON SPY
  if (tok !== draw.tok || panes[0] !== PANES[0]) return;   // a newer tap already redrew
  $("boot")?.remove();   // v7.14: the LOADING label goes with the first answer (a chart, or the "No map" note)
  if (!PANES[0].d) { flash(`No map for ${PANES[0].sym} on ${S.day} yet.`); if (isLive(PANES[0].sym, S.day)) S.stale = true; return; }   // v7.09: a live day asks again on the next 5 s tick
  const n = PANES[0].d.T.length;
  if (S.cur == null || S.cur >= n) S.cur = n - 1;
  for (const P of PANES) {
    if (!P.d) continue;
    const upto = S.rp ? Math.min(S.cur, P.d.T.length - 1) : P.d.T.length - 1;
    P.bars = candles(P.d, upto, P);
    const key = `${S.day}|${S.tf}`;
    // feed the chart: a full reload unless replay moved forward by at most one candle (then update in place)
    const nb = P.bars.length, prevN = P.sent || 0, prevT = P.lastT;
    const small = !DNA_TAB && S.rp && key === P.key && prevN && (nb === prevN || nb === prevN + 1) && P.bars[prevN - 1] && P.bars[prevN - 1].time === prevT;
    if (!small) P.se.setData(DNA_TAB && S.rp ? P.bars.concat(dnaRest(P)) : P.bars);   // 🧬 DNA tab: the axis spans the whole session while you replay
    else { if (nb === prevN + 1) P.se.update(P.bars[nb - 2]); P.se.update(P.bars[nb - 1]); }
    P.sent = nb; P.lastT = nb ? P.bars[nb - 1].time : null;
    if (key !== P.key || resetView) {
      P.key = key;
      P.ch.priceScale("right").applyOptions({ autoScale: true });   // v5.77: a drag on one day no longer leaves the next day's candles off-screen
      if (!S.rp || DNA_TAB) P.ch.timeScale().fitContent(); else P.ch.timeScale().scrollToRealTime();
    }
    P.sk = spxKing(P); spxChip(P);
    ladder(P); P.prim.req && P.prim.req();
  }
  dock();
  if (OB.day !== S.day || isLive("SPY", S.day)) obRefresh();
  nfPaint();
  if (CB.open && Date.now() - CB.at > 300000) cbLoad(); cbPaint();
}

const seg = (opts, cur, set) => `<span class="seg">${opts.map(([v, l]) => `<button class="${String(v) === String(cur) ? "on" : ""}" onclick="${set}(${JSON.stringify(v).replace(/"/g, "'")})">${l}</button>`).join("")}</span>`;
const FOLD = { get: k => { try { return localStorage.getItem("ph_fold_" + k) !== "0"; } catch (e) { return true; } },   // folded unless opened
  set: (k, v) => { try { localStorage.setItem("ph_fold_" + k, v ? "1" : "0"); } catch (e) {} } };
const VLAB = { combo: "═▤ RAILS + PROFILE", rails: "═ RAILS", heat: "▦ HEAT", change: "± CHANGE", profile: "▤ PROFILE", orbs: "◉ ORBS" };
window.togFold = k => { FOLD.set(k, !FOLD.get(k)); if (k === "ctl") { rows(); legend(); } else res(); PANES.forEach(p => p.ch.timeScale().applyOptions({})); };
// v5.64: the watch list strip, always on screen above the chart: indices, 🔱 TRINITY, the app's active watch list
// (same lists as TERMINAL, ⇄ cycles them) and ALL for every ticker with a map. ● live today, ○ stored days only.
const WL = { all: false };
const lsAll = () => { try { const l = JSON.parse(localStorage.getItem("gexvex_lists") || "null"); if (Array.isArray(l) && l.length) return l; } catch (e) {}
  return [{ name: "CORE", t: ["SPY", "QQQ", "NVDA", "AAPL", "TSLA", "MSFT", "SMH"] }]; };
const lsCur = () => { const L = lsAll(); let a = null; try { a = localStorage.getItem("gexvex_list_active"); } catch (e) {} return L.find(x => x.name === a) || L[0]; };
window.wlList = () => { const L = lsAll(), i = L.indexOf(lsCur()), n = L[(i + 1) % L.length]; try { localStorage.setItem("gexvex_list_active", n.name); } catch (e) {} wl(); };
window.wlAll = () => { WL.all = !WL.all; wl(); };
// v5.66: ← / → step through the strip (tickers with a map, in the strip's order), wrapping at the ends
window.wlStep = d => { const L = [...document.querySelectorAll("#wl .wc:not(.off)")].map(b => b.dataset.s); if (!L.length) return;
  const i = L.indexOf(S.tri ? "TRI" : S.sym); setSym(L[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + L.length) % L.length]); };
const wlKey = e => { if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return false;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); wlStep(e.key === "ArrowRight" ? 1 : -1); return true; } return false; };
document.addEventListener("keydown", wlKey);
window.addEventListener("message", e => { if (e.origin === location.origin && e.data?.gexvex === "wlstep" && IDX) wlStep(e.data.d > 0 ? 1 : -1); });
function wl() {
  const el = $("wl"); if (!el) return;
  const cur = S.tri ? "TRI" : S.sym, IXS = ["SPY", "QQQ", "SPX", "IWM"];
  const chip = (v, l, cls = "") => { const has = v === "TRI" || hasSym(v), lv = v !== "TRI" && LIVE && LIVE.syms.has(v);
    return `<button class="wc${v === cur ? " on" : ""}${has ? "" : " off"} ${cls}" data-s="${v}" onclick="setSym('${v}')">${v === "TRI" ? "" : `<i class="${lv ? "lv" : ""}">${lv ? "●" : has ? "○" : "·"}</i>`}${l}</button>`; };
  const L = lsCur(), mine = (L.t || []).map(t => String(t).toUpperCase()).filter((t, i, a) => a.indexOf(t) === i && !IXS.includes(t));
  const every = WL.all ? [...new Set([...Object.keys(IDX || {}), ...(LIVE ? [...LIVE.syms] : [])])].filter(t => !IXS.includes(t) && !mine.includes(t)).sort() : [];
  const extra = cur !== "TRI" && !IXS.includes(cur) && !mine.includes(cur) && !every.includes(cur) ? [cur] : [];
  el.innerHTML = IXS.map(t => chip(t, t)).join("") + chip("TRI", "🔱 TRI")
    + `<span class="wsep"></span><button class="wl-btn" onclick="wlList()">${L.name} ⇄</button>`
    + [...extra, ...mine].map(t => chip(t, t)).join("")
    + `<button class="wl-btn" onclick="wlAll()">${WL.all ? "LESS ◂" : "ALL ▸"}</button>` + every.map(t => chip(t, t, "dim")).join("");
  const on = el.querySelector(".wc.on"); if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
}
// v5.87 🧭 OPEN BIAS (Skylit-style open read): at 9:33 ET, where each index's all-expiry King sits (bias), whether the
// front expiry's King agrees (confirm), 3/3 when SPX, SPY and QQQ all point the same way; then what happened, plus a
// record over every day PHOENIX has. Test so far (Dec 2-16): no edge beyond drift on the indices; it is scored here to learn.
const OB = { open: (() => { try { return localStorage.getItem("ph_ob") === "1"; } catch (e) { return false; } })(), rec: null, busy: false, day: null, cs: null };
const OB_IX = ["SPX", "SPY", "QQQ"];
function obCase(d) {
  if (!d || !d.T?.length) return null;
  const mins = d.T.map(x => Math.floor((x % 86400) / 60)), i = mins.findIndex(m => m >= 573);
  if (i < 0 || mins[i] > 583) return null;
  const s0 = d.P[i], ks = d.k;
  const kg = (row, side) => { let b = null; (row || []).forEach((g, j) => { if (!g) return; const k = ks[j];
    if ((side > 0 && k <= s0) || (side < 0 && k >= s0)) return; if (!b || Math.abs(g) > Math.abs(b.g)) b = { k, g }; }); return b ? b.k : null; };
  const KA = kg(d.gA[i], 0), K0 = kg(d.g0[i], 0); if (KA == null || K0 == null) return null;
  const sA = KA > s0 ? 1 : -1, ok = (K0 > s0 ? 1 : -1) === sA, last = d.P.length - 1, px = d.P[last];
  let hit = null; for (let j = i; j <= last; j++) if ((d.P[j] - KA) * sA >= 0) { hit = j; break; }
  const mir = s0 - (KA - s0); let mh = false; for (let j = i; j <= last; j++) if ((d.P[j] - mir) * -sA >= 0) { mh = true; break; }
  return { s0, KA, K0, sA, ok, opp: kg(d.gA[i], -sA), hit: hit == null ? null : hm(d.T[hit]), mh, px,
           ret: (px - s0) / s0 * 100, held: hit == null ? null : (px - KA) * sA >= 0, done: mins[last] >= 955 };
}
const obThree = cs => { const c = OB_IX.map(s => cs[s]).filter(Boolean); return c.length === 3 && c.every(x => x.ok) && new Set(c.map(x => x.sA)).size === 1 ? c[0].sA : 0; };
async function obDay(day) {
  const cs = {}; await Promise.all(OB_IX.map(async s => { if (!daysOf(s).includes(day)) return; try { cs[s] = obCase(await load(s, day)); } catch (e) {} })); return cs;
}
async function obRecord() {
  if (OB.rec || OB.busy) return; OB.busy = true; obPaint();
  const days = daysOf("SPY").filter(x => OB_IX.every(s => daysOf(s).includes(x)));
  const C = [], three = [];
  for (const day of days) { const cs = await obDay(day), t = obThree(cs);
    OB_IX.forEach(s => { const c = cs[s]; if (c && c.done) { C.push(c); if (t) three.push(c); } }); }
  const st = A => { if (!A.length) return null; const tr = A.map(c => c.ret * c.sA), lg = A.map(c => c.ret), avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const m = avg(lg), dr = A.map(c => c.sA * (c.ret - m)), sd = Math.sqrt(avg(dr.map(x => (x - avg(dr)) ** 2))) || 1, tg = A.filter(c => c.hit);
    return { n: A.length, hit: Math.round(100 * tr.filter(x => x > 0).length / A.length), avg: avg(tr), lhit: Math.round(100 * lg.filter(x => x > 0).length / A.length), lavg: m,
      kr: Math.round(100 * tg.length / A.length), mr: Math.round(100 * A.filter(c => c.mh).length / A.length), held: tg.filter(c => c.held).length, tg: tg.length,
      dr: avg(dr), t: avg(dr) / sd * Math.sqrt(A.length) }; };
  OB.rec = { days: days.length, all: st(C), ok: st(C.filter(c => c.ok)), three: st(three), n3: three.length / 3 };
  OB.busy = false; obPaint();
}
window.obTog = () => { OB.open = !OB.open; try { localStorage.setItem("ph_ob", OB.open ? "1" : "0"); } catch (e) {} if (OB.open) obRecord(); obPaint(); res(); };
async function obRefresh() { const day = S.day; if (!day) return; const cs = await obDay(day); if (day !== S.day) return; OB.day = day; OB.cs = cs; obPaint(); }
function obPaint() {
  const el = $("ob"); if (!el) return;
  const cs = OB.cs || {}, t = obThree(cs), f = v => Number.isInteger(v) ? v : +v.toFixed(2), pc = v => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
  const one = s => { const c = cs[s]; if (!c) return `<span class="ob-x">${s} —</span>`;
    return `<span class="ob-x ${c.sA > 0 ? "u" : "d"}">${s} ${c.sA > 0 ? "▲" : "▼"}<em>${f(c.KA)}</em><i class="${c.ok ? "y" : "n"}">${c.ok ? "✓" : "✗"}</i></span>`; };
  const any = OB_IX.some(s => cs[s]);
  const badge = !any ? `<span class="ob-b">waits for 9:33</span>` : t ? `<span class="ob-b ${t > 0 ? "u" : "d"}">3/3 ${t > 0 ? "▲" : "▼"}</span>` : `<span class="ob-b">MIXED</span>`;
  let body = "";
  if (OB.open) {
    body = `<div class="ob-d">` + OB_IX.map(s => { const c = cs[s]; if (!c) return `<div><b>${s}</b> no map at 9:33</div>`;
      return `<div><b class="${c.sA > 0 ? "u" : "d"}">${s}</b> 9:33 ${f(c.s0)} · King (all exp) <b>${f(c.KA)}</b> ${c.sA > 0 ? "above" : "below"} · ${c.sA > 0 ? "floor" : "ceiling"} ${c.opp ?? "—"} · front King ${f(c.K0)} ${c.ok ? "✓ agrees" : "✗ disagrees"}`
        + ` · ${c.hit ? `King tagged ${c.hit}${c.done ? ` · ${c.held ? "held past it at the close" : "back through at the close"}` : ""}` : "King not tagged"} · ${c.done ? "close" : "now"} ${pc(c.ret)} from 9:33</div>`; }).join("");
    const R = OB.rec, row = (l, x) => !x ? "" : `<div><b>${l}</b> n ${x.n} · toward King to close ${x.hit}% hit, ${pc(x.avg)} vs just long ${x.lhit}%, ${pc(x.lavg)} · King reached ${x.kr}% vs mirror ${x.mr}%${x.tg ? ` · held after tag ${x.held}/${x.tg}` : ""}<br><s>drift removed ${pc(x.dr)} a trade, t ${x.t.toFixed(2)}</s></div>`;
    body += `<div class="ob-r"><div class="ob-h">RECORD · ${R ? `${R.days} days, every index at 9:33` : OB.busy ? "loading every stored day…" : ""}</div>`
      + (R ? row("ALL", R.all) + row("FRONT AGREES", R.ok) + row(`3/3 DAYS (${R.n3})`, R.three) : "") + `</div></div>`;
  }
  el.innerHTML = `<button class="fold ob ${OB.open ? "open" : ""}" onclick="obTog()"><b>🧭 OPEN</b>${badge}<span>${OB_IX.map(one).join("")}</span><i class="fb">${OB.open ? "HIDE ▴" : "SHOW ▾"}</i></button>${body}`;
}
// v6.25 💰 NET FLOW (Jardey 12-21: "On Phoenix I'd like to also see the net flow in this as well"). The app's own net
// options flow (bot net_flow.py: premium bought at the ask minus sold at the bid, single-leg prints, calls and puts apart),
// read from the parent app's live snapshot (window.parent.gvLiveData()). Bar = the ticker on screen plus SPX / SPY / QQQ /
// IWM, today's call minus put premium (every expiry; 0DTE when that's all there is); SHOW = call, put and net for today,
// 0DTE and the week, and today's cumulative call vs put lines against price. Live day only: the bot keeps no per-day flow
// for the stored PHOENIX days beyond the week view.
const NF = { open: (() => { try { return localStorage.getItem("ph_nf") === "1"; } catch (e) { return false; } })() };
const NF_IX = ["SPX", "SPY", "QQQ", "IWM"];
// v6.29 ◉ THE READ: a live pop gets the parent's WHY split for that strike (bot node_why.py on the REAPER block):
// REAL = IV or heavy trading built it, PRICE = price moved to it, CLOCK = time to expiry. Live day only.
function popTag(sym, k) {
  try {
    const L = window.parent !== window && window.parent.gvLiveData ? window.parent.gvLiveData() : null;
    const b = L?.zero40?.blocks?.[sym], e = b ? (b.exps || [b])[0] : null, i = e?.k ? e.k.indexOf(k) : -1, w = e?.why?.["15m"];
    if (i < 0 || !w || w.p[i] == null) return "";
    const ps = [["P", w.p[i]], ["T", w.t[i]], ["V", w.v[i]]].filter(x => x[1] > 0).sort((a, c) => c[1] - a[1]);
    const lead = ps[0]?.[0], last = (e.dna?.[i] || "").slice(-1), m = e.vol?.[i] != null && e.oi?.[i] ? e.vol[i] / e.oi[i] : 0;
    const tag = lead === "P" ? "PRICE" : (lead === "V" || last === "F" || m >= 0.5) ? "REAL" : lead === "T" ? "CLOCK" : "";
    return tag ? ` <span class="pop-t ${tag === "REAL" ? "r" : ""}">${tag}</span>` : "";
  } catch (e) { return ""; }
}
function nfData() { try { return window.parent !== window && window.parent.gvLiveData ? window.parent.gvLiveData()?.flow?.net || null : null; } catch (e) { return null; } }
const nfMoney = v => { if (v == null || !isFinite(v)) return "—"; const a = Math.abs(v), sg = v < 0 ? "−" : "+";
  return a >= 1e9 ? `${sg}$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${sg}$${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${sg}$${Math.round(a / 1e3)}K` : `${sg}$${Math.round(a)}`; };
const nfCls = v => v > 0 ? "u" : v < 0 ? "d" : "";
function nfDay(T) { const t = T?.today?.t?.length ? T.today : T?.zero?.t?.length ? T.zero : null; return t ? { s: t, tag: t === T.today ? "all exp" : "0DTE" } : null; }
function nfLines(s) {
  const n = s.t.length; if (n < 2) return "";
  const W = 360, H = 120, L = 4, R = 44, Tp = 6, B = 14, iw = W - L - R, ih = H - Tp - B;
  const v = [...s.call, ...s.put].filter(x => x != null); let lo = Math.min(0, ...v), hi = Math.max(0, ...v); if (hi === lo) hi = lo + 1;
  const x = i => L + i * iw / (n - 1), y = q => Tp + (hi - q) * ih / (hi - lo);
  const pts = (a, f) => a.map((q, i) => q == null ? null : `${x(i).toFixed(1)},${f(q).toFixed(1)}`).filter(Boolean).join(" ");
  const px = (s.price || []).filter(q => q != null), pl = Math.min(...px), ph = Math.max(...px), py = q => Tp + (ph === pl ? ih / 2 : (ph - q) * ih / (ph - pl));
  let g = `<line x1="${L}" x2="${W - R}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="#334155" stroke-dasharray="3 3"/>`
    + `<polyline points="${pts(s.call, y)}" fill="none" stroke="#22c55e" stroke-width="1.6"/><polyline points="${pts(s.put, y)}" fill="none" stroke="#ef4444" stroke-width="1.6"/>`;
  if (px.length) g += `<polyline points="${pts(s.price, py)}" fill="none" stroke="#e2e8f0" stroke-width="1" opacity=".8"/>`
    + `<text x="${W - R + 3}" y="${Tp + 8}" fill="#e2e8f0" font-size="9">${ph.toFixed(2)}</text><text x="${W - R + 3}" y="${Tp + ih}" fill="#e2e8f0" font-size="9">${pl.toFixed(2)}</text>`;
  g += `<text x="${L + 2}" y="${Tp + 8}" fill="#94a3b8" font-size="9">${nfMoney(hi)}</text><text x="${L + 2}" y="${Tp + ih - 2}" fill="#94a3b8" font-size="9">${nfMoney(lo)}</text>`
    + `<text x="${L}" y="${H - 3}" fill="#94a3b8" font-size="9">${s.t[0]}</text><text x="${W - R}" y="${H - 3}" fill="#94a3b8" font-size="9" text-anchor="end">${s.t[n - 1]}</text>`;
  return `<svg class="nf-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}</svg>`;
}
window.nfTog = () => { NF.open = !NF.open; try { localStorage.setItem("ph_nf", NF.open ? "1" : "0"); } catch (e) {} nfPaint(); res(); };
function nfPaint() {
  const el = $("nf"); if (!el) return;
  const net = nfData(), sym = S.tri ? "SPY" : S.sym, live = LIVE && S.day === LIVE.date;
  if (!net || !net.tickers) { el.innerHTML = `<button class="fold nf" onclick="nfTog()"><b>💰 NET FLOW</b><span class="ob-x">${window.parent === window ? "open PHOENIX from the app to see it" : "no net flow yet: it fills in during market hours"}</span><i class="fb">${NF.open ? "HIDE ▴" : "SHOW ▾"}</i></button>`; return; }
  const one = t => { const d = nfDay(net.tickers[t]); const v = d?.s?.total?.net; return `<span class="ob-x ${nfCls(v)}">${t} ${v > 0 ? "▲" : v < 0 ? "▼" : ""}<em>${d ? nfMoney(v) : "—"}</em></span>`; };
  const syms = [sym, ...NF_IX.filter(t => t !== sym)], me = nfDay(net.tickers[sym]), mv = me?.s?.total?.net;
  const badge = me ? `<span class="ob-b ${nfCls(mv)}">${sym} ${nfMoney(mv)}</span>` : `<span class="ob-b">${sym} —</span>`;
  let body = "";
  if (NF.open) {
    const T = net.tickers[sym] || {}, row = (l, x) => { const t = x?.total; return t ? `<div><b>${l}</b> calls <b class="${nfCls(t.call)}">${nfMoney(t.call)}</b> · puts <b class="${nfCls(-(t.put || 0))}">${nfMoney(t.put)}</b> · call − put <b class="${nfCls(t.net)}">${nfMoney(t.net)}</b></div>` : `<div><b>${l}</b> no flow yet</div>`; };
    const src = net.source === "uw" ? "Unusual Whales, all prints" : net.source === "summary" ? "Tradytics, all prints" : "the bot's $25K+ prints";
    body = `<div class="ob-d">${!live ? `<div class="mu">Net flow is today's only; the day on screen is ${S.day}.</div>` : ""}${row("TODAY", T.today)}${row("0DTE", T.zero)}${row("WEEK", T.week)}`
      + (me ? nfLines(me.s) + `<div class="mu">Green: net call premium · red: net put premium (cumulative, ${me.tag}) · white: price. Green over red leans bullish.</div>` : "")
      + `<div class="mu">${src} · updated ${String(net.updated_at || "—").replace(/[<>&]/g, "")}</div></div>`;
  }
  el.innerHTML = `<button class="fold nf ${NF.open ? "open" : ""}" onclick="nfTog()"><b>💰 NET FLOW</b>${badge}<span>${syms.slice(1).map(one).join("")}</span><i class="fb">${NF.open ? "HIDE ▴" : "SHOW ▾"}</i></button>${body}`;
}
// v6.26 🔮 CRYSTAL BALL (Jardey 12-21: "a crystal ball module that predicts the node increases if price goes bearish or
// bullish"; "an option for zero DTE or two DTE"; "Build it"). The bot stores each 5-min chain read's open interest and
// IV per strike and expiry (/api/crystal); OI doesn't change during the day, so the map at another price is arithmetic:
// re-price every contract's gamma there (calls +, puts −). Scenarios: price ±0.25 / ±0.5 daily ATR. It can't see new
// trades. Test (Dec 2-11 stored 0DTE maps): given the price that came 30 min later, it named the new King in 44 of 64 moves.
const CB = { open: (() => { try { return localStorage.getItem("ph_cb") === "1"; } catch (e) { return false; } })(),
  mode: (() => { try { return localStorage.getItem("ph_cb_mode") || "0"; } catch (e) { return "0"; } })(), step: 0, snap: null, sym: null, at: 0, err: "", busy: false };
const CB_STEPS = [-0.5, -0.25, 0, 0.25, 0.5];
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
function cbGamma(S, K, t, iv) { if (!(S > 0 && K > 0 && t > 0 && iv > 0)) return 0; const srt = iv * Math.sqrt(t), d1 = (Math.log(S / K) + (0.04 + iv * iv / 2) * t) / srt; return Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) / (S * srt); }
function cbPick(sn, m) { const ex = sn?.exps || []; if (!ex.length) return []; return m === "0" ? ex.slice(0, 1) : m === "2" ? ex.filter(e => e.dte <= ex[0].dte + 2) : ex; }
function cbGex(sn, px, m) { const out = {}; cbPick(sn, m).forEach(e => e.k.forEach((k, j) => { let g = 0;
  if (e.c[j] && e.ic[j]) g += cbGamma(px, k, e.t, e.ic[j]) * e.c[j] * 100 * px * px * 0.01;
  if (e.p[j] && e.ip[j]) g -= cbGamma(px, k, e.t, e.ip[j]) * e.p[j] * 100 * px * px * 0.01;
  out[k] = (out[k] || 0) + g; })); return out; }
const cbKing = g => { let b = null; for (const k in g) if (b == null || Math.abs(g[k]) > Math.abs(g[b])) b = k; return b == null ? null : +b; };
const cbStep = sn => sn?.atr ? sn.atr : sn?.spot ? sn.spot * 0.014 : 1;   // no ATR for this ticker: ~SPY's typical daily range
async function cbLoad(force) {
  const sym = S.tri ? "SPY" : S.sym, s = SRV(); if (!s) { CB.err = "set your server in the app's Settings › LIVE SERVER"; cbPaint(); return; }
  if (!force && CB.sym === sym && Date.now() - CB.at < 120000) return;
  if (CB.busy) return; CB.busy = true;
  try { const r = await fetch(api("/api/crystal", `&sym=${encodeURIComponent(sym)}`), { cache: "no-store" }); const j = r.ok ? await r.json() : null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`); CB.snap = j && j.exps ? j : null; CB.sym = sym; CB.at = Date.now(); CB.err = CB.snap ? "" : `no crystal-ball read for ${sym} yet: the bot writes one every 5 min in market hours`; }
  catch (e) { CB.err = "couldn't reach the server: " + e.message; }
  CB.busy = false; cbPaint();
}
window.cbTog = () => { CB.open = !CB.open; try { localStorage.setItem("ph_cb", CB.open ? "1" : "0"); } catch (e) {} if (CB.open) cbLoad(true); cbPaint(); res(); };
window.cbMode = m => { CB.mode = m; try { localStorage.setItem("ph_cb_mode", m); } catch (e) {} cbPaint(); };
window.cbSet = i => { CB.step = i; cbPaint(); };
function cbPaint() {
  const el = $("cb"); if (!el) return;
  const sym = S.tri ? "SPY" : S.sym, sn = CB.sym === sym ? CB.snap : null, f2 = v => (+v).toFixed(2), fk = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const money = v => { const a = Math.abs(v), sg = v < 0 ? "−" : "+"; return a >= 1e9 ? `${sg}$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `${sg}$${(a / 1e6).toFixed(0)}M` : `${sg}$${Math.round(a / 1e3)}K`; };
  let badge = `<span class="ob-b">${CB.busy ? "loading…" : sym}</span>`, line = "", body = "";
  if (sn) {
    const st = cbStep(sn), px = CB_STEPS.map(x => sn.spot + x * st), G = px.map(p => cbGex(sn, p, CB.mode)), K = G.map(cbKing);
    badge = `<span class="ob-b">${sym} ${CB.mode === "0" ? "0DTE" : CB.mode === "2" ? "2DTE" : "ALL"}</span>`;
    line = `<span class="ob-x d">▼♛${fk(K[0])}</span><span class="ob-x">♛${fk(K[2])}</span><span class="ob-x u">▲♛${fk(K[4])}</span>`;
    if (CB.open) {
      const i = CB.step + 2, g = G[i], g0 = G[2], p = px[i];
      const near = Object.keys(g).map(Number).filter(k => Math.abs(k - p) <= p * 0.012).sort((a, b) => Math.abs(g[b]) - Math.abs(g[a])).slice(0, 8).sort((a, b) => b - a);
      const big = Math.max(1, ...near.map(k => Math.abs(g[k])));
      const rows = near.map(k => { const ch = Math.abs(g0[k] || 0) > 1e3 ? (Math.abs(g[k]) / Math.abs(g0[k]) - 1) : null, neg = g[k] < 0;
        return `<div class="cb-r"><b class="${k === K[i] ? "y" : ""}">${fk(k)}${k === K[i] ? " ♛" : ""}</b><span class="cb-bar"><i style="width:${Math.round(100 * Math.abs(g[k]) / big)}%;background:${neg ? "#a855f7" : "#22d3ee"}"></i></span>`
          + `<span>${money(g[k])}</span><span class="${ch == null ? "" : ch >= 0.25 ? "u" : ch <= -0.25 ? "d" : ""}">${ch == null ? "new" : i === 2 ? "" : (ch >= 0 ? "+" : "") + Math.round(ch * 100) + "%"}</span></div>`; }).join("");
      const kings = CB_STEPS.map((x, j) => `<button class="cb-s ${j === i ? "on" : ""}" onclick="cbSet(${j - 2})"><em>${x === 0 ? "NOW" : (x > 0 ? "▲ +" : "▼ ") + x + (sn.atr ? " ATR" : "")}</em><b>${f2(px[j])}</b><i>♛ ${fk(K[j])}</i></button>`).join("");
      body = `<div class="ob-d"><div class="cb-m">${seg([["0", "0DTE"], ["2", "2DTE"], ["A", "ALL"]], CB.mode, "cbMode")}<span class="mu">OI + IV as of ${esc(sn.at || "")} · spot ${f2(sn.spot)}${sn.atr ? ` · ATR ${f2(sn.atr)}` : " · no ATR for this ticker, steps are 0.35% of price"}</span></div>`
        + `<div class="cb-ss">${kings}</div>`
        + `<div class="cb-h"><span>STRIKE</span><span>GEX at ${f2(p)}</span><span></span><span>${i === 2 ? "" : "vs now"}</span></div>${rows}`
        + `<div class="mu">If price gets to ${f2(p)}, the positions open now would look like this: cyan +γ, purple −γ, ♛ King. It re-prices today's open interest; it can't see new trades. On Dec 2-11, given the price that came, it named the new King in 44 of 64 King moves. 2DTE = every expiry within 2 days of the nearest.</div></div>`;
    }
  } else if (CB.open) body = `<div class="ob-d"><div class="mu">${esc(CB.err || "loading…")}</div></div>`;
  el.innerHTML = `<button class="fold nf ${CB.open ? "open" : ""}" onclick="cbTog()"><b>🔮 CRYSTAL BALL</b>${badge}<span>${line}</span><i class="fb">${CB.open ? "HIDE ▴" : "SHOW ▾"}</i></button>${body}`;
  if (CB.sym !== sym && !CB.busy && SRV()) cbLoad(true);
}
function rows() {
  wl();
  if (DNA_TAB) { $("rows").innerHTML = ""; dnaMore(); return; }   // v6.47 PHX DNA: the settings live in MORE
  const days = daysOf(S.tri ? "SPY" : S.sym);
  if (FOLD.get("ctl")) {   // v5.75: folded = one clean row of the switches used most, one tap each
    $("rows").innerHTML = `<div class="qbar"><button class="qgear" onclick="togFold('ctl')" title="all controls">⚙</button>`
      + `<span class="ql">EXP</span>${seg([["0", "0DTE"], ["A", "ALL"]], S.exp, "setExp")}`
      + `<span class="ql">MAP</span>${seg([["g", "GEX"], ["v", "VEX"]], S.greek, "setGreek")}`
      + `<span class="ql qx">CANDLE</span><span class="qx">${seg([[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"]], S.tf, "setTf")}</span>`
      + `<span class="qsp"></span><button class="qmore" onclick="togFold('ctl')">MORE ▾</button></div>`;
    return;
  }
  $("rows").innerHTML = `<button class="fold open" onclick="togFold('ctl')"><b>⚙ CONTROLS</b><span></span><i class="fb">HIDE ▴</i></button>`
  + `<div class="row leg2">${$("leg").innerHTML}</div>` + `
  <div class="row"><span class="lab">VIEW</span>${seg([["combo", "═▤ RAILS + PROFILE"], ["rails", "═ RAILS"], ["heat", "▦ HEAT"], ["change", "± CHANGE"], ["profile", "▤ PROFILE"], ["orbs", "◉ ORBS"]], S.view, "setView")}
    ${S.view === "rails" || S.view === "profile" || S.view === "combo" ? `<span class="lab">Δ LAYER</span>${seg([[1, "Δ ON"], [0, "OFF"]], S.delta ? 1 : 0, "setDelta")}` : ""}</div>
  <div class="row"><span class="lab">DAY</span><span class="dayseg">${seg(days.slice().reverse().map(x => [x, LIVE && x === LIVE.date ? "🔴 LIVE" : x.slice(5).replace("-", "/")]), S.day, "setDay")}</span></div>
  <div class="row"><span class="lab">NODES</span>${seg([[3, "3"], [5, "5"], [10, "10"]], S.nodes, "setNodes")}
    <span class="lab">EXPIRY</span>${seg([["0", "0DTE"], ["A", "ALL"]], S.exp, "setExp")}
    <span class="lab">MAP OF</span>${seg([["g", "GEX"], ["v", "VEX"]], S.greek, "setGreek")}</div>
  <div class="row"><span class="lab">CLAMP</span>${seg([[0, "OFF"], [0.1, "10%"], [0.25, "25%"]], S.clamp, "setClamp")}
    <span class="lab">CANDLE</span>${seg([[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"]], S.tf, "setTf")}
    <span class="lab">POPS</span>${seg([[1, "⚡ ON"], [0, "OFF"]], S.pops ? 1 : 0, "setPops")}
    <span class="lab">STEADY</span>${seg([[1, "ON"], [0, "OFF"]], S.steady ? 1 : 0, "setSteady")}</div>`;
}
function dock() {
  const d = PANES[0]?.d; if (!d) return;
  const n = d.T.length;
  $("dock").hidden = !S.rp;
  if (DNA_TAB) {   // v6.47 PHX DNA: one slim row under the header, so pausing never needs a scroll
    const ph = PANES[0].el.querySelector(".ph"); if (ph && ph.nextElementSibling !== $("dock")) ph.after($("dock"));
    $("dock").innerHTML = !S.rp ? "" : `<button class="bt" onclick="step(-n0())" aria-label="Back to the open">⏮</button><button class="bt dk-15" onclick="step(-15)">−15</button>`
      + `<button class="bt on dk-pp" onclick="togPlay()" aria-label="${S.play ? "Pause" : "Play"}">${S.play ? "❚❚" : "▶"}</button><button class="bt dk-15" onclick="step(15)">+15</button>`
      + `<button class="bt dk-sp" onclick="setSpeed(${({ 1: 5, 5: 15, 15: 60, 60: 1 })[S.speed] || 1})" aria-label="Speed">${S.speed}×</button>`
      + `<span class="dk-e">${hm(d.T[0])}</span><input type="range" min="0" max="${n - 1}" value="${S.cur}" oninput="seek(+this.value)"><span class="dk-e">${hm(d.T[n - 1])}</span>`
      + `<b class="dk-t">${hm(d.T[S.cur])}</b>`;
    return;
  }
  $("dock").innerHTML = !S.rp ? ""
    : (DNA_TAB ? `<div class="dk-h">⏪ Replaying <b>${dnaDate(S.day)}</b> · <b>${hm(d.T[S.cur])} ET</b> <i>(${hm(d.T[0])} to ${hm(d.T[n - 1])}${isLive(PANES[0].sym, S.day) && S.day === todayET() ? " so far" : ""})</i></div>` : "")
      + `<span class="t">${hm(d.T[S.cur])}</span><button class="bt" onclick="step(-n0())">⏮</button><button class="bt" onclick="step(-15)">−15m</button>`
      + `<button class="bt on" onclick="togPlay()">${S.play ? "⏸" : "▶"}</button><button class="bt" onclick="step(15)">+15m</button>`
      + seg([[1, "1×"], [5, "5×"], [15, "15×"], [60, "60×"]], S.speed, "setSpeed")
      + `<input type="range" min="0" max="${n - 1}" value="${S.cur}" oninput="seek(+this.value)">`
      + (DNA_TAB ? `<div class="dk-r"><span>${hm(d.T[0])}</span><span>${hm(d.T[Math.floor((n - 1) / 2)])}</span><span>${hm(d.T[n - 1])}</span></div>` : "");
}
const oiLeg = () => PANES.some(P => ladOi(P)) ? `<span><b style="color:#4ade80">OI +</b>/<b style="color:#f87171">−</b> = open interest change today (contracts)</span>` : "";
function legend() {
  const dl = `<span style="color:#4ade80">■ added 15m</span><span style="color:#f87171">■ lost</span>`;
  const L = { rails: `<span style="color:#facc15">━ KING</span><span style="color:#f87171">━ CEILING</span><span style="color:#4ade80">━ FLOOR</span><span style="color:#fb923c">┅ γ FLIP</span>` + (S.delta ? `<span>thick = growing · dashed = shrinking</span>${dl}` : `<span>░ range</span>`),
    heat: `<span class="p">+γ</span><span class="n">−γ</span><span style="color:#facc15">━ KING</span><span>darker = bigger</span>`,
    change: `<span style="color:#4ade80">■ grew in 15m</span><span style="color:#f87171">■ shrank</span>`,
    profile: S.delta ? `<span class="p">+γ held</span><span class="n">−γ held</span>${dl}` : `<span class="p">+γ</span><span class="n">−γ</span><span style="color:#facc15">▢ king</span><span>▏ 1 hour ago</span>${oiLeg()}`,
    combo: `<span style="color:#facc15">━ KING</span><span style="color:#f87171">━ CEILING</span><span style="color:#4ade80">━ FLOOR</span><span style="color:#fb923c">┅ γ FLIP</span>` + (S.delta ? `<span>thick = growing</span>${dl}` : `<span class="p">+γ</span><span class="n">−γ</span><span style="color:#facc15">▢ king</span><span>▏ 1 hour ago</span>${oiLeg()}`),
    orbs: `<span class="p">+γ</span><span class="n">−γ</span><span class="k">KING</span><span>▤ bars = the map now · | 1 hour ago</span><span style="color:#fb923c">┅ γ FLIP</span>${oiLeg()}` }[S.view];
  $("leg").innerHTML = L + (S.spxLine && (S.tri || S.sym === "SPY") ? `<span style="color:#fde68a">┅ SPX ♛</span>` : "") + `<span>⚡ pop: a strike's gamma doubled in 15 min</span><span style="color:#4ade80">+% / −% = bar's ${S.delta ? "15-min" : "1-hour"} change</span>`;
  const l2 = document.querySelector(".leg2"); if (l2) l2.innerHTML = $("leg").innerHTML;
}
function res() {
  if (FOLD.get("res")) { $("res").innerHTML = `<button class="fold" onclick="togFold('res')"><b>⚡ POP TEST</b><span>reached the node 21.7% vs 25.8% for a fake level · not a magnet so far</span><i class="fb">SHOW ▾</i></button>`; return; }
  $("res").innerHTML = `<button class="fold open" onclick="togFold('res')"><b>⚡ POP TEST</b><span></span><i class="fb">HIDE ▴</i></button>(a node grows 2× in 15 min and holds 10%+ of the map, 0.15–1.5% from price; does price go to it in 60 min?) · 8 days, 51–60 tickers, 299 pops:
  price reached the node <b>21.7%</b> vs <b>25.8%</b> for a fake level the same distance away · moved toward it <b>47.5%</b>, avg <b class="dn">−0.073%</b> vs just long 51.5%, +0.018%.
  Index pops (SPY QQQ SPX IWM, 66): reached <b>7.6%</b> vs 21.2% fake, toward it 33.3% (day t −4.2, 8 days only). <span class="y">So far a pop is not a magnet; on the indices it has marked the turn. Too few days to trade.</span>`;
}
// one-tap setters
// v5.55: any ticker with a stored map; in THE FORGE the app is told so REAPER follows, and REAPER taps come back here
function pickSym(v, quiet) {
  if (v !== "TRI" && !hasSym(v)) { flash(`No map for ${v}: it isn't in the bot's 0DTE 40 scan${SRV() ? "" : " (and no live server is set in the app)"}.`); return false; }
  S.tri = v === "TRI"; if (!S.tri) S.sym = v;
  const days = daysOf(S.tri ? "SPY" : S.sym); if (!days.includes(S.day)) { S.day = days[days.length - 1]; S.cur = null; }
  if (!quiet && !S.tri && window.parent !== window) window.parent.postMessage({ gexvex: "ph-sym", sym: S.sym }, location.origin);
  rows(); draw(true); return true;
}
window.setSym = v => { S.hl = null; pickSym(v); };
window.addEventListener("message", e => {
  if (e.origin !== location.origin || e.data?.gexvex !== "sym" || !IDX) return;
  const { sym, k } = e.data;
  if (sym === S.sym && !S.tri) { S.hl = k != null ? { sym, k: +k } : S.hl; draw(); return; }
  if (pickSym(sym, true)) S.hl = k != null ? { sym, k: +k } : null;
});
window.setDay = v => { S.dayPicked = true; S.day = v; S.cur = null; S.play = false; rows(); draw(true); };
window.setSteady = v => { S.steady = !!v; try { localStorage.setItem("ph_steady", v ? "1" : "0"); } catch (e) {} rows(); draw(); };
window.setDelta = v => { S.delta = !!v; rows(); draw(); legend(); };
window.setView = v => { S.view = v; try { localStorage.setItem("ph_view", v); } catch (e) {} PANES.forEach(p => p.ch.timeScale().applyOptions({ rightOffset: ["profile", "combo", "orbs"].includes(v) ? 16 : 4 })); rows(); draw(); legend(); };
window.setNodes = v => { S.nodes = v; rows(); draw(); };
window.setExp = v => { S.exp = v; rows(); draw(); };
window.setGreek = v => { S.greek = v; rows(); draw(); };
window.setClamp = v => { S.clamp = v; rows(); draw(); };
window.setTf = v => { S.tf = v; rows(); PANES.forEach(p => p.key = ""); draw(true); };
window.setPops = v => { S.pops = !!v; rows(); draw(); };
window.setRp = v => { S.rp = !!v; S.play = false; S.cur = v ? (DNA_TAB ? 0 : 30) : null; PANES.forEach(p => p.key = ""); draw(true); res(); };
window.setSpeed = v => { S.speed = v; dock(); };
window.togPlay = () => { S.play = !S.play; dock(); };
window.n0 = () => S.cur;
window.step = m => seek(S.cur + m);
window.seek = i => { if (!PANES[0]?.d) return; const n = PANES[0].d.T.length; S.cur = Math.max(0, Math.min(n - 1, i)); if (S.cur >= n - 1) S.play = false; draw(); };
setInterval(() => { if (S.rp && S.play && !offScreen()) seek(S.cur + S.speed); }, 1000);
if (/[?&]forge=1/.test(location.search)) document.body.classList.add("forge");
if (DNA_TAB) document.body.classList.add("dna");   // v6.38 🧬 PHOENIX DNA tab
if (/[?&]tab=1/.test(location.search)) {   // inside the PHOENIX tab the app's nav takes you back; ⛶ FOCUS folds the app's tab rail and ALWAYS ON panel
  $("back").style.display = "none";
  const fb = $("focus"), on = () => { try { return localStorage.getItem("gexvex_dk_nav_off") === "1" && localStorage.getItem("gexvex_dk_pan_off") === "1"; } catch (e) { return false; } };
  const lab = () => { fb.textContent = on() ? "✕ EXIT FOCUS" : "⛶ FOCUS"; fb.classList.toggle("on", on()); };
  fb.style.display = ""; lab();
  fb.onclick = () => { try { parent.postMessage({ gexvex: "focus", on: !on() }, location.origin); } catch (e) {} setTimeout(lab, 50); };
}
$("back").onclick = () => { try { parent.postMessage({ gexvex: "studio-close" }, location.origin); } catch (e) {} if (parent === window) history.back(); };

(async () => {
  // v7.09: a stalled or failed read of the day list no longer leaves the TERMINAL blank until a refresh: it gives up after
  // 10 s and asks again
  for (let n = 0; !IDX; n++) {
    try { const r = await fetchT("data/index.json", {}, 10000); if (r.ok) IDX = await r.json(); } catch (e) {}
    if (!IDX) await new Promise(ok => setTimeout(ok, Math.min(2000 * (n + 1), 10000)));
  }
  await liveIdx();
  S.day = LIVE && LIVE.syms.has("SPY") ? LIVE.date : IDX.SPY[IDX.SPY.length - 1];
  if (LINK.sym) { S.sym = LINK.sym; S.tri = false; }
  else if (DNA_TAB) { let v = null; try { v = localStorage.getItem("ph_dna_sym"); } catch (e) {}   // v6.57: PHX DNA opens on the last ticker you picked
    if (v && sdOk(v) && hasSym(v)) { S.sym = v; S.tri = false; const ds = daysOf(v); if (!ds.includes(S.day)) S.day = ds[ds.length - 1]; } }
  if (LINK.day) { S.day = LINK.day; S.dayPicked = true; }
  if (LINK.view) S.view = LINK.view;   // not saved: a Studio link doesn't change your PHOENIX view
  if (LINK.embed) { const b = $("back"); if (b) b.style.display = "none"; }
  // live: new rows every 30 s (the chart keeps your zoom), new tickers every 2 min
  const liveRows = () => { if (!LIVE || S.day !== LIVE.date) return;
    if (offScreen()) { S.stale = true; return; }
    S.stale = false;
    for (const P of PANES) delete DATA[P.sym + S.day];
    if (PANES.some(P => P.sym === "SPY")) delete DATA["SPX" + S.day];   // v5.89: the SPX King chip stays live
    draw().catch(() => {}); };
  setInterval(liveRows, 30000);
  setInterval(() => { if (!offScreen()) liveIdx(); }, 120000);
  setInterval(() => { if (offScreen()) return; if (S.stale) liveRows(); fastTick(); }, 5000);   // v5.72: live edge every 5 s from option quotes
  rows(); res(); legend(); await draw(true);
  if (LINK.at && PANES[0]?.d) {   // pause the replay on the alert's minute
    const d = PANES[0].d; let i = d.T.findIndex(t => { const x = new Date(t * 1000); return x.getUTCHours() * 60 + x.getUTCMinutes() >= LINK.at; });
    if (i < 0) i = d.T.length - 1;
    S.cur = i; PANES.forEach(p => p.prim.req && p.prim.req());   // whole day shown, 🔔 line marks the fire; ⏪ REPLAY starts from it
  }
})();
