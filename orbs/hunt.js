/* 🎯 HUNT (v6.37): how node traders find a play, drawn on PHOENIX.
   Built from the Dec 27 study of three SkyLit traders' posts (Glitch, Simply, Tirth): they all trade a bounce off the
   ceiling or floor node on its 1st or 2nd touch and target the next big node; Glitch skips the middle of the two
   biggest nodes; Simply wants a steady map; Tirth watches ceilings and floors roll.
   Tested on 17 stored SPY days (Dec 2-24, 79 touch plays): the touch alone was a coin flip (24 hit, 39 stopped);
   steady map and node speed did not help; only the touched node's DNA split them: churning nodes 5 of 28 hit,
   loading / drifting 10 of 26. So HUNT shows three lanes (TOUCH, DNA, REGIME), skips a churning node, and says so.
   Always on the nearest expiry's GEX (g0), whatever map is picked above. Nothing here is a tested edge yet. */
"use strict";
const HUNT = { nr: (() => { try { return localStorage.getItem("ph_narr") !== "0"; } catch (e) { return true; } })(), on: (() => { try { return localStorage.getItem("ph_hunt") !== "0"; } catch (e) { return true; } })(),
               cache: {}, dna: {}, dnaAt: {}, dnaErr: {},
               ftight: (() => { try { return localStorage.getItem("ph_ftight") === "1"; } catch (e) { return false; } })(),
               rflt: (() => { try { return localStorage.getItem("ph_rflt") === "1"; } catch (e) { return false; } })(),
               // v6.49 switches (Jardey 12-28): strike flow on the nodes, the lane style, and how many churn letters make SKIP
               fon: (() => { try { return localStorage.getItem("ph_flow") !== "0"; } catch (e) { return true; } })(),
               lanes: (() => { try { return localStorage.getItem("ph_lanes") || "none"; } catch (e) { return "none"; } })(),
               churn: (() => { try { return +(localStorage.getItem("ph_churn") || 3); } catch (e) { return 3; } })(),
               // v6.74 clean chart (Jardey 12-29: "I no longer want the chart screen to display entry and exits"): off unless turned back on in MORE
               marks: (() => { try { return localStorage.getItem("ph_marks") === "1"; } catch (e) { return false; } })(),
               flow: {}, flowAsk: {}, vix: {}, vixAsk: {}, vxOpen: false, pick: null };   // v6.48 Rolls: With the regime   // v6.47 Floor Rolls: Tight
const HU = { touch: 0.35, rearm: 0.8, edge: 0.75, near: 10, roll: 20, minK: 0.25, popMin: 400 };   // $ / minutes; popMin in $0.1M
const HU_TEST = "On 17 days, bounces off churning nodes hit 5 of 28";

function huIdx(P) { const d = P.d; return Math.min(S.rp && S.cur != null ? S.cur : d.T.length - 1, d.T.length - 1); }
const huMin = (d, i) => { const x = new Date(d.T[i] * 1000); return x.getUTCHours() * 60 + x.getUTCMinutes(); };

// every minute of the day: King, ceiling, floor, middle, regime, touches and the touch plays (outcome known only once
// price got there, so a replay never shows what came later)
function huSeries(d) {
  const key = d.sym + d.date, hit = HUNT.cache[key];   // one per ticker and day; rebuilt when the live day grows
  if (hit && hit.n === d.T.length && hit.d === d) return hit.v;
  const M = d.g0, n = d.T.length, out = [], taps = {}, plays = [];
  for (let i = 0; i < n; i++) {
    const row = M[i] || [], px = d.P[i];
    let K = -1, C = -1, F = -1, net = 0;
    for (let j = 0; j < row.length; j++) {
      const a = Math.abs(row[j] || 0); net += row[j] || 0; if (!a) continue;
      if (K < 0 || a > Math.abs(row[K])) K = j;
      if (Math.abs(d.k[j] - px) > HU.near) continue;
      if (d.k[j] > px + 0.15 && (C < 0 || a > Math.abs(row[C]))) C = j;
      if (d.k[j] < px - 0.15 && (F < 0 || a > Math.abs(row[F]))) F = j;
    }
    const near = row.map((v, j) => [Math.abs(v || 0), j]).filter(x => x[0] && Math.abs(d.k[x[1]] - px) <= HU.near).sort((a, b) => b[0] - a[0]);
    let eq = null;
    if (near.length > 1) { const a = d.k[near[0][1]], b = d.k[near[1][1]]; if (Math.min(a, b) < px && px < Math.max(a, b) && Math.abs(a - b) >= 4) eq = (a + b) / 2; }
    let j0 = i; while (j0 > 0 && d.T[i] - d.T[j0 - 1] <= HU.roll * 60) j0--;
    const was = out[j0] || {};
    const rc = C < 0 || was.C == null || was.C < 0 ? 0 : Math.sign(d.k[C] - d.k[was.C]), rf = F < 0 || was.F == null || was.F < 0 ? 0 : Math.sign(d.k[F] - d.k[was.F]);
    const e = { C, F, K, eq, net, rc, rf, tc: 0, tf: 0 };
    for (const j of new Set([C, F, K].filter(x => x >= 0))) {
      const t = taps[j] || (taps[j] = { n: 0, armed: true }), dist = Math.abs(px - d.k[j]);
      if (dist <= HU.touch && t.armed) {
        t.n++; t.armed = false;
        const side = j === C ? -1 : j === F ? 1 : 0, big = Math.abs(row[j]) >= HU.minK * Math.abs(row[K]) || j === K;
        if (side && t.n <= 2 && big && huMin(d, i) <= 930) {
          const tg = huNext(d.k, row, d.k[j], side), stop = d.k[j] - side;
          plays.push({ i, side, k: d.k[j], tap: t.n, entry: px, stop, tgt: tg != null ? tg : d.k[j] + 2 * side, res: null, x: null });
        }
      } else if (dist >= HU.rearm) t.armed = true;
    }
    if (C >= 0) e.tc = taps[C]?.n || 0;
    if (F >= 0) e.tf = taps[F]?.n || 0;
    out.push(e);
  }
  for (const p of plays) for (let q = p.i + 1; q < n; q++) {
    const px = d.P[q];
    if (p.side < 0 ? px >= p.stop : px <= p.stop) { p.res = "STOP"; p.x = q; break; }
    if (p.side < 0 ? px <= p.tgt : px >= p.tgt) { p.res = "TARGET"; p.x = q; break; }
  }
  const v = { ev: out, plays }; HUNT.cache[key] = { n, d, v }; return v;
}
// the biggest node 1.5 to 10 points past k in the bounce direction
function huNext(ks, row, k, dir) {
  let best = null, bv = 0;
  ks.forEach((x, j) => { const ok = dir > 0 ? x >= k + 1.5 && x <= k + 10 : x <= k - 1.5 && x >= k - 10; if (ok && Math.abs(row[j] || 0) > bv) { bv = Math.abs(row[j]); best = x; } });
  return best;
}

