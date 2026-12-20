/* ⚡ AUTO TEST engine (v5.98). No DOM. Sweeps every entry of a Studio module with up to 2 filters and scores each
   combination as a buy and hold in the alert's direction, no stop: the share of alerts whose best move from the entry
   reached each take-profit step (25% to 150% of the daily ATR), held to the same day's close and to the next session's close.
   Raw numbers only: no market drift, no buy-and-hold comparison.
   v6.12: every alert is also scored as a trade with a stop (AT_STOP, picked before the run) and the TP step: TP first, stop first
   (same bar = stop) or out at the hold's close. The results rank on ATR / TRADE (average result per trade), with PF (won ÷ lost),
   BEST / WORST (average best and worst move to the close) and the same trade for the random entry. TP% stays as a column.
   Bars modules (☁️ RIPSTER, 📐 MARTIS) run on the Studio's 5-min bars (real.js, 8 tickers, 2024-01-03 to 2026-12-11):
   ranked on 2024, checked on 2025, 2026 kept locked until revealed. Map modules (🔥 PHOENIX, ☠ REAPER) run on the
   recorded minute maps only (orbs/data + the server's days): ranked on the first half of the days, checked on the second.
   Every value at an alert uses data up to that bar only; the ATR is the 14 sessions before the alert's day.
   v6.09: Ripster's cloud rules as filters on every bars module (1H MTF, daily MTF 20/21 + 34/50, 10m 34/50: with / against)
   and his 10:40 "algo time" as two RIPSTER entries (go with / fade the 10:00-10:40 move). */
"use strict";
const AT_LV = [0.25, 0.5, 0.75, 1, 1.25, 1.5];   // TP steps in daily ATR
/* v6.12 trade scoring: every alert is also a trade with a stop. AT_STOP = the stop in the TP unit (0 = no stop); set before a run.
   Each alert carries its result in the TP unit at every TP step (o: [0-5] same day, [6-11] 2 days, NaN = not closed yet) and its worst move against (a1, a2). */
const AT_STOPS = [0.25, 0.5, 1, 0];
let AT_STOP = 0.5;
/* v6.15 same-day exit for the bars modules: "close" (default) or "noon" = out at the 12:00 ET 5-min close (bar 29), TP and stop
   only watched until then; an alert at or after noon still runs to the close. The 2-day hold is unchanged. Set before a run. */
let AT_EXIT = "close";
const AT_NOON_B = 29;   // 5-min bar b closes at 9:35 + 5b, so bar 29 closes at 12:00
/* one trade: entry c at bar j of n (H / L = the day's highs / lows), exits x1 (the day's close) and x2 (the next session's close).
   The path runs from the bar after the entry. TP first = +TP; stop first = −stop; a stop and a TP touched in the same bar count
   as the stop (conservative); neither by the close = the close. The next session's bars (D2: {h, l, N}) when known, else only its
   high / low (nh / nl): then a stop and a TP both inside it also count as the stop. The worst move against (to each close, stop or
   not) comes from the highs / lows after the entry: sHj / sLj this day, nh / nl the next. */
function atTrade(dir, c, u, n, H, L, j, x1, sHj, sLj, D2, nh, nl, x2) {
  const K = AT_LV.length, st = AT_STOP, sp = st > 0 ? st * u : Infinity, tk = [-1, -1, -1, -1, -1, -1];
  let fav = 0, kk = 0, hit = false;
  const walk = (Hs, Ls, a, b) => {
    for (let i = a; i < b; i++) {
      const h = Hs[i], l = Ls[i];
      if ((dir > 0 ? c - l : h - c) >= sp) { hit = true; return; }
      const f = dir > 0 ? h - c : c - l;
      if (f > fav) { fav = f; while (kk < K && fav >= AT_LV[kk] * u) tk[kk++] = 1; if (kk === K) return; }
    }
  };
  const res = (x, k) => tk[k] > 0 ? AT_LV[k] : hit ? -st : dir * (x - c) / u;
  walk(H, L, j + 1, n);
  const o = new Float32Array(2 * K).fill(NaN); for (let k = 0; k < K; k++) o[k] = res(x1, k);
  const a1 = Math.max(0, (dir > 0 ? c - sLj : sHj - c) / u);
  if (x2 == null) return { o, a1, a2: null };
  if (!hit && kk < K) { if (D2) walk(D2.h, D2.l, 0, D2.N); else if (nh != null) walk([nh], [nl], 0, 1); }
  for (let k = 0; k < K; k++) o[K + k] = res(x2, k);
  return { o, a1, a2: nh == null ? a1 : Math.max(a1, (dir > 0 ? c - nl : nh - c) / u) };
}
/* an alert's trade as one flat row, so a sweep adds it in one pass: [0-5] result same day, [6-11] 2 days, [12-23] the winning
   part of each (0 when it lost), [24] worst move same day, [25] 2 days. The 2-day cells are 0 while the next session hasn't
   closed (that alert isn't counted in n2 either). The random entry's mean result is read from x.r when the alert is added
   (its pool is only complete once every day is in). */
const AT_NV = 26;
function atV(T) {
  const K = AT_LV.length, v = new Float32Array(AT_NV), o = T.o, two = !isNaN(o[K]);
  for (let k = 0; k < K; k++) {
    v[k] = o[k]; v[2 * K + k] = o[k] > 0 ? o[k] : 0;
    if (two) { v[K + k] = o[K + k]; v[3 * K + k] = o[K + k] > 0 ? o[K + k] : 0; }
  }
  v[24] = T.a1; v[25] = two ? T.a2 : 0;
  return v;
}
const atSg = x => x > 0 ? 1 : x < 0 ? -1 : 0;
const atHM = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;   // 24-hour ET

/* ---------------- filters: one test at the alert bar, grouped (a combo takes at most one per group) ---------------- */
const AT_TIMES = [["t1", "9:30–10:30", 570, 630], ["t2", "10:30–12:00", 630, 720], ["t3", "12:00–2:00", 720, 840], ["t4", "2:00–4:00", 840, 961]];
/* v6.07 two switches (GammaGirlLab, X sweep 12-19): the nearest-expiry ("0DTE") net gamma sign and the all-expiry ("board")
   sign read together, from the 2024-26 map pack (studio/maps). At a bar: the newest 10:00 / 12:00 / 3:00 print; before 10:00,
   the day before's 3:00 print. On the backfill, both −γ came with the widest rest-of-day range (x1.16) and both +γ the
   tightest (x0.94); direction was flat. */
const AT_FSW = [{ id: "wPP", g: "sw", nm: "Both switches +γ (0DTE and all)" }, { id: "wNN", g: "sw", nm: "Both switches −γ (0DTE and all)" },
  { id: "wPN", g: "sw", nm: "0DTE +γ, all expiries −γ" }, { id: "wNP", g: "sw", nm: "0DTE −γ, all expiries +γ" }];
/* v6.09 Ripster's cloud rules (@ripster47 on X, deep dive 12-19): price against the clouds, not the EMA order.
   1H MTF = the last closed 1H 34/50 cloud: with = a long over its top / a short under its bottom, against = the other way
   (inside the cloud = neither). Daily MTF = the daily 20/21 and 34/50 clouds from the closes before the day (all four
   EMAs; none until 50 sessions of history). 10m 34/50 = the last closed 10m cloud. "Best longs live over the MTF clouds,
   best shorts under"; "never buy dips against the clouds". */
const AT_FMTF = [
  { id: "hW", g: "mtf1", nm: "With the 1H MTF cloud (long over / short under)" }, { id: "hA", g: "mtf1", nm: "Against the 1H MTF cloud" },
  { id: "dW", g: "mtfd", nm: "With the daily MTF clouds (20/21 + 34/50)" }, { id: "dA", g: "mtfd", nm: "Against the daily MTF clouds" },
  { id: "oW", g: "c3450", nm: "With the 10m 34/50 cloud" }, { id: "oA", g: "c3450", nm: "Against the 10m 34/50 cloud" }];
const AT_FBAR = [
  { id: "kF3", g: "king", nm: "King behind ≤0.3% (floor / ceiling)" }, { id: "kF5", g: "king", nm: "King behind ≤0.5%" },
  { id: "kM3", g: "king", nm: "King ahead ≤0.3% (magnet)" }, { id: "kM5", g: "king", nm: "King ahead ≤0.5%" },
  { id: "gP", g: "gam", nm: "Net gamma +γ" }, { id: "gN", g: "gam", nm: "Net gamma −γ" },
  { id: "tW", g: "trend", nm: "With the 1H 34/50 trend" }, { id: "tA", g: "trend", nm: "Against the 1H trend" },
  ...AT_FMTF,
  { id: "cW", g: "cloud", nm: "With the 5m 5/12 cloud" }, { id: "vW", g: "vwap", nm: "With the VWAP side" }, { id: "vo", g: "vol", nm: "Volume ≥2× average" },
  ...AT_FSW, ...AT_TIMES.map(([id, nm]) => ({ id, g: "time", nm })), { id: "sL", g: "side", nm: "Longs only" }, { id: "sS", g: "side", nm: "Shorts only" }];
/* 🎯 EM BAND (v6.07): the bar filters plus before / after 11:30 (most of the day's range is in by then) */
const AT_FEM = [...AT_FBAR, { id: "b11", g: "c1130", nm: "Before 11:30" }, { id: "a11", g: "c1130", nm: "11:30 on" }];
/* 🪜 LADDER (v6.07): the crossed strike's own facts (a fake strike takes the facts of the heavy strike just above it) */
const AT_FLAD = [...AT_FSW,
  { id: "lr1", g: "lrank", nm: "Strike is №1 by GEX" }, { id: "lr3", g: "lrank", nm: "Strike in the top 3" },
  { id: "lzD", g: "lexp", nm: "Strike mostly 0DTE (≥50%)" }, { id: "lzL", g: "lexp", nm: "Strike mostly later expiries" },
  { id: "lnW", g: "lnext", nm: "Next heavy strike within ½ ATR" }, { id: "lnF", g: "lnext", nm: "Next heavy strike ½ ATR+ away (or none)" },
  { id: "lsP", g: "lsign", nm: "+GEX strike" }, { id: "lsN", g: "lsign", nm: "−GEX strike" },
  { id: "tW", g: "trend", nm: "With the 1H 34/50 trend" }, { id: "tA", g: "trend", nm: "Against the 1H trend" },
  ...AT_TIMES.map(([id, nm]) => ({ id, g: "time", nm })), { id: "sL", g: "side", nm: "Longs only" }, { id: "sS", g: "side", nm: "Shorts only" }];
