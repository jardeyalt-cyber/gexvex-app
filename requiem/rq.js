/* ☩ REQUIEM (v6.18): the v3.0 live alert's tab. Jardey, 12-20: "These are the only alerts that are going out in the
   entire application from now on"; "Live alert triggers and the Phoenix heat map shows the runway for price"; picked the
   mock-up boards A, B, D, E, F, G as sub tabs.
   ALERT   alert card + 🔥 runway ladder (PHOENIX nodes, TPs and entry on one ladder, distance in daily ATR)
   CHART   (v6.20: was SPLIT; Jardey 12-21 "delete split mode tab and replace chart tab with split mode, should also have
           the orbs by default") chart left, alert + runway right (stacks on a phone). SPY 10m candles, PM range, entry,
           TP lines, ◉ ORBS on every candle (PHOENIX's top nodes then, sized by gamma, king ringed), 🔥 nodes on the edge
   BACKTEST  v3.0 2024-26 (backtest.json) + the live days, and ⚡ AUTO TEST (studio suite, module requiem)
   CONTROL the kill switch (server-wide): Requiem only, his overrides per category, TP-hit pushes
   PUSH    what the phone gets, word for word, and what went out today; the ticker strip waits for a scanner
   🌡 IV   (v6.23) IV-change badge on ALERT and CHART, and the runway contracts' IV table on ALERT (bot /api/requiem/iv)
   V3.5    (v6.22: Jardey 12-21 "Remove the swing and scalp tab from requiem but keep them as backtests": Current only; SCALP and SWING are replays in BACKTEST. Box play and Swing in options hours) (v6.19) GexVex Ripster v3.5's plays (morning, 1H cloud, 4h box; the close fade was dropped 12-21): today's live read (logging only until CONTROL › PUSHES FROM says v3.5),
           the post-close check against the real bars, and the 2024-26 replay (backtest35.json). Jardey 12-21: "let's start
           rolling out on it on Requiem now".
   Data: parent liveData.requiem (bot requiem.py, every cycle), /api/phoenix (map), /api/phoenix/bars + /tick (SPY price). */
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
const SV = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const SRV = () => { const u = LS("gexvex_server", "").trim().replace(/\s+/g, "").replace(/^(?:https?:\/*)+/i, "").replace(/[\/?#].*$/, "").toLowerCase();
  return u ? { u: "https://" + u, k: LS("gexvex_server_key", "").trim() } : null; };
const api = (p, q = "") => { const s = SRV(); return s ? `${s.u}${p}?key=${encodeURIComponent(s.k)}${q}` : null; };
async function getJ(p, q, ms = 10000) {
  const u = api(p, q); if (!u) throw new Error("no server set (Settings › LIVE SERVER)");
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(u, { cache: "no-store", signal: c.signal }); if (r.status === 202) return { building: true }; if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}
const SYM = "SPY", TPS = [0.5, 0.75, 1.0];
const SUBS = [["alert", "ALERT"], ["v35", "V3.5"], ["chart", "CHART"], ["bt", "BACKTEST"], ["ctl", "CONTROL"], ["push", "PUSH"]];
const S = { sub: (s => s === "split" ? "chart" : s)(LS("rq_sub", innerWidth >= 900 ? "chart" : "alert")), grid: null, gridDay: null, day: "live", bt: null, bt35: null, live: null, live35: null, map: null, mapDay: null, bars: null, barsDay: null,
  tick: null, ctl: null, ctlErr: "", fold: JSON.parse(LS("rq_fold", "{}") || "{}"), heat: LS("rq_heat", "1") === "1", orbs: LS("rq_orbs", "1") === "1", ema: LS("rq_ema", "0") === "1", err: "" };
if (!SUBS.some(([k]) => k === S.sub)) S.sub = "alert";

/* ---------- time (ET) ---------- */
const ETF = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function et(ts) { const p = {}; ETF.formatToParts(new Date(ts * 1000)).forEach(x => p[x.type] = x.value);
  return { d: `${p.year}-${p.month}-${p.day}`, m: +p.hour * 60 + +p.minute, hm: `${p.hour}:${p.minute}`, y: +p.year, mo: +p.month, dd: +p.day, h: +p.hour, mi: +p.minute }; }
const todayET = () => et(Date.now() / 1000).d;
const hmOf = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const mOf = hm => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);
const fx = (v, n = 2) => v == null || !isFinite(v) ? "—" : (+v).toFixed(n);
const md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "";

/* ---------- the day shown: live payload or a backtest / live-log day ---------- */
function liveAll() {   // the app's live snapshot: index.html exposes it as gvLiveData() (its liveData is a script-level let)
  try { if (!parent || parent === window) return null; return (parent.gvLiveData ? parent.gvLiveData() : parent.liveData) || null; } catch (e) { return null; }
}
function liveP() { const L = liveAll(); return L ? L.requiem || null : null; }
function live35P() { const L = liveAll(); return L ? L.requiem35 || null : null; }
function btRows() {
  if (!S.bt) return [];
  const C = S.bt.cols, ix = n => C.indexOf(n);
  return S.bt.rows.map(r => ({ d: r[ix("d")], dir: r[ix("dir")], hm: r[ix("hm")], entry: r[ix("entry")], anchor: r[ix("anchor")], atr: r[ix("atr")], tp: r[ix("tp")],
    hit: r[ix("hit")], h25: r[ix("h25")], mfe: r[ix("mfe")], close: r[ix("close")], pb: !!r[ix("pm_break")], pmh: r[ix("pmh")], pml: r[ix("pml")], src: "test" }));
}
function logRows() {   // live days the bot kept (REQUIEM_LOG): the record after the backtest
  const L = S.live || {}, out = [];
  for (const x of (L.log || []).concat(L.signal ? [{ date: L.date, signal: L.signal, hits: L.hits, pm: L.pm, atr: L.atr, confirmed: L.confirmed }] : [])) {
    const s = x.signal; if (!s) continue;
    out.push({ d: x.date, dir: s.side === "BUY" ? 1 : -1, hm: s.hm, entry: s.entry, anchor: s.anchor, atr: s.atr || x.atr, tp: s.tp || [], hit: x.hits || [], best: s.best_atr,
      pb: !!s.pm_break, pmh: (x.pm || {}).h, pml: (x.pm || {}).l, src: "live", confirmed: x.confirmed });
  }
  return out;
}
function dayData() {
  const L = S.live;
  if (S.day === "live") {
    const s = L && L.signal;
    return { live: true, date: (L && L.date) || todayET(), pm: L && L.pm, atr: L && L.atr, stale: L && L.stale, bars: (L && L.bars) || [], price: L && L.price,
      sig: s ? { dir: s.side === "BUY" ? 1 : -1, hm: s.hm, entry: s.entry, anchor: s.anchor, atr: s.atr, tp: s.tp || [], hit: (L.hits || []), pb: !!s.pm_break, best: s.best_atr, seen: s.seen, late: s.late_min, src: s.src, confirmed: L.confirmed } : null };
  }
  const r = logRows().find(x => x.d === S.day) || btRows().find(x => x.d === S.day);
  return r ? { live: false, date: r.d, pm: { h: r.pmh, l: r.pml }, atr: r.atr, bars: [], sig: r } : { live: false, date: S.day, sig: null };
}

/* ---------- 10m bars from 1-min bars (4:00 ET grid) + EMA ---------- */
function group10(b1, day) {
  const out = [], idx = new Map();
  for (const b of b1 || []) {
    const t = b.t > 1e12 ? b.t / 1000 : b.t, e = et(t); if (e.d !== day || e.m < 240 || e.m >= 960) continue;
    const k = e.m - (e.m - 240) % 10; let g = idx.get(k);
    if (!g) { g = { m: k, o: b.o, h: b.h, l: b.l, c: b.c }; idx.set(k, g); out.push(g); } else { g.h = Math.max(g.h, b.h); g.l = Math.min(g.l, b.l); g.c = b.c; }
  }
  return out.sort((a, b) => a.m - b.m);
}
function ema(v, n) { const a = 2 / (n + 1); let e = null; return v.map((c, i) => { if (i < n - 1) return null; e = e == null ? v.slice(0, n).reduce((s, x) => s + x, 0) / n : a * c + (1 - a) * e; return e; }); }
const fakeUTC = (day, m) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), Math.floor(m / 60), m % 60) / 1000;

