// v6.66 🧬 PHX DNA PANES (Jardey 12-28: "Make Phoenix DNA like terminal page I want to be able to minimize and maximize
// the pains and customize them"; picked A, the stack). Every part of the page is a pane with a TERMINAL-style header:
// ▲ ▼ move it, ⛶ fills the screen with it (✕ RESTORE, or SWITCH to another pane from the bar at the bottom), HIDE / SHOW
// folds it to its header, which then shows a one-line read of it. MORE › PANES turns panes on or off (the chart stays),
// sets their order, whether each starts folded, the chart's height and, on a tablet or computer, side by side (◀ ▶ moves
// a pane to the other side) or one stack. New panes beside the chart, WATCH and NARRATOR: 💰 NET FLOW (the same sheet as
// the 💰 chip's pop-up), 🧱 NODES (PHOENIX's node ladder, one tap = a price alert) and 🌡 VIX (the VIX chip's card).
// Saved on this device (ph_dna_panes); full screen is not saved. v6.69: folding gives the room to the chart (dpApply). Only the 🧬 PHX DNA tab (orbs/index.html?dna=1) has panes.
// v6.82 📐 GEXVEX 3.5 (gv35.js): his TradingView indicator in a window of its own, on by default under the chart.
// v6.94 (Jardey 12-29: "the default layout to be both charts side by side and the bot panel to the left with bargains below";
// "crystal ball can actually be its own pane ... list information in its bar when it's minimized and it will be below the
// charts"): a third column. Wide screens: 📡 BOT over 💎 BARGAIN on the left, 📈 CHART (🔮 CRYSTAL BALL under it) in the
// middle, 📐 GEXVEX 3.5 on the right. ◀ ▶ move a pane one column. Under 1000px wide the middle column joins the right one.
// v7.34 (Jardey 01-02: "Chart pane is now called Phoenix", "gex vex 3.5 is called Tradingview"): new names only; the
// keys chart / gv35 stay, so saved layouts keep working.
const DP_IDS = [["chart", "🐦‍🔥 PHOENIX"], ["tp", "🎯 TAKE PROFIT"], ["gv35", "📐 TRADINGVIEW"], ["cb", "🔮 CRYSTAL BALL"], ["narr", "📡 BOT"], ["bargain", "💎 BARGAIN"], ["gh", "👻 GHOST"], ["flow", "💰 NET FLOW"], ["nodes", "🧱 NODES"], ["vix", "🌡 VIX"]];
const DP_LBL = Object.fromEntries(DP_IDS);
const DP_DEF = { order: DP_IDS.map(x => x[0]), on: { chart: 1, tp: 1, gv35: 1, cb: 1, narr: 1, bargain: 1, gh: 1 }, fold: { cb: 1 }, col: { narr: "L", bargain: "L", gh: "L", chart: "C", tp: "C", cb: "C", gv35: "R" }, ht: "M", wide: "side" };
const DP_COLS = ["L", "C", "R"];
const dpColOf = c => c === "R" || c === "C" ? c : "L";
const DP_HT = { S: 200, M: 260, L: 380 };
const DP = (() => {
  let s = {}; try { s = JSON.parse(localStorage.getItem("ph_dna_panes") || "{}") || {}; } catch (e) {}
  const o = { ...DP_DEF, ...s, on: { ...DP_DEF.on, ...(s.on || {}) }, fold: { ...(s.fold || {}) }, col: { ...DP_DEF.col, ...(s.col || {}) } };
  o.order = (Array.isArray(s.order) ? s.order : []).filter((k, i, a) => DP_LBL[k] && a.indexOf(k) === i);
  if (o.order.length && !o.order.includes("bargain")) o.order.splice(o.order.includes("narr") ? o.order.indexOf("narr") + 1 : o.order.length, 0, "bargain");   // v6.80 💎 goes under 📡 BOT
  DP_DEF.order.forEach((k, j) => { if (o.order.includes(k)) return; const p = o.order.indexOf(DP_DEF.order[j - 1]); o.order.splice(p < 0 ? o.order.length : p + 1, 0, k); });   // v6.82 a new pane lands where it belongs, not at the end
  if (!s.lay3 && (s.col || {}).chart !== "L" && (s.col || {}).chart !== "C" && (s.col || {}).gv35 !== "L") {   // v6.94 once: a layout whose charts were never moved off the right takes the new default
    ["narr", "bargain", "chart", "cb", "gv35"].forEach(k => { o.col[k] = DP_DEF.col[k]; o.on[k] = 1; o.fold[k] = DP_DEF.fold[k] || 0; });
    const four = ["chart", "gv35", "cb", "narr", "bargain"], rest = o.order.filter(k => !four.includes(k)); o.order = [...four, ...rest]; o.mig = 1;
  } else if (!(s.col || {}).cb) o.col.cb = dpColOf(o.col.chart);
  if (!(s.col || {}).tp) o.col.tp = dpColOf(o.col.chart);   // v7.13 the 🎯 TAKE PROFIT pane joins the chart's column   // a layout of his own: the 🔮 joins the chart's column
  if (!DP_HT[o.ht] && o.ht !== "F") o.ht = "M"; if (o.wide !== "stack") o.wide = "side";
  o.on.chart = 1; o.max = null; o.ft = null; return o;
})();
const dpSave = () => { try { localStorage.setItem("ph_dna_panes", JSON.stringify({ order: DP.order, on: DP.on, fold: DP.fold, col: DP.col, ht: DP.ht, wide: DP.wide, lay3: 1 })); } catch (e) {} };
if (DP.mig) { delete DP.mig; dpSave(); }
const dpWide = () => DP.wide === "side" && innerWidth >= 900;
const dpTri = () => dpWide() && innerWidth >= 1000;   // room for three columns
const dpCol = k => { const c = DP.col[k] || "L"; return c === "R" ? "R" : c === "C" ? "C" : "L"; };
const dpEff = k => { const c = dpCol(k); return c === "C" && !dpTri() ? "R" : c; };   // the column it sits in on this screen
const dpVis = () => DP.order.filter(k => DP.on[k]);
const dpPeers = k => { const w = dpWide(); return dpVis().filter(x => !w || dpEff(x) === dpEff(k)); };
const dpEsc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dpP = () => (DNA_TAB && PANES[0] && PANES[0].el.querySelector(".dps")) ? PANES[0] : null;