const AT_FMAP = [
  { id: "kT", g: "king", nm: "Toward the map's King" }, { id: "kA", g: "king", nm: "Away from the King" },
  { id: "gP", g: "gam", nm: "Map net gamma +γ" }, { id: "gN", g: "gam", nm: "Map net gamma −γ" },
  ...AT_TIMES.map(([id, nm]) => ({ id, g: "time", nm })), { id: "sL", g: "side", nm: "Longs only" }, { id: "sS", g: "side", nm: "Shorts only" }];
/* 👻 GHOST (v6.03): a node's level is the alert, so each is tested toward and away from it like the maps; filters at that run */
const AT_FGHOST = [
  { id: "dN", g: "dist", nm: "Node within 1%" }, { id: "dM", g: "dist", nm: "Node 1–3% away" }, { id: "dF", g: "dist", nm: "Node 3%+ away" },
  { id: "r1", g: "rank", nm: "Node is №1" }, { id: "r3", g: "rank", nm: "Node in the top 3" },
  { id: "cD", g: "conf", nm: "Also top 5 on the 1D list" }, { id: "cT", g: "conf", nm: "Also top 5 on TODAY's list" },
  ...AT_TIMES.map(([id, nm]) => ({ id, g: "time", nm })), { id: "sL", g: "side", nm: "Longs only" }, { id: "sS", g: "side", nm: "Shorts only" }];
/* 🔺 TRINITY (v6.04): SPX's grade A / B with a side (bull / bear), measured on SPY; filters are the episode's own facts */
const AT_FTRI = [
  { id: "tW", g: "trend", nm: "With the SPY 34/50 trend" }, { id: "tA", g: "trend", nm: "Against the SPY trend" }, { id: "tC", g: "trend", nm: "SPY trend in chop" },
  { id: "fW", g: "flip", nm: "γ flip crossed with it" }, { id: "fA", g: "flip", nm: "γ flip crossed against it" },
  { id: "v1", g: "vix", nm: "VIX under 15" }, { id: "v2", g: "vix", nm: "VIX 15–20" }, { id: "v3", g: "vix", nm: "VIX 20+" },
  { id: "r0", g: "rep", nm: "First of the day" }, { id: "r1", g: "rep", nm: "A repeat" },
  ...AT_TIMES.map(([id, nm]) => ({ id, g: "time", nm })), { id: "sL", g: "side", nm: "Longs only (bull)" }, { id: "sS", g: "side", nm: "Shorts only (bear)" }];
const TRI_ENT = [["A", "any"], ["B", "any"], ["AB", "any"], ...["A", "B"].flatMap(g => ["ON FLOOR", "AT CEILING", "TRAPPED"].map(e => [g, e]))]
  .map(([g, env]) => [`TRINITY ${g === "AB" ? "A or B" : g}${env === "any" ? "" : " · " + env}`, { g, env }]);
/* ☠ VIX KING (v6.05): the REAPER VIX alert (the VIX GEX heatmap's king moves to a new strike and holds it), scored on any
   ticker. New king above VIX spot = VIX pushed up = risk-off (short the ticker); below = VIX crush = risk-on (long) */
const AT_FVIX = [
  { id: "kU", g: "kmove", nm: "VIX king moved up" }, { id: "kD", g: "kmove", nm: "VIX king moved down" },
  { id: "d1", g: "kdist", nm: "New king within 1 pt of VIX" }, { id: "d2", g: "kdist", nm: "New king 1–2 pts away" }, { id: "d3", g: "kdist", nm: "New king 2+ pts away" },
  { id: "v1", g: "vix", nm: "VIX under 15" }, { id: "v2", g: "vix", nm: "VIX 15–20" }, { id: "v3", g: "vix", nm: "VIX 20+" },
  { id: "pA", g: "kpos", nm: "New king above VIX spot" }, { id: "pB", g: "kpos", nm: "New king below VIX spot" },
  ...AT_TIMES.map(([id, nm]) => ({ id, g: "time", nm })), { id: "sL", g: "side", nm: "Longs only" }, { id: "sS", g: "side", nm: "Shorts only" }];
const VK_HOLD = [1, 5, 10, 15];
const VK_ENT = VK_HOLD.flatMap(h => [[`VIX king moves, held ${h} min · as the alert says`, { h, way: 1 }], [`VIX king moves, held ${h} min · the other way`, { h, way: -1 }]]);
function atTimeBits(F, m) { let x = 0; AT_TIMES.forEach(([id, , a, b]) => { if (m >= a && m < b) x |= 1 << F.findIndex(f => f.id === id); }); return x; }

/* ---------------- entries per module ---------------- */
const RIP_ENT = [
  ["5/12 curl 10m (6)", { kind: "rp_curl", p: { tf: "10", n: 6, side: "both" } }], ["5/12 curl 10m (3)", { kind: "rp_curl", p: { tf: "10", n: 3, side: "both" } }],
  ["5/12 curl 10m (9)", { kind: "rp_curl", p: { tf: "10", n: 9, side: "both" } }], ["5/12 curl 5m (6)", { kind: "rp_curl", p: { tf: "5", n: 6, side: "both" } }],
  ...["curl", "hold", "bnc", "rec", "hl", "fail"].flatMap(s => ["10", "5"].map(tf => [`DESK ${({ curl: "curl", hold: "5/12 hold", bnc: "34/50 bounce", rec: "34/50 reclaim", hl: "cloud hi/lo", fail: "5/12 fail" })[s]} ${tf}m`, { kind: "rp_desk", p: { setup: s, tf, side: "both" } }])),
  ["1H cloud touch, fade", { kind: "rp_mtf", p: { play: "reject", side: "both" } }], ["1H cloud touch, go through", { kind: "rp_mtf", p: { play: "break", side: "both" } }],
  ["Gap fill (>0.3%)", { kind: "rp_gap", p: { play: "fill", min: 0.3 } }], ["Gap & go (>0.3%)", { kind: "rp_gap", p: { play: "go", min: 0.3 } }],
  ["Opening range break", { kind: "rp_orb", p: { side: "both" } }]];
/* v6.09 Ripster's 10:40 "algo time" (bounce or reject at 10:40): at the 10:40 close, when the 10:00–10:40 move is at least
   0.2 of the daily ATR, go with it or fade it. Once a day per ticker. Deep dive (1-min bars, 2024-26): go with it, 2-day hold,
   reached TP 50% on 55.2% vs 48.2% for a random entry at the same minute; the same day was a coin toss. */
const RIP_X = [["10:40 algo time · go with the 10:00–10:40 move (≥0.2 ATR)", 1], ["10:40 algo time · fade the 10:00–10:40 move (≥0.2 ATR)", -1]];
const RIP_1040 = 13, RIP_1000 = 5;   // 5-min bars: bar 13 closes at 10:40, bar 5 at 10:00
/* v6.13 counter-trend runner (Claude's challenge entry, 12-19): at a 5-min close from 9:40 to 10:30, price has moved 0.6+ daily ATR
   from the open, sits at the day's high (top 20% of the range so far) or low (bottom 20%), and the 1H 34/50 trend points the other
   way: go with the move, once a day per ticker. Picked on 2024-25 (1-min bars, no stop, TP 50% ATR, same day): +0.084 / +0.072 ATR a
   trade, PF 1.52 / 1.43; 2026, never used to pick it: +0.077, PF 1.55, ~175 alerts a year; random entries about 0. Appended last so
   saved runs keep their entry numbers.
   v6.13 "wide" (12-19): the same rule from 9:40 to 11:00 in the top / bottom 30% of the range, for more alerts. Picked from 18
   variants on 2024-25 only (+0.052 / +0.078 ATR a trade, PF 1.31 / 1.48, ~120 days a year); 2026 +0.066, PF 1.47, 127 days.
   It is a sibling of the first entry, so its 2026 is not a clean test. Each entry: [name, last 5-min bar, range position]. */
const RIP_CT = [["Counter-trend runner · 0.6+ ATR from the open at the day's high / low, against the 1H trend (9:40–10:30)", 11, 0.8],
  ["Counter-trend runner, wide · 0.6+ ATR from the open in the top / bottom 30% of the range, against the 1H trend (9:40–11:00)", 17, 0.7]];
const RIP_CT_B0 = 1, RIP_CT_MV = 0.6;   // 5-min bar 1 closes at 9:40, bar 11 at 10:30, bar 17 at 11:00
/* v6.08 (@great_martis's "breach and hold", 12-19): "held 1 bar" fires at the next candle's close if it is still past the box,
   the box's edge being the level he says must not be reclaimed. Appended at the end so saved runs keep their entry numbers. */
const MT_ENT = [["Darvas break 5m (3)", "d", 3], ["Darvas break 5m (6)", "d", 6], ["Darvas break 10m (3)", "10", 3], ["Darvas break 30m (3)", "30", 3],
  ["Darvas break 1H (3)", "60", 3], ["Darvas break 1H (5)", "60", 5], ["Darvas break 10m (3), held 1 bar", "10", 3, 1]];
/* v6.08 box size (@great_martis: "the more pronounced the pattern, the more violent the move"): the broken box's height
   (top - bottom) over the 14-session daily ATR, known at the break. On the 2024-26 bars the 10m first-hour short beat a
   random short on an equally busy morning by about 6-8 points with a box ≥ ½ ATR, and not at all under 0.35 ATR. */
const AT_FMT = [...AT_FBAR, { id: "bxL", g: "box", nm: "Box ≥ ½ daily ATR tall" }, { id: "bxM", g: "box", nm: "Box ≥ 0.35 daily ATR tall" },
  { id: "bxS", g: "box", nm: "Box under 0.35 daily ATR" }];