/* ---------- PHOENIX map: live (now=1) or one minute of a past day (grid) ---------- */
function mapAt(G, minute) {   // grid {t0, t[], s[], k, gA[][]} -> {k, s, g, ago} at minute-of-day (ET) and 15 min before
  if (!G || !G.t) return null;
  const T = G.t.map(x => et(G.t0 + x).m);
  let i = -1; for (let j = 0; j < T.length; j++) if (T[j] <= minute) i = j;
  if (i < 0) return null;
  let a = 0; for (let j = 0; j <= i; j++) if (T[j] <= T[i] - 15) a = j;
  return { k: G.k, s: G.s[i] > 1000 ? G.s[i] / 100 : G.s[i], g: G.gA[i], ago: G.gA[a], at: hmOf(T[i]) };
}
function mapNow(N) { return N && N.k ? { k: N.k, s: N.s, g: N.gA, ago: N.gA_ago, at: et(N.t).hm } : null; }
function runway(M, ref, dir, atr, sig) {
  if (!M || !ref || !atr) return null;
  const win = M.k.map((k, i) => i).filter(i => Math.abs(M.k[i] - ref) <= Math.max(1.6 * atr, ref * 0.02));
  const mx = Math.max(1, ...win.map(i => Math.abs(M.g[i] || 0)));
  const king = win.reduce((b, i) => Math.abs(M.g[i] || 0) > Math.abs(M.g[b] || 0) ? i : b, win[0]);
  let nodes = win.filter(i => Math.abs(M.g[i] || 0) >= 0.2 * mx).map(i => ({ k: M.k[i], g: M.g[i] || 0, sz: Math.abs(M.g[i] || 0) / mx,
    gr: (Math.abs(M.g[i] || 0) - Math.abs((M.ago || [])[i] || 0)) / mx, king: i === king, d: (M.k[i] - ref) / atr }));
  if (dir) { const ahead = nodes.filter(n => n.d * dir > 0.005), behind = nodes.filter(n => n.d * dir <= 0.005).sort((a, b) => Math.abs(a.d) - Math.abs(b.d)).slice(0, 2);
    nodes = ahead.filter(n => Math.abs(n.d) <= 1.6).concat(behind); }
  else nodes = nodes.filter(n => Math.abs(n.d) <= 1.1);
  const wall = dir ? nodes.filter(n => n.d * dir > 0.005 && n.sz >= 0.5).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0] : null;
  const far = dir ? nodes.filter(n => n.d * dir > 0.005 && n.sz >= 0.5).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0] : null;
  return { nodes, wall, far, king: M.k[king], at: M.at, grow: nodes.filter(n => (dir ? n.d * dir > 0 : true) && n.gr >= 0.05) };
}