function dpApply() {
  const P = dpP(); if (!P) return;
  if (DP.max && !DP.on[DP.max]) DP.max = null;
  const wide = dpWide(), B = document.body, CE = { L: P.el.querySelector(".dL"), C: P.el.querySelector(".dC"), R: P.el.querySelector(".dR"), B: P.el.querySelector(".dbar") };
  // v6.69 (Jardey 12-28: "When I minimize the screen it should reorganize to display the chart"): when every pane in a
  // column is folded, that column gives its room up. v6.94 (Jardey 12-29: "if I minimize the bot pane then it will revert
  // to the GexVex 3.5 and the gamma chart side by side and it will push the minimized pane to the top"): its folded
  // headers go to a bar across the top, and the open columns share the whole width.
  const opn = c => DP.order.some(k => DP.on[k] && !DP.fold[k] && dpEff(k) === c), open = DP_COLS.filter(opn), one = wide && open.length < 2;
  const near = { L: ["C", "R"], C: ["R", "L"], R: ["C", "L"] };
  const side = k => { if (!wide) return "L"; const c = dpEff(k); return opn(c) ? c : open.length ? (CE.B ? "B" : near[c].find(opn)) : "R"; };
  B.classList.toggle("dpw", wide); B.classList.toggle("dpmax", !!DP.max);
  const solo = !DP.max && DP.on.chart && !DP.fold.chart && !DP.order.some(k => k !== "chart" && DP.on[k] && !DP.fold[k]);   // the chart is the only open pane
  B.classList.toggle("dpsolo", solo && !wide);
  document.documentElement.style.setProperty("--dpch", (DP.ht === "F" ? Math.max(220, innerHeight - 150) : DP_HT[DP.ht] || 260) + "px");
  const moved = k => wide && side(k) !== dpEff(k);
  const ord = [...DP.order.filter(moved), ...DP.order.filter(k => !moved(k))];   // headers from a folded column first, then the column's own
  for (const [col, ks] of [...DP_COLS, "B"].map(c => [CE[c], ord.filter(k => side(k) === c)])) { if (!col) continue;
    const els = ks.map(k => P.el.querySelector(`.dp[data-k="${k}"]`)).filter(Boolean);
    if (els.some((e, n) => col.children[n] !== e)) els.forEach(e => col.appendChild(e));   // only moves what is out of place
  }
  DP.order.forEach(k => { const e = P.el.querySelector(`.dp[data-k="${k}"]`); if (!e) return;
    e.hidden = !DP.on[k]; e.classList.toggle("dpf", !!DP.fold[k] && DP.max !== k); e.classList.toggle("max", DP.max === k); });
  const shown = [];
  for (const c of DP_COLS.map(x => CE[x]).filter(Boolean)) { const any = !!c.querySelector(".dp:not([hidden])"); c.hidden = !any || (c !== CE.L && !wide); c.classList.toggle("has-max", !!c.querySelector(".dp.max")); if (!c.hidden) shown.push(c); }
  if (CE.B) CE.B.hidden = !wide || !CE.B.querySelector(".dp:not([hidden])");
  shown.forEach((c, n) => { c.classList.toggle("dlast", n === shown.length - 1); c.classList.toggle("dsolo", shown.length === 1); });
  dpHeads(P); dpSwitch(P); dpDocks(P); dpSolo(P, solo && !wide);
  const lay = `${wide}|${open.join("")}|${dpTri()}|${!!DP.max}`;   // the chart got wider or narrower: show the whole day again, not a squeezed corner
  if (DP.lay != null && DP.lay !== lay && P.bars && P.bars.length) requestAnimationFrame(() => requestAnimationFrame(() => { try { P.ch.timeScale().fitContent(); } catch (e) {} }));
  DP.lay = lay;
  if (window.huntCard) huntCard(P);
  if (P.prim && P.prim.req) P.prim.req();
  if (typeof DMORE !== "undefined" && DMORE) dnaMore();
}
window.dpApply = dpApply;

