/* ◉ ORBS mockup. One tap per option; everything redraws from S. Data: data/SYM/DAY.json (packed by the
   research script): k strikes, t seconds from t0, s spot x100, g0/gA/v0/vA per minute per strike in $0.1M
   (g0 = nearest expiry, gA = all stored expiries). */
"use strict";
const S = { sym: "SPY", tri: false, day: null, nodes: 5, exp: "0", greek: "g", clamp: 0.1, tf: 3, pops: true,
            rp: false, cur: null, play: false, speed: 5 };
const EST = 5 * 3600;            // December: ET = UTC-5, so the time axis reads ET
const POP = { x: 2, w: 15, share: 0.10, lo: 0.15, hi: 1.5 };  // the rule tested in the research
const DATA = {}, PANES = [];
let IDX = null;

const $ = id => document.getElementById(id);
const fmtM = v => { const a = Math.abs(v) / 10; return (v < 0 ? "−" : "+") + "$" + (a >= 1000 ? (a / 1000).toFixed(2) + "B" : a >= 100 ? a.toFixed(0) + "M" : a.toFixed(1) + "M"); };
const fmtK = k => (k % 1 ? k.toFixed(1) : String(k));
const hm = sec => { const d = new Date((sec) * 1000); return `${d.getUTCHours() % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };

async function load(sym, day) {
  const key = sym + day;
  if (!DATA[key]) DATA[key] = fetch(`data/${sym}/${day}.json`).then(r => r.json()).then(prep);
  return DATA[key];
}
function prep(d) {
  d.T = d.t.map(x => d.t0 + x - EST);          // chart seconds (ET shown as UTC)
  d.P = d.s.map(x => x / 100);
  d.pops = {};                                  // per matrix key: [{i, j}] minute index, strike index
  return d;
}
function mat(d) { return d[(S.greek === "g" ? "g" : "v") + (S.exp === "0" ? "0" : "A")]; }
function popsOf(d) {
  const key = S.greek + S.exp;
  if (d.pops[key]) return d.pops[key];
  const M = mat(d), out = [], done = new Set();
  for (let i = POP.w; i < M.length; i++) {
    const tot = M[i].reduce((a, x) => a + Math.abs(x), 0) || 1, sp = d.P[i];
    for (let j = 0; j < d.k.length; j++) {
      if (done.has(j)) continue;
      const a = Math.abs(M[i][j]), b = Math.abs(M[i - POP.w][j]);
      if (!b || a < POP.share * tot || a < POP.x * b) continue;
      const dist = Math.abs(d.k[j] - sp) / sp * 100;
      if (dist < POP.lo || dist > POP.hi) continue;
      done.add(j); out.push({ i, j });
    }
  }
  return (d.pops[key] = out);
}
// candles from the 1-minute map prices, S.tf minutes each, up to minute `upto`
function candles(d, upto) {
  const out = []; let bar = null;
  for (let i = 0; i <= upto && i < d.T.length; i++) {
    const t = d.T[i] - (d.T[i] % (S.tf * 60)), p = d.P[i];
    if (!bar || bar.time !== t) { bar = { time: t, open: p, high: p, low: p, close: p, last: i }; out.push(bar); }
    else { bar.high = Math.max(bar.high, p); bar.low = Math.min(bar.low, p); bar.close = p; bar.last = i; }
  }
  return out;
}
// the nodes to draw on one candle: top N by size, small ones clamped away
function nodesAt(d, i) {
  const row = mat(d)[i]; if (!row) return [];
  let mx = 0; for (const x of row) mx = Math.max(mx, Math.abs(x));
  const all = row.map((v, j) => ({ j, k: d.k[j], v })).filter(n => n.v && Math.abs(n.v) >= S.clamp * mx);
  all.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  return all.slice(0, S.nodes).map((n, r) => ({ ...n, king: r === 0 }));
}

function makePane(sym) {
  const el = document.createElement("div"); el.className = "pane";
  el.innerHTML = `<div class="ph"></div><div class="ch"></div><div class="lad"></div>`;
  $("panes").appendChild(el);
  const ch = LightweightCharts.createChart(el.querySelector(".ch"), {
    autoSize: true, layout: { background: { color: "#000" }, textColor: "#94a3b8", fontFamily: "Roboto Mono", fontSize: 11 },
    grid: { vertLines: { color: "#0b1220" }, horzLines: { color: "#0b1220" } },
    rightPriceScale: { borderColor: "#1d283b" }, timeScale: { borderColor: "#1d283b", timeVisible: true, secondsVisible: false, rightOffset: 4 },
    crosshair: { mode: 0 }, handleScroll: true, handleScale: true });
  const se = ch.addCandlestickSeries({ upColor: "#22c55e", downColor: "#ef4444", wickUpColor: "#22c55e", wickDownColor: "#ef4444", borderVisible: false, priceLineColor: "#facc15" });
  const P = { sym, el, ch, se, d: null, bars: [], key: "" };
  // orbs: drawn by the chart itself on every repaint, so they never lag a resize or scroll
  const prim = {
    req: null,
    attached(p) { this.req = p.requestUpdate; }, detached() { this.req = null; },
    updateAllViews() {},
    paneViews() { return [{ zOrder: () => "bottom", renderer: () => ({ draw: tgt => tgt.useMediaCoordinateSpace(({ context: c, mediaSize: m }) => paint(P, c, m)) }) }]; },
  };
  se.attachPrimitive(prim); P.prim = prim;
  PANES.push(P);
  return P;
}
function paint(P, c, m) {
  const d = P.d; if (!d || !P.bars.length) return;
  const ts = P.ch.timeScale(), vr = ts.getVisibleLogicalRange();
  const M = mat(d); let dayMax = 0;
  for (const row of M) for (const x of row) dayMax = Math.max(dayMax, Math.abs(x));
  if (!dayMax) return;
  const barW = Math.max(2, ts.options().barSpacing || 6);
  const rMax = Math.min(16, Math.max(5, barW * 1.6));
  const from = vr ? Math.max(0, Math.floor(vr.from) - 1) : 0, to = vr ? Math.min(P.bars.length - 1, Math.ceil(vr.to) + 1) : P.bars.length - 1;
  for (let b = from; b <= to; b++) {
    const bar = P.bars[b], x = ts.timeToCoordinate(bar.time); if (x == null) continue;
    for (const n of nodesAt(d, bar.last)) {
      const y = P.se.priceToCoordinate(n.k); if (y == null || y < -20 || y > m.height + 20) continue;
      const r = 1.5 + rMax * Math.sqrt(Math.abs(n.v) / dayMax);
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = n.v > 0 ? "rgba(34,211,238,.55)" : "rgba(168,85,247,.6)"; c.fill();
      if (n.king) { c.lineWidth = 1.6; c.strokeStyle = "#facc15"; c.stroke(); }
    }
  }
  if (S.pops) {
    const last = P.bars[P.bars.length - 1].last;
    c.font = "700 12px Roboto Mono, monospace"; c.textAlign = "center"; c.textBaseline = "middle";
    for (const p of popsOf(d)) {
      if (p.i > last) continue;
      const t = d.T[p.i] - (d.T[p.i] % (S.tf * 60)), x = ts.timeToCoordinate(t), y = P.se.priceToCoordinate(d.k[p.j]);
      if (x == null || y == null) continue;
      c.fillStyle = "#facc15"; c.fillText("⚡", x, y - rMax - 6);
    }
  }
}
function ladder(P) {
  const d = P.d; if (!d) return;
  const i = Math.min(S.rp && S.cur != null ? S.cur : d.T.length - 1, d.T.length - 1);
  const row = mat(d)[i], prev = mat(d)[Math.max(0, i - 15)];
  const tot = row.reduce((a, x) => a + Math.abs(x), 0) || 1;
  const popSet = new Set(popsOf(d).filter(p => p.i <= i && p.i > i - 30).map(p => p.j));
  const ns = nodesAt(d, i).sort((a, b) => b.k - a.k);
  P.el.querySelector(".ph").innerHTML = `<b>${P.sym}</b><span class="px">${d.P[i].toFixed(2)}</span><span class="mu">${hm(d.T[i])} ET · ${S.exp === "0" ? "0DTE " + d.exp0.slice(5) : `all ${d.nexp} expiries`} · ${S.greek === "g" ? "GEX" : "VEX"}</span>`;
  P.el.querySelector(".lad").innerHTML = ns.map(n => {
    const pv = Math.abs(prev[n.j]) || 0, gr = pv ? Math.abs(n.v) / pv : null;
    return `<div class="nd ${n.v > 0 ? "p" : "n"} ${n.king ? "k" : ""}"><b>${n.king ? "♛ " : ""}${fmtK(n.k)}</b> ${fmtM(n.v)} <i>${Math.round(Math.abs(n.v) / tot * 100)}%</i>`
      + `${gr ? ` <span class="${gr >= 1 ? "up" : "dn"}">${gr >= 1 ? "▲" : "▼"}${gr.toFixed(1)}× 15m</span>` : ""}${popSet.has(n.j) ? ` <span class="pop">⚡</span>` : ""}</div>`;
  }).join("") || `<span class="mu">no nodes</span>`;
}
async function draw(resetView) {
  const syms = S.tri ? ["SPX", "SPY", "QQQ"] : [S.sym];
  if (PANES.map(p => p.sym).join() !== syms.join()) {
    PANES.splice(0).forEach(p => { p.ch.remove(); p.el.remove(); });
    $("panes").className = "panes " + (syms.length > 1 ? "n3" : "n1");
    syms.forEach(makePane); resetView = true;
  }
  await Promise.all(PANES.map(async P => { P.d = await load(P.sym, S.day); }));
  const n = PANES[0].d.T.length;
  if (S.cur == null || S.cur >= n) S.cur = n - 1;
  for (const P of PANES) {
    const upto = S.rp ? Math.min(S.cur, P.d.T.length - 1) : P.d.T.length - 1;
    P.bars = candles(P.d, upto);
    const key = `${S.day}|${S.tf}`;
    // feed the chart: a full reload unless replay moved forward by at most one candle (then update in place)
    const nb = P.bars.length, prevN = P.sent || 0, prevT = P.lastT;
    const small = S.rp && key === P.key && prevN && (nb === prevN || nb === prevN + 1) && P.bars[prevN - 1] && P.bars[prevN - 1].time === prevT;
    if (!small) P.se.setData(P.bars);
    else { if (nb === prevN + 1) P.se.update(P.bars[nb - 2]); P.se.update(P.bars[nb - 1]); }
    P.sent = nb; P.lastT = nb ? P.bars[nb - 1].time : null;
    if (key !== P.key || resetView) { P.key = key; if (!S.rp) P.ch.timeScale().fitContent(); else P.ch.timeScale().scrollToRealTime(); }
    ladder(P); P.prim.req && P.prim.req();
  }
  dock();
}

const seg = (opts, cur, set) => `<span class="seg">${opts.map(([v, l]) => `<button class="${String(v) === String(cur) ? "on" : ""}" onclick="${set}(${JSON.stringify(v).replace(/"/g, "'")})">${l}</button>`).join("")}</span>`;
function rows() {
  const days = IDX[S.tri ? "SPY" : S.sym] || [];
  $("rows").innerHTML = `
  <div class="row"><span class="lab">MAP</span>${seg([["SPY", "SPY"], ["QQQ", "QQQ"], ["SPX", "SPX"], ["IWM", "IWM"], ["TRI", "🔱 TRINITY"]], S.tri ? "TRI" : S.sym, "setSym")}</div>
  <div class="row"><span class="lab">DAY</span>${seg(days.map(x => [x, x.slice(5).replace("-", "/")]), S.day, "setDay")}</div>
  <div class="row"><span class="lab">NODES</span>${seg([[3, "3"], [5, "5"], [10, "10"]], S.nodes, "setNodes")}
    <span class="lab">EXPIRY</span>${seg([["0", "0DTE"], ["A", "ALL"]], S.exp, "setExp")}
    <span class="lab">MAP OF</span>${seg([["g", "GEX"], ["v", "VEX"]], S.greek, "setGreek")}</div>
  <div class="row"><span class="lab">CLAMP</span>${seg([[0, "OFF"], [0.1, "10%"], [0.25, "25%"]], S.clamp, "setClamp")}
    <span class="lab">CANDLE</span>${seg([[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"]], S.tf, "setTf")}
    <span class="lab">POPS</span>${seg([[1, "⚡ ON"], [0, "OFF"]], S.pops ? 1 : 0, "setPops")}</div>`;
}
function dock() {
  const d = PANES[0]?.d; if (!d) return;
  const n = d.T.length;
  $("dock").innerHTML = !S.rp
    ? `<button class="bt" onclick="setRp(1)">⏪ REPLAY THIS DAY</button><span class="t" style="font-size:12px;color:#c4b5fd">whole day shown · replay hides what came next</span>`
    : `<span class="t">${hm(d.T[S.cur])}</span><button class="bt" onclick="step(-n0())">⏮</button><button class="bt" onclick="step(-15)">−15m</button>`
      + `<button class="bt on" onclick="togPlay()">${S.play ? "⏸" : "▶"}</button><button class="bt" onclick="step(15)">+15m</button>`
      + seg([[1, "1×"], [5, "5×"], [15, "15×"], [60, "60×"]], S.speed, "setSpeed")
      + `<input type="range" min="0" max="${n - 1}" value="${S.cur}" oninput="seek(+this.value)"><button class="bt" onclick="setRp(0)">✕ WHOLE DAY</button>`;
}
function res() {
  $("res").innerHTML = `<b>⚡ POP TEST</b> (a node grows 2× in 15 min and holds 10%+ of the map, 0.15–1.5% from price; does price go to it in 60 min?) · 8 days, 51–60 tickers, 299 pops:
  price reached the node <b>21.7%</b> vs <b>25.8%</b> for a fake level the same distance away · moved toward it <b>47.5%</b>, avg <b class="dn">−0.073%</b> vs just long 51.5%, +0.018%.
  Index pops (SPY QQQ SPX IWM, 66): reached <b>7.6%</b> vs 21.2% fake, toward it 33.3% (day t −4.2, 8 days only). <span class="y">So far a pop is not a magnet; on the indices it has marked the turn. Too few days to trade.</span>`;
}
// one-tap setters
window.setSym = v => { S.tri = v === "TRI"; if (!S.tri) S.sym = v; rows(); draw(true); };
window.setDay = v => { S.day = v; S.cur = null; S.play = false; rows(); draw(true); };
window.setNodes = v => { S.nodes = v; rows(); draw(); };
window.setExp = v => { S.exp = v; rows(); draw(); };
window.setGreek = v => { S.greek = v; rows(); draw(); };
window.setClamp = v => { S.clamp = v; rows(); draw(); };
window.setTf = v => { S.tf = v; rows(); PANES.forEach(p => p.key = ""); draw(true); };
window.setPops = v => { S.pops = !!v; rows(); draw(); };
window.setRp = v => { S.rp = !!v; S.play = false; S.cur = v ? 30 : null; PANES.forEach(p => p.key = ""); draw(true); };
window.setSpeed = v => { S.speed = v; dock(); };
window.togPlay = () => { S.play = !S.play; dock(); };
window.n0 = () => S.cur;
window.step = m => seek(S.cur + m);
window.seek = i => { const n = PANES[0].d.T.length; S.cur = Math.max(0, Math.min(n - 1, i)); if (S.cur >= n - 1) S.play = false; draw(); };
setInterval(() => { if (S.rp && S.play) seek(S.cur + S.speed); }, 1000);
$("back").onclick = () => { try { parent.postMessage({ gexvex: "studio-close" }, location.origin); } catch (e) {} if (parent === window) history.back(); };

(async () => {
  IDX = await fetch("data/index.json").then(r => r.json());
  S.day = IDX.SPY[IDX.SPY.length - 1];
  rows(); res(); await draw(true);
})();