const atBoxMap = dv => dv.bm || (dv.bm = new Map(dv.boxes.filter(x => x.dir).map(x => [x.e, x])));
const PH_ENT = [["Node grows 50% / 15 min", { kind: "ph_grow", p: { pct: 50, mins: 15, share: 25 } }], ["Node grows 30% / 5 min", { kind: "ph_grow", p: { pct: 30, mins: 5, share: 25 } }],
  ["Node grows 100% / 15 min", { kind: "ph_grow", p: { pct: 100, mins: 15, share: 25 } }], ["⚡ Pop", { kind: "ph_pop", p: {} }],
  ["King moves", { kind: "ph_rail", p: { which: "king" } }], ["Ceiling moves", { kind: "ph_rail", p: { which: "ceiling" } }], ["Floor moves", { kind: "ph_rail", p: { which: "floor" } }],
  ["Would-be King 80%", { kind: "ph_wbk", p: { share: 80 } }], ["Would-be King 50%", { kind: "ph_wbk", p: { share: 50 } }],
  ["Price within $0.50 of King", { kind: "ph_near", p: { level: "king", dist: 0.5 } }], ["Price within $1 of King", { kind: "ph_near", p: { level: "king", dist: 1 } }],
  ["Price within $0.50 of ceiling", { kind: "ph_near", p: { level: "ceiling", dist: 0.5 } }], ["Price within $0.50 of floor", { kind: "ph_near", p: { level: "floor", dist: 0.5 } }],
  ["Price within $0.50 of γ flip", { kind: "ph_near", p: { level: "flip", dist: 0.5 } }],
  ["Price crosses ceiling", { kind: "ph_cross", p: { level: "ceiling" } }], ["Price crosses floor", { kind: "ph_cross", p: { level: "floor" } }],
  ["Price crosses γ flip", { kind: "ph_cross", p: { level: "flip" } }], ["Price crosses King", { kind: "ph_cross", p: { level: "king" } }]];
const RK_ENT = [["King ≥ $2 from spot", { kind: "rk_kdist", p: { dist: 2, rep: "every" } }], ["King ≥ $4 from spot", { kind: "rk_kdist", p: { dist: 4, rep: "every" } }],
  ["King ≥ $6 from spot", { kind: "rk_kdist", p: { dist: 6, rep: "every" } }], ["Cyan wall ≤0.25%", { kind: "rk_wall", p: { pct: 0.25 } }],
  ["γ flip cross", { kind: "rk_flip", p: { side: "both" } }], ["Rolling ceiling / floor", { kind: "rk_roll", p: { need: "chain", from: "all" } }],
  ["Any King roll", { kind: "rk_roll", p: { need: "any", from: "all" } }], ["Would-be King 70%", { kind: "rk_wbk", p: { share: 70 } }],
  ["King doubles", { kind: "rk_kgrow", p: { pct: 100 } }], ["Track the 10:00 King", { kind: "rk_track", p: { at: "10:00", grow: 50, near: 0.5, shrink: 50 } }]];
/* GHOST entries: a list (timeframe) × a signal, read run to run (GHOST runs about every 5 min, all expiries, ALL list) */
const GH_TF = [["15m", "15m"], ["1h", "1h"], ["TODAY", "TODAY"], ["1D", "1D"]];
const GH_SIG = [["no1", "new №1"], ["deb", "debuts in the top 10"], ["clb", "climbs 5+ ranks"], ["far", "node 3%+ away climbs 5+"]];
const GH_ENT = GH_TF.flatMap(([tf, tn]) => GH_SIG.map(([sg, sn]) => [`GHOST ${tn} · ${sn}`, { kind: "gh", p: { tf, sg } }]));
/* map alerts have a level, not a side: each one is tested both ways (toward the level, away from it) */
/* 🎯 EM BAND (v6.07, azrael_options on X): shelves at the prior close ± ½ expected move (EM = prior close × ATM IV / √252, from
   the map pack). A 5-min close through a shelf that stays through 6 more closes (30 min) = go with it; one that closes back inside
   within those 30 min = fade it. The day's first break each side only. 0.3 and 0.7 EM shelves are placebos: if they score the
   same, the ½ EM line isn't what's working. Backfill (1-min): held break 50.5% (coin toss); full band reached 62% before 11:30. */
const EM_Q = [0.5, 0.3, 0.7];
const EM_ENT = EM_Q.flatMap(q => { const nm = q === 0.5 ? "½ EM shelf" : `${q} EM shelf (placebo)`;
  return [[`${nm} break, held 30 min · go with it`], [`${nm} break fails within 30 min · fade it`]]; });
/* 🪜 LADDER (v6.07, the most common rule on X): heavy strikes = the top 5 by |net GEX| (4 expiries, newest print; before 10:00
   the day before's 3:00 print). A 15-min close below a heavy strike after a 15-min close at or above it = lost (short, to the next
   strike down); the reverse = reclaimed (long). Fake strikes sit halfway between neighbouring heavy strikes: the control. */
const LAD_ENT = [["Heavy strike lost (15-min close) · short", 0, -1, 1], ["Heavy strike reclaimed (15-min close) · long", 0, 1, 1],
  ["Fake strike (halfway) lost · short", 1, -1, 1], ["Fake strike (halfway) reclaimed · long", 1, 1, 1],
  ["Heavy strike lost · fade it (long)", 0, -1, -1], ["Heavy strike reclaimed · fade it (short)", 0, 1, -1],
  ["Fake strike lost · fade it (long)", 1, -1, -1], ["Fake strike reclaimed · fade it (short)", 1, 1, -1]];
const atMapEntries = list => list.flatMap(([nm, rule]) => [[nm + " · toward", rule, 1], [nm + " · away", rule, -1]]);
/* ☩ REQUIEM (v6.18): Jardey's v3.0 alert (rq.js signal table, SPY only: its pre-market range and extended-hours EMAs need
   bars the Studio's RTH files don't have). Entry = the signal 10m bar's close; all the usual filters, TP steps, stops, random. */
const RQ_ENT = [["☩ v3.0 signal (as live)"], ["☩ v3.0 · pre-market break signals"], ["☩ v3.0 · EMA-only signals (no PM break)"]];
const AT_MODS = {
  requiem: { kind: "bars", ents: RQ_ENT.map(([nm]) => nm), F: AT_FBAR, tks: ["SPY"] },
  ripster: { kind: "bars", ents: [...RIP_ENT, ...RIP_X, ...RIP_CT].map(([nm]) => nm), F: AT_FBAR },
  martis: { kind: "bars", ents: MT_ENT.map(([nm]) => nm), F: AT_FMT },
  ladder: { kind: "bars", ents: LAD_ENT.map(([nm]) => nm), F: AT_FLAD, maps: true },
  emband: { kind: "bars", ents: EM_ENT.map(([nm]) => nm), F: AT_FEM, maps: true },
  phoenix: { kind: "maps", ents: atMapEntries(PH_ENT).map(([nm]) => nm), F: AT_FMAP, raw: atMapEntries(PH_ENT), replay: (d, r, s) => phReplay(d, r, s) },
  reaper: { kind: "maps", ents: atMapEntries(RK_ENT).map(([nm]) => nm), F: AT_FMAP, raw: atMapEntries(RK_ENT), replay: (d, r, s) => rkReplay(d, r, s) },
  ghost: { kind: "ghost", ents: atMapEntries(GH_ENT).map(([nm]) => nm), F: AT_FGHOST },
  trinity: { kind: "trinity", ents: TRI_ENT.map(([nm]) => nm), F: AT_FTRI },
  vixk: { kind: "vix", ents: VK_ENT.map(([nm]) => nm), F: AT_FVIX } };

/* ---------------- events from the bars (one per raw entry fire, before any filter or cool-down) ---------------- */
/* v6.07 random-entry control: a coin-flip entry at any 5-min bar (or minute) of the same time window (AT_TIMES), same side,
   in the same gamma-switch state at that bar (bars modules: both +γ, both −γ, split either way, or no print), on any day of
   the same ticker and period (2024 / 2025 / 2026, or the half of the recorded days), with the same TP unit and the same exits.
   So a filter that only picks wide-range (−γ) days doesn't look like an edge. It never knows which days the alert fired on (picking those days would peek at the move that made the
   alert). Each day adds its entries to its ticker-period pool (atRandTab); atRandDone turns the pools into rates; an alert
   carries its pool's row for its window and side (x.r: same day [0-5], 2 days [6-11]). The review of 12-19 used the same
   coin flip: the MARTIS first-hour short beat it by about 4 points in 2024 and 2025. */
let AT_RAGG = new Map();
function atRandReset() { AT_RAGG = new Map(); }
const atWin = m => AT_TIMES.findIndex(t => m >= t[2] && m < t[3]);
const AT_NST = 5;   // switch states: 0 none, 1 both +, 2 both −, 3 0DTE + / all −, 4 0DTE − / all +
/* v6.12: tr(j, dir) = the trade at bar j (atTrade); the pool also keeps the mean trade result per TP step (out [12-17] same day,
   [18-23] 2 days), from about 40 bars a day (every other 5-min bar, every 10th minute) (each trade walks the rest of the day) */