/* ---------- fetching ---------- */
async function loadBT() { try { const r = await fetch("backtest.json"); S.bt = await r.json(); } catch (e) { S.err = "backtest: " + e.message; } }
async function loadBT35() { try { const r = await fetch("backtest35.json"); S.bt35 = await r.json(); } catch (e) { S.err = "backtest35: " + e.message; } }
async function loadBars() {
  const D = dayData(), day = D.date;
  try { const j = await getJ("/api/phoenix/bars", `&sym=${SYM}&date=${day}`); if (!j.building) { S.bars = j.bars || []; S.barsDay = day; } }
  catch (e) { S.bars = null; S.barsDay = day; S.err = "bars: " + e.message; }
}
async function loadMap() {
  const D = dayData();
  try {
    if (D.live && D.date === todayET()) { S.map = mapNow(await getJ("/api/phoenix", `&sym=${SYM}&now=1`)); S.mapDay = D.date; return; }
    let G = null;
    try { G = await getJ("/api/phoenix", `&sym=${SYM}&date=${D.date}`, 30000); if (G && G.building) G = null; } catch (e) { G = null; }
    if (!G) { const r = await fetch(`../orbs/data/${SYM}/${D.date}.json`); if (r.ok) G = await r.json(); }   // bundled Dec 2-11
    const m = D.sig ? mOf(D.sig.hm) + 10 : 630;
    S.map = G ? mapAt(G, m) : null; S.mapDay = D.date;
    if (G) { S.grid = G; S.gridDay = D.date; }
  } catch (e) { S.map = null; S.mapDay = D.date; }
}
async function loadGrid() {   // ◉ ORBS: the whole day's map, minute by minute (today: the live grid so far)
  const D = dayData(); if (!S.orbs || S.sub !== "chart") return;
  if (!(D.live && D.date === todayET()) && S.gridDay === D.date && S.grid) return;
  try { const G = await getJ("/api/phoenix", `&sym=${SYM}&date=${D.date}`, 30000); if (G && G.k && G.t) { S.grid = G; S.gridDay = D.date; } }
  catch (e) { if (S.gridDay !== D.date) { try { const r = await fetch(`../orbs/data/${SYM}/${D.date}.json`); if (r.ok) { S.grid = await r.json(); S.gridDay = D.date; } } catch (er) {} } }
  if (CH && CH.prim && CH.prim.req) CH.prim.req();
}
async function loadTick() {
  try { const t = await getJ("/api/phoenix/tick", `&sym=${SYM}`, 6000); if (t && t.px) S.tick = { t: t.t, px: t.px }; } catch (e) {}
}
async function loadCtl() { try { S.ctl = await getJ("/api/alerts/control"); S.ctlErr = ""; } catch (e) { S.ctlErr = e.message; } }
async function setCtl(body) {
  const u = api("/api/alerts/control"); if (!u) return;
  try { const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json(); if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`); S.ctl = { ...S.ctl, ...j }; S.ctlErr = ""; }
  catch (e) { S.ctlErr = "Not saved: " + e.message; }
  paint();
}

/* ---------- pieces ---------- */
const sideW = dir => dir > 0 ? `<span class="up">LONG ▲</span>` : `<span class="dn">SHORT ▼</span>`;
const fold = (id, title, right = "") => `<button class="ph" data-fold="${id}"><span>${title}</span><span class="tg">${right}${S.fold[id] ? "SHOW ▾" : "HIDE ▴"}</span></button>`;
function status(D) {
  const now = et(Date.now() / 1000), live = D.live && D.date === todayET();
  if (!live) return "";
  if (now.m < 600) return `Window opens 10:00 · first read at 10:10`;
  if (now.m <= 670 && !D.sig) { const nx = now.m - now.m % 10 + 10; return `ARMED · next 10m bar closes ${hmOf(nx)} · ${Math.max(0, Math.floor((670 - now.m) / 10) + 1)} reads left`; }
  return D.sig ? "" : "No signal today (window closed 11:10)";
}
function card(D) {
  const s = D.sig, L = S.live;
  if (!s) {
    const st = (D.live && D.stale ? `Price history not usable (${D.stale}), so no signal is read until it is.` : "") || status(D) || (D.live ? "No Requiem day yet. The bot starts reading SPY at 9:55 on market days." : `No v3.0 signal on ${md(D.date)}.`);
    const last = (D.bars || []).slice(-1)[0];
    return `<div class="card"><div class="hd"><div><div class="k">REQUIEM · v3.0 · ${SYM}${D.live ? "" : " · " + md(D.date)}</div><div class="big yl">${D.live && et(Date.now() / 1000).m >= 600 && et(Date.now() / 1000).m <= 670 ? "ARMED" : "WAITING"}</div></div>
      <div style="text-align:right"><div class="k">PRICE</div><div class="big">${fx(D.price || (S.tick && S.tick.px))}</div></div></div>
      <div class="cells"><div><div class="k">PM HIGH</div><b>${fx(D.pm && D.pm.h)}</b></div><div><div class="k">PM LOW</div><b>${fx(D.pm && D.pm.l)}</b></div><div><div class="k">ATR (PRIOR DAY)</div><b>${fx(D.atr)}</b></div></div>
      <div class="note">${esc(st)}${last ? ` · last bar ${last.hm}: no signal` : ""}</div></div>`;
  }
  const hit = s.hit || [], S_ = s.dir > 0 ? "B" : "S";
  const trig = s.pb ? (s.dir > 0 ? "PM HIGH BREAK" : "PM LOW BREAK") : "EMA 5/12";
  const tps = (s.tp || []).map((t, i) => `<div class="tile"><div class="k">TP${i + 1} · ${TPS[i]}</div><div class="tp">${fx(t)}</div><div class="k">${hit[i] ? `<span class="up">✓ ${esc(hit[i])}</span>` : "open"}</div></div>`).join("");
  const conf = s.confirmed === false ? `<div class="note dn">The real bars (15 min later) did not show this signal.</div>` : "";
  const fromPM = D.pm && s.anchor != null && Math.abs(s.anchor - (s.dir > 0 ? D.pm.h : D.pm.l)) < 0.01;
  const late = s.late >= 2 ? ` · read ${Math.round(s.late)} min late` : "";
  return `<div class="card ${S_}"><div class="hd"><div><div class="k">REQUIEM · v3.0 · ${esc(s.hm)} bar${D.live ? (s.seen ? " · sent " + esc(s.seen.slice(0, 5)) + late : "") : " · " + md(D.date) + (s.src === "test" ? " · BACKTEST" : "")}</div>
    <div class="big">${SYM} ${sideW(s.dir)}</div></div><div style="text-align:right"><div class="k">ENTRY</div><div class="big">${fx(s.entry)}</div></div></div>
    <div class="cells"><div><div class="k">TRIGGER</div><b>${trig}</b></div><div><div class="k">PM RANGE</div><b>${fx(D.pm && D.pm.l)}–${fx(D.pm && D.pm.h)}</b></div><div><div class="k">ATR (PRIOR)</div><b>${fx(s.atr || D.atr)}</b></div></div>
    <div class="grid3">${tps}</div>
    <div class="note">TPs run from ${fromPM ? `the PM ${s.dir > 0 ? "high" : "low"}` : "the signal bar's open"} ${fx(s.anchor)}.${s.best != null ? ` Best so far ${s.best >= 0 ? "+" : ""}${fx(s.best)} ATR from entry.` : s.mfe != null ? ` Best ${fx(s.mfe)} ATR from entry, ${s.close >= 0 ? "+" : ""}${fx(s.close)} at 3:50.` : ""}</div>${conf}</div>`;
}
function runwayHTML(D) {
  const s = D.sig, ref = s ? s.entry : (D.price || (S.tick && S.tick.px) || (S.map && S.map.s)), dir = s ? s.dir : 0, atr = (s && s.atr) || D.atr;
  if (!S.map) return `<div class="note">${S.mapDay === D.date ? "No PHOENIX map for this moment." : "Loading the PHOENIX map…"}</div>`;
  const R = runway(S.map, ref, dir, atr, s);
  if (!R) return `<div class="note">Waiting for the price and the ATR.</div>`;
  const rows = R.nodes.map(n => ({ t: "n", p: n.k, n }));
  if (s) (s.tp || []).forEach((t, i) => rows.push({ t: "tp", p: t, i }));
  rows.push({ t: s ? "en" : "px", p: ref });
  rows.sort((a, b) => b.p - a.p || (a.t === "n" ? -1 : 1));
  const line = r => {
    const d = (r.p - ref) / atr * (dir || 1);
    if (r.t === "en") return `<div class="rw en ${dir > 0 ? "B" : ""}"><span class="s ${dir > 0 ? "up" : "dn"}">${fx(r.p)}</span><span style="flex:1" class="${dir > 0 ? "up" : "dn"}">${dir > 0 ? "▲" : "▼"} ENTRY · ${esc(s.hm)} bar</span><span class="d">0.00</span></div>`;
    if (r.t === "px") return `<div class="rw px"><span class="s">${fx(r.p)}</span><span style="flex:1">PRICE</span><span class="d"></span></div>`;
    if (r.t === "tp") return `<div class="rw tp"><span class="s">${fx(r.p)}</span><span style="flex:1">TP${r.i + 1} · ${TPS[r.i]} ATR past PM ${dir > 0 ? "high" : "low"}</span><span class="d yl">${fx(d)}</span></div>`;
    const n = r.n, col = n.g < 0 ? "#a855f7" : "#22d3ee", gr = n.gr;
    return `<div class="rw"><span class="s ${n.king ? "yl" : ""}">${fx(n.k, n.k % 1 ? 1 : 0)}${n.king ? " ♛" : ""}</span><span class="bar"><i style="width:${Math.round(n.sz * 100)}%;background:linear-gradient(90deg,#234f6e,${col});${n.king ? "outline:2px solid #facc15;outline-offset:-2px" : ""}"></i></span>
      <span class="g ${gr >= 0.05 ? "pu" : "mu"}">${gr >= 0.05 ? "▲ +" + Math.round(gr * 100) + "%" : gr <= -0.05 ? "▽ " + Math.round(gr * 100) + "%" : "·"}</span><span class="d">${dir ? fx(d) : fx((r.p - ref) / atr)}</span></div>`;
  };
  let note = "";
  if (s && R.wall) note = `<div class="rnote"><b class="pu">Runway ${fx(ref)} → ${fx(R.far ? R.far.k : R.wall.k, 0)}.</b> First big node ${fx(R.wall.k, 0)} is ${fx(Math.abs(R.wall.d))} ATR ${dir > 0 ? "above" : "below"} entry.${R.grow.length ? ` Growing ahead: ${R.grow.map(n => fx(n.k, 0)).join(", ")}.` : " No node ahead grew in the last 15 min."}</div>`;
  else if (s) note = `<div class="rnote"><b class="pu">Open runway:</b> no big node within 1.6 ATR ${dir > 0 ? "above" : "below"} entry.</div>`;
  return note + `<div class="rw-h"><span style="width:58px">STRIKE</span><span style="flex:1">NODE · all expiries (${S.map.at || ""} ET)</span><span style="width:58px;text-align:right">15 MIN</span><span style="width:40px;text-align:right">ATR</span></div>`
    + rows.map(line).join("") + `<div class="tiny">Bar = node size vs the biggest node near price; purple −γ, cyan +γ; ♛ King. On 11 live alerts (Dec 2-18) the nodes didn't act as walls and none of these reads split winners from losers: read it by eye.</div>`;
}

/* v6.24 (12-21): the 10:10 SHORT came from a price history that stopped at Dec 1 (the bot's fetch was cut short), not from
   the option-quote bar, so the failed-check note no longer names a cause; the TP note says when the anchor is the bar's open;
   the bot's `stale` reason (no signal read on a stale history) shows on the waiting card. */
/* ---------- 🌡 IV badge (v6.23; Jardey 12-21: "an IV comparison, kinda like node change ... the IV change on today's
   Phoenix runway SPY contracts, needs 5min/15min, 1hr and 1D"). The bot logs the nearest expiry's call and put IV per strike
   every 5 min (vol_log strike_iv); /api/requiem/iv gives each runway strike's change. Puts for a SELL, calls for a BUY,
   the average of both with no signal. Badge = the average over the runway contracts, in vol points. */
const IV_LAGS = [["5", "5m"], ["15", "15m"], ["60", "1h"], ["1d", "1D"]];
function ivStrikes(D) {
  const s = D.sig, ref = s ? s.entry : (D.price || (S.tick && S.tick.px) || (S.map && S.map.s)), dir = s ? s.dir : 0, atr = (s && s.atr) || D.atr;
  if (!S.map || !ref) return [];
  const R = runway(S.map, ref, dir, atr || ref * 0.01, s);
  const ks = (R ? R.nodes : []).filter(n => !dir || n.d * dir > 0.005).sort((a, b) => Math.abs(a.d) - Math.abs(b.d)).slice(0, 4).map(n => n.k);
  const atm = Math.round(ref);
  return [...new Set([atm, ...ks])];
}
async function loadIV() {
  const D = dayData(), ks = ivStrikes(D);
  if (!ks.length || !SRV()) return;
  try { S.iv = await getJ("/api/requiem/iv", `&sym=${SYM}&date=${D.date}&k=${ks.join(",")}`, 8000); S.ivDay = D.date; S.ivErr = ""; }
  catch (e) { S.ivErr = e.message; }
}
function ivSide(D) { return D.sig ? D.sig.dir : 0; }
function ivOf(r, lag, side) {   // one strike's change at a lag for the side traded (vol points)
  const c = r["c" + lag], p = r["p" + lag];
  if (side > 0) return c; if (side < 0) return p;
  return c != null && p != null ? (c + p) / 2 : c != null ? c : p;
}
const ivCol = v => v == null ? "mu" : v > 0.05 ? "up" : v < -0.05 ? "dn" : "mu";
const ivTxt = v => v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
function ivBadge(D) {
  const I = S.iv;
  if (!I || S.ivDay !== D.date || !I.rows || !I.rows.length) return `<span class="ivb mu" title="IV change on the runway contracts">🌡 IV Δ ${I && S.ivDay === D.date ? "· no IV logged yet" : "…"}</span>`;
  const side = ivSide(D), avg = lag => { const v = I.rows.map(r => ivOf(r, lag, side)).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  return `<span class="ivb" title="IV change on the runway contracts (${side > 0 ? "calls" : side < 0 ? "puts" : "calls and puts"}), vol points">🌡 IV Δ ${IV_LAGS.map(([k, l]) => `<b class="${ivCol(avg(k))}">${l} ${ivTxt(avg(k))}</b>`).join(" ")}</span>`;
}
function ivHTML(D) {
  const I = S.iv, side = ivSide(D);
  if (!SRV()) return `<div class="note">Set your server in Settings › LIVE SERVER to see IV.</div>`;
  if (!I || S.ivDay !== D.date) return `<div class="note">${S.ivErr ? "IV: " + esc(S.ivErr) : "Loading IV…"}</div>`;
  if (!I.rows.length) return `<div class="note">No per-strike IV logged for ${md(D.date)}. The bot logs it every 5 minutes from the open, from 12/21 on.</div>`;
  const nowIv = r => side > 0 ? r.civ : side < 0 ? r.piv : r.civ != null && r.piv != null ? (r.civ + r.piv) / 2 : (r.civ ?? r.piv);
  const A = I.atm || {};
  return `<div class="row ivr hd"><span>STRIKE</span><span>IV</span>${IV_LAGS.map(([, l]) => `<span>${l}</span>`).join("")}</div>`
    + I.rows.map(r => `<div class="row ivr"><span>${fx(r.k, r.k % 1 ? 1 : 0)}</span><span>${fx(nowIv(r), 1)}</span>${IV_LAGS.map(([k]) => { const v = ivOf(r, k, side); return `<span class="${ivCol(v)}">${ivTxt(v)}</span>`; }).join("")}</div>`).join("")
    + (A.iv != null ? `<div class="row ivr"><span class="mu">ATM</span><span>${fx(A.iv, 1)}</span>${IV_LAGS.map(([k]) => { const v = A["d" + k]; return `<span class="${ivCol(v)}">${ivTxt(v)}</span>`; }).join("")}</div>` : "")
    + `<div class="tiny">${side > 0 ? "Call" : side < 0 ? "Put" : "Call and put (average)"} IV of the nearest expiry at the runway strikes, in vol points, read ${esc(I.t_et || "")} ET; 1D = the same time on ${I.prev ? md(I.prev) : "the last logged day"}. Green = IV rising.</div>`;
}

/* ---------- chart ---------- */
let CH = null;
function chartKill() { if (!CH) return; const c = CH; CH = null; try { c.ro.disconnect(); } catch (e) {} try { c.chart.remove(); } catch (e) {} }
function chartMount(el, h) {
  if (!window.LightweightCharts) { el.innerHTML = `<div class="empty">The chart library didn't load (offline?).</div>`; return; }
  chartKill();
  el.innerHTML = `<div class="chart" style="height:${h}px"></div><canvas class="heat" width="80" height="${h}" style="height:${h}px;width:80px"></canvas>`;
  const box = el.querySelector(".chart");
  const chart = LightweightCharts.createChart(box, { height: h, layout: { background: { color: "#05070a" }, textColor: "#94a3b8", fontFamily: "Roboto Mono, monospace", fontSize: 10 },
    grid: { vertLines: { color: "#0d1520" }, horzLines: { color: "#0d1520" } }, rightPriceScale: { borderColor: "#1d283b", scaleMargins: { top: .08, bottom: .06 } },
    timeScale: { borderColor: "#1d283b", timeVisible: true, secondsVisible: false, rightOffset: 8 }, crosshair: { mode: 0 } });
  const ser = chart.addCandlestickSeries({ upColor: "#26a69a", downColor: "#ef5350", borderVisible: false, wickUpColor: "#26a69a", wickDownColor: "#ef5350" });
  const e5 = chart.addLineSeries({ color: "#22d3ee", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, visible: S.ema });
  const e12 = chart.addLineSeries({ color: "#a855f7", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, visible: S.ema });
  CH = { chart, ser, e5, e12, el, h, lines: [], key: "", b10: [], day: null };
  const prim = { req: null, attached(p) { this.req = p.requestUpdate; }, detached() { this.req = null; }, updateAllViews() {},
    paneViews() { return [{ zOrder: () => "bottom", renderer: () => ({ draw: tgt => tgt.useMediaCoordinateSpace(({ context: c }) => orbsPaint(c)) }) }]; } };
  ser.attachPrimitive(prim); CH.prim = prim;
  const mine = CH, ro = new ResizeObserver(() => { if (CH !== mine) return; chart.applyOptions({ width: box.clientWidth }); heatDraw(); }); ro.observe(box); CH.ro = ro;
  chart.timeScale().subscribeVisibleLogicalRangeChange(() => { if (CH === mine) heatDraw(); });
  chartData();
}
function chartData() {
  if (!CH) return;
  const D = dayData();
  if (S.barsDay !== D.date || !S.bars) { CH.ser.setData([]); return; }
  let b10 = group10(S.bars, D.date);
  if (D.live && S.tick && et(S.tick.t).d === D.date) {   // the live edge from option quotes (Massive bars are 15 min late)
    const m = et(S.tick.t).m, k = m - (m - 240) % 10, last = b10[b10.length - 1];
    if (last && last.m === k) { last.h = Math.max(last.h, S.tick.px); last.l = Math.min(last.l, S.tick.px); last.c = S.tick.px; }
    else if (!last || last.m < k) b10.push({ m: k, o: S.tick.px, h: S.tick.px, l: S.tick.px, c: S.tick.px });
  }
  const data = b10.map(b => ({ time: fakeUTC(D.date, b.m), open: b.o, high: b.h, low: b.l, close: b.c }));
  CH.b10 = b10; CH.day = D.date;
  CH.ser.setData(data);
  const c = b10.map(b => b.c), a5 = ema(c, 5), a12 = ema(c, 12), ln = A => b10.map((b, i) => A[i] == null ? null : { time: fakeUTC(D.date, b.m), value: A[i] }).filter(Boolean);
  CH.e5.setData(ln(a5)); CH.e12.setData(ln(a12)); CH.e5.applyOptions({ visible: S.ema }); CH.e12.applyOptions({ visible: S.ema });
  CH.lines.forEach(l => { try { CH.ser.removePriceLine(l); } catch (e) {} }); CH.lines = [];
  const pl = (p, col, t, st = 2) => { if (p != null && isFinite(p)) CH.lines.push(CH.ser.createPriceLine({ price: +p, color: col, lineWidth: 1, lineStyle: st, axisLabelVisible: true, title: t })); };
  if (D.pm) { pl(D.pm.h, "#64748b", "PM H"); pl(D.pm.l, "#cbd5e1", "PM L"); }
  const s = D.sig;
  if (s) { pl(s.entry, s.dir > 0 ? "#26a69a" : "#ef5350", "IN", 0); (s.tp || []).forEach((t, i) => pl(t, "#facc15", "TP" + (i + 1), 1));
    CH.ser.setMarkers([{ time: fakeUTC(D.date, mOf(s.hm)), position: s.dir > 0 ? "belowBar" : "aboveBar", color: s.dir > 0 ? "#26a69a" : "#ef5350", shape: s.dir > 0 ? "arrowUp" : "arrowDown", text: s.dir > 0 ? "BUY" : "SELL" }]); }
  else CH.ser.setMarkers([]);
  const key = D.date + S.sub;
  if (CH.key !== key && data.length) { CH.key = key; const i0 = Math.max(0, data.findIndex(x => x.time >= fakeUTC(D.date, 540)));
    CH.chart.timeScale().setVisibleLogicalRange({ from: i0 - 1, to: data.length + 6 }); }
  heatDraw();
}
/* ◉ ORBS, as PHOENIX draws them: on each 10m candle, the map at that candle's last minute; its top 5 strikes (at least 10%
   of the biggest), a circle each, area by gamma (cyan +γ, purple −γ), the king ringed gold. Nearest expiry, like PHOENIX's default. */
function orbsAt(G, idx) {
  const row = (G.g0 || G.gA || [])[idx]; if (!row) return [];
  let mx = 0; for (const x of row) mx = Math.max(mx, Math.abs(x));
  return row.map((v, j) => ({ k: G.k[j], v })).filter(n => n.v && Math.abs(n.v) >= 0.1 * mx).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5).map((n, r) => ({ ...n, king: r === 0 }));
}
function orbsPaint(c) {
  if (!CH || !S.orbs || !S.grid || S.gridDay !== CH.day || !CH.b10.length) return;
  const G = S.grid, M = G.g0 || G.gA; if (!M) return;
  const T = G.t.map(x => et(G.t0 + x).m), ts = CH.chart.timeScale(), vr = ts.getVisibleLogicalRange();
  let dayMax = 0; for (const row of M) for (const x of row) dayMax = Math.max(dayMax, Math.abs(x)); if (!dayMax) return;
  const barW = Math.max(2, ts.options().barSpacing || 6), rMax = Math.min(16, Math.max(5, barW * 1.6));
  const from = vr ? Math.max(0, Math.floor(vr.from) - 1) : 0, to = vr ? Math.min(CH.b10.length - 1, Math.ceil(vr.to) + 1) : CH.b10.length - 1;
  let j = 0;
  for (let b = from; b <= to; b++) {
    const bar = CH.b10[b], x = ts.timeToCoordinate(fakeUTC(CH.day, bar.m)); if (x == null) continue;
    let idx = -1; for (j = 0; j < T.length && T[j] <= bar.m + 9; j++) idx = j;
    if (idx < 0 || T[idx] < bar.m - 30) continue;   // no map for this candle (before the first snapshot)
    for (const n of orbsAt(G, idx)) {
      const y = CH.ser.priceToCoordinate(n.k); if (y == null || y < -20 || y > CH.h + 20) continue;
      c.beginPath(); c.arc(x, y, 1.5 + rMax * Math.sqrt(Math.abs(n.v) / dayMax), 0, Math.PI * 2);
      c.fillStyle = n.v > 0 ? "rgba(34,211,238,.55)" : "rgba(168,85,247,.6)"; c.fill();
      if (n.king) { c.lineWidth = 1.6; c.strokeStyle = "#facc15"; c.stroke(); }
    }
  }
}
function heatDraw() {
  if (!CH) return;
  const cv = CH.el.querySelector(".heat"); if (!cv) return;
  const W = 80, ps = CH.chart.priceScale("right").width() || 56, ctx = cv.getContext("2d");
  cv.style.right = ps + "px"; ctx.clearRect(0, 0, W, CH.h);
  if (!S.heat || !S.map || S.mapDay !== dayData().date) return;
  const M = S.map, ref = (dayData().sig || {}).entry || M.s, mx = Math.max(1, ...M.k.map((k, i) => Math.abs(k - ref) <= ref * 0.03 ? Math.abs(M.g[i] || 0) : 0));
  const kingI = M.k.reduce((b, k, i) => Math.abs(k - ref) <= ref * 0.03 && Math.abs(M.g[i] || 0) > Math.abs(M.g[b] || 0) ? i : b, 0);
  M.k.forEach((k, i) => {
    const sz = Math.abs(M.g[i] || 0) / mx; if (sz < 0.12 || Math.abs(k - ref) > ref * 0.03) return;
    const y = CH.ser.priceToCoordinate(k); if (y == null || y < 4 || y > CH.h - (CH.chart.timeScale().height() || 26) - 4) return;
    const w = Math.max(2, sz * (W - 6)); ctx.globalAlpha = .85; ctx.fillStyle = M.g[i] < 0 ? "#a855f7" : "#22d3ee"; ctx.fillRect(W - w, y - 3, w, 6);
    if (i === kingI) { ctx.globalAlpha = 1; ctx.strokeStyle = "#facc15"; ctx.lineWidth = 1.5; ctx.strokeRect(W - w, y - 3, w, 6); }
  });
  ctx.globalAlpha = 1;
}
const chartBar = () => `<div class="strip" style="padding:6px 10px">${[["orbs", "◉ ORBS"], ["ema", "EMA 5/12"], ["heat", "🔥 NODES"]].map(([k, l]) => `<button class="pill ${S[k] ? "on" : ""}" data-opt="${k}">${l}</button>`).join("")}<span class="k" style="align-self:center">10m · ET · ${S.bars ? "Massive 1-min (15 min late) + live price" : "loading bars"}</span></div><div class="strip" style="padding:0 10px 6px">${ivBadge(dayData())}</div>`;

/* ---------- backtest ---------- */
function btHTML() {
  const pick = `<div class="strip" role="tablist" aria-label="Backtest">${[["v3.0", "v3.0"], ["current", "V3.5"], ["scalp", "SCALP"], ["swing", "SWING"]].map(([k, l]) => `<button class="pill ${S.btSel === k ? "on" : ""}" data-btsel="${k}" aria-selected="${S.btSel === k}">${l}</button>`).join("")}</div>`;
  return pick + (S.btSel === "v3.0" ? bt30HTML() : replayHTML(S.btSel));
}
function bt30HTML() {
  const T = btRows(), Lr = logRows(), all = T.concat(Lr.filter(x => !T.some(t => t.d === x.d)));
  if (!T.length) return `<div class="empty">Loading the backtest…</div>`;
  const st = R => { const n = R.length || 1; return { n: R.length, g: Math.round(100 * R.filter(r => r.close > 0).length / n), q: Math.round(100 * R.filter(r => r.h25).length / n),
    t1: Math.round(100 * R.filter(r => r.hit && r.hit[0]).length / n), c: R.reduce((s, r) => s + (r.close || 0), 0) / n }; };
  const A = st(T), wk = T.length / (new Set(T.map(r => r.d)).size ? (Date.parse(T[T.length - 1].d) - Date.parse(T[0].d)) / 864e5 / 7 : 1);
  const yrs = [...new Set(T.map(r => r.d.slice(0, 4)))].map(y => [y, st(T.filter(r => r.d.startsWith(y)))]);
  const res = r => r.hit && r.hit[0] ? `<b class="up">TP${r.hit.filter(Boolean).length}</b>` : r.h25 ? `<span class="yl">0.25</span>` : r.src === "live" ? `<span class="mu">${r.best != null ? (r.best >= 0 ? "+" : "") + fx(r.best) : "open"}</span>` : `<span class="dn">MISS</span>`;
  const recent = all.slice(-14).reverse().map(r => `<button class="row rc" data-day="${r.d}" style="background:none;border:0;border-bottom:1px solid #111827;text-align:left;width:100%"><span class="mu">${md(r.d)}${r.src === "live" ? " ●" : ""}</span><span>${sideW(r.dir)}</span><span>${esc(r.hm)}</span><span>${fx(r.entry)}</span><span style="display:flex;justify-content:space-between">${res(r)}<span class="mu">${r.close != null ? (r.close >= 0 ? "+" : "") + fx(r.close) : ""}</span></span></button>`).join("");
  const cal = T.slice(-60).map(r => `<i title="${r.d}" style="background:${r.close > 0 ? "#26a69a" : "#ef5350"};opacity:${Math.min(1, .35 + Math.abs(r.close)).toFixed(2)}"></i>`).join("");
  return `<div class="strip"><button class="pill y" data-auto="1">⚡ AUTO TEST · v3.0 with every filter</button></div>
    <div class="grid3"><div class="tile"><div class="k">ALERTS</div><div class="v">${A.n}</div><div class="k">${fx(wk, 1)} a week</div></div>
    <div class="tile"><div class="k">REACHED 0.25 ATR</div><div class="v up">${A.q}%</div><div class="k">from entry</div></div>
    <div class="tile"><div class="k">HIT TP1</div><div class="v yl">${A.t1}%</div><div class="k">0.5 past PM level</div></div></div>
    ${fold("yr", "BY YEAR")}${S.fold.yr ? "" : `<div class="row yr hd"><span>YEAR</span><span>N</span><span>GREEN</span><span>0.25</span><span>TP1</span><span>3:50 ATR</span></div>`
      + yrs.map(([y, s]) => `<div class="row yr"><span class="mu">${y}</span><span>${s.n}</span><span>${s.g}%</span><span>${s.q}%</span><span>${s.t1}%</span><span>${s.c >= 0 ? "+" : ""}${fx(s.c)}</span></div>`).join("")}
    ${fold("cal", "LAST 60 · green / red at 3:50")}${S.fold.cal ? "" : `<div class="cal">${cal}</div>`}
    ${fold("rc", "RECENT ALERTS · tap one to replay it")}${S.fold.rc ? "" : `<div class="row rc hd"><span>DAY</span><span>SIDE</span><span>BAR</span><span>ENTRY</span><span>RESULT · 3:50</span></div>${recent}`}
    <div class="tiny">${esc(S.bt.note)} ● = live day from the bot.${Lr.length ? ` Live record so far: ${Lr.length} alert${Lr.length > 1 ? "s" : ""}.` : ""}</div>`;
}


/* ---------- MODES (v6.21; Jardey 12-21: "the current requiem, another requiem for scalping, and another Requiem for swing
   trading"; "all of them will track their plays and statistics"). CURRENT = v3.5 without the close fade, SCALP, SWING. Each one
   reads live and logs (bot requiem_modes.py); CONTROL › PUSHES FROM picks the one that pushes. LIVE RECORD = the bot's running
   record since 12-21 (real bars after the close); REPLAY = 2024-26 (backtest35.json, backtest_scalp.json, backtest_swing.json). */
const MODES = [["current", "V3.5"], ["scalp", "SCALP"], ["swing", "SWING"]];
const SRC_OF = { current: "v3.5", scalp: "scalp", swing: "swing" };
const KINDM = { current: { morning: "Morning trend", "1h": "1H cloud", box: "4h box reject" },
  scalp: { morning_s: "Morning scalp", cloud_s: "1H cloud" }, swing: { mid: "4h box 50% pullback", rej: "4h box edge reject" } };
const KIND35 = KINDM.current;
const LETTER = { morning: "M", "1h": "H", box: "B", morning_s: "M", cloud_s: "H", mid: "50", rej: "E" };
const PLANM = {
  current: [["morning", "9:30–9:50 bars · one a day", "out at 11:00"], ["1h", "1H cloud sell/buy until 3:00", "TP 0.25 ATR or 3:50"], ["box", "4h box edge reject · 9:30–3:40 bars", "box edge TP · stop 0.25 past · out 3:50"]],
  scalp: [["morning_s", "9:30–10:20 bars · up to 2 a day", "TP 0.15 · stop 0.75 · out in 2 h"], ["cloud_s", "1H cloud sell/buy until 3:00", "TP 0.25 ATR or 3:50"]],
  swing: [["mid", "pullback to the box's 50% line · 9:30–3:40 bars", "far edge · stop 0.5 past · out 3:50 day 3"], ["rej", "1h cloud reject at the box edge · 9:30–3:40 bars", "far edge · stop 0.5 past · out 3:50 day 3"]] };
const BT_FILE = { current: "backtest35.json", scalp: "backtest_scalp.json", swing: "backtest_swing.json" };
// v6.22 (Jardey 12-21: "Remove the swing and scalp tab from requiem but keep them as backtests in the backtest tab"):
// the live tab is Current only (S.mode stays "current"); SCALP and SWING live in BACKTEST's picker (S.btSel).
S.mode = "current";
S.btSel = LS("rq_bt", "v3.0"); if (!["v3.0", "current", "scalp", "swing"].includes(S.btSel)) S.btSel = "v3.0";
S.btm = {};
async function loadBTM(m) { if (S.btm[m] || m === "current") return; try { const r = await fetch(BT_FILE[m]); S.btm[m] = await r.json(); } catch (e) { S.err = BT_FILE[m] + ": " + e.message; } }
function btRowsOf(B) {
  if (!B) return [];
  const C = B.cols, ix = n => C.indexOf(n), g = (r, n) => ix(n) < 0 ? null : r[ix(n)];
  return B.rows.map(r => ({ d: g(r, "d"), kind: g(r, "kind"), side: g(r, "side"), hm: g(r, "hm"), entry: g(r, "entry"), exit_hm: g(r, "exit_hm"), exit: g(r, "exit"),
    r: g(r, "r"), skipped: !!g(r, "skipped"), why: g(r, "why"), atr: g(r, "atr"), exit_d: g(r, "exit_d") || g(r, "d"), target: g(r, "target"), stop: g(r, "stop") }));
}
const bt35Rows = () => btRowsOf(S.bt35);
const btMode = m => m === "current" ? bt35Rows() : btRowsOf(S.btm[m]);
const liveModes = () => { const L = liveAll(); return L ? L.requiem_modes || null : null; };
function days35() { const L = S.live35, live = L && L.date ? [L.date] : [];
  return [...new Set(btMode(S.mode).map(r => r.d).slice(-80))].concat(live).filter((d, i, a) => a.indexOf(d) === i).sort().reverse().filter(d => !(L && L.date === d && L.date === todayET())).slice(0, 12); }
function st35(R) {
  const T = R.filter(r => !r.skipped && r.r != null);
  let cum = 0, pk = 0, dd = 0, run = 0, ls = 0; for (const r of T) { cum += r.r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); run = r.r <= 0 ? run + 1 : 0; ls = Math.max(ls, run); }
  return { n: T.length, w: T.length ? Math.round(100 * T.filter(r => r.r > 0).length / T.length) : 0, h: T.length ? Math.round(100 * T.filter(r => r.why === "target").length / T.length) : 0, tot: cum, dd, ls };
}
const sg = v => v == null ? "—" : (v >= 0 ? "+" : "") + fx(v);
const dshort = (t) => t.exit_d && t.exit_d !== t.d ? " " + md(t.exit_d) : "";
function v35HTML() {
  const m = S.mode, K = KINDM[m], L35 = S.live35, LM = S.liveM || liveModes(), ctlSrc = (S.ctl && S.ctl.source) || (LM && LM.source) || (L35 && L35.source) || "v3.0";
  const isLive = ctlSrc === SRC_OF[m], liveDay = S.day === "live";
  let rows;
  if (m === "current") rows = liveDay ? (L35 && L35.date === todayET() ? L35.trades || [] : []) : L35 && L35.date === S.day ? L35.trades || [] : bt35Rows().filter(r => r.d === S.day);
  else { const lt = LM && LM.modes && LM.modes[m] ? LM.modes[m].today || [] : [];
    rows = liveDay ? (LM && LM.date === todayET() ? lt : []) : btMode(m).filter(r => r.d === S.day); }
  rows = rows.filter(t => K[t.kind]);   // an older bot's close-fade rows stay out
  const date = liveDay ? ((L35 && L35.date) || todayET()) : S.day;
  const seen = m === "current" ? (L35 && L35.seen) || {} : {};
  const tr = rows.map(t => { const sn = liveDay ? seen[`${t.kind}|${t.hm}|${t.side}`] : null;
    const tgt = t.target != null ? `TP ${fx(t.target)}` : t.kind === "morning" ? "out 11:00" : "out 3:50";
    const res = t.skipped ? `<span class="mu">skipped</span>` : t.r == null ? `<span class="yl">open</span>` : `<b class="${t.r > 0 ? "up" : "dn"}">${sg(t.r)}</b>`;
    return `<div class="row r35"><span class="mu">${esc(t.hm)}${t.d && t.d !== date ? `<div class="k">${md(t.d)}</div>` : ""}</span><span>${esc(K[t.kind] || t.kind)}<div class="k">${tgt}${t.stop != null ? " · stop " + fx(t.stop) : ""}</div></span>
      <span>${sideW(t.side)}</span><span>${fx(t.entry)}${sn ? `<div class="k">${sn.src === "live" ? "live" : "real bars"} ${esc((sn.in || "").slice(0, 5))}${sn.late >= 2 ? " · " + Math.round(sn.late) + "m late" : ""}</div>` : ""}</span>
      <span style="text-align:right">${res}${t.exit != null ? `<div class="k">${fx(t.exit)} · ${esc(t.exit_hm || "")}${dshort(t)}</div>` : ""}</span></div>`; }).join("");
  const dayTot = rows.filter(t => !t.skipped && t.r != null).reduce((s, t) => s + t.r, 0);
  const chkSrc = m === "current" ? L35 && L35.check : LM && LM.check;
  const chk = liveDay && chkSrc && chkSrc.date === date ? (m === "current" ? chkSrc : { ...chkSrc, rows: (chkSrc.rows || []).filter(r => r.key.startsWith(m + "|")) }) : null;
  const chkLine = chk && chk.rows.length ? `<div class="note ${chk.rows.every(r => r.live && r.real) ? "up" : "dn"}">${chk.rows.every(r => r.live && r.real) ? `✓ Checked after the close: all ${chk.rows.length} plays matched the real bars.`
    : `Checked after the close: ${chk.rows.filter(r => r.live && r.real).length} of ${chk.rows.length} matched the real bars. ${chk.rows.filter(r => r.real && !r.live).length} showed only on the real bars, ${chk.rows.filter(r => r.live && !r.real).length} only live.`}</div>` : "";
  // the running record (bot, since 12-21)
  const LS_ = LM && LM.modes && LM.modes[m] ? LM.modes[m].stats : null, recRows = ((LM && LM.record) || []).filter(r => r.mode === m && r.src !== "gone").slice(-8).reverse();
  const recHTML = LS_ && LS_.trades ? `<div class="grid4"><div class="tile"><div class="k">TRADES</div><div class="v">${LS_.trades}</div><div class="k">${LS_.days} day${LS_.days > 1 ? "s" : ""} since ${md(LS_.since)}</div></div>
      <div class="tile"><div class="k">WON</div><div class="v up">${Math.round(100 * LS_.won)}%</div><div class="k">target ${Math.round(100 * LS_.hit)}%</div></div>
      <div class="tile"><div class="k">TOTAL ATR</div><div class="v ${LS_.total >= 0 ? "up" : "dn"}">${sg(LS_.total)}</div><div class="k">dd ${fx(LS_.max_dd)}</div></div>
      <div class="tile"><div class="k">WORST RUN</div><div class="v">${LS_.worst_run}</div><div class="k">losses in a row</div></div></div>`
      + recRows.map(r => `<div class="row r35"><span class="mu">${md(r.d)}<div class="k">${esc(r.hm)}</div></span><span>${esc(K[r.kind] || r.kind)}<div class="k">${esc(r.why || "")}${r.src === "real" ? " · real bars" : " · live"}</div></span><span>${sideW(r.side)}</span><span>${fx(r.entry)}</span><span style="text-align:right"><b class="${r.r > 0 ? "up" : "dn"}">${sg(r.r)}</b></span></div>`).join("")
    : `<div class="note">No v3.5 trade has closed live yet. The record starts with the first one and keeps every trade from then on.</div>`;
  const nm = MODES.find(x => x[0] === m)[1];
  const picker = "";
  const hd = `<div class="card ${isLive ? "B" : ""}"><div class="hd"><div><div class="k">REQUIEM · ${nm} · ${SYM}${liveDay ? "" : " · " + md(date) + " · REPLAY"}</div>
      <div class="big ${isLive ? "up" : "yl"}">${isLive ? "LIVE" : "SHADOW"}</div></div><div style="text-align:right"><div class="k">${liveDay ? "TODAY" : "DAY"}</div><div class="big ${dayTot >= 0 ? "up" : "dn"}">${rows.some(t => !t.skipped && t.r != null) ? sg(dayTot) : "—"}</div><div class="k">ATR</div></div></div>
      <div class="note">${isLive ? `${nm} sends your Requiem pushes. v3.0 keeps reading and logging.` : `${nm} reads every play and logs it, but sends nothing. v3.0 sends your Requiem pushes. Switch in CONTROL › PUSHES FROM.`}</div></div>`;
  const empty = liveDay ? (m === "current" ? (L35 && L35.date === todayET() ? "No play yet today." : "The bot hasn't run this mode today yet.") : (LM && LM.date === todayET() ? "No play yet today." : "The bot hasn't run this mode today yet.")) : "No play this day.";
  return `${picker}${hd}
    ${fold("t35", liveDay ? "TODAY'S PLAYS" : "PLAYS · " + md(date))}${S.fold.t35 ? "" : (tr ? `<div class="row r35 hd"><span>BAR</span><span>PLAY</span><span>SIDE</span><span>ENTRY</span><span style="text-align:right">RESULT ATR</span></div>${tr}` : `<div class="note">${esc(empty)}</div>`) + chkLine}
    ${fold("lr35", "LIVE RECORD · since 12/21")}${S.fold.lr35 ? "" : recHTML}
    ${fold("p35", "WHEN EACH PLAY READS")}${S.fold.p35 ? "" : PLANM[m].map(([k, a, b]) => `<div class="ctl"><span>${esc(K[k])}<div class="k">${esc(a)}</div></span><span class="k">${esc(b)}</span></div>`).join("")}
    <div class="note">The 2024–26 replay is in BACKTEST › V3.5, beside SCALP and SWING.</div>
    <div class="tiny">${esc(m === "current" ? (S.bt35 ? S.bt35.note : "") : (S.btm[m] ? S.btm[m].note : ""))} Live: the bot reads each 10m bar as it closes and checks the day against the real bars after the close. ${m === "swing" ? "Options hours: entries 9:30 to 3:50, exits in regular hours only, and an overnight move fills at the 9:30 open." : ""}</div>`;
}

