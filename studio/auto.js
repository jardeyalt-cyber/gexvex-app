/* ⚡ AUTO TEST engine (v5.98). No DOM. Sweeps every entry of a Studio module with up to 2 filters and scores each
   combination as a buy and hold in the alert's direction, no stop: the share of alerts whose best move from the entry
   reached each take-profit step (25% to 150% of the daily ATR), held to the same day's close and to the next session's close.
   Raw numbers only: no market drift, no buy-and-hold comparison.
   Bars modules (☁️ RIPSTER, 📐 MARTIS) run on the Studio's 5-min bars (real.js, 8 tickers, 2024-01-03 to 2026-12-11):
   ranked on 2024, checked on 2025, 2026 kept locked until revealed. Map modules (🔥 PHOENIX, ☠ REAPER) run on the
   recorded minute maps only (orbs/data + the server's days): ranked on the first half of the days, checked on the second.
   Every value at an alert uses data up to that bar only; the ATR is the 14 sessions before the alert's day. */
"use strict";
const AT_LV = [0.25, 0.5, 0.75, 1, 1.25, 1.5];   // TP steps in daily ATR
const atSg = x => x > 0 ? 1 : x < 0 ? -1 : 0;
const atHM = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;   // 24-hour ET

/* ---------------- filters: one test at the alert bar, grouped (a combo takes at most one per group) ---------------- */
const AT_TIMES = [["t1", "9:30–10:30", 570, 630], ["t2", "10:30–12:00", 630, 720], ["t3", "12:00–2:00", 720, 840], ["t4", "2:00–4:00", 840, 961]];
const AT_FBAR = [
  { id: "kF3", g: "king", nm: "King behind ≤0.3% (floor / ceiling)" }, { id: "kF5", g: "king", nm: "King behind ≤0.5%" },
  { id: "kM3", g: "king", nm: "King ahead ≤0.3% (magnet)" }, { id: "kM5", g: "king", nm: "King ahead ≤0.5%" },
  { id: "gP", g: "gam", nm: "Net gamma +γ" }, { id: "gN", g: "gam", nm: "Net gamma −γ" },
  { id: "tW", g: "trend", nm: "With the 1H 34/50 trend" }, { id: "tA", g: "trend", nm: "Against the 1H trend" },
  { id: "cW", g: "cloud", nm: "With the 5m 5/12 cloud" }, { id: "vW", g: "vwap", nm: "With the VWAP side" }, { id: "vo", g: "vol", nm: "Volume ≥2× average" },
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
const MT_ENT = [["Darvas break 5m (3)", "d", 3], ["Darvas break 5m (6)", "d", 6], ["Darvas break 10m (3)", "10", 3], ["Darvas break 30m (3)", "30", 3],
  ["Darvas break 1H (3)", "60", 3], ["Darvas break 1H (5)", "60", 5]];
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
const atMapEntries = list => list.flatMap(([nm, rule]) => [[nm + " · toward", rule, 1], [nm + " · away", rule, -1]]);
const AT_MODS = {
  ripster: { kind: "bars", ents: RIP_ENT.map(([nm]) => nm), F: AT_FBAR },
  martis: { kind: "bars", ents: MT_ENT.map(([nm]) => nm), F: AT_FBAR },
  phoenix: { kind: "maps", ents: atMapEntries(PH_ENT).map(([nm]) => nm), F: AT_FMAP, raw: atMapEntries(PH_ENT), replay: (d, r, s) => phReplay(d, r, s) },
  reaper: { kind: "maps", ents: atMapEntries(RK_ENT).map(([nm]) => nm), F: AT_FMAP, raw: atMapEntries(RK_ENT), replay: (d, r, s) => rkReplay(d, r, s) },
  ghost: { kind: "ghost", ents: atMapEntries(GH_ENT).map(([nm]) => nm), F: AT_FGHOST },
  trinity: { kind: "trinity", ents: TRI_ENT.map(([nm]) => nm), F: AT_FTRI },
  vixk: { kind: "vix", ents: VK_ENT.map(([nm]) => nm), F: AT_FVIX } };

/* ---------------- events from the bars (one per raw entry fire, before any filter or cool-down) ---------------- */
function atBarDay(mod, B, D, out) {
  const F = AT_FBAR, N = D.N, bit = id => 1 << F.findIndex(f => f.id === id);
  const D1 = B.days[D.di + 1] || null, atr = D.atr;
  if (!atr || !(atr > 0)) return;
  // best high / low after each bar (same day), for the move from the entry
  const sH = new Float64Array(N), sL = new Float64Array(N); let H = -1e12, L = 1e12;
  for (let i = N - 1; i >= 0; i--) { sH[i] = H; sL[i] = L; H = Math.max(H, D.h[i]); L = Math.min(L, D.l[i]); }
  let nH = -1e12, nL = 1e12; if (D1) for (let i = 0; i < D1.N; i++) { nH = Math.max(nH, D1.h[i]); nL = Math.min(nL, D1.l[i]); }
  const cl = D.c[N - 1], ncl = D1 ? D1.c[D1.N - 1] : null;   // the closes each hold exits at
  const T60 = tfOver(B, D, "60"), yr = D.yr, p = yr <= 2024 ? 0 : yr === 2025 ? 1 : 2;
  const add = (e, b, dir) => {
    if (!dir) return;
    const c = D.c[b], si = D.snapAt[b], s = si >= 0 ? D.snaps[si] : null, m = 570 + 5 * b;
    let mask = 0;
    if (s) { const d = Math.abs(s.king - c) / c * 100, side = atSg(s.king - c);
      if (side === -dir && d <= 0.3) mask |= bit("kF3"); if (side === -dir && d <= 0.5) mask |= bit("kF5");
      if (side === dir && d <= 0.3) mask |= bit("kM3"); if (side === dir && d <= 0.5) mask |= bit("kM5");
      if (s.gs > 0) mask |= bit("gP"); if (s.gs < 0) mask |= bit("gN"); }
    const tr = atSg(T60.e34[b] - T60.e50[b]); if (tr && tr === dir) mask |= bit("tW"); if (tr && tr === -dir) mask |= bit("tA");
    if (atSg(D.e5[b] - D.e12[b]) === dir) mask |= bit("cW");
    if (atSg(c - D.vw[b]) === dir) mask |= bit("vW");
    if (D.va[b] > 0 && D.v[b] >= 2 * D.va[b]) mask |= bit("vo");
    mask |= atTimeBits(F, m); mask |= bit(dir > 0 ? "sL" : "sS");
    const last = sH[b] < -1e11, up = dir > 0 ? sH[b] - c : c - sL[b], f1 = Math.max(0, (last ? 0 : up) / atr);
    const f2 = D1 ? Math.max(f1, (dir > 0 ? nH - c : c - nL) / atr) : null;
    // prices: exit = the close the hold runs to, best = the best price reached before it
    const b1 = last ? c : dir > 0 ? Math.max(c, sH[b]) : Math.min(c, sL[b]), b2 = D1 ? (dir > 0 ? Math.max(b1, nH) : Math.min(b1, nL)) : null;
    out.push({ e, tk: B.tk, date: D.date, p, m, dir, px: c, f1, f2, x1: cl, x2: ncl, b1, b2, mask });
  };
  if (mod === "ripster") {
    const rules = RIP_ENT.map(([, r]) => ({ ...r, p: { ...r.p }, cool: 0 }));
    for (const f of ripReplay({ B, D }, rules, B.tk).fires) add(f.ri, f.i, f.dir);
  } else {
    MT_ENT.forEach(([, tf, n], e) => {
      const brk = tf === "d" ? darvas(D, n).brk : tfOver(B, D, tf).brk(n);
      for (let b = 1; b < N; b++) if (brk[b]) add(e, b, brk[b]);
    });
  }
}
async function atCollectBars(mod, tks, prog, stop) {
  const ev = [];
  for (let t = 0; t < tks.length; t++) {
    const B = await loadBars(tks[t]);
    for (let i = 0; i < B.days.length; i++) {
      atBarDay(mod, B, B.days[i], ev);
      if (i % 40 === 39) { prog(t + i / B.days.length, tks.length); await new Promise(r => setTimeout(r)); if (stop()) return null; }
    }
  }
  prog(tks.length, tks.length);
  return ev;
}

/* ---------------- events from the recorded maps ---------------- */
/* daily bars -> {date: {atr, nh, nl}}: the ATR from the 14 sessions before that day, and the next session's high / low */
function atDailyMap(bars) {
  const xs = bars.map(b => { const t = b.t > 1e12 ? b.t / 1000 : b.t; return { d: new Date((t + 43200) * 1000).toISOString().slice(0, 10), h: b.h, l: b.l, c: b.c }; }).sort((a, b) => a.d < b.d ? -1 : 1);
  const out = {}, trs = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i], pc = i ? xs[i - 1].c : x.c, nx = xs[i + 1];
    out[x.d] = { atr: trs.length >= 5 ? trs.slice(-14).reduce((s, v) => s + v, 0) / Math.min(14, trs.length) : null, nh: nx ? nx.h : null, nl: nx ? nx.l : null, nc: nx ? nx.c : null };
    trs.push(Math.max(x.h, pc) - Math.min(x.l, pc));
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
      out.push({ e, tk: sym, date: day, p: half, m: f.m, dir, px: c, f1, f2, x1: rows[rows.length - 1].spot, x2: x.nc ?? null, b1, b2, mask });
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
          out.push({ e, tk: sym, date: day, p: half, m, dir, px: c, f1, f2, x1: B[n - 1].c, x2: x.nc ?? null, b1, b2, mask, k: K });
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
    TRI_ENT.forEach(([, r], e) => {
      if (!(r.g === "AB" || r.g === ep.grade) || !(r.env === "any" || r.env === ep.env)) return;
      out.push({ e, tk: "SPY", date: day, p: half, m, dir, px: c, f1, f2, x1: B[n - 1].c, x2: x.nc ?? null, b1, b2, mask });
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
      out.push({ e, tk: sym, date: day, p: half, m: f.m, dir, px: c, f1, f2, x1: B[n - 1].c, x2: x.nc ?? null, b1, b2, mask });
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
const atAcc = () => ({ n: 0, nd: 0, c1: new Array(AT_LV.length).fill(0), c2: new Array(AT_LV.length).fill(0), n2: 0, s1: 0, s2: 0, ld: "" });
/* several accumulators added up (the day count isn't known for a sum, so it reads as null) */
function atSum(as) {
  if (as.length === 1) return as[0];
  const t = atAcc(); t.nd = null;
  for (const a of as) { t.n += a.n; t.n2 += a.n2; t.s1 += a.s1; t.s2 += a.s2; for (let k = 0; k < AT_LV.length; k++) { t.c1[k] += a.c1[k]; t.c2[k] += a.c2[k]; } }
  return t;
}
function atAdd(a, x) {
  a.n++; const dk = x.tk + x.date; if (dk !== a.ld) { a.nd++; a.ld = dk; }
  a.s1 += x.f1; for (let k = 0; k < AT_LV.length; k++) if (x.f1 >= AT_LV[k]) a.c1[k]++;
  if (x.f2 != null) { a.n2++; a.s2 += x.f2; for (let k = 0; k < AT_LV.length; k++) if (x.f2 >= AT_LV[k]) a.c2[k]++; }
}
const atFin = a => ({ n: a.n, nd: a.nd, n2: a.n2, tp1: a.c1.map(c => a.n ? c / a.n * 100 : null), tp2: a.c2.map(c => a.n2 ? c / a.n2 * 100 : null),
  m1: a.n ? a.s1 / a.n : null, m2: a.n2 ? a.s2 / a.n2 : null });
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
      const need = s.reduce((m, i) => m | 1 << i, 0), all = [atAcc(), atAcc(), atAcc()], cell = [0, 1, 2, 3].map(() => [atAcc(), atAcc(), atAcc()]);
      atPass(by[e], need, opt.cool, x => { atAdd(all[x.p], x); atAdd(cell[(x.dir > 0 ? 0 : 2) + (x.m < AT_NOON ? 0 : 1)][x.p], x); });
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
  const k = opt.lv, h = opt.hold === 2 ? "tp2" : "tp1", nk = opt.hold === 2 ? "n2" : "n";
  const val = (c, p) => c.P[p][h][k];
  const rows = R.combos.filter(c => c.P[0][nk] >= opt.min && val(c, 0) != null);
  rows.forEach(c => { const a = val(c, 0), b = c.P[1][nk] >= Math.max(5, opt.min / 2) ? val(c, 1) : null; c.tune = a; c.chk = b; c.held = b != null && a > 0 && b >= a - Math.min(5, a / 2); });
  // a filter that drops nothing gives the same alerts as the shorter combo: keep the shorter one only
  const seen = new Map();
  for (const c of rows) { const sig = c.e + "|" + c.P.map(p => p.n + ":" + p.n2 + ":" + p.tp1.join(",")).join("|"), o = seen.get(sig); if (!o || c.fs.length < o.fs.length) seen.set(sig, c); }
  const out = [...seen.values()];
  const sk = { tune: c => c.tune, chk: c => c.chk == null ? -1 : c.chk, n: c => c.P[0][nk] + c.P[1][nk], best: c => (opt.hold === 2 ? c.P[0].m2 : c.P[0].m1) || 0 }[opt.sort || "tune"];
  out.sort((x, y) => sk(y) - sk(x) || y.P[0][nk] - x.P[0][nk]);
  return out;
}
/* a saved run for the server (/api/autotest/save, read by Claude through the GexVex connector): every combo's stats,
   and the alerts (entry, exits, best prices) of the top combos at each hold */
function atPack(mod, R, meta, cool, nTop = 20) {
  const r1 = x => x == null ? null : Math.round(x * 10) / 10, r2 = x => x == null ? null : Math.round(x * 100) / 100;
  const pk = P => P.map(p => ({ n: p.n, nd: p.nd, n2: p.n2, tp1: p.tp1.map(r1), tp2: p.tp2.map(r1), m1: r2(p.m1), m2: r2(p.m2) }));
  // v6.01 C: raw counts of the 4 side × session cells (longs AM, longs PM, shorts AM, shorts PM), each period
  // [n, n2, 6 same-day TP counts, 6 two-day TP counts, sum best ATR same day, sum best ATR 2 days]; any view is a sum of cells
  const cnt = p => [p.n, p.n2, ...p.tp1.map(r => r == null ? 0 : Math.round(r * p.n / 100)), ...p.tp2.map(r => r == null ? 0 : Math.round(r * p.n2 / 100)),
    p.m1 == null ? 0 : r2(p.m1 * p.n), p.m2 == null ? 0 : r2(p.m2 * p.n2)];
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
    settings: { cool, maxF: meta.maxF, min: meta.min, reveal: A.kind === "bars" ? !!meta.reveal : true }, lv: AT_LV, ents: A.ents, filters: A.F.map(f => f.nm), combos, alerts };
}
if (typeof module !== "undefined") module.exports = { atVixFires, atVixDay, VK_ENT, atTrinityDay, TRI_ENT, atGhostDay, GH_ENT, atPack, AT_LV, AT_FBAR, AT_FMAP, AT_MODS, RIP_ENT, MT_ENT, PH_ENT, RK_ENT, atBarDay, atCollectBars, atDailyMap, atMapDay, atSets, atSweep, atByTicker, atList, atRank, atPass };