function atRandTab(key, n, mAt, cAt, sH, sL, unit, nh, nl, stAt = () => 0, tr = null, fH = sH, fL = sL) {   // v6.15 fH / fL: the full day's best, for the 2-day hold
  const K = AT_LV.length, z = f => [0, 1].map(() => AT_TIMES.flatMap(() => Array.from({ length: AT_NST }, f)));
  let A = AT_RAGG.get(key);
  if (!A) { A = { s: z(() => new Float64Array(4 * K)), c1: z(() => 0), c2: z(() => 0), k1: z(() => 0), k2: z(() => 0), out: z(() => new Float32Array(4 * K)) }; AT_RAGG.set(key, A); }
  const every = Math.max(1, Math.round(n / 40));
  for (let j = 0; j < n; j++) {
    const w0 = atWin(mAt(j)); if (w0 < 0) continue;
    const w = w0 * AT_NST + stAt(j), c = cAt(j), last = sH[j] < -1e11;
    for (let s = 0; s < 2; s++) {
      const dir = s ? -1 : 1, up = dir > 0 ? sH[j] - c : c - sL[j], f1 = Math.max(0, (last ? 0 : up) / unit);
      const ff = fH === sH ? f1 : Math.max(0, (last ? 0 : dir > 0 ? fH[j] - c : c - fL[j]) / unit);
      const f2 = nh != null ? Math.max(ff, (dir > 0 ? nh - c : c - nl) / unit) : null, t = A.s[s][w];
      A.c1[s][w]++; if (f2 != null) A.c2[s][w]++;
      for (let k = 0; k < K; k++) { if (f1 >= AT_LV[k]) t[k]++; if (f2 != null && f2 >= AT_LV[k]) t[K + k]++; }
      if (tr && j % every === 0) {
        const T = tr(j, dir).o; A.k1[s][w]++; for (let k = 0; k < K; k++) t[2 * K + k] += T[k];
        if (!isNaN(T[K])) { A.k2[s][w]++; for (let k = 0; k < K; k++) t[3 * K + k] += T[K + k]; }
      }
    }
  }
  return A.out;
}
function atRandDone() {
  const K = AT_LV.length;
  for (const A of AT_RAGG.values()) for (let s = 0; s < 2; s++) for (let w = 0; w < AT_TIMES.length * AT_NST; w++) {
    const o = A.out[s][w], t = A.s[s][w], a = A.c1[s][w], b = A.c2[s][w];
    const q1 = A.k1[s][w], q2 = A.k2[s][w];
    for (let k = 0; k < K; k++) { o[k] = a ? t[k] / a : 0; o[K + k] = b ? t[K + k] / b : 0; o[2 * K + k] = q1 ? t[2 * K + k] / q1 : 0; o[3 * K + k] = q2 ? t[3 * K + k] / q2 : 0; }
  }
}
const atRnd = (T, dir, m, st = 0) => { const w = atWin(m); return w < 0 || !T ? null : T[dir > 0 ? 0 : 1][w * AT_NST + st]; };
/* filter bits by id for a filter list (an id the list doesn't have gives 0) */
const AT_BITS = new Map();
function atBits(F) { let o = AT_BITS.get(F); if (!o) { o = {}; F.forEach((f, i) => { o[f.id] = 1 << i; }); AT_BITS.set(F, o); } return o; }
/* v6.07 TP unit: "atr" = the 14-session daily ATR (default), "em" = the day's expected move from the map pack (bars modules) */
let AT_UNIT = "atr";
/* the map print in force at bar b: the newest 10:00 / 12:00 / 3:00 print, before 10:00 the day before's 3:00 print */
function atPrint(B, D, b) { const si = D.snapAt[b]; return si >= 0 ? [D, si] : [B.days[D.di - 1], 2]; }
function atSwState(B, D, b) {
  const [P, q] = atPrint(B, D, b), g = P && P.mp && P.mp.g; if (!g) return 0;
  const a = g[q * 2], c = g[q * 2 + 1]; return !a || !c ? 0 : a > 0 ? (c > 0 ? 1 : 3) : (c > 0 ? 4 : 2);
}
const AT_SWID = [null, "wPP", "wNN", "wPN", "wNP"];
const atSwBits = (F, st) => st ? atBits(F)[AT_SWID[st]] || 0 : 0;
function atEmDay(D, add) {
  const em = D.mp && D.mp.em, pc = D.pc; if (!em || !pc) return;
  EM_Q.forEach((q, qi) => {
    for (const side of [1, -1]) {
      const lvl = pc + side * q * em, out = x => side > 0 ? x > lvl : x < lvl;
      let prev = pc;
      for (let b = 0; b < D.N; b++) {
        if (out(D.c[b]) && !out(prev)) {   // the first close through this shelf
          let fail = -1; for (let j = b + 1; j <= b + 6 && j < D.N; j++) if (!out(D.c[j])) { fail = j; break; }
          if (fail >= 0) add(qi * 2 + 1, fail, -side); else if (b + 6 < D.N) add(qi * 2, b + 6, side);
          break;
        }
        prev = D.c[b];
      }
    }
  });
}
function atLadDay(F, B, D, add) {
  const bits = atBits(F), N = D.N;
  for (let b = 2; b < N; b += 3) {   // 15-min closes: 9:45, 10:00, ... (the third 5-min bar of each)
    const [P, q] = atPrint(B, D, b), S = P && P.mp && P.mp.s && P.mp.s[q];
    if (!S || !S.length) continue;
    const heavy = S.slice(0, 5).map((x, r) => ({ ...x, r })).sort((x, y) => x.k - y.k);
    const fake = heavy.slice(1).map((x, i) => ({ ...x, k: (x.k + heavy[i].k) / 2 }));
    const prev = b >= 5 ? D.c[b - 3] : D.pc, c = D.c[b];
    if (!prev) continue;
    [heavy, fake].forEach((L, kind) => {
      for (const s of L) {
        const cross = prev >= s.k && c < s.k ? -1 : prev < s.k && c >= s.k ? 1 : 0;
        if (!cross) continue;
        LAD_ENT.forEach(([, kd, cr, way], e) => {
          if (kd !== kind || cr !== cross) return;
          const dir = cross * way, nx = heavy.filter(h => h.k !== s.k && (dir > 0 ? h.k > c : h.k < c)).map(h => Math.abs(h.k - c));
          let x = (bits[s.r === 0 ? "lr1" : ""] || 0) | (s.r < 3 ? bits.lr3 || 0 : 0) | (s.z >= 500 ? bits.lzD || 0 : bits.lzL || 0) | (s.w > 0 ? bits.lsP || 0 : bits.lsN || 0);
          x |= nx.length && Math.min(...nx) <= 0.5 * D.atr ? bits.lnW || 0 : bits.lnF || 0;
          add(e, b, dir, x);
        });
      }
    });
  }
}
/* v6.09 a cloud read for a trade: with = long over the top / short under the bottom, against = the reverse, inside = neither */
const atCloudBits = (top, bot, c, dir, wB, aB) => !(top > 0) ? 0 : (dir > 0 ? c > top : c < bot) ? wB : (dir > 0 ? c < bot : c > top) ? aB : 0;
/* v6.09 the daily MTF clouds per day: [top, bottom] of the daily EMA 20 / 21 / 34 / 50 of the closes before that day */
function atDailyMtf(B) {
  if (B.dmtf) return B.dmtf;
  const E = [20, 21, 34, 50].map(n => ({ k: 2 / (n + 1), a: null })), out = [];
  B.days.forEach((D, i) => {
    out[D.di] = i >= 50 ? [Math.max(...E.map(e => e.a)), Math.min(...E.map(e => e.a))] : null;
    const cl = D.c[D.N - 1]; for (const e of E) e.a = e.a == null ? cl : e.a + (cl - e.a) * e.k;
  });
  return B.dmtf = out;
}
function atBarDay(mod, B, D, out) {
  const F = AT_MODS[mod].F, N = D.N, BI = atBits(F), bit = id => BI[id] || 0;
  const D1 = B.days[D.di + 1] || null, atr = AT_UNIT === "em" ? D.mp && D.mp.em : D.atr;
  if (!atr || !(atr > 0)) return;
  // best high / low after each bar (same day), for the move from the entry
  const sH = new Float64Array(N), sL = new Float64Array(N); let H = -1e12, L = 1e12;
  for (let i = N - 1; i >= 0; i--) { sH[i] = H; sL[i] = L; H = Math.max(H, D.h[i]); L = Math.min(L, D.l[i]); }
  // v6.15 out by noon: the best high / low only up to the 12:00 close for an entry before it (qH / qL); exit bar per entry
  const noon = AT_EXIT === "noon" && N > AT_NOON_B + 1, XB = b => noon && b < AT_NOON_B ? AT_NOON_B : N - 1;
  let qH = sH, qL = sL;
  if (noon) { qH = Float64Array.from(sH); qL = Float64Array.from(sL); let h = -1e12, l = 1e12;
    for (let i = AT_NOON_B; i >= 0; i--) { if (i < AT_NOON_B) { qH[i] = h; qL[i] = l; } h = Math.max(h, D.h[i]); l = Math.min(l, D.l[i]); } }
  let nH = -1e12, nL = 1e12; if (D1) for (let i = 0; i < D1.N; i++) { nH = Math.max(nH, D1.h[i]); nL = Math.min(nL, D1.l[i]); }
  const cl = D.c[N - 1], ncl = D1 ? D1.c[D1.N - 1] : null;   // the closes each hold exits at
  const T60 = tfOver(B, D, "60"), T10 = tfOver(B, D, "10"), DM = atDailyMtf(B)[D.di], yr = D.yr, p = yr <= 2024 ? 0 : yr === 2025 ? 1 : 2;
  const ST = Array.from({ length: N }, (_, b) => atSwState(B, D, b));
  const TRF = (b, dir) => atTrade(dir, D.c[b], atr, N, D.h, D.l, b, cl, sH[b], sL[b], D1, D1 ? nH : null, D1 ? nL : null, D1 ? ncl : null);
  const TR = (b, dir) => {   // v6.15 out by noon: the same-day trade stops at the 12:00 close; the 2-day trade is the full one
    const T = TRF(b, dir); if (XB(b) === N - 1) return T;
    const Q = atTrade(dir, D.c[b], atr, AT_NOON_B + 1, D.h, D.l, b, D.c[AT_NOON_B], qH[b], qL[b], null, null, null, null);
    for (let k = 0; k < AT_LV.length; k++) T.o[k] = Q.o[k];
    return { o: T.o, a1: Q.a1, a2: T.a2 };
  };
  const RT = atRandTab(B.tk + "|" + p, N, b => 570 + 5 * b, b => D.c[b], qH, qL, atr, D1 ? nH : null, D1 ? nL : null, b => ST[b], TR, sH, sL);
  const add = (e, b, dir, extra = 0) => {
    if (!dir) return;
    const c = D.c[b], si = D.snapAt[b], s = si >= 0 ? D.snaps[si] : null, m = 570 + 5 * b;
    let mask = 0;
    if (s) { const d = Math.abs(s.king - c) / c * 100, side = atSg(s.king - c);
      if (side === -dir && d <= 0.3) mask |= bit("kF3"); if (side === -dir && d <= 0.5) mask |= bit("kF5");
      if (side === dir && d <= 0.3) mask |= bit("kM3"); if (side === dir && d <= 0.5) mask |= bit("kM5");
      if (s.gs > 0) mask |= bit("gP"); if (s.gs < 0) mask |= bit("gN"); }
    const tr = atSg(T60.e34[b] - T60.e50[b]); if (tr && tr === dir) mask |= bit("tW"); if (tr && tr === -dir) mask |= bit("tA");
    mask |= atCloudBits(Math.max(T60.e34[b], T60.e50[b]), Math.min(T60.e34[b], T60.e50[b]), c, dir, bit("hW"), bit("hA"));
    if (DM) mask |= atCloudBits(DM[0], DM[1], c, dir, bit("dW"), bit("dA"));
    mask |= atCloudBits(Math.max(T10.e34[b], T10.e50[b]), Math.min(T10.e34[b], T10.e50[b]), c, dir, bit("oW"), bit("oA"));
    if (atSg(D.e5[b] - D.e12[b]) === dir) mask |= bit("cW");
    if (atSg(c - D.vw[b]) === dir) mask |= bit("vW");
    if (D.va[b] > 0 && D.v[b] >= 2 * D.va[b]) mask |= bit("vo");
    mask |= atSwBits(F, ST[b]) | extra | bit(m < 690 ? "b11" : "a11");
    mask |= atTimeBits(F, m); mask |= bit(dir > 0 ? "sL" : "sS");
    const last = sH[b] < -1e11, mv = (X, Y) => Math.max(0, (last ? 0 : dir > 0 ? X[b] - c : c - Y[b]) / atr);
    const f1 = mv(qH, qL), f2 = D1 ? Math.max(mv(sH, sL), (dir > 0 ? nH - c : c - nL) / atr) : null;   // v6.15 f1 to noon when out by noon
    // prices: exit = the close the hold runs to, best = the best price reached before it
    const bp = (X, Y) => last ? c : dir > 0 ? Math.max(c, X[b]) : Math.min(c, Y[b]), b1 = bp(qH, qL), bf = bp(sH, sL);
    const b2 = D1 ? (dir > 0 ? Math.max(bf, nH) : Math.min(bf, nL)) : null;
    out.push({ e, tk: B.tk, date: D.date, p, m, dir, px: c, f1, f2, x1: D.c[XB(b)], x2: ncl, b1, b2, mask, r: atRnd(RT, dir, m, ST[b]), v: atV(TR(b, dir)) });
  };
  if (mod === "requiem") {
    const q = typeof RQ_SIG !== "undefined" && B.tk === "SPY" ? RQ_SIG[D.date] : null;
    if (q && q[0] >= 0 && q[0] < N) { add(0, q[0], q[1]); add(q[2] ? 1 : 2, q[0], q[1]); }
  } else if (mod === "emband") atEmDay(D, add);
  else if (mod === "ladder") atLadDay(F, B, D, add);
  else if (mod === "ripster") {
    const rules = RIP_ENT.map(([, r]) => ({ ...r, p: { ...r.p }, cool: 0 }));
    for (const f of ripReplay({ B, D }, rules, B.tk).fires) add(f.ri, f.i, f.dir);
    if (N > RIP_1040 && D.atr > 0) {   // v6.09 10:40 algo time (the move is read in daily ATR whatever the TP unit)
      const mv = (D.c[RIP_1040] - D.c[RIP_1000]) / D.atr;
      if (Math.abs(mv) >= 0.2) RIP_X.forEach(([, way], k) => add(RIP_ENT.length + k, RIP_1040, way * atSg(mv)));
    }
    if (D.atr > 0) RIP_CT.forEach(([, last, POS], k) => {   // v6.13 counter-trend runners: the first 5-min close that qualifies, once a day
      let hi = -1e12, lo = 1e12;
      for (let b = 0; b <= last && b < N; b++) {
        hi = Math.max(hi, D.h[b]); lo = Math.min(lo, D.l[b]);
        if (b < RIP_CT_B0) continue;
        const c = D.c[b], mv = (c - D.o[0]) / D.atr, dir = atSg(mv), pos = (c - lo) / Math.max(hi - lo, 1e-9);
        if (Math.abs(mv) < RIP_CT_MV || (dir > 0 ? pos < POS : pos > 1 - POS)) continue;
        if (atSg(T60.e34[b] - T60.e50[b]) !== -dir) continue;
        add(RIP_ENT.length + RIP_X.length + k, b, dir); break;
      }
    });
  } else {
    // v6.08: each break carries its box (size bits) and "held 1 bar" waits for the next candle's close past the box
    const bxBits = bx => { if (!D.atr) return 0; const r = (bx.top - bx.bot) / D.atr;
      return r >= 0.5 ? bit("bxL") | bit("bxM") : r >= 0.35 ? bit("bxM") : bit("bxS"); };
    MT_ENT.forEach(([, tf, n, hold], e) => {
      if (tf === "d") {
        const dv = darvas(D, n), M = atBoxMap(dv);
        for (let b = 1; b < N; b++) { if (!dv.brk[b]) continue; const bx = M.get(b), dir = dv.brk[b];
          if (!hold) { add(e, b, dir, bx ? bxBits(bx) : 0); continue; }
          const q = b + 1; if (bx && q < N && (dir < 0 ? D.c[q] < bx.bot : D.c[q] > bx.top)) add(e, q, dir, bxBits(bx)); }
        return;
      }
      const T = tfOver(B, D, tf), X = T.X, M = atBoxMap(X.dv(n));
      for (let b = 1; b < N; b++) {
        const j = T.cj[b], bx = j >= 0 ? M.get(j) : null; if (!bx) continue;
        if (!hold) { add(e, b, bx.dir, bxBits(bx)); continue; }
        const q = j + 1; if (q >= X.N || X.day[q] !== D.di) continue;
        if (bx.dir < 0 ? X.c[q] < bx.bot : X.c[q] > bx.top) { const b2 = X.l5[q]; if (b2 < N) add(e, b2, bx.dir, bxBits(bx)); }
      }
    });
  }
}
async function atCollectBars(mod, tks, prog, stop) {
  const ev = []; atRandReset();
  for (let t = 0; t < tks.length; t++) {
    const B = await loadBars(tks[t]);
    attachMaps(B, await loadMaps(tks[t]));   // v6.07: two switches, EM, strikes (missing pack = those filters / modules stay empty)
    for (let i = 0; i < B.days.length; i++) {
      atBarDay(mod, B, B.days[i], ev);
      if (i % 40 === 39) { prog(t + i / B.days.length, tks.length); await new Promise(r => setTimeout(r)); if (stop()) return null; }
    }
  }
  prog(tks.length, tks.length); atRandDone();
  return ev;
}