// ---- simple DNA: the GHOST file's session letters (all expiries), last 5 sessions before today ----
const HU_DOT = c => c === "O" ? "#4ade80" : c === "F" ? "#fbbf24" : c === "S" ? "#f87171" : c === "-" ? "#1e293b" : "#64748b";
const HU_ON = () => document.body.classList.contains("dna");   // v6.38: HUNT runs only in the 🧬 PHOENIX DNA tab; PHOENIX itself is as it was before v6.37
const HU_SYM = { LOADING: "⇡", DRIFTING: "≈", CHURNING: "⟳", FADING: "⇣" };
const HU_WORD = { LOADING: ["▲ LOADING", "#4ade80"], DRIFTING: ["≈ STEADY", "#94a3b8"], CHURNING: ["⟳ CHURNING", "#fbbf24"], FADING: ["▼ FADING", "#f87171"] };
// v6.44 plain verdicts (Jardey 12-28): what to do with a node, not its DNA name. From the 17-day lane test (small samples):
// bounces off loading nodes held 10 of 26, off churning nodes 5 of 28, off fading nodes 9 of 25.
const HU_ICON = { LOADING: "✓", DRIFTING: "•", CHURNING: "✗", FADING: "−" };   // v6.76 chart icons
const HU_VERD = { LOADING: ["✓ HOLDS", "bounce holds"], DRIFTING: ["· OK", "bounce OK"], CHURNING: ["✗ SKIP", "skip it"], FADING: ["⚠ WEAK", "may break"] };
const HU_COL = { LOADING: "#4ade80", DRIFTING: "#94a3b8", CHURNING: "#fbbf24", FADING: "#f87171" };
const HU_SAYS = { O: "new contracts opened", F: "traded more than its OI", S: "shrank", P: "price came closer", T: "time to expiry", V: "IV moved it", M: "price, IV or time", "=": "flat", "-": "no reading" };
function huState(L) {
  if (!L) return null;
  if (L.slice(-1) === "S" || (L.match(/S/g) || []).length >= 3) return "FADING";
  if ((L.match(/F/g) || []).length >= (HUNT.churn || 3)) return "CHURNING";   // v6.49: 3 churn letters by default (2 before)
  if ((L.match(/O/g) || []).length >= 2) return "LOADING";
  return "DRIFTING";
}
async function huLoadDna(sym) {
  if (HUNT.dnaAt[sym] && Date.now() - HUNT.dnaAt[sym] < 300000) return;
  HUNT.dnaAt[sym] = Date.now();
  try {
    const id = (localStorage.getItem("gexvex_gist_id") || "").trim(); if (!id) { HUNT.dnaErr[sym] = "no Gist set in the app"; return; }
    let owner = localStorage.getItem(`gexvex_gist_owner_${id}`);
    if (!owner) { const r = await fetch(`https://api.github.com/gists/${id}`, { cache: "no-store" }); owner = r.ok ? (await r.json()).owner?.login : null;
      if (!owner) { HUNT.dnaErr[sym] = "couldn't find the Gist"; return; } localStorage.setItem(`gexvex_gist_owner_${id}`, owner); }
    const r = await fetch(`https://gist.githubusercontent.com/${owner}/${id}/raw/gexvex_ghost_${sym}.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) { HUNT.dnaErr[sym] = r.status === 404 ? `no GHOST file for ${sym}` : `GHOST file error ${r.status}`; return; }
    const j = await r.json(), b = j.block || {};
    const m = {}; (b.k || []).forEach((k, i) => { if (b.dna?.[i]) m[+k] = b.dna[i]; });
    HUNT.dna[sym] = { date: j.date || "", m }; HUNT.dnaErr[sym] = "";
  } catch (e) { HUNT.dnaErr[sym] = "GHOST file unreachable"; }
  PANES.forEach(P => P.sym === sym && P.d && huntCard(P));
}
// v6.41: any session's DNA from the server (/api/ghost/dna, built from every saved GHOST day), so past days have it too
HUNT.day = {}; HUNT.dayAsk = {};
async function huLoadDay(sym, day) {
  const key = sym + "|" + day; if (HUNT.dayAsk[key] || typeof SRV !== "function" || !SRV()) return; HUNT.dayAsk[key] = 1;
  try { const r = await fetch(api("/api/ghost/dna", `&symbol=${encodeURIComponent(sym)}&date=${day}`), { cache: "no-store" });
    const j = r.ok ? await r.json() : null, b = j?.block || {}, m = {}; (b.k || []).forEach((k, i) => { if (b.dna?.[i]) m[+k] = b.dna[i]; });
    if (Object.keys(m).length) HUNT.day[key] = { date: day, m };
  } catch (e) { HUNT.dayAsk[key] = 0; return; }
  PANES.forEach(P => { if (P.sym === sym && P.d) { huntCard(P); P.prim.req && P.prim.req(); } });
}
// ---- v6.49 🌊 strike flow (bot /api/strike_flow, logged from 12-21): $25K+ 0-2 DTE prints per minute and strike ----
const HU_FLOW_FROM = "2026-12-21";
async function huLoadFlow(sym, day) {
  const key = sym + "|" + day, live = day === todayET(), at = HUNT.flowAsk[key];
  if (!HUNT.fon || day < HU_FLOW_FROM || typeof SRV !== "function" || !SRV()) return;
  if (at && (!live || Date.now() - at < 120000)) return; HUNT.flowAsk[key] = Date.now();
  try { const r = await fetch(api("/api/strike_flow", `&symbol=${encodeURIComponent(sym)}&date=${day}`), { cache: "no-store" });
    if (!r.ok) { HUNT.flowAsk[key] = 0; return; }
    const j = await r.json(), by = {}; for (const [m, k, b, br] of j.rows || []) (by[+k] = by[+k] || []).push([m, b, br]);
    HUNT.flow[key] = { by, n: (j.rows || []).length, first: j.first };   // v6.71 first = this ticker's first logged day
  } catch (e) { HUNT.flowAsk[key] = 0; return; }
  NR.cache = {}; PANES.forEach(P => { if (P.sym === sym && P.d) { huntCard(P); P.prim.req && P.prim.req(); } });
}
// v6.71 (Jardey 12-28: "Netflow isn't working on other tickers"): the bot logged SPY and QQQ only; it logs every bot ticker
// from 12-29. Short words when this ticker has no flow log for the day (null = it has one, or the server hasn't said yet).
const huMD = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
function huNoLog(sym, day, first) {
  if (day < HU_FLOW_FROM) return "none before 12/21";
  if (first === undefined) { const F = HUNT.flow[sym + "|" + day]; first = F ? F.first : undefined; }
  if (first === undefined) return null;   // an older bot sends no first
  if (first && day >= first) return null;
  return first ? `none before ${huMD(first)}` : day === todayET() ? "no trades logged yet" : `${sym} not logged that day`;
}
// [bull $K, bear $K] at strike k from the open up to minute-of-day mt; null when flow is off or not saved for the day
function huFlowAt(sym, k, mt) {
  if (!HUNT.fon) return null; const F = HUNT.flow[sym + "|" + S.day]; if (!F) return null;
  let b = 0, r = 0; for (const [m, x, y] of F.by[k] || []) { if (m > mt) break; b += x; r += y; } return [b, r];
}
const huMeter = f => f && f[0] + f[1] > 0 ? Math.round(100 * (f[0] - f[1]) / (f[0] + f[1])) : null;
const huLean = m => m == null ? null : m > 15 ? ["BULL", "▲", "#4ade80"] : m < -15 ? ["BEAR", "▼", "#f87171"] : ["FLAT", "•", "#cbd5e1"];
function huFlowTag(sym, k, mt) {
  if (!HUNT.fon) return "";
  { const no = huNoLog(sym, S.day); if (no) return `<small class="hu-fl hu-fn">🌊 ${no}</small>`; }
  if (!HUNT.flow[sym + "|" + S.day]) return `<small class="hu-fl hu-fn">🌊 ${SRV && SRV() ? "loading flow" : "flow needs the server"}</small>`;
  const m = huMeter(huFlowAt(sym, k, mt)), L = huLean(m);
  return L ? `<small class="hu-fl" style="color:${L[2]}">🌊 ${L[1]} ${L[0]} ${m > 0 ? "+" : ""}${m}</small>` : `<small class="hu-fl hu-fn">🌊 no $25K+ prints yet</small>`;
}
// letters known at the open of S.day: GHOST's last letter is "today so far" when its file is from that day
function huDna(sym, k) {
  const X = HUNT.day[sym + "|" + S.day];
  if (X) { const s = X.m[k]; if (!s) return null; const L = s.slice(0, -1).slice(-5); return L.length >= 3 ? { L, st: huState(L) } : null; }
  const D = HUNT.dna[sym]; if (!D || !D.m[k] || !S.day) return null;
  // the file's letters end on its own date ("today so far"); for an earlier day, drop one letter per session from that day to the file's date
  let drop = 1;
  if (D.date && S.day < D.date) { const ds = [...new Set([...daysOf(sym), D.date])].sort(); drop = ds.filter(x => x >= S.day && x <= D.date).length; }
  else if (D.date && S.day > D.date) drop = 0;
  const s = D.m[k], L = s.slice(0, Math.max(0, s.length - drop)).slice(-5);
  return L.length >= 3 ? { L, st: huState(L) } : null;
}

// ---- the play right now ----
const mat0 = (d, i) => d.g0[i] || [];
// v6.44 steadier play: the card follows the day's touch plays, not the minute-by-minute distance to an edge.
// A play opens on a 1st or 2nd touch of a ceiling or floor (not churning), stays up until its stop or target (45 min at
// most), shows its result for 10 min, and in between the card watches the ceiling and floor that held 5 minutes.
const HU_HOLD = 45, HU_SHOW = 10, HU_EDGE_HOLD = 5;
function huSteady(d) {   // per-minute steady ceiling / floor (a new one must hold 5 minutes)
  const H = huSeries(d); if (H.st) return H.st;
  const ev = H.ev, n = ev.length, st = []; let C = ev[0].C, F = ev[0].F, mid = 0;
  for (let i = 0; i < n; i++) {
    const e = ev[i];
    if (e.C !== C && ev.slice(Math.max(0, i - HU_EDGE_HOLD + 1), i + 1).every(x => x.C === e.C)) C = e.C;
    const fh = HUNT.ftight ? 10 : HU_EDGE_HOLD, fstep = HUNT.ftight ? 2 : 0;   // v6.47 Tight: a new floor holds 10 min and moves 2+ strikes
    if (e.F !== F && ev.slice(Math.max(0, i - fh + 1), i + 1).every(x => x.F === e.F) && (F < 0 || e.F < 0 || Math.abs(d.k[e.F] - d.k[F]) >= fstep)) F = e.F;
    const inMid = e.eq != null && Math.abs(d.P[i] - e.eq) < HU.edge; mid = inMid ? mid + 1 : 0;
    st.push({ C, F, mid: mid >= 3 ? e.eq : null });
  }
  return (H.st = st);
}
function huTicket2(P, i) {
  const d = P.d, H = huSeries(d), px = d.P[i], k = j => j >= 0 ? d.k[j] : null;
  const ok = p => p.i <= i && p.tap <= 2 && !(huDna(P.sym, p.k)?.st === "CHURNING");
  const plays = H.plays.filter(ok), p = plays[plays.length - 1];
  if (p) {
    const end = p.res ? p.x : null, age = i - p.i;
    if ((end == null || end > i) && age <= HU_HOLD) {
      const N = huDna(P.sym, p.k), up = p.side < 0;
      return { head: `${up ? "SHORT ▼" : "LONG ▲"} off ${fmtK(p.k)} · touch ${p.tap}`, tone: up ? "#fb923c" : "#22c55e", dir: p.side, node: p.k, stop: p.stop, tgt: p.tgt,
               l1: `In since ${hm(d.T[p.i])} at ${p.entry.toFixed(2)}. Stop ${fmtK(p.stop)} · target ${fmtK(p.tgt)}, the next big node ${up ? "below" : "above"}${N ? ` · node ${HU_VERD[N.st][0]}` : ""}.` };
    }
    const doneAt = end != null && end <= i ? end : p.i + HU_HOLD;
    if (i - doneAt <= HU_SHOW) {
      const res = end != null && end <= i ? p.res : "TIME", g = res === "TARGET" ? p.tgt - p.entry : res === "STOP" ? p.stop - p.entry : px - p.entry;
      return { head: res === "TARGET" ? `✓ TARGET ${fmtK(p.tgt)} hit` : res === "STOP" ? `× STOPPED at ${fmtK(p.stop)}` : `⌛ ${fmtK(p.k)} play timed out`, tone: res === "TARGET" ? "#22c55e" : res === "STOP" ? "#fb923c" : "#94a3b8", dir: 0, node: p.k,
               l1: `${(g * p.side >= 0 ? "+" : "−")}${Math.abs(g).toFixed(2)} from the ${p.entry.toFixed(2)} entry at ${hm(d.T[p.i])}. Watching for the next touch.` };
    }
  }
  const s = huSteady(d)[i];
  if (s.mid != null) return { head: "WAIT · in the middle", tone: "#facc15", dir: 0, node: s.mid, l1: `Price is halfway between the two biggest nodes (${fmtK(s.mid)}). Nothing to trade until it reaches one.` };
  const dc = s.C >= 0 ? k(s.C) - px : null, df = s.F >= 0 ? px - k(s.F) : null;
  return { head: `WATCH · ${s.C >= 0 ? `▲${fmtK(k(s.C))}` : "no ceiling"} · ${s.F >= 0 ? `▼${fmtK(k(s.F))}` : "no floor"}`, tone: "#facc15", dir: 0, node: (s.C + 1) * 1000 + s.F,
           l1: `A 1st or 2nd touch of either opens a play. Ceiling ${dc != null ? dc.toFixed(2) + " up" : "none near"} · floor ${df != null ? df.toFixed(2) + " down" : "none near"}.` };
}


// ---- on the chart: three lanes along the bottom, the play's lines, and the day's touch plays ----
// v6.49 one strip: where price is at minute j, in words and a colour (edge verdicts, the middle, or between)
function huWhere(P, j) {
  const d = P.d, e = huSeries(d).ev[j], px = d.P[j];
  if (e.eq != null && Math.abs(px - e.eq) < HU.edge) return { col: "#a16207", txt: "MIDDLE · no trade" };
  const dc = e.C >= 0 ? d.k[e.C] - px : 99, df = e.F >= 0 ? px - d.k[e.F] : 99;
  if (Math.min(dc, df) > HU.edge) return { col: "#1e293b", txt: "between the edges" };
  const up = dc <= df, k = d.k[up ? e.C : e.F], N = huDna(P.sym, k), tn = up ? e.tc : e.tf;
  return { col: N ? HU_COL[N.st] : "#22c55e", txt: `AT ${up ? "CEILING" : "FLOOR"} ${fmtK(k)}${N ? ` · ${HU_VERD[N.st][0]}` : ""}${tn ? ` · touch ${tn}` : ""}` };
}
function huStripRead(P, mode) {
  let el = P.el.querySelector(".hu-rd");
  if (mode !== "strip") { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "hu-rd"; P.el.querySelector(".hu-ln").after(el); }
  const i = huIdx(P), j = HUNT.pick != null && HUNT.pick <= i ? HUNT.pick : i, w = huWhere(P, j);
  el.innerHTML = `<i>${hm(P.d.T[j])}</i><b style="background:${w.col};color:${w.col === "#1e293b" ? "#e2e8f0" : "#000"}">${w.txt}</b><i>${HUNT.pick != null ? "tapped · tap again for now" : "now · tap the strip to read any moment"}</i>`;
}
window.huStripTap = (P, ev) => {
  const r = ev.currentTarget.getBoundingClientRect(), x = ev.clientX - r.left; let best = null, bd = 1e9;
  for (const [bx, j] of P.stripX || []) { const dd = Math.abs(bx - x); if (dd < bd) { bd = dd; best = j; } }
  HUNT.pick = HUNT.pick != null && best === HUNT.pick ? null : best; huStripRead(P, "strip");
};

// v6.50 💰 net flow + VIX crush badges (Jardey 12-28: "Spy NetFlow badge underneath Gamma regime badge"; a VIX crush
// meter from the heat-map gamma, the day's VIX range and how much of VIX's ATR is left). Net flow = the day's 0-2 DTE
// $25K+ prints (calls bought + puts sold minus the opposite) summed over every strike, from the open to the minute on
// screen: the same flow the 🌊 tags use (saved from Dec 21). VIX = bot /api/vix_map: VIX price, King, total gamma and
// flip per bot cycle, plus VIX's 14-day ATR from the bot's VIX price log. CRUSH SIDE = VIX King at or below VIX price.
// Tested on 4 stored days only (Dec 21-24): crush side all 4, VIX closed below its open all 4, a falling-VIX week.
async function huLoadVix(day) {
  const live = day === todayET(), at = HUNT.vixAsk[day];
  if (typeof SRV !== "function" || !SRV()) return;
  if (at && (!live || Date.now() - at < 120000)) return; HUNT.vixAsk[day] = Date.now();
  try { const r = await fetch(api("/api/vix_map", `&date=${day}`), { cache: "no-store" });
    if (!r.ok) { HUNT.vixAsk[day] = 0; return; }
    const j = await r.json(), old = HUNT.vix[day];
    HUNT.vix[day] = { rows: j.rows || [], atr: j.atr, days: j.days, pc: j.prev_close, seed: old ? old.seed : null };
  } catch (e) { HUNT.vixAsk[day] = 0; return; }
  PANES.forEach(P => P.d && P.prim.req && P.prim.req());
  huVixSeed(day);
}
// v6.65 the VIX plan's chart read needs VIX prices from before the open to warm up its 30m averages: the last
// trading day the bot saved, found by stepping back over weekends and holidays (4 tries at most), loaded once.
async function huVixSeed(day) {
  const V = HUNT.vix[day]; if (!V || V.seed || V.seedAsk) return; V.seedAsk = 1;
  let d = new Date(day + "T12:00:00Z");
  for (let n = 0; n < 6; n++) {
    d = new Date(d.getTime() - 86400000); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) { n--; continue; }
    const k = d.toISOString().slice(0, 10);
    try { const r = await fetch(api("/api/vix_map", `&date=${k}`), { cache: "no-store" }); if (!r.ok) break;
      const rows = ((await r.json()).rows || []).filter(x => x && x[0] >= 570 && x[0] <= 960 && x[1] != null);
      if (rows.length) { V.seed = rows.map(x => [x[0], x[1]]); PANES.forEach(P => P.d && P.prim.req && P.prim.req()); return; }
    } catch (e) { break; }
    if (n >= 3) break;
  }
  V.seed = [];
}
function huNetAt(sym, mt) {
  const F = HUNT.fon ? HUNT.flow[sym + "|" + S.day] : null; if (!F) return null;
  let n = 0, any = false; for (const k in F.by) for (const [m, b, r] of F.by[k]) { if (m > mt) break; n += b - r; any = true; }
  return any ? n : 0;
}
function huVixAt(mt) {
  const V = HUNT.vix[S.day]; if (!V || !V.rows.length) return null;
  let r = null, hi = -1e9, lo = 1e9;
  for (const x of V.rows) { if (x[0] > mt) break; if (x[0] < 570) continue; r = x; hi = Math.max(hi, x[1]); lo = Math.min(lo, x[1]); }
  if (!r) return null;
  const [m, spot, king, tot, flip, lad] = r, a = V.atr, crush = king <= spot;
  return { m, spot, king, tot, flip, lad, hi, lo, atr: a, days: V.days, crush, used: a ? (hi - lo) / a : null,
    left: a ? Math.max(0, a - (hi - lo)) : null, down: a ? hi - a : null, up: a ? lo + a : null };
}
// v6.65 VIX plan (Jardey 12-28: "intuitive enough to read the chart and the heat maps and come up with a plan"; picked A,
// plan first). CHART = VIX's 10m and 30m 5/12 EMAs (the GexVex+Clouds table's 5-12 columns) on the VIX prices the bot
// saves each cycle, warmed up on the last saved day; MAP = where the VIX King sits; ROOM = VIX ATR left; 💰 = SPY net flow.
// Backtest Oct 14-Dec 28 (TradingView VIX + SPY, 10m bars): the first time each day VIX's 10m and 30m both turned up while
// VIX was over its open, SPY was lower an hour later on 17 of 24 days. Falling VIX was a coin flip (SPY higher 19 of 36).
function huVixEma(xs, n) { const a = 2 / (n + 1); let e = null; for (const x of xs) e = e == null ? x : e + a * (x - e); return e; }
function huVixTrend(pts, size) {   // pts = [[minute, price], ...] in time order, days kept apart by a 1440 offset
  const c = []; let b = null;
  for (const [m, px] of pts) { const k = Math.floor(m / size); if (k !== b) { c.push(px); b = k; } else c[c.length - 1] = px; }
  if (c.length < 12) return 0;
  const f = huVixEma(c, 5), s = huVixEma(c, 12); return f < s ? -1 : f > s ? 1 : 0;
}
// v7.10 the VIX chip says what the VIX plan and the BOT note say (Jardey 12-31: "Vix price is wrong"; at the 12-30 close
// the chip read CRUSH▼ while the BOT note said "rising, protect longs"). The chip used to show the map side only (King at or
// below VIX = crush side); now it shows the plan's read: RISING▲ (10m and 30m up, over the open), CRUSH▼ (falling, under the
// open, on the crush side) or NO LEAN. The map side stays in the card's title and its MAP chip.
function huVixWord(v) {
  const p = huVixPlan(v, null);
  return p.c === "r" ? `<b class="ex">RISING▲</b>` : p.c === "g" ? `<b class="cr">CRUSH▼</b>` : `<b class="nl">NO LEAN</b>`;
}
function huVixPlan(v, net) {
  const V = HUNT.vix[S.day], pts = [];
  for (const x of (V && V.seed) || []) pts.push([x[0] - 1440, x[1]]);
  let open = null;
  for (const x of (V && V.rows) || []) { if (x[0] > v.m) break; if (x[1] == null) continue; if (x[0] >= 570 && open == null) open = x[1]; if (x[0] >= 420) pts.push([x[0], x[1]]); }
  const t10 = huVixTrend(pts, 10), t30 = huVixTrend(pts, 30), over = open != null && v.spot >= open;
  const L = (v.lad || []).filter(r => r && r[1] != null), mx = Math.max(1, ...L.map(r => Math.abs(r[1])));
  const big = L.filter(r => Math.abs(r[1]) >= 0.02 * mx);
  const above = [...L].filter(r => r[0] > v.spot).sort((a, b) => a[0] - b[0])[0];
  const onK = Math.abs(v.spot - v.king) <= 0.15, f = x => fmtK(x);
  const P = { t10, t30, open, over, tags: {}, lines: [] };
  const rise = t10 > 0 && t30 > 0 && over, fall = t10 < 0 && t30 < 0 && !over;
  if (rise) {
    P.c = "r"; P.h = "SPY: PROTECT LONGS · SHORT ▼ SCALP OK";
    const up = big.filter(r => r[0] > v.spot).sort((a, b) => a[0] - b[0]).slice(0, 2);
    P.lines.push(`VIX is rising on the 10m and 30m, over its open${up.length ? `, toward ${up.map(r => `<b class="ex">${f(r[0])}</b>`).join(" then ")}` : ""}.`);
    if (open != null) P.lines.push(`Rethink if VIX drops back under its open <b class="cr">${(+open).toFixed(2)}</b>.`);
    up.forEach((r, i) => P.tags[r[0]] = i ? "then" : "next up");
  } else if (fall && v.crush) {
    P.c = "g"; P.h = "SPY: DON'T SHORT · LONGS OK";
    const tg = (v.king < v.spot - 0.15 ? [v.king] : []).concat(big.filter(r => r[0] < Math.min(v.king, v.spot - 0.15)).map(r => r[0]).sort((a, b) => b - a)).slice(0, 2);
    P.lines.push(onK ? `VIX is falling and sitting on its King <b class="k">${f(v.king)}</b>${tg.length ? `; under it ${f(tg[0])}` : ""}.`
      : `VIX is falling${tg.length ? ` toward ${v.king === tg[0] ? "its King " : ""}<b class="k">${f(tg[0])}</b>${tg[1] != null ? `, then ${f(tg[1])}` : ""}` : ""}.`);
    if (above) { P.lines.push(`Rethink if VIX gets back over <b class="ex">${f(above[0])}</b>.`); P.tags[above[0]] = "rethink above"; }
    tg.forEach((k, i) => P.tags[k] = i ? "then" : "target");
  } else {
    P.c = "a";
    const why = !t10 || !t30 ? "the chart read needs more VIX prices saved today"
      : fall ? `VIX is falling but its King ${f(v.king)} is above it, so the map pulls it back up`
      : t10 > 0 && t30 > 0 ? "VIX is rising but still under its open"
      : t10 < 0 && t30 < 0 ? "VIX is falling but still over its open"
      : `the 10m and 30m disagree (10m ${t10 < 0 ? "▼" : "▲"}, 30m ${t30 < 0 ? "▼" : "▲"})`;
    P.h = onK ? `SPY: WAIT · VIX STUCK AT ${f(v.king)}` : "SPY: WAIT · NO VIX LEAN";
    P.lines.push(onK ? `VIX is sitting on its King ${f(v.king)}, and ${why}.` : `No plan yet: ${why}.`);
    if (above) P.tags[above[0]] = "over: VIX up";
    P.tags[v.king] = "King";
  }
  if (v.used != null && v.used >= 0.9) P.lines.push(`VIX has already moved ${Math.round(100 * v.used)}% of a normal day, so expect a pause.`);
  P.flow = net == null ? null : P.c === "g" ? (net > 0 ? "flow agrees" : net < 0 ? "flow disagrees" : "flow even")
    : P.c === "r" ? (net < 0 ? "flow agrees" : net > 0 ? "flow disagrees" : "flow even") : net > 0 ? "calls lead" : net < 0 ? "puts lead" : "even";
  return P;
}
const huM = v => { const a = Math.abs(v), sg = v < 0 ? "−" : "+"; return a >= 1000 ? `${sg}$${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}M` : `${sg}$${Math.round(a)}K`; };
// v6.54 VIX heat map ladder in the VIX card (Jardey 12-28 picked A): each strike's gamma as a sideways bar from a
// middle line (blue −γ left, purple +γ right), the King boxed in gold, VIX's price as a dashed line between strikes.
// lad = [[strike, gex], ...] high to low from bot /api/vix_map (kept each cycle from Dec 28; earlier days only where
// the bot still had the full maps). More than 13 strikes: the 12 nearest VIX, plus the King if it's further out.
function huVixLad(v, tags) {
  tags = tags || {};
  let L = (v.lad || []).filter(r => r && r[1] != null);
  if (!L.length) return `<div class="vl0">No VIX ladder saved for this moment</div>`;
  if (L.length > 13) { const nr = [...L].sort((a, b) => Math.abs(a[0] - v.spot) - Math.abs(b[0] - v.spot)).slice(0, 12);
    if (!nr.some(r => r[0] === v.king)) nr.push(...L.filter(r => r[0] === v.king)); L = nr.sort((a, b) => b[0] - a[0]); }
  const mx = Math.max(...L.map(r => Math.abs(r[1]))) || 1, kM = x => { const a = Math.abs(x), sg = x < 0 ? "−" : "+";
    return sg + (a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : a >= 1e3 ? Math.round(a / 1e3) + "K" : Math.round(a)); };
  let h = "", px = false;
  L.forEach((r, i) => {
    if (!px && r[0] <= v.spot && (i === 0 || L[i - 1][0] > v.spot)) { h += `<div class="vlp"><span>VIX ${(+v.spot).toFixed(2)}</span></div>`; px = true; }
    const n = r[1] < 0, w = Math.max(0.8, 46 * Math.abs(r[1]) / mx).toFixed(1), kg = r[0] === v.king;
    h += `<div class="vlr${kg ? " kg" : ""}"><em>${kg ? "👑" : ""}${fmtK(r[0])}</em><div class="vlt"><i class="ax"></i><i class="b ${n ? "n" : "p"}" style="width:${w}%;${n ? "right" : "left"}:50%"></i></div><u class="${n ? "n" : "p"}">${kM(r[1])}</u>${tags[r[0]] ? `<s>${tags[r[0]]}</s>` : "<s></s>"}</div>`;
  });
  if (!px) h += `<div class="vlp"><span>VIX ${(+v.spot).toFixed(2)}</span></div>`;
  return `<div class="vls">VIX heat map at ${hm2(v.m)}</div><div class="vlad tg">${h}</div>`
    + `<div class="vlk"><i class="sw n"></i>−γ <i class="sw p"></i>+γ <b class="k">👑 King</b> decides crush</div>`;
}
const hm2 = m => m == null ? "—" : `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
window.huVxTog = () => { HUNT.vxOpen = !HUNT.vxOpen; PANES.forEach(P => P.d && P.prim.req && P.prim.req()); };
function huVxCard(P, v, mt, docked) {   // v6.66 the VIX card on its own, so PHX DNA's 🌡 VIX pane can show it too (docked: no ✕, no tap to close)
  const f2 = x => x == null ? "—" : (+x).toFixed(2);
    const fl = HUNT.fon && S.day >= HU_FLOW_FROM, n = fl ? huNetAt(P.sym, mt) : null, pl = huVixPlan(v, n);
    const ar = t => t < 0 ? "▼" : t > 0 ? "▲" : "–", tr = pl.t10 && pl.t30 ? (pl.t10 < 0 && pl.t30 < 0 ? ["cr", "▼ falling"] : pl.t10 > 0 && pl.t30 > 0 ? ["ex", "▲ rising"] : ["k", "mixed"]) : ["", "warming up"];
    const chip = (i, b, c, sm) => `<span><i>${i}</i><b class="${c}">${b}</b><small>${sm}</small></span>`;
    return `<div class="hb vxs"${docked ? "" : ` onclick="huVxTog()"`}><div class="vt"><b>VIX ${f2(v.spot)} · ${v.crush ? "CRUSH SIDE ▼" : "NOT CRUSH ▲"}</b>${docked ? "" : "<span>✕</span>"}</div>`
      + `<div class="vpl ${pl.c}"><div class="vph">${pl.h}</div>${pl.lines.map(x => `<div>${x}</div>`).join("")}</div>`
      + `<div class="vch">` + chip("CHART", tr[1], tr[0], `10m ${ar(pl.t10)} 30m ${ar(pl.t30)}${pl.open != null ? ` · open ${f2(pl.open)}` : ""}`)
      + chip("MAP", `👑 ${fmtK(v.king)} ${v.crush ? "below" : "above"}`, "k", v.crush ? "dealers lean it down" : "room for VIX to rise")
      + (v.atr ? chip("ROOM", v.used >= 1 ? "past 1 ATR" : `${Math.round(100 * (1 - v.used))}% left`, v.used >= 0.9 ? "ex" : "", `ATR ${f2(v.atr)}, ${Math.round(100 * v.used)}% used`) : chip("ROOM", "—", "", "no VIX ATR yet"))
      + (fl ? chip(`💰 ${P.sym}`, n == null ? "—" : huM(n), n > 0 ? "cr" : n < 0 ? "ex" : "", pl.flow || "net flow") : "") + `</div>`
      + vxaHtml(v)
      + huVixLad(v, pl.tags)
      + `<div class="vsu"><b>How sure?</b> When VIX turned up on the 10m and 30m while over its open, SPY was lower an hour later on <b>17 of 24</b> days (Oct 14 to Dec 28). A falling VIX was a coin flip (SPY higher 19 of 36). The heat-map levels only have stored days from Dec 21.</div>`
      + `<div class="mu">VIX here is the CBOE VIX index (Massive sends it 15 minutes late; the bot moves it on by its options' moves). Days before Dec 31 were saved at the options' price, which ran up to about a point over the index.</div>`
      + `<details class="vdt" onclick="event.stopPropagation()"${HUNT.vxDet ? " open" : ""} ontoggle="HUNT.vxDet=this.open"><summary>Details: today's range, ATR, crush and spike room, flip</summary>`
      + `<div><span>VIX King</span><b class="k">${fmtK(v.king)}</b> ${v.crush ? "at or below VIX: dealers lean it lower" : "above VIX: room for VIX to rise, SPY down risk"}</div>`
      + `<div><span>VIX gamma</span>${v.tot < 0 ? "−γ" : "+γ"}${v.flip != null ? ` · flip ${fmtK(v.flip)}` : " · no flip near price"}</div>`
      + `<div><span>Today</span>high ${f2(v.hi)} · low ${f2(v.lo)} · range ${f2(v.hi - v.lo)}</div>`
      + (v.atr ? `<div><span>VIX ATR</span>${f2(v.atr)} (${v.days} days) · <b>${Math.round(100 * v.used)}% used</b> · ${v.used >= 1 ? "already past 1 ATR, stretched" : f2(v.left) + " left"}</div>`
        + `<div><span>Crush room</span>down to <b class="cr">${f2(v.down)}</b> (high − 1 ATR)</div><div><span>Spike room</span>up to <b class="ex">${f2(v.up)}</b> (low + 1 ATR)</div>` : "")
      + (fl ? `<div><span>💰 ${P.sym} net</span>${n == null ? "—" : `<b class="${n > 0 ? "cr" : n < 0 ? "ex" : ""}">${huM(n)}</b> ${n > 0 ? "calls lead" : n < 0 ? "puts lead" : "even"} (0-2 DTE $25K+ prints since the open)`}</div>` : "")
      + `<div class="mu">Crush side means the VIX King sits at or below VIX's price. Only 4 days (Dec 21-24) were stored to test it: it said crush all 4 days and VIX closed below its open each time, in a falling-VIX week. Treat it as a guide.</div></details></div>`;
}
// v7.11 🔔 VIX price alerts in the 🌡 VIX pane (Jardey 12-31: "I need vix price alerts in the vix panel"). Same path as the
// 🔔 strike taps: a VIX "price crosses" rule (index.html qAlert -> bot /api/rules -> rules.py -> phone, cat "mine"),
// one-time: it buzzes once, then turns itself off (✓ and the time); a tap on a fired one arms it again. The bot reads
// VIX from the CBOE index, 15 min late and brought up to now by its options' moves (bot #366), so the alert says so.
const VXA = { px: "", at: 0, busy: {}, msg: "" };
const vxaR = () => (BL.rules || []).filter(r => r.sym === "VIX" && r.kind === "cross" && r.p?.level === "price").sort((a, b) => b.p.px - a.p.px);
const vxaNow = v => { const V = HUNT.vix[todayET()], L = V && V.rows.length ? V.rows[V.rows.length - 1] : null; return S.day === todayET() && L && L[1] != null ? +L[1] : +v.spot; };
function vxaHtml(v) {
  if (typeof SRV !== "function" || !SRV()) return `<div class="vxa" onclick="event.stopPropagation()"><div class="vxa-h"><b>🔔 VIX ALERTS</b></div><div class="vxa-n">Set up the live server in Settings first: alerts come from it.</div></div>`;
  if ((BL.rules == null && !BL.ask) || (Date.now() - VXA.at > 120000 && !Object.keys(VXA.busy).length)) {   // read your alerts now and then (a fired one turns off on the server)
    VXA.at = Date.now(); BL.ask = 1; blLoad().then(vxaRedraw);
  }
  const now = vxaNow(v), f2 = x => (+x).toFixed(2), live = S.day === todayET() && !S.rp;
  const nx = Math.ceil(now * 2) / 2, px = VXA.px === "" ? (nx > now ? nx : nx + 0.5).toFixed(2) : VXA.px;   // starts at the next half point above VIX
  const val = +px, ok = isFinite(val) && val > 0 && Math.abs(val - now) >= 0.01, up = val > now;
  const pick = (x, lbl) => x == null || !isFinite(x) ? "" : `<button class="vxa-c" onclick="vxaSet(${(+x).toFixed(2)})">${lbl} ${f2(x)}</button>`;
  const rows = vxaR().map(r => {
    const k = +r.p.px, on = r.on !== false, b = VXA.busy[k], dir = k > now ? "▲ rises to" : "▼ falls to";
    return `<div class="vxa-r${on ? " on" : " fd"}"><span class="${k > now ? "ex" : "cr"}">${dir}</span><b>${f2(k)}</b><em>${k > now ? "+" : "−"}${f2(Math.abs(k - now))}</em>`
      + (b ? `<i>…</i>` : on ? `<button onclick="vxaDel(${k})" aria-label="Remove the VIX alert at ${f2(k)}">✕</button>`
        : `<button class="re" onclick="vxaAdd(${k})" aria-label="Arm the VIX alert at ${f2(k)} again">✓ ${typeof alHm === "function" ? alHm(r.fired) : ""} · RE-ARM</button>`) + `</div>`;
  }).join("");
  return `<div class="vxa" onclick="event.stopPropagation()"><div class="vxa-h"><b>🔔 VIX ALERTS</b><span>VIX ${f2(now)} now</span></div>`
    + `<div class="vxa-in"><button onclick="vxaStep(-0.25)" aria-label="Lower">−</button>`
    + `<input id="vxaIn" inputmode="decimal" value="${px}" oninput="VXA.px=this.value" onkeydown="if(event.key==='Enter')vxaAdd()" aria-label="VIX level">`
    + `<button onclick="vxaStep(0.25)" aria-label="Higher">+</button>`
    + `<button class="go${ok ? (up ? " u" : " d") : ""}" onclick="vxaAdd()"${ok && !VXA.busy[val] ? "" : " disabled"}>${!ok ? "SET" : up ? "🔔 ALERT ▲" : "🔔 ALERT ▼"}</button></div>`
    + `<div class="vxa-c-row">${pick(v.up, "Spike room")}${pick(v.down, "Crush room")}${pick(v.king, "King")}${pick(v.hi, "High")}${pick(v.lo, "Low")}</div>`
    + (VXA.msg ? `<div class="vxa-m">${VXA.msg}</div>` : "")
    + (BL.err ? `<div class="vxa-m w">${BL.err}</div>` : "")
    + (rows ? `<div class="vxa-l">${rows}</div>` : `<div class="vxa-n">No VIX alerts yet. Pick a level above VIX (▲ it rises to it) or below (▼ it falls to it).</div>`)
    + (AG.g && agBad() ? agHtml() : "")
    + `<div class="vxa-n">Your phone buzzes once when VIX crosses the level, then the alert turns itself off. VIX here is the CBOE index, sent 15 min late and brought up to now by its options' moves, so it can be a little off the live index.${live ? "" : " Alerts watch the live VIX, not this replay."}</div></div>`;
}
function vxaRedraw() { if (typeof dpP === "function") { const P = dpP(); if (P) { const w = P.el.querySelector(".vxw"); if (w) w.dataset.h = ""; } } PANES.forEach(P => huntCard(P)); }
window.vxaSet = x => { VXA.px = (+x).toFixed(2); VXA.msg = ""; vxaRedraw(); };
window.vxaStep = d => { const el = document.getElementById("vxaIn"), b = +(el ? el.value : VXA.px); if (!isFinite(b)) return; VXA.px = Math.max(0.25, b + d).toFixed(2); VXA.msg = ""; vxaRedraw(); };
window.vxaAdd = k => {
  if (k == null) { const el = document.getElementById("vxaIn"); k = +(el ? el.value : VXA.px); }
  k = +(+k).toFixed(2);
  if (!isFinite(k) || k <= 0 || k > 200) { VXA.msg = "Type a VIX level, like 18.50."; vxaRedraw(); return; }
  if (window.parent === window) { flash("Open TERMINAL from the app's tab to set alerts."); return; }
  if (VXA.busy[k]) return; VXA.busy[k] = "set"; VXA.msg = ""; vxaRedraw();
  window.parent.postMessage({ gexvex: "alert", sym: "VIX", px: k, what: "from the VIX panel" }, location.origin);
};
window.vxaDel = k => {
  if (window.parent === window || VXA.busy[k]) return;
  VXA.busy[k] = "del"; vxaRedraw();
  window.parent.postMessage({ gexvex: "alert-del", sym: "VIX", px: k }, location.origin);
};
window.addEventListener("message", async e => {   // the app's answer to a VIX set or remove: re-read the list
  if (e.origin !== location.origin || e.data?.gexvex !== "alert-ok" || !Object.keys(VXA.busy).length) return;
  VXA.busy = {}; VXA.msg = ""; VXA.at = Date.now(); await blLoad(); vxaRedraw();   // the app's own toast shows what it said
});
function huBadges(P, i, H) {   // v6.51 one thin strip above the chart (Jardey 12-28: the badges covered the phone chart)
  const ch = P.el.querySelector(".ch"); if (!ch) return;
  let sb = P.el.querySelector(".hu-sb"); if (!sb) { sb = document.createElement("div"); sb.className = "hu-sb"; ch.before(sb); }
  sb.onclick = ev => { if (ev.target.closest(".hmc")) huHmTog(P); else if (ev.target.closest(".nfc")) fsOpen(P); else if (ev.target.closest(".gmc")) huRgTog(); else huVxTog(); };   // v6.91 the γ chip opens the regime odds sheet   // v6.55 💰 opens the flow pop-up, v6.58 🔥 the heat map, the rest opens VIX
  let el = ch.querySelector(".hu-bd"); if (!el) { el = document.createElement("div"); el.className = "hu-bd"; ch.appendChild(el); }
  const mt = huMin(P.d, i), f2 = x => x == null ? "—" : (+x).toFixed(2);
  huLoadVix(S.day);
  const pos = H.ev[i].net > 0, gm = `<span class="sc gmc ${pos ? "gp" : "gn"}${HUNT.rgOpen ? " on" : ""}">${pos ? "+γ CHOP" : "−γ TREND"}</span>`;
  let nf = "";
  if (HUNT.fon) {
    const no = huNoLog(P.sym, S.day);
    if (no) nf = `<span class="sc s0 nfc">💰 ${no}</span>`;
    else { const n = huNetAt(P.sym, mt);
      nf = n == null ? `<span class="sc s0 nfc">💰 ${SRV && SRV() ? "…" : "no server"}</span>`
        : `<span class="sc nfc ${n > 0 ? "nfu" : n < 0 ? "nfd" : "s0"}">💰 ${huM(n)} ${n > 0 ? "▲" : n < 0 ? "▼" : "·"}</span>`; }
  }
  const v = huVixAt(mt);
  const vx = !v ? `<span class="sc s0">VIX ${HUNT.vix[S.day] ? "no map" : SRV && SRV() ? "…" : "no server"}</span>`
    : `<span class="sc vx">VIX ${f2(v.spot)} ${huVixWord(v)}${v.used != null ? ` ATR ${Math.round(100 * v.used)}%` : ""}</span>`;
  const strip = gm + nf + vx + `<span class="sc hmc${HUNT.hmOpen ? " on" : ""}" title="Heat map, every expiry">🔥<em> ALL<i> EXP</i></em></span>`;
  if (sb.dataset.h !== strip) { sb.innerHTML = strip; sb.dataset.h = strip; }
  const sh = HUNT.vxOpen && v ? huVxCard(P, v, mt, false) : "";
  if (el.dataset.h !== sh && !el.contains(document.activeElement)) { el.innerHTML = sh; el.dataset.h = sh; }   // v7.11 not while you type a VIX alert level
  huRg(P, i, H, ch);
  huHm(P);
}
// v6.58 🔥 ALL EXPIRIES heat map in place of the chart (Jardey 12-28: "a button at the top by Vix crush that takes me to
// the heat map all expires, it shouldn't take you into another module it should just show the heat map where the trading
// view chart displays with an x to close"). Same sheet as TERMINAL › HEATMAP › ALL: the bot's weekly GEX / VEX by strike
// x expiry from the app's live snapshot (window.parent.gvLiveData().weekly), expiries already past dropped, colours
// scaled per expiry column with the app's own colour mode, ★ / ☆ = each column's +γ / −γ king. The bot keeps only the
// latest sheet, so on a replay or a past day it shows the latest one and says so. ✕ (or Esc) brings the chart back.
HUNT.hmOpen = false; HUNT.hmMode = (() => { try { return localStorage.getItem("ph_hm_mode") === "vex" ? "vex" : "gex"; } catch (e) { return "gex"; } })();
HUNT.hmSym = null;   // the ticker picked on the sheet when the chart's ticker has no weekly sheet
const huLive = () => { try { return window.parent !== window && window.parent.gvLiveData ? window.parent.gvLiveData() : null; } catch (e) { return null; } };
window.huHmTog = P => { HUNT.hmOpen = !HUNT.hmOpen; HUNT.hmSym = null; huHmRedraw(P, true); };
window.huHmMode = m => { HUNT.hmMode = m; try { localStorage.setItem("ph_hm_mode", m); } catch (e) {} huHmRedraw(null, false); };
window.huHmPick = k => { HUNT.hmSym = k; huHmRedraw(null, true); };
function huHmRedraw(P0, fresh) {
  (P0 ? [P0] : PANES).forEach(P => { if (!P.el) return; const el = P.el.querySelector(".hu-hm"); if (el) { el.dataset.k = ""; if (fresh) el.dataset.c = ""; }
    if (P.d) { huHm(P); const sb = P.el.querySelector(".hu-sb .hmc"); if (sb) sb.classList.toggle("on", HUNT.hmOpen); } });
}
addEventListener("keydown", e => { if (e.key === "Escape" && HUNT.hmOpen) { HUNT.hmOpen = false; huHmRedraw(null, true); } });
function huHmCell(v, mn, mx, king, greek) {
  try { if (window.parent !== window && typeof window.parent.heatCellStyle === "function") return window.parent.heatCellStyle(v, mn, mx, king, greek); } catch (e) {}
  if (king) return greek === "vex" ? "background:#22d3ee;color:#000;font-weight:800" : v < 0 ? "background:#a855f7;color:#fff;font-weight:800" : "background:#fde725;color:#000;font-weight:800";
  const a = v < 0 && mn < 0 ? Math.min(1, v / mn) : v > 0 && mx > 0 ? Math.min(1, v / mx) : 0;
  return v < 0 ? `background:rgba(168,85,247,${(0.1 + 0.75 * a).toFixed(2)});color:#fff` : `background:rgba(34,211,238,${(0.08 + 0.75 * a).toFixed(2)});color:${a > 0.6 ? "#000" : "#fff"}`;
}
function huHm(P) {
  const ch = P.el.querySelector(".ch"); if (!ch) return;
  let el = ch.querySelector(".hu-hm");
  if (!HUNT.hmOpen) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "hu-hm"; ch.appendChild(el); }
  const L = huLive(), W = (L && L.weekly) || {}, syms = Array.isArray(W.symbols) && W.symbols.length ? W.symbols : W.by_symbol ? Object.keys(W.by_symbol) : [];
  const want = HUNT.hmSym || P.sym, sym = W.by_symbol ? (W.by_symbol[want] ? want : want === "SPX" && W.by_symbol.SPY ? "SPY" : null) : want === "SPY" && W.strikes ? "SPY" : null;
  const w = sym ? (W.by_symbol ? W.by_symbol[sym] : W) : null, md = HUNT.hmMode, live = !S.rp && isLive(P.sym, S.day);
  const key = [sym, want, md, live, syms.join(",")].join("|");
  if (el.dataset.k === key && el._w === w) return;   // redrawn on every chart frame: only rebuild when the sheet changed
  const keepS = el.dataset.c === (sym || "") + md ? [el.querySelector(".hm-box")?.scrollLeft, el.querySelector(".hm-box")?.scrollTop] : null;
  el.dataset.k = key; el._w = w;
  const seg = `<span class="hm-seg"><button class="${md === "gex" ? "on" : ""}" onclick="huHmMode('gex')">GEX</button><button class="${md === "vex" ? "on" : ""}" onclick="huHmMode('vex')">VEX</button></span>`;
  const head = t => `<div class="hm-hd"><b>🔥 ${t} · ALL EXPIRIES</b>${seg}<i class="hm-x" onclick="huHmTog()" title="Back to the chart">✕</i></div>`;
  const picks = syms.length ? `<div class="hm-pk">${syms.map(k => `<button class="${k === sym ? "on" : ""}" onclick="huHmPick('${String(k).replace(/[^A-Z0-9.^-]/gi, "")}')">${esc0(k)}</button>`).join("")}</div>` : "";
  const todayEt = todayET(), allE = w && Array.isArray(w.expiries) ? w.expiries : [], keep = allE.map((e, i) => String(e).slice(0, 10) >= todayEt ? i : -1).filter(i => i >= 0);
  const exps = keep.map(i => allE[i]), strikes = w && Array.isArray(w.strikes) ? w.strikes : [], raw = w ? (md === "vex" ? w.vex : w.gex) : null;
  if (!w || !strikes.length || !exps.length || !Array.isArray(raw)) {
    const why = !L ? "Open TERMINAL inside the GexVex app to see the heat map (it reads the app's live data)."
      : !sym ? `${esc0(want)} has no all-expiries sheet from the bot.${syms.length ? " Pick one below." : ""}`
      : `The ${md.toUpperCase()} sheet for ${sym} is empty right now. The bot refills it every 5 min in market hours.`;
    el.innerHTML = head(esc0(sym || want)) + `<div class="hm-msg">${why}</div>` + (sym ? "" : picks); el.dataset.c = ""; return;
  }
  const nC = exps.length, val = (r, c) => Number(raw?.[r]?.[keep[c]]?.v) || 0, spot = Number(w.spot);
  const cMin = [], cMax = [], cAbs = [], cKing = [];
  for (let c = 0; c < nC; c++) { let mn = 0, mx = 0, bi = -1, bv = 0;
    strikes.forEach((_, r) => { const v = val(r, c); if (v < mn) mn = v; if (v > mx) mx = v; if (Math.abs(v) > bv) { bv = Math.abs(v); bi = r; } });
    cMin.push(mn); cMax.push(mx); cAbs.push(bv); cKing.push(bi); }
  let sIdx = -1, sd = Infinity; strikes.forEach((k, r) => { const d = Math.abs(Number(k) - spot); if (d < sd) { sd = d; sIdx = r; } });
  const pct = k => { const d = (Number(k) / spot - 1) * 100; return `${d >= 0 ? "+" : ""}${d.toFixed(1)}%`; };
  const big = v => { const a = Math.abs(v); return `${v < 0 ? "−" : "+"}$${a >= 1e9 ? (a / 1e9).toFixed(1) + "B" : a >= 1e6 ? Math.round(a / 1e6) + "M" : Math.round(a / 1e3) + "K"}`; };
  const cell = (v, c) => { const a = Math.abs(v), sg = v < 0 ? "−" : ""; if (!a || a < 0.01 * cAbs[c]) return `<span class="hm-dot">·</span>`;
    return a >= 1e9 ? `${sg}$${(a / 1e9).toFixed(2)}B` : a >= 1e7 ? `${sg}$${Math.round(a / 1e6)}M` : a >= 1e6 ? `${sg}$${(a / 1e6).toFixed(1)}M` : a >= 1e4 ? `${sg}$${Math.round(a / 1e3)}K` : a >= 1e3 ? `${sg}$${(a / 1e3).toFixed(1)}K` : `${sg}$${Math.round(a)}`; };
  const wd = e => ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][new Date(String(e).slice(0, 10) + "T12:00:00Z").getUTCDay()];
  const opex = e => { const d = new Date(String(e).slice(0, 10) + "T12:00:00Z"); return d.getUTCDay() === 5 && d.getUTCDate() >= 15 && d.getUTCDate() <= 21; };
  const tg = e => String(e).slice(0, 10) === todayEt ? `<em class="z">0DTE</em>` : opex(e) ? `<em class="o">OPEX</em>` : "";
  let net = 0; const colNet = exps.map((_, c) => { let t = 0; strikes.forEach((__, r) => t += val(r, c)); net += t; return t; });
  let bR = -1, bC = -1, bV = 0; for (let c = 0; c < nC; c++) if (cAbs[c] > bV) { bV = cAbs[c]; bC = c; bR = cKing[c]; }
  const dp = spot >= 1000 ? 0 : 2;
  let h = head(sym) + `<div class="hm-sm"><span>NET ${md === "vex" ? "VEX" : "γ"} <b class="${net < 0 ? "n" : "p"}">${big(net)}</b></span><span>${esc0(sym)} <b class="y">${spot.toFixed(dp)}</b></span>`
    + (bR >= 0 ? `<span>BIGGEST <b>${strikes[bR]}</b> ${String(exps[bC]).slice(5, 10)} ${big(val(bR, bC))}</span>` : "") + `<span class="mu">${nC} expiries${live ? "" : " · latest map, not the chart's minute"}</span></div>`;
  h += `<div class="hm-box"><table><thead><tr><th>STRIKE</th>${exps.map(e => `<th>${tg(e)}<span>${wd(e)}</span>${String(e).slice(5, 10)}</th>`).join("")}</tr>`
    + `<tr class="hm-kg"><th>KING</th>${exps.map((_, c) => { const bi = cKing[c]; if (bi < 0) return "<th>—</th>"; const v = val(bi, c); return `<th><b class="${v < 0 ? "n" : "p"}">${v < 0 ? "☆" : "★"}${strikes[bi]}</b></th>`; }).join("")}</tr>`
    + `<tr class="hm-nt"><th>NET</th>${colNet.map(t => `<th class="${t < 0 ? "n" : "p"}">${big(t)}</th>`).join("")}</tr></thead><tbody>`;
  strikes.forEach((k, r) => { const sp = r === sIdx;
    h += `<tr data-r="${r}"${sp ? ` class="hm-sp ${spot > Number(k) ? "up" : "dn"}"` : ""}><td>${k}<small>${sp ? `▶ ${spot.toFixed(dp)}` : pct(k)}</small></td>`
      + exps.map((_, c) => { const v = val(r, c); return `<td style="${huHmCell(v, cMin[c], cMax[c], cKing[c] === r, md)}">${cell(v, c)}</td>`; }).join("") + `</tr>`; });
  h += `</tbody></table></div>` + (HUNT.hmSym && HUNT.hmSym !== P.sym || sym !== P.sym ? picks : "")
    + `<div class="hm-ft">Colours scale per expiry · ★ +γ king · ☆ −γ king · · = under 1% of its column · same sheet as TERMINAL › HEATMAP › ALL</div>`;
  el.innerHTML = h;
  const box = el.querySelector(".hm-box");
  let top = 0; box.querySelectorAll("thead tr").forEach(tr => { tr.querySelectorAll("th").forEach(th => th.style.top = top + "px"); top += tr.offsetHeight; });   // sticky header rows stack
  if (keepS && keepS[0] != null) { box.scrollLeft = keepS[0]; box.scrollTop = keepS[1]; }
  else { const row = box.querySelector(`tr[data-r="${sIdx}"]`); if (row) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 2); }
  el.dataset.c = sym + md;
}
const esc0 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// v6.55 💰 FLOW SIDES pop-up (Jardey 12-28: "when I click on the netflow button I'd like it to pop up a screen that shows a
// comparison bar chart of put selling call selling call buying put buying over the last 5 days and I'd like it to be
// adjustable"; picked "Side by side"). Bot /api/flow_sides: per session $K of 0-2 DTE $25K+ single-leg prints by side
// (strike_flow log, from 12-21; SPY QQQ IWM). Settings (⚙, saved on this device): days 3/5/10, trade size $25K/$100K/
// $250K/$1M, expiry 0DTE/0-1/0-2, each day up to full day or the clock time on screen, chart side by side or bull up /
// bear down, sides shown (tap the colour key). Tapping 💰 in the strip opens it; the rest of the strip still opens VIX.
const FS_SIDES = [["cb", "Call buying", "#22c55e"], ["ps", "Put selling", "#2dd4bf"], ["pb", "Put buying", "#ef4444"], ["cs", "Call selling", "#fb923c"]];
const FS_DEF = { days: 5, min: 25, dte: 2, upto: "full", chart: "side", hide: {}, tab: "bars", ldte: 0 };
const FS = { set: (() => { try { return { ...FS_DEF, ...JSON.parse(localStorage.getItem("ph_nfs") || "{}") }; } catch (e) { return { ...FS_DEF }; } })(),
             open: false, gear: false, P: null, data: null, err: "", key: "", sel: null, timer: null };