/* BACKTEST › V3.5 / SCALP / SWING: the 2024-26 replay of a mode, by year, by play and by day (v6.22) */
function replayHTML(m) {
  const K = KINDM[m];
  if (m !== "current" && !S.btm[m]) { loadBTM(m).then(paint); return `<div class="empty">Loading…</div>`; }
  const T = btMode(m), yrs = [...new Set(T.map(r => r.d.slice(0, 4)))];
  const yr = yrs.map(y => { const s = st35(T.filter(r => r.d.startsWith(y))); return `<div class="row yr"><span class="mu">${y}</span><span>${s.n}</span><span>${s.w}%</span><span class="${s.tot >= 0 ? "up" : "dn"}">${sg(s.tot)}</span><span class="dn">−${fx(s.dd, 1)}</span><span>${s.ls}</span></div>`; }).join("");
  const kd = Object.keys(K).map(k => { const s = st35(T.filter(r => r.kind === k)), yrsN = yrs.length || 1;
    return `<div class="row yr"><span>${esc(K[k].replace(" reject", "").replace("4h box ", ""))}</span><span>${s.n}</span><span>${s.w}%</span><span class="${s.tot >= 0 ? "up" : "dn"}">${sg(s.tot)}</span><span>${sg(s.tot / yrsN)}</span><span>${s.h}%</span></div>`; }).join("");
  const recent = [...new Set(T.map(r => r.d))].slice(-12).reverse().map(d => { const R = T.filter(r => r.d === d), s = st35(R);
    return `<button class="row r35d" data-day="${d}" style="background:none;border:0;border-bottom:1px solid #111827;text-align:left;width:100%"><span class="mu">${md(d)}</span><span>${R.filter(r => !r.skipped).map(r => LETTER[r.kind] || "?").join(" ")}</span><span style="text-align:right" class="${s.tot >= 0 ? "up" : "dn"}">${sg(s.tot)}</span></button>`; }).join("");
  const days = [...new Set(T.map(r => r.d))].slice(-10).reverse().map(d => T.filter(r => r.d === d && !r.skipped).map(r => `<div class="row r35"><span class="mu">${md(d)}<div class="k">${esc(r.hm)}</div></span><span>${esc(K[r.kind] || r.kind)}<div class="k">${esc(r.why || "")}</div></span><span>${sideW(r.side)}</span><span>${fx(r.entry)}</span><span style="text-align:right"><b class="${r.r > 0 ? "up" : "dn"}">${sg(r.r)}</b>${r.exit != null ? `<div class="k">${fx(r.exit)} · ${esc(r.exit_hm || "")}${dshort(r)}</div>` : ""}</span></div>`).join("")).join("");
  const B = m === "current" ? S.bt35 : S.btm[m];
  return `${fold("y35", "REPLAY 2024–26 · BY YEAR")}${S.fold.y35 ? "" : (T.length ? `<div class="row yr hd"><span>YEAR</span><span>TRADES</span><span>WON</span><span>TOTAL ATR</span><span>WORST DD</span><span>RUN</span></div>${yr}` : `<div class="empty">Loading…</div>`)}
    ${fold("k35", "BY PLAY")}${S.fold.k35 ? "" : `<div class="row yr hd"><span>PLAY</span><span>TRADES</span><span>WON</span><span>TOTAL ATR</span><span>A YEAR</span><span>TARGET</span></div>${kd}`}
    ${fold("p35", "WHEN EACH PLAY READS")}${S.fold.p35 ? "" : PLANM[m].map(([k, a, b]) => `<div class="ctl"><span>${esc(K[k])}<div class="k">${esc(a)}</div></span><span class="k">${esc(b)}</span></div>`).join("")}
    ${fold("r35", "LAST 10 DAYS")}${S.fold.r35 ? "" : `<div class="row r35 hd"><span>DAY</span><span>PLAY</span><span>SIDE</span><span>ENTRY</span><span style="text-align:right">RESULT ATR</span></div>${days}`}
    <div class="tiny">${esc(B ? B.note : "")}${m === "current" ? "" : " Backtest only: this mode doesn't run live or send pushes."}</div>`;
}

