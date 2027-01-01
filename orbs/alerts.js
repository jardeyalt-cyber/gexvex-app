/* v6.89 🔔 ALERTS: one menu for every phone alert in PHX DNA. Jardey 12-29: "on the bot pain I want to be able to click on a
   notification such as reload flag break etc whatever and have the option to set a single alert or a recurring alert"; then
   "the ability to set alerts in the next 3.5 for the buy one hour buy signals sell signals etc trend out signals ... a pain or a
   menu or a settings menu for me to make alerts"; "Also includes a regime flip alert"; "Call Wall migration, put wall migration".
   The header's 🔔 opens it (tabs PRICE / BOT / 3.5 / LEVELS / MINE); tapping a 📡 BOT note opens it on that note.
   Every alert is a 🎯 MY ALERTS rule on the server (POST /api/rules through the app, like the strike bell), checked by the bot
   with the app closed: 📡 notes = kind bot_note (the bot's copy of this feed, bot_notes.py), 📐 3.5 = gv35 (the bot's own
   v3.5 plays on SPY), walls = level_move, Kings = king_move, price lines = cross. ONCE = the bot turns the rule off after its
   first alert (it stays listed as fired, AGAIN turns it back on); EVERY TIME = every new one. */
"use strict";
const AL_NOTE_GROUPS = [
  ["KING", [["king_move", "KING MOVED"], ["king_con", "KING CONTESTED"], ["king_set", "KING SETTLED"]]],
  ["FLOW", [["flow_up", "FLOW BUILDING ▲"], ["flow_dn", "FLOW BUILDING ▼"], ["unu", "UNUSUAL print"]]],
  ["ZONES & FLAGS", [["trim", "TRIM ZONE"], ["top", "Flag top"], ["reload", "RELOAD ZONE"], ["broke", "FLAG BROKE"], ["fail", "Flag failed"]]],
  ["SPY Δ FLOW", [["delta_pos", "Δ TURNED POSITIVE"], ["delta_neg", "Δ TURNED NEGATIVE"], ["delta_up", "Δ TURNING UP"], ["delta_dn", "Δ TURNING DOWN"]]],
  ["VIX", [["vix_rise", "VIX RISING"], ["vix_crush", "VIX CRUSH"], ["vix_flat", "VIX: NO LEAN"]]],
  ["OPEN", [["oi", "OI BUILT OVERNIGHT"]]],
];
const AL_NOTE = Object.fromEntries(AL_NOTE_GROUPS.flatMap(g => g[1]).concat([["gamma_neg", "Gamma flips negative"], ["gamma_pos", "Gamma flips positive"]]));
const AL_WIDE = new Set(["delta_pos", "delta_neg", "delta_up", "delta_dn", "vix_rise", "vix_crush", "vix_flat"]);
const AL_FLAG = new Set(["trim", "top", "reload", "broke", "fail"]);
const AL_GV = [["BUY / SELL AT THE OPEN", [["buy", "BUY"], ["sell", "SELL"], ["trend_out", "Trend out"]]],
  ["1H CLOUD", [["1h_buy", "BUY 1H"], ["1h_sell", "SELL 1H"], ["1h_tp", "1H TP"]]],
  ["4H BOX", [["box_buy", "BOX BUY"], ["box_sell", "BOX SELL"], ["box_tp", "BOX TP"], ["box_stop", "BOX STOP"]]],
  ["3:30 FADE", [["fade_buy", "Fade BUY"], ["fade_sell", "Fade SELL"], ["fade_out", "Fade out"]]],
  ["ANY", [["any_in", "Any BUY or SELL"], ["any_out", "Any exit (TP, stop, Trend out)"]]]];
const AL_GVL = Object.fromEntries(AL_GV.flatMap(g => g[1]));
// LEVELS: [label, kind, p, cool]
const AL_LV = [["WALLS", [["Call wall moves", "level_move", { level: "call_wall" }], ["Put wall moves", "level_move", { level: "put_wall" }],
    ["Price crosses the call wall", "cross", { level: "call_wall" }], ["Price crosses the put wall", "cross", { level: "put_wall" }]]],
  ["KINGS", [["GEX King moves", "king_move", { which: "gex" }], ["VEX King moves", "king_move", { which: "vex" }], ["Price crosses the GEX King", "cross", { level: "gex_king" }]]],
  ["GAMMA FLIP NOTES", [["Gamma flips negative (the 📡 BOT note)", "bot_note", { note: "gamma_neg" }], ["Gamma flips positive (the 📡 BOT note)", "bot_note", { note: "gamma_pos" }]]]];