/* ---------------- events from the recorded maps ---------------- */
/* daily bars -> {date: {atr, nh, nl}}: the ATR through the day before (v6.17: Ripster's Wilder RMA 14, as studio/real.js), and the next session's high / low */
function atDailyMap(bars) {
  const xs = bars.map(b => { const t = b.t > 1e12 ? b.t / 1000 : b.t; return { d: new Date((t + 43200) * 1000).toISOString().slice(0, 10), h: b.h, l: b.l, c: b.c }; }).sort((a, b) => a.d < b.d ? -1 : 1);
  const out = {}, trs = [];
  let rma = null;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i], pc = i ? xs[i - 1].c : x.c, nx = xs[i + 1];
    out[x.d] = { atr: trs.length >= 5 ? (rma != null ? rma : trs.reduce((s, v) => s + v, 0) / trs.length) : null, nh: nx ? nx.h : null, nl: nx ? nx.l : null, nc: nx ? nx.c : null };
    const tr = Math.max(x.h, pc) - Math.min(x.l, pc);
    trs.push(tr);
    if (rma != null) rma = (rma * 13 + tr) / 14; else if (trs.length === 14) rma = trs.reduce((s, v) => s + v, 0) / 14;
  }
  return out;
}
function atMapDay(mod, d, sym, day, dm, half, out) {
  const A = AT_MODS[mod], F = AT_FMAP, bit = id => 1 << F.findIndex(f => f.id === id), x = dm && dm[day];
  if (!x || !x.atr) return false;
  const rules = A.raw.filter(r => r[2] > 0).map(([, r]) => ({ ...r, p: { ...r.p }, cool: 0 }));
  const R = A.replay(d, rules, sym), rows = R.rows, byI = new Map(rows.map((r, j) => [r.i, j]));
  const sH = new Float64Array(rows.length), sL = new Float64Array(rows.length); let H = -1e12, L = 1e12;
  for (let j = rows.length - 1; j >= 0; j--) { sH[j] = H; sL[j] = L; H = Math.max(H, rows[j].spot); L = Math.min(L, rows[j].spot); }
  const SP = rows.map(r => r.spot), X1 = SP[SP.length - 1], X2 = x.nh != null ? x.nc ?? null : null;
  const TR = (j, dir) => atTrade(dir, SP[j], x.atr, SP.length, SP, SP, j, X1, sH[j], sL[j], null, x.nh, x.nl, X2);
  const RT = atRandTab(sym + "|" + half, rows.length, j => rows[j].m, j => rows[j].spot, sH, sL, x.atr, x.nh, x.nl, () => 0, TR);
  for (const f of R.fires) {
    if (f.k == null || f.k === f.spot) continue;
    const j = byI.get(f.i); if (j == null) continue;
    const row = rows[j].row; let net = 0, kg = null, kv = 0;
    for (const [s, g] of row) { net += g; if (Math.abs(g) > kv) { kv = Math.abs(g); kg = s; } }
    for (const way of [1, -1]) {
      const dir = way * atSg(f.k - f.spot), e = f.ri * 2 + (way > 0 ? 0 : 1);
      let mask = 0;
      if (kg != null && kg !== f.spot) mask |= bit(atSg(kg - f.spot) === dir ? "kT" : "kA");
      if (net > 0) mask |= bit("gP"); if (net < 0) mask |= bit("gN");
      mask |= atTimeBits(F, f.m); mask |= bit(dir > 0 ? "sL" : "sS");
      const c = f.spot, last = sH[j] < -1e11, up = dir > 0 ? sH[j] - c : c - sL[j], f1 = Math.max(0, (last ? 0 : up) / x.atr);
      const f2 = x.nh != null ? Math.max(f1, (dir > 0 ? x.nh - c : c - x.nl) / x.atr) : null;
      const b1 = last ? c : dir > 0 ? Math.max(c, sH[j]) : Math.min(c, sL[j]), b2 = x.nh != null ? (dir > 0 ? Math.max(b1, x.nh) : Math.min(b1, x.nl)) : null;
      out.push({ e, tk: sym, date: day, p: half, m: f.m, dir, px: c, f1, f2, x1: rows[rows.length - 1].spot, x2: x.nc ?? null, b1, b2, mask, r: atRnd(RT, dir, f.m), v: atV(TR(j, dir)) });
    }
  }
  return true;
}

