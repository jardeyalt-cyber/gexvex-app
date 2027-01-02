// v6.82 📐 GEXVEX 3.5 pane (Jardey 12-29: "another window that we are adding to Phoenix DNA is the gex vex 3.5 indicator. Do your
// best to recreate exactly how the indicator looks and works on trading view"). His TradingView "GexVex Ripster v3.5 [Test]" on a
// 10-minute extended-hours chart, drawn the way his TradingView draws it: light theme, TradingView candles, the 1H 34/50 cloud,
// pre-market high / low lines, the 1h / 4h / daily / 4h fixed Darvas boxes, BUY / SELL, 1H, BOX, Trend out and Fade labels with
// their target lines, the DTR vs ATR badge top right and the 10m / 30m 5-12 scanner table bottom right. The logic is
// gv35eng.js (checked play for play against the bot's gv35.py on 2024-26). Prices: Massive bars from the app's server
// (/api/phoenix/bars, a day at a time, 15 min late) + daily bars (/api/bars tf=1d); the last 15 minutes come from the map's
// price and the 5-second option-quote ticks, like the chart above. Past days are kept on this device as 10-minute bars.
// Follows the PHX DNA ticker, day and REPLAY minute. ⚙ in its legend = the indicator's settings (saved on this device).
"use strict";
const GVH = 20;                          // trading days of history before the day shown (1H EMA 50, 4h boxes need them)
const GV_SYMS = ["SPY", "QQQ", "VIX", "NVDA", "AAPL", "SPX", "WTI"];   // his preset list, in his order
// v7.04 (Jardey 12-31: "theres no way to change time intervals. put 1/3/5/10/15/30/1h/1d in an easy to access location"):
// a chip row under the chart picks the candles. The indicator's plays, boxes, 1H cloud, pre-market lines and scanner stay the
// 10-minute system the bot alerts on (placed on the picked candles by time); the 5/12 and 34/50 EMA clouds and the ribbon
// zone 1 2 3 marks follow the picked candles. 1D shows daily candles and their EMA clouds only (the plays are intraday).
// [minutes, chip, legend, past sessions of 1-minute bars to load (0 = built from the 10m history / the daily bars)]
const GV_TFS = [[1, "1m", "1", 2], [3, "3m", "3", 3], [5, "5m", "5", 4], [10, "10m", "10", 0], [15, "15m", "15", 6], [30, "30m", "30", 0], [60, "1h", "1h", 0], [1440, "1D", "1D", 0]];
const gvTfOf = v => GV_TFS.find(x => x[0] === v) || GV_TFS[3];
const GV_TH = {
  light: { bg: "#ffffff", txt: "#131722", grid: "#f0f3fa", border: "#e0e3eb", cross: "#9598a1", up: "#089981", dn: "#f23645", leg: "#131722", sub: "#787b86", sheet: "#ffffff" },
  dark: { bg: "#131722", txt: "#d1d4dc", grid: "#1e222d", border: "#2a2e39", cross: "#758696", up: "#089981", dn: "#f23645", leg: "#d1d4dc", sub: "#787b86", sheet: "#1e222d" },
};
const GVS = { P: null, ch: null, se: null, ln: {}, out: null, B: [], key: "", runKey: "", busy: 0, msg: "", fit: "", min: {}, daily: {}, scanAt: {}, rows: {}, hover: null, setOpen: false,
  cfg: (() => { let s = {}; try { s = JSON.parse(localStorage.getItem("gv35_cfg") || "{}") || {}; } catch (e) {} return { ...GV35.GV_DEF, theme: "light", ema: 1, zones: 1, ...s }; })(),
  tf: (() => { try { return gvTfOf(+localStorage.getItem("gv35_tf") || 10)[0]; } catch (e) { return 10; } })(), DB: [], M: null, fineTry: {} };
const gvTh = () => GV_TH[GVS.cfg.theme === "dark" ? "dark" : "light"];
const gvDT = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 1000;   // chart seconds of a day's midnight (ET read as UTC)
const gvIso = ct => new Date(ct * 1000).toISOString().slice(0, 10);
const gvHm = m => `${(Math.floor(m / 60) % 12) || 12}:${String(m % 60).padStart(2, "0")}`;
const gvIdx = s => ["VIX", "SPX", "NDX", "RUT", "XSP"].includes(s);