const fsSave = () => { try { localStorage.setItem("ph_nfs", JSON.stringify(FS.set)); } catch (e) {} };
const fsM = k => { const a = Math.abs(k) / 1000; return `$${a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2)}M`; };
const fsAx = k => fsM(k).replace(/\.0+M$/, "M");
const fsSg = k => (k > 0 ? "+" : k < 0 ? "−" : "") + fsM(k);
const fsNet = r => r.cb + r.ps - r.pb - r.cs;
const fsDay = s => { const d = new Date(s + "T12:00:00Z"); return [["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()], `${d.getUTCMonth() + 1}/${d.getUTCDate()}`]; };
const fsMt = () => { const P = FS.P; return P && P.d ? huMin(P.d, huIdx(P)) : null; };
async function fsLoad(force) {
  if (FS.set.tab !== "bars") return fsLoadLines(force);
  const P = FS.P; if (!P) return; const s = FS.set, mt = fsMt();
  if (typeof SRV !== "function" || !SRV()) { FS.err = "Needs the server: set it in the app's Settings."; FS.data = null; fsDraw(); return; }
  const q = `&symbol=${encodeURIComponent(P.sym)}&date=${S.day}&days=${s.days}&min=${s.min}&dte=${s.dte}` + (s.upto === "now" && mt != null ? `&upto=${mt}` : "");
  if (!force && q === FS.key && FS.data) return; FS.key = q; FS.err = ""; if (!FS.data || FS.data.sym !== P.sym) FS.data = null; fsDraw();
  try { const r = await fetch(api("/api/flow_sides", q), { cache: "no-store" });
    if (q !== FS.key) return;
    if (!r.ok) { FS.err = r.status === 404 ? "The server doesn't have this yet (it needs the bot update)." : r.status === 401 ? "The server refused the key." : `Couldn't load (HTTP ${r.status}).`; FS.data = null; }
    else { FS.data = await r.json(); FS.at = Date.now(); if (!FS.data.days.some(d => d.date === FS.sel)) FS.sel = FS.data.days.length ? FS.data.days[FS.data.days.length - 1].date : null; }
  } catch (e) { if (q === FS.key) { FS.err = "Couldn't reach the server."; FS.data = null; } }
  fsDraw();
}
window.fsOpen = P => { FS.P = P; FS.open = true; FS.gear = false; fsLoad(false);
  clearInterval(FS.timer); FS.timer = setInterval(() => { if (FS.open && S.day === todayET() && !FS.gear) fsLoad(true); }, 120000); };
window.fsClose = () => { FS.open = false; clearInterval(FS.timer); fsDraw(); };
window.fsGear = () => { FS.gear = !FS.gear; fsDraw(); };
window.fsSet = (k, v) => { FS.set[k] = v; fsSave(); if (k === "chart") fsDraw(); else fsLoad(false); };
window.fsTab = t => { FS.set.tab = t; FS.gear = false; fsSave(); fsLoad(false); fsDraw(); };
window.fsHide = k => { FS.set.hide = { ...FS.set.hide, [k]: !FS.set.hide[k] }; if (FS_SIDES.every(x => FS.set.hide[x[0]])) FS.set.hide[k] = false; fsSave(); fsDraw(); };
window.fsPick = d => { FS.sel = d; fsDraw(); };
function fsSvgSide(days, on) {   // A: four bars per day, side by side; net under each day
  const W = 340, H = 248, L = 40, B = 196, T = 12, mx0 = Math.max(1, ...days.flatMap(r => on.map(k => r[k[0]])));
  const st = [1, 2, 2.5, 5, 10].map(m => m * 10 ** Math.floor(Math.log10(mx0 / 3))).find(x => mx0 / x <= 3.2), mx = Math.ceil(mx0 / st) * st, sc = v => (B - T) * v / mx;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="Roboto Mono,monospace" font-size="9"><defs><pattern id="nfh" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#1e293b" stroke-width="3"/></pattern></defs>`;
  for (let v = 0; v <= mx + 1e-9; v += st) { const y = B - sc(v); s += `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="#1d283b"/><text x="${L - 4}" y="${y + 3}" fill="#64748b" text-anchor="end">${v ? fsAx(v) : "0"}</text>`; }
  const gw = (W - L) / days.length, pad = Math.min(8, gw * 0.12), bw = (gw - 2 * pad) / on.length, narrow = days.length > 5;
  if (narrow && days.some(r => !r.logged)) s += `<text x="${L + 4}" y="${T + 30}" fill="#64748b">▨ = not logged</text>`;
  days.forEach((r, i) => { const x0 = L + i * gw + pad, cx = L + i * gw + gw / 2, sel = r.date === FS.sel, [a, b] = fsDay(r.date);
    s += `<g onclick="fsPick('${r.date}')" style="cursor:pointer"><rect x="${L + i * gw}" y="${T - 8}" width="${gw}" height="${H - T + 8}" fill="transparent"/>`;
    if (!r.logged) s += `<rect x="${x0}" y="${T + 40}" width="${gw - 2 * pad}" height="${B - T - 40}" fill="url(#nfh)" stroke="#334155" stroke-dasharray="3 3"/>` + (narrow ? "" : `<text x="${cx}" y="${B - 60}" fill="#64748b" text-anchor="middle">not</text><text x="${cx}" y="${B - 49}" fill="#64748b" text-anchor="middle">logged</text>`);
    else if (!r.n) s += `<text x="${cx}" y="${B - 6}" fill="#64748b" text-anchor="middle">none</text>`;
    else on.forEach((k, j) => { const h = Math.max(r[k[0]] ? 1 : 0, sc(r[k[0]])); s += `<rect x="${x0 + j * bw}" y="${B - h}" width="${Math.max(1, bw - 1.5)}" height="${h}" rx="1.5" fill="${k[2]}"/>`; });
    if (sel) s += `<rect x="${L + i * gw + 2}" y="${T - 6}" width="${gw - 4}" height="${B - T + 8}" fill="none" stroke="#facc15" rx="3"/>`;
    const col = sel ? "#facc15" : "#94a3b8", fz = narrow ? ' font-size="7.5"' : ""; s += `<text x="${cx}" y="${B + 13}" fill="${col}" text-anchor="middle"${fz}>${a}${r.half ? " ½" : ""}</text><text x="${cx}" y="${B + 24}" fill="${col}" text-anchor="middle"${fz}>${b}</text>`;
    if (r.logged && r.n) { const n = fsNet(r); s += `<text x="${cx}" y="${B + 36}" fill="${n > 0 ? "#4ade80" : n < 0 ? "#f87171" : "#94a3b8"}" text-anchor="middle" font-weight="700"${narrow ? ' font-size="7.5"' : ""}>${narrow ? (n < 0 ? "−" : "+") + (Math.abs(n) / 1000).toFixed(Math.abs(n) >= 10000 ? 0 : 1) : fsSg(n)}</text>`; }
    s += `</g>`; });
  return s + `<text x="${W}" y="${H - 1}" fill="#64748b" text-anchor="end">net${narrow ? " $M" : ""} under each day = bull − bear</text></svg>`;
}
function fsSvgBull(days, on) {   // B: bullish sides stacked up, bearish down, yellow net line
  const W = 340, H = 250, L = 46, Z = 112, R = 92, up = on.filter(k => k[0] === "cb" || k[0] === "ps"), dn = on.filter(k => k[0] === "pb" || k[0] === "cs");
  const mx0 = Math.max(1, ...days.map(r => Math.max(up.reduce((a, k) => a + r[k[0]], 0), dn.reduce((a, k) => a + r[k[0]], 0))));
  const mx = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * 10 ** Math.floor(Math.log10(mx0))).find(x => x >= mx0), sc = v => R * v / mx;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="Roboto Mono,monospace" font-size="9">`;
  for (const f of [-1, -0.5, 0, 0.5, 1]) { const y = Z - R * f; s += `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="${f ? "#1d283b" : "#475569"}"/><text x="${L - 4}" y="${y + 3}" fill="#64748b" text-anchor="end">${f ? (f > 0 ? "+" : "−") + fsAx(Math.abs(f) * mx) : "0"}</text>`; }
  const gw = (W - L) / days.length, narrow = days.length > 5;
  days.forEach((r, i) => { const bw = gw * 0.56, x0 = L + i * gw + gw * 0.22, cx = x0 + bw / 2, sel = r.date === FS.sel, [a, b] = fsDay(r.date);
    s += `<g onclick="fsPick('${r.date}')" style="cursor:pointer"><rect x="${L + i * gw}" y="0" width="${gw}" height="${H}" fill="transparent"/>`;
    if (!r.logged) s += narrow ? `<text x="${cx}" y="${Z + 3}" fill="#64748b" text-anchor="middle">▨</text>` : `<text x="${cx}" y="${Z - 4}" fill="#64748b" text-anchor="middle">not</text><text x="${cx}" y="${Z + 8}" fill="#64748b" text-anchor="middle">logged</text>`;
    else { let y = Z; for (const k of up) { const h = sc(r[k[0]]); y -= h; s += `<rect x="${x0}" y="${y}" width="${bw}" height="${h}" fill="${k[2]}"/>`; }
      y = Z; for (const k of dn) { const h = sc(r[k[0]]); s += `<rect x="${x0}" y="${y}" width="${bw}" height="${h}" fill="${k[2]}"/>`; y += h; }
      if (r.n) { const n = up.reduce((a, k) => a + r[k[0]], 0) - dn.reduce((a, k) => a + r[k[0]], 0); s += `<line x1="${x0 - 4}" x2="${x0 + bw + 4}" y1="${Z - sc(n)}" y2="${Z - sc(n)}" stroke="#facc15" stroke-width="2.5"/>`; } }
    if (sel) s += `<rect x="${L + i * gw + 2}" y="2" width="${gw - 4}" height="${H - 30}" fill="none" stroke="#facc15" rx="3"/>`;
    const col = sel ? "#facc15" : "#94a3b8", fz = narrow ? ' font-size="7.5"' : ""; s += `<text x="${cx}" y="${H - 18}" fill="${col}" text-anchor="middle"${fz}>${a}${r.half ? " ½" : ""}</text><text x="${cx}" y="${H - 7}" fill="${col}" text-anchor="middle"${fz}>${b}</text></g>`; });
  const halo = 'stroke="#0a0f18" stroke-width="3" paint-order="stroke"';
  return s + `<text x="${L + 3}" y="${Z - R + 9}" fill="#4ade80" font-weight="700" ${halo}>BULL ▲</text><text x="${L + 3}" y="${Z + R - 3}" fill="#f87171" font-weight="700" ${halo}>BEAR ▼</text>`
    + (narrow && days.some(r => !r.logged) ? `<text x="${L + 50}" y="${Z - R + 9}" fill="#64748b" ${halo}>▨ = not logged</text>` : "") + `</svg>`;
}
// v6.60 💰 NET FLOW / DELTA tabs (Jardey 12-28: "a toggle or different tabs on the spy flow module so that I can toggle
// between the current screen as well as the netflow screen ... the line graph going up Criss Crossing and another one
// that shows Delta flow"; "Build it"). Bot /api/flow_lines: one session in 5-min steps, running net call premium
// (calls bought − sold), net put premium (puts bought − sold), SPY from the prints, and 0DTE OTM dollar delta (each
// print's delta saved from 12-28). Lines stop at the time on the chart, so replay works (premium lines from 12-21).
const fsHm = t => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")}`; };
const fsMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
async function fsLoadLines(force) {
  const P = FS.P; if (!P) return; const s = FS.set;
  if (typeof SRV !== "function" || !SRV()) { FS.lerr = "Needs the server: set it in the app's Settings."; FS.ldata = null; fsDraw(); return; }
  const q = `&symbol=${encodeURIComponent(P.sym)}&date=${S.day}&min=${s.min}&dte=${s.ldte}`;
  if (!force && q === FS.lkey && FS.ldata) { fsDraw(); return; } FS.lkey = q; FS.lerr = ""; if (!FS.ldata || FS.ldata.sym !== P.sym || FS.ldata.date !== S.day) FS.ldata = null; fsDraw();
  try { const r = await fetch(api("/api/flow_lines", q), { cache: "no-store" });
    if (q !== FS.lkey) return;
    if (!r.ok) { FS.lerr = r.status === 404 ? "The server doesn't have this yet (it needs the bot update)." : r.status === 401 ? "The server refused the key." : `Couldn't load (HTTP ${r.status}).`; FS.ldata = null; }
    else FS.ldata = await r.json();
  } catch (e) { if (q === FS.lkey) { FS.lerr = "Couldn't reach the server."; FS.ldata = null; } }
  fsDraw();
}
function fsCut(L) {   // the session up to the minute on the chart
  const mt = fsMt(); let n = L.t.length; if (mt != null) while (n > 0 && fsMin(L.t[n - 1]) > mt) n--;
  const c = a => a ? a.slice(0, n) : a; return { t: c(L.t), call: c(L.call), put: c(L.put), price: c(L.price), delta: c(L.delta) };
}
function fsAxis(L, W, R, H, Tp, ih, xf) {
  let g = ""; const px = L.price.filter(v => v != null);
  if (px.length) { const lo = Math.min(...px), hi = Math.max(...px), py = v => Tp + (hi === lo ? ih / 2 : (hi - v) * ih / (hi - lo));
    g += `<polyline points="${L.price.map((v, i) => v == null ? null : `${xf(i).toFixed(1)},${py(v).toFixed(1)}`).filter(Boolean).join(" ")}" fill="none" stroke="#e2e8f0" stroke-width="1.1" opacity=".75"/>`
      + `<text x="${W - R + 3}" y="${Tp + 7}" fill="#e2e8f0">${hi.toFixed(2)}</text><text x="${W - R + 3}" y="${Tp + ih}" fill="#e2e8f0">${lo.toFixed(2)}</text>`; }
  const n = L.t.length; [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i).forEach((i, k, a) =>
    g += `<text x="${xf(i).toFixed(1)}" y="${H - 5}" fill="#94a3b8" text-anchor="${k === 0 ? "start" : k === a.length - 1 ? "end" : "middle"}">${fsHm(L.t[i])}</text>`);
  return g;
}
const fsUsd = v => (v < 0 ? "−" : "+") + fsM(Math.abs(v) / 1000);
function fsSvgLines(L) {   // net call (green) vs net put (red) running premium, SPY white, ○ at each cross
  const W = 340, H = 230, Lf = 4, R = 46, Tp = 10, B = 20, iw = W - Lf - R, ih = H - Tp - B, n = L.t.length;
  const lo = Math.min(0, ...L.call, ...L.put), hi0 = Math.max(0, ...L.call, ...L.put), hi = hi0 === lo ? lo + 1 : hi0;
  const x = i => Lf + (n === 1 ? iw / 2 : i * iw / (n - 1)), y = v => Tp + (hi - v) * ih / (hi - lo);
  const pl = a => a.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  let g = `<line x1="${Lf}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#334155" stroke-dasharray="3 3"/>` + fsAxis(L, W, R, H, Tp, ih, x)
    + `<polyline points="${pl(L.call)}" fill="none" stroke="#22c55e" stroke-width="2"/><polyline points="${pl(L.put)}" fill="none" stroke="#ef4444" stroke-width="2"/>`;
  const xs = []; for (let i = 1; i < n; i++) if ((L.call[i] - L.put[i]) * (L.call[i - 1] - L.put[i - 1]) < 0 || (L.call[i - 1] === L.put[i - 1] && i > 1 && L.call[i] !== L.put[i] && (L.call[i] - L.put[i]) * (L.call[i - 2] - L.put[i - 2]) < 0)) xs.push(i);
  xs.forEach((i, k) => { const up = L.call[i] > L.put[i], col = up ? "#4ade80" : "#f87171";
    g += `<circle cx="${x(i).toFixed(1)}" cy="${y(L.call[i]).toFixed(1)}" r="4.5" fill="none" stroke="${col}" stroke-width="1.8"/>`;
    if (k === xs.length - 1) g += `<text x="${Math.min(W - R - 30, Math.max(Lf + 30, x(i))).toFixed(1)}" y="${(y(Math.max(L.call[i], L.put[i])) - 8).toFixed(1)}" fill="${col}" text-anchor="middle" font-weight="700" stroke="#0a0f18" stroke-width="3" paint-order="stroke">${up ? "CALLS ▲" : "PUTS ▼"} ${fsHm(L.t[i])}</text>`; });
  g += `<text x="${Lf + 2}" y="${Tp + 8}" fill="#94a3b8">${fsUsd(hi0)}</text><text x="${Lf + 2}" y="${Tp + ih - 2}" fill="#94a3b8">${fsUsd(lo)}</text>`;
  return { svg: `<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="Roboto Mono,monospace" font-size="9">${g}</svg>`, xs };
}
function fsSvgDelta(L) {   // running 0DTE OTM dollar delta: green above zero, red below, SPY white
  const W = 340, H = 230, Lf = 4, R = 46, Tp = 10, B = 20, iw = W - Lf - R, ih = H - Tp - B, n = L.t.length, D = L.delta;
  const lo = Math.min(0, ...D), hi0 = Math.max(0, ...D), hi = hi0 === lo ? lo + 1 : hi0;
  const x = i => Lf + (n === 1 ? iw / 2 : i * iw / (n - 1)), y = v => Tp + (hi - v) * ih / (hi - lo), z = y(0);
  const area = `M${x(0).toFixed(1)},${z.toFixed(1)} ` + D.map((v, i) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ") + ` L${x(n - 1).toFixed(1)},${z.toFixed(1)} Z`;
  const g = `<defs><clipPath id="fsdu"><rect x="0" y="0" width="${W}" height="${z.toFixed(1)}"/></clipPath><clipPath id="fsdd"><rect x="0" y="${z.toFixed(1)}" width="${W}" height="${H}"/></clipPath></defs>`
    + `<path d="${area}" fill="#22c55e" opacity=".45" clip-path="url(#fsdu)"/><path d="${area}" fill="#ef4444" opacity=".45" clip-path="url(#fsdd)"/>`
    + `<polyline points="${D.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="#facc15" stroke-width="1.6"/>`
    + `<line x1="${Lf}" x2="${W - R}" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}" stroke="#475569"/>` + fsAxis(L, W, R, H, Tp, ih, x)
    + `<text x="${Lf + 2}" y="${Tp + 8}" fill="#4ade80">${fsUsd(hi0)} Δ</text><text x="${Lf + 2}" y="${Tp + ih - 2}" fill="#f87171">${fsUsd(lo)} Δ</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="Roboto Mono,monospace" font-size="9">${g}</svg>`;
}
function fsLinesHtml() {
  const s = FS.set, dl = s.tab === "delta", mt = fsMt(), P = FS.P, day = fsDay(S.day).join(" ");
  const chip = (v, l) => `<b class="${s.ldte === v ? "on" : ""}" onclick="fsSet('ldte',${v})">${l}</b>`;
  let h = `<div class="fs-sub">${day} · ${dl ? "0DTE OTM" : s.ldte ? "0-2 DTE" : "0DTE"} · $${s.min >= 1000 ? s.min / 1000 + "M" : s.min + "K"}+${mt != null && P ? ` · to ${hm(P.d.T[huIdx(P)])}` : ""}</div>`;
  if (!dl) h += `<div class="fs-chips">${chip(0, "0DTE")}${chip(2, "0-2 DTE")}</div>`;
  if (FS.lerr) return h + `<div class="fs-msg">${FS.lerr}</div>`;
  if (!FS.ldata) return h + `<div class="fs-msg">Loading…</div>`;
  { const no = huNoLog(FS.ldata.sym, S.day, FS.ldata.first); if (no) return h + `<div class="fs-msg">No flow saved for ${FS.ldata.sym} on this day (${no}). The bot has SPY, QQQ, NVDA, AAPL, TSLA, MSFT and SMH from 12/21.</div>`; }
  const L = fsCut(FS.ldata), n = L.t.length;
  if (!n) return h + `<div class="fs-msg">No trades yet${S.day === todayET() ? " today" : " for this day"} that pass these settings.</div>`;
  const tile = (t, v, c) => `<div><span>${t}</span><b class="${c}">${fsUsd(v)}</b></div>`;
  if (!dl) {
    const c = L.call[n - 1], p = L.put[n - 1], G = fsSvgLines(L), last = G.xs[G.xs.length - 1], top = c > p ? "Calls" : c < p ? "Puts" : null;
    h += `<div class="fs-tot">${tile("Net call", c, c >= 0 ? "g" : "r")}${tile("Net put", p, p > 0 ? "r" : "g")}${tile("Call − put", c - p, c - p >= 0 ? "g" : "r")}</div>` + G.svg
      + `<div class="fs-day">${top ? `<b class="y">${top} on top ${last != null ? `since ${fsHm(L.t[last])}` : "all day"}</b> · ` : ""}crossed ${G.xs.length} time${G.xs.length === 1 ? "" : "s"}${S.day === todayET() ? " today" : ""}</div>`
      + `<div class="fs-n"><b class="g">Green</b> net call premium (calls bought − sold), <b class="r">red</b> net put premium (puts bought − sold), running totals from the open; <b style="color:#e2e8f0">white</b> ${FS.ldata.sym}. Green above red leans bullish. ○ marks a cross. Single-leg trades only; mid trades left out.</div>`;
  } else if (!L.delta) {
    h += `<div class="fs-msg">Delta isn't saved for this day. The bot saves each trade's delta from 12/28 on SPY and QQQ and from 12/29 on NVDA, AAPL, TSLA, MSFT and SMH; their earlier days were rebuilt from past trades, which have no delta.</div>`;
  } else {
    const D = L.delta, v = D[n - 1]; let f = null; for (let i = 1; i < n; i++) if (D[i] * D[i - 1] < 0 || (D[i - 1] === 0 && D[i] !== 0)) f = i;
    h += `<div class="fs-tot">${tile("Delta now", v, v >= 0 ? "g" : "r")}${tile("Low", Math.min(...D), "r")}${tile("High", Math.max(...D), "g")}</div>` + fsSvgDelta(L)
      + `<div class="fs-day">${v ? `<b class="y">Delta ${v > 0 ? "positive" : "negative"}${f != null ? ` since ${fsHm(L.t[f])}` : " all day"}</b> · ` : ""}0DTE OTM trades add up to ${fsUsd(v)} of ${FS.ldata.sym} ${v >= 0 ? "bought" : "sold"} (in dollars)</div>`
      + `<div class="fs-n">Each trade counts the ${FS.ldata.sym} it controls (size × 100 × delta) × price, + when bought, − when sold: calls bought and puts sold add, puts bought and calls sold take away. <b style="color:#e2e8f0">White</b> ${FS.ldata.sym}.</div>`;
  }
  return h + (S.day === todayET() ? `<div class="fs-n">Today refreshes every 2 min while this is open.</div>` : "");
}
function fsDraw() {
  let el = document.getElementById("nfs");
  const dk = FS.dock ? document.querySelector(".fsw") : null;   // v6.66: PHX DNA's 💰 NET FLOW pane shows the same sheet
  if (!FS.open && el) el.remove();
  if (!FS.open && !dk) return;
  if (FS.open && !el) { el = document.createElement("div"); el.id = "nfs"; el.className = "fsx"; el.onclick = ev => { if (ev.target === el) fsClose(); }; document.body.appendChild(el); }
  const s = FS.set, P = FS.P, sym = P ? P.sym : "SPY", mt = fsMt(), D = FS.data, on = FS_SIDES.filter(k => !s.hide[k[0]]);
  const seg = (t, k, opts, note) => `<div class="fs-r"><div>${t}</div><div class="fs-seg">${opts.map(([v, l]) => `<b class="${s[k] === v ? "on" : ""}" onclick="fsSet('${k}',${typeof v === "number" ? v : `'${v}'`})">${l}</b>`).join("")}</div>${note ? `<div class="fs-n">${note}</div>` : ""}</div>`;
  const leg = `<div class="fs-lg">${FS_SIDES.map(k => `<span class="${s.hide[k[0]] ? "off" : ""}" onclick="fsHide('${k[0]}')"><i style="background:${k[2]}"></i>${k[1]}</span>`).join("")}</div>`;
  const dteT = s.dte === 0 ? "0DTE" : `0-${s.dte} DTE`, upT = s.upto === "now" && mt != null ? `each day to ${hm(P.d.T[huIdx(P)])}` : "full days";
  let h = `<div class="fs-sh"><div class="fs-hd"><b>💰 ${sym} FLOW</b><span><i onclick="fsGear()">⚙</i><i onclick="fsClose()">✕</i></span></div>`
    + `<div class="fs-tabs">${[["bars", `${s.days} DAYS`], ["lines", "NET FLOW"], ["delta", "DELTA"]].map(([k, l]) => `<b class="${s.tab === k ? "on" : ""}" onclick="fsTab('${k}')">${l}</b>`).join("")}</div>`;
  if (FS.gear) {
    h += seg("DAYS", "days", [[3, "3"], [5, "5"], [10, "10"]], "Days before 12/21 show as not logged.")
      + seg("TRADE SIZE AT LEAST", "min", [[25, "$25K"], [100, "$100K"], [250, "$250K"], [1000, "$1M"]], "$25K is the smallest the bot saves.")
      + seg("EXPIRY", "dte", [[0, "0DTE"], [1, "0-1 DTE"], [2, "0-2 DTE"]], "0-2 DTE is the most the bot saves.")
      + seg("EACH DAY UP TO", "upto", [["full", "Full day"], ["now", "Same time as now"]], "Same time: every day is cut at the clock time on the chart, so today compares fairly.")
      + seg("CHART", "chart", [["side", "Side by side"], ["bull", "Bull up / bear down"]])
      + `<div class="fs-r"><div>SIDES SHOWN (tap one to hide it)</div>${leg}</div><div class="fs-n">NET FLOW and DELTA use the trade size too; NET FLOW's expiry is the chip on its tab, DELTA is always 0DTE out of the money. The ticker follows the chart. The bot has SPY, QQQ, NVDA, AAPL, TSLA, MSFT and SMH from 12/21 (the last five rebuilt from past trades up to 12/28, with no delta). Saved on this device.</div>`
      + `<div class="fs-btn" onclick="fsGear()">DONE</div>`;
  } else if (s.tab !== "bars") {
    h += fsLinesHtml();
  } else {
    h += `<div class="fs-sub">${dteT} · trades $${s.min >= 1000 ? s.min / 1000 + "M" : s.min + "K"}+ · ${upT} · tap a day for its numbers</div>${leg}`;
    if (FS.err) h += `<div class="fs-msg">${FS.err}</div>`;
    else if (!D) h += `<div class="fs-msg">Loading…</div>`;
    else {
      h += s.chart === "bull" ? fsSvgBull(D.days, on) : fsSvgSide(D.days, on);
      const r = D.days.find(x => x.date === FS.sel);
      if (r) { const [a, b] = fsDay(r.date), today = r.date === todayET();
        h += `<div class="fs-day"><b class="y">${a} ${b}${r.half ? " (half day)" : ""}${today ? " so far" : ""}</b> · ` + (!r.logged ? `not logged: ${D.first ? `the ${D.sym} trade log began ${fsDay(D.first).join(" ")}` : `the bot doesn't log ${D.sym}`}` : !r.n ? "no trades that pass these settings" :
          `calls bought <b class="g">${fsM(r.cb)}</b> · puts sold <b class="g">${fsM(r.ps)}</b> · puts bought <b class="r">${fsM(r.pb)}</b> · calls sold <b class="r">${fsM(r.cs)}</b> · net <b class="${fsNet(r) >= 0 ? "g" : "r"}">${fsSg(fsNet(r))}</b> · ${r.n} trades`) + `</div>`; }
      const L = D.days.filter(x => x.logged), tot = k => L.reduce((a, x) => a + x[k], 0), all = FS_SIDES.reduce((a, k) => a + tot(k[0]), 0);
      if (all > 0) h += `<table class="fs-tb"><tr><th>${L.length}-day total</th><th>$</th><th>share</th></tr>` + FS_SIDES.map(k => `<tr><td><i style="background:${k[2]}"></i>${k[1]}</td><td>${fsM(tot(k[0]))}</td><td>${Math.round(100 * tot(k[0]) / all)}%</td></tr>`).join("")
        + `<tr><td><b>Net bull − bear</b></td><td class="${tot("cb") + tot("ps") - tot("pb") - tot("cs") >= 0 ? "g" : "r"}"><b>${fsSg(tot("cb") + tot("ps") - tot("pb") - tot("cs"))}</b></td><td></td></tr></table>`;
      const miss = D.days.filter(x => !x.logged).length;
      h += `<div class="fs-n">${miss ? D.first ? `${miss} of ${D.days.length} days are before the ${D.sym} trade log began (${fsDay(D.first).join(" ")}), so they have no bars. ` : `The bot doesn't log ${D.sym}, so no day has bars. ` : ""}Single-leg trades only; trades at the mid count for neither side.${S.day === todayET() ? " Today refreshes every 2 min while this is open." : ""}</div>`;
    }
  }
  h += `</div>`;
  for (const t of [FS.open ? el : null, dk]) if (t && t.dataset.h !== h) { t.innerHTML = h; t.dataset.h = h; }
}
window.huntPaint = (P, c, m) => {
  const d = P.d; if (!HU_ON() || !HUNT.on || !d || !d.g0 || !P.bars.length) return;
  const H = huSeries(d), ts = P.ch.timeScale(), barW = Math.max(2, ts.options().barSpacing || 6), i = huIdx(P), Y = k => P.se.priceToCoordinate(k);
  // the three lanes go in their own strip under the chart (never over the candles)
  let cv = P.el.querySelector(".hu-ln");
  if (!cv) { cv = document.createElement("canvas"); cv.className = "hu-ln"; P.el.querySelector(".ch").after(cv); }
  const mode = HUNT.lanes === "old" ? "old" : HUNT.lanes === "strip" ? "strip" : "none";   // v6.49 lane style
  cv.style.display = mode === "none" ? "none" : ""; huStripRead(P, mode);
  if (mode === "strip" && !cv.onclick) cv.onclick = ev => huStripTap(P, ev);
  const dpr = window.devicePixelRatio || 1, W = P.el.querySelector(".ch").clientWidth, LH = mode === "strip" ? 24 : 46;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(LH * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(LH * dpr); cv.style.width = W + "px"; cv.style.height = LH + "px"; }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, LH);
  const lane = [3, 13, 35], x1 = 40; let anyN = false; const runs = [];
  P.stripX = [];
  if (mode === "none") { /* nothing to draw under the chart */ }
  else if (mode === "strip") {
    for (const b of P.bars) {
      const x = ts.timeToCoordinate(b.time); if (b.last > i || x == null || x < 4 || x > m.width) continue;
      const st = huWhere(P, b.last), w = Math.max(1, barW - 1); g.fillStyle = st.col; g.fillRect(x - barW / 2, 3, w, 18); P.stripX.push([x, b.last]);
    }
  } else
  for (const b of P.bars) {
    const x = ts.timeToCoordinate(b.time); if (b.last > i) continue; if (!anyN && H.ev[b.last].C >= 0 && huDna(P.sym, d.k[H.ev[b.last].C])) anyN = true; if (x == null || x < x1 || x > m.width) continue;
    const e = H.ev[b.last], px = d.P[b.last], mid = e.eq != null && Math.abs(px - e.eq) < HU.edge;
    const dc = e.C >= 0 ? d.k[e.C] - px : 99, df = e.F >= 0 ? px - d.k[e.F] : 99, up = dc <= df, j = up ? e.C : e.F, edge = !mid && Math.min(dc, df) <= HU.edge;
    const tn = edge ? Math.max(1, (up ? e.tc : e.tf) + (Math.min(dc, df) <= HU.touch ? 0 : 1)) : 0, N = j >= 0 ? huDna(P.sym, d.k[j]) : null;
    const w = Math.max(1, barW - 1), x0 = x - barW / 2;
    g.fillStyle = mid ? "#a16207" : edge ? (N?.st === "CHURNING" ? "#fbbf24" : tn <= 2 ? "#22c55e" : "#fb923c") : "#111827"; g.fillRect(x0, lane[0], w, 8);
    if (N) { anyN = true; g.fillStyle = HU_COL[N.st]; g.fillRect(x0, lane[1], w + 1, 18); const r = runs[runs.length - 1]; if (r && r.st === N.st && x0 - r.x1 < barW * 1.5) r.x1 = x0 + w; else runs.push({ st: N.st, x0, x1: x0 + w }); }
    g.fillStyle = e.net < 0 ? "#38bdf8" : "#a78bfa"; g.fillRect(x0, lane[2], w, 8);
  }
  if (mode === "old") {
  g.font = "700 8px Roboto Mono, monospace"; g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = "#94a3b8";
  ["TOUCH", "DNA", "γ"].forEach((t, r) => g.fillText(t, 3, lane[r] + (r === 1 ? 9 : 4.5)));
  g.font = "900 9.5px Roboto Mono, monospace"; g.textAlign = "center"; g.fillStyle = "#000";
  for (const r of runs) { const t = HU_VERD[r.st][0]; if (r.x1 - r.x0 >= g.measureText(t).width + 6) g.fillText(t, (r.x0 + r.x1) / 2, lane[1] + 9.5); }
  g.textAlign = "left"; g.font = "700 8px Roboto Mono, monospace"; g.fillStyle = "#94a3b8";
  if (!anyN) { g.fillStyle = "#64748b"; g.fillText(!LIVE ? "no DNA: server not reached on this device" : HUNT.dnaErr[P.sym] ? `no DNA: ${HUNT.dnaErr[P.sym]}` : "no DNA saved for this day", x1, lane[1] + 9); }
  }
  c.save();
  if (false) {   // v6.49 gamma badge: moved to the strip above the chart in v6.51
    const pos = H.ev[i].net > 0, t = pos ? "+γ CHOP" : "−γ TREND";
    c.font = "900 10.5px Roboto Mono, monospace"; c.textAlign = "left"; c.textBaseline = "middle"; const w = c.measureText(t).width + 10;
    c.fillStyle = pos ? "#a78bfa" : "#38bdf8"; c.beginPath(); c.roundRect ? c.roundRect(6, 6, w, 17, 4) : c.rect(6, 6, w, 17); c.fill();
    c.fillStyle = "#000"; c.fillText(t, 11, 15);
  }
  huBadges(P, i, H);
  if (window.botPaint) try { botPaint(P, c, m, i); } catch (e) { console.warn("bot chart", e); }
  if (window.botFlagPaint) try { botFlagPaint(P, c, m, i); } catch (e) { console.warn("flags chart", e); }   // v6.77 ⚑ flags, RELOAD, TRIM   // v6.76 📡 OI labels (strike flow is in the ladder)
  // the day's touch plays so far: ▲ / ▼ at the entry, ✓ or × once it ended (v6.74: only with ENTRY MARKS on in MORE)
  c.font = "800 11px Roboto Mono, monospace"; c.textAlign = "center";
  if (HUNT.marks) for (const p of H.plays) {
    if (p.i > i) continue;
    const t = d.T[p.i] - (d.T[p.i] % (S.tf * 60)), x = ts.timeToCoordinate(t), y = Y(p.entry); if (x == null || y == null) continue;
    const done = p.res && p.x <= i, col = done ? (p.res === "TARGET" ? "#22c55e" : "#fb923c") : "#e2e8f0";
    c.fillStyle = col; c.fillText((p.side > 0 ? "▲" : "▼") + p.tap + (done ? (p.res === "TARGET" ? "✓" : "×") : ""), x, y + (p.side > 0 ? 12 : -10));
  }
  // the play now: entry, stop and target lines from the live edge, labels tucked left of the DNA rings
  const T = huTicket2(P, i), last = P.bars[P.bars.length - 1], xn = ts.timeToCoordinate(last.time), xr = m.width - 66;
  if (HUNT.marks && T.dir && xn != null) {
    const used = [];
    [[T.node, "#facc15", [], "IN"], [T.tgt, "#22c55e", [4, 3], "TGT"], [T.stop, "#fb923c", [4, 3], "STOP"]].forEach(([k, col, dash, lab]) => {
      const y = Y(k); if (y == null) return;
      c.strokeStyle = col; c.lineWidth = 1.2; c.setLineDash(dash); c.beginPath(); c.moveTo(xn, y); c.lineTo(xr, y); c.stroke(); c.setLineDash([]);
      let ly = y - 7; while (used.some(u => Math.abs(u - ly) < 11)) ly -= 11; used.push(ly);   // never stack two labels
      c.font = "800 9px Roboto Mono, monospace"; c.textAlign = "right"; const t = `${lab} ${fmtK(k)}`, w = c.measureText(t).width;
      c.fillStyle = "rgba(0,0,0,.75)"; c.fillRect(xr - w - 4, ly - 6, w + 4, 11); c.fillStyle = col; c.fillText(t, xr - 2, ly);
    });
  }
  // 🧬 one verdict icon per node, right-aligned at the edge (✓ holds · • OK · ✗ skip · − weak)
  // v6.76 (Jardey 12-29: "should have their own little column so that it doesn't cover anything"): the icons sit in a
  // skinny 18px column at the right edge; the GexVex ladder ends left of it (orbs.js x0)
  c.fillStyle = "rgba(8,12,20,.94)"; c.fillRect(m.width - 18, 0, 18, m.height); c.fillStyle = "#1e293b"; c.fillRect(m.width - 18, 0, 1, m.height);
  c.font = "900 11px Roboto Mono, monospace"; c.textAlign = "right"; c.textBaseline = "middle";
  for (const n of nodesAt(d, i)) {
    const N = huDna(P.sym, n.k), y = Y(n.k); if (!N || y == null) continue;
    // v6.76 (Jardey 12-29): just the icon, ✓ holds · • OK · ✗ skip · − weak; v6.86 the 📈 CHART header shows the same icons
    const t = HU_ICON[N.st], cx = m.width - 8.5;
    c.fillStyle = HU_COL[N.st]; c.beginPath(); c.arc(cx, y, 7, 0, 2 * Math.PI); c.fill();
    c.font = "900 10px Roboto Mono, monospace"; c.fillStyle = "#000"; c.textAlign = "center"; c.fillText(t, cx, y + 0.5); c.textAlign = "right";
    // v6.76: the 🌊 lean box that sat left of the tag is gone; the flow bar under each ladder bar shows it
  }
  // v7.17 GATE chip beside the King at the live edge: "♛ 7300 GATE · 7250 behind" (tap it in the header for the sheet)
  const gt = huGate(d)[i], gy = gt ? Y(gt.k) : null;
  if (gt && gy != null) {
    const t = `♛ ${fmtK(gt.k)} GATE · ${fmtK(gt.kb)} behind`; c.font = "800 10px Roboto Mono, monospace"; c.textBaseline = "middle";
    const w = c.measureText(t).width + 10, x = Math.max(4, m.width - 92 - w), y = Math.min(m.height - 9, Math.max(9, gy + (gt.kb < gt.k ? 12 : -12)));
    c.fillStyle = "#facc15"; c.beginPath(); c.roundRect ? c.roundRect(x, y - 8, w, 16, 4) : c.rect(x, y - 8, w, 16); c.fill();
    c.fillStyle = "#000"; c.textAlign = "left"; c.fillText(t, x + 5, y + 0.5);
  }
  if (GATE.open) huGateSheet(P);
  c.restore();
};


// ---- v6.44 📣 NARRATOR in PHX DNA: what the map and the DNA are doing, minute by minute, in plain words ----
// Built from the same series as the lanes, so it works the same live and in replay (only lines up to the minute on screen).
const NR = { cache: {} };
const nrK = k => fmtK(k);
function nrDnaWord(sym, k) { const N = huDna(sym, k); return N ? HU_WORD[N.st][0].slice(2).toLowerCase() : null; }
function nrDnaWhy(st) { return { LOADING: "new contracts kept opening there, bounces held more often", DRIFTING: "it only moved with price and time", CHURNING: "it was traded through, bounces there mostly failed", FADING: "it has been shrinking and may give way" }[st] || ""; }
function huNarr(P) {
  const d = P.d, key = P.sym + d.date + "|" + d.T.length + "|" + (HUNT.ftight ? "T" : "N") + (HUNT.rflt ? "R" : "A") + HUNT.churn + (HUNT.fon ? "f" + (HUNT.flow[P.sym + "|" + S.day]?.n || 0) : "") + "|" + (HUNT.day[P.sym + "|" + S.day] ? 1 : 0) + (HUNT.dna[P.sym] ? 1 : 0);
  if (NR.cache[P.sym] && NR.cache[P.sym].key === key) return NR.cache[P.sym].v;
  const H = huSeries(d), ev = H.ev, n = ev.length, out = [], k = j => j >= 0 ? d.k[j] : null, hold = 10;
  const say = (i, tone, head, body) => out.push({ i, t: hm(d.T[i]), tone, head, body });
  const dnaTxt = kk => { const N = huDna(P.sym, kk); return N ? ` (${HU_VERD[N.st][0]}, ${HU_WORD[N.st][0].slice(2).toLowerCase()}: ${nrDnaWhy(N.st)})` : ""; };
  // the open
  const e0 = ev[0];
  say(0, "#94a3b8", `Open ${d.P[0].toFixed(2)}`, `King ${nrK(k(e0.K))}${dnaTxt(k(e0.K))}. Ceiling ${e0.C >= 0 ? nrK(k(e0.C)) : "none near"}, floor ${e0.F >= 0 ? nrK(k(e0.F)) : "none near"}. ${e0.net < 0 ? "Dealers are short gamma, so moves can run." : "Dealers are long gamma, so expect chop between the nodes."}`);
  let K = e0.K, net = Math.sign(e0.net), lastMid = null; const SD = huSteady(d), seen = {};
  let i30 = 0; while (i30 + 1 < n && d.T[i30 + 1] - d.T[0] < 30 * 60) i30++;
  // v6.49 🌊 flow at the new edge, and one line when a strike near price passes $1M net one way
  const nrFlow = (kk, i, upMove) => { const m = huMeter(huFlowAt(P.sym, kk, huMin(d, i))), L = huLean(m); if (!L) return "";
    return ` 🌊 Flow at ${nrK(kk)}: ${L[0]} ${m > 0 ? "+" : ""}${m}${L[0] === "FLAT" ? ", no lean." : (L[0] === "BULL") === upMove ? ", agrees." : ", disagrees."}`; };
  const FL = HUNT.fon ? HUNT.flow[P.sym + "|" + S.day] : null, bigSaid = {}; let bigLast = -99;
  const nrPos = i => { const m = Math.min(i, i30); let p = 0; for (let j = 0; j <= m; j++) if (ev[j].net > 0) p++; return p * 2 >= m + 1; };   // gamma read from the first 30 min (so far)
  for (let i = 1; i < n; i++) {
    const e = ev[i], px = d.P[i];
    // a new King that holds 5 minutes
    if (e.K >= 0 && e.K !== K && i >= hold && ev.slice(i - hold + 1, i + 1).every(x => x.K === e.K)) {
      say(i, "#facc15", `King moved ${nrK(k(K))} → ${nrK(k(e.K))}`, `The biggest node is now ${nrK(k(e.K))}${dnaTxt(k(e.K))}. ${k(e.K) > px ? "It sits above price and can pull it up." : "It sits below price and can pull it down."}`);
      K = e.K;
    }
    // gamma regime flip that holds 5 minutes
    const sg = Math.sign(e.net);
    if (sg && sg !== net && i >= hold && ev.slice(i - hold + 1, i + 1).every(x => Math.sign(x.net) === sg)) {
      say(i, sg < 0 ? "#38bdf8" : "#a78bfa", sg < 0 ? "Gamma flipped negative" : "Gamma flipped positive", sg < 0 ? "Dealers now chase price, so moves can run further than usual." : "Dealers now lean against price, so expect it to stall at the nodes.");
      net = sg;
    }
    // the middle (held 3 minutes) and the steady ceiling / floor (held 5 minutes); no repeat of the same note within 30 minutes
    const sd = SD[i], sp = SD[i - 1];
    const pos = nrPos(i);   // v6.48 With the regime: positive gamma at the open shows ceiling roll-ups only, negative shows floor roll-downs only
    if (sd.mid != null && sp.mid == null && !(lastMid && lastMid.k === sd.mid && i - lastMid.i < 30)) { say(i, "#facc15", `In the middle at ${px.toFixed(2)}`, `Halfway between the two biggest nodes (${nrK(sd.mid)}). Nothing to trade here: Glitch skips the middle.`); lastMid = { k: sd.mid, i }; }
    if (sd.C !== sp.C && sd.C >= 0 && sp.C >= 0 && !(seen["C" + sd.C] && i - seen["C" + sd.C] < 30)) { const dn = k(sd.C) < k(sp.C); if (!HUNT.rflt || (pos && !dn)) say(i, dn ? "#f87171" : "#4ade80", `Ceiling ${dn ? "rolled down" : "rolled up"} ${nrK(k(sp.C))} → ${nrK(k(sd.C))}`, (dn ? "Sellers are pushing the lid lower." : "Buyers are lifting the lid; the move up has room.") + nrFlow(k(sd.C), i, !dn)); seen["C" + sd.C] = i; }
    if (sd.F !== sp.F && sd.F >= 0 && sp.F >= 0 && !(seen["F" + sd.F] && i - seen["F" + sd.F] < 30)) { const up = k(sd.F) > k(sp.F); if (!HUNT.rflt || (!pos && !up)) say(i, up ? "#4ade80" : "#f87171", `Floor ${up ? "rolled up" : "rolled down"} ${nrK(k(sp.F))} → ${nrK(k(sd.F))}`, (up ? "Buyers are raising the floor under price." : "The floor is giving way lower.") + nrFlow(k(sd.F), i, up)); seen["F" + sd.F] = i; }
    if (FL && i % 3 === 0 && i - bigLast >= 15) for (const kk in FL.by) { const kn = +kk; if (bigSaid[kn] || Math.abs(kn - px) > 10 || i - bigLast < 15) continue;
      const f = huFlowAt(P.sym, kn, huMin(d, i)), net = f ? f[0] - f[1] : 0, m = huMeter(f);
      if (Math.abs(net) >= 1000 && Math.abs(m) >= 40) { bigSaid[kn] = 1; bigLast = i; const bull = net > 0;
        say(i, "#67e8f9", `🌊 Big ${bull ? "buying" : "selling"} at ${nrK(kn)}`, `${bull ? "Calls bought and puts sold" : "Puts bought and calls sold"} there: $${(f[0] / 1000).toFixed(1)}M bull vs $${(f[1] / 1000).toFixed(1)}M bear so far today.`); } }
  }
  // touch plays and how they ended
  for (const p of H.plays) {
    const N = huDna(P.sym, p.k), edge = p.side < 0 ? "ceiling" : "floor";
    if (N && N.st === "CHURNING") say(p.i, "#fbbf24", `Touch ${p.tap} on ${edge} ${nrK(p.k)}: skip`, `It's churning (traded through lately), and bounces there mostly failed.`);
    else if (p.tap >= 3) continue;
    else say(p.i, p.side < 0 ? "#fb923c" : "#22c55e", `${p.side < 0 ? "SHORT ▼" : "LONG ▲"} off ${nrK(p.k)} · touch ${p.tap}`, `Price touched the ${edge}${N ? ` (${HU_VERD[N.st][0]}: ${HU_VERD[N.st][1]})` : ""}. Stop ${nrK(p.stop)}, target ${nrK(p.tgt)}, the next big node.`);
    if (p.res && !(N && N.st === "CHURNING")) say(p.x, p.res === "TARGET" ? "#22c55e" : "#fb923c", p.res === "TARGET" ? `✓ Target ${nrK(p.tgt)} hit` : `× Stopped at ${nrK(p.stop)}`, `${p.res === "TARGET" ? "+" : "−"}${Math.abs((p.res === "TARGET" ? p.tgt : p.stop) - p.entry).toFixed(2)} from the ${p.entry.toFixed(2)} entry.`);
  }
  out.sort((a, b) => a.i - b.i);
  NR.cache[P.sym] = { key, v: out }; return out;
}
window.setFtight = v => { HUNT.ftight = !!v; try { localStorage.setItem("ph_ftight", v ? "1" : "0"); } catch (e) {}
  for (const k in HUNT.cache) { const c = HUNT.cache[k]; if (c && c.v) delete c.v.st; } NR.cache = {}; rows(); PANES.forEach(P => huntCard(P)); };
window.setRflt = v => { HUNT.rflt = !!v; try { localStorage.setItem("ph_rflt", v ? "1" : "0"); } catch (e) {} NR.cache = {}; rows(); PANES.forEach(P => huntCard(P)); };
const huSet = (k, ls, v) => { HUNT[k] = v; try { localStorage.setItem(ls, String(v)); } catch (e) {} NR.cache = {}; rows(); PANES.forEach(P => { huntCard(P); P.prim?.req && P.prim.req(); }); };
window.setFlowOn = v => huSet("fon", "ph_flow", v ? 1 : 0);
window.setLanes = v => huSet("lanes", "ph_lanes", v);
window.setChurn = v => huSet("churn", "ph_churn", +v);
window.setMarks = v => huSet("marks", "ph_marks", v ? 1 : 0);
window.nrToggle = () => { HUNT.nr = !HUNT.nr; try { localStorage.setItem("ph_narr", HUNT.nr ? "1" : "0"); } catch (e) {} PANES.forEach(P => huntCard(P)); };
// v6.66 🧬 PHX DNA panes: the narrator has a pane of its own (.nrw); there it shows every note with no header of its own
// (the pane's header folds it) and no box to scroll inside, so the page scrolls as in v6.62
function huNrOut(P, i) {
  const w = P.el.querySelector(".nrw"); if (!w) return nrHtml(P, i);
  const h = nrHtml(P, i, true); if (w.dataset.h !== h) { w.innerHTML = h; w.dataset.h = h; } return "";
}
function nrHtml(P, i, bare) {
  if (typeof botHtml === "function") return botHtml(P, i, bare);   // v6.74 📡 BOT replaces the narrator's notes
  const L = huNarr(P).filter(x => x.i <= i), last = L[L.length - 1];
  if (bare) return !last ? `<div class="nr-none">No notes yet${S.rp ? " at this minute" : " today"}.</div>`
    : `<div class="nr">` + L.slice().reverse().map((x, j) => `<div class="nr-l${j ? "" : " now"}"><em>${x.t}</em><div><b style="color:${x.tone}">${x.head}</b><span>${x.body}</span></div></div>`).join("") + `</div>`;
  if (!last) return "";
  if (!HUNT.nr) return `<button class="nr-off" onclick="nrToggle()">📣 NARRATOR · ${last.t} ${last.head} · show ▾</button>`;
  return `<div class="nr"><div class="nr-h"><b>📣 NARRATOR</b><i>${L.length} notes${S.rp ? " so far" : " today"}</i><button onclick="nrToggle()" aria-label="Hide the narrator">▴</button></div>`
    + L.slice().reverse().map((x, j) => `<div class="nr-l${j ? "" : " now"}"><em>${x.t}</em><div><b style="color:${x.tone}">${x.head}</b><span>${x.body}</span></div></div>`).join("") + `</div>`;
}
// ---- v6.59 🔮 CRYSTAL BALL on the card (Jardey 12-28: "a little crystal ball on the top right corner of the watch card.
// When you click it ... analysis is performed on the probabilities and the different paths to each card"; picked A,
// odds on the card). For the King, ceiling and floor on the card: the odds price touches each (within $0.35) in the next
// 30 min or hour, which edge comes first, the walls on the way, and how bounces off that kind of node went.
// Odds = 2·(1 − Φ((distance − 0.35) / (σ·f·√minutes))), σ = the last 30 minutes' price moves (2-min steps, RMS per √min),
// f = 0.80 for 30 min, 0.75 for 1 hr (fitted on Dec 2-15). Checked on Dec 16-24 (7 days, 919 node checks): said
// 19/40/60/80/96% → came 18/43/53/72/83% in 30 min, so the card shows 85% at most. Odds to the close tested poorly and
// are left out. Which first = floor distance ÷ (ceiling + floor distance): came 22/53/74% when it said 23/51/78%,
// right side 65% (17 days). Only minutes up to the one on screen are used, so a replay never sees what came later.
// Research: gexvex-research/crystal-watch (paths.py, rv.py).
const CBW = { f: { 30: 0.8, 60: 0.75 }, touch: 0.35, look: 1800, half: ["2026-11-27", "2026-12-24", "2027-11-26", "2027-12-24"] };
HUNT.cb = (() => { try { return localStorage.getItem("ph_cbw") === "1"; } catch (e) { return false; } })();
HUNT.cbH = (() => { try { return +(localStorage.getItem("ph_cbw_h") || 30); } catch (e) { return 30; } })();
HUNT.cbSel = null;
const cbwPhi = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x / 2);
  return 0.5 * (1 + (x < 0 ? -y : y)); };
