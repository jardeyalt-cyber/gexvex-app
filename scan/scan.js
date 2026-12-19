/* 🎞 DAY SCAN (v5.92): every play alert of one session, split screen.
   Top: the day's alerts (server /api/dayscan = bot dayscan.py, the stored snapshots replayed through the same play
   code as the scanners), each with a REAPER-style bar of the 25% ATR steps price reached after it.
   Bottom: the picked alert on 1-minute candles (/api/phoenix/bars): entry, each 25% ATR step (reached = coloured,
   with the minute), the play's target, best / worst / close. No stops: every alert runs to the close. */
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
const LSset = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const SRV = (() => { const u = LS("gexvex_server", "").trim().replace(/\s+/g, "").replace(/^(?:https?:\/*)+/i, "").replace(/[\/?#].*$/, "").toLowerCase();
  return u ? { u: "https://" + u, k: LS("gexvex_server_key", "").trim() } : null; })();
const api = (p, q = "") => `${SRV.u}${p}?key=${encodeURIComponent(SRV.k)}${q}`;
const CONF = [["56", "5-6/6", a => (a.net || 0) >= 5], ["4", "4+", a => (a.net || 0) >= 4], ["all", "ALL", () => true]];
const SIDES = [["all", "BOTH"], ["LONG", "▲ LONG"], ["SHORT", "▼ SHORT"]];
const S = { day: null, data: null, conf: LS("scan_conf", "56"), side: LS("scan_side", "all"), sel: null, bars: {}, timer: null, chart: null };
const key = a => `${a.sym}|${a.side}|${a.ts}`;
const f2 = x => x == null ? "–" : (+x).toFixed(2);
const sgn = x => x == null ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(2);
const pct = k => `${k * 25}%`;
const dd = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "";
const etOff = t => { const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" }).formatToParts(new Date(t * 1000)).find(x => x.type === "timeZoneName");
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(p ? p.value : ""); return m ? (+m[1]) * 3600 + Math.sign(+m[1]) * (+(m[2] || 0)) * 60 : -18000; };

function back() { if (window.parent !== window) { try { window.parent.postMessage({ gexvex: "studio-close" }, location.origin); return; } catch (e) {} } location.href = "../"; }
$("#back").onclick = back;

/* ---------------- data ---------------- */
async function load(day, quiet) {
  clearTimeout(S.timer);
  if (!SRV || !SRV.k) { $("#top").innerHTML = `<div class="msg">Set your server in ⚙ SETTINGS first: the day scan is built on the server from its stored snapshots.</div>`; return; }
  if (!quiet) $("#top").innerHTML = `<div class="msg">Loading ${esc(day ? dd(day) : "the latest day")}…</div>`;
  let r, j;
  try { r = await fetch(api("/api/dayscan", day ? `&date=${day}` : ""), { cache: "no-store" }); j = await r.json(); }
  catch (e) {
    // The server answers an unknown route with a bare 404 the browser can't read, so a server that is up but
    // not yet on the day-scan build looks like a network error. Ask /api/ping to tell the two apart.
    let up = false;
    try { up = (await fetch(api("/api/ping"), { cache: "no-store" })).ok; } catch (e2) {}
    $("#top").innerHTML = up
      ? `<div class="msg">DAY SCAN is on the server's next update. It goes live after the 4:20 PM ET server restart (1:20 PM your time); nothing to do on your side.</div>`
      : `<div class="msg">Can't reach the server (${esc(e.message || e)}).</div>`;
    S.timer = setTimeout(() => load(day, true), 60000);
    return;
  }
  if (j.days) S.days = j.days;
  S.day = j.date || day;
  if (r.status === 202) {
    paintDays();
    $("#top").innerHTML = `<div class="msg">Building ${esc(dd(S.day))} from the stored snapshots. The first time takes about a minute; after that the day opens at once.</div>`;
    S.timer = setTimeout(() => load(S.day, true), 4000); return;
  }
  if (!r.ok) { paintDays(); $("#top").innerHTML = `<div class="msg">${esc(j.error || "No scan for that day")}.</div>`; return; }
  S.data = j;
  paint();
  if (j.live || j.building) S.timer = setTimeout(() => load(S.day, true), j.building ? 8000 : 60000);
}

async function bars(sym, day, live) {
  const k = `${sym}|${day}`, hit = S.bars[k];
  if (hit && (!live || Date.now() - hit.at < 60000)) return hit.b;
  try {
    const r = await fetch(api("/api/phoenix/bars", `&sym=${encodeURIComponent(sym)}&date=${day}`), { cache: "no-store" });
    const j = r.ok ? await r.json() : null;
    const b = (j && j.bars) || [];
    S.bars[k] = { at: Date.now(), b };
    return b;
  } catch (e) { return hit ? hit.b : []; }
}

/* ---------------- top pane ---------------- */
function list() {
  const f = (CONF.find(c => c[0] === S.conf) || CONF[0])[2];
  return ((S.data && S.data.alerts) || []).filter(a => f(a) && (S.side === "all" || a.side === S.side));
}
function paintDays() {
  const live = S.data && S.data.live ? S.data.date : null;
  $("#days").innerHTML = `<span class="lbl">DAY</span>` + (S.days || []).slice(0, 12).map(d =>
    `<button class="chip${d === S.day ? " on" : ""}${d === live ? " live" : ""}" data-day="${d}">${d === live ? "● LIVE " : ""}${dd(d)}</button>`).join("");
  $("#days").querySelectorAll("[data-day]").forEach(b => b.onclick = () => { S.sel = null; load(b.dataset.day); });
}
function paintFilt() {
  const all = (S.data && S.data.alerts) || [];
  $("#filt").innerHTML = `<span class="lbl">CONFLUENCE</span>` + CONF.map(([k, nm, f]) =>
    `<button class="chip${S.conf === k ? " on" : ""}" data-c="${k}">${nm} <i>${all.filter(f).length}</i></button>`).join("") +
    `<span class="lbl" style="margin-left:6px">SIDE</span>` + SIDES.map(([k, nm]) => `<button class="chip${S.side === k ? " on" : ""}" data-s="${k}">${nm}</button>`).join("");
  $("#filt").querySelectorAll("[data-c]").forEach(b => b.onclick = () => { S.conf = b.dataset.c; LSset("scan_conf", S.conf); paint(); });
  $("#filt").querySelectorAll("[data-s]").forEach(b => b.onclick = () => { S.side = b.dataset.s; LSset("scan_side", S.side); paint(); });
}
function tags(a) {
  const lv = a.net >= 6 ? "max" : a.net >= 5 ? "hi" : "";
  return `<span class="tag ${lv}">${a.net != null ? a.net : "?"}/6 ${esc(a.level || "")}</span>` +
    (a.fire === "RICH" || a.iv === "RICH" ? `<span class="tag rich">IV RICH</span>` : a.iv ? `<span class="tag">IV ${esc(a.iv)}</span>` : "") +
    (a.pick ? `<span class="tag pick">PICK</span>` : "");
}
function bar(a) {
  const n = (a.steps || []).length, sh = a.side === "SHORT";
  const segs = [1, 2, 3, 4].map(k => `<b class="${n >= k ? (k === 4 && n > 4 ? "on x" : "on") : ""}"></b>`).join("");
  const best = a.mfe == null ? "no price" : `<b>${sgn(a.mfe)}</b> ATR`;
  return `<div class="stp"><div class="trk${sh ? " sh" : ""}">${segs}</div><small>${n ? `<b>${pct(n)}</b> · ` : "best "}${best}</small></div>`;
}
function paint() {
  paintDays(); paintFilt();
  const d = S.data, L = list(), all = d.alerts || [];
  const live = d.live ? ` · ● LIVE, updates every minute` : "";
  $("#stamp").textContent = `${dd(d.date)} · ${all.length} alerts${d.live ? " · live" : ""}`;
  if (!L.some(a => key(a) === S.sel)) S.sel = L.length ? key(L[0]) : null;
  const s1 = L.filter(a => a.steps.length >= 1).length, s2 = L.filter(a => a.steps.length >= 2).length,
    s4 = L.filter(a => a.steps.length >= 4).length, tg = L.filter(a => a.tgt_hm).length;
  const sum = L.length ? `<div class="sum"><b>${L.length}</b> alert${L.length > 1 ? "s" : ""} · reached 25% ATR <b>${s1}</b> · 50% <b>${s2}</b> · 100% <b>${s4}</b> · target <b>${tg}</b>${live}<br>No stops: each alert runs to the close. Steps are 25% of the daily ATR from the entry${L.some(a => a.atr_est) ? " (~ = no ATR on file, 1.5% of price used)" : ""}.</div>` : "";
  const empty = !L.length ? `<div class="msg">No ${esc((CONF.find(c => c[0] === S.conf) || CONF[0])[1])} alerts ${S.side !== "all" ? esc(S.side.toLowerCase()) + " " : ""}on ${esc(dd(d.date))}. ${all.length ? `${all.length} alert${all.length > 1 ? "s" : ""} went off at every level:` : ""}</div>` +
    (all.length && S.conf !== "all" ? `<div class="msg" style="padding-top:0"><button class="chip" id="showAll">SHOW ALL ${all.length}</button></div>` : "") : "";
  $("#top").innerHTML = sum + empty + L.map(a => `<button class="row${key(a) === S.sel ? " sel" : ""}" data-k="${esc(key(a))}">
    <span class="t">${esc(a.hm)}</span>
    <span class="m"><div class="s">${esc(a.sym)} <span class="${a.side === "LONG" ? "up" : "dn"}">${a.side === "LONG" ? "▲" : "▼"}</span>${tags(a)}</div>
      <div class="d">in ${f2(a.entry)} · ATR ${f2(a.atr)}${a.atr_est ? "~" : ""}${a.tgt != null ? ` · ${a.tkind === "NODE" ? "node" : "tgt"} ${a.tgt}${a.tgt_hm ? " ✓" + a.tgt_hm : ""}` : ""}</div></span>
    ${bar(a)}</button>`).join("");
  $("#showAll")?.addEventListener("click", () => { S.conf = "all"; LSset("scan_conf", "all"); paint(); });
  $("#top").querySelectorAll(".row").forEach(b => b.onclick = () => pick(b.dataset.k));
  showSel();
}
function pick(k) {
  S.sel = k;
  $("#top").querySelectorAll(".row").forEach(b => b.classList.toggle("sel", b.dataset.k === k));
  showSel();
}

/* ---------------- bottom pane ---------------- */
function mkChart() {
  if (S.chart) return S.chart;
  if (!window.LightweightCharts) return null;
  const el = $("#chart");
  const ch = LightweightCharts.createChart(el, {
    autoSize: true, layout: { background: { color: "#000" }, textColor: "#94a3b8", fontFamily: "Roboto Mono, monospace", fontSize: 13 },
    grid: { vertLines: { color: "#0b1220" }, horzLines: { color: "#0b1220" } },
    rightPriceScale: { borderColor: "#1d283b", scaleMargins: { top: 0.08, bottom: 0.06 } },
    timeScale: { borderColor: "#1d283b", timeVisible: true, secondsVisible: false, rightOffset: 4 },
    crosshair: { mode: 0 }, handleScale: { mouseWheel: true, pinch: true }, handleScroll: true,
  });
  const cs = ch.addCandlestickSeries({ upColor: "#22d3ee", downColor: "#a855f7", borderVisible: false, wickUpColor: "#22d3ee", wickDownColor: "#a855f7", priceLineVisible: false, lastValueVisible: false });
  S.chart = { ch, cs, lines: [] };
  return S.chart;
}
async function showSel() {
  const a = ((S.data && S.data.alerts) || []).find(x => key(x) === S.sel);
  const sh = a && a.side === "SHORT";
  if (!a) { $("#chead").innerHTML = `<small>Pick an alert above.</small>`; $("#steps").innerHTML = ""; if (S.chart) S.chart.cs.setData([]); return; }
  $("#chead").innerHTML = `<span class="s">${esc(a.sym)} <span class="${sh ? "dn" : "up"}">${sh ? "▼ SHORT" : "▲ LONG"}</span></span>
    <small>${esc(a.hm)} ET · in ${f2(a.entry)} · ATR ${f2(a.atr)} (25% = ${a.atr ? f2(a.atr * 0.25) : "–"})${a.plays && a.plays.length ? " · " + esc(a.plays.join(" · ")) : ""}</small>`;
  const n = a.steps.length, cards = [];
  cards.push(`<div class="sc"><small>ENTRY ${esc(a.hm)}</small><b>${f2(a.entry)}</b></div>`);
  (a.lv || []).forEach((p, i) => { const hit = i < n; if (!(i < 4 || i === n - 1 || i === n)) return;
    cards.push(`<div class="sc ${hit ? "hit" : "miss"}${sh ? " sh" : ""}"><small>${pct(i + 1)} ATR ${f2(p)}</small><b>${hit ? "✓ " + esc(a.steps[i]) : "–"}</b></div>`); });
  cards.push(`<div class="sc"><small>BEST</small><b class="pos">${sgn(a.mfe)} ATR</b></div>`);
  cards.push(`<div class="sc"><small>WORST</small><b class="${(a.mae || 0) < 0 ? "neg" : ""}">${sgn(a.mae)} ATR</b></div>`);
  cards.push(`<div class="sc"><small>CLOSE</small><b class="${(a.close || 0) >= 0 ? "pos" : "neg"}">${sgn(a.close)} ATR</b></div>`);
  if (a.tgt != null) cards.push(`<div class="sc${a.tgt_hm ? " hit" + (sh ? " sh" : "") : " miss"}"><small>${a.tkind === "NODE" ? "NODE" : "TARGET"} ${esc(a.tgt)}</small><b>${a.tgt_hm ? "✓ " + esc(a.tgt_hm) : "–"}</b></div>`);
  if (a.contract) { const c = a.contract; cards.push(`<div class="sc"><small>CONTRACT</small><b>${esc(dd(c.exp))} ${esc(c.strike)}${esc(c.type)} $${f2(c.mid)}</b></div>`); }
  $("#steps").innerHTML = cards.join("");
  const C = mkChart();
  if (!C) return;
  const want = S.sel, b = await bars(a.sym, S.data.date, S.data.live);
  if (S.sel !== want) return;
  // Massive's bars for a day now start the evening before (overnight session from 8-9 PM ET), so the session
  // comes from the scan's own date, not from the first bar.
  const off = etOff(a.ts);
  let data = b.map(x => ({ time: x.t + off, open: x.o, high: x.h, low: x.l, close: x.c }));
  const D = S.data.date, open = Date.UTC(+D.slice(0, 4), +D.slice(5, 7) - 1, +D.slice(8, 10), 9, 30) / 1000;
  data = data.filter(x => x.time >= open && x.time < open + 390 * 60);
  C.cs.setData(data);
  C.lines.forEach(l => C.cs.removePriceLine(l)); C.lines = [];
  const L = (price, color, title, style = 0, w = 1) => C.lines.push(C.cs.createPriceLine({ price, color, lineWidth: w, lineStyle: style, axisLabelVisible: true, title }));
  if (a.entry != null) L(a.entry, "#e5e7eb", `IN ${a.hm}`, 2, 1);
  const showK = i => i < 4 || i === n - 1 || i === n;   // 25-100% always, then the highest step reached and the next one
  (a.lv || []).forEach((p, i) => { if (!showK(i)) return; const hit = i < n; L(p, hit ? (sh ? "#a855f7" : "#22d3ee") : "#334155", `${pct(i + 1)}${hit ? " ✓" + a.steps[i] : ""}`, hit ? 0 : 1, hit ? 2 : 1); });
  if (a.tgt != null && !(a.lv || []).some(p => Math.abs(p - a.tgt) < 1e-6)) L(a.tgt, "#f59e0b", `${a.tkind === "NODE" ? "NODE" : "TGT"} ${a.tgt}`, 2, 1);
  const m0 = a.ts - a.ts % 60 + off, mk = [{ time: m0, position: sh ? "aboveBar" : "belowBar", color: "#facc15", shape: sh ? "arrowDown" : "arrowUp", text: "IN" }];
  const atMin = hm => { const [h, m] = hm.split(":").map(Number); return open + ((h * 60 + m) - 570) * 60; };
  a.steps.forEach((hm, i) => showK(i) && mk.push({ time: atMin(hm), position: sh ? "belowBar" : "aboveBar", color: sh ? "#a855f7" : "#22d3ee", shape: "circle", text: pct(i + 1) }));
  ((S.data.alerts) || []).filter(x => x.sym === a.sym && key(x) !== S.sel).forEach(x => mk.push({ time: x.ts - x.ts % 60 + off, position: x.side === "SHORT" ? "aboveBar" : "belowBar", color: "#475569", shape: x.side === "SHORT" ? "arrowDown" : "arrowUp" }));
  const times = new Set(data.map(x => x.time));
  C.cs.setMarkers(mk.filter(x => times.has(x.time)).sort((p, q) => p.time - q.time));
  refocus(C);
  if (!data.length) $("#chead").insertAdjacentHTML("beforeend", `<small class="neg"> · no 1-min bars from the server for this day</small>`);
}
/* v6.02: each play opens zoomed to its own candles. A pinch or drag on the price axis turns the chart's auto price range off,
   and it stayed off for the next play (a $180 stock after a $680 one sat far off screen), so every switch turns it back on and
   fits the day's bars; once more after the next frame, in case the pane was still being laid out. */
function refocus(C) {
  const go = () => { C.ch.priceScale("right").applyOptions({ autoScale: true }); C.ch.timeScale().resetTimeScale(); C.ch.timeScale().fitContent(); };
  go(); requestAnimationFrame(go);
}

/* ---------------- split grip + keys ---------------- */
(() => {
  const g = $("#grip"), root = document.documentElement;
  const set = px => { const h = Math.max(90, Math.min(window.innerHeight - 200, px)); root.style.setProperty("--top", h + "px"); return h; };
  const sv = +LS("scan_top_px", 0); if (sv) set(sv);
  let y0 = null, h0 = 0;
  g.addEventListener("pointerdown", e => { y0 = e.clientY; h0 = $("#top").getBoundingClientRect().height; g.setPointerCapture(e.pointerId); });
  g.addEventListener("pointermove", e => { if (y0 != null) set(h0 + e.clientY - y0); });
  const end = () => { if (y0 == null) return; y0 = null; LSset("scan_top_px", String(Math.round($("#top").getBoundingClientRect().height))); };
  g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
  document.addEventListener("keydown", e => {
    if (e.target.closest && e.target.closest("input,textarea")) return;
    if (e.key === "Escape") return back();
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const L = list(), i = L.findIndex(a => key(a) === S.sel); if (!L.length) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(L.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
    pick(key(L[j])); $("#top").querySelector(".row.sel")?.scrollIntoView({ block: "nearest" });
  });
})();

load(new URLSearchParams(location.search).get("date") || null);
