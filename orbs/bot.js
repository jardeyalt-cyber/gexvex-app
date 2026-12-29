/* 📡 BOT (v6.74). Jardey 12-29: "Narrator on Phoenix DNA is a loser. I want to turn it into more of an analysis bot ...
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
const BOT_KINDS = [["all", "ALL"], ["king", "KING"], ["flow", "FLOW"], ["delta", "SPY Δ"], ["vix", "VIX"], ["unu", "UNUSUAL"], ["oi", "OI"]];
const BOT = { f: (() => { try { return localStorage.getItem("ph_botf") || "all"; } catch (e) { return "all"; } })(), small: false,
              dl: {}, dlAsk: {}, cache: {} };
const BOT_TAG = { king: ["K", "#facc15"], con: ["K", "#fb923c"], flow: ["F", "#67e8f9"], delta: ["Δ", "#4ade80"], vix: ["V", "#38bdf8"], unu: ["U", "#a78bfa"], oi: ["O", "#67e8f9"] };
const botEsc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const botHm = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
const botUsd = k => { const a = Math.abs(k); return (k < 0 ? "−" : "+") + (a >= 1000 ? `$${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}M` : `$${Math.round(a)}K`); };   // k in $K
const botDol = v => { const a = Math.abs(v) / 1e6; return (v < 0 ? "−" : "+") + (a >= 1000 ? `$${(a / 1000).toFixed(2)}B` : `$${a.toFixed(a >= 100 ? 0 : 1)}M`); };   // v in $
const botEtMin = iso => { const d = new Date(iso); if (isNaN(d)) return null;
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(d);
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
        add(m, "king", "high", `KING CONTESTED ${fmtK(Math.min(ok, nk))} ↔ ${fmtK(Math.max(ok, nk))}`, "", { con });
      } else {
        const r = row(i), pct = K >= 0 && r[e.K] ? Math.round(100 * Math.abs(r[K] || 0) / Math.abs(r[e.K])) : null;
        add(m, "king", "high", `KING MOVED ${fmtK(ok)} → ${fmtK(nk)}`,
          `The biggest node is now ${fmtK(nk)}${dnaTxt(nk)}, $${Math.abs(nk - px).toFixed(2)} ${nk > px ? "above price: it can pull price up" : "below price: it can pull price down"}.${pct != null && pct <= 100 ? ` Old King ${fmtK(ok)} is ${pct}% of it now.` : ""}`);
        con = null;
      }
      hist.push({ i, from: ok, to: nk }); K = e.K;
    }
    if (con && con.i1 == null && d.T[i] - d.T[con.last] >= 1800 && ev.slice(Math.max(0, i - 29), i + 1).every(x => x.K === K)) {
      con.i1 = i; add(m, "king", "high", `KING SETTLED AT ${fmtK(k(K))}`, `It held 30 min after ${con.flips.length} flips. ${k(K) > px ? `$${(k(K) - px).toFixed(2)} above price.` : `$${(px - k(K)).toFixed(2)} below price.`}`, { settle: 1 });
      con = null;
    }
  }
  // the old narrator's rolls, gamma flips and big strike flow, kept as small notes
  for (const x of huNarr(P)) {
    const h = x.head, m = huMin(d, x.i);
    if (/^(Ceiling|Floor)/.test(h)) add(m, "king", "small", h, x.body);
    else if (/^Gamma flipped/.test(h)) add(m, "king", "small", h, x.body);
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
          `${botUsd(v)} ${sg > 0 ? "bull" : "bear"} in 15 min, ${(Math.abs(v) / base).toFixed(1)}× ${sym}'s 15-min average today${top != null ? `. Most at ${fmtK(top)} (${botUsd(sg * tv)})` : ""}.`);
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
          `0DTE out-of-the-money delta is ${botDol(v)}, ${sg > 0 ? `up ${botDol(v - lo).slice(1)} from its ${botHm(loM)} low. Calls are leading.` : `down ${botDol(hi - v).slice(1)} from its ${botHm(hiM)} high. Puts are leading.`}`);
        sg0 = sg; turned = 0;
      } else if (!sg0 && j >= 1 && sg && Math.sign(pts[j - 1][1]) === sg) sg0 = sg;
      const sw = Math.max(hi - lo, 1);
      if (m >= 600 && turned <= 0 && v - lo >= Math.max(0.35 * sw, 5e7) && loM < m && v < 0) { turned = 1;
        add(m, "delta", "small", "SPY Δ FLOW TURNING UP", `${botDol(v - lo)} off its ${botHm(loM)} low, still below zero.`); }
      if (m >= 600 && turned >= 0 && hi - v >= Math.max(0.35 * sw, 5e7) && hiM < m && v > 0) { turned = -1;
        add(m, "delta", "small", "SPY Δ FLOW TURNING DOWN", `${botDol(v - hi)} off its ${botHm(hiM)} high, still above zero.`); }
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
        if (cand === "r") add(m, "vix", "high", `VIX RISING ${v.spot.toFixed(2)} · PROTECT LONGS`, `VIX is up on the 10m and 30m and over its open.`, { rec: "Oct–Dec test: SPY lower an hour later on 17 of 24 days like this." });
        else if (cand === "g") add(m, "vix", "small", `VIX CRUSH ${v.spot.toFixed(2)} ▼`, `VIX is falling on the 10m and 30m, on the crush side of its King ${fmtK(v.king)}${v.used != null ? `, ${Math.round(100 * v.used)}% of its ATR used` : ""}.`, { rec: "Alone this was a coin flip for SPY (higher next hour 19 of 36 days)." });
        else add(m, "vix", "small", `VIX: NO LEAN ${v.spot.toFixed(2)}`, p.h.replace(/^SPY: /, ""));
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
        `${botEsc(ct)}, ${botUsd(r.premium / 1000).slice(1)} ${r.type === "call" ? "calls" : "puts"} bought${r.ask_pct != null ? `, ${Math.round(r.ask_pct)}% at the ask` : ""}, ${r.size || "?"} contracts on ${r.open_interest ?? "?"} OI${kNow != null ? `. King is ${fmtK(kNow)}` : ""}.`, { usym: r.symbol });
    });
  }
  // OI built overnight near price, nearest expiry (today only; set at the open)
  const Z = live && L && L.zero40 && L.zero40.blocks ? L.zero40.blocks[sym] : null, ex0 = Z ? (Z.exps || [Z])[0] : null;
  if (ex0 && ex0.k && ex0.oi && ex0.poi && n) {
    const sp = d.P[0], rows = ex0.k.map((kk, j) => [kk, (ex0.oi[j] || 0) - (ex0.poi[j] || 0), ex0.poi[j] || 0]).filter(r => Math.abs(r[0] - sp) / sp <= 0.03 && r[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (rows.length) add(huMin(d, 0), "oi", "high", `OI BUILT OVERNIGHT · ${ex0.exp ? `${+ex0.exp.slice(5, 7)}/${+ex0.exp.slice(8, 10)}` : ""}`,
      rows.map(r => `${fmtK(r[0])} +${r[1] >= 1000 ? (r[1] / 1000).toFixed(1) + "K" : r[1]}${r[2] > 0 ? ` (+${Math.round(100 * r[1] / r[2])}%)` : " (new)"}`).join(" · ") + `. King at the open: ${fmtK(k(ev[0].K))}.`, { oi: rows });
  }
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

function botCard(x, i) {
  const tg = BOT_TAG[x.con ? "con" : x.kind] || ["•", "#94a3b8"], hi = x.tier === "high";
  let body = x.body;
  if (x.con) { const f = x.con.flips.filter(j => j <= i).length, open = x.con.i1 == null || x.con.i1 > i;
    body = `Flipped ${f} times since ${x.t}. ${open ? "King notes pause until one strike holds 30 min." : "Settled."}`; }
  const who = x.usym && x.usym !== x.sym ? `<b class="bt-y">${botEsc(x.usym)}</b>` : "";
  return `<div class="bt-c${hi ? "" : " sm"}"><div class="bt-h"><em>${x.t}</em><i class="bt-g" style="color:${tg[1]};border-color:${tg[1]}">${tg[0]}</i>${who}<b style="color:${hi ? tg[1] : "#cbd5e1"}">${x.head}</b></div>`
    + (body ? `<div class="bt-b">${body}</div>` : "") + (x.rec ? `<div class="bt-r">📊 ${x.rec}</div>` : "") + `</div>`;
}
function botHtml(P, i, bare) {
  const d = P.d; if (!d) return "";
  if (S.day) { botLoadDelta(S.day); if (typeof huLoadVix === "function") huLoadVix(S.day); }
  const mt = huMin(d, i), all = botEvents(P).out.filter(x => x.m <= mt), f = BOT.f;
  const pick = all.filter(x => f === "all" || x.kind === f), big = pick.filter(x => x.tier === "high"), sm = pick.filter(x => x.tier !== "high");
  const list = (BOT.small ? pick : big).slice().reverse();
  const now = `<div class="bt-now"><b>NOW · ${hm(d.T[i])}</b><span>${botNow(P, i) || "Waiting for data."}</span></div>`;
  const chips = `<div class="bt-f">${BOT_KINDS.map(([k, l]) => `<button class="${f === k ? "on" : ""}" onclick="botF('${k}')">${l}</button>`).join("")}</div>`;
  const body = list.length ? list.map(x => botCard(x, i)).join("") : `<div class="nr-none">${big.length || sm.length ? "Nothing big yet." : `No notes yet${S.rp ? " at this minute" : " today"}.`}</div>`;
  const more = sm.length ? `<button class="bt-sm" onclick="botSm()">${BOT.small ? "▾ Hide" : "▸ Show"} ${sm.length} small note${sm.length > 1 ? "s" : ""} (rolls, gamma, VIX calm)</button>` : "";
  const feed = `<div class="bt">${now}${chips}${body}${more}</div>`;
  if (bare) return feed;
  const last = big[big.length - 1] || all[all.length - 1];
  if (!HUNT.nr) return `<button class="nr-off" onclick="nrToggle()">📡 BOT · ${last ? `${last.t} ${last.head}` : "no notes yet"} · show ▾</button>`;
  return `<div class="nr"><div class="nr-h"><b>📡 BOT</b><i>${big.length} key note${big.length === 1 ? "" : "s"}${S.rp ? " so far" : " today"}</i><button onclick="nrToggle()" aria-label="Hide the bot feed">▴</button></div>${feed}</div>`;
}
function botFold(P, i) { const all = botEvents(P).out.filter(x => x.m <= huMin(P.d, i)), big = all.filter(x => x.tier === "high"), x = big[big.length - 1] || all[all.length - 1]; return x ? `${x.t} ${x.head}` : "no notes yet"; }
window.botF = k => { BOT.f = k; try { localStorage.setItem("ph_botf", k); } catch (e) {} PANES.forEach(P => P.d && huntCard(P)); };
window.botSm = () => { BOT.small = !BOT.small; PANES.forEach(P => P.d && huntCard(P)); };

// ---- the clean chart: heat rail of flow at each strike (v6.76) and overnight OI. v6.75 (Jardey 12-29: "These dotted lines are driving me nuts
// I don't need to track the king node I can do that by looking at the chart"): no King path, contested band or note pins ----
window.botPaint = (P, c, m, i) => {
  const d = P.d, Y = k => P.se.priceToCoordinate(k), B = botEvents(P), mt = huMin(d, i);
  c.save();
  // v6.76 heat rail (Jardey 12-29 picked "Strike heat rail"): today's net flow at each strike as a bar ending left of the
  // node tags, and a yellow ring + BUILDING ×n on a strike whose last 15 min ran 2.5× or more of its own 15-min pace
  const F = HUNT.fon ? HUNT.flow[P.sym + "|" + S.day] : null, ph = m.width < 500;
  // end the rail left of the node ladder (same width rule as orbs.js: in the combo it fills the space right of the last candle)
  let xr = m.width - 98;
  try { const V = S.view, ts = P.ch.timeScale(), xl = P.bars.length ? ts.timeToCoordinate(P.bars[P.bars.length - 1].time) : null,
    W = (V === "combo" || V === "orbs") && xl != null ? Math.max(26, Math.min(m.width * 0.16, m.width - 12 - xl)) : m.width * 0.2;
    xr = Math.min(xr, m.width - 4 - W - 22); } catch (e) {}
  if (F) {
    const fl = P.sym === "SPY" || P.sym === "QQQ" ? 250 : 100, rows = [];
    for (const kk of Object.keys(F.by)) {
      let tot = 0, last = 0, past = 0; const bk = {};
      for (const [mm, x, y] of F.by[kk]) { if (mm > mt) break; const v = x - y; tot += v;
        if (mm > mt - 15) last += v; else { const q = Math.floor((mm - 570) / 15); bk[q] = (bk[q] || 0) + v; } }
      const nq = Math.max(1, Math.floor((mt - 15 - 570) / 15)); for (const q in bk) past += Math.abs(bk[q]);
      const pace = past / nq, x = mt >= 615 && Math.abs(last) >= fl && pace > 0 && Math.abs(last) >= 2.5 * pace ? Math.abs(last) / pace : 0;
      rows.push({ k: +kk, tot, last, x: x && (Math.sign(last) === Math.sign(tot) || Math.abs(last) > Math.abs(tot)) ? x : 0 });
    }
    const vis = rows.filter(r => { const y = Y(r.k); return y != null && y > 4 && y < m.height - 4; });
    const show = vis.filter(r => Math.abs(r.tot) >= 50).sort((a, b) => Math.abs(b.tot) - Math.abs(a.tot)).slice(0, 12);
    const hot = vis.filter(r => r.x).sort((a, b) => b.x - a.x).slice(0, 2);
    for (const h of hot) if (!show.includes(h)) show.push(h);
    const mx = Math.max(1, ...show.map(r => Math.abs(r.tot))), L = Math.min(96, m.width * 0.2), labN = ph ? 3 : 5;
    const byAbs = show.slice().sort((a, b) => Math.abs(b.tot) - Math.abs(a.tot));
    c.textBaseline = "middle"; c.textAlign = "right";
    for (const r of show) { const y = Y(r.k), w = 4 + Math.abs(r.tot) / mx * L, col = r.tot >= 0 ? "74,222,128" : "248,113,113";
      c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(xr - w - 1, y - 6, w + 2, 12);
      c.fillStyle = `rgba(${col},.85)`; c.beginPath(); c.roundRect ? c.roundRect(xr - w, y - 4.5, w, 9, 2) : c.rect(xr - w, y - 4.5, w, 9); c.fill();
      if (byAbs.indexOf(r) < labN || hot.includes(r)) { const t = botUsd(r.tot); c.font = `700 ${ph ? 8.5 : 9.5}px Roboto Mono, monospace`;
        const tw = c.measureText(t).width; c.fillStyle = "rgba(0,0,0,.75)"; c.fillRect(xr - w - 6 - tw, y - 6, tw + 4, 12); c.fillStyle = `rgb(${col})`; c.fillText(t, xr - w - 4, y); } }
    for (const r of hot) { const y = Y(r.k), up = r.last > 0, t = `BUILDING ×${r.x.toFixed(1)} ${up ? "▲" : "▼"}`;
      c.strokeStyle = "#facc15"; c.lineWidth = 2; c.beginPath(); c.arc(xr + 6, y, 9, 0, 2 * Math.PI); c.stroke();
      c.globalAlpha = .45; c.lineWidth = 1; c.beginPath(); c.arc(xr + 6, y, 14, 0, 2 * Math.PI); c.stroke(); c.globalAlpha = 1;
      c.font = `800 ${ph ? 8.5 : 9.5}px Roboto Mono, monospace`; const tw = c.measureText(t).width + 10, lw = c.measureText(botUsd(r.tot)).width, bx = xr - tw - (4 + Math.abs(r.tot) / mx * L) - lw - 12, by = y - 7.5;
      c.fillStyle = "#000"; c.strokeStyle = "#facc15"; c.beginPath(); c.roundRect ? c.roundRect(Math.max(4, bx), by, tw, 15, 4) : c.rect(Math.max(4, bx), by, tw, 15); c.fill(); c.stroke();
      c.fillStyle = "#facc15"; c.textAlign = "left"; c.fillText(t, Math.max(4, bx) + 5, by + 7.5); c.textAlign = "right"; }
  }
  // OI built overnight (today only)
  const oi = (B.out.find(x => x.kind === "oi") || {}).oi;
  if (oi) { c.font = "800 9px Roboto Mono, monospace"; c.textAlign = "right"; c.textBaseline = "bottom"; c.fillStyle = "#67e8f9";
    for (const [kk, dv] of oi) { const y = Y(kk); if (y == null) continue; c.fillText(`OI +${dv >= 1000 ? (dv / 1000).toFixed(1) + "K" : dv}`, xr - 30, y - 6); } }
  c.restore();
};