/* ---------- control (kill switch) ---------- */
function ctlHTML() {
  const C = S.ctl;
  if (!SRV()) return `<div class="empty">Set your server in Settings › LIVE SERVER to use the kill switch.</div>`;
  if (!C) return `<div class="empty">${S.ctlErr ? "Server: " + esc(S.ctlErr) : "Loading…"}</div>`;
  const held = ((liveAll() || {}).discord || {}).pushlog || {}, cats = held.cats || {};
  const on = !!C.requiem_only, allow = new Set(C.allow || []), src35 = (C.source || "v3.0") !== "v3.0", srcName = { "v3.5": "V3.5" }[C.source] || "v3.0";
  const sw = (isOn, attr, label, dis = false) => `<button class="sw ${isOn ? "on" : ""}" ${attr} aria-label="${esc(label)}" aria-pressed="${isOn}" ${dis ? "disabled" : ""}></button>`;
  const rows = (C.cats || []).map(c => { const lg = cats[c.key] || {}; const n = (lg.held || 0);
    return `<div class="ctl"><span>${esc(c.name)}</span><span class="k" style="width:76px;text-align:right">${held.date === todayET() ? n + " held" : ""}</span>${sw(!on || allow.has(c.key), `data-allow="${c.key}"`, c.name, !on)}</div>`; }).join("");
  return `<div class="master ${on ? "" : "off"}"><div style="flex:1"><div style="font-size:18px;font-weight:700" class="${on ? "yl" : "mu"}">☩ REQUIEM ONLY</div>
      <div class="note" style="padding:4px 0 0">${on ? "Only Requiem reaches your phones, plus anything you turn back on below. Everything else is still found and scored and shows in the app." : "Off: every category reaches your phones again, as set on each phone in Settings › 📲 PHONE NOTIFICATIONS."}</div></div>${sw(on, `data-master="1"`, "Requiem only")}</div>
    ${S.ctlErr ? `<div class="note dn">${esc(S.ctlErr)}</div>` : ""}
    ${fold("rq", "☩ REQUIEM ALERTS")}${S.fold.rq ? "" : `<div class="ctl"><span>PUSHES FROM<div class="k">${src35 ? srcName + " sends; v3.0 keeps reading and logging" : "v3.0 sends; V3.5 reads and logs only"}</div></span>
        <span style="display:flex;gap:6px">${[["v3.0", "v3.0"], ["v3.5", "V3.5"]].map(([v, l]) => `<button class="pill ${(C.source || "v3.0") === v ? "on" : ""}" data-src="${v}" aria-pressed="${(C.source || "v3.0") === v}">${l}</button>`).join("")}</span></div>
      ${src35 ? `<div class="ctl"><span>${srcName} entries and exits</span>${sw(true, "", srcName + " plays", true)}</div>`
        : `<div class="ctl"><span>Signal · SPY 10:00–11:00, one a day</span>${sw(true, "", "Signal", true)}</div>
      <div class="ctl"><span>TP1 / TP2 / TP3 hit</span>${sw(C.tp_pushes !== false, `data-tp="1"`, "Target hits")}</div>`}`}
    ${fold("ov", on ? "OVERRIDES · everything else OFF" : "OTHER ALERTS · all on", held.date === todayET() ? "" : "")}${S.fold.ov ? "" : rows}
    <div class="btns"><button class="pill" data-reset="1">ALL OFF BUT REQUIEM</button></div>
    <div class="tiny">Server-wide: this switch holds alerts for every phone. "held" = made today but kept back.</div>`;
}

