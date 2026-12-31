/* 💎 BARGAIN (v6.80). Jardey 12-29: "a bargain node ... analyze contracts for nodes that the bot finds suspicious or
   interesting ... a node that's contract price is too cheap compared to the evidence ... In other words it's a lotto",
   then "let's make it its own window in Phoenix DNA". The bot scans the core list every GHOST run (bargain.py) and
   this pane reads /api/bargain.
   A flag = a 0-2 DTE (index) or this-week (stock) option with |delta| <= 0.30 whose strike sits between price and one of
   yesterday's top-5 nodes within 1.5 daily ATR, that had a $25K+ print today, and:
     pays 4x or more if price reaches the node · passes 3 of 4 checks (negative gamma near price, the node is the King,
     the node's last DNA letter is O or P, and it isn't F = V T -) · the bot's odds (2/3 of the IV touch odds) are at
     least twice what the price needs (1 / payout).
   Backtest Nov 3 - Dec 11 (29 days): 135 flags, 27% reached the node vs 10% needed, +108% a trade selling at the node
   after a 10% cost each way; 3 of 4 lost everything; puts did the work in a falling market; flow didn't help, so it is
   shown and not scored. Default view = the first 3 a day on SPY QQQ IWM NVDA (63 flags, 35% reached, +145%).
   Settings (gear): tickers and how many a day, saved on this device (ph_bargain).
   v7.08 (Jardey 12-30: "Add the logic to the bargain module on terminal and add a tab to switch between 0dte/1dte
   contracts"): each live card carries the confluence v2 score (flow-led, out of 10; the main app's ripQ through
   window.gvConf10, toward the node), and a 0DTE / 1DTE / ALL tab picks the contracts by trading days to expiry. */
"use strict";
const BG_ALL = ["SPY", "QQQ", "IWM", "NVDA", "AAPL", "TSLA", "MSFT", "SMH"];
const BG_DEF = { tk: ["SPY", "QQQ", "IWM", "NVDA"], n: 3, dte: "ALL" };
const BG_DTE = [["0", "0DTE"], ["1", "1DTE"], ["ALL", "ALL"]];
const BG = { day: {}, ask: {}, open: {}, gear: false, all: false, t: null,
  set: (() => { let s = {}; try { s = JSON.parse(localStorage.getItem("ph_bargain") || "{}") || {}; } catch (e) {}
    return { tk: Array.isArray(s.tk) ? s.tk.filter(x => BG_ALL.includes(x)) : BG_DEF.tk.slice(), n: Math.min(10, Math.max(1, +s.n || BG_DEF.n)),
      dte: BG_DTE.some(d => d[0] === s.dte) ? s.dte : BG_DEF.dte }; })() };
// trading days from `day` to the contract's expiry (weekdays; 0 = expires that day, 1 = the next session)
const bgHol = () => { try { return (window.parent !== window && window.parent.gvHolidays && window.parent.gvHolidays()) || new Set(); } catch (e) { return new Set(); } };
const bgDte = (f, day) => {   // sessions after `day` up to and including the expiry (0 = expires that day)
  const H = bgHol(), end = new Date(f.exp + "T12:00:00Z"); let n = 0;
  for (let d = new Date(day + "T12:00:00Z"); ; ) { d.setUTCDate(d.getUTCDate() + 1); if (d > end) break;
    const w = d.getUTCDay(); if (w !== 0 && w !== 6 && !H.has(d.toISOString().slice(0, 10))) n++; }
  return n; };