// ---------------------------------------------------------------- data
// past days on this device: gv35|SYM|DAY -> [[m, o, h, l, c], ...] 10-minute bars 4:00 AM-8:00 PM
const gvLs = (sym, d) => { try { const v = localStorage.getItem(`gv35|${sym}|${d}`); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
function gvLsPut(sym, d, a) { try { localStorage.setItem(`gv35|${sym}|${d}`, JSON.stringify(a)); } catch (e) { gvPrune(true); } }
function gvPrune(hard) {
  try { const cut = gvIso(chartT(Date.now() / 1000) - (hard ? 30 : 50) * 86400);
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith("gv35|") && k.split("|")[2] < cut) localStorage.removeItem(k); } } catch (e) {}
}
const gv10 = bars => {   // 1-minute bars [{t chart s, o, h, l, c}] -> 10-minute [[m, o, h, l, c]]
  const g = new Map();
  for (const b of bars) { const m = Math.floor((b.t % 86400) / 60), s = m - m % 10; if (s < 240 || s >= 1200) continue;
    const x = g.get(s); if (!x) g.set(s, [s, b.o, b.h, b.l, b.c]); else { x[2] = Math.max(x[2], b.h); x[3] = Math.min(x[3], b.l); x[4] = b.c; } }
  return [...g.values()].sort((a, b) => a[0] - b[0]);
};
// one session's 1-minute bars from the server (memory, 60 s for today); a finished day is also kept on the device as 10m bars
async function gvMin(sym, d) {
  const k = sym + "|" + d, hit = GVS.min[k], today = d >= todayET();
  if (hit && (!today || Date.now() - hit.at < 60000)) return hit.bars;
  if (hit && hit.p) return hit.p;
  const p = (async () => {
    const r = await fetchT(api("/api/phoenix/bars", `&sym=${encodeURIComponent(sym)}&date=${d}`), { cache: "no-store" }, 20000);
    if (!r.ok) throw new Error(r.status === 401 ? "the server refused the key" : `server error ${r.status}`);
    const j = await r.json(), bars = (j.bars || []).map(b => ({ t: chartT(b.t), o: +b.o, h: +b.h, l: +b.l, c: +b.c })).sort((a, b) => a.t - b.t);
    GVS.min[k] = { at: Date.now(), bars };
    if (!today && bars.length) gvLsPut(sym, d, gv10(bars));
    return bars;
  })();
  GVS.min[k] = { ...(hit || {}), p };
  try { return await p; } catch (e) { if (hit && hit.bars) { GVS.min[k] = hit; return hit.bars; } delete GVS.min[k]; throw e; }
}
async function gvDay10(sym, d) { const c = gvLs(sym, d); if (c) return c; return gv10(await gvMin(sym, d)); }
// daily bars (regular hours) for the ATR, the daily box and the list of sessions; an index has none: built from the days loaded
async function gvDaily(sym) {
  const hit = GVS.daily[sym]; if (hit && Date.now() - hit.at < 900000) return hit.D;
  let D = null;
  if (!gvIdx(sym)) try {
    const r = await fetchT(api("/api/bars", `&symbol=${encodeURIComponent(sym)}&tf=1d`), { cache: "no-store" }, 20000);
    if (r.ok) { const j = await r.json(); D = (j.bars || []).map(b => ({ d: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(b.t * 1000)), o: +b.o, h: +b.h, l: +b.l, c: +b.c })); }
  } catch (e) {}
  GVS.daily[sym] = { at: Date.now(), D };
  return D;
}
function gvWeekdays(day, n) { const out = []; let t = gvDT(day); while (out.length < n) { t -= 86400; const w = new Date(t * 1000).getUTCDay(); if (w && w < 6) out.unshift(gvIso(t)); } return out; }
async function gvPool(items, f, n = 4) { const out = new Array(items.length); let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (k < items.length) { const j = k++; try { out[j] = await f(items[j], j); } catch (e) { out[j] = e; } } })); return out; }

// the chart's cut: the replay minute, now on a live day, or the whole of a past day
function gvCut(P) {
  if (!P.d || !P.d.T || !P.d.T.length) return { cut: Infinity, live: false };
  const live = !S.rp && isLive(P.sym, S.day) && S.day === todayET();
  if (S.rp) return { cut: P.d.T[huIdx(P)], live: false };
  if (live) return { cut: chartT(Date.now() / 1000) - (chartT(Date.now() / 1000) % 60), live: true };
  return { cut: Infinity, live: false };
}
// the shown day's 1-minute bars up to the cut, the map's price (and the live ticks) past the last real minute
function gvToday(P, bars, cut, live) {
  const out = bars.filter(b => b.t <= cut);
  const lastT = out.length ? out[out.length - 1].t : -1, d = P.d;
  if (d && d.T && P.sym === GVS.sym) {
    const tk = live && P.tkKey === P.sym + S.day ? P.tk || [] : [];
    let ti = 0;
    for (let i = 0; i < d.T.length; i++) {
      const t = d.T[i] - (d.T[i] % 60); if (t <= lastT || t > cut) continue;
      let o = d.P[i], h = o, l = o, c = o;
      while (ti < tk.length && tk[ti].t < t) ti++;
      while (ti < tk.length && tk[ti].t < t + 60) { const p = tk[ti++].p; h = Math.max(h, p); l = Math.min(l, p); c = p; }
      out.push({ t, o, h, l, c });
    }
    for (; ti < tk.length; ti++) { const x = tk[ti], t = x.t - (x.t % 60), y = out[out.length - 1]; if (t <= cut) continue;
      if (y && y.t === t) { y.h = Math.max(y.h, x.p); y.l = Math.min(y.l, x.p); y.c = x.p; } else out.push({ t, o: x.p, h: x.p, l: x.p, c: x.p }); }
  }
  return out;
}
// everything the engine reads for one ticker and day
async function gvLoad(P) {
  const sym = P.sym, day = S.day, D0 = await gvDaily(sym);
  let dates = D0 && D0.length ? D0.map(x => x.d).filter(d => d < day).slice(-GVH) : gvWeekdays(day, GVH);
  const done = { n: 0 };
  const hist = await gvPool(dates, async d => { const a = await gvDay10(sym, d); done.n++; if (done.n % 4 === 0) gvMsg(`Loading ${sym} history · ${done.n} of ${dates.length} days…`); return a; });
  const bad = hist.filter(x => x instanceof Error);
  if (bad.length === hist.length && hist.length) throw bad[0];
  const now = await gvMin(sym, day);
  return { sym, day, D0, dates, hist: hist.map(x => x instanceof Error ? [] : x), now };
}
// the scanner table's other tickers: 4 sessions each, cut at the same minute
async function gvScanRows(P, cut) {
  const day = S.day, key = day + "|" + (cut === Infinity ? "end" : Math.floor(cut / 600));
  if (GVS.scanKey === key && GVS.rows.at && Date.now() - GVS.rows.at < 120000) return;
  GVS.scanKey = key;
  const ds = gvWeekdays(day, 4).slice(-3).concat([day]);
  const rows = {};
  await gvPool(GV_SYMS, async s => {
    if (s === "WTI") { rows[s] = null; return; }   // crude oil: no feed on this server (the WTI stock ticker is a different thing)
    if (s === GVS.sym && GVS.B.length) { rows[s] = GV35.scan(GVS.B.slice(0, (GVS.out?.closed ?? GVS.B.length - 1) + 1)); return; }
    try {
      const B = [];
      for (const d of ds) { const a = d === day ? gv10((await gvMin(s, d)).filter(b => b.t <= cut)) : await gvDay10(s, d); for (const x of a) B.push({ d, m: x[0], o: x[1], h: x[2], l: x[3], c: x[4] }); }
      rows[s] = B.length ? GV35.scan(B) : null;
    } catch (e) { rows[s] = null; }
  }, 3);
  GVS.rows = { at: Date.now(), r: rows };
  gvTable();
}