/* ---------- push ---------- */
function pushHTML() {
  const D = dayData(), last = D.sig || btRows().slice(-1).map(r => r)[0], L = S.live || {};
  const nt = (t, b, tm) => `<div class="nt"><div class="a"><span>GEX/VEX</span><span>${esc(tm)}</span></div><div class="t">${esc(t)}</div><div class="b">${esc(b)}</div></div>`;
  let pv = "";
  if (last) {
    const side = last.dir > 0 ? "LONG ▲" : "SHORT ▼", trig = last.pb ? (last.dir > 0 ? "PM high break" : "PM low break") : "EMA 5/12";
    const tp = (last.tp || []).map((t, i) => `TP${i + 1} ${fx(t)}`).join(" · "), hm = hmOf(mOf(last.hm) + 10);
    pv = nt(`☩ ${SYM} ${side} ${fx(last.entry)}`, `${trig} · ${last.hm} bar\n${tp}`, hm)
      + (last.tp && last.tp[0] ? nt(`☩ ${SYM} TP1 hit ${fx(last.tp[0])}`, `0.5 ATR past the PM level · best +${fx(Math.abs(last.tp[0] - last.entry) / (last.atr || 1))} ATR from entry`, (last.hit && last.hit[0]) || "later") : "");
  }
  const sent = (L.sent || []).map(x => `<div class="ctl"><span>${x.kind === "signal" ? "☩ Signal" : "☩ " + x.kind.toUpperCase() + " hit"}</span><span class="mu">${esc(x.hm)}</span></div>`).join("");
  return `${fold("pv", `WHAT YOUR PHONE GETS · ${last && last.src === "test" ? "last backtest signal " + md(last.d) : "today"}`)}${S.fold.pv ? "" : `<div style="background:linear-gradient(#0b1220,#111827);padding:6px 0 10px">${pv || `<div class="empty">No signal yet.</div>`}</div>`}
    ${fold("sent", "SENT TODAY")}${S.fold.sent ? "" : (sent || `<div class="note">Nothing sent today${L.date ? "" : " (the bot hasn't run Requiem yet)"}.</div>`)}
    ${pv35()}
    <div class="sh"><span>☩ TICKERS</span><span class="sub">SCANNER LATER</span></div>
    <div class="strip"><button class="pill on">${SYM} ● LIVE</button>${["QQQ", "IWM", "NVDA"].map(t => `<button class="pill" disabled style="opacity:.45">${t}</button>`).join("")}</div>
    <div class="note">SPY is the one live ticker. More go here once each one is backtested; contracts under $100 for anything but SPY.</div>`;
}