function cbwVol(d, i) {   // RMS price move per √minute over the last 30 min, on steps of 2+ minutes (as tested)
  let s = 0, last = i, n = 0;
  for (let j = i - 1; j >= 0 && d.T[i] - d.T[j] <= CBW.look; j--) {
    if (d.T[last] - d.T[j] < 110) continue;
    s += (d.P[last] - d.P[j]) ** 2; last = j; n++;
  }
  const mins = (d.T[i] - d.T[last]) / 60;
  return n >= 5 && mins >= 10 ? Math.sqrt(s / mins) : null;
}
function cbwOdds(dist, vol, mins) {
  if (dist <= CBW.touch) return 1;
  if (!vol || mins <= 0) return null;
  return 2 * (1 - cbwPhi((dist - CBW.touch) / (vol * mins ** 0.5)));
}
const cbwPct = p => p == null ? "—" : p >= 0.85 ? "85%+" : p < 0.005 ? "<1%" : Math.round(p * 100) + "%";
const CBW_BOUNCE = { LOADING: "Loading node: bounces off loading or steady nodes hit their target 10 of 26.",
  DRIFTING: "Steady node: bounces off steady or loading nodes hit their target 10 of 26.",
  CHURNING: "Churning node: bounces off churning nodes hit 5 of 28. Skip a bounce here.",
  FADING: "Fading node: bounces off fading nodes hit 9 of 25, and it may break." };