// Jardey 12-29: "regime flip is a two-part alert that gives you an early warning alert when you're approaching the flip".
// The PHOENIX γ flip line (orbs.js flipAt, held 3 candles; the bot's phoenix_alerts.py): part 1 = price within $x of it
// (ph_near), part 2 = price crosses it (ph_cross), each at most once in 15 min. v6.90: named "γ flip line", not "regime flip":
// the regime chip is another measure (they agreed 86% of the time; Dec 28 price crossed the line 28 times, chip +γ all day).
const AL_FDIST = [0.5, 1, 2];
const AL_COOL = { bot_note: 0, gv35: 0 };   // each note / signal is its own event; level rules wait 15 min between alerts

const alSym = () => (PANES[0] && PANES[0].sym) || "SPY";
const alKey = (kind, sym, p) => [kind, sym, ...["note", "sig", "level", "which", "px"].map(k => p && p[k] != null ? String(p[k]) : "")].join("|");
const alFind = (kind, sym, p) => (BL.rules || []).find(r => alKey(r.kind, r.sym, r.p) === alKey(kind, sym, p));
const alHm = s => { const m = /(\d\d):(\d\d)$/.exec(s || ""); if (!m) return s || ""; const h = +m[1]; return `${h % 12 || 12}:${m[2]}`; };
const alEsc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// which tickers the bot can check level rules on (liveData.rules.syms, from rules.syms on the server)
const alCan = (sym, kind) => { const L = huLive(), s = L && L.rules && L.rules.syms; return !s || !s[sym] ? !s : s[sym].includes(kind); };

// one row: what it is, then ONCE / EVERY TIME, or its state with ✕
function alRow(label, kind, sym, p, sub, off) {
  if (kind === "two") return alTwo(label, sym, p.parts);
  const r = alFind(kind, sym, p), k = alKey(kind, sym, p), busy = BL.busy[k], arg = alEsc(JSON.stringify({ kind, sym, p }));
  let right;
  if (busy) right = `<span class="al-st">…</span>`;
  else if (off) right = `<span class="al-st dim">${off}</span>`;
  else if (r && r.once && r.on === false) right = `<span class="al-st ok">✓ fired ${alHm(r.fired)}</span><button class="al-b" onclick="alSet(this,1)" data-r="${arg}">AGAIN</button><button class="al-x" onclick="alDel('${r.id}','${k}')" aria-label="Remove">✕</button>`;
  else if (r) right = `<span class="al-st on">${r.once ? "🔔 ONCE" : "🔁 EVERY"}</span><button class="al-x" onclick="alDel('${r.id}','${k}')" aria-label="Remove">✕</button>`;
  else if (kind === "cross" && p && p.level === "price") right = `<button class="al-b" onclick="alSet(this,1)" data-r="${arg}">🔔 ONCE</button>`;   // v7.00 price alerts fire once
  else right = `<button class="al-b" onclick="alSet(this,1)" data-r="${arg}">ONCE</button><button class="al-b" onclick="alSet(this,0)" data-r="${arg}">EVERY TIME</button>`;
  return `<div class="al-r${r && r.on !== false ? " on" : ""}"><span class="al-l">${label}${sub ? `<small>${sub}</small>` : ""}</span><span class="al-a">${right}</span></div>`;
}
function alTwo(label, sym, parts) {
  const rs = parts.map(([kd, p]) => alFind(kd, sym, p)), ks = parts.map(([kd, p]) => alKey(kd, sym, p)), all = rs.every(r => r && r.on !== false);
  const arg = alEsc(JSON.stringify({ multi: parts.map(([kind, p]) => ({ kind, sym, p })) }));
  const right = ks.some(k => BL.busy[k]) ? `<span class="al-st">…</span>`
    : all ? `<span class="al-st on">${rs.every(r => r.once) ? "🔔 ONCE" : "🔁 EVERY"}</span>`
    : `<button class="al-b" onclick="alSet(this,1)" data-r="${arg}">ONCE</button><button class="al-b" onclick="alSet(this,0)" data-r="${arg}">EVERY TIME</button>`;
  return `<div class="al-r two${all ? " on" : ""}"><span class="al-l">${label}<small>Two alerts: ✕ each part below to take it off.</small></span><span class="al-a">${right}</span></div>`;
}
const alGrp = t => `<div class="al-g">${t}</div>`;