/* ---------------- events from GHOST's saved runs (v6.03) ---------------- */
const AT_ETF = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const atEtMin = ts => { const [h, m] = AT_ETF.format(new Date(ts * 1000)).split(":").map(Number); return h * 60 + m; };
/* runs: [[ts, spot, {list: {strike: rank}}], ...] for one ticker and day; bars: 1-minute [{t, o, h, l, c}] (t in seconds);
   dm: the ticker's daily ATR and next session's high / low / close. A signal = what changed since the run before. */
function atGhostDay(sym, day, runs, bars, dm, half, out) {
  const F = AT_FGHOST, bit = id => 1 << F.findIndex(f => f.id === id), x = dm && dm[day];
  if (!x || !x.atr) return false;
  const B = (bars || []).map(b => ({ m: atEtMin(b.t > 1e12 ? b.t / 1000 : b.t), h: b.h, l: b.l, c: b.c })).filter(b => b.m >= 570 && b.m < 960).sort((a, b) => a.m - b.m);
  if (B.length < 30) return false;
  const n = B.length, sH = new Float64Array(n), sL = new Float64Array(n); let H = -1e12, L = 1e12;
  for (let j = n - 1; j >= 0; j--) { sH[j] = H; sL[j] = L; H = Math.max(H, B[j].h); L = Math.min(L, B[j].l); }
  const HB = B.map(b => b.h), LB = B.map(b => b.l), X2 = x.nh != null ? x.nc ?? null : null;
  const TR = (j, dir) => atTrade(dir, B[j].c, x.atr, n, HB, LB, j, B[n - 1].c, sH[j], sL[j], null, x.nh, x.nl, X2);
  const RT = atRandTab(sym + "|" + half, n, j => B[j].m, j => B[j].c, sH, sL, x.atr, x.nh, x.nl, () => 0, TR);
  const top = (r, k, nn) => r && r[k] != null && r[k] <= nn;
  let prev = null, j = 0;
  for (const [ts, spot, ranks] of runs) {
    const m = atEtMin(ts);
    if (m < 570 || m >= 960 || !spot || !ranks) { continue; }
    const pr = prev; prev = ranks;
    if (!pr) continue;   // the day's first run has nothing to compare with
    while (j + 1 < n && B[j + 1].m <= m) j++;
    if (B[j].m > m) continue;
    const c = B[j].c, last = sH[j] < -1e11;
    GH_ENT.forEach(([, r], ri) => {
      const { tf, sg } = r.p, cur = ranks[tf] || {}, old = pr[tf] || {};
      const no1Old = Object.keys(old).find(k => old[k] === 1);
      for (const k in cur) {
        const rk = cur[k], was = old[k], K = +k, dist = Math.abs(K - spot) / spot;
        if (!(K > 0) || K === spot) continue;
        const fire = sg === "no1" ? rk === 1 && no1Old !== k : sg === "deb" ? rk <= 10 && (was == null || was > 10)
          : (was != null && was - rk >= 5 && (sg === "clb" || dist >= 0.03));
        if (!fire) continue;
        for (const way of [1, -1]) {
          const dir = way * atSg(K - spot), e = ri * 2 + (way > 0 ? 0 : 1);
          let mask = bit(dist < 0.01 ? "dN" : dist < 0.03 ? "dM" : "dF");
          if (rk === 1) mask |= bit("r1"); if (rk <= 3) mask |= bit("r3");
          if (top(ranks["1D"], k, 5)) mask |= bit("cD"); if (top(ranks.TODAY, k, 5)) mask |= bit("cT");
          mask |= atTimeBits(F, m); mask |= bit(dir > 0 ? "sL" : "sS");
          const up = dir > 0 ? sH[j] - c : c - sL[j], f1 = Math.max(0, (last ? 0 : up) / x.atr);
          const f2 = x.nh != null ? Math.max(f1, (dir > 0 ? x.nh - c : c - x.nl) / x.atr) : null;
          const b1 = last ? c : dir > 0 ? Math.max(c, sH[j]) : Math.min(c, sL[j]), b2 = x.nh != null ? (dir > 0 ? Math.max(b1, x.nh) : Math.min(b1, x.nl)) : null;
          out.push({ e, tk: sym, date: day, p: half, m, dir, px: c, f1, f2, x1: B[n - 1].c, x2: x.nc ?? null, b1, b2, mask, k: K, r: atRnd(RT, dir, m), v: atV(TR(j, dir)) });
        }
      }
    });
  }
  return true;
}

/* ---------------- events from TRINITY's logged episodes (v6.04) ---------------- */
/* eps: that day's episodes as objects (t_et, grade, bias, env, trend, flip, vix, repeat); bars: SPY 1-minute [{t, h, l, c}];
   dm: SPY's daily ATR and next session's high / low / close. Each episode is an alert in its side, at its minute, on SPY. */
function atTrinityDay(day, eps, bars, dm, half, out) {
  const F = AT_FTRI, bit = id => 1 << F.findIndex(f => f.id === id), x = dm && dm[day];
  if (!x || !x.atr) return false;
  const B = (bars || []).map(b => ({ m: atEtMin(b.t > 1e12 ? b.t / 1000 : b.t), h: b.h, l: b.l, c: b.c })).filter(b => b.m >= 570 && b.m < 960).sort((a, b) => a.m - b.m);
  if (B.length < 30) return false;
  const n = B.length, sH = new Float64Array(n), sL = new Float64Array(n); let H = -1e12, L = 1e12;
  for (let j = n - 1; j >= 0; j--) { sH[j] = H; sL[j] = L; H = Math.max(H, B[j].h); L = Math.min(L, B[j].l); }
  const HB = B.map(b => b.h), LB = B.map(b => b.l), X2 = x.nh != null ? x.nc ?? null : null;
  const TR = (j, dir) => atTrade(dir, B[j].c, x.atr, n, HB, LB, j, B[n - 1].c, sH[j], sL[j], null, x.nh, x.nl, X2);
  const RT = atRandTab("SPY|" + half, n, j => B[j].m, j => B[j].c, sH, sL, x.atr, x.nh, x.nl, () => 0, TR);
  for (const ep of eps) {
    const [hh, mm] = String(ep.t_et || "").split(":").map(Number), m = hh * 60 + mm, dir = ep.bias === "bull" ? 1 : ep.bias === "bear" ? -1 : 0;
    if (!dir || !(m >= 570 && m < 960) || (ep.grade !== "A" && ep.grade !== "B")) continue;
    let j = -1; for (let q = 0; q < n && B[q].m <= m; q++) j = q;
    if (j < 0) continue;
    let mask = 0;
    if (ep.trend === "with") mask |= bit("tW"); if (ep.trend === "against") mask |= bit("tA"); if (ep.trend === "chop") mask |= bit("tC");
    if (ep.flip === "with") mask |= bit("fW"); if (ep.flip === "against") mask |= bit("fA");
    if (ep.vix) mask |= bit(ep.vix < 15 ? "v1" : ep.vix < 20 ? "v2" : "v3");
    mask |= bit(ep.repeat ? "r1" : "r0");
    mask |= atTimeBits(F, m); mask |= bit(dir > 0 ? "sL" : "sS");
    const c = B[j].c, last = sH[j] < -1e11, up = dir > 0 ? sH[j] - c : c - sL[j], f1 = Math.max(0, (last ? 0 : up) / x.atr);
    const f2 = x.nh != null ? Math.max(f1, (dir > 0 ? x.nh - c : c - x.nl) / x.atr) : null;
    const b1 = last ? c : dir > 0 ? Math.max(c, sH[j]) : Math.min(c, sL[j]), b2 = x.nh != null ? (dir > 0 ? Math.max(b1, x.nh) : Math.min(b1, x.nl)) : null;
    const TRv = atV(TR(j, dir));
    TRI_ENT.forEach(([, r], e) => {
      if (!(r.g === "AB" || r.g === ep.grade) || !(r.env === "any" || r.env === ep.env)) return;
      out.push({ e, tk: "SPY", date: day, p: half, m, dir, px: c, f1, f2, x1: B[n - 1].c, x2: x.nc ?? null, b1, b2, mask, r: atRnd(RT, dir, m), v: TRv });
    });
  }
  return true;
}

/* ---------------- VIX king alerts (v6.05) ---------------- */
/* rows: the day's VIX levels [[ts, spot, gex_king], ...] (the server's /api/levels, about one a minute). The same rule as the
   bot's REAPER VIX alert (reaper.vix_check): the first king is the baseline; a different king must hold `hold` minutes, then
   it fires and becomes the king. -> [{h, m, ts, old, k, spot}] for every hold in VK_HOLD */
