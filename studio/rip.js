/* ☁️ RIPSTER backtest engine (v5.83). Runs on the Studio's real 5-minute bars (real.js loadBars / packToDays: 8 tickers,
   2024-01-03 to 2026-12-11, regular hours) and the backfill King at the 10:00 / 12:00 / 15:00 prints. No look-ahead:
   a 10-min or 1-hour value at a 5-min bar is the last CLOSED candle's (real.js tfOver).
   Trigger lines (any one fires) carry a side (+1 long / −1 short); filter lines (all must hold) gate them.
   Caveat: the bars are regular hours only, so the 1-hour MTF cloud here is RTH EMA 34/50, not the chart's extended-hours one. */
"use strict";
const RIP_TRIG = new Set(["rp_desk", "rp_curl", "rp_mtf", "rp_gap", "rp_orb"]);
const ripMin = b => 570 + 5 * b;
function ripReplay(x, rules, sym) {
  const { B, D } = x, N = D.N, fires = [], rows = [], rails = [];
  const T10 = tfOver(B, D, "10"), T60 = tfOver(B, D, "60"), dk5 = desk(D);
  const view = tf => tf === "10" ? { e5: T10.e5, e12: T10.e12, e34: T10.e34, e50: T10.e50, dk: T10.dk, on: b => T10.cj[b] >= 0 } : { e5: D.e5, e12: D.e12, e34: D.e34, e50: D.e50, dk: dk5, on: () => true };
  for (let b = 0; b < N; b++) {
    const si = D.snapAt[b], s = si >= 0 ? D.snaps[si] : null;
    rows.push({ m: ripMin(b), spot: D.c[b], i: b });
    rails.push({ m: ripMin(b), e5: D.e5[b], e12: D.e12[b], mT: Math.max(T60.e34[b], T60.e50[b]), mB: Math.min(T60.e34[b], T60.e50[b]), K: s ? s.king : null });
  }
  const trig = rules.map((r, ri) => [r, ri]).filter(([r]) => RIP_TRIG.has(r.kind)), filt = rules.filter(r => !RIP_TRIG.has(r.kind));
  const pass = (b, dir) => filt.every(r => {
    const p = r.p, si = D.snapAt[b], s = si >= 0 ? D.snaps[si] : null, c = D.c[b];
    if (r.kind === "gx_lvl") { if (!s) return false; const d = Math.abs(c - s.king) / c * 100; if (d > p.dist) return false;
      return p.where === "floor" ? dir * (c - s.king) >= 0 : dir * (s.king - c) > 0; }
    if (r.kind === "gx_gam") return s ? (p.sign === "pos" ? s.gs > 0 : s.gs < 0) : false;   // the print's net gamma sign (engine.js "gamma")
    if (r.kind === "tm_win") { const m = ripMin(b); return m >= p.from && m < p.to; }
    if (r.kind === "rp_trend") { const t = Math.sign(T60.e34[b] - T60.e50[b]); return p.m === "with" ? t === dir : t === -dir; }
    return true;
  });
  for (const [r, ri] of trig) {   // v6.00: a rule with no side (gap fill / go) fires both ways; it was shorts only
    const p = r.p, side = d => !p.side || p.side === "both" || (p.side === "long" ? d > 0 : d < 0), cool = (r.cool ?? 15) / 5;
    let last = -1e9; const done = new Set();
    const fire = (b, dir, txt) => { if (!dir || !side(dir) || b - last < cool || !pass(b, dir)) return; last = b;
      fires.push({ ri, m: ripMin(b), i: b, spot: D.c[b], dir, k: null, txt: `${dir > 0 ? "▲ LONG" : "▼ SHORT"} · ${txt}` }); };
    const V = view(p.tf || "5");
    for (let b = 1; b < N; b++) {
      if (r.kind === "rp_desk" && V.on(b) && V.dk[p.setup][b]) fire(b, V.dk[p.setup][b], `DESK ${p.setup.toUpperCase()} (${p.tf}m)`);
      if (r.kind === "rp_curl" && V.on(b)) {   // 5 crosses 12 after the 5/12 sat on the other side for n closed candles
        const ons = []; for (let q = b; q >= 0 && ons.length < p.n + 2; q--) if (V.on(q)) ons.push(q);
        if (ons.length < p.n + 2) continue;
        const f = Math.sign(V.e5[b] - V.e12[b]), fp = Math.sign(V.e5[ons[1]] - V.e12[ons[1]]);
        if (f && fp === -f && ons.slice(1).every(q => Math.sign(V.e5[q] - V.e12[q]) === -f)) fire(b, f, `5/12 curl ${f > 0 ? "up" : "down"} (${p.tf}m)`);
      }
      if (r.kind === "rp_mtf" && b >= 6) {     // first touch of the 1-hour cloud after 6 closes on one side
        const below = [1, 2, 3, 4, 5, 6].every(q => D.c[b - q] < Math.min(T60.e34[b - q], T60.e50[b - q]));
        const above = [1, 2, 3, 4, 5, 6].every(q => D.c[b - q] > Math.max(T60.e34[b - q], T60.e50[b - q]));
        const bot = Math.min(T60.e34[b], T60.e50[b]), top = Math.max(T60.e34[b], T60.e50[b]);
        if (below && D.h[b] >= bot) fire(b, p.play === "reject" ? -1 : 1, `1H cloud touch from below ${bot.toFixed(2)}`);
        if (above && D.l[b] <= top) fire(b, p.play === "reject" ? 1 : -1, `1H cloud touch from above ${top.toFixed(2)}`);
      }
      if (r.kind === "rp_gap" && b >= 2 && b <= 24 && !done.has("g") && Math.abs(D.gapP) > p.min) {
        const dir = p.play === "fill" ? -Math.sign(D.gapP) : Math.sign(D.gapP);
        if ((dir > 0 ? D.c[b] > D.ORh : D.c[b] < D.ORl) && Math.sign(D.e5[b] - D.e12[b]) === dir) { done.add("g"); fire(b, dir, `gap ${D.gapP > 0 ? "up" : "down"} ${D.gapP.toFixed(2)}% · ${p.play}`); }
      }
      if (r.kind === "rp_orb" && b >= 2) {
        if (D.c[b] > D.ORh && !done.has("u")) { done.add("u"); fire(b, 1, `opening range break ▲ ${D.ORh.toFixed(2)}`); }
        if (D.c[b] < D.ORl && !done.has("d")) { done.add("d"); fire(b, -1, `opening range break ▼ ${D.ORl.toFixed(2)}`); }
      }
    }
  }
  fires.sort((a, b) => a.i - b.i);
  return { fires, rows, rails };
}
/* what price did after a fire, in the trade's direction; HIT = +¼ day ATR before −¼ within 60 min; DRIFT = vs the average move to the close from that bar */
function ripAfter(rows, f, x) {
  const { B, D } = x, o = { dir: f.dir }, b = f.i, N = D.N;
  for (const w of [15, 30, 60]) { const j = b + w / 5; o["t" + w] = j < N ? f.dir * (D.c[j] / f.spot - 1) * 100 : null; }
  const a = 0.25 * D.atr; let hit = null;
  for (let j = b + 1; j < N && j <= b + 12; j++) { const up = f.dir > 0 ? D.h[j] - f.spot : f.spot - D.l[j], dn = f.dir > 0 ? f.spot - D.l[j] : D.h[j] - f.spot;
    if (dn >= a) { hit = false; break; } if (up >= a) { hit = true; break; } }
  o.reach = hit;
  const M = D.yr >= 2026 ? B.mean.oos : B.mean.is, mean = M[b * 2 + 1] ? M[b * 2] / M[b * 2 + 1] : 0, tc = (D.c[N - 1] / f.spot - 1) * 100;
  o.tc = f.dir * tc; o.dc = f.dir * (tc - mean);
  return o;
}
const RIP_KINDS = { rp_curl: "☁️ 5/12 curl", rp_desk: "🖥️ DESK setup", rp_mtf: "☁️ 1H MTF cloud touch", rp_gap: "↕️ Gap fill / go", rp_orb: "⏱ Opening range break",
  gx_lvl: "♛ GEX: King floor / ceiling (filter)", gx_gam: "± GEX: net gamma (filter)", rp_trend: "☁️ 1H trend (filter)", tm_win: "🕒 Time window (filter)" };