function alNoteSym(x) { return x.nt === "unu" ? x.usym || x.sym : AL_WIDE.has(x.nt) ? "SPY" : x.sym; }
function alNoteTab() {
  const x = BL.note; if (!x) return alBotTab();
  const sym = alNoteSym(x), lab = x.nt ? AL_NOTE[x.nt] : null;
  let out = `<div class="al-note"><em>${x.t}</em> <b>${x.head}</b>${x.body ? `<div>${x.body}</div>` : ""}</div>`;
  if (lab) {
    out += alGrp(`ALERT ME ON THE NEXT ONE`);
    out += alRow(`${lab} · ${sym}`, "bot_note", sym, { note: x.nt }, AL_WIDE.has(x.nt) ? "Market-wide note, read on SPY" : x.nt === "unu" ? `New unusual prints on ${sym}` : "");
  } else out += `<div class="al-sub">This note can't buzz your phone yet. The 📡 BOT tab lists the ones that can.</div>`;
  const pxs = [...new Set([...(x.px || []), ...(x.k != null ? [x.k] : []), ...(x.stop != null ? [x.stop] : [])].map(v => +(+v).toFixed(2)))];
  if (pxs.length && x.nt !== "unu") {
    out += alGrp(`OR WHEN ${x.sym} PRICE CROSSES`);
    const r2 = v => v == null ? null : +(+v).toFixed(2), third = x.nt === "reload" ? ["edge of the 5-12 EMA zone", "halfway", "the 12 EMA"] : x.nt === "trim" ? ["1st third", "2nd third", "3rd third"] : [];
    for (const v of pxs) { const j = (x.px || []).map(r2).indexOf(v);
      out += alRow(`${x.sym} crosses ${v.toFixed(2)}`, "cross", x.sym, { level: "price", px: v }, r2(x.stop) === v ? (x.nt === "reload" ? "the zone's out level" : "the flag's stop") : r2(x.k) === v ? "the strike in this note" : third[j] || ""); }
  }
  return out + `<button class="al-more" onclick="alTab('mine')">See all your alerts ›</button>`;
}
function alBotTab() {
  const sym = alSym(), flags = true;   // v7.03 zones and flags on every ticker
  let out = `<div class="al-sub">A new 📡 BOT note of this type buzzes your phone, with the app closed too. Notes for ${sym}; Δ and VIX notes are market-wide.</div>`;
  for (const [g, items] of AL_NOTE_GROUPS) {
    out += alGrp(g);
    for (const [nt, lab] of items) { const s = AL_WIDE.has(nt) ? "SPY" : sym;
      out += alRow(lab, "bot_note", s, { note: nt }, "", AL_FLAG.has(nt) && !flags ? "SPY / QQQ only" : ""); }
  }
  return out;
}
function alGvTab() {
  let out = `<div class="al-sub">📐 GexVex 3.5 signals as the bot reads them on SPY at each 10-minute close (the same plays as the chart, skips left out). SPY only for now.</div>`;
  for (const [g, items] of AL_GV) { out += alGrp(g); for (const [sig, lab] of items) out += alRow(lab, "gv35", "SPY", { sig }); }
  return out;
}
function alFlip(sym) {
  const dist = BL.fdist || 1, near = ["ph_near", { level: "flip", dist }], cross = ["ph_cross", { level: "flip" }];
  const chips = `<span class="al-ch">${AL_FDIST.map(v => `<button class="${v === dist ? "on" : ""}" onclick="alFd(${v})">$${v < 1 ? v.toFixed(2) : v}</button>`).join("")}</span>`;
  let out = alGrp(`γ FLIP LINE: EARLY WARNING, THEN THE CROSS`);
  out += `<div class="al-sub">Warn me when ${sym} gets within ${chips} of the γ flip line on the chart. It's not the regime chip, and on choppy days price can cross it many times.</div>`;
  out += alRow(`Both parts: warning, then the cross`, "two", sym, { parts: [near, cross] });
  out += alRow(`1 · Early warning: within $${dist} of the γ flip line`, near[0], sym, near[1]);
  out += alRow(`2 · Price crosses the γ flip line`, cross[0], sym, cross[1]);
  return out;
}
window.alFd = v => { BL.fdist = v; blDraw(false); };
function alLvTab() {
  const sym = alSym();
  let out = `<div class="al-sub">${sym}'s levels as the bot reads them every cycle. Moves and crosses wait 15 min before the next alert.</div>` + alFlip(sym);
  for (const [g, items] of AL_LV) {
    out += alGrp(g);
    for (const [lab, kind, p] of items) out += alRow(lab, kind, sym, p, "", kind === "bot_note" || alCan(sym, kind) ? "" : "not on this ticker");
  }
  return out;
}
function alMineTab() {
  const rs = BL.rules || [];
  if (!rs.length) return `<div class="al-sub">No alerts yet. Set them from the other tabs, or tap a 📡 BOT note.</div>`;
  const desc = r => { try { return window.parent.gvRuleDesc ? window.parent.gvRuleDesc(r) : r.kind; } catch (e) { return r.kind; } };
  const sorted = rs.slice().sort((a, b) => (b.on !== false) - (a.on !== false) || a.sym.localeCompare(b.sym));
  return `<div class="al-sub">Every alert on your server, this ticker or not. ✕ takes one off.</div>` + sorted.map(r => {
    const k = alKey(r.kind, r.sym, r.p), busy = BL.busy[k], arg = alEsc(JSON.stringify({ kind: r.kind, sym: r.sym, p: r.p }));
    const st = busy ? `<span class="al-st">…</span>` : r.once && r.on === false ? `<span class="al-st ok">✓ fired ${alHm(r.fired)}</span><button class="al-b" onclick="alSet(this,1)" data-r="${arg}">AGAIN</button>`
      : r.on === false ? `<span class="al-st dim">paused</span>` : `<span class="al-st on">${r.once ? "🔔 ONCE" : "🔁 EVERY"}</span>`;
    return `<div class="al-r${r.on !== false ? " on" : ""}"><span class="al-l"><b class="al-sym">${alEsc(r.sym === "LIST" ? "☰ " + (r.p?.list || "") : r.sym)}</b> ${alEsc(desc(r))}</span><span class="al-a">${st}${busy ? "" : `<button class="al-x" onclick="alDel('${r.id}','${k}')" aria-label="Remove">✕</button>`}</span></div>`;
  }).join("");
}
// the tabs + body, drawn by blDraw when a tab other than PRICE is open
function alHtml() {
  const t = BL.tab, on = (BL.rules || []).filter(r => r.on !== false).length;
  const tabs = [["price", "PRICE"], ...(BL.note ? [["note", "📌 NOTE"]] : []), ["bot", "📡 BOT"], ["gv35", "📐 3.5"], ["lv", "LEVELS"], ["mine", `✓ MINE${on ? ` ${on}` : ""}`]];
  const bar = `<div class="al-tabs">${tabs.map(([k, l]) => `<button class="${t === k ? "on" : ""}" onclick="alTab('${k}')">${l}</button>`).join("")}</div>`;
  if (t === "price") return { bar, body: null };
  const body = t === "note" ? alNoteTab() : t === "bot" ? alBotTab() : t === "gv35" ? alGvTab() : t === "lv" ? alLvTab() : alMineTab();
  return { bar, body };
}
window.alTab = k => { BL.tab = k; if (k !== "note") BL.noteKeep = true; blDraw(true); };
window.alOpen = async (tab, note) => {
  BL.open = true; BL.tab = tab || "bot"; if (note) BL.note = note; blDraw(true);
  await blLoad(); blDraw(false);
};
// tap on a 📡 BOT note
window.bnTap = id => { const x = BOT.reg && BOT.reg[id]; if (!x) return; alOpen("note", x); };
window.alSet = (btn, once) => {
  if (window.parent === window) { flash("Open TERMINAL from the app's tab bar to set alerts."); return; }
  let d; try { d = JSON.parse(btn.dataset.r); } catch (e) { return; }
  const list = d.multi || [d], ks = list.map(x => alKey(x.kind, x.sym, x.p)); if (ks.some(k => BL.busy[k])) return;
  ks.forEach(k => BL.busy[k] = 1); blDraw(false);
  const rules = list.map(x => ({ sym: x.sym, kind: x.kind, p: x.p, cool: AL_COOL[x.kind] ?? 15, on: true, ...(once ? { once: true } : {}) }));
  window.parent.postMessage({ gexvex: "rule-set", rules }, location.origin);
};
window.alDel = (id, k) => {
  if (window.parent === window || BL.busy[k]) return;
  BL.busy[k] = 1; blDraw(false);
  window.parent.postMessage({ gexvex: "rule-del", id }, location.origin);
};
// how many alerts are on for this ticker (the 🔔 badge)
function alCount(sym) { return (BL.rules || []).filter(r => r.on !== false && (r.sym === sym || (sym === "SPY" && r.kind === "gv35"))).length; }