const bgDteOk = (f, day) => BG.set.dte === "ALL" || bgDte(f, day) === +BG.set.dte;
// confluence v2 for a live card: the main app scores it (window.gvConf10 = ripQ), toward the node
function bgConf(f, day) {
  if (day !== todayET() || f.status !== "open") return null;
  try { const fn = window.parent !== window && window.parent.gvConf10; return fn ? fn(f.sym, f.type === "C" ? "LONG" : "SHORT", { tgt: f.node, own: ["💎 bargain flag live", true] }) : null; } catch (e) { return null; }
}
const bgSave = () => { try { localStorage.setItem("ph_bargain", JSON.stringify(BG.set)); } catch (e) {} };
const bgEsc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const bgK = k => (+k % 1 ? (+k).toFixed(1) : String(+k));
const bgT = hhmm => { const [h, m] = String(hhmm || "").split(":").map(Number); return isNaN(h) ? "" : `${h % 12 || 12}:${String(m).padStart(2, "0")}`; };
const bgPct = v => `${Math.round(100 * v)}%`;
const bgUsd = v => v == null ? "?" : `$${(+v).toFixed(2)}`;
const bgGain = (a, b) => { if (!a || b == null) return ""; const g = b / a - 1; return `${g >= 0 ? "+" : "−"}${Math.abs(Math.round(100 * g)).toLocaleString()}%`; };

async function bgLoad(day, force) {
  if (typeof SRV !== "function" || !SRV()) return;
  const live = day === todayET(), at = BG.ask[day];
  if (!force && at && (!live || Date.now() - at < 60000)) return;
  BG.ask[day] = Date.now();
  try { const r = await fetch(api("/api/bargain", `&date=${day}`), { cache: "no-store" });
    if (!r.ok) { BG.day[day] = BG.day[day] || { err: r.status === 404 ? "none" : "bad" }; }
    else BG.day[day] = await r.json();
  } catch (e) { BG.day[day] = BG.day[day] || { err: "bad" }; }   // tried again after a minute (live) or on reload
  const P = typeof dpP === "function" ? dpP() : null; if (P) bgPaint(P);
}