// ---------------------------------------------------------------- the pane
function gvEl() { const P = GVS.P; return P && P.el.querySelector(".gvw"); }
function gvMsg(t) { GVS.msg = t; const el = gvEl()?.querySelector(".gv-msg"); if (el) { el.textContent = t; el.hidden = !t; } }
function gvMake(P) {
  const w = P.el.querySelector(".gvw"); if (!w) return;
  if (GVS.ch && GVS.wrap === w) { GVS.P = P; return; }
  // v6.83 (Jardey 12-29: "when I switch tickers the gex Vex 3.5 goes blank"): a new ticker rebuilds the PHX DNA pane, so the
  // window's chart was left in the old, removed page part. Now it is built again in the new one.
  if (GVS.ch) { try { GVS.ch.remove(); } catch (e) {} GVS.ch = null; GVS.fit = ""; GVS.hover = null; GVS.vDrag = undefined; }
  GVS.P = P; GVS.wrap = w;
  w.innerHTML = `<div class="gv"><div class="gv-ch"></div><div class="gv-lg"></div><div class="gv-dtr" hidden></div><div class="gv-tb" hidden></div>`
    + `<div class="gv-msg" hidden></div><div class="gv-set" hidden></div></div><div class="gv-tf" role="group" aria-label="Candle interval"></div>`;
  gvTfBar();
  const th = gvTh(), box = w.querySelector(".gv-ch");
  const ch = LightweightCharts.createChart(box, {
    autoSize: true, layout: { background: { color: th.bg }, textColor: th.txt, fontFamily: "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif", fontSize: 11 },
    grid: { vertLines: { color: th.grid }, horzLines: { color: th.grid } }, rightPriceScale: { borderColor: th.border, scaleMargins: { top: 0.12, bottom: 0.06 } },
    timeScale: { borderColor: th.border, timeVisible: true, secondsVisible: false, rightOffset: 6, barSpacing: 6, minBarSpacing: 1.5 },
    crosshair: { mode: 0, vertLine: { color: th.cross, style: 2, labelBackgroundColor: "#131722" }, horzLine: { color: th.cross, style: 2, labelBackgroundColor: "#131722" } },
    localization: { priceFormatter: p => p.toFixed(2) }, handleScroll: true, handleScale: true });
  const se = ch.addCandlestickSeries({ upColor: th.up, downColor: th.dn, wickUpColor: th.up, wickDownColor: th.dn, borderVisible: false });
  const ln = (color, w = 1, step = false) => ch.addLineSeries({ color, lineWidth: w, lineType: step ? 1 : 0, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
  GVS.ln = { e34: ln("#00BCD4", 1, true), e50: ln("#2962FF", 1, true) };
  const prim = { req: null, attached(p) { this.req = p.requestUpdate; }, detached() { this.req = null; }, updateAllViews() {},
    // pre-market high / low: TradingView's last-value tags on the price scale while the regular session shows them
    priceAxisViews() { const o = GVS.out, B = GVS.B; if (!o || !B.length || !GVS.cfg.pm || (GVS.M && GVS.M.day)) return []; const p = o.pmL[B.length - 1]; if (!p) return [];
      return [[p[0], "#26c6da"], [p[1], "#ffa726"]].map(([v, col]) => ({ coordinate: () => GVS.se.priceToCoordinate(v) ?? -100, text: () => v.toFixed(2), textColor: () => "#fff", backColor: () => col, visible: () => true, tickVisible: () => true })); },
    paneViews() { return [{ zOrder: () => "bottom", renderer: () => ({ draw: t => t.useMediaCoordinateSpace(({ context: c, mediaSize: m }) => gvPaint(c, m, 0)) }) },
      { zOrder: () => "top", renderer: () => ({ draw: t => t.useMediaCoordinateSpace(({ context: c, mediaSize: m }) => gvPaint(c, m, 1)) }) }]; } };
  se.attachPrimitive(prim);
  Object.assign(GVS, { ch, se, prim });
  ch.subscribeCrosshairMove(p => { const i = p && p.logical != null && p.point ? Math.round(p.logical) : null; if (i !== GVS.hover) { GVS.hover = i; gvLegend(); } });
  ch.timeScale().subscribeVisibleLogicalRangeChange(() => gvPlace());
  // like the chart above: a finger on the candles scrolls the page, the price scale still stretches
  const vDrag = v => { if (GVS.vDrag !== v) { GVS.vDrag = v; ch.applyOptions({ handleScroll: { vertTouchDrag: v } }); } };
  box.addEventListener("touchstart", e => { const t = e.touches[0], r = box.getBoundingClientRect(), pw = ch.priceScale("right").width();
    if (e.touches.length === 1 && t && !(pw > 0 && t.clientX >= r.right - pw)) vDrag(false); }, { capture: true, passive: true });
  const lift = e => { if (!e.touches.length) vDrag(true); };
  box.addEventListener("touchend", lift, { capture: true, passive: true }); box.addEventListener("touchcancel", lift, { capture: true, passive: true });
  gvTheme();
}
function gvTheme() {
  const th = gvTh(), w = gvEl(); if (!GVS.ch || !w) return;
  w.querySelector(".gv").classList.toggle("dk", GVS.cfg.theme === "dark"); w.querySelector(".gv-tf")?.classList.toggle("dk", GVS.cfg.theme === "dark");
  GVS.ch.applyOptions({ layout: { background: { color: th.bg }, textColor: th.txt }, grid: { vertLines: { color: th.grid }, horzLines: { color: th.grid } },
    rightPriceScale: { borderColor: th.border }, timeScale: { borderColor: th.border } });
}

// ---------------------------------------------------------------- update: load, run, draw
window.gvTick = P => {
  if (!P || !DNA_TAB || !P.d || !P.d.T || !P.d.T.length) return;
  if (typeof dpShown === "function" && !dpShown("gv35")) return;   // folded or switched off: nothing to do
  gvMake(P); if (!GVS.ch) return;
  if (!SRV()) { gvMsg("The 📐 TRADINGVIEW window reads price history from your server. Add it in Settings › LIVE SERVER."); return; }
  const key = P.sym + "|" + S.day;
  if (GVS.key !== key) { GVS.key = key; GVS.sym = P.sym; GVS.data = null; GVS.out = null; GVS.B = []; GVS.DB = []; GVS.M = null; GVS.runKey = ""; GVS.rows = {}; gvDraw(); gvMsg(`Loading ${P.sym} 10-minute bars…`); }
  const { cut, live } = gvCut(P);
  const stale = !GVS.data || (live && Date.now() - (GVS.data.at || 0) > 60000);
  if (stale && GVS.busy !== key) {   // v6.83 a load still running for the ticker before doesn't hold up this one
    GVS.busy = key;
    gvLoad(P).then(x => { if (GVS.key !== key) return; GVS.data = { ...x, at: Date.now() }; gvMsg(""); }, e => { if (GVS.key === key) gvMsg(`Couldn't load ${P.sym}'s bars: ${e && e.message || e}.`); })
      .finally(() => { if (GVS.busy === key) GVS.busy = 0; if (GVS.key === key && GVS.data) { GVS.runKey = ""; gvRun(GVS.P || P); } });
  }
  if (GVS.data) gvRun(P);
};
function gvRun(P) {
  const x = GVS.data; if (!x) return;
  const { cut, live } = gvCut(P), cutKey = cut === Infinity ? "end" : cut;
  const tk = live && P.tk && P.tk.length ? P.tk[P.tk.length - 1].t + ":" + P.tk[P.tk.length - 1].p : "";
  const rk = [GVS.key, cutKey, x.at, tk, JSON.stringify(GVS.cfg), GVS.tf].join("|");
  if (rk === GVS.runKey) return; GVS.runKey = rk;
  const B = [];
  x.dates.forEach((d, j) => { const t0 = gvDT(d); for (const a of x.hist[j] || []) B.push({ t: t0 + a[0] * 60, d, m: a[0], o: a[1], h: a[2], l: a[3], c: a[4] }); });
  const t0 = gvDT(x.day);
  for (const a of gv10(gvToday(P, x.now || [], cut, live))) B.push({ t: t0 + a[0] * 60, d: x.day, m: a[0], o: a[1], h: a[2], l: a[3], c: a[4] });
  if (!B.length) { gvMsg(`No ${P.sym} bars for ${x.day}.`); return; }
  // a 10-minute bar is read once it has closed (TradingView reads plays on closed bars)
  const end = cut === Infinity ? Infinity : cut + 60;
  let closed = B.length - 1; while (closed >= 0 && B[closed].t + 600 > end) closed--;
  const D = (x.D0 || []).filter(r => r.d < x.day);
  const out = GV35.run(B, D, GVS.cfg, closed); out.closed = closed;
  // v7.04 the picked candles (GVS.DB; the 10-minute bars themselves on 10m) and where each 10-minute bar sits on them (GVS.M)
  const DB = gvBars(P, x, B, cut, live);
  // v7.01 (Jardey 12-30: "Missing the 5-12 and 34-50 Ema"): the EMA clouds, from every candle loaded (on 10m 20 sessions,
  // 4:00 AM-8:00 PM), so they are settled by the day shown; v7.04 on the picked candles
  const em = n => { const k = 2 / (n + 1); let e = null; return DB.map(b => (e = e == null ? b.c : e + (b.c - e) * k)); };
  out.ema = { e5: em(5), e12: em(12), e34: em(34), e50: em(50) };
  GVS.B = B; GVS.out = out; GVS.DB = DB; GVS.M = gvMap(B, DB);
  gvDraw();
  gvScanRows(P, cut);
}
// v7.04 tf-minute candles of 4:00 AM-8:00 PM from shorter ones [{t, d, m, o, h, l, c}], buckets counted from midnight like
// TradingView's (4:00 AM starts a bucket on every interval offered)
function gvAgg(bars, tf) {
  const out = []; let key = null, cur = null;
  for (const b of bars) { if (b.m < 240 || b.m >= 1200) continue; const s = b.m - (b.m % tf), k = b.d + "|" + s;
    if (k !== key) { key = k; cur = { t: gvDT(b.d) + s * 60, d: b.d, m: s, o: b.o, h: b.h, l: b.l, c: b.c }; out.push(cur); }
    else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; } }
  return out;
}
// the candles of the picked interval, up to the same cut as the 10-minute bars
function gvBars(P, x, B, cut, live) {
  const tf = GVS.tf, T = gvTfOf(tf);
  if (tf === 10) return B;
  if (tf === 1440) {   // daily (regular hours): the server's daily bars before the day shown, then the days the list lacks from the 10m bars
    const D = (x.D0 || []).filter(r => r.d < x.day).map(r => ({ t: gvDT(r.d), d: r.d, m: 0, o: r.o, h: r.h, l: r.l, c: r.c })), rth = {};
    for (const b of B) if (b.m >= 570 && b.m < 960 && (!D.length || b.d > D[D.length - 1].d)) { const y = rth[b.d];
      if (!y) rth[b.d] = { t: gvDT(b.d), d: b.d, m: 0, o: b.o, h: b.h, l: b.l, c: b.c }; else { y.h = Math.max(y.h, b.h); y.l = Math.min(y.l, b.l); y.c = b.c; } }
    return D.concat(Object.keys(rth).sort().map(d => rth[d]));
  }
  if (!T[3]) return gvAgg(B, tf);   // 30m, 1h: exact from the 10-minute bars
  // 1m, 3m, 5m, 15m: from 1-minute bars of the last few sessions (fetched once, kept in memory) and the day shown
  const ds = x.dates.slice(-T[3]), one = [], mi = b => Math.floor((b.t % 86400) / 60);
  for (const d of ds) { const h = GVS.min[x.sym + "|" + d]; if (h && h.bars) for (const b of h.bars) one.push({ ...b, d, m: mi(b) }); }
  for (const b of gvToday(P, x.now || [], cut, live)) one.push({ ...b, d: x.day, m: mi(b) });
  const now = Date.now(), miss = ds.filter(d => { const k = x.sym + "|" + d; return !(GVS.min[k] || {}).bars && !(GVS.fineTry[k] > now - 60000); });
  if (miss.length) gvFine(x, miss);
  return gvAgg(one, tf);
}
function gvFine(x, ds) {
  const now = Date.now(); ds.forEach(d => GVS.fineTry[x.sym + "|" + d] = now);
  gvPool(ds, d => gvMin(x.sym, d), 3).finally(() => { if (GVS.data === x && GVS.P) { GVS.runKey = ""; gvRun(GVS.P); } });
}
// where each 10-minute bar sits on the picked candles: sp = its middle on their time line (boxes, lines, clouds), pt = the candle
// a play label goes on (shorter candles: the one its 10-minute bar closed on; longer: the one holding it), i10 = the 10-minute
// bar a candle's legend reads. null on 10m (the same bars)
function gvMap(B, DB) {
  if (DB === B) return null;
  const n = B.length, tf = GVS.tf, M = { pt: new Array(n + 1).fill(null), sp: new Array(n + 1).fill(null), i10: new Array(DB.length).fill(null), day: tf === 1440 };
  const last = (A, t) => { let lo = 0, hi = A.length - 1, r = -1; while (lo <= hi) { const md = (lo + hi) >> 1; if (A[md].t <= t) { r = md; lo = md + 1; } else hi = md - 1; } return r; };
  DB.forEach((b, j) => { const i = last(B, b.t + (M.day ? 86400 : tf * 60) - 600); M.i10[j] = i >= 0 ? i : null; });
  if (M.day || !DB.length) return M;
  const step = tf * 60, t0 = DB[0].t;
  const L = t => { const j = last(DB, t); return j < 0 ? null : j + Math.min(1, (t - DB[j].t) / step) - 0.5; };
  for (let i = 0; i <= n; i++) {
    const t = i < n ? B[i].t : B[n - 1].t + 600; if (t < t0) continue;
    M.sp[i] = L(t + 300);
    if (i < n) { const j = last(DB, tf < 10 ? t + 540 : t); M.pt[i] = j < 0 ? null : j; }
  }
  return M;
}
function gvDraw() {
  const B = GVS.DB, o = GVS.out, cfg = GVS.cfg, M = GVS.M, tf = GVS.tf; if (!GVS.ch) return;
  GVS.se.setData(B.map(b => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c })));
  // the 1H 34/50 step lines on the picked candles' own times (a line on other times would add gaps to the time scale)
  const ser = (f, on) => on && o && !(M && M.day) ? B.map((b, j) => { const i = M ? M.i10[j] : j, v = i == null ? null : f(i); return v == null ? { time: b.t } : { time: b.t, value: v }; }) : [];
  GVS.ln.e34.setData(ser(i => o.cloud[i] && o.cloud[i][0], cfg.cloud && cfg.ovr));
  GVS.ln.e50.setData(ser(i => o.cloud[i] && o.cloud[i][1], cfg.cloud && cfg.ovr));
  // first look at a ticker, day and interval: the day shown with the afternoon before it, like a 10-minute chart opened that
  // morning; v7.04 1m-5m the last 150 candles, 1D the last 60 days
  const fk = GVS.key + "|" + tf;
  if (B.length && GVS.fit !== fk) { GVS.fit = fk; const day = B[B.length - 1].d; let f = B.findIndex(b => b.d === day);
    f = tf === 1440 ? B.length - 60 : tf < 10 ? Math.min(f, B.length - 150) : f - Math.round(180 / tf); f = Math.max(0, f);
    GVS.ch.timeScale().setVisibleLogicalRange({ from: f, to: B.length + 5 }); }
  gvLegend(); gvBadge(); gvTable(); gvPlace();
  if (GVS.prim.req) GVS.prim.req();
}
// TradingView's top-left legend: ticker · 10 · O H L C and change, then "GexVex v3.5" with its plot values and ⚙
function gvLegend() {
  const w = gvEl(); if (!w) return; const el = w.querySelector(".gv-lg"), B = GVS.DB, o = GVS.out, M = GVS.M; if (!el) return;
  if (!B.length) { el.innerHTML = ""; return; }
  const i = GVS.hover != null && GVS.hover >= 0 && GVS.hover < B.length ? GVS.hover : B.length - 1, b = B[i], pc = i > 0 ? B[i - 1].c : b.o, ch = b.c - pc, th = gvTh();
  const col = b.c >= b.o ? th.up : th.dn, f = v => v == null ? "∅" : v.toFixed(2), i10 = M ? M.i10[i] : i, tl = gvTfOf(GVS.tf)[2];
  const ok = o && i10 != null && !(M && M.day), cl = ok ? o.cloud[i10] : null, pm = ok ? o.pmL[i10] : null;
  const chg = `${ch >= 0 ? "+" : ""}${ch.toFixed(2)} (${ch >= 0 ? "+" : ""}${(ch / pc * 100).toFixed(2)}%)`, narrow = (el.parentNode.clientWidth || 999) < 620;
  el.innerHTML = (narrow   // TradingView's phone legend: the name, then the price and the change
    ? `<div class="gv-l1"><b>${dpEsc(GVS.sym || "")} · ${tl}</b></div><div class="gv-l1" style="color:${col}">${f(b.c)} ${chg}</div>`
    : `<div class="gv-l1"><b>${dpEsc(GVS.sym || "")} · ${tl}</b> <span style="color:${col}">O<i>${f(b.o)}</i> H<i>${f(b.h)}</i> L<i>${f(b.l)}</i> C<i>${f(b.c)}</i> ${chg}</span></div>`)
    + `<div class="gv-l2"><span class="gv-nm">GexVex v3.5</span><button class="gv-gear" onclick="gvSet(true)" aria-label="Settings">⚙</button><button class="gv-gear al-open" onclick="alOpen('gv35')" aria-label="Alerts for these signals">🔔</button>`
    + `<span style="color:rgba(0,188,212,.8)">${f(pm && pm[0])}</span> <span style="color:rgba(255,152,0,.8)">${f(pm && pm[1])}</span> `
    + `<span style="color:#00BCD4">${f(cl && cl[0])}</span> <span style="color:#2962FF">${f(cl && cl[1])}</span></div>`;
}
function gvBadge() {
  const el = gvEl()?.querySelector(".gv-dtr"), d = GVS.out && GVS.out.dtr; if (!el) return;
  el.hidden = !(d && GVS.cfg.dtr); if (el.hidden) return;
  el.textContent = d.text; el.style.background = d.bg;
}
function gvTable() {
  const el = gvEl()?.querySelector(".gv-tb"); if (!el) return;
  el.hidden = !GVS.cfg.table || !GVS.B.length; if (el.hidden) return;
  const R = (GVS.rows && GVS.rows.r) || {};
  const cell = (x, early) => early ? `<td class="${x && x.early ? "e" : "n"}">${x && x.early ? "⚠" : ""}</td>`
    : `<td class="${!x || x.up == null ? "z" : x.up ? "u" : "d"}">${x ? x.txt : "—"}</td>`;
  if (GVS.cfg.tbFold) { el.innerHTML = `<table><tr><th onclick="gvCfg('tbFold',0)">Ticker ▸</th></tr></table>`; return; }   // phone nicety: a tap folds the table to its corner
  el.innerHTML = `<table onclick="gvCfg('tbFold',1)"><tr><th>Ticker</th><th>10m 5-12</th><th></th><th>30m 5-12</th><th></th></tr>`
    + GV_SYMS.map(s => { const r = s === GVS.sym && GVS.B.length && GVS.out ? GV35.scan(GVS.B.slice(0, GVS.out.closed + 1)) : R[s];
      return `<tr><td class="t">${s}</td>${cell(r && r.s1)}${cell(r && r.s1, 1)}${cell(r && r.s2)}${cell(r && r.s2, 1)}</tr>`; }).join("") + `</table>`;
}
// the badge and the table sit inside the plot, left of the price scale and above the time scale, as TradingView places them
function gvPlace() {
  const w = gvEl(); if (!w || !GVS.ch) return;
  let pw = 0, th = 0; try { pw = GVS.ch.priceScale("right").width(); th = GVS.ch.timeScale().height(); } catch (e) {}
  const d = w.querySelector(".gv-dtr"), t = w.querySelector(".gv-tb");
  if (d) d.style.right = pw + 6 + "px"; if (t) { t.style.right = pw + 4 + "px"; t.style.bottom = th + 4 + "px"; }
}

