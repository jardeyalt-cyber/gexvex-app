// v6.82 📐 GEXVEX 3.5 engine: "GexVex Ripster v3.5 [Test]" (Jardey's TradingView indicator) rebuilt bar for bar in JS.
// Pure functions, no page access, so node can run it: checked play for play against the bot's requiem35.py on SPY 2024-26
// (research folder gv35-window/scripts: dump.py + cmp.js).
// Input: 10-minute extended-hours bars (4:00 AM to 8:00 PM ET, every day loaded) and daily regular-hours bars. Output: what
// the indicator draws (1H 34/50 cloud, pre-market lines, Darvas boxes, BUY / SELL, 1H, BOX, Trend out and Fade labels,
// target lines, DTR badge) with the indicator's default settings, and each play as a record.
// Pine semantics kept on purpose: 1H and 4H bars run on the hour from 4:00 AM; a value "after the last completed 1h/4h bar"
// counts the bar that closes with this 10m bar; the daily box and ATR are the prior day's; plays are read on closed bars only.
"use strict";
(function (root) {
  const GV_DEF = { morning: 1, trExit: "Out by 11:00", ovr: 1, box: 1, fade: 1, dvR1: 1, dvR2: 1, dvR3: 1, skips: 0,
    cloud: 1, pm: 1, b1h: 1, b4h: 1, bD: 1, bFx: 1, table: 1, dtr: 1 };
  const COL = { buy: "#4CAF50", sell: "#F44336", tpBull: "#00E676", tpBear: "#FF5252", skip: "#8C8C8C",
    teal: "rgba(8,153,129,.9)", grey10: "rgba(120,123,134,.9)", grey20: "rgba(120,123,134,.8)",
    b1h: "33,150,243", b4h: "178,135,4", bD: "156,39,176", bFx: "255,152,0", aqua: "#00BCD4", blue: "#2962FF" };

  // ta.ema: plain-average seed, null until n values
  function ema(x, n) {
    const out = new Array(x.length).fill(null), a = 2 / (n + 1); let e = null, s = 0, k = 0;
    for (let i = 0; i < x.length; i++) {
      if (x[i] == null) { out[i] = e; continue; }
      if (e == null) { s += x[i]; k++; if (k === n) e = s / n; out[i] = e; continue; }
      e = a * x[i] + (1 - a) * e; out[i] = e;
    }
    return out;
  }
  const sma = (x, n) => x.map((_, i) => { if (i < n - 1) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) { if (x[j] == null) return null; s += x[j]; } return s / n; });
  // ta.pivothigh / ta.pivotlow (n, n): value known n bars after the pivot; strict on the left, not on the right
  function pivots(x, n, hi) {
    const P = new Array(x.length).fill(null);
    for (let i = 2 * n; i < x.length; i++) {
      const c = x[i - n]; let ok = true;
      for (let k = i - 2 * n; k <= i; k++) {
        if (k === i - n) continue;
        const left = k < i - n;
        if (hi ? (left ? !(c > x[k]) : !(c >= x[k])) : (left ? !(c < x[k]) : !(c <= x[k]))) { ok = false; break; }
      }
      if (ok) P[i] = c;
    }
    return P;
  }
  // Darvas box (the lab's engine, f_dvStep, no snap): state 0 waiting for a pivot, 1 forming, 2 confirmed
  function darvas(H, pl, cb) {
    const PH = pivots(H.map(b => b.h), pl, true), PL = pivots(H.map(b => b.l), pl, false), out = [];
    let top = null, bot = null, n = 0, st = 0;
    for (let k = 0; k < H.length; k++) {
      const { h, l, c } = H[k];
      if (st === 0) {
        if (PH[k] != null) { top = PH[k]; bot = l; n = pl; st = 1; }
        else if (PL[k] != null) { bot = PL[k]; top = h; n = pl; st = 1; }
      } else if (st === 1) {
        if (h > top) { top = h; n = 0; } else { bot = Math.min(bot, l); n++; if (n >= cb) st = 2; }
      } else if (c > top || c < bot) {
        if (c > top) { top = h; bot = l; } else { top = h; bot = l; }
        n = 0; st = 1;
      }
      out.push({ st, top, bot });
    }
    return out;
  }
  // the fixed engine (f_dvStepFx): far wall from the pivot window, a break waits for the next pivot
  function darvasFx(H, pl, cb) {
    const PH = pivots(H.map(b => b.h), pl, true), PL = pivots(H.map(b => b.l), pl, false), out = [];
    let top = null, bot = null, n = 0, st = 0;
    for (let k = 0; k < H.length; k++) {
      const { h, l, c } = H[k];
      let lo = Infinity, hi = -Infinity; for (let j = Math.max(0, k - pl); j <= k; j++) { lo = Math.min(lo, H[j].l); hi = Math.max(hi, H[j].h); }
      if (st === 0) {
        if (PH[k] != null) { top = PH[k]; bot = lo; n = pl; st = 1; }
        else if (PL[k] != null) { bot = PL[k]; top = hi; n = pl; st = 1; }
      } else if (st === 1) {
        if (h > top) { top = h; n = 0; } else { bot = Math.min(bot, l); n++; if (n >= cb) st = 2; }
      } else if (c > top || c < bot) st = 0;
      out.push({ st, top, bot });
    }
    return out;
  }
  // 1h / 4h bars on the hour from 4:00 AM, each knowing the chart bars it holds
  function agg(B, tf) {
    const H = [], idx = new Array(B.length); let key = null, cur = null;
    B.forEach((b, i) => {
      const k = b.d + "|" + Math.floor((b.m - 240) / tf);
      if (k !== key) { cur = { o: b.o, h: b.h, l: b.l, c: b.c, first: i, last: i }; H.push(cur); key = k; }
      else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.last = i; }
      idx[i] = H.length - 1;
    });
    return { H, idx };
  }
  // value after the last completed HTF bar, counting one that closes with this chart bar
  const after = (A, S, i) => { const k = A.idx[i]; return A.H[k].last === i ? S[k] : k > 0 ? S[k - 1] : null; };
  // Wilder ATR 14 on daily bars (ta.tr(true), RMA seeded with the plain average of the first 14)
  function atrD(D) {
    const out = []; let a = null, pc = null; const trs = [];
    D.forEach(b => {
      const tr = pc == null ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc)); pc = b.c;
      if (a == null) { trs.push(tr); if (trs.length === 14) a = trs.reduce((x, y) => x + y, 0) / 14; } else a = (a * 13 + tr) / 14;
      out.push(a);
    });
    return out;
  }
  const fmtR = x => (x >= 0 ? "+" : "-") + String(+Math.abs(x).toFixed(2));   // Pine "+#.##;-#.##"
  const fmtH = x => String(+x.toFixed(2));                                     // Pine "#.##"

  // B: [{t, d, m, o, h, l, c}] 10m bars oldest first (m = bar start, minutes after midnight ET, 240..1190)
  // D: [{d, o, h, l, c}] daily regular-hours bars, oldest first. closedTo: last index that has closed (default all)
  function run(B, D, cfg, closedTo) {
    cfg = { ...GV_DEF, ...(cfg || {}) };
    const n = B.length, last = closedTo == null ? n - 1 : closedTo;
    D = D.slice();
    // a day on the chart that the daily list doesn't have yet (today): its regular-hours range so far
    const dset = new Set(D.map(x => x.d));
    const rth = {};
    for (const b of B) if (b.m >= 570 && b.m < 960) { const x = rth[b.d]; if (!x) rth[b.d] = { d: b.d, o: b.o, h: b.h, l: b.l, c: b.c }; else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; } }
    for (const d of Object.keys(rth).sort()) if (!dset.has(d) && (!D.length || d > D[D.length - 1].d)) D.push(rth[d]);
    const AT = atrD(D), DV = darvas(D, 2, 2), di = {}; D.forEach((x, k) => di[x.d] = k);
    const prevK = d => { let lo = 0, hi = D.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (D[m].d < d) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
    const atrPrev = d => { const k = prevK(d); return k >= 0 ? AT[k] : null; };
    const ddOf = d => { const k = prevK(d); return k >= 0 ? DV[k] : null; };

    const A60 = agg(B, 60), A240 = agg(B, 240);
    const c60 = A60.H.map(x => x.c), e34 = ema(c60, 34), e50 = ema(c60, 50);
    const D1 = darvas(A60.H, 2, 3), D4 = darvas(A240.H, 2, 2), FX = darvasFx(A240.H, 2, 3);
    const cloudPrev = i => { const k = A60.idx[i] - 1; return k >= 0 && e34[k] != null && e50[k] != null ? [e34[k], e50[k]] : null; };   // last completed hour
    const cloudCur = i => { const k = A60.H[A60.idx[i]].last === i ? A60.idx[i] : A60.idx[i] - 1; return k >= 0 && e34[k] != null && e50[k] != null ? [e34[k], e50[k]] : null; };
    const pm = {};
    for (const b of B) if (b.m >= 240 && b.m < 570) { const x = pm[b.d]; if (!x) pm[b.d] = [b.h, b.l]; else { x[0] = Math.max(x[0], b.h); x[1] = Math.min(x[1], b.l); } }

    const out = { marks: [], labels: [], lines: [], boxes: [], plays: [], cloud: new Array(n).fill(null), pmL: new Array(n).fill(null), dtr: null, cfg };
    const lbl = [-1000, 0, -1000, 0];
    const L = (i, above, text, col) => {
      const k = above ? 0 : 2, s = i - lbl[k] <= 3 ? lbl[k + 1] + 1 : 0; lbl[k] = i; lbl[k + 1] = s;
      const b = B[i], stp = (atrPrev(b.d) || b.h - b.l) * 0.15;
      out.labels.push({ i, above, text, col, y: above ? b.h + s * stp : b.l - s * stp });
    };
    const boxCur = {};
    const draw = (kind, show, s, tag, col, i) => {
      if (show && s && s.st === 2 && s.top != null && s.bot != null) {
        const c = boxCur[kind];
        if (!c || c.top !== s.top || c.bot !== s.bot) { boxCur[kind] = { i0: i, i1: i, top: s.top, bot: s.bot, col, tag }; out.boxes.push(boxCur[kind]); }
        else c.i1 = i;
      } else if (!(s && s.st === 2)) boxCur[kind] = null;
    };
    let openN = 0, openDone = false, trDir = 0, trIn = 0, trAtr = 0, trBar = -1, trP = null, openP = null;
    let ovSide = 0, ovArmed = false, ovDone = true, ovIn = false, ovTgt = 0, ovLn = null, ovP = null;
    let bxDir = 0, bxIn = 0, bxTgt = 0, bxStp = 0, bxBar = -1, bxExit = -1, bxLn = null, bxP = null;
    let cfOpen = null, cfDir = 0, cfIn = 0, cfAtr = 0, cfP = null;

    for (let i = 0; i < n; i++) {
      const b = B[i], m = b.m, newDay = i > 0 && B[i - 1].d !== b.d, inS = m >= 570 && m < 960;
      const cp = cloudPrev(i);
      if (cp) out.cloud[i] = cp;
      if (inS && pm[b.d]) out.pmL[i] = pm[b.d];
      const d1 = after(A60, D1, i), d4 = after(A240, D4, i), fx = after(A240, FX, i), dd = ddOf(b.d);
      draw("1h", cfg.b1h, d1, "1h", COL.b1h, i); draw("4h", cfg.b4h, d4, "4h", COL.b4h, i); draw("D", cfg.bD, dd, "D", COL.bD, i);
      draw("fx", cfg.bFx && cfg.box, fx, "4h fixed", COL.bFx, i);
      if (i > last) continue;   // the bar still forming: drawn, not read
      if (newDay) { openN = 0; openDone = false; }
      const a = atrPrev(b.d), rng = b.h - b.l;
      const cBull = rng > 0 ? (b.c - b.l) / rng >= 0.6 && b.c > b.o : b.c >= b.o, cBear = rng > 0 ? (b.h - b.c) / rng >= 0.6 && b.c < b.o : b.c <= b.o;
      const bBull = !!cp && cp[0] > cp[1], bBear = !!cp && cp[0] < cp[1];
      const sellWhy = px => cfg.dvR3 && dd && dd.st === 2 && px - dd.bot > 0 && px - dd.bot <= 0.2 * a ? "daily box floor" : "";
      const buyWhy = px => cfg.dvR1 && d1 && d1.st === 2 && d1.top - px > 0 && d1.top - px <= 0.2 * a ? "1h box top" : cfg.dvR2 && d4 && d4.st === 2 && px > d4.top ? "above 4h box" : "";
      const pmH = pm[b.d] ? pm[b.d][0] : null, pmLo = pm[b.d] ? pm[b.d][1] : null;
      // ---- open signal (v3.3 window 9:30-9:50 bars, 1H 34/50 bias, clean candle, 1 a day, Darvas skips)
      let buyTake = false, sellTake = false;
      if (cfg.morning && inS && m >= 570 && m <= 590 && !openDone) {
        const pbB = pmH != null && b.c > pmH, pbS = pmLo != null && b.c < pmLo;
        const pmB = pbB && !pbS, pmS = pbS && !pbB;
        const br = (pmB || (bBull && !pmS)) && cBull, sr = (pmS || (bBear && !pmB)) && cBear;
        const buy = br && !sr, sell = sr && !br;
        if (buy || sell) {
          openN++; openDone = openN >= 1;
          const why = buy ? buyWhy(b.c) : sellWhy(b.c), side = buy ? 1 : -1;
          openP = { kind: "open", i, d: b.d, m, side, entry: b.c, atr: a, skip: why || null, pm: pmB || pmS }; out.plays.push(openP);
          if (why) { if (cfg.skips) L(i, !buy, "skip: " + why, COL.skip); }
          else { out.marks.push({ i, side }); if (buy) buyTake = true; else sellTake = true; }
        }
      }
      // ---- 1H 34/50 cloud touch override (regular hours only)
      let ovTrig = 0;
      if (cfg.ovr && inS) {
        const first = !(i > 0 && B[i - 1].d === b.d && B[i - 1].m >= 570 && B[i - 1].m < 960);
        const lo = cp ? Math.min(cp[0], cp[1]) : null, hi = cp ? Math.max(cp[0], cp[1]) : null;
        if (first) { ovSide = lo != null && b.o < lo ? -1 : hi != null && b.o > hi ? 1 : 0; ovArmed = false; ovDone = ovSide === 0; ovIn = false; }
        if (ovIn) {
          if ((ovSide === -1 && b.l <= ovTgt) || (ovSide === 1 && b.h >= ovTgt)) {
            ovIn = false; ovLn.i1 = i; ovP.exit = ovTgt; ovP.xi = i; ovP.why = "target"; ovP.r = ovSide * (ovTgt - ovP.entry) / ovP.atr;
            L(i, ovSide === 1, "1H TP", ovSide === -1 ? COL.tpBear : COL.tpBull);
          } else ovLn.i1 = i;
        } else if (!ovDone) {
          if (!ovArmed && m < 900 && lo != null) ovArmed = (ovSide === -1 && b.h >= lo) || (ovSide === 1 && b.l <= hi);
          if (ovArmed && m < 950 && ((ovSide === -1 && b.c < b.o) || (ovSide === 1 && b.c > b.o))) {
            ovDone = true; ovTrig = ovSide;
            const why = ovSide === -1 ? sellWhy(b.c) : buyWhy(b.c);
            ovP = { kind: "1h", i, d: b.d, m, side: ovSide, entry: b.c, atr: a, skip: why || null, target: b.c + ovSide * 0.25 * a };
            out.plays.push(ovP);
            if (why) { if (cfg.skips) L(i, ovSide === -1, "1H skip: " + why, COL.skip); }
            else {
              ovIn = true; ovTgt = ovP.target;
              ovLn = { i0: i, i1: i + 1, y: ovTgt, col: ovSide === -1 ? COL.tpBear : COL.tpBull, dash: [6, 4] }; out.lines.push(ovLn);
              L(i, ovSide === -1, (ovSide === -1 ? "SELL 1H " : "BUY 1H ") + b.c.toFixed(2), ovSide === -1 ? COL.sell : COL.buy);
            }
          }
        }
      }
      // ---- 4h Darvas box edge reject (fixed boxes), entries from 4:00 AM, every trade out by the 3:50 PM bar
      if (cfg.box) {
        const cc = cloudCur(i);
        if (bxDir !== 0 && i > bxBar) {
          let ex = null, why = "";
          if (bxDir === -1) {
            if (b.o >= bxStp) { ex = b.o; why = "BOX STOP"; } else if (b.o <= bxTgt) { ex = b.o; why = "BOX TP"; }
            else if (b.h >= bxStp) { ex = bxStp; why = "BOX STOP"; } else if (b.l <= bxTgt) { ex = bxTgt; why = "BOX TP"; }
          } else {
            if (b.o <= bxStp) { ex = b.o; why = "BOX STOP"; } else if (b.o >= bxTgt) { ex = b.o; why = "BOX TP"; }
            else if (b.l <= bxStp) { ex = bxStp; why = "BOX STOP"; } else if (b.h >= bxTgt) { ex = bxTgt; why = "BOX TP"; }
          }
          if (!why && m >= 950) { ex = b.c; why = "BOX CLOSE"; }
          bxLn.i1 = i;
          if (why) {
            const r = bxDir * (ex - bxIn) / a;
            Object.assign(bxP, { exit: ex, xi: i, why, r });
            L(i, bxDir === 1, why + " " + fmtR(r), why === "BOX TP" ? (bxDir === -1 ? COL.tpBear : COL.tpBull) : COL.grey20);
            bxDir = 0; bxExit = i;
          }
        }
        if (bxDir === 0 && i > bxExit && m >= 240 && m < 950 && fx && fx.st === 2 && fx.top > fx.bot && a > 0 && cc) {
          const T = fx.top, Bt = fx.bot, hg = T - Bt, clo = Math.min(cc[0], cc[1]), chi = Math.max(cc[0], cc[1]);
          const sh = b.h >= T - 0.15 * hg && b.h >= clo && b.c < clo && b.c < T && b.c < b.o;
          const lg = !sh && b.l <= Bt + 0.15 * hg && b.l <= chi && b.c > chi && b.c > Bt && b.c > b.o;
          if (cfg.debug && (sh || lg)) (out.sig = out.sig || []).push([b.d, m, sh ? -1 : 1, T, Bt]);
          if ((sh && Bt < b.c) || (lg && T > b.c)) {
            bxDir = sh ? -1 : 1; bxIn = b.c; bxTgt = sh ? Bt : T; bxStp = sh ? T + 0.25 * a : Bt - 0.25 * a; bxBar = i;
            bxP = { kind: "box", i, d: b.d, m, side: bxDir, entry: b.c, atr: a, target: bxTgt, stop: bxStp, box: [Bt, T] }; out.plays.push(bxP);
            bxLn = { i0: i, i1: i + 1, y: bxTgt, col: "rgb(255,152,0)", dash: [2, 3] }; out.lines.push(bxLn);
            L(i, sh, (sh ? "BOX SELL " : "BOX BUY ") + b.c.toFixed(2), sh ? COL.sell : COL.buy);
          }
        }
      }
      // ---- v3.4 morning trend play: the open signal ridden to 11:00 (or the close, or an opposite signal)
      if (cfg.morning) {
        if (newDay) trDir = 0;
        if (trDir !== 0 && i > trBar) {
          let opp = false;
          if (cfg.trExit === "Opposite signal" && m >= 580 && m <= 720) {
            const pbB = pmH != null && b.c > pmH, pbS = pmLo != null && b.c < pmLo, pmB = pbB && !pbS, pmS = pbS && !pbB;
            const br = (pmB || (bBull && !pmS)) && cBull, sr = (pmS || (bBear && !pmB)) && cBear;
            opp = (trDir === 1 && ((sr && !br) || ovTrig === -1)) || (trDir === -1 && ((br && !sr) || ovTrig === 1));
          } else if (cfg.trExit === "Opposite signal") opp = (trDir === 1 && ovTrig === -1) || (trDir === -1 && ovTrig === 1);
          const up = cfg.trExit === "Out by 11:00" && m >= 650;
          if (opp || up || m >= 950) {
            const r = trDir * (b.c - trIn) / trAtr;
            Object.assign(trP, { exit: b.c, xi: i, why: opp ? "opposite" : "time", r });
            L(i, trDir === 1, "Trend out " + fmtR(r), r >= 0 ? COL.teal : COL.grey10); trDir = 0;
          }
        }
        if (trDir === 0 && (buyTake || sellTake) && a > 0) { trDir = buyTake ? 1 : -1; trIn = b.c; trAtr = a; trBar = i; trP = openP; }
      }
      // ---- v3.4 3:30 PM close fade
      if (cfg.fade) {
        if (newDay) { cfDir = 0; cfOpen = null; }
        if (m === 570) cfOpen = b.o;
        if (cfDir !== 0 && m >= 950) {
          const r = cfDir * (b.c - cfIn) / cfAtr; Object.assign(cfP, { exit: b.c, xi: i, why: "time", r });
          L(i, cfDir === 1, "Fade out " + fmtR(r), r >= 0 ? COL.teal : COL.grey10); cfDir = 0;
        }
        if (cfDir === 0 && m === 920 && cfOpen != null && a > 0) {
          cfDir = b.c > cfOpen ? -1 : 1; cfIn = b.c; cfAtr = a;
          cfP = { kind: "fade", i, d: b.d, m, side: cfDir, entry: b.c, atr: a }; out.plays.push(cfP);
          L(i, cfDir === -1, cfDir === -1 ? "Fade SELL" : "Fade BUY", cfDir === -1 ? COL.sell : COL.buy);
        }
      }
    }
    // DTR vs ATR badge: the last day's regular-hours range against the daily ATR that includes it
    if (n) {
      const d = B[n - 1].d, k = di[d] != null ? di[d] : D.findIndex(x => x.d === d);
      if (k >= 0 && AT[k]) { const rg = D[k].h - D[k].l, pct = Math.round(rg / AT[k] * 100);
        out.dtr = { range: rg, atr: AT[k], pct, text: `DTR: ${fmtH(rg)} vs ATR: ${fmtH(AT[k])} (${pct}%)`,
          bg: pct <= 70 ? "rgb(76,175,80)" : pct >= 90 ? "rgb(215,133,133)" : "rgba(255,213,0,.95)" }; }
    }
    if (out.boxes.length > 300) out.boxes = out.boxes.slice(-300);
    if (out.labels.length > 500) out.labels = out.labels.slice(-500);
    return out;
  }
  // the scanner row for one ticker: 10m and 30m 5/12 EMA side, ⚠ early when the spread is under 35% of its 20-bar average
  // (Balanced preset, 3-bar cooldown after a flip). B: that ticker's 10m extended-hours bars.
  function scan(B) {
    if (!B || B.length < 13) return null;
    const one = (bars, coolBars) => {
      const c = bars.map(b => b.c), f = ema(c, 5), s = ema(c, 12), sp = f.map((x, i) => x == null || s[i] == null ? null : Math.abs(x - s[i])), av = sma(sp, 20);
      const k = bars.length - 1; if (f[k] == null || s[k] == null) return { txt: "—", up: null, early: false };
      let lastFlip = -1; for (let i = 1; i <= k; i++) if (f[i - 1] != null && s[i - 1] != null && (f[i] > s[i]) !== (f[i - 1] > s[i - 1])) lastFlip = i;
      const up = f[k] > s[k], flip = lastFlip === k, cool = lastFlip < 0 || k - lastFlip > coolBars;
      return { up, txt: up ? "▲ UP" : "▼ DN", early: !flip && cool && av[k] != null && sp[k] < 0.35 * av[k] };
    };
    const b30 = []; let key = null;
    for (const b of B) { const k = b.d + "|" + Math.floor((b.m - 240) / 30); if (k !== key) { b30.push({ ...b }); key = k; } else { const x = b30[b30.length - 1]; x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; } }
    return { s1: one(B, 3), s2: one(b30, 1) };
  }
  const api = { run, scan, GV_DEF, COL, ema, darvas, darvasFx, pivots, agg, fmtR, fmtH };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GV35 = api;
})(typeof window !== "undefined" ? window : globalThis);