// v6.61 🔮 GLOW + ALERT (Jardey 12-28: "when the crystal ball ... gets to a certain amount of probability the logo lights
// up"; "an option to set it as an alert"; "there needs to be a minimum ATR. I'm not looking for 50 cent"; "It needs to
// have a minimum of $2"). The ball lights when the ceiling or floor is at least $G.dist from price and its odds of a
// touch in G.h minutes reach G.pct %. Tested on 17 stored SPY days (crystal-watch/scripts/glow.py): at $2+ and 60 % in
// 1 hr it lit on 2 of the 17 days; at $1.50+ and 50 % in 1 hr (the default) it lit on 12 days, ~23 alerts, touched 50 %. The phone alert is the bot's ph_odds rule
// (same math, phoenix_alerts.py), saved through the app like the 🔔 price alerts.
const CBW_GLOW0 = { pct: 50, h: 60, dist: 1.5, alert: false };   // Jardey 12-28 picked 50% in 1 hr, $1.50+
HUNT.glow = (() => { try { return { ...CBW_GLOW0, ...JSON.parse(localStorage.getItem("ph_cbg") || "{}") }; } catch (e) { return { ...CBW_GLOW0 }; } })();
function cbwGlow(P, i) {
  const G = HUNT.glow; if (!G.pct) return null;
  const d = P.d, e = huSeries(d).ev[i], px = d.P[i], h = G.h === 30 ? 30 : 60;
  const left = (CBW.half.includes(S.day) ? 13 : 16) * 60 - huMin(d, i), mins = Math.min(h, left), vol = cbwVol(d, i);
  if (mins <= 0 || !vol) return null;
  let best = null;
  for (const [role, j] of [["C", e.C], ["F", e.F]]) {
    if (j < 0) continue;
    const k = d.k[j], dist = Math.abs(k - px);
    if (dist <= CBW.touch || dist < G.dist) continue;
    const p = cbwOdds(dist, vol * CBW.f[h], mins);
    if (p != null && p * 100 >= G.pct && (!best || p > best.p)) best = { role, k, p, dist };
  }
  return best;
}
function cbwSave(send) {
  try { localStorage.setItem("ph_cbg", JSON.stringify(HUNT.glow)); } catch (e) {}
  const G = HUNT.glow, P = PANES[0];
  if (send && P) {
    if (window.parent === window) flash("Open TERMINAL from the app's tab to set phone alerts.");
    else window.parent.postMessage({ gexvex: "cb-alert", sym: P.sym, on: !!(G.alert && G.pct), pct: G.pct || 60, mins: G.h, dist: G.dist }, location.origin);
  }
  PANES.forEach(P2 => huntCard(P2));
}
window.cbwGset = (k, v) => { HUNT.glow[k] = v; cbwSave(HUNT.glow.alert); };
window.cbwAlert = () => {
  if (!HUNT.glow.alert && !(typeof SRV === "function" && SRV())) { flash("Set up the live server in Settings first: phone alerts come from it."); return; }
  if (!HUNT.glow.pct) { flash("Pick an odds level first: the alert uses the same setting as the glow."); return; }
  HUNT.glow.alert = !HUNT.glow.alert; cbwSave(true);
  if (HUNT.glow.alert) agLoad().then(() => { PANES.forEach(P => huntCard(P)); if (agBad()) flash("Saved, but your phone won't buzz yet: see the warning under the switch."); });
};
function cbwSettings(P, i) {
  const G = HUNT.glow, seg = (k, opts) => `<span class="cbw-s">${opts.map(([v, t]) => `<button class="${G[k] === v ? "on" : ""}" onclick="cbwGset('${k}',${v})">${t}</button>`).join("")}</span>`;
  return `<div class="cbw-g"><div class="cbw-gh">THE BALL LIGHTS UP WHEN THE CEILING OR FLOOR IS</div>`
    + `<div class="cbw-gr"><span>ODDS AT LEAST</span>${seg("pct", [[50, "50%"], [60, "60%"], [70, "70%"], [80, "80%"], [0, "OFF"]])}</div>`
    + `<div class="cbw-gr"><span>TO TOUCH WITHIN</span>${seg("h", [[30, "30 MIN"], [60, "1 HR"]])}</div>`
    + `<div class="cbw-gr"><span>AND AWAY AT LEAST</span>${seg("dist", [[1.5, "$1.50"], [2, "$2"], [3, "$3"]])}</div>`
    + `<div class="cbw-gr"><span>ALERT MY PHONE TOO</span><button class="cbw-tg${G.alert && G.pct ? " on" : ""}" onclick="cbwAlert()" aria-label="Phone alert ${G.alert && G.pct ? "on" : "off"}"><i></i></button></div>`
    + (G.alert && G.pct ? agHtml() : "")
    + `<div class="cbw-t">On 17 stored days, 50% in 1 hr and $1.50+ away lit on 12 days (about 23 alerts), and price touched the edge 50% of the time. Lit means a touch is likely, not that the bounce works.</div></div>`;
}
// v6.94 in TERMINAL the crystal ball is a pane of its own (🔮 CRYSTAL BALL, dpanes.js): the 🔮 opens, folds or unfolds it
const cbOpen = () => DNA_TAB ? typeof dpShown === "function" && dpShown("cb") : HUNT.cb;
window.cbwTog = () => {
  if (DNA_TAB && typeof DP !== "undefined" && window.dpFold) {
    if (!DP.on.cb) dpOn("cb", 1); else dpFold("cb");
    if (cbOpen()) { const P = PANES[0]; P && P.el.querySelector('.dp[data-k="cb"]')?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    return;
  }
  HUNT.cb = !HUNT.cb; if (HUNT.cb && typeof DP !== "undefined" && DP.fold && DP.fold.chart && window.dpFold) dpFold("chart");   // v6.88 it opens under the chart, so a folded chart opens too
  try { localStorage.setItem("ph_cbw", HUNT.cb ? "1" : "0"); } catch (e) {} PANES.forEach(P => huntCard(P)); };
window.cbwH = h => { HUNT.cbH = h; try { localStorage.setItem("ph_cbw_h", String(h)); } catch (e) {} PANES.forEach(P => huntCard(P)); };
window.cbwPick = r => { HUNT.cbSel = r; PANES.forEach(P => huntCard(P)); };
const CBW_ICON = `<svg width="24" height="24" viewBox="0 0 26 26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="13" cy="11" r="8"/><path d="M9 8.5a4.5 4.5 0 0 1 3-2.6"/><path d="M7 22h12l-1.6-3.6H8.6z"/></svg>`;
function cbwCalc(P, i) {   // v6.94 the odds per node, shared by the card and the pane's folded line
  const d = P.d, e = huSeries(d).ev[i], px = d.P[i], row = mat0(d, i), h = HUNT.cbH === 60 ? 60 : 30;
  const end = (CBW.half.includes(S.day) ? 13 : 16) * 60, left = end - huMin(d, i), mins = Math.min(h, left);
  const vol = cbwVol(d, i), sig = vol ? vol * CBW.f[h] : null;
  const kingG = Math.abs(row[e.K] || 0);
  const node = (role, j) => {
    if (j < 0) return null;
    const k = d.k[j], dist = Math.abs(k - px), N = huDna(P.sym, k), dir = k > px ? 1 : -1;
    const way = d.k.map((x, q) => [x, q]).filter(([x, q]) => (dir > 0 ? x > px + 0.15 && x < k - 0.15 : x < px - 0.15 && x > k + 0.15) && Math.abs(row[q] || 0) >= HU.minK * kingG)
      .sort((a, b) => dir * (a[0] - b[0]));
    return { role, j, k, dist, N, dir, way, p: left <= 0 ? null : cbwOdds(dist, sig, mins), p2: left <= 0 ? null : cbwOdds(dist, vol ? vol * CBW.f[h === 30 ? 60 : 30] : null, Math.min(h === 30 ? 60 : 30, left)) };
  };
  return { L: [node("K", e.K), node("C", e.C), node("F", e.F)].filter(Boolean), h, left, vol, px, row };
}
window.cbwRead = (P, i) => {   // the folded 🔮 pane's one line: each node's odds to touch in 30 min (or 1 hr)
  if (!HU_ON() || !P || !P.d || !P.d.g0) return "";
  const { L, h, left, vol } = cbwCalc(P, i), RS = { K: "♛", C: "▲", F: "▼" }, gl = cbwGlow(P, i);
  if (left <= 0) return "session over: no odds";
  if (!vol) return "needs 10 minutes of prices first";
  const ord = ["C", "F", "K"].map(r => L.find(n => n.role === r)).filter(Boolean);
  return `${gl ? "✨ " : ""}${h === 30 ? "30 MIN" : "1 HR"} · ` + ord.map(n => `${RS[n.role]}${fmtK(n.k)} ${n.dist <= CBW.touch ? "AT IT" : cbwPct(n.p)}`).join(" · ");
};
window.cbwPane = P => {   // the 🔮 pane's body: the same card as under the chart, without its own 🔮 button
  if (!HU_ON() || !P || !P.d || !P.d.g0) return `<div class="dp-msg">The crystal ball needs the day's gamma map.</div>`;
  const i = huIdx(P), h = HUNT.cbH === 60 ? 60 : 30, wi = HUNT.cbView === "wi";
  const views = `<span class="cbw-s cbw-vw"><button class="${wi ? "" : "on"}" onclick="cbwView('odds')">ODDS</button><button class="${wi ? "on" : ""}" onclick="cbwView('wi')">WHAT IF</button></span>`;   // v7.05
  if (wi) return `<div class="hu cbw"><div class="hu-h">${views}</div>${cbwWhatIf(P)}</div>`;
  return `<div class="hu cbw"><div class="hu-h">${views}<span class="hu-v cbw-v">${hm(P.d.T[i])} ET</span>`
    + `<span class="cbw-s"><button class="${h === 30 ? "on" : ""}" onclick="cbwH(30)">30 MIN</button><button class="${h === 60 ? "on" : ""}" onclick="cbwH(60)">1 HR</button></span></div>`
    + cbwHtml(P, i) + cbwSettings(P, i) + `</div>`;
};
// ---- v7.05 🔮 WHAT IF (Jardey 12-30: "a bullish or bearish projection: above x it projects a snapshot of what the gamma
// grows to if price reaches x$, and vice versa for bearish ... spy moves $4, what would the gamma look like"; picked
// mock-up C "one map, $1 steps"). The bot's 5-min chain read (/api/crystal: OI + IV per strike, nearest expiry) re-priced
// at price ± $1 steps: solid bars = the map there, dashed = the map now, the γ flip line, +γ CHOP / −γ TREND, King and
// walls. Same open interest and IV as the read, so it can't see new trades. A side with no IV borrows the other side's
// at that strike, so in-the-money puts above price count once price climbs to them.
HUNT.cbView = (() => { try { return localStorage.getItem("ph_cbw_view") === "wi" ? "wi" : "odds"; } catch (e) { return "odds"; } })();
HUNT.cbMv = 0;
// v7.17 TODAY + NEXT 3 (Jardey 1-1: the two-map ladder "with the crystal ball what if so we can mock up price moves for the
// next expiries and see which ones grow"; picked "Build both"): the same chain read's next 3 expiries, re-priced at the
// same price with their own OI and IV, stacked by colour on each strike; a box says which expiry's nodes grow there.
HUNT.cbNx = (() => { try { return localStorage.getItem("ph_cbw_nx") === "1"; } catch (e) { return false; } })();
const CBW_NXC = ["#e2e8f0", "#22d3ee", "#4ade80", "#c084fc"];
const CBWI = { max: 10, rows: 21 };
const cbwRepaint = () => PANES.forEach(P => { huntCard(P); if (typeof dpDocks === "function") dpDocks(P); });
window.cbwView = v => { HUNT.cbView = v === "wi" ? "wi" : "odds"; try { localStorage.setItem("ph_cbw_view", HUNT.cbView); } catch (e) {} cbwRepaint(); };
window.cbwNx = v => { HUNT.cbNx = !!v; try { localStorage.setItem("ph_cbw_nx", v ? "1" : "0"); } catch (e) {} cbwRepaint(); };
window.cbwMv = d => { HUNT.cbMv = d === 0 ? 0 : Math.max(-CBWI.max, Math.min(CBWI.max, HUNT.cbMv + d)); cbwRepaint(); };
// v7.06 (Jardey 12-30 evening: "What if isn't backfilling previous data or even showing current data"): the map is
// now read for the day and minute on screen (/api/crystal?date=&t=, the chain read at or before that minute; an older
// bot answers the day's last read), and the time left on the contracts comes from that minute, not from when the read
// was taken. After the close (or before the next read) it shows the next session's expiry as at its open. A failed or
// empty load waits a minute before it tries again, instead of asking the server on every redraw.
const WI = { c: {}, busy: {} };
const cbwHm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const cbwDayN = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
const cbwEnd = day => (CBW.half.includes(day) ? 13 : 16) * 60;
function cbwLoadWi(sym, day, t5, ttl) {   // one fetch per ticker, day and 5-min slot; a miss is retried after 60 s, live reads every ttl
  const key = `${sym}|${day}|${t5}`, got = WI.c[key];
  if (got && Date.now() - got.at < (got.snap ? ttl || 864e5 : 60000)) return got;
  if (WI.busy[key] || !SRV()) return got || null;
  WI.busy[key] = 1;
  const one = async q => { const r = await fetch(api("/api/crystal", q), { cache: "no-store" }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const j = await r.json(); return j && j.exps && j.exps.length ? j : null; };
  (async () => {
    let snap = null, err = "";
    try {
      snap = await one(`&sym=${encodeURIComponent(sym)}&date=${day}&t=${t5}`);
      if (!snap) snap = await one(`&sym=${encodeURIComponent(sym)}`);   // nothing that day: the newest read there is
      if (snap && snap.date && snap.date > day) snap = null;            // never a later day's positions on a past day
      if (!snap) err = `No chain read for ${sym} yet. The bot reads SPY, QQQ and IWM every 5 min in market hours.`;
    } catch (e) { err = "Couldn't reach the server: " + e.message; }
    WI.c[key] = snap || !WI.c[key] || !WI.c[key].snap ? { snap, err, at: Date.now() } : { ...WI.c[key], at: Date.now() }; delete WI.busy[key]; cbwRepaint();
  })();
  return got || null;
}
function cbwPlan(sn, day, m) {   // which expiry and how long it has left, as of `day` at minute `m` ET
  const ex = (sn.exps || []).filter(e => e.exp && e.k && e.k.length), open = m < cbwEnd(day) - 1;
  const e = open ? ex.find(x => x.exp >= day) : ex.find(x => x.exp > day);
  if (!e) return null;
  const from = open ? [day, Math.max(m, 570)] : [e.exp, 570];   // after the close: the next session's open
  const mins = (cbwDayN(e.exp) - cbwDayN(from[0])) * 1440 + cbwEnd(e.exp) - from[1];
  return { e, t: Math.max(mins, 60) / 525600, next: !open, at: from };
}
function cbwGexAt(pl, px) {   // {strike: GEX $ per 1% move} with price at px; calls +, puts −
  const out = {}, e = pl && pl.e; if (!e) return out;
  e.k.forEach((k, j) => { const ic = e.ic[j] || e.ip[j], ip = e.ip[j] || e.ic[j], m = 100 * px * px * 0.01; let g = 0;
    if (e.c[j] && ic) g += cbGamma(px, k, pl.t, ic) * e.c[j] * m;
    if (e.p[j] && ip) g -= cbGamma(px, k, pl.t, ip) * e.p[j] * m;
    out[k] = g; });
  return out;
}
const cbwSum = g => Object.values(g).reduce((a, b) => a + b, 0);
function cbwNext(sn, pl, n) {   // v7.17 the next n expiries after pl's, with time left from the same minute
  const from = pl.at, out = [];
  for (const e of (sn.exps || []).filter(x => x.exp && x.k && x.k.length && x.exp > pl.e.exp).sort((a, b) => a.exp < b.exp ? -1 : 1).slice(0, n)) {
    const mins = (cbwDayN(e.exp) - cbwDayN(from[0])) * 1440 + cbwEnd(e.exp) - from[1];
    out.push({ e, t: Math.max(mins, 60) / 525600, next: pl.next, at: from });
  }
  return out;
}
const cbwGexAll = (pls, px) => { const out = {}; pls.forEach(q => { const g = cbwGexAt(q, px); for (const k in g) out[k] = (out[k] || 0) + g[k]; }); return out; };
function cbwFlip(pl, lo, hi) {   // prices where the whole map's gamma changes sign, scanned every 10 cents (v7.17: pl may be a list)
  const out = []; let pp = null, pv = null;
  for (let x = lo; x <= hi + 1e-9; x += 0.1) { const v = cbwSum(Array.isArray(pl) ? cbwGexAll(pl, x) : cbwGexAt(pl, x)); if (pv != null && pv * v < 0) out.push(+(pp + 0.1 * Math.abs(pv) / (Math.abs(pv) + Math.abs(v))).toFixed(2)); pp = x; pv = v; }
  return out;
}
const cbwMoney = v => { const a = Math.abs(v), sg = v < 0 ? "−" : "+"; return a >= 1e9 ? `${sg}$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${sg}$${Math.round(a / 1e6)}M` : `${sg}$${Math.round(a / 1e3)}K`; };
function cbwWhatIf(P) {
  const sym = S.tri ? "SPY" : (P.sym || S.sym), d = P.d, i = huIdx(P), m = huMin(d, i), day = S.day || todayET();
  const live = day === todayET() && !S.rp, t5 = cbwHm(Math.min(m, cbwEnd(day)) - Math.min(m, cbwEnd(day)) % 5);
  const got = cbwLoadWi(sym, day, live ? "23:59" : t5, live ? 300000 : 0), sn = got && got.snap;
  if (!sn) return `<div class="cbw-l">${got && got.err ? esc(got.err) : "Loading the chain read…"}</div>`;
  const pl = cbwPlan(sn, day, m);
  if (!pl) return `<div class="cbw-l">The ${esc(sn.date || "")} chain read for ${esc(sym)} has no expiry left for ${day}.</div>`;
  const nx = HUNT.cbNx ? cbwNext(sn, pl, 3) : [], pls = [pl, ...nx];   // v7.17 TODAY + NEXT 3
  const now = d.P[i] > 0 ? d.P[i] : sn.spot, mv = HUNT.cbMv, px = now + mv;
  const E0 = pls.map(q => cbwGexAt(q, now)), E1 = mv ? pls.map(q => cbwGexAt(q, px)) : E0;
  const tot0 = {}, tot1 = {}; E0.forEach(g => { for (const k in g) tot0[k] = (tot0[k] || 0) + g[k]; }); E1.forEach(g => { for (const k in g) tot1[k] = (tot1[k] || 0) + g[k]; });
  const g0 = tot0, g1 = tot1, ks = Object.keys(g1).map(Number).sort((a, b) => a - b);
  if (!ks.length) return `<div class="cbw-l">No strikes in the ${esc(sn.date || "")} read for ${esc(sym)}.</div>`;
  const mid = (now + px) / 2; let win = ks.filter(k => k >= Math.min(now, px) - 7 && k <= Math.max(now, px) + 7);
  if (win.length > CBWI.rows) win = ks.slice().sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)).slice(0, CBWI.rows).sort((a, b) => a - b);
  if (win.length < 7) win = ks.slice().sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)).slice(0, 13).sort((a, b) => a - b);
  const big = Math.max(1, ...win.map(k => Math.max(Math.abs(g0[k] || 0), Math.abs(g1[k] || 0))));
  const tot = cbwSum(g1), king = cbwKingIn(g1, px), above = win.filter(k => k > px && g1[k] > 0).sort((a, b) => g1[b] - g1[a])[0], below = win.filter(k => k < px && g1[k] < 0).sort((a, b) => g1[a] - g1[b])[0];
  const flips = cbwFlip(nx.length ? pls : pl, win[0], win[win.length - 1]), flip = flips.sort((a, b) => Math.abs(a - px) - Math.abs(b - px))[0];
  const here = win.slice().sort((a, b) => Math.abs(a - px) - Math.abs(b - px))[0];
  const bar = (v, side, ghost) => { if (!v || (side === "l") !== (v < 0)) return ""; const w = Math.max(2, Math.round(100 * Math.abs(v) / big));
    return `<i class="${ghost ? "g" : v < 0 ? "n" : "p"}" style="width:${w}%"></i>`; };
  const stack = (k, side) => { let at = 0, h = "";   // v7.17 one segment per expiry, in that expiry's colour
    E1.forEach((g, q) => { const v = g[k] || 0; if (!v || (side === "l") !== (v < 0)) return; const w = 100 * Math.abs(v) / big; if (w < 0.5) return;
      h += `<i class="sx" style="${side === "l" ? "right" : "left"}:${at.toFixed(1)}%;width:${w.toFixed(1)}%;background:${CBW_NXC[q]}"></i>`; at += w; });
    return h; };
  const paint = (k, side) => nx.length ? stack(k, side) : bar(g1[k], side);
  const desc = win.slice().reverse();
  const rows = desc.map((k, q) => {
    const nx = desc[q + 1], fl = flip != null && nx != null && k > flip && nx < flip ? `<div class="cbwi-fl"><span></span><b>FLIP ${flip.toFixed(2)}</b></div>` : "";
    return `<div class="cbwi-r"><b class="${k === here ? "px" : k === king ? "kg" : ""}">${k === here ? "● " : ""}${fmtK(k)}${k === king ? "♛" : ""}</b>`
      + `<span class="l">${mv ? bar(g0[k], "l", 1) : ""}${paint(k, "l")}</span><span class="ax"></span><span class="r">${mv ? bar(g0[k], "r", 1) : ""}${paint(k, "r")}</span></div>` + fl;
  }).join("");
  const up = mv > 0, tr = tot < 0, crossed = flip != null && (now - flip) * (px - flip) < 0;
  const read = !mv ? `This is the map now. Tap +$1 or −$1 to see how it changes as price moves.`
    : crossed ? (tr ? `${up ? "Up" : "Down"} $${Math.abs(mv)} crosses the flip line at ${flip.toFixed(2)}, so the map turns −γ and moves can run.` : `${up ? "Up" : "Down"} $${Math.abs(mv)} crosses the flip line at ${flip.toFixed(2)}, so the map turns +γ and should slow price down${above ? ` under ${fmtK(above)}` : ""}.`)
    : tr ? `${up ? "Up" : "Down"} $${Math.abs(mv)} keeps the map −γ, so moves can keep running${!up && below ? ` toward ${fmtK(below)}` : ""}.` : `${up ? "Up" : "Down"} $${Math.abs(mv)} keeps the map +γ, so price should stay pinned${king != null ? ` near ${fmtK(king)}` : ""}.`;
  const md = x => x ? `${+x.slice(5, 7)}/${+x.slice(8, 10)}` : "", rd = `${md(sn.date)} ${esc(sn.t_et || sn.at || "")}`.trim();
  const old = pl.next ? ` Shows ${md(pl.e.exp)}'s expiry as at its 9:30 open, from the last read before it; the overnight open interest update isn't in it.` : sn.date && sn.date < day ? ` No read on ${md(day)} yet, so this is the ${md(sn.date)} read.` : "";
  const lab = q => q === 0 ? "TODAY" : md(pls[q].e.exp);
  const nxSw = `<div class="cbwi-nx"><span class="cbw-s"><button class="${nx.length || HUNT.cbNx ? "" : "on"}" onclick="cbwNx(0)">TODAY</button><button class="${HUNT.cbNx ? "on" : ""}" onclick="cbwNx(1)">TODAY + NEXT 3</button></span>`
    + (HUNT.cbNx && !nx.length ? `<span class="mu">No later expiry in this read.</span>` : "") + `</div>`;
  const grow = !nx.length ? "" : `<div class="cbw-p cbwi-gw"><b>${mv ? `WHICH EXPIRIES GROW AT ${px.toFixed(2)}` : "EACH EXPIRY NOW"}</b>` + pls.map((q, j) => {
    const a = E0[j], b = E1[j], k0 = cbwKingIn(a, now), k1 = cbwKingIn(b, px);
    const near = Object.keys(b).map(Number).filter(k => Math.abs(k - px) <= px * 0.012), top = Math.max(1, ...near.map(k => Math.abs(b[k] || 0)));
    let gk = null, gd = 0; near.forEach(k => { const dd = Math.abs(b[k] || 0) - Math.abs(a[k] || 0); if (dd > gd) { gd = dd; gk = k; } });
    const gtx = !mv ? "" : gk != null && gd >= 0.1 * top ? `grows most: ${fmtK(gk)} ${cbwMoney(a[gk] || 0)} → ${cbwMoney(b[gk])}` : "nothing grows much";
    return `<span class="cbwi-gr"><em style="color:${CBW_NXC[j]}">${lab(j)}</em><span>♛ ${k0 != null ? fmtK(k0) : "—"}${mv ? ` → ${k1 != null ? fmtK(k1) : "—"}` : ""}</span><span class="${gtx.startsWith("grows") ? "u" : "mu"}">${gtx}</span></span>`;
  }).join("") + `</div>`;
  const nxLg = nx.length ? pls.map((q, j) => `<span><i style="background:${CBW_NXC[j]}"></i> ${lab(j)}</span>`).join("") : "";
  return nxSw + `<div class="cbwi-st"><button class="cbwi-b dn" onclick="cbwMv(-1)" aria-label="Move price down one dollar">−$1</button>`
    + `<button class="cbwi-m" onclick="cbwMv(0)" aria-label="Back to now"><b class="${mv < 0 ? "dn" : mv > 0 ? "up" : ""}">${mv ? (mv < 0 ? "▼ $" + -mv : "▲ $" + mv) : "NOW"}</b><span>${esc(sym)} at ${px.toFixed(2)}</span></button>`
    + `<button class="cbwi-b up" onclick="cbwMv(1)" aria-label="Move price up one dollar">+$1</button></div>`
    + `<div class="cbwi-ax"><span>◀ −γ speeds up</span><span>+γ holds ▶</span></div><div class="cbwi">${rows}</div>`
    + `<div class="cbwi-lg">${nxLg || `<span><i class="n"></i><i class="p"></i> ${mv ? "projected" : "now"}</span>`}${mv ? `<span><i class="g"></i> now</span>` : ""}<span class="px">● price</span></div>` + grow
    + `<div class="cbw-p cbwi-p"><span class="cbwi-md"><em class="${tr ? "n" : "p"}">${tr ? "TREND −γ" : "CHOP +γ"}</em> Gamma ${cbwMoney(tot)}${king != null ? ` · ♛${fmtK(king)}` : ""}</span><span>${read}</span></div>`
    + `<div class="cbw-t">${nx.length ? `${md(pl.e.exp)} + ${nx.map(q => md(q.e.exp)).join(", ")} expiries` : `${md(pl.e.exp)} expiry`} · open interest + IV from the ${rd} chain read, price ${now.toFixed(2)}. It re-prices those positions at the new price, so trades after the read don't show.${old}</div>`;
}
function cbwKingIn(g, px) { let b = null; for (const s in g) { const k = +s; if (Math.abs(k - px) > px * 0.012) continue; if (b == null || Math.abs(g[k]) > Math.abs(g[b])) b = k; } return b; }
function cbwHtml(P, i) {
  const d = P.d, { L, h, left, vol, px, row } = cbwCalc(P, i);
  let sel = L.find(n => n.role === HUNT.cbSel);
  if (!sel) sel = L.filter(n => n.dist > CBW.touch).sort((a, b) => a.dist - b.dist)[0] || L[0];
  const RC = { K: ["♛", "#facc15", "KING"], C: ["▲", "#f87171", "CEILING"], F: ["▼", "#4ade80", "FLOOR"] };
  const chips = L.map(n => { const at = n.dist <= CBW.touch, on = n === sel;
    return `<button class="cbw-c${on ? " on" : ""}" style="${on ? "" : `border-color:${RC[n.role][1]}`}" onclick="cbwPick('${n.role}')"><span class="cbw-k"><i style="color:${RC[n.role][1]}">${RC[n.role][0]}</i> ${fmtK(n.k)}</span>`
      + `<b>${at ? "AT IT" : cbwPct(n.p)}</b><small>${at ? "on it now" : `${h === 30 ? "1 hr" : "30 min"} ${cbwPct(n.p2)}`}</small>`
      + (n.N ? `<em class="hu-vt" style="background:${HU_COL[n.N.st]}">${HU_VERD[n.N.st][0]}</em>` : `<em class="cbw-nd">no DNA</em>`) + `</button>`; }).join("");
  const c = L.find(n => n.role === "C"), f = L.find(n => n.role === "F");
  let first = "";
  if (c && f && c.dist > CBW.touch && f.dist > CBW.touch) {
    const pf = Math.round(100 * c.dist / (c.dist + f.dist));
    first = `<div class="cbw-ff"><div><span>WHICH FIRST</span><span><b style="color:#4ade80">▼${fmtK(f.k)} ${pf}%</b> · <b style="color:#f87171">▲${fmtK(c.k)} ${100 - pf}%</b></span></div>`
      + `<p><i style="width:${pf}%;background:#4ade80"></i><i style="width:${100 - pf}%;background:#f87171"></i></p></div>`;
  }
  const wv = ([x, q]) => { const N = huDna(P.sym, x); return `${fmtK(x)} (${fmtM(row[q])}${N ? ", " + HU_VERD[N.st][0] : ""})`; };
  const at = sel.dist <= CBW.touch;
  const head = at ? `${RC[sel.role][0]} ${RC[sel.role][2]} ${fmtK(sel.k)}: PRICE IS ON IT` : `PATH TO ${RC[sel.role][0]}${fmtK(sel.k)} · ${sel.dist.toFixed(2)} ${sel.dir > 0 ? "UP" : "DOWN"}`;
  const way = at ? `${px.toFixed(2)} is within $0.35, so it counts as touching now.`
    : sel.way.length ? `Through ${sel.way.slice(0, 3).map(wv).join(", then ")} first${sel.way.length > 3 ? `, and ${sel.way.length - 3} more` : ""}.` : `Straight ${sel.dir > 0 ? "up" : "down"}. No big node in between.`;
  const there = sel.N ? CBW_BOUNCE[sel.N.st] : "No DNA for this node yet, so no bounce record.";
  const note = left <= 0 ? "The session is over: no odds." : !vol ? "Needs 10 minutes of prices first." : left < h ? `Only ${left} min left today, so the odds are to the close.` : "";
  return `<div class="cbw-l">Odds that price touches each node in the ${h === 30 ? "next 30 minutes" : "next hour"}.${note ? " " + note : ""} Tap a node for its path.</div>`
    + `<div class="cbw-cs">${chips}</div>${first}`
    + `<div class="cbw-p"><b>${head}</b><span>${way}</span><span class="mu">${there}</span></div>`
    + `<div class="cbw-t"><b>How sure:</b> on 7 test days the 30-min odds held within about 7 points up to 70%, so it shows 85% at most. Which first was right 65% of the time.</div>`;
}

