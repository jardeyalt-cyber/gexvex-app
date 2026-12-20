/* 🧪 MODULE BACKTESTS (v5.82, was the v5.81 PHOENIX page): one page per app module (?m=phoenix|reaper|...).
   Pick a strategy or build one, pick a ticker / list / ALL and the days, BACKTEST: every fire on every day with what
   price did next, tap a fire to replay that day, then 🔔 ARM it live where the module has a live twin.
   A module = presets + alert lines (kinds, params) + an engine (replay) + where ARM saves it. */
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
const SRV = (() => { const u = LS("gexvex_server", "").trim().replace(/\s+/g, "").replace(/^(?:https?:\/*)+/i, "").replace(/[\/?#].*$/, "").toLowerCase();
  return u ? { u: "https://" + u, k: LS("gexvex_server_key", "").trim() } : null; })();
const api = (p, q = "") => `${SRV.u}${p}?key=${encodeURIComponent(SRV.k)}${q}`;
const LISTS = (() => { try { const l = JSON.parse(LS("gexvex_lists", "null")); return Array.isArray(l) ? l.filter(x => x && x.name && Array.isArray(x.t)) : []; } catch (e) { return []; } })();
const QUICK = ["SPY", "QQQ", "IWM", "NVDA", "TSLA", "AAPL", "MSFT", "META", "AMZN", "AMD"];
const OPT = { pct: [20, 30, 50, 100, 200], mins: [5, 15, 30], share: [10, 25, 50], wshare: [50, 70, 80, 100], dist: [0.25, 0.5, 1, 2],
  which: [["king", "♛ KING"], ["ceiling", "▲ CEILING"], ["floor", "▼ FLOOR"]], level: [["king", "♛ KING"], ["ceiling", "▲ CEIL"], ["floor", "▼ FLOOR"], ["flip", "γ FLIP"]], cool: [0, 5, 15, 30, 60] };
/* ---------------- modules ---------------- */
const P_ = (key, label, opts, fmt) => ({ key, label, opts, fmt });
const MODS = {
  phoenix: { nm: "🔥 PHOENIX", title: "🔥 PHOENIX ALERTS", kinds: PH_KINDS, presets: PH_PRESETS, def: PH_DEF, desc: phDesc, replay: phReplay, pre: "king",
    live: () => true, armTo: "🎯 MY ALERTS",
    legend: [["#f59e0b", "♛ King", "K"], ["#f87171", "▲ ceiling", "C"], ["#4ade80", "▼ floor", "F"], ["#fb923c", "γ flip", "flip", 2]],
    params: { ph_grow: [P_("pct", "GROWS", [20, 30, 50, 100, 200], v => `+${v}%`), P_("mins", "IN", [5, 15, 30], v => `${v} MIN`), P_("share", "MIN SIZE", [10, 25, 50], v => `${v}% K`)],
      ph_wbk: [P_("share", "REACHES", [50, 70, 80, 100], v => `${v}% K`)], ph_rail: [P_("which", "RAIL", [["king", "♛ KING"], ["ceiling", "▲ CEILING"], ["floor", "▼ FLOOR"]])],
      ph_near: [P_("level", "LEVEL", [["king", "♛ KING"], ["ceiling", "▲ CEIL"], ["floor", "▼ FLOOR"], ["flip", "γ FLIP"]]), P_("dist", "WITHIN", [0.25, 0.5, 1, 2], v => `$${v}`)],
      ph_cross: [P_("level", "LEVEL", [["king", "♛ KING"], ["ceiling", "▲ CEIL"], ["floor", "▼ FLOOR"], ["flip", "γ FLIP"]])] } },
  reaper: { nm: "☠ REAPER", title: "☠ REAPER BACKTEST", kinds: RK_KINDS, presets: RK_PRESETS, def: RK_DEF, desc: rkDesc, replay: rkReplay, pre: "kfar",
    live: k => !!RK_LIVE[k], armTo: "☠ REAPER tracks",
    legend: [["#f59e0b", "♛ King (raw, each minute)", "K"], ["#fb923c", "γ flip", "flip", 2]],
    params: { rk_kdist: [P_("dist", "KING ≥", [1, 2, 4, 6, 10], v => `$${v}`), P_("rep", "REPEAT", [["every", "RECURRING"], ["once", "ONCE A DAY"]])],
      rk_wall: [P_("pct", "WITHIN", [0.1, 0.25, 0.5, 1], v => `${v}%`)], rk_flip: [P_("side", "SIDE", [["both", "EITHER"], ["up", "▲ UP"], ["down", "▼ DOWN"]])],
      rk_roll: [P_("need", "NEEDS", [["chain", "2 ROLLS (CEIL/FLOOR)"], ["any", "ANY ROLL"]]), P_("from", "WHEN", [["all", "ALL DAY"], ["close", "AFTER 2:30"]])],
      rk_wbk: [P_("share", "REACHES", [50, 70, 80, 100], v => `${v}% K`)], rk_kgrow: [P_("pct", "GROWN", [30, 50, 100, 200], v => `+${v}%`)],
      rk_track: [P_("at", "KING AT", [["10:00", "10:00"], ["12:00", "12:00"]]), P_("grow", "GROWS", [0, 25, 50, 100], v => v ? `+${v}%` : "OFF"),
        P_("near", "NEAR", [0, 0.25, 0.5, 1], v => v ? `$${v}` : "OFF"), P_("shrink", "SHRINKS", [0, 25, 50, 75], v => v ? `${v}%` : "OFF")] } } };
MODS.ripster = { nm: "☁️ RIPSTER", title: "☁️ RIPSTER BACKTEST", kinds: RIP_KINDS, presets: RIP_PRESETS, def: RIP_DEF, desc: ripDesc, replay: ripReplay, after: ripAfter, pre: "curlfloor",
  data: "bars", live: () => false, armTo: "nothing yet (no live twin)",
  lab: { t30: "WITH THE TRADE +30m", moved: "RIGHT WAY @30m", reach: "+¼ ATR BEFORE −¼" },
  note: "Bars: 5-min, regular hours, 8 tickers, 2024-01-03 to 2026-12-11. The 1H cloud here is RTH EMA 34/50 (your chart's is extended hours, a few $ off). The King is the backfill's 10:00 / 12:00 / 3:00 print.",
  legend: [["#22d3ee", "EMA 5", "e5"], ["#a855f7", "EMA 12", "e12"], ["#60a5fa", "1H cloud top", "mT"], ["#60a5fa", "1H cloud bottom", "mB", 2], ["#f59e0b", "♛ King (print)", "K"]],
  params: { rp_curl: [P_("tf", "BARS", [["5", "5 MIN"], ["10", "10 MIN"]]), P_("n", "AFTER", [3, 6, 9], v => `${v} CANDLES`), P_("side", "SIDE", [["both", "BOTH"], ["long", "▲ LONG"], ["short", "▼ SHORT"]])],
    rp_desk: [P_("setup", "SETUP", [["curl", "CURL"], ["hold", "5/12 HOLD"], ["bnc", "34/50 BOUNCE"], ["rec", "34/50 RECLAIM"], ["hl", "CLOUD HI/LO"], ["fail", "5/12 FAIL"]]), P_("tf", "BARS", [["5", "5 MIN"], ["10", "10 MIN"]]), P_("side", "SIDE", [["both", "BOTH"], ["long", "▲ LONG"], ["short", "▼ SHORT"]])],
    rp_mtf: [P_("play", "PLAY", [["reject", "FADE THE TOUCH"], ["break", "GO THROUGH"]]), P_("side", "SIDE", [["both", "BOTH"], ["long", "▲ LONG"], ["short", "▼ SHORT"]])],
    rp_gap: [P_("play", "PLAY", [["fill", "FILL"], ["go", "GAP & GO"]]), P_("min", "GAP >", [0.15, 0.3, 0.6, 1], v => `${v}%`)],
    rp_orb: [P_("side", "SIDE", [["both", "BOTH"], ["long", "▲ LONG"], ["short", "▼ SHORT"]])],
    gx_lvl: [P_("where", "KING", [["floor", "BEHIND (FLOOR / CEILING)"], ["magnet", "AHEAD (MAGNET)"]]), P_("dist", "WITHIN", [0.1, 0.2, 0.3, 0.5, 1], v => `${v}%`)],
    gx_gam: [P_("sign", "NET γ", [["pos", "+γ"], ["neg", "−γ"]])], rp_trend: [P_("m", "TRADE", [["with", "WITH 1H TREND"], ["against", "AGAINST"]])],
    tm_win: [P_("from", "FROM", [[570, "9:30"], [585, "9:45"], [630, "10:30"], [690, "11:30"], [840, "2:00"], [900, "3:00"]]), P_("to", "TO", [[630, "10:30"], [690, "11:30"], [840, "2:00"], [900, "3:00"], [960, "4:00"]])] } };
/* 📐 MARTIS (v5.98): ⚡ AUTO TEST only for now (Darvas breakouts on the Studio's bars); its backtest page is still to come.
   v6.08: + entry "Darvas break 10m (3), held 1 bar" and a BOX filter group (box height vs the daily ATR), from @great_martis */
MODS.martis = { nm: "📐 MARTIS", title: "📐 MARTIS AUTO TEST", kinds: {}, presets: [{ id: "dv", nm: "📐 DARVAS", ds: "", rules: [] }], def: {}, desc: () => "",
  replay: () => ({ fires: [], rows: [], rails: [] }), pre: "dv", data: "bars", live: () => false, armTo: "nothing yet", legend: [], params: {}, autoOnly: true };
/* 🪜 LADDER and 🎯 EM BAND (v6.07, from the 12-19 X sweep): ⚡ AUTO TEST only, on the Studio's bars + the 2024-26 map pack */
MODS.ladder = { nm: "🪜 LADDER", title: "🪜 STRIKE LADDER AUTO TEST", kinds: {}, presets: [{ id: "ld", nm: "🪜 LADDER", ds: "", rules: [] }], def: {}, desc: () => "",
  replay: () => ({ fires: [], rows: [], rails: [] }), pre: "ld", data: "bars", live: () => false, armTo: "nothing yet", legend: [], params: {}, autoOnly: true };
MODS.emband = { nm: "🎯 EM BAND", title: "🎯 EXPECTED-MOVE BAND AUTO TEST", kinds: {}, presets: [{ id: "em", nm: "🎯 EM BAND", ds: "", rules: [] }], def: {}, desc: () => "",
  replay: () => ({ fires: [], rows: [], rails: [] }), pre: "em", data: "bars", live: () => false, armTo: "nothing yet", legend: [], params: {}, autoOnly: true };
/* ☩ REQUIEM (v6.18): ⚡ AUTO TEST of the v3.0 live alert, SPY, on the Studio's bars */
MODS.requiem = { nm: "☩ REQUIEM", title: "☩ REQUIEM AUTO TEST", kinds: {}, presets: [{ id: "rq", nm: "☩ REQUIEM", ds: "", rules: [] }], def: {}, desc: () => "",
  replay: () => ({ fires: [], rows: [], rails: [] }), pre: "rq", data: "bars", live: () => false, armTo: "nothing (it is live)", legend: [], params: {}, autoOnly: true };
/* 👻 GHOST (v6.03): ⚡ AUTO TEST only, on GHOST's saved runs (server /api/ghost/*) */
MODS.ghost = { nm: "👻 GHOST", title: "👻 GHOST AUTO TEST", kinds: {}, presets: [{ id: "gh", nm: "👻 GHOST", ds: "", rules: [] }], def: {}, desc: () => "",
  replay: () => ({ fires: [], rows: [], rails: [] }), pre: "gh", data: "ghost", live: () => false, armTo: "nothing yet", legend: [], params: {}, autoOnly: true };
/* 🔺 TRINITY (v6.04): ⚡ AUTO TEST only, on TRINITY's logged episodes (server /api/trinity/episodes) */
MODS.trinity = { nm: "🔺 TRINITY", title: "🔺 TRINITY AUTO TEST", kinds: {}, presets: [{ id: "tr", nm: "🔺 TRINITY", ds: "", rules: [] }], def: {}, desc: () => "",
  replay: () => ({ fires: [], rows: [], rails: [] }), pre: "tr", data: "trinity", live: () => false, armTo: "nothing yet", legend: [], params: {}, autoOnly: true };
/* ☠ VIX KING (v6.05): ⚡ AUTO TEST only: the REAPER VIX king alert scored on any ticker */
MODS.vixk = { nm: "☠ VIX KING", title: "☠ VIX KING AUTO TEST", kinds: {}, presets: [{ id: "vk", nm: "☠ VIX KING", ds: "", rules: [] }], def: {}, desc: () => "",
  replay: () => ({ fires: [], rows: [], rails: [] }), pre: "vk", live: () => false, armTo: "nothing yet", legend: [], params: {}, autoOnly: true };
const RANGES = [["all", "ALL 2024-26"], ["2024", "2024"], ["2025", "2025"], ["2026", "2026"], ["l60", "LAST 60"], ["l20", "LAST 20"]];
const MID = (() => { const m = new URLSearchParams(location.search).get("m"); return MODS[m] ? m : "phoenix"; })(), M = MODS[MID];
const S = { mode: M.autoOnly || new URLSearchParams(location.search).get("mode") === "auto" ? "auto" : "bt", rv: "orbs", range: "all", pre: M.pre, rules: [], cool: 15, scope: { t: "SPY" }, days: new Set(), res: null, sel: null, running: false, prog: [0, 0], err: "", armed: null, armMsg: "", building: "" };
const clone = o => JSON.parse(JSON.stringify(o));
function setPreset(id) { const P = M.presets.find(x => x.id === id); S.pre = id; S.rules = clone(P.rules); }
setPreset(M.pre);

/* ---------------- data: bundled days (orbs/data) + the server's days ---------------- */
let STORE = {}, SD = { days: [], live: null, syms: {} };
const DCACHE = new Map();   // sym|day -> promise of the packed day (last 24 kept)
const storedHas = (sym, day) => (STORE[sym] || []).includes(day);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let BDAYS = [];
async function boot() {
  if (M.data === "bars") { try { const B = await loadBars("SPY"); BDAYS = B.days.map(D => D.date); } catch (e) { S.err = "bars: " + e.message; } draw(); return; }
  try { STORE = await fetch("../orbs/data/index.json").then(r => r.json()); } catch (e) { STORE = {}; }
  if (SRV) {
    try { const j = await fetch(api("/api/phoenix/days"), { cache: "no-store" }).then(r => r.ok ? r.json() : null); if (j) { SD.days = j.days || []; SD.live = j.live || null; } } catch (e) {}
    try { const j = await fetch(api("/api/phoenix/index"), { cache: "no-store" }).then(r => r.ok ? r.json() : null); if (j && j.date) { SD.live = j.date; SD.syms[j.date] = j.syms || []; if (!SD.days.includes(j.date)) SD.days.push(j.date); } } catch (e) {}
  }
  armedLoad();
  draw();
}
function allDays() {
  if (M.data === "bars") { const r = S.range; return r === "all" ? BDAYS : r === "l60" ? BDAYS.slice(-60) : r === "l20" ? BDAYS.slice(-20) : BDAYS.filter(d => d.startsWith(r)); } const d = new Set(SD.days); for (const v of Object.values(STORE)) v.forEach(x => d.add(x)); return [...d].sort(); }
async function serverSyms(day) {
  if (SD.syms[day]) return SD.syms[day];
  if (!SRV) return [];
  for (let n = 0; n < 40; n++) {
    const r = await fetch(api("/api/phoenix", `&date=${day}`), { cache: "no-store" });
    if (r.status === 202) { S.building = day; draw(); await sleep(4000); continue; }
    S.building = "";
    const j = r.ok ? await r.json() : null; return (SD.syms[day] = (j && j.syms) || []);
  }
  return [];
}
async function symsFor(day) {
  if (M.data === "bars") return TKS;
  const st = Object.keys(STORE).filter(s => STORE[s].includes(day));
  const sv = SD.days.includes(day) && !(st.length && day < (SD.live || "9")) ? await serverSyms(day) : [];
  return [...new Set([...st, ...sv])].filter(s => s !== "SPX" && s !== "VIX").sort();
}
function loadDay(sym, day) {
  if (M.data === "bars") return loadBars(sym).then(B => { const i = B.byDate[day]; if (i == null) throw new Error("no bars"); return { B, D: B.days[i] }; });
  const key = sym + "|" + day;
  if (!DCACHE.has(key)) {
    const p = (async () => {
      if (storedHas(sym, day)) return fetch(`../orbs/data/${sym}/${day}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
      if (!SRV) throw new Error("no server");
      const live = day === SD.live;
      for (let n = 0; n < 40; n++) {
        const r = await fetch(api("/api/phoenix", `&sym=${encodeURIComponent(sym)}${live ? "" : "&date=" + day}`), { cache: live ? "no-store" : "default" });
        if (r.status === 202) { S.building = day; draw(); await sleep(4000); continue; }
        S.building = "";
        if (!r.ok) throw new Error(r.status); return r.json();
      }
      throw new Error("server still building " + day);
    })();
    p.catch(() => DCACHE.delete(key));
    DCACHE.set(key, p);
    while (DCACHE.size > 24) DCACHE.delete(DCACHE.keys().next().value);
  }
  return DCACHE.get(key);
}
function scopeSyms(daySyms) {
  if (S.scope.all) return daySyms;
  if (S.scope.list) { const L = LISTS.find(x => x.name === S.scope.list); return L ? L.t.map(x => x.toUpperCase()).filter(x => daySyms.includes(x)) : []; }
  return daySyms.includes(S.scope.t) ? [S.scope.t] : [];
}

/* ---------------- backtest ---------------- */
async function run() {
  if (S.running || !S.rules.length) return;
  const days = (M.data === "bars" || !S.days.size ? allDays() : [...S.days]).slice().sort();
  const rules = S.rules.map(r => ({ ...r, cool: S.cool }));
  S.running = true; S.err = ""; S.sel = null; S.res = { id: Date.now(), fires: [], scanned: 0, days, rules, noData: [] }; S.prog = [0, 0]; draw();
  try {
    const jobs = [];
    for (const day of days) { const ss = scopeSyms(await symsFor(day)); if (!ss.length) S.res.noData.push(day); ss.forEach(s => jobs.push([s, day])); }
    S.prog = [0, jobs.length]; draw();
    let i = 0;
    const worker = async () => {
      while (i < jobs.length) {
        const [sym, day] = jobs[i++];
        try {
          const d = await loadDay(sym, day), r = M.replay(d, rules, sym);
          for (const f of r.fires) S.res.fires.push({ ...f, sym, day, ...(M.after ? M.after(r.rows, f, d) : phAfter(r.rows, f)) });
          S.res.scanned++;
        } catch (e) { S.err = `${sym} ${day}: ${e.message}`; }
        S.prog[0]++; if (S.prog[0] % 4 === 0 || S.prog[0] === S.prog[1]) draw();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    S.res.fires.sort((a, b) => (b.day + String(b.m).padStart(4, "0")).localeCompare(a.day + String(a.m).padStart(4, "0")));
  } catch (e) { S.err = e.message; }
  S.running = false; draw();
}

/* ---------------- arming live (🎯 MY ALERTS rules on the server) ---------------- */
async function rulesApi(body) {
  const r = await fetch(api("/api/rules"), body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `server said ${r.status}`); return j.rules || [];
}
async function armedLoad() { if (!SRV) return; try { if (MID === "reaper") S.reaper = await reaperApi(); else S.armed = await rulesApi(); } catch (e) { S.armMsg = `Couldn't read your alerts: ${e.message}`; } draw(); }
async function disarmReaper(id) { try { const cur = await reaperApi(); S.reaper = await reaperApi({ tracks: cur.filter(t => t.id !== id) }); S.armMsg = "Removed."; } catch (e) { S.armMsg = `Not removed: ${e.message}`; } draw(); }
async function arm() {
  if (!SRV) { S.armMsg = "Set up the live server in Settings first: alerts come from it."; draw(); return; }
  if (MID === "reaper") return armReaper();
  try {
    const cur = await rulesApi(), sc = S.scope, sym = sc.all ? "ALL" : sc.list ? "LIST" : sc.t, base = Date.now().toString(36);
    const add = S.rules.map((r, i) => ({ id: "p" + base + i, sym, kind: r.kind, p: { ...r.p, ...(sc.list ? { list: sc.list } : {}) }, cool: S.cool, on: true }));
    S.armed = await rulesApi({ rules: [...cur, ...add] });
    S.armMsg = `🔔 Armed: ${sym === "LIST" ? "list " + sc.list : sym} · ${S.rules.map(phDesc).join(" + ")}. They push to your phone like 🎯 MY ALERTS.`;
  } catch (e) { S.armMsg = `Not armed: ${e.message}`; }
  draw();
}
/* ☠ REAPER: King-far tracks per ticker, one wall / flip track over the tickers (empty = all), kept across days */
async function reaperApi(body) {
  const r = await fetch(api("/api/reaper"), body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `server said ${r.status}`); return j.tracks || [];
}
async function armReaper() {
  const sc = S.scope, L = sc.list ? (LISTS.find(x => x.name === sc.list) || { t: [] }).t.map(x => x.toUpperCase()) : sc.all ? [] : [sc.t];
  const base = Date.now().toString(36), add = [], skip = [];
  S.rules.forEach((r, i) => {
    const id = "s" + base + i, c = S.cool || 15;
    if (r.kind === "rk_kdist") { if (sc.all) skip.push("King far needs a ticker or a list"); else L.forEach((t, j) => add.push({ id: id + j, sym: t, kind: "kdist", dist: r.p.dist, rep: r.p.rep, keep: true, cool: c })); }
    else if (r.kind === "rk_wall") add.push({ id, kind: "wall", syms: L, pct: r.p.pct, keep: true, cool: c });
    else if (r.kind === "rk_flip") add.push({ id, kind: "flip", syms: L, side: r.p.side, keep: true, cool: c });
    else skip.push(M.kinds[r.kind] + " is backtest-only");
  });
  try {
    if (add.length) { const cur = await reaperApi(); if (cur.length + add.length > 40) throw new Error("REAPER holds 40 tracks; remove some first"); S.reaper = await reaperApi({ tracks: [...cur, ...add] }); }
    S.armMsg = (add.length ? `☠ Armed ${add.length} REAPER track${add.length === 1 ? "" : "s"} (kept every day).` : "Nothing to arm.") + (skip.length ? " Skipped: " + [...new Set(skip)].join("; ") + "." : "");
  } catch (e) { S.armMsg = `Not armed: ${e.message}`; }
  draw();
}
async function disarm(id) { try { const cur = await rulesApi(); S.armed = await rulesApi({ rules: cur.filter(r => r.id !== id) }); S.armMsg = "Removed."; } catch (e) { S.armMsg = `Not removed: ${e.message}`; } draw(); }
async function toggleArm(id) { try { const cur = await rulesApi(); S.armed = await rulesApi({ rules: cur.map(r => r.id === id ? { ...r, on: !r.on } : r) }); } catch (e) { S.armMsg = e.message; } draw(); }

/* ---------------- drawing ---------------- */
const chip = (on, attrs, txt, cls = "") => `<button class="chip ${cls}${on ? " on" : ""}" ${attrs}>${txt}</button>`;
const pc = (x, d = 2) => x == null ? "–" : `<span class="${x > 0 ? "pos" : x < 0 ? "neg" : ""}">${x > 0 ? "+" : ""}${x.toFixed(d)}%</span>`;
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
function prmRow(ri, key, label, opts, cur, fmt = v => v) {
  return `<div class="prm"><span>${label}</span>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, fmt(o)]; return chip(String(v) === String(cur), `data-p="${ri}|${key}|${v}"`, l); }).join("")}</div>`;
}
function ruleBox(r, ri) {
  const h = (M.params[r.kind] || []).map(x => prmRow(ri, x.key, x.label, x.opts, r.p[x.key], x.fmt)).join("");
  const lv = M.live(r.kind) ? "" : ` <span class="bo">BACKTEST ONLY</span>`;
  return `<div class="rule"><div class="rh"><span>${M.kinds[r.kind]}${lv}</span><span><i>${esc(M.desc(r))}</i> <button class="x" data-rm="${ri}">✕</button></span></div>${h}</div>`;
}
function left() {
  const days = allDays(), lists = LISTS.filter(l => M.data !== "bars" || l.t.some(t => TKS.includes(String(t).toUpperCase()))).map(l => chip(S.scope.list === l.name, `data-list="${esc(l.name)}"`, "☰ " + esc(l.name), "y"));
  const known = new Set([...Object.keys(STORE), ...Object.values(SD.syms).flat()]);
  const quick = M.data === "bars" ? TKS : QUICK.filter(t => known.has(t) || !known.size);
  const pick = S.scope.t && !quick.includes(S.scope.t) ? [S.scope.t] : [];
  return `<div class="sh">① STRATEGY <small>one tap, then tune it in ②</small></div>
  <div class="box"><div class="pre">${M.presets.map(P => `<button class="${S.pre === P.id ? "on" : ""}" data-pre="${P.id}"><b>${P.nm}</b><small>${esc(P.ds)}</small></button>`).join("")}</div></div>
  <div class="sh">② ALERT <small>fires when any line is true</small></div>
  <div class="box">${S.rules.map(ruleBox).join("") || `<div class="note">No lines. Add one below or pick a strategy.</div>`}
   <div class="lbl">＋ ADD A LINE</div><div class="chips">${Object.entries(M.kinds).map(([k, l]) => chip(false, `data-add="${k}"`, "＋ " + l)).join("")}</div>
   <div class="lbl">COOL-DOWN (same as live)</div><div class="chips">${OPT.cool.map(c => chip(S.cool === c, `data-cool="${c}"`, c ? c + " MIN" : "OFF")).join("")}</div></div>
  <div class="sh">③ TICKERS</div>
  <div class="box"><div class="chips">${[...quick, ...pick].map(t => chip(S.scope.t === t, `data-tk="${t}"`, t)).join("")}${chip(!!S.scope.all, `data-all="1"`, "ALL ▸", "y")}</div>
   ${lists.length ? `<div class="lbl">YOUR LISTS</div><div class="chips">${lists.join("")}</div>` : ""}
   ${S.scope.all ? `<div class="note">ALL = every ticker PHOENIX has that day (about 80). A backtest over many days loads a lot: pick a few days.</div>` : ""}</div>
  <div class="sh">④ DAYS <small>${days.length} stored${SRV ? "" : " · server not set: only the bundled Dec 2-11"}</small></div>
  <div class="box">${M.data === "bars" ? `<div class="chips">${RANGES.map(([k, l]) => chip(S.range === k, `data-range="${k}"`, l, "y")).join("")}</div><div class="note">${days.length} days × the tickers in ③. Keep 2026 as your check: tune on 2024-25, then look at 2026 once.</div>` : ""}<div class="chips" ${M.data === "bars" ? 'style="display:none"' : ""}>${chip(!S.days.size, `data-days="all"`, "ALL DAYS", "y")}${days.map(d => chip(S.days.has(d), `data-day="${d}"`, d.slice(5).replace("-", "/") + (d === SD.live ? " 🔴" : ""))).join("")}</div>
   <button class="go" id="run" ${S.running || !S.rules.length ? "disabled" : ""}>${S.running ? `RUNNING ${S.prog[0]}/${S.prog[1]}…` : "▶ BACKTEST"}</button>
   ${S.running && S.prog[1] ? `<div class="bar"><i style="width:${(S.prog[0] / S.prog[1] * 100).toFixed(0)}%"></i></div>` : ""}
   ${S.building ? `<div class="note">The server is building ${esc(S.building)} from its snapshots (about 20 s, once per day)…</div>` : ""}</div>
  <div class="sh">⑤ ARM LIVE <small>saves to ${M.armTo}</small></div>
  <div class="box"><button class="arm" id="arm" ${S.rules.length && S.rules.some(r => M.live(r.kind)) ? "" : "disabled"}>🔔 ARM ON ${S.scope.all ? "ALL" : S.scope.list ? "☰ " + esc(S.scope.list) : esc(S.scope.t)} · ${S.rules.length} LINE${S.rules.length === 1 ? "" : "S"}</button>
   ${S.armMsg ? `<div class="note">${esc(S.armMsg)}</div>` : ""}${M.data === "bars" ? `<div class="note">${M.nm} has no live twin yet: backtest only. Tell me which setup to make live once one holds up.</div>` : MID === "reaper" ? reaperList() : armedList()}</div>`;
}
function armedList() {
  const ph = (S.armed || []).filter(r => /^ph_/.test(r.kind));
  if (!ph.length) return `<div class="note">${SRV ? "No PHOENIX alerts armed yet." : "Set up the live server in Settings to arm alerts."}</div>`;
  return `<div class="lbl">ARMED PHOENIX ALERTS</div><div class="armed">${ph.map(r => `<div class="row ${r.on ? "" : "off"}"><span><b>${esc(r.sym === "LIST" ? "☰ " + (r.p.list || "") : r.sym)}</b> · ${esc(phDesc(r))} · ${r.cool} min</span><span><button class="x" data-tog="${r.id}">${r.on ? "⏸" : "▶"}</button> <button class="x" data-dis="${r.id}">✕</button></span></div>`).join("")}</div>`;
}
function reaperList() {
  const ts = (S.reaper || []).filter(t => ["kdist", "wall", "flip"].includes(t.kind));
  if (!ts.length) return `<div class="note">${SRV ? "No REAPER King-far / wall / flip tracks yet. Node tracks are set on the REAPER board." : "Set up the live server in Settings to arm."}</div>`;
  const nm = t => t.kind === "kdist" ? `${t.sym} · King ≥ $${t.dist} (${t.rep})` : t.kind === "wall" ? `🧱 wall ≤${t.pct}% · ${t.syms.length ? t.syms.join(" ") : "all"}` : `⚡ flip ${t.side} · ${t.syms.length ? t.syms.join(" ") : "all"}`;
  return `<div class="lbl">REAPER TRACKS (King far · wall · flip)</div><div class="armed">${ts.map(t => `<div class="row"><span>${esc(nm(t))}${t.done ? " · done" : ""}</span><span><button class="x" data-rdis="${t.id}">✕</button></span></div>`).join("")}</div>`;
}
/* to the close, minus the average move from that bar (drift), with a day-clustered t */
function driftCell(f) {
  const xs = f.filter(x => x.dc != null); if (!xs.length) return "";
  const m = avg(xs.map(x => x.dc)), by = new Map(); for (const x of xs) { const k = x.sym + x.day, a = by.get(k) || [0, 0]; a[0] += x.dc; a[1]++; by.set(k, a); }
  let v = 0; for (const [sm, n] of by.values()) v += (sm - n * m) ** 2; const se = Math.sqrt(v) / xs.length, t = se ? m / se : 0;
  return `<div><small>TO CLOSE vs DRIFT</small><b>${pc(m, 3)}</b></div><div><small>t (by day)</small><b class="${Math.abs(t) >= 2 ? (t > 0 ? "pos" : "neg") : ""}">${t.toFixed(1)}</b></div><div><small>RAW TO CLOSE</small><b>${pc(avg(xs.map(x => x.tc)), 3)}</b></div>`;
}
function right() {
  const R = S.res;
  if (!R) return `<div class="sh">⑥ RESULTS</div><div class="msg">Pick a strategy, a ticker and days, then ▶ BACKTEST. Every fire shows with what price did 15 / 30 / 60 min later. Tap one to replay that day.</div>`;
  const F = R.fires, tdays = R.scanned || 0;
  const L = M.lab || { t30: "TOWARD LEVEL +30m", moved: "MOVED TOWARD", reach: "REACHED ≤60m" };
  const sums = R.rules.map((r, ri) => [r, ri]).filter(([r]) => !/^(gx_|tm_|rp_trend)/.test(r.kind)).map(([r, ri]) => {
    const f = F.filter(x => x.ri === ri), t30 = f.map(x => x.t30).filter(x => x != null), rc = f.filter(x => x.reach != null);
    return `<div class="lbl">${esc(M.kinds[r.kind])} · ${esc(M.desc(r))}</div><div class="sum">
      <div><small>FIRES</small><b>${f.length}</b></div><div><small>PER TICKER-DAY</small><b>${tdays ? (f.length / tdays).toFixed(1) : "–"}</b></div>
      <div><small>${L.t30}</small><b>${t30.length ? pc(avg(t30), 3) : "–"}</b></div><div><small>${L.moved}</small><b>${t30.length ? Math.round(t30.filter(x => x > 0).length / t30.length * 100) + "%" : "–"}</b></div>
      <div><small>${L.reach}</small><b>${rc.length ? Math.round(rc.filter(x => x.reach).length / rc.length * 100) + "%" : "–"}</b></div>${M.data === "bars" ? driftCell(f) : ""}</div>`;
  }).join("");
  const rows = F.slice(0, 400).map((f, i) => `<tr class="f${S.sel === i ? " sel" : ""}" data-f="${i}"><td>${f.day.slice(5).replace("-", "/")} ${phHM(f.m)}</td><td><b>${f.sym}</b></td><td class="tx">${esc(f.txt)}</td>
    <td class="n">${pc(f.t15 ?? f.m15)}</td><td class="n">${pc(f.t30 ?? f.m30)}</td><td class="n">${pc(f.t60 ?? f.m60)}</td><td class="n">${f.reach == null ? "" : f.reach ? "✓" : "✗"}</td></tr>`).join("");
  return `<div class="sh">⑥ RESULTS <small>${R.days.length} day${R.days.length === 1 ? "" : "s"} · ${tdays} ticker-days · ${F.length} fires${S.running ? " · running" : ""}</small></div>
   <div class="box">${sums}
   ${M.note ? `<div class="note">${esc(M.note)}</div>` : ""}<div class="note"><b>How to read it:</b> ${M.data === "bars" ? "moves are in the trade's direction (+ = right way). HIT = +¼ day ATR before −¼ within 60 min. TO CLOSE vs DRIFT takes out the average move from that time of day; |t| ≥ 2 is worth a second look, below that it's noise. Fires are one per trigger line (filters only gate them)." : "moves are toward"} ${M.data === "bars" ? "" : "the alert's level (the new rail, the pop strike, the level crossed or neared): + means price went toward it. Lines without a level show the raw move. ✓ = price touched the level within 60 min."} Cool-down applies like live.${R.noData.length ? ` No map for this scope on ${R.noData.map(d => d.slice(5)).join(", ")}.` : ""}${S.err ? ` Last error: ${esc(S.err)}.` : ""}</div>
   ${F.length ? `<div class="lbl">EVERY FIRE · newest first${F.length > 400 ? " (first 400)" : ""} · tap to replay</div><div class="tw"><table><tr><th>DAY TIME</th><th>TICKER</th><th>ALERT</th><th>+15m</th><th>+30m</th><th>+60m</th><th>HIT</th></tr>${rows}</table></div>` : `<div class="note">No fires in this backtest.</div>`}</div>
   <div class="sh" id="dayh">⑦ DAY REPLAY <small>${S.sel != null && F[S.sel] ? `${F[S.sel].sym} ${F[S.sel].day} ${phHM(F[S.sel].m)}` : "tap a fire"}</small>${M.data === "bars" ? "" : `<span class="chips">${chip(S.rv === "orbs", `data-rv="orbs"`, "◉ PHOENIX")}${chip(S.rv === "lines", `data-rv="lines"`, "📈 ALL FIRES")}</span>`}</div>
   <div id="chart" class="${M.data !== "bars" && S.rv === "orbs" ? "orbs" : ""}"></div><div class="leg"><span><b style="background:#e5e7eb"></b>price</span>${M.legend.map(([c, l]) => `<span><b style="background:${c}"></b>${l}</span>`).join("")}<span>🔔 fires</span></div>`;
}
let CH = null;
function draw() {
  const app = $("#app"), sc = [...document.querySelectorAll(".col")].map(e => e.scrollTop), top = $("main").scrollTop;
  $("#mods").innerHTML = Object.entries(MODS).map(([k, x]) => `<button class="mod${k === MID ? " on" : ""}" data-mod="${k}">${x.nm}</button>`).join("");
  // v5.98: ▶ BACKTEST one strategy, or ⚡ AUTO TEST every combination
  $("#modes").innerHTML = (M.autoOnly ? "" : `<button class="mode${S.mode === "bt" ? " on" : ""}" data-mode="bt">▶ BACKTEST</button>`) + `<button class="mode${S.mode === "auto" ? " on" : ""}" data-mode="auto">⚡ AUTO TEST</button>`;
  $(".title").textContent = S.mode === "auto" ? M.nm + " AUTO TEST" : M.title;
  $("#stamp").textContent = M.data === "bars" ? `${BDAYS.length} days of bars · 8 tickers` : `${allDays().length} days · ${SRV ? "server " + (SD.live ? "live " + SD.live.slice(5) : "on") : "bundled only"}`;
  if (S.mode === "auto") { atDraw(); return; }
  // v5.83: the right side (results + replay frame) is rebuilt only when it changed, so the PHOENIX frame doesn't reload on every tap
  const rk = [S.res && S.res.id, S.res && S.res.fires.length, S.sel, S.rv, S.running, S.prog[0], S.err, S.building].join("|");
  if (!app.querySelector(".grid")) app.innerHTML = `<div class="grid"><div class="col" id="cL"></div><div class="col" id="cR"></div></div>`;
  $("#cL").innerHTML = left();
  let redrawR = false;
  if (draw.rk !== rk) { draw.rk = rk; $("#cR").innerHTML = right(); redrawR = true; }
  document.querySelectorAll(".col").forEach((e, i) => { if (sc[i]) e.scrollTop = sc[i]; }); $("main").scrollTop = top;
  if (!redrawR) return;
  if (S.res && S.sel != null) dayChart(S.res.fires[S.sel]);
}
async function dayChart(f) {
  const el = $("#chart"); if (!el || !f) return;
  if (M.data !== "bars" && S.rv === "orbs") {   // v5.83: the real PHOENIX (candles + orbs + rails), paused on the fire's minute
    if (CH) { try { CH.remove(); } catch (e) {} CH = null; }
    const src = `../orbs/index.html?sym=${encodeURIComponent(f.sym)}&day=${f.day}&at=${f.m}&view=orbs&embed=1&lab=${encodeURIComponent(String(f.txt || "").split(" (")[0].slice(0, 40))}`;
    if (el.dataset.src !== src) { el.dataset.src = src; el.innerHTML = `<iframe src="${src}" title="PHOENIX replay"></iframe>`; }
    return;
  }
  el.dataset.src = ""; if (typeof LightweightCharts === "undefined") return;
  const d = await loadDay(f.sym, f.day), r = M.replay(d, S.res.rules, f.sym);
  const [y, mo, dd] = f.day.split("-").map(Number), T = m => Date.UTC(y, mo - 1, dd) / 1000 + m * 60;
  if (CH) { try { CH.remove(); } catch (e) {} }
  CH = LightweightCharts.createChart(el, { layout: { background: { color: "#000" }, textColor: "#94a3b8", fontFamily: "Roboto Mono" }, grid: { vertLines: { color: "#0b1220" }, horzLines: { color: "#0b1220" } },
    rightPriceScale: { borderColor: "#1d283b" }, timeScale: { borderColor: "#1d283b", timeVisible: true, secondsVisible: false }, width: el.clientWidth, height: el.clientHeight });
  const line = (color, w = 1, style = 0) => CH.addLineSeries({ color, lineWidth: w, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  const px = line("#e5e7eb", 2);
  px.setData(r.rows.map(x => ({ time: T(x.m), value: x.spot })));
  let lo = Infinity, hi = -Infinity; for (const x of r.rows) { lo = Math.min(lo, x.spot); hi = Math.max(hi, x.spot); }
  lo *= 0.98; hi *= 1.02;   // v5.82: levels far from price (a raw King on a far strike) would squash the chart
  const rl = key => r.rails.map(x => x[key] == null || x[key] < lo || x[key] > hi ? { time: T(x.m) } : { time: T(x.m), value: x[key] });
  for (const [c, , key, dash] of M.legend) line(c, key === "K" ? 2 : 1, dash || 0).setData(rl(key));
  const mk = r.fires.map(x => ({ time: T(x.m), position: x.dir > 0 ? "belowBar" : "aboveBar", color: x.m === f.m && x.ri === f.ri ? "#facc15" : x.dir > 0 ? "#4ade80" : x.dir < 0 ? "#f87171" : "#a855f7", shape: x.m === f.m && x.ri === f.ri ? (x.dir > 0 ? "arrowUp" : "arrowDown") : "circle", text: x.m === f.m && x.ri === f.ri ? "🔔" : "" }));
  const seen = new Set(); px.setMarkers(mk.filter(x => { const k = x.time + x.text; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.time - b.time));
  CH.timeScale().fitContent();
}
addEventListener("resize", () => { if (CH) { const el = $("#chart"); if (el) CH.resize(el.clientWidth, el.clientHeight); } });

/* ---------------- events (one tap each) ---------------- */
document.addEventListener("click", e => {
  const t = e.target.closest("button,tr[data-f],tr[data-ac]"); if (!t) return; const d = t.dataset;
  if (d.mode) { if (d.mode !== S.mode) { S.mode = d.mode; $("#app").innerHTML = ""; draw.rk = null; atDraw.rk = null; try { history.replaceState(null, "", "suite.html?m=" + MID + (S.mode === "auto" ? "&mode=auto" : "")); } catch (e2) {} draw(); } return; }
  if (S.mode === "auto" && t.id !== "back" && atClick(t)) return;
  if (S.mode === "auto" && (d.tk || d.all || d.list || d.cool != null)) { AS.R = null; AS.sel = null; }
  if (t.id === "back") { location.href = "index.html"; return; }
  if (t.id === "run") { run(); return; }
  if (t.id === "arm") { arm(); return; }
  if (d.pre) { setPreset(d.pre); draw(); return; }
  if (d.p) { const [ri, k, v] = d.p.split("|"); S.rules[+ri].p[k] = isNaN(+v) ? v : +v; S.pre = null; draw(); return; }
  if (d.rm != null) { S.rules.splice(+d.rm, 1); S.pre = null; draw(); return; }
  if (d.add) { S.rules.push({ kind: d.add, p: clone(M.def[d.add]) }); S.pre = null; draw(); return; }
  if (d.cool != null) { S.cool = +d.cool; draw(); return; }
  if (d.tk) { S.scope = { t: d.tk }; draw(); return; }
  if (d.all) { S.scope = { all: true }; draw(); return; }
  if (d.list) { S.scope = { list: d.list }; draw(); return; }
  if (d.days) { S.days.clear(); draw(); return; }
  if (d.range) { S.range = d.range; draw(); return; }
  if (d.rv) { S.rv = d.rv; draw(); return; }
  if (d.day) { S.days.has(d.day) ? S.days.delete(d.day) : S.days.add(d.day); draw(); return; }
  if (d.f != null) { S.sel = +d.f; draw(); setTimeout(() => { const h = $("#dayh"); if (h && innerWidth < 860) h.scrollIntoView({ behavior: "smooth" }); }, 50); return; }
  if (d.dis) { disarm(d.dis); return; }
  if (d.rdis) { disarmReaper(d.rdis); return; }
  if (d.mod && d.mod !== MID) { location.href = "suite.html?m=" + d.mod + (S.mode === "auto" ? "&mode=auto" : ""); return; }
  if (d.tog) { toggleArm(d.tog); return; }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") location.href = "index.html"; });
boot();