function gvZones(c, m, X, Y) {
  const P = GVS.P, B = GVS.DB, day = GVS.data.day, tf = GVS.tf; if (P.sym !== GVS.sym || tf >= 1440) return;
  const J = {}; B.forEach((b, j) => { if (b.d === day) J[b.m] = j; });   // v7.04 the picked candle of the day by its first minute
  const at = mm => { const m0 = mm - (mm % tf), j = J[m0]; return j == null ? null : { j, f: (mm - m0) / tf }; };
  const Xm = mm => { const a = at(mm); return a ? X(a.j + a.f - 0.45) : null; };
  const bar = mm => { const a = at(mm); if (!a) return null; const b = B[a.j], x = X(a.j); return x == null ? null : { k: a.j, x, h: b.h, l: b.l }; };
  botZoneDraw(c, botZones(P), huMin(P.d, huIdx(P)), m.width < 500, Xm, Y, bar, true);
}
// ---------------------------------------------------------------- canvas: boxes, cloud fill, target lines, labels, BUY / SELL
function gvPaint(c, m, top) {
  const o = GVS.out, B = GVS.B, DB = GVS.DB, M = GVS.M; if (!o || !B.length || !DB.length) return;
  const ts = GVS.ch.timeScale(), se = GVS.se, X = i => ts.logicalToCoordinate(i), Y = p => se.priceToCoordinate(p);
  const vr = ts.getVisibleLogicalRange(); const lo = vr ? Math.floor(vr.from) - 2 : 0, hi = vr ? Math.ceil(vr.to) + 2 : DB.length;
  // v7.04 the 10-minute system on the picked candles: Xs a 10-minute bar's middle, Xb the same for a box or line edge (one that
  // starts before the candles loaded starts at the first), Xp the candle a label goes on, dY moves a label to that candle's
  // high or low (longer candles); 1D draws only the candles and the EMA clouds
  // (the chart's logicalToCoordinate takes whole bars only, so a point between two is worked out from the bar spacing)
  const XF = v => { const k = Math.floor(v), x = X(k); if (x == null || v === k) return x; const x1 = X(k + 1); return x1 == null ? null : x + (v - k) * (x1 - x); };
  const day = !!(M && M.day), lo10 = M ? 0 : lo, hi10 = M ? B.length : hi;
  const Xs = i => !M ? X(i) : M.sp[i] == null ? null : XF(M.sp[i]), Xb = i => !M ? X(i) : XF(M.sp[i] == null ? -0.5 : M.sp[i]);
  const Xp = i => !M ? X(i) : M.pt[i] == null ? null : X(M.pt[i]);
  const dY = (i, above) => { if (!M || GVS.tf < 10 || M.pt[i] == null) return 0; const q = DB[M.pt[i]]; return above ? q.h - B[i].h : q.l - B[i].l; };
  const bs = Math.max(1, ts.options().barSpacing || 6), font = "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif";
  if (!top) {
    // Darvas boxes: border 80%, fill 8%, the timeframe in the top-left corner
    if (!day) for (const bx of o.boxes) {
      if (bx.i1 < lo10 || bx.i0 > hi10 || (M && M.sp[bx.i1] == null)) continue;
      const x0 = Xb(bx.i0), x1 = Xb(bx.i1), y0 = Y(bx.top), y1 = Y(bx.bot); if (x0 == null || x1 == null || y0 == null || y1 == null) continue;
      const w = Math.max(1, x1 - x0), h = y1 - y0;
      c.fillStyle = `rgba(${bx.col},.08)`; c.fillRect(x0, y0, w, h);
      c.strokeStyle = `rgba(${bx.col},.8)`; c.lineWidth = 1; c.strokeRect(Math.round(x0) + .5, Math.round(y0) + .5, Math.round(w), Math.round(h));
      if (w > 14 && h > 9) { c.font = `10px ${font}`; c.fillStyle = `rgba(${bx.col},.7)`; c.fillText(bx.tag, x0 + 3, y0 + 10); }
    }
    // v7.01 EMA clouds, Ripster style: 34/50 (sky blue up, orange down) under 5/12 (green up, red down), each a filled band;
    // v7.04 on the picked candles
    if (GVS.cfg.ema && o.ema) for (const [a, b, up, dn] of [["e34", "e50", "56,189,248", "251,146,60"], ["e5", "e12", "34,197,94", "239,68,68"]]) {
      const A = o.ema[a], Bv = o.ema[b];
      for (let i = Math.max(1, lo); i < Math.min(DB.length, hi); i++) {
        const x0 = X(i - 1), x1 = X(i), ya0 = Y(A[i - 1]), yb0 = Y(Bv[i - 1]), ya1 = Y(A[i]), yb1 = Y(Bv[i]);
        if ([x0, x1, ya0, yb0, ya1, yb1].some(v => v == null)) continue;
        c.fillStyle = `rgba(${A[i] >= Bv[i] ? up : dn},.28)`;
        c.beginPath(); c.moveTo(x0, ya0); c.lineTo(x1, ya1); c.lineTo(x1, yb1); c.lineTo(x0, yb0); c.closePath(); c.fill();
        c.strokeStyle = `rgba(${A[i] >= Bv[i] ? up : dn},.7)`; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x0, ya0); c.lineTo(x1, ya1); c.moveTo(x0, yb0); c.lineTo(x1, yb1); c.stroke();
      }
    }
    // the 1H 34/50 cloud: aqua when 34 is over 50, blue when under (82% see-through), between the step lines
    if (GVS.cfg.cloud && GVS.cfg.ovr && !day) for (let i = Math.max(0, lo10); i < Math.min(B.length, hi10); i++) {
      const cl = o.cloud[i]; if (!cl) continue;
      const x0 = Xs(i), x1 = Xs(i + 1), y0 = Y(cl[0]), y1 = Y(cl[1]); if (x0 == null || x1 == null || y0 == null || y1 == null) continue;
      c.fillStyle = cl[0] >= cl[1] ? "rgba(0,188,212,.18)" : "rgba(41,98,255,.18)";
      c.fillRect(x0, Math.min(y0, y1), x1 - x0 + .5, Math.abs(y1 - y0));
    }
    return;
  }
  // v7.02 (Jardey 12-31: picked "Ribbon zones" for the 3.5 chart, then "doesn't need to show the ribbon just the alerts"):
  // the 1 2 3 circles of the TERMINAL chart's TRIM ZONE / RELOAD zones (bot.js botZones, from the day's 1-minute prices),
  // stacked off the 10-minute candle each one filled on; no ribbon or pullback box (v7.04 the picked candle; none on 1D)
  if (day) return;
  if (GVS.cfg.zones && window.botZoneDraw && GVS.P && GVS.P.d && GVS.data) try { gvZones(c, m, XF, Y); } catch (e) { console.warn("3.5 zones", e); }
  // pre-market high (cyan) and low (orange), regular hours only, broken between days (plot.style_linebr)
  if (GVS.cfg.pm) for (const [k, col] of [[0, "rgba(0,188,212,.45)"], [1, "rgba(255,152,0,.45)"]]) {
    c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); let on = false;
    for (let i = Math.max(0, lo10); i < Math.min(B.length, hi10); i++) {
      const p = o.pmL[i], x = Xs(i), y = p ? Y(p[k]) : null;
      if (y == null || x == null || (i > 0 && B[i - 1].d !== B[i].d)) on = false;
      if (y == null || x == null) continue;
      if (!on) { c.moveTo(x, Math.round(y) + .5); on = true; } else c.lineTo(x, Math.round(y) + .5);
      if (i + 1 >= B.length || !o.pmL[i + 1]) c.lineTo(x + 1, Math.round(y) + .5);
    }
    c.stroke();
  }
  // target lines (1H dashed, BOX dotted)
  for (const L of o.lines) {
    if (L.i1 < lo10 || L.i0 > hi10 || (M && M.sp[L.i1] == null)) continue;
    const x0 = Xb(L.i0), x1 = Xb(L.i1), y = Y(L.y); if (x0 == null || x1 == null || y == null) continue;
    c.save(); c.strokeStyle = L.col; c.lineWidth = 1; c.setLineDash(L.dash); c.beginPath(); c.moveTo(x0, Math.round(y) + .5); c.lineTo(x1, Math.round(y) + .5); c.stroke(); c.restore();
  }
  const bubble = (x, y, up, text, bg, fg, size) => {   // TradingView label: tip on the price, rounded body above (down) or below (up)
    c.font = `${size >= 12 ? 600 : 400} ${size}px ${font}`;
    const w = c.measureText(text).width + (size >= 12 ? 12 : 9), h = size + (size >= 12 ? 9 : 7), tip = 5, r = 3;
    const bx = x - w / 2, by = up ? y + tip : y - tip - h;
    c.fillStyle = bg; c.beginPath(); c.moveTo(bx + r, by); c.arcTo(bx + w, by, bx + w, by + h, r); c.arcTo(bx + w, by + h, bx, by + h, r); c.arcTo(bx, by + h, bx, by, r); c.arcTo(bx, by, bx + w, by, r); c.closePath(); c.fill();
    c.beginPath(); if (up) { c.moveTo(x - tip, by + .5); c.lineTo(x, y); c.lineTo(x + tip, by + .5); } else { c.moveTo(x - tip, by + h - .5); c.lineTo(x, y); c.lineTo(x + tip, by + h - .5); } c.fill();
    c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, by + h / 2 + .5); c.textAlign = "left"; c.textBaseline = "alphabetic";
  };
  // plotshape BUY / SELL: under the bar's low, over its high
  for (const k of o.marks) {
    if (k.i < lo10 || k.i > hi10) continue; const b = B[k.i], x = Xp(k.i), y = Y((k.side > 0 ? b.l : b.h) + dY(k.i, k.side < 0)); if (x == null || y == null) continue;
    bubble(x, k.side > 0 ? y + 4 : y - 4, k.side > 0, k.side > 0 ? "BUY" : "SELL", k.side > 0 ? "#4CAF50" : "#F44336", "#fff", 13);
  }
  for (const L of o.labels) {
    if (L.i < lo10 || L.i > hi10) continue; const x = Xp(L.i), y = Y(L.y + dY(L.i, L.above)); if (x == null || y == null) continue;
    bubble(x, y, !L.above, L.text, L.col, "#fff", 11);
  }
}