// ---- v7.17 GATE chips (Jardey 1-1: "D (just the gate chips) no trail"; from Tsumina's Skylit posts, "always respect
// Gatekeepers"). The 0DTE King is a GATE when the biggest node of all the stored expiries together (gA) is a different
// strike on the same side of price, farther out, and at least 0.15% away: the far node is "behind" the gate. It must hold
// 5 minutes (same gate and same node behind). Test (gexvex-research/tsumina-core-gate, bot backups Dec 2-30, SPY QQQ
// SPX, checks every 30 min): the node behind was reached the same day 1 of 17 times; with no gate in front, 17 of 29.
// Chips only: on the King's node in the chart header, one beside the King line at the live edge; tap for the sheet.
const GATE = { pct: 0.0015, hold: 5, open: false };
function huGate(d) {   // per minute: { j, k, kb } (0DTE King index / strike, strike behind) or null
  const H = huSeries(d); if (H.gt) return H.gt;
  const n = d.T.length, raw = [], out = [];
  for (let i = 0; i < n; i++) {
    const rowA = (d.gA && d.gA[i]) || [], K0 = H.ev[i].K, px = d.P[i]; let KA = -1;
    for (let j = 0; j < rowA.length; j++) if (rowA[j] && (KA < 0 || Math.abs(rowA[j]) > Math.abs(rowA[KA]))) KA = j;
    if (K0 < 0 || KA < 0 || KA === K0 || !(px > 0)) { raw.push(null); continue; }
    const k0 = d.k[K0], kA = d.k[KA];
    raw.push((k0 - px) * (kA - px) > 0 && Math.abs(k0 - px) < Math.abs(kA - px) && Math.abs(kA - px) >= px * GATE.pct ? { j: K0, k: k0, kb: kA } : null);
  }
  for (let i = 0; i < n; i++) {
    const g = raw[i]; let ok = !!g;
    for (let q = i - 1; ok && q > i - GATE.hold; q--) { const h = raw[Math.max(q, 0)]; ok = !!h && h.k === g.k && h.kb === g.kb; }
    out.push(ok ? g : null);
  }
  return (H.gt = out);
}
window.huGateTap = ev => { if (ev) ev.stopPropagation(); const P = PANES[0]; if (!P || !P.d) return; GATE.open = !GATE.open; huGateSheet(P); };
function huGateSheet(P) {
  let el = document.getElementById("gtSheet");
  if (!GATE.open) { if (el) el.remove(); return; }
  const d = P.d, g = huGate(d)[huIdx(P)];
  if (!el) { el = document.createElement("div"); el.id = "gtSheet"; el.onclick = () => { GATE.open = false; el.remove(); }; document.body.appendChild(el); }
  el.innerHTML = g ? `<div class="gt-b"><b>♛ ${fmtK(g.k)} is a GATE</b><p>A bigger node, ${fmtK(g.kb)}, sits behind it when all the stored expiries are added together. Price usually stops at the gate first.</p>`
      + `<p class="mu">Dec 2-30 (SPY, QQQ, SPX): nodes behind a gate were reached the same day 1 of 17 times; with no gate in front, 17 of 29. Small sample.</p><i>tap to close</i></div>`
    : `<div class="gt-b"><b>No gate right now</b><p>The 0DTE King has no bigger node behind it on the same side of price.</p><i>tap to close</i></div>`;
}
// ---- v6.86 the WATCH read in one or two short lines: the verdict, then the King, ceiling and floor with their icons
// (✓ holds · • OK · ✗ skip · − weak, the chart's skinny column). No key, no jump buttons, no touch-play tally.
function huWatchNodes(P, i) {
  const d = P.d, e = huSeries(d).ev[i];
  const gt = huGate(d)[i];   // v7.17 GATE chip on the node that is the gate
  const one = (s, j, col) => { if (j < 0) return ""; const k = d.k[j], N = huDna(P.sym, k);
    return `<span class="hw-n"><i style="color:${col}">${s}</i>${fmtK(k)}${N ? `<b style="color:${HU_COL[N.st]}">${HU_ICON[N.st]}</b>` : ""}`
      + `${gt && s === "♛" && gt.k === k ? `<em class="hw-gt" onclick="huGateTap(event)" title="GATE: ${fmtK(gt.kb)} behind">GATE</em>` : ""}</span>`; };
  return one("♛", e.K, "#facc15") + one("▲", e.C, "#f87171") + one("▼", e.F, "#4ade80");
}
function huWatchHead(P, i) {
  const d = P.d, H = huSeries(d), px = d.P[i], T = huTicket2(P, i);
  if (/^WATCH /.test(T.head)) {   // between plays: how far the ceiling and floor are
    const e = H.ev[i], up = e.C >= 0 ? d.k[e.C] - px : null, dn = e.F >= 0 ? px - d.k[e.F] : null;   // the same ▲ ▼ as the line under it
    return { t: `WATCH${up != null ? ` ▲+${up.toFixed(2)}` : ""}${dn != null ? ` ▼−${dn.toFixed(2)}` : ""}`, c: T.tone };
  }
  if (T.stop != null && T.tgt != null) return { t: `${T.dir < 0 ? "SHORT" : "LONG"} ${fmtK(T.node)}→${fmtK(T.tgt)} stop ${fmtK(T.stop)}`, c: T.tone };
  return { t: T.head.replace(" · in the middle", " · middle").replace(" play timed out", " timed out").replace(" hit", ""), c: T.tone };
}
window.huWatch = P => {
  const d = P && P.d; if (!HU_ON() || !HUNT.on || !d || !d.g0 || !d.T || !d.T.length) return "";
  if (!HUNT.dna[P.sym] && !HUNT.dnaErr[P.sym]) huLoadDna(P.sym);
  const i = huIdx(P), h = huWatchHead(P, i);
  return `<span class="hw"><b class="hw-v" style="color:${h.c}" title="${h.t}">${h.t}</b><span class="hw-ns">${huWatchNodes(P, i)}</span></span>`;
};
window.huWatchBtn = P => {
  if (!HU_ON() || !HUNT.on || !P || !P.d || !P.d.g0) return "";
  const gl = cbwGlow(P, huIdx(P));
  return `<button class="hw-cb${cbOpen() ? " on" : ""}${gl ? " lit" : ""}" onclick="event.stopPropagation();cbwTog()" aria-label="${cbOpen() ? "Fold the crystal ball" : "Open the crystal ball"}${gl ? `: ${gl.role === "C" ? "ceiling" : "floor"} ${fmtK(gl.k)} at ${cbwPct(gl.p)}` : ""}">${CBW_ICON}</button>`;
};