// today's flags on the chosen tickers, first n in time order, and the earlier ones still open
function bgSplit(day) {
  const J = BG.day[day]; if (!J || !J.flags) return null;
  const on = f => BG.set.tk.includes(f.sym) && bgDteOk(f, day);
  const today = J.flags.filter(f => f.date === day && on(f)).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  return { shown: BG.all ? today : today.slice(0, BG.set.n), more: Math.max(0, today.length - BG.set.n), carried: J.flags.filter(f => f.date < day && on(f)), rule: J.rule };
}
function bgState(f, day) {
  const now = new Date(), live = day === todayET(), et = now.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour12: false, hour: "2-digit", minute: "2-digit" });
  if (f.status === "tagged") return ["tag", `TAGGED ${bgT(f.hit && f.hit.t)}`, f.hit && f.hit.px != null ? `sell ~${bgUsd(f.hit.px)} ${bgGain(f.px, f.hit.px)}` : "sell at the node"];
  const over = f.status === "expired" || f.exp < day || (f.exp === day && (!live || et >= "16:00"));
  if (over) return ["exp", "EXPIRED", "didn't reach the node"];
  return ["open", "OPEN", f.now != null ? `now ${bgUsd(f.now)} ${bgGain(f.px, f.now)}` : ""];
}
function bgCard(f, day) {
  const [st, lab, sub] = bgState(f, day), id = bgEsc(f.id), op = !!BG.open[f.id];
  const dte = bgDte(f, day), name = `${f.sym} ${bgK(f.k)}${f.type} ${dte}DTE`, cf = bgConf(f, day);
  let h = `<div class="bg-c ${st}${op ? " op" : ""}" onclick="bgTog('${id}')">`
    + `<div class="bg-h"><b>${bgEsc(name)}</b>${cf ? `<span class="bg-cf ${bgEsc(cf.level)}">${cf.net}/${cf.of} ${bgEsc(cf.level)}</span>` : ""}<span class="bg-x">${bgEsc(f.edge)}x cheap</span></div>`
    + `<div class="bg-l"><span>${bgUsd(f.px)} · pays ${bgEsc(f.x)}x at ${bgK(f.node)}</span><em>${bgT(f.t)}${f.date !== day ? ` ${bgEsc(f.date.slice(5))}` : ""}</em></div>`
    + `<div class="bg-s"><i class="bg-${st}">${lab}</i>${sub ? ` ${bgEsc(sub)}` : ""}</div>`;
  if (op) {
    const c = f.checks || {}, ck = (ok, t) => `<span class="${ok ? "ok" : "no"}">${ok ? "✓" : "✗"}</span><span>${t}</span>`;
    const need = Math.max(0, Math.min(1, f.need)), odds = Math.max(0, Math.min(1, f.odds));
    h += `<div class="bg-d"><p>Costs <b>${bgUsd(f.px)}</b>. If ${bgEsc(f.sym)} tags <b>${bgK(f.node)}</b> it's worth about <b>${bgUsd(f.worth)}</b>, so it pays <b>${bgEsc(f.x)}x</b>. ${bgEsc(f.sym)} was ${(+f.spot).toFixed(2)} at ${bgT(f.t)}.</p>`
      + `<div class="bg-k">${ck(c.neg, "Negative gamma here, so moves run")}${ck(c.king, c.king ? `${bgK(f.node)} is the King` : `${bgK(f.node)} isn't the King (${bgK(f.king)} is)`)}`
      + `${ck(c.build, c.build ? `${bgK(f.node)} is building (DNA ${bgEsc(f.dna)})` : `${bgK(f.node)} isn't building (DNA ${bgEsc(f.dna)})`)}${ck(c.clean, c.clean ? "Node isn't churned or fading" : "Node is churned or fading")}</div>`
      + (cf ? `<div class="bg-bl">Confluence now, toward ${bgK(f.node)}: ${cf.net}/${cf.of} ${bgEsc(cf.level)}</div><div class="bg-k">${cf.why.map(w => ck(w[1], bgEsc(w[0]))).join("")}</div>`
          + ((cf.iv || cf.badges.length) ? `<p class="bg-m">${[cf.iv ? `IV ${cf.iv}` : "", ...cf.badges].filter(Boolean).map(bgEsc).join(" · ")}</p>` : "")
        : day === todayET() ? "" : `<p class="bg-m">Confluence is scored live, so past days show none.</p>`)
      + `<div class="bg-bl">The price needs ${bgK(f.node)}</div><div class="bg-bar"><i style="width:${(100 * need).toFixed(1)}%;background:#94a3b8"></i><b>1 in ${Math.round(1 / Math.max(need, 1e-3))} (${bgPct(need)})</b></div>`
      + `<div class="bg-bl">The bot's odds</div><div class="bg-bar"><i style="width:${(100 * odds).toFixed(1)}%;background:#facc15"></i><b>${bgPct(odds)}</b></div>`
      + (f.flow ? `<p class="bg-m">Flow at this strike today: ${typeof botUsd === "function" ? botUsd(f.flow[0]) : f.flow[0]} bull, ${typeof botUsd === "function" ? botUsd(-f.flow[1]) : f.flow[1]} bear (shown, not scored)</p>` : "")
      + `<p class="bg-m">Sell when ${bgK(f.node)} is tagged: on the backtest, holding past the node gave most of it back.</p></div>`;
  }
  return h + `</div>`;
}
function bgPaint(P) {
  const w = P && P.el.querySelector(".bgw"); if (!w) return;
  const day = S.day, sp = bgSplit(day), J = BG.day[day];
  let h = `<div class="bg-top"><span>${BG.set.tk.join(" ")} · first ${BG.set.n} a day</span><button onclick="event.stopPropagation();bgGear()" aria-label="Bargain settings">${BG.gear ? "✕" : "⚙"}</button></div>`
    + `<div class="bg-dte">${BG_DTE.map(([v, l]) => `<button class="${BG.set.dte === v ? "on" : ""}" onclick="event.stopPropagation();bgDteSet('${v}')">${l}</button>`).join("")}</div>`;
  if (BG.gear) {
    h += `<div class="bg-g"><div>Tickers</div><div class="bg-ch">${BG_ALL.map(s => `<button class="${BG.set.tk.includes(s) ? "on" : ""}" onclick="bgTk('${s}')">${s}</button>`).join("")}</div>`
      + `<div class="bg-n"><span>Most a day</span><button onclick="bgN(-1)" aria-label="Fewer">−</button><b>${BG.set.n}</b><button onclick="bgN(1)" aria-label="More">+</button></div>`
      + `<p class="bg-m">AAPL, TSLA, MSFT and SMH start off: their 12 backtest flags all lost.</p></div>`;
  }
  if (typeof SRV !== "function" || !SRV()) h += `<div class="dp-msg">The Bargain pane needs the server (Settings).</div>`;
  else if (!sp) h += `<div class="dp-msg">${J && J.err ? (J.err === "none" ? "No bargain log on the server yet." : "Couldn't load bargains from your server.") : "Loading bargains…"}</div>`;
  else {
    h += sp.shown.length ? sp.shown.map(f => bgCard(f, day)).join("")
      : `<div class="dp-msg">${BG.set.dte !== "ALL" ? `No ${BG.set.dte}DTE bargains ${day === todayET() ? "yet today" : "on this day"}. Tap ALL to see the rest.` : day === todayET() ? "No bargains yet today. The bot looks 9:45 to 3:00 ET." : "No bargains on this day."}</div>`;
    if (sp.more && !BG.all) h += `<button class="bt-sm" onclick="bgAll(1)">${sp.more} more after the first ${BG.set.n} ›</button>`;
    if (BG.all && sp.more) h += `<button class="bt-sm" onclick="bgAll(0)">First ${BG.set.n} only</button>`;
    if (sp.carried.length) h += `<div class="bg-sub">Still open from earlier</div>` + sp.carried.map(f => bgCard(f, day)).join("");
    const r = sp.rule && sp.rule.test;
    if (r) h += `<p class="bg-m bg-foot">Rule: pays ${sp.rule.x}x+, ${sp.rule.checks} of 4 checks, bot odds ${sp.rule.edge}x what the price needs. Backtest ${r.days} days: ${Math.round(100 * r.reached)}% reached the node vs ${Math.round(100 * r.needed)}% needed; 3 of 4 lost everything.</p>`;
  }
  if (w.dataset.h !== h) { w.innerHTML = h; w.dataset.h = h; }
  bgLoad(day);
}
// folded header: one line
function bgFold() {
  const sp = bgSplit(S.day); if (!sp) return typeof SRV === "function" && SRV() ? "…" : "needs the server";
  const f = sp.shown[sp.shown.length - 1];
  if (!f) return S.day === todayET() ? "none yet today" : "none this day";
  return `${sp.shown.length} · ${f.sym} ${bgK(f.k)}${f.type} ${f.edge}x · ${bgState(f, S.day)[1]}`;
}
const bgRepaint = () => { const P = typeof dpP === "function" ? dpP() : null; if (P) { bgPaint(P); if (typeof dpHeads === "function") dpHeads(P); } };
window.bgTog = id => { BG.open[id] = !BG.open[id]; bgRepaint(); };
window.bgGear = () => { BG.gear = !BG.gear; bgRepaint(); };
window.bgAll = v => { BG.all = !!v; bgRepaint(); };
window.bgTk = s => { const i = BG.set.tk.indexOf(s); if (i >= 0) BG.set.tk.splice(i, 1); else BG.set.tk.push(s); BG.set.tk.sort((a, b) => BG_ALL.indexOf(a) - BG_ALL.indexOf(b)); bgSave(); bgRepaint(); };
window.bgDteSet = v => { BG.set.dte = v; bgSave(); bgRepaint(); };
window.bgN = d => { BG.set.n = Math.min(10, Math.max(1, BG.set.n + d)); bgSave(); bgRepaint(); };
