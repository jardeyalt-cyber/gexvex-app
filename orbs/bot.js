/* 📡 BOT (v6.74; v7.20 Δ notes coloured by direction). Jardey 12-29: "Narrator on Phoenix DNA is a loser. I want to turn it into more of an analysis bot ...
   unusual flow, unusual oi changes. Anything that can make my life easier and avoid flipping to another screen. ... I no
   longer want the chart screen to display entry and exits ... King node moving is significant. Flow increasing is
   significant, Delta flow on spies significant, vix crush panel killed it"; picked "Bot feed + clean chart".
   The feed only speaks when something that matters changes:
   - KING: a new King that holds 10 min. A King that flips back to a strike it just left becomes ONE "contested" note
     (with a flip count) instead of a line per flip, and "settled" once a strike holds 30 min.
   - FLOW: this ticker's $25K+ 0-2 DTE flow over the last 15 min at 2.5× or more of its 15-min average so far today.
   - Δ: SPY's 0DTE out-of-the-money dollar delta (the 💰 DELTA tab) crossing zero, or turning off its low or high.
   - VIX: the VIX plan (the 🌡 card) changing state and holding 10 min.
   - UNUSUAL: today's sweeps at the ask, volume over open interest and $1M+ buys on the core list (live day only).
   - OI: open interest built overnight near price on the nearest expiry (live day only; OI only changes overnight).
   Ceiling / floor rolls, gamma flips and big strike flow stay as small notes, folded. "In the middle" and touch plays
   are gone. Only the rising-VIX read has a tested record (SPY lower an hour later on 17 of 24 days, Oct-Dec). */
"use strict";
const BOT_CORE = ["SPY", "QQQ", "IWM", "NVDA", "AAPL", "TSLA", "MSFT", "SMH"];
const BOT_KINDS = [["all", "ALL"], ["king", "KING"], ["flow", "FLOW"], ["flag", "FLAGS"], ["delta", "SPY Δ"], ["vix", "VIX"], ["unu", "UNUSUAL"], ["oi", "OI"]];
const BOT = { f: (() => { try { return localStorage.getItem("ph_botf") || "all"; } catch (e) { return "all"; } })(), small: false,
              n: (() => { try { return +localStorage.getItem("ph_botn") || 0; } catch (e) { return 0; } })(),   // v6.89 notes shown: 3 / 5 / 10 / 0 = all
              dl: {}, dlAsk: {}, cache: {} };