// ---- the HUNT card under the node ladder ----
window.huntTog = () => { HUNT.on = !HUNT.on; try { localStorage.setItem("ph_hunt", HUNT.on ? "1" : "0"); } catch (e) {} PANES.forEach(P => { huntCard(P); P.prim.req && P.prim.req(); }); };
window.huntJump = dir => { const P = PANES[0], d = P?.d; if (!d) return;
  const pts = huSeries(d).plays.map(p => p.i), i = huIdx(P);
  const n = dir > 0 ? pts.find(x => x > i) : pts.filter(x => x < i).pop();
  if (n == null) { flash(dir > 0 ? "No later touch play today." : "No earlier touch play today."); return; }
  if (!S.rp) { S.rp = true; S.play = false; PANES.forEach(p => p.key = ""); }
  seek(n);
};
window.huntCard = P => {
  const el = P.el.querySelector(".hunt"), d = P.d; if (!el) return;
  if (!HU_ON()) { el.innerHTML = ""; return; }
  if (!d || !d.g0) { el.innerHTML = ""; return; }
  if (!HUNT.on) { el.innerHTML = `<button class="hu-off" onclick="huntTog()">🎯 HUNT off · tap to show</button>`; return; }
  if (!HUNT.dna[P.sym] && !HUNT.dnaErr[P.sym]) huLoadDna(P.sym);
  if (DNA_TAB && BL.rules == null && !BL.ask) { BL.ask = 1; blLoad().then(() => blDraw(false)); }   // v6.52 🔔 count on the header bell
  if (DNA_TAB && cbOpen() && HUNT.glow.alert && !AG.busy && !AG.ld && Date.now() - AG.t > 120000) { AG.ld = 1; agLoad().then(() => { AG.ld = 0; if (AG.g) PANES.forEach(P2 => huntCard(P2)); }); }   // v6.68
  if (S.day) huLoadDay(P.sym, S.day);
  if (S.day) huLoadFlow(P.sym, S.day);
  const i = huIdx(P);
  const off = !LIVE ? `<button class="hu-srv" onclick="liveRetry()">⚠ This device isn't reaching your server (${LV.err || "no answer yet"}), so only the days stored in the app show, with no past DNA. Tap to try again.</button>` : "";   // v6.42
  const gl = cbwGlow(P, i);   // v6.61: lit when an edge passes the glow setting
  const cbBtn = (gl && !HUNT.cb ? `<b class="cbw-badge">${gl.role === "C" ? "▲" : "▼"}${fmtK(gl.k)} ${cbwPct(gl.p)}</b>` : "")
    + `<button class="cbw-b${HUNT.cb ? " on" : ""}${gl ? " lit" : ""}" onclick="cbwTog()" aria-label="${HUNT.cb ? "Close the crystal ball" : "Open the crystal ball"}${gl ? `: ${gl.role === "C" ? "ceiling" : "floor"} ${fmtK(gl.k)} at ${cbwPct(gl.p)}` : ""}">${CBW_ICON}</button>`;   // v6.57
  if (HUNT.cb && !DNA_TAB) {   // v6.94 TERMINAL draws it in its own 🔮 pane (cbwPane)
    const h = HUNT.cbH === 60 ? 60 : 30;
    el.innerHTML = off + `<div class="hu cbw"><div class="hu-h"><span class="hu-v cbw-v">CRYSTAL BALL · ${hm(d.T[i])}</span>`
      + `<span class="cbw-s"><button class="${h === 30 ? "on" : ""}" onclick="cbwH(30)">30 MIN</button><button class="${h === 60 ? "on" : ""}" onclick="cbwH(60)">1 HR</button></span>${cbBtn}</div>`
      + cbwHtml(P, i) + cbwSettings(P, i) + `</div>` + huNrOut(P, i);
    return;
  }
  // v6.86 (Jardey 12-29: "the watch tab ... takes up way too much space", "it could literally be in the header of the
  // chart tab"): in 🧬 PHX DNA the WATCH read sits in the 📈 CHART header (huWatch, drawn by dpHeads) and its window is gone.
  // This box keeps only the server warning; v6.94: the crystal ball is its own 🔮 pane, opened from the 🔮 in that header.
  if (DNA_TAB) { el.innerHTML = off + huNrOut(P, i); return; }
  const T = huTicket2(P, i);
  el.innerHTML = off + `<div class="hu" style="border-color:${T.tone}"><div class="hu-h"><span class="hu-v" style="color:${T.tone}">${T.head}</span>${cbBtn}</div>`
    + `<div class="hu-ws">${huWatchNodes(P, i)}</div></div>` + huNrOut(P, i);
};