function atVixFires(rows) {
  const out = [];
  for (const h of VK_HOLD) {
    let cur = null, cand = null, ct = 0;
    for (const [ts, spot, k] of rows || []) {
      if (k == null || !spot) continue;
      if (cur == null) { cur = k; continue; }
      if (k === cur) { cand = null; continue; }
      if (cand !== k) { cand = k; ct = ts; }
      if (ts - ct >= h * 60) { out.push({ h, m: atEtMin(ts), ts, old: cur, k, spot }); cur = k; cand = null; }
    }
  }
  return out;
}
/* one ticker's day: every fire is an alert on it, at the fire's minute, short when the new king is above VIX spot */
function atVixDay(sym, day, fires, bars, dm, half, out) {
  const F = AT_FVIX, bit = id => 1 << F.findIndex(f => f.id === id), x = dm && dm[day];
  if (!x || !x.atr) return false;
  const B = (bars || []).map(b => ({ m: atEtMin(b.t > 1e12 ? b.t / 1000 : b.t), h: b.h, l: b.l, c: b.c })).filter(b => b.m >= 570 && b.m < 960).sort((a, b) => a.m - b.m);
  if (B.length < 30) return false;
  const n = B.length, sH = new Float64Array(n), sL = new Float64Array(n); let H = -1e12, L = 1e12;
  for (let j = n - 1; j >= 0; j--) { sH[j] = H; sL[j] = L; H = Math.max(H, B[j].h); L = Math.min(L, B[j].l); }
  const HB = B.map(b => b.h), LB = B.map(b => b.l), X2 = x.nh != null ? x.nc ?? null : null;
  const TR = (j, dir) => atTrade(dir, B[j].c, x.atr, n, HB, LB, j, B[n - 1].c, sH[j], sL[j], null, x.nh, x.nl, X2);
  const RT = atRandTab(sym + "|" + half, n, j => B[j].m, j => B[j].c, sH, sL, x.atr, x.nh, x.nl, () => 0, TR);
  for (const f of fires) {
    if (!(f.m >= 570 && f.m < 960) || f.k === f.spot) continue;
    let j = -1; for (let q = 0; q < n && B[q].m <= f.m; q++) j = q;
    if (j < 0) continue;
    const say = f.k > f.spot ? -1 : 1, dist = Math.abs(f.k - f.spot), hi = VK_HOLD.indexOf(f.h);
    for (const way of [1, -1]) {
      const dir = say * way, e = hi * 2 + (way > 0 ? 0 : 1);
      let mask = bit(f.k > f.old ? "kU" : "kD") | bit(dist <= 1 ? "d1" : dist <= 2 ? "d2" : "d3") | bit(f.spot < 15 ? "v1" : f.spot < 20 ? "v2" : "v3") | bit(f.k > f.spot ? "pA" : "pB");
      mask |= atTimeBits(F, f.m); mask |= bit(dir > 0 ? "sL" : "sS");
      const c = B[j].c, last = sH[j] < -1e11, up = dir > 0 ? sH[j] - c : c - sL[j], f1 = Math.max(0, (last ? 0 : up) / x.atr);
      const f2 = x.nh != null ? Math.max(f1, (dir > 0 ? x.nh - c : c - x.nl) / x.atr) : null;
      const b1 = last ? c : dir > 0 ? Math.max(c, sH[j]) : Math.min(c, sL[j]), b2 = x.nh != null ? (dir > 0 ? Math.max(b1, x.nh) : Math.min(b1, x.nl)) : null;
      out.push({ e, tk: sym, date: day, p: half, m: f.m, dir, px: c, f1, f2, x1: B[n - 1].c, x2: x.nc ?? null, b1, b2, mask, r: atRnd(RT, dir, f.m), v: atV(TR(j, dir)) });
    }
  }
  return true;
}

/* ---------------- the sweep ---------------- */
/* every filter set: none, one, or two from different groups */
function atSets(F, maxF) {
  const sets = [[]];
  if (maxF >= 1) F.forEach((f, i) => sets.push([i]));
  if (maxF >= 2) F.forEach((f, i) => F.forEach((g, j) => { if (j > i && g.g !== f.g) sets.push([i, j]); }));
  return sets;
}
const atZ = () => new Array(AT_LV.length).fill(0);
const atAcc = () => ({ n: 0, nd: 0, c1: atZ(), c2: atZ(), n2: 0, s1: 0, s2: 0, ld: "",
  r1: atZ(), r2: atZ(),   // r1 / r2: random-entry hit sums (v6.07)
  v: new Float64Array(38) });   // v6.12: the alerts' trade rows (atV) [0-23], random mean results [24-35], worst moves [36-37]
/* several accumulators added up (the day count isn't known for a sum, so it reads as null) */
function atSum(as) {
  if (as.length === 1) return as[0];
  const t = atAcc(); t.nd = null;
  for (const a of as) { t.n += a.n; t.n2 += a.n2; t.s1 += a.s1; t.s2 += a.s2; for (let k = 0; k < AT_LV.length; k++) { t.c1[k] += a.c1[k]; t.c2[k] += a.c2[k]; t.r1[k] += a.r1[k]; t.r2[k] += a.r2[k]; }
    for (let i = 0; i < 38; i++) t.v[i] += a.v[i]; }
  return t;
}
function atAdd(a, x) {
  a.n++; const dk = x.tk + x.date; if (dk !== a.ld) { a.nd++; a.ld = dk; }
  a.s1 += x.f1; for (let k = 0; k < AT_LV.length; k++) if (x.f1 >= AT_LV[k]) a.c1[k]++;
  if (x.f2 != null) { a.n2++; a.s2 += x.f2; for (let k = 0; k < AT_LV.length; k++) if (x.f2 >= AT_LV[k]) a.c2[k]++; }
  if (x.r) { const K = AT_LV.length; for (let k = 0; k < K; k++) { a.r1[k] += x.r[k]; if (x.f2 != null) a.r2[k] += x.r[K + k]; } }
  if (x.v) {   // v6.12
    const v = x.v, q = a.v, r = x.r, K = AT_LV.length;
    for (let i = 0; i < 24; i++) q[i] += v[i];
    q[36] += v[24]; q[37] += v[25];
    if (r && r.length >= 4 * K) { for (let k = 0; k < K; k++) q[24 + k] += r[2 * K + k]; if (x.f2 != null) for (let k = 0; k < K; k++) q[30 + k] += r[3 * K + k]; }
  }
}
const atFin = a => ({ n: a.n, nd: a.nd, n2: a.n2, tp1: a.c1.map(c => a.n ? c / a.n * 100 : null), tp2: a.c2.map(c => a.n2 ? c / a.n2 * 100 : null),
  m1: a.n ? a.s1 / a.n : null, m2: a.n2 ? a.s2 / a.n2 : null,
  rp1: a.r1.map(c => a.n ? c / a.n * 100 : null), rp2: a.r2.map(c => a.n2 ? c / a.n2 * 100 : null),
  // v6.12: x = average result per trade, pf = won ÷ lost (null = nothing lost), wr = worst move against, rx = random's average result
  ...atFinT(a) });
function atFinT(a) {
  const K = AT_LV.length, v = a.v, n = a.n, n2 = a.n2, L = (o, d) => Array.from({ length: K }, (_, k) => d ? v[o + k] / d : null);
  const pf = (q, w, d) => Array.from({ length: K }, (_, k) => !d ? null : v[w + k] - v[q + k] > 1e-9 ? v[w + k] / (v[w + k] - v[q + k]) : null);
  return { x1: L(0, n), x2: L(K, n2), pf1: pf(0, 2 * K, n), pf2: pf(K, 3 * K, n2), wr1: n ? v[36] / n : null, wr2: n2 ? v[37] / n2 : null, rx1: L(4 * K, n), rx2: L(5 * K, n2) };
}
/* events of one entry (sorted by ticker, day, minute) through one filter set, then the cool-down, like a live alert */
function atPass(evs, need, cool, each) {
  let lk = "", lm = -1e9;
  for (const x of evs) {
    if ((x.mask & need) !== need) continue;
    const k = x.tk + x.date;
    if (k === lk && x.m - lm < cool) continue;
    lk = k; lm = x.m; each(x);
  }
}
async function atSweep(ev, nEnt, F, opt, prog, stop) {
  const by = Array.from({ length: nEnt }, () => []);
  for (const x of ev) by[x.e].push(x);
  for (const a of by) a.sort((x, y) => x.tk < y.tk ? -1 : x.tk > y.tk ? 1 : x.date < y.date ? -1 : x.date > y.date ? 1 : x.m - y.m);
  const sets = atSets(F, opt.maxF), out = [];
  for (let e = 0; e < nEnt; e++) {
    if (!by[e].length) continue;
    for (const s of sets) {
      // v6.01: every combo is also counted per side (B both / L longs / S shorts) and session (A all day / M morning, before
      // 12:00 ET / P afternoon), so the results can be ranked on any of the 9 views; key "side|session", "B|A" = everything.
      // Each alert goes to the whole (B|A) and to one of 4 cells (LM LP SM SP); the other views are sums of cells.
      // v6.12: each alert is added once, to its cell; the whole is the sum of the 4 cells plus its own count of days
      const need = s.reduce((m, i) => m | 1 << i, 0), dy = [0, 1, 2].map(() => ({ nd: 0, ld: "" })), cell = [0, 1, 2, 3].map(() => [atAcc(), atAcc(), atAcc()]);
      atPass(by[e], need, opt.cool, x => { const d = dy[x.p], dk = x.tk + x.date; if (dk !== d.ld) { d.nd++; d.ld = dk; } atAdd(cell[(x.dir > 0 ? 0 : 2) + (x.m < AT_NOON ? 0 : 1)][x.p], x); });
      const all = [0, 1, 2].map(p => { const t = atSum(cell.map(c => c[p])); t.nd = dy[p].nd; return t; });
      if (!all[0].n && !all[1].n) continue;
      const PX = { "B|A": all.map(atFin) }, cells = { "L|M": [0], "L|P": [1], "S|M": [2], "S|P": [3], "L|A": [0, 1], "S|A": [2, 3], "B|M": [0, 2], "B|P": [1, 3] };
      for (const k in cells) PX[k] = [0, 1, 2].map(p => atFin(atSum(cells[k].map(i => cell[i][p]))));
      out.push({ e, fs: s, P: PX["B|A"], PX });
    }
    prog(e + 1, nEnt); if (e % 2) { await new Promise(r => setTimeout(r)); if (stop()) return null; }
  }
  return { combos: out, by, sets: sets.length, view: "B|A" };
}
/* which numbers every combo shows (c.P follows it): side B both / L longs / S shorts, session A all day / M morning / P afternoon */
const AT_NOON = 720;   // 12:00 ET: an alert before it is a morning (AM) alert
const atSess = x => x.m < AT_NOON ? "M" : "P";
const atViewOk = (o, x) => (!o || !o.side || o.side === "B" || (o.side === "L" ? x.dir > 0 : x.dir < 0)) && (!o || !o.sess || o.sess === "A" || atSess(x) === o.sess);
function atSetView(R, o) {
  const v = ((o && o.side) || "B") + "|" + ((o && o.sess) || "A");
  if (R.view === v) return;
  for (const c of R.combos) c.P = c.PX ? c.PX[v] : c.P;
  R.view = v;
}
/* one combo split by ticker (for the detail card) */
function atByTicker(by, c, cool, o) {
  const need = c.fs.reduce((m, i) => m | 1 << i, 0), T = {};
  atPass(by[c.e], need, cool, x => { if (!atViewOk(o, x)) return; const a = T[x.tk] || (T[x.tk] = [atAcc(), atAcc(), atAcc()]); atAdd(a[x.p], x); });
  return Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v.map(atFin)]));
}
/* the last alerts of one combo, newest first (to check by eye) */
function atList(by, c, cool, max = 60, keep = () => true) {
  const need = c.fs.reduce((m, i) => m | 1 << i, 0), L = [];
  atPass(by[c.e], need, cool, x => { if (keep(x)) L.push(x); });
  return L.sort((a, b) => (b.date + String(b.m).padStart(4, "0")).localeCompare(a.date + String(a.m).padStart(4, "0"))).slice(0, max);
}
/* rank: a combo needs at least `min` alerts in the tune period; HELD = the check period (min/2 alerts or more) is no more than
   5 points lower and keeps at least half of the tune rate, so a 2% that drops to 1% doesn't count as held */