function pv35() {   // the push format of the mode picked in MODES, from today's last play or the last replayed one (bot requiem_modes.text)
  const m = S.mode, K = KINDM[m], L = S.live35, LM = S.liveM || liveModes();
  const today = m === "current" ? (L && L.date === todayET() ? L.trades || [] : []) : (LM && LM.date === todayET() && LM.modes && LM.modes[m] ? LM.modes[m].today || [] : []);
  const t = today.filter(x => !x.skipped && K[x.kind]).slice(-1)[0] || btMode(m).filter(x => !x.skipped && x.r != null).slice(-1)[0];
  if (!t) return "";
  const side = t.side > 0 ? "LONG ▲" : "SHORT ▼", name = (m === "current" ? "" : MODES.find(x => x[0] === m)[1][0] + MODES.find(x => x[0] === m)[1].slice(1).toLowerCase() + " · ") + K[t.kind];
  const tgt = t.target != null ? `TP ${fx(t.target)}` : t.kind === "morning" ? "out 11:00" : "out 3:50";
  const nt = (a, b, tm) => `<div class="nt"><div class="a"><span>GEX/VEX</span><span>${esc(tm)}</span></div><div class="t">${esc(a)}</div><div class="b">${esc(b)}</div></div>`;
  const on = ((S.ctl && S.ctl.source) || (LM && LM.source) || (L && L.source)) === SRC_OF[m];
  const xd = t.exit_d && t.d && t.exit_d !== t.d ? ` ${md(t.exit_d)}` : "";
  return `${fold("pv35", `${MODES.find(x => x[0] === m)[1]} FORMAT · ${on ? "SENDING" : "logging only"}${t.d ? " · " + md(t.d) : ""}`)}${S.fold.pv35 ? "" : `<div style="background:linear-gradient(#0b1220,#111827);padding:6px 0 10px">
    ${nt(`☩ ${SYM} ${name} ${side} ${fx(t.entry)}`, `${t.hm} bar · ${tgt}${t.stop != null ? " · STOP " + fx(t.stop) : ""} · ATR ${fx(t.atr)}${m === "swing" ? " · hold up to 3 days" : ""}`, hmOf(mOf(t.hm) + 10))}
    ${t.exit != null ? nt(`☩ ${SYM} ${name} EXIT ${sg(t.r)} ATR`, `${side} ${fx(t.entry)} → ${fx(t.exit)} · ${t.exit_hm} bar${xd} · ${t.why === "target" ? "target" : t.why === "stop" ? "stop" : "time"}`, hmOf(mOf(t.exit_hm) + 10)) : ""}</div>`}`;
}