// ---- v6.52 🔔 PRICE ALERT in PHX DNA (Jardey 12-28: "a bell button at the top ... drop down shows all the strikes, click
// one and it sets an alert"). The header's 🔔 opens a list of the map's strikes, highest first, scrolled to price. One tap
// saves a "price crosses this strike" rule in 🎯 MY ALERTS through the app (qAlert, same as PHOENIX's one-tap bells);
// ✕ takes it off again. Phones only, never Discord. The bot checks rules on live prices, so replay only picks the strike.
const BL = { open: false, rules: null, err: "", busy: {} };
async function blLoad() {
  if (!SRV()) { BL.err = "Set up the live server in Settings first: alerts come from it."; return; }
  try {
    const r = await fetch(api("/api/rules"), { cache: "no-store" });
    if (r.ok) { BL.rules = (await r.json()).rules || []; BL.err = ""; } else BL.err = `Couldn't read your alerts (server said ${r.status}).`;
  } catch (e) { BL.err = "Couldn't reach your server to read your alerts."; }
  await agLoad();
}
const blPx = sym => (BL.rules || []).filter(r => r.sym === sym && r.kind === "cross" && r.p?.level === "price" && r.on !== false).map(r => +r.p.px);
// v7.00 price alerts fire once: a fired one stays in the list, off, with the time it fired; a tap on its row arms it again
const blFired = sym => new Map((BL.rules || []).filter(r => r.sym === sym && r.kind === "cross" && r.p?.level === "price" && r.on === false).map(r => [+r.p.px, r.fired]));
// v6.68 (Jardey 12-28: "Alerts aren't working on Phoenix DNA"): the 🔔 and 🔮 alerts are 🎯 MY ALERTS rules, and the
// device can hold them back without a word: phone notifications off here, or this device's 🎯 My rules box off
// (v6.93: the server-wide Requiem-only switch is gone). The app (index.html gvAlertGate) says which; agHtml shows it with a fix.
const AG = { g: null, t: 0, busy: "" };
async function agLoad() {
  AG.t = Date.now();
  try { if (window.parent !== window && window.parent.gvAlertGate) { AG.g = await window.parent.gvAlertGate(); AG.t = Date.now(); } } catch (e) {}
}
const agBad = () => { const g = AG.g; return !!(g && g.srv && ((g.ok && !g.phone) || g.cat === false)); };
function agHtml() {
  const g = AG.g; if (!g || !g.srv) return "";
  const row = (txt, what, btn) => `<div class="ag-r"><span>${txt}</span>${what ? `<button onclick="event.stopPropagation();agFix('${what}')"${AG.busy ? " disabled" : ""}>${AG.busy === what ? "…" : btn}</button>` : ""}</div>`;
  let out = "";
  if (g.ok && !g.phone) out += row(g.perm === "denied" ? "📲 Notifications are blocked for this app on this device. Allow them in the phone's settings for GEX/VEX." : "📲 Phone notifications are off on this device, so nothing buzzes here.", g.perm === "denied" ? "" : "phone", "TURN ON");
  else if (g.cat === false) out += row("📲 This device has 🎯 My rules switched off.", "cat", "TURN ON");
  if (!g.ok) out += row("This browser can't take phone notifications. Open the app from the phone's home screen.");
  const today = !g.log ? "" : `🎯 today: ${g.n} sent${g.hm ? `, last ${g.hm} ET` : ""}${g.held ? ` · ${g.held} held back` : ""}${g.n && g.sent === 0 ? " · 0 reached a phone" : ""}`;
  return out ? `<div class="ag">${out}${today ? `<div class="ag-t">${today}</div>` : ""}</div>` : today ? `<div class="ag ok"><div class="ag-t">✓ Alerts can reach this phone. ${today}</div></div>` : "";
}
window.agFix = async what => {
  if (AG.busy) return; AG.busy = what; agRedraw();
  try { AG.g = await window.parent.gvAlertFix(what); AG.t = Date.now(); flash(agBad() ? "Saved. Something else still holds alerts back: see the list." : "🎯 Your TERMINAL alerts can reach this phone now."); }
  catch (e) { flash(`Not saved: ${e.message}`); }
  AG.busy = ""; agRedraw();
};
function agRedraw() { blDraw(false); PANES.forEach(P => huntCard(P)); }
window.dnaBellTog = async () => {
  BL.open = !BL.open; if (BL.open) { BL.tab = "price"; BL.note = null; } blDraw(true);
  if (BL.open) { await blLoad(); blDraw(false); }
};
window.blTap = (k, what) => {
  const P = PANES[0]; if (!P || BL.busy[k]) return;
  if (window.parent === window) { flash("Open TERMINAL from the app's tab to set alerts."); return; }
  BL.busy[k] = "set"; blDraw(false);
  window.parent.postMessage({ gexvex: "alert", sym: P.sym, px: k, what }, location.origin);
};
window.blDel = k => {
  const P = PANES[0]; if (!P || BL.busy[k]) return;
  if (window.parent === window) return;
  BL.busy[k] = "del"; blDraw(false);
  window.parent.postMessage({ gexvex: "alert-del", sym: P.sym, px: k }, location.origin);
};
window.addEventListener("message", async e => {
  if (e.origin !== location.origin || e.data?.gexvex !== "alert-ok") return;
  BL.busy = {}; await blLoad(); blDraw(false);
});
function blBtn(sym) { const n = typeof alCount === "function" ? alCount(sym) : blPx(sym).length; return `<button class="ph-bl${BL.open ? " on" : ""}" onclick="dnaBellTog()" aria-label="Alerts">🔔${n ? `<b>${n}</b>` : ""}</button>`; }
function blDraw(scroll) {
  let el = document.getElementById("blDrop");
  const P = PANES[0], d = P && P.d;
  const hb = P && P.el.querySelector(".ph-bl"); if (hb) hb.outerHTML = blBtn(P.sym);
  if (!BL.open || !d) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "blDrop"; document.body.appendChild(el); }
  const ph = P.el.querySelector(".ph").getBoundingClientRect(); el.style.top = Math.round(ph.bottom + 2) + "px";
  const i = huIdx(P), row = mat(d)[i] || [], px = d.P[i], e = huSeries(d).ev[i] || {}, set = new Set(blPx(P.sym)), fired = blFired(P.sym);
  let mx = 0; for (const v of row) mx = Math.max(mx, Math.abs(v || 0));
  const role = j => j === e.K ? ["♛", "king", "#facc15"] : j === e.C ? ["▲", "ceiling", "#f87171"] : j === e.F ? ["▼", "floor", "#4ade80"] : null;
  const ks = d.k.map((k, j) => ({ k, j, v: row[j] || 0 })).sort((a, b) => b.k - a.k);
  let now = false, out = "";
  for (const n of ks) {
    if (!now && n.k < px) { out += `<div class="bl-now" id="blNow">── ${P.sym} ${px.toFixed(2)} now ──</div>`; now = true; }
    const R = role(n.j), N = huDna(P.sym, n.k), on = set.has(n.k), b = BL.busy[n.k], dist = n.k - px, w = mx ? Math.round(Math.abs(n.v) / mx * 100) : 0;
    out += `<div class="bl-r${on ? " on" : ""}" onclick="${on ? "" : `blTap(${n.k},'${R ? R[1] : "strike"}')`}">`
      + `<b class="bl-k">${R ? `<i style="color:${R[2]}">${R[0]}</i>` : ""}${fmtK(n.k)}</b>`
      + `<span class="bl-bar"><s class="${n.v < 0 ? "n" : "p"}" style="width:${w}%"></s></span>`
      + `<span class="bl-v">${n.v ? fmtM(n.v) : ""}</span>`
      + (N ? `<b class="bl-dna" style="background:${HU_COL[N.st]}">${HU_VERD[N.st][0]}</b>` : `<span class="bl-dna"></span>`)
      + `<span class="bl-d ${dist >= 0 ? "u" : "dn"}">${dist >= 0 ? "+" : "−"}${Math.abs(dist).toFixed(2)}</span>`
      + (b ? `<span class="bl-s">…</span>` : on ? `<button class="bl-s on" onclick="event.stopPropagation();blDel(${n.k})" aria-label="Remove the alert at ${fmtK(n.k)}">🔔 ✕</button>`
        : fired.has(n.k) ? `<span class="bl-s fd">✓ ${alHm(fired.get(n.k))}</span>` : `<span class="bl-s">🔔</span>`)
      + `</div>`;
  }
  if (!now) out += `<div class="bl-now" id="blNow">── ${P.sym} ${px.toFixed(2)} now ──</div>`;
  const live = !S.rp && S.day === todayET(), keep = el.querySelector("#blList")?.scrollTop;
  // v6.89 🔔 ALERTS (alerts.js): tabs PRICE / NOTE / BOT / 3.5 / LEVELS / MINE; PRICE is the strike list below
  const AL = typeof alHtml === "function" ? alHtml() : { bar: "", body: null }, head = `<div class="bl-h"><b>🔔 ALERTS · ${P.sym}</b><button onclick="dnaBellTog()" aria-label="Close">✕</button></div>`;
  const gate = BL.err ? `<div class="bl-warn">${BL.err}</div>` : "";
  const ag = AG.g ? agHtml() : "";
  if (AL.body != null) {
    const keepA = el.querySelector("#alList")?.scrollTop;
    el.innerHTML = head + AL.bar + gate + ag + `<div class="bl-l al-l" id="alList">${AL.body}</div>`;
    if (!scroll && keepA != null) el.querySelector("#alList").scrollTop = keepA;
    const tb = el.querySelector(".al-tabs"), on = tb && tb.querySelector("button.on"); if (on && on.offsetLeft + on.offsetWidth > tb.clientWidth) tb.scrollLeft = on.offsetLeft - 8;
    el.dataset.sc = ""; return;
  }
  el.innerHTML = head + AL.bar
    + `<div class="bl-sub">Tap a strike: your phone buzzes once when ${P.sym} crosses it, then the alert turns itself off (✓ and the time). Tap the strike again to re-arm it.${live ? "" : " Alerts watch the live price, not this replay."}</div>`
    + (BL.err ? `<div class="bl-warn">${BL.err}</div>` : "")
    + (AG.g ? agHtml() : "")
    + `<div class="bl-l" id="blList">${out}</div>`;
  if (!scroll && keep != null) el.querySelector("#blList").scrollTop = keep;
  else if (scroll || !el.dataset.sc) { const L = el.querySelector("#blList"), m = el.querySelector("#blNow"); if (L && m) { L.scrollTop = m.offsetTop - L.offsetTop - L.clientHeight / 2 + m.offsetHeight / 2; el.dataset.sc = 1; } }
}
document.addEventListener("click", ev => { if (BL.open && !ev.composedPath().some(n => n.id === "blDrop" || (n.classList && (n.classList.contains("ph-bl") || n.classList.contains("bt-c") || n.classList.contains("al-open"))))) { BL.open = false; blDraw(false); } });

// v6.91 γ REGIME odds sheet (Jardey 12-29: "click the regime chip ... a page that digs into all the data for the day and
// analyzes the odds of a regime flip"; picked design A, the odds card, with the day strip behind "Why").
// The chip = sign of the nearest expiry's net GEX (huSeries net). Study (gexvex-research/regime-flip, 18 stored days
// Dec 2-28, SPY QQQ IWM SPX): 8 in 10 flips that held 10 min came from price crossing the price where the re-priced
// 0DTE map nets to zero (each strike's net position = its GEX / (BS gamma x S^2), re-priced on a ±3% grid). The best odds
// gauge was how one-sided the map is (|net| / sum |GEX|): logistic on that and the sign changes in the last 30 min,
// tested leave-one-day-out (Brier skill +24% 30 min, +31% 1 h, +37% to the close). The chart's orange γ flip line
// (flipAt: strikes changing sign) is a different level: only 34 of 134 chip flips crossed it.
HUNT.rgOpen = false; HUNT.rgWhy = false; HUNT.rgC = {};
const RG_W = { m30: [-0.142, -6.231, 0.3], m60: [0.386, -5.517, 0.456], cl: [1.868, -5.105, 0.06] };
window.huRgTog = () => { HUNT.rgOpen = !HUNT.rgOpen; if (HUNT.rgOpen) HUNT.vxOpen = false; PANES.forEach(P => P.d && P.prim.req && P.prim.req()); };
window.huRgWhy = ev => { if (ev) ev.stopPropagation(); HUNT.rgWhy = !HUNT.rgWhy; PANES.forEach(P => P.d && P.prim.req && P.prim.req()); };
function huBsG(S, K, t, iv) {
  if (S <= 0 || K <= 0 || t <= 0 || iv <= 0) return 0;
  const srt = iv * Math.sqrt(t), d1 = (Math.log(S / K) + 0.5 * iv * iv * t) / srt;
  return Math.exp(-0.5 * d1 * d1) / Math.sqrt(2 * Math.PI) / (S * srt);
}
function huRgIv(sym) {   // today's 0DTE ATM IV from the live snapshot; a replay or past day has none, so 12% is assumed
  if (S.rp) return null;
  const L = huLive(), z = L && L.zero40 && L.zero40.blocks, b = z && (z[sym] || (sym === "SPX" ? z.SPY : null));
  const a = b && (b.atm || []).find(x => x && x.e === S.day), v = a ? [a.civ, a.piv].filter(x => x > 0) : [];
  return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null;
}
function huRgFlip(d, i, iv, left) {   // price where the re-priced net 0DTE GEX crosses zero, nearest price, within ±3%
  const row = d.g0[i] || [], px = d.P[i], t = Math.max(left, 5) / 525600, N = [];
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < d.k.length; j++) { const g = row[j] || 0; if (!g) continue; const g0 = huBsG(px, d.k[j], t, iv);
    if (g0 > 1e-12) { N.push([d.k[j], g / (g0 * px * px)]); lo = Math.min(lo, d.k[j]); hi = Math.max(hi, d.k[j]); } }
  if (N.length < 2) return null;
  const at = s => N.reduce((a, [k, n]) => a + n * huBsG(s, k, t, iv) * s * s, 0);
  let best = null, ps = null, pv = null;
  for (let q = -60; q <= 60; q++) { const s = px * (1 + 0.0005 * q); if (s < lo || s > hi) { ps = null; continue; }
    const v = at(s); if (ps != null && pv && v && (pv > 0) !== (v > 0)) { const c = ps + (s - ps) * Math.abs(pv) / (Math.abs(pv) + Math.abs(v)); if (best == null || Math.abs(c - px) < Math.abs(best - px)) best = c; }
    ps = s; pv = v; }
  return best;
}
function huRgState(P, i, H) {
  const d = P.d, key = d.sym + d.date + ":" + i + ":" + d.T.length, hit = HUNT.rgC[key]; if (hit) return hit;
  const ev = H.ev, mt = huMin(d, i), end = (CBW.half.includes(S.day) ? 13 : 16) * 60, left = end - mt;
  const row = d.g0[i] || []; let net = 0, gross = 0; row.forEach(g => { net += g || 0; gross += Math.abs(g || 0); });
  const share = gross ? Math.abs(net) / gross : 1;
  let c30 = 0, flips = []; const sg = j => (ev[j].net > 0 ? 1 : -1);
  for (let j = 1; j <= i; j++) {
    if (sg(j) !== sg(j - 1)) { if (mt - huMin(d, j) <= 30) c30++;
      let q = j, ok = true; while (q <= i && huMin(d, q) - huMin(d, j) < 10) { if (sg(q) !== sg(j)) { ok = false; break; } q++; }
      if (ok && q <= i) flips.push(j); }
  }
  const lg = w => 1 / (1 + Math.exp(-(w[0] + w[1] * share + w[2] * Math.log1p(c30))));
  const odds = left < 15 ? [] : [left >= 30 ? ["30 min", lg(RG_W.m30)] : null, left >= 60 ? ["1 hour", lg(RG_W.m60)] : null, ["By close", lg(RG_W.cl)]].filter(Boolean);
  const ivL = huRgIv(d.sym), iv = ivL || 0.12, fl = left > 0 ? huRgFlip(d, i, iv, left) : null;
  const v = { mt, left, net, gross, share, c30, flips, odds, iv, ivL, fl, px: d.P[i], pos: net > 0, orange: typeof flipAt === "function" ? flipAt(d, i) : null };
  HUNT.rgC = { [key]: v }; return v;
}
function huRgDay(P, i, H, R) {   // the day so far: chip colour band, price line, a dot per flip that held 10 min; then the one-sided line
  const d = P.d, ev = H.ev, t0 = huMin(d, 0), t1 = Math.max(R.mt + 15, t0 + 30), W = 300, x = m => ((m - t0) / (t1 - t0)) * W;
  const ps = d.P.slice(0, i + 1).filter(v => v > 0), lo = Math.min(...ps) - 0.1, hi = Math.max(...ps) + 0.1, y = p => 4 + ((hi - p) / (hi - lo || 1)) * 50;
  let s = "", pts = [];
  for (let j = 0; j <= i; j++) { const m = huMin(d, j), m2 = j < i ? huMin(d, j + 1) : m + 1;
    s += `<rect x="${x(m).toFixed(1)}" y="58" width="${Math.max(0.6, x(m2) - x(m)).toFixed(1)}" height="7" fill="${ev[j].net > 0 ? "#a78bfa" : "#38bdf8"}"/>`;
    if (d.P[j] > 0) pts.push(`${x(m).toFixed(1)},${y(d.P[j]).toFixed(1)}`); }
  s += `<polyline fill="none" stroke="#e2e8f0" stroke-width="1.2" vector-effect="non-scaling-stroke" points="${pts.join(" ")}"/>`;
  s += R.flips.map(j => `<circle cx="${x(huMin(d, j)).toFixed(1)}" cy="${y(d.P[j]).toFixed(1)}" r="2.6" fill="${ev[j].net > 0 ? "#a78bfa" : "#38bdf8"}" stroke="#05080c" stroke-width=".8"/>`).join("");
  let sh = "", sp = [];
  for (let j = 0; j <= i; j++) { const row = d.g0[j] || []; let n = 0, g = 0; row.forEach(v => { n += v || 0; g += Math.abs(v || 0); });
    sp.push(`${x(huMin(d, j)).toFixed(1)},${(4 + (1 - Math.min(g ? Math.abs(n) / g : 1, 0.4) / 0.4) * 40).toFixed(1)}`); }
  const yb = 4 + (1 - 0.1 / 0.4) * 40;
  sh += `<rect x="0" y="${yb.toFixed(1)}" width="${W}" height="${(44 - yb).toFixed(1)}" fill="#facc15" opacity=".13"/><polyline fill="none" stroke="#facc15" stroke-width="1.3" vector-effect="non-scaling-stroke" points="${sp.join(" ")}"/>`;
  return `<div class="rgh">Today's chip, ${hm2(t0)} to ${hm2(R.mt)}</div><svg class="rgsv" viewBox="0 0 ${W} 66" preserveAspectRatio="none">${s}</svg>`
    + `<div class="rgk"><i class="sw p"></i>+γ <i class="sw n"></i>−γ · price line · a dot for each flip that held 10 min</div>`
    + `<div class="rgh">How one-sided the map is</div><svg class="rgsv" viewBox="0 0 ${W} 46" preserveAspectRatio="none">${sh}</svg>`
    + `<div class="rgk">Shaded = under 10%, where most flips happen. Now ${Math.round(100 * R.share)}%.</div>`;
}
const rgB = v => { const m = Math.abs(v) / 10, sg = v < 0 ? "−" : "+"; return m >= 1000 ? `${sg}$${(m / 1000).toFixed(2)}B` : `${sg}$${Math.round(m)}M`; };   // g0 is in $0.1M
function huRg(P, i, H, ch) {
  let el = ch.querySelector(".hu-rg");
  if (!HUNT.rgOpen) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "hu-rg"; ch.appendChild(el); el.onclick = ev => { if (ev.target.closest(".rgx")) huRgTog(); }; }
  const R = huRgState(P, i, H), f2 = x => (+x).toFixed(2), pct = p => `${Math.round(100 * p)}%`, sym = P.sym;
  const tag = R.share < 0.1 ? ["thin", "a"] : R.share < 0.4 ? ["leaning", ""] : ["solid", "g"], to = R.pos ? "−γ" : "+γ";
  const head = `${R.pos ? "+γ CHOP" : "−γ TREND"}, ${tag[0]}`;
  const sub = !R.odds.length ? "Under 15 minutes left, so no odds" : `${pct(R.odds[0][1])} chance it flips to ${to} ${R.odds[0][0] === "By close" ? "by the close" : "within " + R.odds[0][0].replace("1 hour", "the hour")}`;
  const bars = R.odds.map(([l, p]) => `<div class="rgr"><span>${l}</span><div class="rgt"><i style="width:${(100 * p).toFixed(0)}%"></i></div><b>${pct(p)}</b></div>`).join("");
  const fl = R.fl == null ? `<span>Price that flips it</span><b>none within 3%</b>`
    : `<span>Flips if ${sym} trades ${R.fl < R.px ? "below" : "above"}</span><b>${f2(R.fl)} ($${f2(Math.abs(R.fl - R.px))} away)</b>`;
  let h = `<div class="rgs"><div class="rgtop"><div><div class="rgb ${R.pos ? "p" : "n"}">${head}</div><div class="rgm">${sub}</div></div><span class="rgx">✕</span></div>${bars}`
    + `<div class="rgkv">${fl}<span>How one-sided the map is</span><b class="${tag[1]}">${pct(R.share)} (${tag[0]})</b>`
    + `<span>Flips so far today</span><b>${R.flips.length}</b>`
    + (R.orange != null ? `<span>Orange γ flip line (alerts)</span><b class="o">${f2(R.orange)}</b>` : "") + `</div>`
    + `<div class="rgw" onclick="huRgWhy(event)">${HUNT.rgWhy ? "Hide why ▴" : "Why these odds ›"}</div>`;
  if (HUNT.rgWhy) h += `<div class="rgy">${huRgDay(P, i, H, R)}`
    + `<div class="rgn">The odds come from how one-sided the 0DTE map is and how often it flipped in the last 30 minutes. On 18 stored days (Dec 2-28; SPY, QQQ, IWM, SPX), when they said 30-50% for 30 minutes, the chip flipped 48% of the time; over 40% one-sided, 1 in 100 flipped.</div>`
    + `<div class="rgn">8 in 10 flips came from price crossing the flip price above; the rest from new trades changing the map. A flip doesn't tell you which way ${sym} goes. The orange γ flip line on the chart is a different level (where strikes change sign): only 1 in 4 chip flips crossed it.</div>`
    + `<div class="rgn">${R.ivL ? `Flip price uses today's 0DTE IV ${(100 * R.ivL).toFixed(1)}%.` : "No live IV on a replay or past day, so the flip price assumes 12% IV (about $0.20 off on a typical day)."} Net 0DTE GEX ${rgB(R.net)} of ${rgB(R.gross).replace("+", "")} on the map.</div></div>`;
  h += `</div>`;
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
}