const BOT_TAG = { king: ["K", "#facc15"], con: ["K", "#fb923c"], flow: ["F", "#67e8f9"], delta: ["Δ", "#4ade80"], vix: ["V", "#38bdf8"], unu: ["U", "#a78bfa"], oi: ["O", "#67e8f9"], flag: ["⚑", "#f87171"], trim: ["✂", "#facc15"] };
const botEsc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const botHm = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
const botUsd = k => { const a = Math.abs(k); return (k < 0 ? "−" : "+") + (a >= 1000 ? `$${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}M` : `$${Math.round(a)}K`); };   // k in $K
const botDol = v => { const a = Math.abs(v) / 1e6; return (v < 0 ? "−" : "+") + (a >= 1000 ? `$${(a / 1000).toFixed(2)}B` : `$${a.toFixed(a >= 100 ? 0 : 1)}M`); };   // v in $
const botEtMin = iso => { const d = new Date(iso); if (isNaN(d)) return null;
  const p = (botEtMin.f || (botEtMin.f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" }))).formatToParts(d);
  return +p.find(x => x.type === "hour").value * 60 + +p.find(x => x.type === "minute").value; };

// SPY's running 0DTE OTM dollar delta for the day (bot /api/flow_lines, saved from 12-28), every 2 min while live
async function botLoadDelta(day) {
  const live = day === todayET(), at = BOT.dlAsk[day];
  if (typeof SRV !== "function" || !SRV() || day < "2026-12-28") return;
  if (at && (!live || Date.now() - at < 120000)) return; BOT.dlAsk[day] = Date.now();
  try { const r = await fetch(api("/api/flow_lines", `&symbol=SPY&date=${day}&min=25&dte=0`), { cache: "no-store" });
    if (!r.ok) return; BOT.dl[day] = await r.json();
  } catch (e) { BOT.dlAsk[day] = 0; return; }
  BOT.cache = {}; PANES.forEach(P => P.d && huntCard(P));
}

// minute of day → the last data index at or before it (for the chart pins)
function botIdx(d, mt) { let lo = 0, hi = d.T.length - 1, best = -1; while (lo <= hi) { const md = (lo + hi) >> 1; if (huMin(d, md) <= mt) { best = md; lo = md + 1; } else hi = md - 1; } return best; }

// ---- the day's notes for one pane, as of minute-of-day mt (so a replay never shows what came later) ----
function botEvents(P) {
  const d = P.d, sym = P.sym, F = HUNT.fon ? HUNT.flow[sym + "|" + S.day] : null, V = HUNT.vix[S.day], DL = BOT.dl[S.day], live = S.day === todayET();
  const key = [sym, S.day, d.T.length, F ? F.n : -1, V ? V.rows.length : -1, DL ? (DL.t || []).length : -1, live ? Math.floor(Date.now() / 120000) : 0, HUNT.rflt, HUNT.ftight].join("|");
  if (BOT.cache[sym] && BOT.cache[sym].key === key) return BOT.cache[sym].v;
  const out = [], H = huSeries(d), ev = H.ev, n = ev.length, k = j => j >= 0 ? d.k[j] : null, hold = 10, cons = [];
  const add = (m, kind, tier, head, body, x) => out.push(Object.assign({ m, t: botHm(m), kind, tier, head, body, sym }, x || {}));
  const row = i => d.g0[i] || [];
  const dnaTxt = kk => { const N = huDna(sym, kk); return N ? ` (${HU_VERD[N.st][0]}, ${HU_WORD[N.st][0].slice(2).toLowerCase()}: ${nrDnaWhy(N.st)})` : ""; };
  if (n) {
    const e0 = ev[0];
    add(huMin(d, 0), "king", "small", `Open ${d.P[0].toFixed(2)} · King ${fmtK(k(e0.K))}`, `${e0.net < 0 ? "Dealers short gamma: moves can run." : "Dealers long gamma: expect pinning at the nodes."}`);
  }
  // KING: holds 10 min; flips back and forth become one contested note; settled once a strike holds 30 min
  let K = n ? ev[0].K : -1; const hist = []; let con = null;
  for (let i = 1; i < n; i++) {
    const e = ev[i], px = d.P[i], m = huMin(d, i);
    if (e.K >= 0 && e.K !== K && i >= hold && ev.slice(i - hold + 1, i + 1).every(x => x.K === e.K)) {
      const nk = k(e.K), ok = k(K), recent = hist.some(h => h.from === nk && d.T[i] - d.T[h.i] <= 5400);
      if (con && (nk === con.a || nk === con.b) && d.T[i] - d.T[con.last] <= 5400) { con.flips.push(i); con.last = i; }
      else if (recent) {
        con = { a: ok, b: nk, flips: [hist[hist.length - 1].i, i], last: i, i0: hist[hist.length - 1].i, i1: null };
        cons.push(con);
        add(m, "king", "high", `KING CONTESTED ${fmtK(Math.min(ok, nk))} ↔ ${fmtK(Math.max(ok, nk))}`, "", { con, nt: "king_con", k: nk });
      } else {
        const r = row(i), pct = K >= 0 && r[e.K] ? Math.round(100 * Math.abs(r[K] || 0) / Math.abs(r[e.K])) : null;
        add(m, "king", "high", `KING MOVED ${fmtK(ok)} → ${fmtK(nk)}`,
          `The biggest node is now ${fmtK(nk)}${dnaTxt(nk)}, $${Math.abs(nk - px).toFixed(2)} ${nk > px ? "above price: it can pull price up" : "below price: it can pull price down"}.${pct != null && pct <= 100 ? ` Old King ${fmtK(ok)} is ${pct}% of it now.` : ""}`, { nt: "king_move", k: nk });
        con = null;
      }
      hist.push({ i, from: ok, to: nk }); K = e.K;
    }
    if (con && con.i1 == null && d.T[i] - d.T[con.last] >= 1800 && ev.slice(Math.max(0, i - 29), i + 1).every(x => x.K === K)) {
      con.i1 = i; add(m, "king", "high", `KING SETTLED AT ${fmtK(k(K))}`, `It held 30 min after ${con.flips.length} flips. ${k(K) > px ? `$${(k(K) - px).toFixed(2)} above price.` : `$${(px - k(K)).toFixed(2)} below price.`}`, { settle: 1, nt: "king_set", k: k(K) });
      con = null;
    }
  }
  // the old narrator's rolls, gamma flips and big strike flow, kept as small notes
  for (const x of huNarr(P)) {
    const h = x.head, m = huMin(d, x.i);
    if (/^(Ceiling|Floor)/.test(h)) add(m, "king", "small", h, x.body);
    else if (/^Gamma flipped/.test(h)) add(m, "king", "small", h, x.body, { nt: /negative/.test(h) ? "gamma_neg" : "gamma_pos" });
    else if (/Big (buying|selling)/.test(h)) add(m, "flow", "small", h.replace("🌊 ", ""), x.body);
  }
  // FLOW building: last 15 min of this ticker's net flow vs its 15-min average so far today
  if (F) {
    const tot = new Float64Array(1441), byK = F.by;
    for (const kk in byK) for (const [m, b, r] of byK[kk]) if (m >= 0 && m <= 1440) tot[m] += b - r;
    const cum = new Float64Array(1442); for (let m = 0; m <= 1440; m++) cum[m + 1] = cum[m] + tot[m];
    const w15 = m => cum[m + 1] - cum[Math.max(570, m - 14)];
    const floor = sym === "SPY" || sym === "QQQ" ? 1000 : 300, last = { 1: -99, "-1": -99 };
    let sum = 0, cnt = 0; const end = live ? Math.min(960, huMin(d, n - 1)) : 960;
    for (let m = 585; m <= end; m++) {
      const v = w15(m), base = cnt ? sum / cnt : 0, sg = Math.sign(v);
      if (m >= 615 && cnt >= 30 && sg && Math.abs(v) >= floor && base > 0 && Math.abs(v) >= 2.5 * base && m - last[sg] >= 30) {
        last[sg] = m; let top = null, tv = 0;
        for (const kk in byK) { let s = 0; for (const [mm, b, r] of byK[kk]) if (mm > m - 15 && mm <= m) s += b - r; if (sg * s > tv) { tv = sg * s; top = +kk; } }
        add(m, "flow", "high", `FLOW BUILDING ${sg > 0 ? "▲" : "▼"} ×${(Math.abs(v) / base).toFixed(1)}`,
          `${botUsd(v)} ${sg > 0 ? "bull" : "bear"} in 15 min, ${(Math.abs(v) / base).toFixed(1)}× ${sym}'s 15-min average today${top != null ? `. Most at ${fmtK(top)} (${botUsd(sg * tv)})` : ""}.`, { nt: sg > 0 ? "flow_up" : "flow_dn", k: top });
      }
      sum += Math.abs(v); cnt++;
    }
  }
  // SPY Δ FLOW: crossing zero (held 10 min) and turning 35% of the day's swing off its low or high
  if (DL && DL.delta && DL.t) {
    const pts = DL.t.map((t, j) => [fsMin(t), DL.delta[j]]).filter(p => p[1] != null);
    let lo = Infinity, hi = -Infinity, loM = 0, hiM = 0, sg0 = 0, turned = 0;
    for (let j = 0; j < pts.length; j++) {
      const [m, v] = pts[j];
      if (v < lo) { lo = v; loM = m; if (turned > 0) turned = 0; } if (v > hi) { hi = v; hiM = m; if (turned < 0) turned = 0; }
      const sg = Math.sign(v);
      if (j >= 1 && sg && sg !== sg0 && Math.sign(pts[j - 1][1]) === sg && sg0 !== 0) {
        add(m, "delta", "high", `SPY Δ FLOW TURNED ${sg > 0 ? "POSITIVE" : "NEGATIVE"}`,
          `0DTE out-of-the-money delta is ${botDol(v)}, ${sg > 0 ? `up ${botDol(v - lo).slice(1)} from its ${botHm(loM)} low. Calls are leading.` : `down ${botDol(hi - v).slice(1)} from its ${botHm(hiM)} high. Puts are leading.`}`, { nt: sg > 0 ? "delta_pos" : "delta_neg", sd: sg });
        sg0 = sg; turned = 0;
      } else if (!sg0 && j >= 1 && sg && Math.sign(pts[j - 1][1]) === sg) sg0 = sg;
      const sw = Math.max(hi - lo, 1);
      if (m >= 600 && turned <= 0 && v - lo >= Math.max(0.35 * sw, 5e7) && loM < m && v < 0) { turned = 1;
        add(m, "delta", "small", "SPY Δ FLOW TURNING UP", `${botDol(v - lo)} off its ${botHm(loM)} low, still below zero.`, { nt: "delta_up", sd: 1 }); }
      if (m >= 600 && turned >= 0 && hi - v >= Math.max(0.35 * sw, 5e7) && hiM < m && v > 0) { turned = -1;
        add(m, "delta", "small", "SPY Δ FLOW TURNING DOWN", `${botDol(v - hi)} off its ${botHm(hiM)} high, still above zero.`, { nt: "delta_dn", sd: -1 }); }
    }
  }
  // VIX plan state (🌡 card), checked every 5 min, said when it holds 10 min
  if (V && V.rows && V.rows.length) {
    let said = null, cand = null, since = 0;
    const end = live ? Math.min(960, huMin(d, n - 1)) : 960;
    for (let m = 575; m <= end; m += 5) {
      const v = huVixAt(m); if (!v) continue;
      const p = huVixPlan(v, huNetAt("SPY", m)); if (!p || !p.c) continue;
      if (p.c !== cand) { cand = p.c; since = m; }
      if (cand !== said && m - since >= 10) {
        said = cand;
        if (cand === "r") add(m, "vix", "high", `VIX RISING ${v.spot.toFixed(2)} · PROTECT LONGS`, `VIX is up on the 10m and 30m and over its open.`, { rec: "Oct–Dec test: SPY lower an hour later on 17 of 24 days like this.", nt: "vix_rise" });
        else if (cand === "g") add(m, "vix", "small", `VIX CRUSH ${v.spot.toFixed(2)} ▼`, `VIX is falling on the 10m and 30m, on the crush side of its King ${fmtK(v.king)}${v.used != null ? `, ${Math.round(100 * v.used)}% of its ATR used` : ""}.`, { rec: "Alone this was a coin flip for SPY (higher next hour 19 of 36 days).", nt: "vix_crush" });
        else add(m, "vix", "small", `VIX: NO LEAN ${v.spot.toFixed(2)}`, p.h.replace(/^SPY: /, ""), { nt: "vix_flat" });
      }
    }
  }
  // UNUSUAL prints on the core list (today only: the FLOW tab's live lists)
  const L = live && typeof huLive === "function" ? huLive() : null, FL = L && L.flow;
  if (FL) {
    const core = new Set([...BOT_CORE, sym]), seen = new Set(), cand = [];
    for (const r of [...(FL.big_opening || []), ...(FL.iv_inflation || [])]) {
      if (!r || !core.has(r.symbol) || !r.single_leg || seen.has(r.id) || r.side !== "bought" || (r.dte ?? 999) > 60 || (r.premium || 0) < 250000) continue;
      const sweep = r.kind === "sweep" && (r.ask_pct || 0) >= 80, vo = r.open_interest > 0 && r.volume >= 2 * r.open_interest, big = r.premium >= 1e6 && r.otm;
      if (!sweep && !vo && !big) continue; seen.add(r.id); cand.push([r, sweep ? "SWEEP" : vo ? "VOL > OI" : "$1M+ BUY"]);
    }
    for (const r of FL.clustered || []) if (r && core.has(r.symbol) && (r.ask_pct || 0) >= 80 && (r.premium || 0) >= 1e6 && (r.prints || 0) >= 5 && (r.dte ?? 999) <= 60)
      cand.push([{ ...r, time: r.last_time, size: r.size }, `CLUSTER ${r.prints} PRINTS`]);
    const byC = {}; for (const c of cand) { const x = byC[c[0].contract]; if (!x || c[0].premium > x[0].premium) byC[c[0].contract] = c; }
    Object.values(byC).sort((a, b) => b[0].premium - a[0].premium).slice(0, 12).forEach(([r, why]) => {
      const m = botEtMin(r.time); if (m == null) return;
      const ex = r.expiry ? `${+r.expiry.slice(5, 7)}/${+r.expiry.slice(8, 10)}` : "", ct = `${ex} ${fmtK(+r.strike)}${r.type === "call" ? "C" : "P"}`;
      const kNow = r.symbol === sym && n ? k(ev[Math.min(n - 1, botIdx(d, m))].K) : null;
      add(m, "unu", r.premium >= 1e6 ? "high" : "small", `UNUSUAL · ${why}`,
        `${botEsc(ct)}, ${botUsd(r.premium / 1000).slice(1)} ${r.type === "call" ? "calls" : "puts"} bought${r.ask_pct != null ? `, ${Math.round(r.ask_pct)}% at the ask` : ""}, ${r.size || "?"} contracts on ${r.open_interest ?? "?"} OI${kNow != null ? `. King is ${fmtK(kNow)}` : ""}.`, { usym: r.symbol, nt: "unu" });
    });
  }
  // OI built overnight near price, nearest expiry (today only; set at the open)
  const Z = live && L && L.zero40 && L.zero40.blocks ? L.zero40.blocks[sym] : null, ex0 = Z ? (Z.exps || [Z])[0] : null;
  if (ex0 && ex0.k && ex0.oi && ex0.poi && n) {
    const sp = d.P[0], rows = ex0.k.map((kk, j) => [kk, (ex0.oi[j] || 0) - (ex0.poi[j] || 0), ex0.poi[j] || 0]).filter(r => Math.abs(r[0] - sp) / sp <= 0.03 && r[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (rows.length) add(huMin(d, 0), "oi", "high", `OI BUILT OVERNIGHT · ${ex0.exp ? `${+ex0.exp.slice(5, 7)}/${+ex0.exp.slice(8, 10)}` : ""}`,
      rows.map(r => `${fmtK(r[0])} +${r[1] >= 1000 ? (r[1] / 1000).toFixed(1) + "K" : r[1]}${r[2] > 0 ? ` (+${Math.round(100 * r[1] / r[2])}%)` : " (new)"}`).join(" · ") + `. King at the open: ${fmtK(k(ev[0].K))}.`, { oi: rows, nt: "oi" });
  }
  // ZONES (v6.81): TRIM zone while a pole runs, RELOAD zone in the flag, each split in thirds
  try { const Z = botZones(P), $ = x => x.toFixed(2), avg = fs => fs.reduce((a, f) => a + f.p, 0) / fs.length;
    for (const p of Z.poles) {
      const dn = p.sd < 0;   // v6.96 a drop: TRIM ▼ is the take profit on a short or puts
      if (p.fills.length) { const f = p.fills[0], lv = p.band.find(r => r.m === f.m)?.lv || [];
        add(f.m, "flag", "high", `TRIM ZONE ${dn ? "▼" : "▲"} · 1/3 at ${$(f.p)}`, `${sym} ${dn ? "fell" : "ran"} ${Math.abs(f.p - p.lo).toFixed(2)} off ${$(p.lo)}. Thirds now at ${lv.map($).join(" / ")}; they follow the 12 EMA.`,
          { rec: dn ? `3 yrs of ${sym} 5-min bars, drops: covering in thirds averaged ${sym === "QQQ" ? "$0.61" : "$0.45"} over the real low (one mark: ${sym === "QQQ" ? "$0.45" : "$0.35"}).`
                    : `3 yrs of ${sym} 5-min bars: trimming in thirds averaged ${sym === "QQQ" ? "$0.42" : "$0.34"} under the real top (one mark: ${sym === "QQQ" ? "$0.51" : "$0.40"}).`, nt: "trim", px: lv, sd: p.sd }); }
      if (p.top != null && p.fills.length) add(p.seen, "flag", "small", `${dn ? "Low" : "Top"} ${$(p.top)} · trimmed ${p.fills.length}/3, avg ${$(avg(p.fills))}`, `${dn ? "Drop" : "Pole"} ${$(p.lo)} → ${$(p.top)}. Watch the reload zone next.`, { nt: "top", px: [p.top], sd: p.sd });
    }
    for (const z of Z.ez) {   // v7.19 the reload zone rides the 5-12 EMA band after a flush
      const dn = z.sd < 0; if (!z.lv0) continue;
      add(z.m0 + 5, "flag", "high", `RELOAD ZONE ${dn ? "▲" : "▼"} · ${$(Math.min(z.lv0[0], z.lv0[2]))} – ${$(Math.max(z.lv0[0], z.lv0[2]))}`, dn
          ? `Flush to ${$(z.top)}. Short the bounce into the 5-12 EMA: thirds now at ${z.lv0.map($).join(" / ")}; they follow the EMAs until one fills. Out over ${$(z.stop0)}, 1 range past the 12 EMA.`
          : `Flush to ${$(z.top)}. Buy the dip into the 5-12 EMA: thirds now at ${z.lv0.map($).join(" / ")}; they follow the EMAs until one fills. Out under ${$(z.stop0)}, 1 range past the 12 EMA.`,
        { rec: `3 yrs of 5-min bars, 8 tickers: after a fill in the 5-12 EMA zone, price made a new ${dn ? "low" : "high"} before the out level 64% of the time; one range either way it was about even.`, nt: "reload", px: z.lv0, stop: z.stop0, sd: z.sd });
    }
    for (const f of Z.flags) {
      const dn = f.sd < 0;
      if (f.end) add(f.end.m, "flag", f.end.broke ? "high" : "small", f.end.broke ? (dn ? `FLAG BROKE ▼ · new low under ${$(f.top)}` : `FLAG BROKE ▲ · new high over ${$(f.top)}`) : `Flag failed ${dn ? "over" : "under"} ${$(f.stop)}`,
        `The ${dn ? "high" : "low"} was ${$(f.low)}.`, { nt: f.end.broke ? "broke" : "fail", px: [f.end.broke ? f.top : f.stop], sd: f.sd });
    }
  } catch (e) { console.warn("zones", e); }
  out.sort((a, b) => a.m - b.m);
  const v = { out, cons }; BOT.cache[sym] = { key, v }; return v;
}

// one paragraph on where things stand at minute i
function botNow(P, i) {
  const d = P.d, sym = P.sym, e = huSeries(d).ev[i], px = d.P[i], mt = huMin(d, i), kk = e && e.K >= 0 ? d.k[e.K] : null, B = botEvents(P);
  const s = [];
  if (kk != null) { const c = B.cons.find(c => c.flips[0] <= i && (c.i1 == null || c.i1 > i) && c.flips.filter(x => x <= i).length >= 2);
    s.push(`${sym} ${px.toFixed(2)} is $${Math.abs(kk - px).toFixed(2)} ${kk > px ? "under" : "over"} King ${fmtK(kk)}${c ? `, still fighting ${fmtK(Math.min(c.a, c.b))}/${fmtK(Math.max(c.a, c.b))}` : ""}.`); }
  const F = HUNT.fon ? HUNT.flow[sym + "|" + S.day] : null;
  if (F) { let v = 0; for (const k2 in F.by) for (const [m, b, r] of F.by[k2]) if (m > mt - 15 && m <= mt) v += b - r;
    s.push(`Flow last 15 min ${Math.abs(v) < 50 ? "flat" : `${botUsd(v)} ${v > 0 ? "bull" : "bear"}`}.`); }
  const DL = BOT.dl[S.day];
  if (DL && DL.delta) { const pts = DL.t.map((t, j) => [fsMin(t), DL.delta[j]]).filter(p => p[1] != null && p[0] <= mt);
    if (pts.length) { const v = pts[pts.length - 1][1], b = pts[Math.max(0, pts.length - 7)][1]; s.push(`SPY Δ flow ${botDol(v)}, ${v - b > 0 ? "rising" : v - b < 0 ? "falling" : "flat"} over 30 min.`); } }
  const v = huVixAt(mt); if (v) { const p = huVixPlan(v, huNetAt("SPY", mt)); s.push(`VIX ${v.spot.toFixed(2)}: ${p && p.c === "r" ? "rising, protect longs" : p && p.c === "g" ? "crushing" : "no lean"}.`); }
  return s.join(" ");
}

function botCard(x, i, j) {   // v6.89: a tap opens 🔔 ALERTS on this note (alerts.js bnTap)
  // v7.20 (Jardey 1-1: "Flow negative is pointing up and green"): SPY Δ notes take their colour and arrow from the way the
  // delta turned, green ▲ for turned positive / turning up, red ▼ for turned negative / turning down (the Δ badge read as ▲)
  const tg = x.kind === "delta" && x.sd ? (x.sd > 0 ? ["▲", "#4ade80"] : ["▼", "#f87171"]) : BOT_TAG[x.con ? "con" : x.kind] || ["•", "#94a3b8"], hi = x.tier === "high";
  let body = x.body;
  if (x.con) { const f = x.con.flips.filter(j => j <= i).length, open = x.con.i1 == null || x.con.i1 > i;
    body = `Flipped ${f} times since ${x.t}. ${open ? "King notes pause until one strike holds 30 min." : "Settled."}`; }
  const who = x.usym && x.usym !== x.sym ? `<b class="bt-y">${botEsc(x.usym)}</b>` : "";
  return `<div class="bt-c${hi ? "" : " sm"}" onclick="bnTap(${j})"><div class="bt-h"><em>${x.t}</em><i class="bt-g" style="color:${tg[1]};border-color:${tg[1]}">${tg[0]}</i>${who}<b style="color:${hi ? tg[1] : "#cbd5e1"}">${x.head}</b><span class="bt-al">🔔</span></div>`
    + (body ? `<div class="bt-b">${body}</div>` : "") + (x.rec ? `<div class="bt-r">📊 ${x.rec}</div>` : "") + `</div>`;
}
function botHtml(P, i, bare) {
  const d = P.d; if (!d) return "";
  if (S.day) { botLoadDelta(S.day); if (typeof huLoadVix === "function") huLoadVix(S.day); }
  const mt = huMin(d, i), all = botEvents(P).out.filter(x => x.m <= mt), f = BOT.f;
  const pick = all.filter(x => f === "all" || x.kind === f), big = pick.filter(x => x.tier === "high"), sm = pick.filter(x => x.tier !== "high");
  const full = (BOT.small ? pick : big).slice().reverse(), list = BOT.n ? full.slice(0, BOT.n) : full;   // v6.89 Jardey: "reduce the size of the bot menu"
  const now = `<div class="bt-now"><b>NOW · ${hm(d.T[i])}</b><span>${botNow(P, i) || "Waiting for data."}</span></div>`;
  const chips = `<div class="bt-f">${BOT_KINDS.map(([k, l]) => `<button class="${f === k ? "on" : ""}" onclick="botF('${k}')">${l}</button>`).join("")}`
    + `<span class="bt-n">SHOW${[3, 5, 10, 0].map(v => `<button class="${BOT.n === v ? "on" : ""}" onclick="botN(${v})">${v || "ALL"}</button>`).join("")}</span></div>`;
  BOT.reg = BOT.reg || {}; for (const x of list) { if (!x.id) x.id = BOT.nid = (BOT.nid || 0) + 1; BOT.reg[x.id] = x; }   // v6.89 tap -> bnTap(id)
  const body = list.length ? list.map(x => botCard(x, i, x.id)).join("") : `<div class="nr-none">${big.length || sm.length ? "Nothing big yet." : `No notes yet${S.rp ? " at this minute" : " today"}.`}</div>`;
  const older = full.length > list.length ? `<button class="bt-sm" onclick="botN(0)">▸ ${full.length - list.length} older note${full.length - list.length > 1 ? "s" : ""} hidden · show all</button>` : "";
  const more = sm.length ? `<button class="bt-sm" onclick="botSm()">${BOT.small ? "▾ Hide" : "▸ Show"} ${sm.length} small note${sm.length > 1 ? "s" : ""} (rolls, gamma, VIX calm)</button>` : "";
  const feed = `<div class="bt">${now}${chips}${body}${older}${more}</div>`;
  if (bare) return feed;
  const last = big[big.length - 1] || all[all.length - 1];
  if (!HUNT.nr) return `<button class="nr-off" onclick="nrToggle()">📡 BOT · ${last ? `${last.t} ${last.head}` : "no notes yet"} · show ▾</button>`;
  return `<div class="nr"><div class="nr-h"><b>📡 BOT</b><i>${big.length} key note${big.length === 1 ? "" : "s"}${S.rp ? " so far" : " today"}</i><button onclick="nrToggle()" aria-label="Hide the bot feed">▴</button></div>${feed}</div>`;
}
function botFold(P, i) { const all = botEvents(P).out.filter(x => x.m <= huMin(P.d, i)), big = all.filter(x => x.tier === "high"), x = big[big.length - 1] || all[all.length - 1]; return x ? `${x.t} ${x.head}` : "no notes yet"; }
window.botF = k => { BOT.f = k; try { localStorage.setItem("ph_botf", k); } catch (e) {} PANES.forEach(P => P.d && huntCard(P)); };
window.botN = v => { BOT.n = v; try { localStorage.setItem("ph_botn", v); } catch (e) {} PANES.forEach(P => P.d && huntCard(P)); };
window.botSm = () => { BOT.small = !BOT.small; PANES.forEach(P => P.d && huntCard(P)); };

// ---- the clean chart: overnight OI here; strike flow sits in the GexVex ladder (v6.76). v6.75 (Jardey 12-29: "These dotted lines are driving me nuts
// I don't need to track the king node I can do that by looking at the chart"): no King path, contested band or note pins ----
window.botPaint = (P, c, m, i) => {
  const d = P.d, Y = k => P.se.priceToCoordinate(k), B = botEvents(P), mt = huMin(d, i);
  c.save();
  // v6.76: strike flow now sits inside the GexVex ladder (botLadFlow, called from orbs.js); here only the OI labels
  const ph = m.width < 500; let xr = m.width - 98;
  try { const V = S.view, ts = P.ch.timeScale(), xl = P.bars.length ? ts.timeToCoordinate(P.bars[P.bars.length - 1].time) : null,
    W = (V === "combo" || V === "orbs") && xl != null ? Math.max(26, Math.min(m.width * 0.16, m.width - 29 - xl)) : m.width * 0.2;
    xr = Math.min(xr, m.width - 21 - W - 22); } catch (e) {}
  // OI built overnight (today only)
  const oi = (B.out.find(x => x.kind === "oi") || {}).oi;
  if (oi) { c.font = "800 9px Roboto Mono, monospace"; c.textAlign = "right"; c.textBaseline = "bottom"; c.fillStyle = "#67e8f9";
    for (const [kk, dv] of oi) { const y = Y(kk); if (y == null) continue; c.fillText(`OI +${dv >= 1000 ? (dv / 1000).toFixed(1) + "K" : dv}`, xr - 30, y - 11); } }
  c.restore();
};

// ---- v6.76 strike flow in the GexVex ladder (Jardey 12-29: "we put the flow bars below the gexvex bars", circling the
// empty space under each ladder bar). Per strike: today's net $25K+ 0-2 DTE flow so far, the last 15 min, and BUILDING
// (x = last 15 min ÷ its own 15-min pace) when that runs 2.5× or more with at least $250K (SPY/QQQ) or $100K, from 10:15 ----
const BLF = { key: "", map: null };
function botStrikeFlow(P) {
  const d = P.d, F = HUNT.fon ? HUNT.flow[P.sym + "|" + S.day] : null; if (!d || !F) return null;
  const mt = huMin(d, huIdx(P)), key = [P.sym, S.day, mt, F.n].join("|"); if (BLF.key === key) return BLF.map;
  const fl = P.sym === "SPY" || P.sym === "QQQ" ? 250 : 100, map = {}; let mx = 0;
  for (const kk of Object.keys(F.by)) {
    let tot = 0, last = 0, past = 0, ago = 0; const bk = {};
    for (const [mm, x, y] of F.by[kk]) { if (mm > mt) break; const v = x - y; tot += v;
      if (mm > mt - 15) last += v; else { const q = Math.floor((mm - 570) / 15); bk[q] = (bk[q] || 0) + v; }
      if (mm <= mt - LAD_BACK) ago += v; }   // v7.29: the shadow is the flow that was already there an hour ago
    const nq = Math.max(1, Math.floor((mt - 15 - 570) / 15)); for (const q in bk) past += Math.abs(bk[q]);
    const pace = past / nq, x = mt >= 615 && Math.abs(last) >= fl && pace > 0 && Math.abs(last) >= 2.5 * pace ? Math.abs(last) / pace : 0;
    map[+kk] = { tot, last, x, ago }; mx = Math.max(mx, Math.abs(tot), Math.abs(ago));
  }
  const hot = Object.entries(map).filter(([, r]) => r.x).sort((a, b) => b[1].x - a[1].x).slice(2); for (const [, r] of hot) r.x = 0;   // 2 at most
  map.mx = mx; BLF.key = key; BLF.map = map; return map;
}
// one ladder row: the flow bar under the GexVex bar, right-aligned like it; BUILDING gets a yellow outline and a tag left of the row
window.botLadFlow = (P, c, k, x0, W, y, h, fh, big, rsv) => {   // v7.30 rsv: px kept clear on the left for the row's second line
  if (!DNA_TAB) return; const map = botStrikeFlow(P), r = map && map[k]; if (!r || !map.mx || Math.abs(r.tot) < 25) return;
  const cap = h >= 24 ? Math.max(20, W - (rsv || 104)) : W - 4, wd = v => Math.max(3, cap * Math.sqrt(Math.abs(v) / map.mx)), w = wd(r.tot);   // square root so a $300K strike still shows next to a $4M one
  const bh = big ? Math.max(3, Math.min(7, h - fh - 4)) : 3, by = big ? y + fh + 2 : y + h - bh;
  const col = r.tot >= 0 ? "#4ade80" : "#f87171";
  // v6.95 SHADOW (Jardey 12-29: "how I know that the flow bars are increasing in size", then "Add the shadow"): the part of the
  // bar that was already there an hour ago is dimmed, so the bright tip on the left is what came in since. A bar that
  // shrank (or flipped side) shows a thin outline out to where it reached an hour ago. v7.29: 15 min → 1 hour (LAD_BACK);
  // BUILDING ×n still compares the last 15 min with its own 15-min pace.
  const wa = Math.abs(r.ago) >= 25 ? wd(r.ago) : 0, same = r.ago * r.tot > 0;
  c.save(); c.fillStyle = col; c.globalAlpha = .9; c.fillRect(x0 - w, by, w, bh);
  if (wa && same) { const wo = Math.min(w, wa); c.globalAlpha = .6; c.fillStyle = "#05070a"; c.fillRect(x0 - wo, by, wo, bh); }
  if (wa && (!same || wa > w + 1)) { c.globalAlpha = .75; c.strokeStyle = r.ago >= 0 ? "#4ade80" : "#f87171"; c.lineWidth = 1; c.setLineDash([2, 2]); c.strokeRect(x0 - wa + .5, by + .5, wa - 1, bh - 1); c.setLineDash([]); }
  c.globalAlpha = 1;
  if (r.x) { const up = r.last > 0, t = `⚡×${r.x.toFixed(1)} ${up ? "▲" : "▼"} ${botUsd(r.last)}`;
    c.strokeStyle = "#facc15"; c.lineWidth = 1.5; c.strokeRect(x0 - w - 1.5, by - 1.5, w + 3, bh + 3);
    c.font = "800 9.5px Roboto Mono, monospace"; c.textAlign = "right"; c.textBaseline = "middle";
    const tw = c.measureText(t).width, tx = x0 - W - 3, ty = y + h / 2;
    c.fillStyle = "rgba(5,7,10,.88)"; c.fillRect(tx - tw - 5, ty - 8, tw + 7, 16); c.strokeStyle = "#facc15"; c.lineWidth = 1; c.strokeRect(tx - tw - 5, ty - 8, tw + 7, 16);
    c.fillStyle = "#facc15"; c.fillText(t, tx - 1, ty + 0.5); }
  c.restore();
};

// ---- v6.79 ⚑ FLAGS + trim / reload. v6.77 (5-min, trendline) fired ~4 times a day with no edge; Jardey 12-29: "It's
// looking kind of sloppy with lots of false alerts", showing VWAPs anchored at a prior low and at each flag top, and "flags
// are generally steeper than what you're showing". v6.78 (15-min) fired about twice a week; Jardey: "it is supposed to be
// multiple times a day", picked "10-min bull flags". Now, on 10-min bars, bull flags on SPY and QQQ only:
//   pole: up to 6 bars, at least 2× the median 10-min range; its top stays the high since
//   flag: 1-7 bars, pullback 20-85% of the pole, a line fitted through the pullback highs falling at least 0.2× that range a bar
//   the pullback's low held the VWAP anchored at the lowest low of the last 3 sessions (within 0.1× the range)
//   RELOAD: a 10-min bar closes over the fitted line and over the bar before, 9:55-3:05; one open reload at a time
//   TRIM: the next node above (ceiling or King) or half the pole, whichever is nearer, within an hour
// Backtest (gexvex-research/phx-bot/flags/loose.py SPY 10 3 0.2, 740 days 2024-2026): SPY 931 (1.3 a day), 61% reached the trim
// within an hour vs 58% for the same trade at the same time on other days, avg +0.10 vs +0.05 pts, both halves; QQQ 1006,
// 58% vs 57%, +0.10 vs +0.05. Bear flags, IWM and NVDA showed no edge, so they stay off. The VIX read at the break is shown,
// not used (untested); the 5-12 EMA cloud stretch added no edge (cloudflag.py). ----
const FLG = { key: "", v: null }, FLG_SYMS = ["SPY", "QQQ"], FLG_PREV = {}, FLG_TF = 10;   // v6.79 10-min bars
async function botPrevBars(sym, day) {   // the last 3 sessions' 1-min bars, oldest first (their low anchors the VWAP)
  const k = sym + "|" + day; if (FLG_PREV[k] !== undefined || typeof SRV !== "function" || !SRV()) return; FLG_PREV[k] = null;
  const d0 = new Date(day + "T12:00:00Z"), got = [];
  for (let back = 1; back <= 9 && got.length < 3; back++) {
    const dd = new Date(d0 - back * 864e5).toISOString().slice(0, 10), w = new Date(dd + "T12:00:00Z").getUTCDay(); if (w === 0 || w === 6) continue;
    try { const j = await fetch(api("/api/phoenix/bars", `&sym=${encodeURIComponent(sym)}&date=${dd}`), { cache: "no-store" }).then(r => r.ok ? r.json() : null);
      const bs = (j && j.bars || []).map(b => { const t = chartT(b.t), x = new Date(t * 1000), mm = x.getUTCHours() * 60 + x.getUTCMinutes(); return { mm, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; }).filter(b => b.mm >= 570 && b.mm < 960);
      if (bs.length > 30) got.unshift({ day: dd, bars: bs });
    } catch (e) { return; }
  }
  if (got.length) { FLG_PREV[k] = { day: got.map(g => g.day).join(","), days: got, bars: got[got.length - 1].bars }; FLG.key = ""; BOT.cache = {}; PANES.forEach(P => P.d && huntCard(P)); }
}
function botBarsN(P, N) {
  const d = P.d, rb = RB[P.sym + S.day]?.m, out = []; let b = null;
  for (let i = 0; i < d.T.length; i++) {
    const mm = huMin(d, i); if (mm < 570 || mm >= 960) continue;
    const t = d.T[i] - (d.T[i] % 60), r = rb && rb[t], g = mm - ((mm - 570) % N);
    const o = r ? r.o : d.P[i], h = r ? r.h : d.P[i], l = r ? r.l : d.P[i], c = r ? r.c : d.P[i], v = r ? r.v || 0 : 0;
    if (!b || b.m !== g) { b = { m: g, o, h, l, c, v, i0: i, i1: i, last: mm, lowM: mm, hiM: mm }; out.push(b); }
    else { if (h > b.h) { b.h = h; b.hiM = mm; } if (l < b.l) { b.l = l; b.lowM = mm; } b.c = c; b.v += v; b.i1 = i; b.last = mm; }
  }
  return out;
}
function botFlags(P) {
  const d = P.d, rbk = RB[P.sym + S.day], prev = FLG_PREV[P.sym + "|" + S.day];
  const key = [P.sym, S.day, d.T.length, rbk ? Object.keys(rbk.m || {}).length : 0, prev ? prev.day : "-"].join("|");
  if (FLG.key === key && FLG.v.sym === P.sym) return FLG.v;
  const list = [], v = { list, sym: P.sym, why: "" }; FLG.key = key; FLG.v = v;
  if (!FLG_SYMS.includes(P.sym)) { v.why = "flags run on SPY and QQQ only (no edge on the others)"; return v; }
  if (prev === undefined) { botPrevBars(P.sym, S.day); v.why = "loading the last 3 sessions"; return v; }
  if (!prev) { v.why = "needs the server for the last 3 sessions' bars"; return v; }
  // VWAP anchored at the prior session's low, at any minute of today
  const all = prev.days.flatMap(g => g.bars); let a0 = 0; all.forEach((b, j) => { if (b.l < all[a0].l) a0 = j; });
  let pv0 = 0, vv0 = 0; for (let j = a0; j < all.length; j++) { const b = all[j]; pv0 += (b.h + b.l + b.c) / 3 * b.v; vv0 += b.v; }
  const rb = rbk ? rbk.m : {}, tod = Object.keys(rb).map(Number).sort((x, y) => x - y).map(t => { const x = new Date(t * 1000); return [x.getUTCHours() * 60 + x.getUTCMinutes(), rb[t]]; }).filter(r => r[0] >= 570 && r[0] < 960);
  const anchorAt = mm => { let pv = pv0, vv = vv0; for (const [m2, b] of tod) { if (m2 > mm) break; pv += (b.h + b.l + b.c) / 3 * (b.v || 0); vv += b.v || 0; } return vv ? pv / vv : null; };
  const B = botBarsN(P, FLG_TF), done = B.filter((b, j) => j < B.length - 1 || b.last >= b.m + FLG_TF - 1), n = done.length, used = new Set(), H0 = huSeries(d);
  const pr15 = []; { let g = null; for (const b of prev.bars) { const k = b.mm - ((b.mm - 570) % FLG_TF); if (!g || g.m !== k) { g = { m: k, h: b.h, l: b.l }; pr15.push(g); } else { g.h = Math.max(g.h, b.h); g.l = Math.min(g.l, b.l); } } }
  for (let i = 2; i < n; i++) {
    const bm = done[i].m + FLG_TF; if (bm < 595 || bm > 905) continue;
    const rg = pr15.concat(done.slice(0, i)).slice(-20).map(b => b.h - b.l).sort((x, y) => x - y), q = rg.length;
    const atr = q % 2 ? rg[(q - 1) / 2] : (rg[q / 2 - 1] + rg[q / 2]) / 2; if (!(atr > 0)) continue;
    if (list.some(g => bm - g.m < 60 && !(g.trim && g.trim.m <= bm))) continue;   // one open reload at a time
    for (let t = i - 2; t >= Math.max(0, i - 8); t--) {
      if (used.has(t)) continue;
      let hi = -Infinity; for (let j = t; j < i; j++) hi = Math.max(hi, done[j].h); if (done[t].h < hi) continue;
      const sa = Math.max(0, t - 6); if (t <= sa) continue;
      let s = sa; for (let j = sa; j < t; j++) if (done[j].l < done[s].l) s = j;
      const ph = done[t].h - done[s].l; if (ph < 2 * atr) continue;
      let fj = t + 1; for (let j = t + 1; j < i; j++) if (done[j].l < done[fj].l) fj = j;
      const depth = (done[t].h - done[fj].l) / ph; if (depth <= 0.2 || depth > 0.85) continue;
      let sx = 0, sy = 0, sxx = 0, sxy = 0, k2 = 0; for (let j = t; j < i; j++) { sx += j; sy += done[j].h; sxx += j * j; sxy += j * done[j].h; k2++; }
      const mS = k2 > 1 ? (k2 * sxy - sx * sy) / (k2 * sxx - sx * sx) : 0, kS = (sy - mS * sx) / k2;
      if (mS > -0.2 * atr) continue;
      if (!(done[i].c > mS * i + kS && done[i].c > done[i - 1].c)) continue;
      used.add(t);
      const av = anchorAt(done[fj].lowM); if (av == null || done[fj].l < av - 0.1 * atr) continue;
      const e = done[i].c, half = e + 0.5 * ph, ev = H0.ev[done[i].i1] || {};
      let node = null; for (const j of [ev.C, ev.K]) { if (j == null || j < 0) continue; const k = d.k[j]; if (k - e > 0.05 && (node == null || k < node)) node = k; }
      const useNode = node != null && node <= half, tgt = useNode ? node : half;
      let trim = null, fade = null;
      for (let j = i + 1; j < B.length && j <= i + 60 / FLG_TF; j++) if (B[j].h >= tgt) { let mm = B[j].m; for (let q2 = B[j].i0; q2 <= B[j].i1; q2++) if (d.P[q2] >= tgt - 0.02) { mm = huMin(d, q2); break; } trim = { m: mm }; break; }
      if (!trim && i + 60 / FLG_TF < done.length) fade = done[i + 60 / FLG_TF].m + FLG_TF;
      const vx = typeof huVixAt === "function" ? huVixAt(bm) : null, vp = vx ? huVixPlan(vx, huNetAt("SPY", bm)) : null;
      list.push({ sd: 1, i, t: botHm(done[t].m), m: bm, e, ph, depth, nb: i - 1 - t, tgt, node: useNode ? node : null, trim, fade, av,
        vix: vx ? `VIX ${vx.spot.toFixed(2)}${vp && vp.c === "g" ? ", crushing" : vp && vp.c === "r" ? ", rising" : ""}` : "",
        p0: done[s].l, p1: done[t].h, line: { t0: done[t].m, y0: mS * t + kS, slope: mS / FLG_TF, t1: done[i].m }, fl: done[fj].l, s: done[s].m });
      break;
    }
  }
  return v;
}
// ---- v6.81 ZONES + thirds ladder. Jardey 12-29 on v6.79: "we need to get the bottom tick on that flag and top tick trim it".
// No live mark caught the tick (ticks.py: misses ~1 range), and GEX nodes / 0DTE flow didn't pin the turns either (nodes.py).
// So the chart shades where tops and flag lows usually land and splits each into thirds (ladder.py, 3 yrs SPY 5-min):
//   pole: in an uptrend (5 > 12 EMA, over the VWAP from the 3-day low), price 3 ranges over the low since the last reset
//   TRIM zone: 12 EMA + 1.5 / 2.0 / 2.8 ranges while the pole runs; average third filled $0.34 under the real top (one mark $0.40)
//   flag: starts once price is a range off the pole high; RELOAD zone 38 / 50 / 62% of the pole (real lows: median 49%)
//   a new high ends the flag and starts the next pole from its low; under 75% of the pole the flag failed (stop)
// v6.96 BEAR ZONES (Jardey 12-29: "Ribbon tp should be inverse on bearish days"): the same rules run on the mirror image of the
// day (every price turned upside down), so a downtrend gets its own ribbon: TRIM ▼ (take profit on a short or puts) at the
// 12 EMA − 1.5 / 2.0 / 2.8 ranges while the drop runs, then a RELOAD ▲ zone at 38 / 50 / 62% of the drop on the bounce, out
// over 75%. A bar counts as bearish when the 5 EMA is under the 12 EMA and price is under the VWAP anchored at the 3-day HIGH,
// the mirror of the bull rule; each side runs on its own, so a day can show both. 3 yrs of 5-min bars, mirrored (ladder.py):
// SPY 2.1 drops a day, covering in thirds averaged $0.45 over the real low (one mark $0.35); QQQ $0.61 ($0.45).
const ZN = { key: "", v: null }, ZN_TM = [1.5, 2.0, 2.8], ZN_RL = [0.38, 0.50, 0.62];
// v7.19 EMA RELOAD ZONE (Jardey 1-1: "the momentum short algo flushes and then pulls back to the 5-12 Ema"): inside a ribbon
// run, a flush ZE.s ranges past the 12 EMA arms it; the zone is then the live 5/12 EMA band (values from the bar before, so an
// order can rest there): thirds at ZE.tol ranges before the 5 EMA, halfway, the 12 EMA; out ZE.k ranges past the 12; target the
// flush extreme; it gives up ZE.wait bars after the last flush bar or when the 5 EMA crosses the 12. Replaces the 38/50/62% thirds
// (62% of those showed up late, the bar that drew them already through the thirds). 3 yrs x 8 tickers of 5-min bars
// (gexvex-research/ribbon-accuracy): 6.7 fills a day a ticker, new extreme before the out level 64%; one range either way 48%.
const ZE = { s: 1.5, tol: 0.25, k: 1.0, wait: 12 };
function botZones(P) {
  const d = P.d, rbk = RB[P.sym + S.day], prev = FLG_PREV[P.sym + "|" + S.day];
  const key = [P.sym, S.day, d.T.length, rbk ? Object.keys(rbk.m || {}).length : 0, prev ? prev.day : "-"].join("|");
  if (ZN.key === key && ZN.v.sym === P.sym) return ZN.v;
  const poles = [], flags = [], ez = [], v = { poles, flags, ez, sym: P.sym, why: "" }; ZN.key = key; ZN.v = v;
  // v7.03 (Jardey 12-31: "it only shows the ribbon zones on spy and QQQ when I tab through to Tesla Nvidia etc it doesn't
  // show them"): every ticker. The 3-year ladder test (phx-bot/flags/ladder.py) held on IWM NVDA AAPL TSLA MSFT SMH too:
  // about half the flags broke to a new high, reloads +0.08 to +0.25 pts on average, trims a similar share of the move.
  if (prev === undefined) { botPrevBars(P.sym, S.day); v.why = "loading the last 3 sessions"; return v; }
  if (!prev) { v.why = "needs the server for the last 3 sessions' bars"; return v; }
  const B = botBarsN(P, 5), done = B.filter((b, j) => j < B.length - 1 || b.last >= b.m + 4);
  const up = zRun(prev.days.map(g => g.bars), prev.bars, done);
  const mb = b => ({ ...b, h: -b.l, l: -b.h, c: -b.c, o: b.o != null ? -b.o : b.o, lowM: b.hiM != null ? b.hiM : b.lowM });   // the day upside down
  const dn = zRun(prev.days.map(g => g.bars.map(mb)), prev.bars.map(mb), done.map(mb));
  const ng = x => x == null ? x : -x;
  dn.poles.forEach(p => { p.lo = ng(p.lo); p.hi = ng(p.hi); p.top = ng(p.top); p.band.forEach(r => { r.lv = r.lv.map(ng); }); p.fills.forEach(f => { f.p = ng(f.p); }); });
  dn.flags.forEach(f => { f.top = ng(f.top); f.lv = f.lv.map(ng); f.stop = ng(f.stop); f.low = ng(f.low); f.fills.forEach(q => { q.p = ng(q.p); }); });
  dn.ez.forEach(z => { z.top = ng(z.top); z.stop = ng(z.stop); z.stop0 = ng(z.stop0); z.lv = z.lv && z.lv.map(ng); z.lv0 = z.lv0 && z.lv0.map(ng);
    z.band.forEach(r => { r.lv = r.lv.map(ng); }); z.fills.forEach(q => { q.p = ng(q.p); }); });
  up.poles.forEach(p => { p.sd = 1; }); up.flags.forEach(f => { f.sd = 1; }); dn.poles.forEach(p => { p.sd = -1; }); dn.flags.forEach(f => { f.sd = -1; });
  up.ez.forEach(z => { z.sd = 1; }); dn.ez.forEach(z => { z.sd = -1; });
  poles.push(...up.poles, ...dn.poles); flags.push(...up.flags, ...dn.flags); ez.push(...up.ez, ...dn.ez);
  return v;
}
// the v6.81 rules, written for an uptrend (botZones also runs them on the mirrored day for a downtrend)
function zRun(days, pbars, done) {
  const poles = [], flags = [];
  const all = days.flat(); let a0 = 0; all.forEach((b, j) => { if (b.l < all[a0].l) a0 = j; });
  let pv = 0, vv = 0; for (let j = a0; j < all.length; j++) { const b = all[j]; pv += (b.h + b.l + b.c) / 3 * b.v; vv += b.v; }
  const pb = []; { let g = null; for (const b of pbars) { const k = b.mm - ((b.mm - 570) % 5); if (!g || g.m !== k) { g = { m: k, h: b.h, l: b.l, c: b.c }; pb.push(g); } else { g.h = Math.max(g.h, b.h); g.l = Math.min(g.l, b.l); g.c = b.c; } } }
  let e5 = null, e12 = null; for (const b of pb) { e5 = e5 == null ? b.c : e5 + (b.c - e5) / 3; e12 = e12 == null ? b.c : e12 + (b.c - e12) * 2 / 13; }
  const rgs = pb.slice(-20).map(b => b.h - b.l), med = () => { const r = rgs.slice(-20).sort((x, y) => x - y), q = r.length; return q ? (q % 2 ? r[(q - 1) / 2] : (r[q / 2 - 1] + r[q / 2]) / 2) : 0; };
  let st = "seek", lo = Infinity, loM = 0, pole = null, flag = null, prevE5 = e5, prevE12 = e12, prevC = pb.length ? pb[pb.length - 1].c : null, prevAv = vv ? pv / vv : null, R = med();
  const ez = []; let arm = null, zopen = [], allow = true;
  for (const b of done) {
    const np0 = poles.length;
    if (st === "seek") {
      if (b.l < lo) { lo = b.l; loM = b.lowM; }
      if (prevE5 > prevE12 && prevC > prevAv && R > 0 && b.h - lo >= 3 * R) { st = "pole"; pole = { m0: loM, lo, band: [], fills: [], hi: b.h, hiM: b.m }; poles.push(pole); }
    }
    if (st === "pole") {
      const lv = ZN_TM.map(x => prevE12 + x * R); pole.band.push({ m: b.m, lv });
      lv.forEach((L, q) => { if (!pole.fills.some(f => f.q === q) && b.h >= L) pole.fills.push({ q, m: b.m, p: Math.max(L, b.o) }); });
      if (b.h >= pole.hi) { pole.hi = b.h; pole.hiM = b.m; }
      else if (pole.hi - b.l >= R) {   // the pole topped: the flag starts
        const leg = pole.hi - pole.lo; pole.top = pole.hi; pole.m1 = pole.hiM; pole.seen = b.m;
        flag = { m0: pole.hiM, top: pole.hi, leg, lv: ZN_RL.map(x => pole.hi - x * leg), stop: pole.hi - 0.75 * leg, fills: [], low: b.l, lowM: b.lowM, end: null }; flags.push(flag); st = "flag";
      }
    }
    if (st === "flag" && flag.m0 < b.m) {
      if (b.l < flag.low) { flag.low = b.l; flag.lowM = b.lowM; }
      flag.lv.forEach((L, q) => { if (!flag.fills.some(f => f.q === q) && b.l <= L) flag.fills.push({ q, m: b.m, p: Math.min(L, b.o) }); });
      if (b.h > flag.top) { flag.end = { m: b.m, broke: true }; st = "pole"; pole = { m0: flag.lowM, lo: flag.low, band: [], fills: [], hi: b.h, hiM: b.m }; poles.push(pole); flag = null; }
      else if (b.l < flag.stop) { flag.end = { m: b.m, broke: false }; st = "seek"; lo = b.l; loM = b.lowM; flag = null; }
    }
    let newArm = false;
    if (poles.length && prevE5 != null && prevE12 != null && R > 0) {   // v7.19 EMA reload zone
      if (poles.length > np0) { if (arm) arm.cut = b.m; arm = null; allow = true; }   // a new run: start over
      for (const z of [...zopen]) if (z.mE < b.m) {
        z.lv.forEach((L, q) => { if (!z.fills.some(f => f.q === q) && b.l <= L) z.fills.push({ q, m: b.m, p: Math.min(L, b.o) }); });
        if (b.h > z.top) { z.end = { m: b.m, won: true }; zopen.splice(zopen.indexOf(z), 1); }
        else if (b.l < z.stop) { z.end = { m: b.m, won: false }; zopen.splice(zopen.indexOf(z), 1); }
      }
      if (!allow && ez.length && b.h > ez[ez.length - 1].top) allow = true;
      let entered = false;
      if (arm && arm.m0 < b.m) {
        const edge = prevE5 + ZE.tol * R; arm.band.push({ m: b.m, lv: [edge, prevE12] });
        if (prevE5 <= prevE12) { arm.cut = b.m; arm = null; }
        else if (b.l <= edge) {
          const lv = [edge, (edge + prevE12) / 2, prevE12]; arm.mE = b.m; arm.lv = lv; arm.stop = prevE12 - ZE.k * R;
          lv.forEach((L, q) => { if (b.l <= L) arm.fills.push({ q, m: b.m, p: q === 0 ? Math.min(L, b.o) : L }); });
          if (b.l < arm.stop) arm.end = { m: b.m, won: false }; else zopen.push(arm);
          arm = null; allow = false; entered = true;
        } else {
          arm.top = Math.max(arm.top, b.h);
          if (b.h >= prevE12 + ZE.s * R) arm.last = b.m;
          if (b.m - arm.last >= 5 * ZE.wait) { arm.cut = b.m; arm = null; }
        }
      }
      if (!arm && allow && !entered && b.h >= prevE12 + ZE.s * R) {
        arm = { m0: b.m, last: b.m, top: b.h, band: [], lv: null, lv0: null, stop: null, stop0: null, mE: null, fills: [], end: null, cut: null };
        ez.push(arm); newArm = true;
      }
    }
    // indicators for the next bar
    const t5 = (b.h + b.l + b.c) / 3; let pv2 = pv, vv2 = vv; pv += t5 * (b.v || 0); vv += b.v || 0;
    prevE5 = e5 = e5 + (b.c - e5) / 3; prevE12 = e12 = e12 + (b.c - e12) * 2 / 13; prevC = b.c; prevAv = vv ? pv / vv : prevAv; rgs.push(b.h - b.l); R = med();
    if (newArm) { const edge = e5 + ZE.tol * R; arm.lv0 = [edge, (edge + e12) / 2, e12]; arm.stop0 = e12 - ZE.k * R; }   // what the note reads
  }
  return { poles, flags, ez };
}
// the chart: each flag's top line (red), RELOAD where it broke, TRIM where it reached the target; only what had happened by now
window.botFlagPaint = (P, c, m, i) => {   // v6.81 (Jardey picked mock-up 2): one soft ribbon per run, one thin box per pullback, numbered rings
  const d = P.d; if (!d || !DNA_TAB) return; const ph = m.width < 500, mt = huMin(d, i), ts = P.ch.timeScale(), Y = k => P.se.priceToCoordinate(k);
  const X = mm => { const j = botIdx(d, mm); if (j < 0) return null; const t = d.T[j] - (d.T[j] % (S.tf * 60)); return ts.timeToCoordinate(t); };
  const BB = {}; for (const b of botBarsN(P, 5)) BB[b.m] = b;
  botZoneDraw(c, botZones(P), mt, ph, X, Y, mm => { const b = BB[mm], x = X(mm); return b && x != null ? { k: mm, x, h: b.h, l: b.l } : null; });
};
// v7.02 the drawing on its own, so the GexVex 3.5 chart (gv35.js) draws the same zones on its 10-minute candles:
// X(minute) and Y(price) place the ribbon and the boxes; bar(minute) gives the candle a fill sits on ({ k, x, h, l });
// only = the 1 2 3 marks without the ribbon and boxes
window.botZoneDraw = (c, Z, mt, ph, X, Y, bar, only) => {
  const r = ph ? 5 : 6;
  const ring = (x, y, n, rgb) => { c.fillStyle = "#0b0f14"; c.strokeStyle = `rgb(${rgb})`; c.lineWidth = 1.3; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); c.stroke();
    c.fillStyle = `rgb(${rgb})`; c.font = `800 ${ph ? 7 : 8}px Roboto Mono, monospace`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(n), x, y + 0.5); };
  const YEL = "250,204,21", GRN = "74,222,128", RED = "248,113,113";
  c.save();
  if (!only) {   // v7.02 the 3.5 chart shows only the 1 2 3 marks (Jardey 12-31: "just the alerts is fine")
  for (const p of Z.poles) {   // the run: one ribbon from the first to the third trim level, following the 12 EMA, until the top
    const pts = p.band.filter(q => q.m <= mt && (p.seen == null || q.m <= p.seen)).map(q => [X(q.m), Y(q.lv[0]), Y(q.lv[2])]).filter(q => q.every(v => v != null));
    if (pts.length < 2) continue;
    c.fillStyle = `rgba(${YEL},0.13)`; c.beginPath(); pts.forEach(([x, , y2], j) => j ? c.lineTo(x, y2) : c.moveTo(x, y2)); for (let j = pts.length - 1; j >= 0; j--) c.lineTo(pts[j][0], pts[j][1]); c.closePath(); c.fill();
    c.strokeStyle = `rgba(${YEL},0.5)`; c.lineWidth = 1; c.beginPath(); pts.forEach(([x, y0], j) => j ? c.lineTo(x, y0) : c.moveTo(x, y0)); c.stroke();
  }
  for (const z of Z.ez) {   // v7.19 the reload zone: the live 5-12 EMA band from the flush, then fixed once a third fills (red on a bounce in a drop)
    if (z.m0 > mt) continue;
    const endM = Math.min(z.end ? z.end.m : z.cut != null ? z.cut : mt, mt), col = z.sd < 0 ? RED : GRN;
    const pts = z.band.filter(q => q.m <= endM && (z.mE == null || q.m <= z.mE)).map(q => [X(q.m), Y(q.lv[0]), Y(q.lv[1])]);
    if (z.mE != null && z.mE <= mt) { const xe = X(endM); pts.push([xe, Y(z.lv[0]), Y(z.lv[2])]); }
    const ok = pts.filter(q => q.every(v => v != null)); if (ok.length < 2) continue;
    c.fillStyle = `rgba(${col},0.12)`; c.beginPath(); ok.forEach(([x, y0], j) => j ? c.lineTo(x, y0) : c.moveTo(x, y0)); for (let j = ok.length - 1; j >= 0; j--) c.lineTo(ok[j][0], ok[j][2]); c.closePath(); c.fill();
    c.strokeStyle = `rgba(${col},0.5)`; c.lineWidth = 1; c.beginPath(); ok.forEach(([x, y0], j) => j ? c.lineTo(x, y0) : c.moveTo(x, y0)); c.stroke();
  }
  }
  // v6.99 (Jardey 12-30: "stack them a little further above or below the candle that they fire on", "the same size as
  // before"): each 1 2 3 sits just off the 5-min candle it filled on, above it when the fill was above price (a TRIM in a run
  // up, a RELOAD on a bounce in a drop), below it otherwise; fills on the same candle stack outward, 1 nearest the candle
  const stk = {}, mark = (q, up, rgb) => { const b = bar(q.m); if (!b) return;
    const k = `${b.k}|${up ? 1 : 0}`, n = stk[k] = (stk[k] || 0) + 1, y0 = Y(up ? b.h : b.l); if (y0 == null) return;
    ring(b.x, y0 + (up ? -1 : 1) * (r + 3 + (n - 1) * (2 * r + 1)), q.q + 1, rgb); };
  for (const p of Z.poles) for (const q of [...p.fills].sort((a, b) => a.q - b.q)) if (q.m <= mt) mark(q, p.sd >= 0, YEL);
  for (const z of Z.ez || []) for (const q of [...z.fills].sort((a, b) => a.q - b.q)) if (q.m <= mt) mark(q, z.sd < 0, z.sd < 0 ? RED : GRN);
  c.restore();
};