const RIP_LIVE = {};
const RIP_HM = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
function ripDesc(r) {
  const p = r.p || {}, sd = p.side === "long" ? " longs" : p.side === "short" ? " shorts" : "";
  return { rp_curl: `5 crosses 12 after ${p.n} ${p.tf}m candles the other way${sd}`, rp_desk: `DESK ${p.setup} on ${p.tf}m${sd}`,
    rp_mtf: `${p.play === "reject" ? "fade (reject)" : "break through"} the 1H cloud on first touch${sd}`, rp_gap: `gap > ${p.min}%: ${p.play} after the opening range breaks with the 5/12`,
    rp_orb: `close outside the 9:30-9:40 range${sd}`, gx_lvl: `King ${p.where === "floor" ? "behind the trade (floor under a long / ceiling over a short)" : "ahead of the trade (magnet)"} within ${p.dist}%`,
    gx_gam: `net gamma ${p.sign === "pos" ? "+γ" : "−γ"}`, rp_trend: `${p.m === "with" ? "with" : "against"} the 1H 34/50 trend`, tm_win: `${RIP_HM(p.from)}-${RIP_HM(p.to)} ET` }[r.kind] || r.kind;
}
const RIP_DEF = { rp_curl: { tf: "10", n: 6, side: "both" }, rp_desk: { setup: "curl", tf: "10", side: "both" }, rp_mtf: { play: "reject", side: "both" }, rp_gap: { play: "fill", min: 0.3 },
  rp_orb: { side: "both" }, gx_lvl: { where: "floor", dist: 0.3 }, gx_gam: { sign: "neg" }, rp_trend: { m: "with" }, tm_win: { from: 585, to: 690 } };