function atRank(R, opt) {
  atSetView(R, opt);
  const k = opt.lv, two = opt.hold === 2, h = two ? "tp2" : "tp1", nk = two ? "n2" : "n", xk = two ? "x2" : "x1", pk = two ? "pf2" : "pf1", rk = two ? "rx2" : "rx1";
  const val = (c, p) => c.P[p][h][k], g = (c, p, f) => c.P[p][f] ? c.P[p][f][k] : null;
  const rows = R.combos.filter(c => c.P[0][nk] >= opt.min && val(c, 0) != null);
  // v6.12: ranked on the trade result (ATR / TRADE: stop, TP step, hold), not the TP hit rate. tune / chk = ATR per trade in the
  // two periods, pt / pc = profit factor, rt / rc = a random entry's ATR per trade, et / ec = the lead over it.
  // HELD = made money (above 0 per trade) in both periods; BEATS RANDOM = ahead of the random entry in both.
  rows.forEach(c => { const ok1 = c.P[1][nk] >= Math.max(5, opt.min / 2);
    c.tpt = val(c, 0); c.tpc = ok1 ? val(c, 1) : null;
    c.tune = g(c, 0, xk); c.chk = ok1 ? g(c, 1, xk) : null; c.pt = g(c, 0, pk); c.pc = ok1 ? g(c, 1, pk) : null;
    c.held = c.tune != null && c.chk != null && c.tune > 0 && c.chk > 0;
    c.rt = g(c, 0, rk); c.rc = ok1 ? g(c, 1, rk) : null;
    c.et = c.tune == null || c.rt == null ? null : c.tune - c.rt; c.ec = c.chk == null || c.rc == null ? null : c.chk - c.rc;
    c.beat = c.et != null && c.ec != null && c.et > 0 && c.ec > 0; });
  // a filter that drops nothing gives the same alerts as the shorter combo: keep the shorter one only
  const seen = new Map();
  for (const c of rows) { const sig = c.e + "|" + c.P.map(p => p.n + ":" + p.n2 + ":" + p.tp1.join(",")).join("|"), o = seen.get(sig); if (!o || c.fs.length < o.fs.length) seen.set(sig, c); }
  const out = [...seen.values()], nz = x => x == null ? -1e9 : x, pfv = x => x == null ? 99 : x;
  const sk = { tune: c => nz(c.tune), chk: c => nz(c.chk), n: c => c.P[0][nk] + c.P[1][nk], best: c => (two ? c.P[0].m2 : c.P[0].m1) || 0,
    tp: c => nz(c.tpt), pf: c => c.chk == null ? -1e9 : Math.min(pfv(c.pt), pfv(c.pc)),
    edge: c => c.et == null || c.ec == null ? -1e9 : Math.min(c.et, c.ec) }[opt.sort || "tune"] || (c => nz(c.tune));
  out.sort((x, y) => sk(y) - sk(x) || y.P[0][nk] - x.P[0][nk]);
  return out;
}
/* a saved run for the server (/api/autotest/save, read by Claude through the GexVex connector): every combo's stats,
   and the alerts (entry, exits, best prices) of the top combos at each hold */
function atPack(mod, R, meta, cool, nTop = 20) {
  const r1 = x => x == null ? null : Math.round(x * 10) / 10, r2 = x => x == null ? null : Math.round(x * 100) / 100;
  const r3 = x => x == null ? null : Math.round(x * 1000) / 1000, L3 = a => (a || []).map(r3);
  const pk = P => P.map(p => ({ n: p.n, nd: p.nd, n2: p.n2, tp1: p.tp1.map(r1), tp2: p.tp2.map(r1), m1: r2(p.m1), m2: r2(p.m2), rp1: p.rp1.map(r1), rp2: p.rp2.map(r1),
    x1: L3(p.x1), x2: L3(p.x2), pf1: (p.pf1 || []).map(r2), pf2: (p.pf2 || []).map(r2), wr1: r2(p.wr1), wr2: r2(p.wr2), rx1: L3(p.rx1), rx2: L3(p.rx2) }));   // v6.12 trades
  // v6.01 C: raw counts of the 4 side × session cells (longs AM, longs PM, shorts AM, shorts PM), each period
  // [n, n2, 6 same-day TP counts, 6 two-day TP counts, sum best ATR same day, sum best ATR 2 days]; any view is a sum of cells
  const cnt = p => [p.n, p.n2, ...p.tp1.map(r => r == null ? 0 : Math.round(r * p.n / 100)), ...p.tp2.map(r => r == null ? 0 : Math.round(r * p.n2 / 100)),
    p.m1 == null ? 0 : r2(p.m1 * p.n), p.m2 == null ? 0 : r2(p.m2 * p.n2),
    ...p.rp1.map(r => r == null ? 0 : r2(r * p.n / 100)), ...p.rp2.map(r => r == null ? 0 : r2(r * p.n2 / 100))];   // v6.07: + 12 random-entry sums
  const combos = R.combos.map(c => c.PX ? { e: c.e, fs: c.fs, P: pk(c.PX["B|A"]), C: ["L|M", "L|P", "S|M", "S|P"].map(k => c.PX[k].map(cnt)) } : { e: c.e, fs: c.fs, P: pk(c.P) });
  // alerts for the top combos at each hold: 20 on everything, plus the top 6 of each side and of each session (v6.01)
  const pick = new Set(), alerts = {}, was = R.view.split("|");
  const views = [["B", "A", nTop], ["L", "A", 6], ["S", "A", 6], ["B", "M", 6], ["B", "P", 6]];
  for (const [side, sess, n] of views) for (const hold of [1, 2]) atRank(R, { lv: 1, hold, min: meta.min, sort: "tune", side, sess }).slice(0, n).forEach(c => pick.add(c));
  atSetView(R, { side: was[0], sess: was[1] });
  if (meta.sel) pick.add(meta.sel);
  // v6.00: up to 200 alerts from each period (newest first), so a bars run carries 2024 and 2025, not only the newest year.
  // 2026 stays out while it is locked in the app (🔒 SHOW 2026), the same as the NEWEST ALERTS table.
  const A0 = AT_MODS[mod], nP = A0.kind === "bars" ? (meta.reveal ? 3 : 2) : 2;
  for (const c of pick) alerts[c.e + "|" + c.fs.join(",")] = Array.from({ length: nP }, (_, i) => nP - 1 - i).flatMap(p => atList(R.by, c, cool, 200, x => x.p === p))
    .map(x => [x.date, x.m, x.tk, x.dir, r2(x.px), r2(x.f1), r2(x.f2), x.p, r2(x.x1), r2(x.b1), r2(x.x2), r2(x.b2)]);
  const A = AT_MODS[mod];
  return { module: mod, kind: A.kind, periods: meta.periods, tickers: meta.tickers, days: meta.days, halves: meta.halves, events: meta.events, app: meta.app,
    settings: { cool, maxF: meta.maxF, min: meta.min, reveal: A.kind === "bars" ? !!meta.reveal : true, unit: meta.unit || "atr", stop: meta.stop ?? AT_STOP, exit: meta.exit || AT_EXIT }, lv: AT_LV, ents: A.ents, filters: A.F.map(f => f.nm), combos, alerts };
}
if (typeof module !== "undefined") module.exports = { RIP_CT, atTrade, AT_NOON_B, AT_STOPS, atRandReset, atRandDone, AT_FMT, atRandTab, atEmDay, atLadDay, EM_ENT, LAD_ENT, AT_FLAD, AT_FEM, AT_FSW, atVixFires, atVixDay, VK_ENT, atTrinityDay, TRI_ENT, atGhostDay, GH_ENT, atPack, AT_LV, AT_FBAR, AT_FMTF, RIP_X, atDailyMtf, atCloudBits, AT_FMAP, AT_MODS, RIP_ENT, MT_ENT, PH_ENT, RK_ENT, atBarDay, atCollectBars, atDailyMap, atMapDay, atSets, atSweep, atByTicker, atList, atRank, atPass };
