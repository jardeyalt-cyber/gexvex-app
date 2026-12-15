/* 🔥 PHOENIX ALERTS page (v5.81): pick a strategy or build one, pick a ticker / list / ALL and the days, BACKTEST:
   every fire on every day with what price did next, tap a fire to replay that day with the rails and the fires marked,
   then 🔔 ARM it live (saved to the server as 🎯 MY ALERTS rules; the bot runs the same rules on the live map). */
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
const SRV = (() => { const u = LS("gexvex_server", "").trim().replace(/\s+/g, "").replace(/^(?:https?:\/*)+/i, "").replace(/[\/?#].*$/, "").toLowerCase();
  return u ? { u: "https://" + u, k: LS("gexvex_server_key", "").trim() } : null; })();
const api = (p, q = "") => `${SRV.u}${p}?key=${encodeURIComponent(SRV.k)}${q}`;
const LISTS = (() => { try { const l = JSON.parse(LS("gexvex_lists", "null")); return Array.isArray(l) ? l.filter(x => x && x.name && Array.isArray(x.t)) : []; } catch (e) { return []; } })();
const QUICK = ["SPY", "QQQ", "IWM", "NVDA", "TSLA", "AAPL", "MSFT", "META", "AMZN", "AMD"];
const OPT = { pct: [20, 30, 50, 100, 200], mins: [5, 15, 30], share: [10, 25, 50], wshare: [50, 70, 80, 100], dist: [0.25, 0.5, 1, 2],
  which: [["king", "♛ KING"], ["ceiling", "▲ CEILING"], ["floor", "▼ FLOOR"]], level: [["king", "♛ KING"], ["ceiling", "▲ CEIL"], ["floor", "▼ FLOOR"], ["flip", "γ FLIP"]], cool: [0, 5, 15, 30, 60] };
const S = { pre: "king", rules: [], cool: 15, scope: { t: "SPY" }, days: new Set(), res: null, sel: null, running: false, prog: [0, 0], err: "", armed: null, armMsg: "", building: "" };
const clone = o => JSON.parse(JSON.stringify(o));
function setPreset(id) { const P = PH_PRESETS.find(x => x.id === id); S.pre = id; S.rules = clone(P.rules); }
setPreset("king");

/* ---------------- data: bundled days (orbs/data) + the server's days ---------------- */
let STORE = {}, SD = { days: [], live: null, syms: {} };
const DCACHE = new Map();   // sym|day -> promise of the packed day (last 24 kept)
const storedHas = (sym, day) => (STORE[sym] || []).includes(day);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function boot() {
  try { STORE = await fetch("../orbs/data/index.json").then(r => r.json()); } catch (e) { STORE = {}; }
  if (SRV) {
    try { const j = await fetch(api("/api/phoenix/days"), { cache: "no-store" }).then(r => r.ok ? r.json() : null); if (j) { SD.days = j.days || []; SD.live = j.live || null; } } catch (e) {}
    try { const j = await fetch(api("/api/phoenix/index"), { cache: "no-store" }).then(r => r.ok ? r.json() : null); if (j && j.date) { SD.live = j.date; SD.syms[j.date] = j.syms || []; if (!SD.days.includes(j.date)) SD.days.push(j.date); } } catch (e) {}
  }
  armedLoad();
  draw();
}
function allDays() { const d = new Set(SD.days); for (const v of Object.values(STORE)) v.forEach(x => d.add(x)); return [...d].sort(); }
async function serverSyms(day) {
  if (SD.syms[day]) return SD.syms[day];
  if (!SRV) return [];
  for (let n = 0; n < 40; n++) {
    const r = await fetch(api("/api/phoenix", `&date=${day}`), { cache: "no-store" });
    if (r.status === 202) { S.building = day; draw(); await sleep(4000); continue; }
    S.building = "";
    const j = r.ok ? await r.json() : null; return (SD.syms[day] = (j && j.syms) || []);
  }
  return [];
}
async function symsFor(day) {
  const st = Object.keys(STORE).filter(s => STORE[s].includes(day));
  const sv = SD.days.includes(day) && !(st.length && day < (SD.live || "9")) ? await serverSyms(day) : [];
  return [...new Set([...st, ...sv])].filter(s => s !== "SPX" && s !== "VIX").sort();
}
function loadDay(sym, day) {
  const key = sym + "|" + day;
  if (!DCACHE.has(key)) {
    const p = (async () => {
      if (storedHas(sym, day)) return fetch(`../orbs/data/${sym}/${day}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
      if (!SRV) throw new Error("no server");
      const live = day === SD.live;
      for (let n = 0; n < 40; n++) {
        const r = await fetch(api("/api/phoenix", `&sym=${encodeURIComponent(sym)}${live ? "" : "&date=" + day}`), { cache: live ? "no-store" : "default" });
        if (r.status === 202) { S.building = day; draw(); await sleep(4000); continue; }
        S.building = "";
        if (!r.ok) throw new Error(r.status); return r.json();
      }
      throw new Error("server still building " + day);
    })();
    p.catch(() => DCACHE.delete(key));
    DCACHE.set(key, p);
    while (DCACHE.size > 24) DCACHE.delete(DCACHE.keys().next().value);
  }
  return DCACHE.get(key);
}
function scopeSyms(daySyms) {
  if (S.scope.all) return daySyms;
  if (S.scope.list) { const L = LISTS.find(x => x.name === S.scope.list); return L ? L.t.map(x => x.toUpperCase()).filter(x => daySyms.includes(x)) : []; }
  return daySyms.includes(S.scope.t) ? [S.scope.t] : [];
}

/* ---------------- backtest ---------------- */
async function run() {
  if (S.running || !S.rules.length) return;
  const days = (S.days.size ? [...S.days] : allDays()).sort();
  const rules = S.rules.map(r => ({ ...r, cool: S.cool }));
  S.running = true; S.err = ""; S.sel = null; S.res = { fires: [], scanned: 0, days, rules, noData: [] }; S.prog = [0, 0]; draw();
  try {
    const jobs = [];
    for (const day of days) { const ss = scopeSyms(await symsFor(day)); if (!ss.length) S.res.noData.push(day); ss.forEach(s => jobs.push([s, day])); }
    S.prog = [0, jobs.length]; draw();
    let i = 0;
    const worker = async () => {
      while (i < jobs.length) {
        const [sym, day] = jobs[i++];
        try {
          const d = await loadDay(sym, day), r = phReplay(d, rules, sym);
          for (const f of r.fires) S.res.fires.push({ ...f, sym, day, ...phAfter(r.rows, f) });
          S.res.scanned++;
        } catch (e) { S.err = `${sym} ${day}: ${e.message}`; }
        S.prog[0]++; if (S.prog[0] % 4 === 0 || S.prog[0] === S.prog[1]) draw();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    S.res.fires.sort((a, b) => (b.day + String(b.m).padStart(4, "0")).localeCompare(a.day + String(a.m).padStart(4, "0")));
  } catch (e) { S.err = e.message; }
  S.running = false; draw();
}

/* ---------------- arming live (🎯 MY ALERTS rules on the server) ---------------- */
async function rulesApi(body) {
  const r = await fetch(api("/api/rules"), body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `server said ${r.status}`); return j.rules || [];
}
async function armedLoad() { if (!SRV) return; try { S.armed = await rulesApi(); } catch (e) { S.armMsg = `Couldn't read your alerts: ${e.message}`; } draw(); }
async function arm() {
  if (!SRV) { S.armMsg = "Set up the live server in Settings first: alerts come from it."; draw(); return; }
  try {
    const cur = await rulesApi(), sc = S.scope, sym = sc.all ? "ALL" : sc.list ? "LIST" : sc.t, base = Date.now().toString(36);
    const add = S.rules.map((r, i) => ({ id: "p" + base + i, sym, kind: r.kind, p: { ...r.p, ...(sc.list ? { list: sc.list } : {}) }, cool: S.cool, on: true }));
    S.armed = await rulesApi({ rules: [...cur, ...add] });
    S.armMsg = `🔔 Armed: ${sym === "LIST" ? "list " + sc.list : sym} · ${S.rules.map(phDesc).join(" + ")}. They push to your phone like 🎯 MY ALERTS.`;
  } catch (e) { S.armMsg = `Not armed: ${e.message}`; }
  draw();
}
async function disarm(id) { try { const cur = await rulesApi(); S.armed = await rulesApi({ rules: cur.filter(r => r.id !== id) }); S.armMsg = "Removed."; } catch (e) { S.armMsg = `Not removed: ${e.message}`; } draw(); }
async function toggleArm(id) { try { const cur = await rulesApi(); S.armed = await rulesApi({ rules: cur.map(r => r.id === id ? { ...r, on: !r.on } : r) }); } catch (e) { S.armMsg = e.message; } draw(); }

/* ---------------- drawing ---------------- */
const chip = (on, attrs, txt, cls = "") => `<button class="chip ${cls}${on ? " on" : ""}" ${attrs}>${txt}</button>`;
const pc = (x, d = 2) => x == null ? "–" : `<span class="${x > 0 ? "pos" : x < 0 ? "neg" : ""}">${x > 0 ? "+" : ""}${x.toFixed(d)}%</span>`;
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
function prmRow(ri, key, label, opts, cur, fmt = v => v) {
  return `<div class="prm"><span>${label}</span>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, fmt(o)]; return chip(String(v) === String(cur), `data-p="${ri}|${key}|${v}"`, l); }).join("")}</div>`;
}
function ruleBox(r, ri) {
  const p = r.p; let h = "";
  if (r.kind === "ph_grow") h = prmRow(ri, "pct", "GROWS", OPT.pct, p.pct, v => `+${v}%`) + prmRow(ri, "mins", "IN", OPT.mins, p.mins, v => `${v} MIN`) + prmRow(ri, "share", "MIN SIZE", OPT.share, p.share, v => `${v}% K`);
  if (r.kind === "ph_wbk") h = prmRow(ri, "share", "REACHES", OPT.wshare, p.share, v => `${v}% K`);
  if (r.kind === "ph_rail") h = prmRow(ri, "which", "RAIL", OPT.which, p.which);
  if (r.kind === "ph_near") h = prmRow(ri, "level", "LEVEL", OPT.level, p.level) + prmRow(ri, "dist", "WITHIN", OPT.dist, p.dist, v => `$${v}`);
  if (r.kind === "ph_cross") h = prmRow(ri, "level", "LEVEL", OPT.level, p.level);
  return `<div class="rule"><div class="rh"><span>${PH_KINDS[r.kind]}</span><span><i>${esc(phDesc(r))}</i> <button class="x" data-rm="${ri}">✕</button></span></div>${h}</div>`;
}
function left() {
  const days = allDays(), lists = LISTS.map(l => chip(S.scope.list === l.name, `data-list="${esc(l.name)}"`, "☰ " + esc(l.name), "y"));
  const known = new Set([...Object.keys(STORE), ...Object.values(SD.syms).flat()]);
  const quick = QUICK.filter(t => known.has(t) || !known.size);
  const pick = S.scope.t && !quick.includes(S.scope.t) ? [S.scope.t] : [];
  return `<div class="sh">① STRATEGY <small>one tap, then tune it in ②</small></div>
  <div class="box"><div class="pre">${PH_PRESETS.map(P => `<button class="${S.pre === P.id ? "on" : ""}" data-pre="${P.id}"><b>${P.nm}</b><small>${esc(P.ds)}</small></button>`).join("")}</div></div>
  <div class="sh">② ALERT <small>fires when any line is true</small></div>
  <div class="box">${S.rules.map(ruleBox).join("") || `<div class="note">No lines. Add one below or pick a strategy.</div>`}
   <div class="lbl">＋ ADD A LINE</div><div class="chips">${Object.entries(PH_KINDS).map(([k, l]) => chip(false, `data-add="${k}"`, "＋ " + l)).join("")}</div>
   <div class="lbl">COOL-DOWN (same as live)</div><div class="chips">${OPT.cool.map(c => chip(S.cool === c, `data-cool="${c}"`, c ? c + " MIN" : "OFF")).join("")}</div></div>
  <div class="sh">③ TICKERS</div>
  <div class="box"><div class="chips">${[...quick, ...pick].map(t => chip(S.scope.t === t, `data-tk="${t}"`, t)).join("")}${chip(!!S.scope.all, `data-all="1"`, "ALL ▸", "y")}</div>
   ${lists.length ? `<div class="lbl">YOUR LISTS</div><div class="chips">${lists.join("")}</div>` : ""}
   ${S.scope.all ? `<div class="note">ALL = every ticker PHOENIX has that day (about 80). A backtest over many days loads a lot: pick a few days.</div>` : ""}</div>
  <div class="sh">④ DAYS <small>${days.length} stored${SRV ? "" : " · server not set: only the bundled Dec 2-11"}</small></div>
  <div class="box"><div class="chips">${chip(!S.days.size, `data-days="all"`, "ALL DAYS", "y")}${days.map(d => chip(S.days.has(d), `data-day="${d}"`, d.slice(5).replace("-", "/") + (d === SD.live ? " 🔴" : ""))).join("")}</div>
   <button class="go" id="run" ${S.running || !S.rules.length ? "disabled" : ""}>${S.running ? `RUNNING ${S.prog[0]}/${S.prog[1]}…` : "▶ BACKTEST"}</button>
   ${S.running && S.prog[1] ? `<div class="bar"><i style="width:${(S.prog[0] / S.prog[1] * 100).toFixed(0)}%"></i></div>` : ""}
   ${S.building ? `<div class="note">The server is building ${esc(S.building)} from its snapshots (about 20 s, once per day)…</div>` : ""}</div>
  <div class="sh">⑤ ARM LIVE <small>pushes to your phone</small></div>
  <div class="box"><button class="arm" id="arm" ${S.rules.length ? "" : "disabled"}>🔔 ARM ON ${S.scope.all ? "ALL" : S.scope.list ? "☰ " + esc(S.scope.list) : esc(S.scope.t)} · ${S.rules.length} LINE${S.rules.length === 1 ? "" : "S"}</button>
   ${S.armMsg ? `<div class="note">${esc(S.armMsg)}</div>` : ""}${armedList()}</div>`;
}
function armedList() {
  const ph = (S.armed || []).filter(r => /^ph_/.test(r.kind));
  if (!ph.length) return `<div class="note">${SRV ? "No PHOENIX alerts armed yet." : "Set up the live server in Settings to arm alerts."}</div>`;
  return `<div class="lbl">ARMED PHOENIX ALERTS</div><div class="armed">${ph.map(r => `<div class="row ${r.on ? "" : "off"}"><span><b>${esc(r.sym === "LIST" ? "☰ " + (r.p.list || "") : r.sym)}</b> · ${esc(phDesc(r))} · ${r.cool} min</span><span><button class="x" data-tog="${r.id}">${r.on ? "⏸" : "▶"}</button> <button class="x" data-dis="${r.id}">✕</button></span></div>`).join("")}</div>`;
}
function right() {
  const R = S.res;
  if (!R) return `<div class="sh">⑥ RESULTS</div><div class="msg">Pick a strategy, a ticker and days, then ▶ BACKTEST. Every fire shows with what price did 15 / 30 / 60 min later. Tap one to replay that day.</div>`;
  const F = R.fires, tdays = R.scanned || 0;
  const sums = R.rules.map((r, ri) => {
    const f = F.filter(x => x.ri === ri), t30 = f.map(x => x.t30).filter(x => x != null), rc = f.filter(x => x.reach != null);
    return `<div class="lbl">${esc(PH_KINDS[r.kind])} · ${esc(phDesc(r))}</div><div class="sum">
      <div><small>FIRES</small><b>${f.length}</b></div><div><small>PER TICKER-DAY</small><b>${tdays ? (f.length / tdays).toFixed(1) : "–"}</b></div>
      <div><small>TOWARD LEVEL +30m</small><b>${t30.length ? pc(avg(t30), 3) : "–"}</b></div><div><small>MOVED TOWARD</small><b>${t30.length ? Math.round(t30.filter(x => x > 0).length / t30.length * 100) + "%" : "–"}</b></div>
      <div><small>REACHED ≤60m</small><b>${rc.length ? Math.round(rc.filter(x => x.reach).length / rc.length * 100) + "%" : "–"}</b></div></div>`;
  }).join("");
  const rows = F.slice(0, 400).map((f, i) => `<tr class="f${S.sel === i ? " sel" : ""}" data-f="${i}"><td>${f.day.slice(5).replace("-", "/")} ${phHM(f.m)}</td><td><b>${f.sym}</b></td><td class="tx">${esc(f.txt)}</td>
    <td class="n">${pc(f.t15 ?? f.m15)}</td><td class="n">${pc(f.t30 ?? f.m30)}</td><td class="n">${pc(f.t60 ?? f.m60)}</td><td class="n">${f.reach == null ? "" : f.reach ? "✓" : "✗"}</td></tr>`).join("");
  return `<div class="sh">⑥ RESULTS <small>${R.days.length} day${R.days.length === 1 ? "" : "s"} · ${tdays} ticker-days · ${F.length} fires${S.running ? " · running" : ""}</small></div>
   <div class="box">${sums}
   <div class="note"><b>How to read it:</b> moves are toward the alert's level (the new rail, the pop strike, the level crossed or neared): + means price went toward it. Lines without a level show the raw move. ✓ = price touched the level within 60 min. Cool-down applies like live.${R.noData.length ? ` No map for this scope on ${R.noData.map(d => d.slice(5)).join(", ")}.` : ""}${S.err ? ` Last error: ${esc(S.err)}.` : ""}</div>
   ${F.length ? `<div class="lbl">EVERY FIRE · newest first${F.length > 400 ? " (first 400)" : ""} · tap to replay</div><div class="tw"><table><tr><th>DAY TIME</th><th>TICKER</th><th>ALERT</th><th>+15m</th><th>+30m</th><th>+60m</th><th>HIT</th></tr>${rows}</table></div>` : `<div class="note">No fires in this backtest.</div>`}</div>
   <div class="sh" id="dayh">⑦ DAY REPLAY <small>${S.sel != null && F[S.sel] ? `${F[S.sel].sym} ${F[S.sel].day}` : "tap a fire"}</small></div>
   <div id="chart"></div><div class="leg"><span><b style="background:#e5e7eb"></b>price</span><span><b style="background:var(--gold)"></b>♛ King</span><span><b style="background:var(--neg)"></b>▲ ceiling</span><span><b style="background:var(--pos)"></b>▼ floor</span><span><b style="background:var(--fl)"></b>γ flip</span><span>🔔 fires</span></div>`;
}
let CH = null;
function draw() {
  const app = $("#app"), sc = [...document.querySelectorAll(".col")].map(e => e.scrollTop), top = $("main").scrollTop;
  app.innerHTML = `<div class="grid"><div class="col">${left()}</div><div class="col">${right()}</div></div>`;
  document.querySelectorAll(".col").forEach((e, i) => { if (sc[i]) e.scrollTop = sc[i]; }); $("main").scrollTop = top;
  $("#stamp").textContent = `${allDays().length} days · ${SRV ? "server " + (SD.live ? "live " + SD.live.slice(5) : "on") : "bundled only"}`;
  if (S.res && S.sel != null) dayChart(S.res.fires[S.sel]);
}
async function dayChart(f) {
  const el = $("#chart"); if (!el || !f || typeof LightweightCharts === "undefined") return;
  const d = await loadDay(f.sym, f.day), r = phReplay(d, S.res.rules, f.sym);
  const [y, mo, dd] = f.day.split("-").map(Number), T = m => Date.UTC(y, mo - 1, dd) / 1000 + m * 60;
  if (CH) { try { CH.remove(); } catch (e) {} }
  CH = LightweightCharts.createChart(el, { layout: { background: { color: "#000" }, textColor: "#94a3b8", fontFamily: "Roboto Mono" }, grid: { vertLines: { color: "#0b1220" }, horzLines: { color: "#0b1220" } },
    rightPriceScale: { borderColor: "#1d283b" }, timeScale: { borderColor: "#1d283b", timeVisible: true, secondsVisible: false }, width: el.clientWidth, height: el.clientHeight });
  const line = (color, w = 1, style = 0) => CH.addLineSeries({ color, lineWidth: w, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  const px = line("#e5e7eb", 2), K = line("#f59e0b", 2), C = line("#f87171"), Fl = line("#4ade80"), X = line("#fb923c", 1, 2);
  px.setData(r.rows.map(x => ({ time: T(x.m), value: x.spot })));
  const rl = key => r.rails.map(x => x[key] == null ? { time: T(x.m) } : { time: T(x.m), value: x[key] });
  K.setData(rl("K")); C.setData(rl("C")); Fl.setData(rl("F")); X.setData(rl("flip"));
  const mk = r.fires.map(x => ({ time: T(x.m), position: "aboveBar", color: x.m === f.m && x.ri === f.ri ? "#facc15" : "#a855f7", shape: x.m === f.m && x.ri === f.ri ? "arrowDown" : "circle", text: x.m === f.m && x.ri === f.ri ? "🔔" : "" }));
  const seen = new Set(); px.setMarkers(mk.filter(x => { const k = x.time + x.text; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.time - b.time));
  CH.timeScale().fitContent();
}
addEventListener("resize", () => { if (CH) { const el = $("#chart"); if (el) CH.resize(el.clientWidth, el.clientHeight); } });

/* ---------------- events (one tap each) ---------------- */
document.addEventListener("click", e => {
  const t = e.target.closest("button,tr[data-f]"); if (!t) return; const d = t.dataset;
  if (t.id === "back") { location.href = "index.html"; return; }
  if (t.id === "run") { run(); return; }
  if (t.id === "arm") { arm(); return; }
  if (d.pre) { setPreset(d.pre); draw(); return; }
  if (d.p) { const [ri, k, v] = d.p.split("|"); S.rules[+ri].p[k] = isNaN(+v) ? v : +v; S.pre = null; draw(); return; }
  if (d.rm != null) { S.rules.splice(+d.rm, 1); S.pre = null; draw(); return; }
  if (d.add) { S.rules.push({ kind: d.add, p: clone(PH_DEF[d.add]) }); S.pre = null; draw(); return; }
  if (d.cool != null) { S.cool = +d.cool; draw(); return; }
  if (d.tk) { S.scope = { t: d.tk }; draw(); return; }
  if (d.all) { S.scope = { all: true }; draw(); return; }
  if (d.list) { S.scope = { list: d.list }; draw(); return; }
  if (d.days) { S.days.clear(); draw(); return; }
  if (d.day) { S.days.has(d.day) ? S.days.delete(d.day) : S.days.add(d.day); draw(); return; }
  if (d.f != null) { S.sel = +d.f; draw(); setTimeout(() => { const h = $("#dayh"); if (h && innerWidth < 860) h.scrollIntoView({ behavior: "smooth" }); }, 50); return; }
  if (d.dis) { disarm(d.dis); return; }
  if (d.tog) { toggleArm(d.tog); return; }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") location.href = "index.html"; });
boot();