/* ---------- layout ---------- */
let LAYOUT = "";
function draw() {
  $("#subs").innerHTML = SUBS.map(([k, l]) => `<button role="tab" aria-selected="${S.sub === k}" class="${S.sub === k ? "on" : ""}" data-sub="${k}">${l}</button>`).join("");
  const days = [...new Set(logRows().map(r => r.d).concat(btRows().slice(-10).map(r => r.d)))].sort().reverse().slice(0, 12);
  if (S.sub === "v35") { $("#days").innerHTML = `<button class="pill ${S.day === "live" ? "on" : ""}" data-day="live">● LIVE</button>` + days35().map(d => `<button class="pill ${S.day === d ? "on" : ""}" data-day="${d}">${md(d)}</button>`).join("");
    $("#days").style.display = ""; } else
  $("#days").innerHTML = ["alert", "chart", "push"].includes(S.sub)
    ? `<button class="pill ${S.day === "live" ? "on" : ""}" data-day="live">● LIVE</button>` + days.map(d => `<button class="pill ${S.day === d ? "on" : ""}" data-day="${d}">${md(d)}</button>`).join("") : "";
  if (S.sub !== "v35") $("#days").style.display = $("#days").innerHTML ? "" : "none";
  const key = S.sub + "|" + S.day;
  if (key !== LAYOUT) {
    LAYOUT = key;
    chartKill();
    const v = $("#view");
    if (S.sub === "alert") v.innerHTML = `<div id="card"></div><div id="ivb" class="strip" style="padding:0 10px 8px"></div>${fold("rw", "🔥 PHOENIX RUNWAY")}<div id="rw"></div>${fold("iv", "🌡 IV · RUNWAY CONTRACTS")}<div id="ivt"></div>`;
    else if (S.sub === "chart") v.innerHTML = `<div class="split"><div class="l"><div id="cbar"></div><div class="chartwrap" id="ch"></div><div id="btmini"></div></div><div class="r"><div id="card"></div>${fold("rw", "🔥 PHOENIX RUNWAY")}<div id="rw"></div></div></div>`;
    else v.innerHTML = `<div id="pane"></div>`;
    const ch = $("#ch"); if (ch) chartMount(ch, innerWidth > 860 ? Math.max(320, Math.min(560, innerHeight - 260)) : Math.max(300, Math.min(460, Math.round(innerHeight * .5))));
  }
  paint();
}
function paint() {
  const D = dayData();
  const card$ = $("#card"); if (card$) card$.innerHTML = card(D);
  const rw = $("#rw"); if (rw) rw.innerHTML = S.fold.rw ? "" : runwayHTML(D);
  const ivb = $("#ivb"); if (ivb) ivb.innerHTML = ivBadge(D);
  const ivt = $("#ivt"); if (ivt) ivt.innerHTML = S.fold.iv ? "" : ivHTML(D);
  const cb = $("#cbar"); if (cb) cb.innerHTML = chartBar();
  const bm = $("#btmini"); if (bm) { const T = btRows(), n = T.length || 1;
    bm.innerHTML = T.length ? `<div class="grid5"><div class="tile"><div class="k">ALERTS</div><div class="v">${T.length}</div></div><div class="tile"><div class="k">0.25 ATR</div><div class="v">${Math.round(100 * T.filter(r => r.h25).length / n)}%</div></div>
      <div class="tile"><div class="k">TP1 0.5</div><div class="v">${Math.round(100 * T.filter(r => r.hit && r.hit[0]).length / n)}%</div></div><div class="tile"><div class="k">GREEN 3:50</div><div class="v">${Math.round(100 * T.filter(r => r.close > 0).length / n)}%</div></div>
      <div class="tile"><div class="k">AVG 3:50</div><div class="v">${fx(T.reduce((s, r) => s + r.close, 0) / n)}</div></div></div>` : ""; }
  const p = $("#pane"); if (p) p.innerHTML = S.sub === "v35" ? v35HTML() : S.sub === "bt" ? btHTML() : S.sub === "ctl" ? ctlHTML() : S.sub === "push" ? pushHTML() : "";
  chartData();
}

/* ---------- events ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.sub) { S.sub = b.dataset.sub; SV("rq_sub", S.sub); if (S.sub === "v35" && S.live35 && S.live35.date === todayET()) S.day = "live"; draw(); if (S.sub === "chart") loadGrid(); if (S.sub === "ctl") loadCtl().then(paint); return; }
  if (b.dataset.day && S.sub === "v35") { S.day = b.dataset.day; draw(); return; }
  if (b.dataset.day) { const d = b.dataset.day; S.day = d; if (S.sub === "bt") { S.sub = "alert"; SV("rq_sub", S.sub); } S.map = null; S.bars = null; draw(); refreshDay(); return; }
  if (b.dataset.fold) { S.fold[b.dataset.fold] = !S.fold[b.dataset.fold]; SV("rq_fold", JSON.stringify(S.fold)); LAYOUT = ""; draw(); return; }
  if (b.dataset.opt) { S[b.dataset.opt] = !S[b.dataset.opt]; SV("rq_" + b.dataset.opt, S[b.dataset.opt] ? "1" : "0"); paint();
    if (b.dataset.opt === "orbs") { if (CH && CH.prim && CH.prim.req) CH.prim.req(); loadGrid(); } return; }
  if (b.dataset.auto) { const pg = "studio/suite.html?m=requiem&mode=auto"; try { if (parent && parent.openStudio) { parent.openStudio(pg); return; } } catch (er) {} location.href = "../" + pg; return; }
  if (b.dataset.master) { setCtl({ requiem_only: !(S.ctl && S.ctl.requiem_only) }); return; }
  if (b.dataset.btsel) { S.btSel = b.dataset.btsel; SV("rq_bt", S.btSel); if (S.btSel === "scalp" || S.btSel === "swing") loadBTM(S.btSel).then(paint); paint(); return; }
  if (b.dataset.src) { if ((S.ctl && S.ctl.source) !== b.dataset.src) setCtl({ source: b.dataset.src }); return; }
  if (b.dataset.tp) { setCtl({ tp_pushes: !(S.ctl && S.ctl.tp_pushes !== false) }); return; }
  if (b.dataset.allow) { const a = new Set((S.ctl && S.ctl.allow) || []), k = b.dataset.allow; a.has(k) ? a.delete(k) : a.add(k); setCtl({ allow: [...a] }); return; }
  if (b.dataset.reset) { setCtl({ requiem_only: true, allow: [] }); return; }
});

/* ---------- timers (paused while hidden) ---------- */
async function refreshDay() { await Promise.all([loadBars(), loadMap()]); await loadIV(); paint(); await loadGrid(); }
let tA = 0, tM = 0, tB = 0, tG = 0, tI = 0;
async function tick() {
  if (document.hidden) return;
  const L = liveP(); if (L && JSON.stringify(L) !== JSON.stringify(S.live)) { const had = !!S.live; S.live = L; if (!had) draw(); else paint(); }
  const LMd = liveModes(); if (LMd && JSON.stringify(LMd) !== JSON.stringify(S.liveM)) { S.liveM = LMd; if (S.sub === "v35") paint(); }
  const L35 = live35P(); if (L35 && JSON.stringify(L35) !== JSON.stringify(S.live35)) { const had = !!S.live35; S.live35 = L35;
    if (!had && S.sub === "v35" && L35.date === todayET()) { S.day = "live"; draw(); } else if (S.sub === "v35" || S.sub === "push") paint(); }
  const D = dayData(), now = Date.now(), live = D.live && D.date === todayET(), mkt = (() => { const m = et(now / 1000).m; return m >= 560 && m <= 965; })();
  if (live && mkt && S.sub === "chart") { await loadTick(); chartData(); }
  if (live && mkt && S.sub === "chart" && S.orbs && now - tG > 60000) { tG = now; await loadGrid(); }
  if (live && mkt && now - tM > 30000) { tM = now; await loadMap(); if (now - tI > 60000) { tI = now; await loadIV(); } paint(); }
  if (live && mkt && now - tB > 60000) { tB = now; await loadBars(); chartData(); }
}
(async function boot() {
  S.live = liveP(); S.live35 = live35P(); S.liveM = liveModes();
  await Promise.all([loadBT(), loadBT35()]);
  if ((!S.live || !S.live.date) && !(S.sub === "v35" && S.live35 && S.live35.date === todayET())) { const last = btRows().slice(-1)[0]; if (last && !(S.live && S.live.signal)) S.day = S.day === "live" && !(S.live && S.live.date === todayET()) ? last.d : S.day; }
  draw();
  if (S.sub === "ctl") loadCtl().then(paint);
  await refreshDay();
  tM = tB = Date.now();
  setInterval(tick, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  addEventListener("message", e => { if (e.origin === location.origin && e.data && e.data.gexvex === "requiem-live") { S.live = e.data.p; paint(); } });
})();