// v6.69 on a phone (or one stack): with every other pane folded, the chart grows to fill the screen under their headers
function dpSolo(P, on) {
  const ch = P.el.querySelector(".dp[data-k=\"chart\"] .ch"); if (!ch) return;
  if (!on) { ch.style.height = ""; return; }
  ch.style.height = ""; const base = ch.offsetHeight, end = P.el.querySelector(".dps").getBoundingClientRect().bottom + scrollY;
  ch.style.height = Math.max(base, Math.floor(base + innerHeight - end - 8)) + "px";
}
// what a folded pane's header says
function dpRead(P, k) {
  const d = P.d; if (!d || !d.T || !d.T.length) return "";
  const i = huIdx(P), mt = huMin(d, i);
  try {
    if (k === "chart") return `${P.sym} ${d.P[i].toFixed(2)} · ${hm(d.T[i])} ET`;
    if (k === "gv35") return typeof gvRead === "function" ? gvRead(P) : "";
    if (k === "narr") { if (typeof botFold === "function") return botFold(P, i); const L = huNarr(P).filter(x => x.i <= i), x = L[L.length - 1]; return x ? `${x.t} ${x.head}` : "no notes yet"; }
    if (k === "flow") { { const no = huNoLog(P.sym, S.day); if (no) return no; } const n = huNetAt(P.sym, mt); return n == null ? "…" : `${huM(n)} ${n > 0 ? "calls lead" : n < 0 ? "puts lead" : "even"}`; }
    if (k === "nodes") { const e = huSeries(d).ev[i], f = (j, s) => j >= 0 ? `${s}${fmtK(d.k[j])}` : ""; return [f(e.K, "♛"), f(e.C, "▲"), f(e.F, "▼")].filter(Boolean).join(" · "); }
    if (k === "bargain") return typeof bgFold === "function" ? bgFold() : "";
    if (k === "tp") return window.parent.tpPaneRead ? window.parent.tpPaneRead(P.sym) : "";
    if (k === "gh") return window.parent.ghPaneRead ? window.parent.ghPaneRead(P.sym) : "";
    if (k === "cb") return typeof cbwRead === "function" ? cbwRead(P, i) : "";
    if (k === "vix") { const v = huVixAt(mt); if (!v) return "no VIX map yet"; const c = huVixPlan(v, null).c; return `VIX ${(+v.spot).toFixed(2)} · ${c === "r" ? "RISING ▲" : c === "g" ? "CRUSH ▼" : "NO LEAN"}`; }
  } catch (e) {}
  return "";
}
window.tpSet = (f, v, w) => { try { window.parent.tpSet(f, v, w); } catch (e) {} const P = dpP(); if (P) { dpHeads(P); dpDocks(P); } };   // the pane's taps
window.tpAlert = (sym, px, what, w) => { try { window.parent.tpAlert(sym, px, what, w); } catch (e) {} };
window.dpTpRedraw = () => { const P = dpP(); if (P) { const t = P.el.querySelector(".tpw"); if (t) t.dataset.h = ""; dpDocks(P); } };
// v7.30 👻 GHOST pane: the app builds it (index.html ghPaneHtml); its chips call ghp(), which sets the pick in the app and redraws
window.ghp = (k, v) => { try { window.parent.ghpSet(k, v); } catch (e) {} dpGhRedraw(); };
window.dpGhRedraw = () => { const P = dpP(); if (!P) return; const g = P.el.querySelector(".ghw"); if (g) g.dataset.h = ""; dpHeads(P); dpDocks(P); };
// its look is the GHOST tab's: copy the app's row and chip styles once, kept inside the pane (.ghw)
function dpGhCss() {
  if (document.getElementById("ghcss")) return;
  const want = /\.(g-row|g-hdr|g-bar|gh-bar|gh-menu|g-chip|sc2-hdr|sc2-row|sc2-pill|nw-[A-Za-z]+|gw)\b/, out = [];
  const scope = sel => sel.split(",").map(x => `.ghw ${x.trim()}`).join(", ");
  const walk = rules => { for (const r of rules) {
    if (r.cssRules && r.media) { const o = out.length; walk(r.cssRules); const add = out.splice(o); if (add.length) out.push(`@media ${r.media.mediaText} { ${add.join(" ")} }`); continue; }
    if (r.selectorText && want.test(r.selectorText)) out.push(`${scope(r.selectorText)} { ${r.style.cssText} }`); } };
  try { for (const sh of window.parent.document.styleSheets) { try { walk(sh.cssRules); } catch (e) {} } } catch (e) { return; }
  let vars = "";
  try { const cs = window.parent.getComputedStyle(window.parent.document.documentElement); vars = ["--muted", "--yellow", "--border", "--text"].map(v => `${v}:${cs.getPropertyValue(v).trim() || "initial"}`).join(";"); } catch (e) {}
  const st = document.createElement("style"); st.id = "ghcss"; st.textContent = `.ghw { ${vars} } ` + out.join("\n"); document.head.appendChild(st);
}
window.dpTp = () => { const P = dpP(); if (P && P.sym) window.parent.postMessage({ gexvex: "tp", sym: P.sym }, location.origin); };
function dpHeads(P) {
  P = P || dpP(); if (!P || !P.el.querySelector(".dps")) return;
  const wide = dpWide();
  dpVis().forEach(k => {
    const h0 = P.el.querySelector(`.dp[data-k="${k}"] > .dp-h`); if (!h0) return;
    const peers = dpPeers(k), n = peers.indexOf(k), mx = DP.max === k, fold = !!DP.fold[k] && !mx;
    const b = (f, l, lab, off) => `<button onclick="event.stopPropagation();${f}" aria-label="${lab}"${off ? " disabled" : ""}>${l}</button>`;
    const ctl = mx ? `<button class="fd show" onclick="event.stopPropagation();dpMax('')">✕ RESTORE</button>`
      : b(`dpMove('${k}',-1)`, "▲", "Move up", n <= 0) + b(`dpMove('${k}',1)`, "▼", "Move down", n >= peers.length - 1)
        + (wide ? b(`dpSide('${k}',-1)`, "◀", "Move one column left", dpEff(k) === "L") + b(`dpSide('${k}',1)`, "▶", "Move one column right", dpEff(k) === "R") : "")
        + b(`dpMax('${k}')`, "⛶", "Full screen") + `<button class="fd${fold ? " show" : ""}" onclick="event.stopPropagation();dpFold('${k}')">${fold ? "SHOW" : "HIDE"}</button>`;
    // v6.86 the 📈 CHART header carries the WATCH read (hunt.js huWatch), folded or not
    const w = k === "chart" && window.huWatch ? huWatch(P) : "";
    // v7.13 (Jardey 12-31: "replace the crystal ball button ... with that bullseye 🎯"): 🎯 opens the take-profit sheet
    // for this ticker (it lives in the app: index.html tpOpenSym), market open or not. The crystal ball keeps its own pane.
    const tp = k === "chart" && P.sym ? `<button class="hw-tp" onclick="event.stopPropagation();dpTp()" aria-label="Take-profit prices">🎯</button><a class="hw-tp hw-ws" href="${dpEsc(window.parent.wsChartHref ? window.parent.wsChartHref(P.sym) : "https://my.wealthsimple.com/")}" target="_top" rel="noopener" onclick="event.stopPropagation()" aria-label="Open Wealthsimple">W</a>` : "";
    const h = `<b>${w ? `🐦‍🔥<span class="dp-lt"> PHOENIX</span>` : DP_LBL[k]}</b><span class="dp-r${w ? " dp-w" : ""}">${w || (fold ? dpEsc(dpRead(P, k)) : "")}</span><span class="dp-c">${tp}${ctl}</span>`;
    if (h0.dataset.h !== h) { h0.innerHTML = h; h0.dataset.h = h; }
    h0.onclick = mx ? null : () => dpFold(k);
  });
}
function dpSwitch(P) {
  const el = P.el.querySelector(".dp-sw"); if (!el) return;
  const h = !DP.max ? "" : `<span>SWITCH</span>` + dpVis().filter(k => k !== DP.max).map(k => `<button onclick="dpMax('${k}')">${DP_LBL[k]}</button>`).join("");
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
}
const dpShown = k => DP.on[k] && (DP.max ? DP.max === k : !DP.fold[k]);
// the 💰 NET FLOW and 🌡 VIX panes are filled only while they show
function dpDocks(P) {
  const fl = dpShown("flow");
  if (typeof FS !== "undefined") {
    FS.dock = fl;
    if (fl) { if (!FS.open) FS.P = P; fsLoad(false); fsDraw();
      if (!DP.ft) DP.ft = setInterval(() => { if (FS.dock && S.day === todayET() && !FS.gear) fsLoad(true); }, 120000); }
    else { clearInterval(DP.ft); DP.ft = null; }
  }
  if (dpShown("bargain") && typeof bgPaint === "function") {   // v6.80 💎 BARGAIN: the bot's flags, reloaded every minute while live
    bgPaint(P);
    if (!DP.bt) DP.bt = setInterval(() => { const Q = dpP(); if (Q && dpShown("bargain") && S.day === todayET()) { bgLoad(S.day); } }, 60000);
  } else if (DP.bt) { clearInterval(DP.bt); DP.bt = null; }
  if (!dpShown("bargain") && DP.on.bargain && typeof bgLoad === "function" && P.d) bgLoad(S.day);   // folded: keep its header's read fresh
  if (dpShown("gv35") && window.gvTick) gvTick(P);
  const tpw = P.el.querySelector(".tpw");   // v7.13 🎯 TAKE PROFIT pane: the app draws it (index.html tpPaneHtml), only while it shows
  if (tpw) { let h = ""; try { h = dpShown("tp") && P.sym && window.parent.tpPaneHtml ? window.parent.tpPaneHtml(P.sym) : ""; } catch (e) { h = ""; }
    if (tpw.dataset.h !== h) { tpw.innerHTML = h; tpw.dataset.h = h; } }
  const ghw = P.el.querySelector(".ghw");   // v7.30 👻 GHOST pane, drawn only while it shows
  if (ghw) { let h = ""; try { h = dpShown("gh") && window.parent.ghPaneHtml ? (dpGhCss(), window.parent.ghPaneHtml(P.sym)) : ""; } catch (e) { h = ""; }
    if (ghw.dataset.h !== h) { const y = ghw.scrollLeft; ghw.innerHTML = h; ghw.dataset.h = h; ghw.scrollLeft = y; } }
  const cbx = P.el.querySelector(".cbx");   // v6.94 🔮 CRYSTAL BALL pane, drawn only while it shows
  if (cbx) { const h = dpShown("cb") && typeof cbwPane === "function" && P.d && P.d.T && P.d.T.length ? cbwPane(P) : ""; if (cbx.dataset.h !== h) { cbx.innerHTML = h; cbx.dataset.h = h; } }   // v6.82 📐 GEXVEX 3.5 loads and draws only while it shows
  const vw = P.el.querySelector(".vxw");
  if (vw && P.d && P.d.T && P.d.T.length) {
    let h = "";
    if (dpShown("vix")) {
      const pend = !HUNT.vix[S.day], pr = huLoadVix(S.day);
      if (pend && !DP.vxw) { DP.vxw = 1; pr.then(() => { DP.vxw = 0; if (HUNT.vix[S.day]) dpDocks(P); }); }   // draw it once it arrives
      const mt = huMin(P.d, huIdx(P)), v = huVixAt(mt);
      h = v ? huVxCard(P, v, mt, true) : `<div class="dp-msg">${HUNT.vix[S.day] ? "No VIX map at this minute." : typeof SRV !== "function" || !SRV() ? "The VIX map needs the server (Settings)." : HUNT.vixAsk[S.day] === 0 ? "Couldn't load the VIX map from your server." : "Loading the VIX map…"}</div>`; }
    if (vw.dataset.h !== h && !(h && vw.contains(document.activeElement))) { vw.innerHTML = h; vw.dataset.h = h; }   // v7.11 not while you type a VIX alert level
  }
}
// keep the headers' reads and the docked panes in step with the chart (huntCard runs on every minute and redraw)
if (window.huntCard) { const hc0 = window.huntCard; window.huntCard = P => { hc0(P); if (P && P === dpP()) { dpHeads(P); dpDocks(P); if (document.body.classList.contains("dpsolo")) dpSolo(P, true); } }; }