// ---------------------------------------------------------------- ⚙ settings (TradingView's Inputs and Style tabs, short)
window.gvSet = open => {
  GVS.setOpen = open; const el = gvEl()?.querySelector(".gv-set"); if (!el) return;
  el.hidden = !open; if (!open) { el.innerHTML = ""; return; }
  const c = GVS.cfg, ck = (k, t) => `<label><input type="checkbox"${c[k] ? " checked" : ""} onchange="gvCfg('${k}',this.checked?1:0)">${t}</label>`;
  const sel = (k, opts) => `<select onchange="gvCfg('${k}',this.value)">${opts.map(v => `<option${c[k] === v ? " selected" : ""}>${v}</option>`).join("")}</select>`;
  el.innerHTML = `<div class="gs-h"><b>GexVex v3.5 · settings</b><button onclick="gvSet(false)" aria-label="Close">✕</button></div><div class="gs-b">`
    + `<p class="gs-g">PLAYS</p>${ck("morning", "Open signal 9:30-9:50 (BUY / SELL)")}<div class="gs-r">Trend exit ${sel("trExit", ["Out by 11:00", "Ride to close", "Opposite signal"])}</div>`
    + `${ck("ovr", "1H 34/50 cloud touch override (BUY 1H / SELL 1H)")}${ck("box", "4h box edge reject (BOX BUY / SELL)")}${ck("fade", "3:30 PM close fade")}${ck("skips", "Show skipped signals (grey)")}`
    + `<p class="gs-g">DARVAS SKIP RULES</p>${ck("dvR1", "Skip BUY under the 1h box top (0.2 ATR)")}${ck("dvR2", "Skip BUY above the 4h box")}${ck("dvR3", "Skip SELL over the daily box bottom (0.2 ATR)")}`
    + `<p class="gs-g">STYLE</p>${ck("ema", "5/12 and 34/50 EMA clouds (on the picked candles)")}${ck("zones", "Ribbon zone alerts (TRIM / RELOAD 1 2 3)")}${ck("cloud", "1H 34/50 cloud")}${ck("pm", "Pre-market high / low")}${ck("b1h", "1h boxes")}${ck("b4h", "4h boxes")}${ck("bD", "Daily boxes")}${ck("bFx", "4h fixed (reject) box")}`
    + `${ck("table", "Scanner table")}${ck("dtr", "DTR vs ATR badge")}<div class="gs-r">Theme ${sel("theme", ["light", "dark"])}</div>`
    + `<p class="gs-n">Defaults are the indicator's own. The plays, boxes, 1H cloud and scanner run on 10-minute bars (the bot's), 4:00 AM-8:00 PM ET, ${GVH} sessions of history, whatever candles the chips under the chart pick. Prices are Massive's, so a stray pre-market print can move the pre-market high or low from TradingView's. Saved on this device.</p>`
    + `<button class="gs-rs" onclick="gvCfgReset()">RESET TO DEFAULTS</button></div>`;
};
// v7.04 the interval chips under the chart (thumb reach on the phone), saved on this device
function gvTfBar() {
  const el = gvEl()?.querySelector(".gv-tf"); if (!el) return;
  el.innerHTML = GV_TFS.map(([v, t]) => `<button class="${v === GVS.tf ? "on" : ""}" onclick="gvTf(${v})" aria-pressed="${v === GVS.tf}">${t}</button>`).join("");
}
window.gvTf = v => {
  v = gvTfOf(+v)[0]; if (v === GVS.tf) return; GVS.tf = v; try { localStorage.setItem("gv35_tf", String(v)); } catch (e) {}
  gvTfBar(); GVS.hover = null; GVS.runKey = ""; if (GVS.P) gvRun(GVS.P);
};
window.gvCfg = (k, v) => { GVS.cfg[k] = v; try { localStorage.setItem("gv35_cfg", JSON.stringify(GVS.cfg)); } catch (e) {} if (k === "theme") gvTheme(); GVS.runKey = ""; if (GVS.P) gvRun(GVS.P); };
window.gvCfgReset = () => { GVS.cfg = { ...GV35.GV_DEF, theme: "light", ema: 1, zones: 1 }; try { localStorage.removeItem("gv35_cfg"); } catch (e) {} gvTheme(); GVS.runKey = ""; if (GVS.P) gvRun(GVS.P); gvSet(true); };

// a folded header's one-line read: the day's plays so far and the DTR
window.gvRead = P => {
  const o = GVS.out, B = GVS.B; if (!o || !B.length || GVS.key !== P.sym + "|" + S.day) return GVS.msg || "…";
  const day = B[B.length - 1].d, nm = { open: "", "1h": "1H ", box: "BOX ", fade: "Fade " };
  const ps = o.plays.filter(p => p.d === day && !p.skip).map(p => `${nm[p.kind]}${p.side > 0 ? "BUY" : "SELL"} ${gvHm(p.m)}${p.r != null ? ` ${GV35.fmtR(p.r)}` : ""}`);
  return [ps.length ? ps.slice(-2).join(" · ") : "no play yet", o.dtr ? `DTR ${o.dtr.pct}%` : ""].filter(Boolean).join(" · ");
};
gvPrune(false);
// live: the forming 10-minute candle and a bar that just closed show within 10 s, as on TradingView (the minute card runs slower)
setInterval(() => { const P = typeof dpP === "function" && dpP(); if (P && GVS.ch && !offScreen() && dpShown("gv35") && !S.rp && S.day === todayET()) gvTick(P); }, 10000);