const RIP_PRESETS = [
  { id: "curlfloor", nm: "☁️ CURL + FLOOR", ds: "Your setup: a 10m 5/12 curl long with the King under price within 0.3% (a floor).", rules: [{ kind: "rp_curl", p: { tf: "10", n: 6, side: "long" } }, { kind: "gx_lvl", p: { where: "floor", dist: 0.3 } }] },
  { id: "mtfceil", nm: "☁️ MTF + CEILING", ds: "Your setup: short the first 1H cloud touch from below with the King above within 0.3% (a ceiling).", rules: [{ kind: "rp_mtf", p: { play: "reject", side: "short" } }, { kind: "gx_lvl", p: { where: "floor", dist: 0.3 } }] },
  { id: "curl", nm: "☁️ 5/12 CURLS", ds: "Every 10m curl, both ways: the baseline for the two above.", rules: [{ kind: "rp_curl", p: { tf: "10", n: 6, side: "both" } }] },
  { id: "mtf", nm: "☁️ MTF REJECTS", ds: "Fade every first touch of the 1H 34/50 cloud.", rules: [{ kind: "rp_mtf", p: { play: "reject", side: "both" } }] },
  { id: "dcurl", nm: "🖥️ DESK CURL WITH TREND", ds: "The DESK curl (5/12 back the 34/50's way) on 10m, with the 1H trend.", rules: [{ kind: "rp_desk", p: { setup: "curl", tf: "10", side: "both" } }, { kind: "rp_trend", p: { m: "with" } }] },
  { id: "bounce", nm: "🖥️ 34/50 BOUNCE", ds: "Price tags the 34/50 cloud and closes back out (5m).", rules: [{ kind: "rp_desk", p: { setup: "bnc", tf: "5", side: "both" } }] },
  { id: "gap", nm: "↕️ GAP FILL", ds: "Gaps over 0.3%: trade toward the fill once the opening range breaks that way with the 5/12.", rules: [{ kind: "rp_gap", p: { play: "fill", min: 0.3 } }] },
  { id: "orbneg", nm: "⏱ ORB ON −γ DAYS", ds: "Opening range breaks when net gamma is negative (trend days).", rules: [{ kind: "rp_orb", p: { side: "both" } }, { kind: "gx_gam", p: { sign: "neg" } }] },
  { id: "midday", nm: "🕒 MID-DAY CURLS", ds: "Ripster's mid-day curls: 10m curls between 11:30 and 2:00.", rules: [{ kind: "rp_curl", p: { tf: "10", n: 6, side: "both" } }, { kind: "tm_win", p: { from: 690, to: 840 } }] }];
if (typeof module !== "undefined") module.exports = { ripReplay, ripAfter, RIP_KINDS, RIP_PRESETS, RIP_DEF, ripDesc, RIP_TRIG };