window.dpFold = k => { if (DP.max) return; DP.fold[k] = DP.fold[k] ? 0 : 1; dpSave(); dpApply(); };
window.dpMax = k => { const was = DP.max; DP.max = k || null; dpApply(); const P = dpP(); if (!k && was && P) P.el.querySelector(`.dp[data-k="${was}"]`)?.scrollIntoView({ block: "nearest" }); };
window.dpMove = (k, dir) => {
  const peers = dpPeers(k), n = peers.indexOf(k), m = peers[n + dir]; if (n < 0 || !m) return;
  const a = DP.order.indexOf(k), c = DP.order.indexOf(m); [DP.order[a], DP.order[c]] = [DP.order[c], DP.order[a]]; dpSave(); dpApply();
};
window.dpMoveAll = (k, dir) => { const a = DP.order.indexOf(k), c = a + dir; if (a < 0 || c < 0 || c >= DP.order.length) return; [DP.order[a], DP.order[c]] = [DP.order[c], DP.order[a]]; dpSave(); dpApply(); };
window.dpSide = (k, dir) => { const cs = dpTri() ? DP_COLS : ["L", "R"], n = cs.indexOf(dpEff(k)), m = cs[n + (dir || 1)]; if (!m) return; DP.col[k] = m; dpSave(); dpApply(); };
window.dpOn = (k, on) => { if (k === "chart") return; DP.on[k] = on ? 1 : 0; if (on) DP.fold[k] = 0; dpSave(); dpApply(); };
window.dpSetHt = v => { DP.ht = v; dpSave(); dpApply(); };
window.dpSetWide = v => { DP.wide = v; dpSave(); dpApply(); };
window.dpReset = () => { Object.assign(DP, JSON.parse(JSON.stringify(DP_DEF)), { max: null }); dpSave(); dpApply(); };
window.dpMoreHtml = () => {
  const rows = DP.order.map((k, n) => `<div class="dm-p"><label><input type="checkbox"${DP.on[k] ? " checked" : ""}${k === "chart" ? " disabled" : ""} onchange="dpOn('${k}',this.checked)">${DP_LBL[k]}</label>`
    + `<button onclick="dpMoveAll('${k}',-1)" aria-label="Move up"${n === 0 ? " disabled" : ""}>▲</button><button onclick="dpMoveAll('${k}',1)" aria-label="Move down"${n === DP.order.length - 1 ? " disabled" : ""}>▼</button>`
    + `<button class="fd${DP.fold[k] ? " show" : ""}" onclick="dpFold('${k}')"${DP.max ? " disabled" : ""}>${DP.fold[k] ? "FOLDED" : "OPEN"}</button></div>`).join("");
  return `<div class="dm-s">PANES</div>${rows}`
    + `<div class="dm-r"><small>CHART HEIGHT</small>${seg([["S", "S"], ["M", "M"], ["L", "L"], ["F", "FILL"]], DP.ht, "dpSetHt")}</div>`
    + `<div class="dm-r"><small>WIDE SCREENS</small>${seg([["side", "Side by side"], ["stack", "Stacked"]], DP.wide, "dpSetWide")}</div>`
    + `<p class="dm-n">Tick a pane to show it; 🐦‍🔥 PHOENIX always shows. A pane's header: ▲ ▼ move it, ◀ ▶ move it a column, ⛶ full screen, HIDE folds it. Side by side is for tablets and computers; a phone stacks. Saved on this device. RESET PANES brings back BOT and BARGAIN on the left, both charts side by side, the crystal ball under the chart.</p>`
    + `<button class="dm-rs" onclick="dpReset()">RESET PANES</button>`;
};
let dpW0 = null;
addEventListener("resize", () => { const w = `${dpWide()}${dpTri()}`; if (w !== dpW0 || DP.ht === "F" || document.body.classList.contains("dpsolo")) { dpW0 = w; dpApply(); } });
addEventListener("keydown", e => { if (e.key === "Escape" && DP.max && !(typeof HUNT !== "undefined" && HUNT.hmOpen) && !(typeof FS !== "undefined" && FS.open)) dpMax(""); });
dpW0 = `${dpWide()}${dpTri()}`; dpApply();
