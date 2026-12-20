/* ⚡ AUTO TEST mode of the module pages (v5.98, v5.99 saves each run). Loaded before suite.js; uses its state (S, M, MID, SRV, api, LISTS, QUICK,
   loadDay, allDays, symsFor, scopeSyms) only inside functions. One press per option, large buttons, raw numbers only. */
"use strict";
const APPV = "v6.17";   // saved with each run
const AS = { running: false, phase: "", prog: [0, 0], stop: false, R: null, ev: 0, nTk: 0, nDays: 0, err: "", sel: null, skipped: [],
  opt: { maxF: 2, lv: 1, hold: 1, min: null, sort: "tune", held: false, beat: false, reveal: false, tks: "ALL", side: "B", sess: "A", unit: "atr", stop: 0.5, exit: "close" } };
const atKind = () => AT_MODS[MID].kind;
const atMinOpts = () => atKind() === "bars" ? [40, 100, 250, 500] : [5, 10, 20, 40];
const atPer = () => atKind() === "bars" ? ["2024", "2025", "2026"] : ["1ST HALF", "2ND HALF"];
const atPc = x => x == null ? "–" : x.toFixed(1) + "%";
/* v6.07: a combo's lead over the random entry, in points (green ahead, red behind) */
const atEd = x => x == null ? "–" : `<b class="${x > 0 ? "pos" : x < 0 ? "neg" : ""}">${x >= 0 ? "+" : ""}${x.toFixed(1)}</b>`;
const atUnitOn = () => atKind() === "bars" && AS.opt.unit === "em";
const atUnitTxt = () => atUnitOn() ? "the day's expected move (prior close × ATM IV / √252)" : "the daily ATR (14 sessions before the day)";
const atUnitShort = () => atUnitOn() ? "EXPECTED MOVE" : "DAILY ATR";
/* v6.12 trade scores: ATR (or EM) per trade, signed; profit factor; the stop in words */
const atU = () => atUnitOn() ? "EM" : "ATR";
const atX = x => x == null ? "–" : `<b class="${x > 0 ? "pos" : x < 0 ? "neg" : ""}">${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(2)}</b>`;
const atPf = (x, n) => !n ? "–" : x == null ? '<b class="pos">NO LOSS</b>' : `<b class="${x >= 1.2 ? "pos" : x < 1 ? "neg" : ""}">${x.toFixed(2)}</b>`;
const atNoonOn = () => atKind() === "bars" && AS.opt.exit === "noon";   // v6.15
const atStopTxt = () => AS.opt.stop > 0 ? `${AS.opt.stop} ${atU()} stop` : "no stop";
/* what the v6.07 modules test, in a line each */
const AT_ABOUT = {
  requiem: "<p><b>☩ REQUIEM</b>: your v3.0 alert (SPY 10m, 10:00 to 11:00, one a day). Three entries: every signal, only the pre-market break ones, only the EMA ones. TP steps run from the entry here, not from the PM level as on the alert.</p>",
  ladder: "<p><b>🪜 LADDER</b> (the most common rule on X): heavy strikes = the top 5 by net GEX over 4 expiries (2024-26 backfill, 10:00 / 12:00 / 3:00 prints; before 10:00 the day before's 3:00 print). A 15-min close below one = lost (short to the next strike down); back above = reclaimed (long). <b>Fake strikes</b> halfway between heavy strikes run the same rule: if they score the same, the strikes aren't what's working. Fades are tested too.</p>",
  emband: "<p><b>🎯 EM BAND</b>: shelves at the prior close ± ½ expected move. A 5-min close through a shelf that stays out 30 min = go with it; one back inside within 30 min = fade it (the day's first break each side). <b>0.3 and 0.7 EM shelves are placebos.</b> Use TP UNIT › EXPECTED MOVE to score in EM: TP 50% from a ½ EM shelf ≈ the full band.</p>" };
const atNm = c => { const A = AT_MODS[MID]; return esc(A.ents[c.e]) + (c.fs.length ? ` <span class="atf">+ ${c.fs.map(i => esc(A.F[i].nm)).join(" + ")}</span>` : ` <span class="atf">· no filter</span>`); };
const atNmTxt = c => { const A = AT_MODS[MID]; return A.ents[c.e] + (c.fs.length ? " + " + c.fs.map(i => A.F[i].nm).join(" + ") : ""); };
const atSideTxt = () => ({ B: "longs and shorts", L: "▲ longs only", S: "▼ shorts only" })[AS.opt.side || "B"] +
  ({ A: "", M: ", morning (before 12:00 ET)", P: ", afternoon (12:00 ET on)" })[AS.opt.sess || "A"];
const atViewOn = () => (AS.opt.side || "B") !== "B" || (AS.opt.sess || "A") !== "A";
const atB = (on, attrs, txt, cls = "") => `<button class="ab ${cls}${on ? " on" : ""}" ${attrs}>${txt}</button>`;

/* ---------------- the worker (v6.06) ----------------
   The heavy part of a run (finding the alerts on the bars, testing every combination) runs in atw.js on its own thread, so
   the app, replay and charts keep moving. The page gets every combination's numbers; the alerts stay in the worker, which
   answers ⑥'s by-ticker table and newest alerts, and builds the run that is saved. Without workers it runs here as before. */
const ATW = { w: null, n: 0, cb: {}, prog: null };
const atwOk = () => typeof Worker !== "undefined";
function atwCall(op, a, prog) {
  if (!ATW.w) {
    ATW.w = new Worker("atw.js");
    ATW.w.onmessage = e => {
      const m = e.data;
      if (m.prog) { if (ATW.prog) ATW.prog(m.prog[0], m.prog[1], m.phase); return; }
      const c = ATW.cb[m.id]; if (!c) return;
      delete ATW.cb[m.id]; m.err ? c.no(new Error(m.err)) : c.ok(m.out);
    };
    ATW.w.onerror = e => { e.preventDefault(); atwKill(new Error(e.message || "the test worker stopped")); };
  }
  ATW.prog = prog || ATW.prog;
  return new Promise((ok, no) => { const id = ++ATW.n; ATW.cb[id] = { ok, no }; ATW.w.postMessage({ id, op, a }); });
}
function atwKill(err) {
  if (ATW.w) { ATW.w.terminate(); ATW.w = null; }
  const cb = ATW.cb; ATW.cb = {};
  for (const k in cb) cb[k].no(err || new Error("stopped"));
}
/* ⑥ by ticker + newest alerts for one combination: straight from the result, or asked of the worker (then drawn when it answers) */
const atDetKey = c => JSON.stringify([c.e, c.fs, AS.opt.side, AS.opt.sess, AS.opt.reveal, S.cool, AS.R && AS.R.combos.length]);
function atDet(c) {
  const o = AS.opt, bars = atKind() === "bars";
  if (AS.R.by) return { T: atByTicker(AS.R.by, c, S.cool, o), L: atList(AS.R.by, c, S.cool, 25, x => (o.reveal || !bars || x.p < 2) && atViewOk(o, x)) };
  const k = atDetKey(c);
  if (AS.det && AS.det.k === k) return AS.det.v;
  if (!AS.det || AS.det.want !== k) {
    AS.det = { want: k };
    atwCall("detail", { c: { e: c.e, fs: c.fs }, o: { side: o.side, sess: o.sess, reveal: o.reveal }, bars, cool: S.cool })
      .then(v => { if (AS.det && AS.det.want === k) { AS.det = { k, v }; atDraw.rk = ""; atDraw(); } })
      .catch(e => { if (AS.det && AS.det.want === k) { AS.det = { k, v: { T: {}, L: [], err: e.message } }; atDraw.rk = ""; atDraw(); } });
  }
  return null;
}

/* ---------------- run ---------------- */
async function atDaily(sym) {
  if (SRV) { try { const r = await fetch(api("/api/bars", `&symbol=${encodeURIComponent(sym)}&tf=1d`), { cache: "no-store" }); if (r.ok) { const j = await r.json(); if (j.bars && j.bars.length) return atDailyMap(j.bars); } } catch (e) {} }
  if (TKS.includes(sym)) {   // no server: the Studio's own bars (8 tickers, to 2026-12-11)
    const B = await loadBars(sym), out = {};
    B.days.forEach((D, i) => { const n = B.days[i + 1]; let h = -1e12, l = 1e12; if (n) for (let k = 0; k < n.N; k++) { h = Math.max(h, n.h[k]); l = Math.min(l, n.l[k]); }
      out[D.date] = { atr: D.atr, nh: n ? h : null, nl: n ? l : null }; });
    return out;
  }
  return null;
}
async function atRun() {
  if (AS.running) return;
  atwKill();
  Object.assign(AS, { running: true, stop: false, R: null, sel: null, det: null, err: "", saved: "", skipped: [], prog: [0, 0], phase: "Loading" }); atDraw();
  const A = AT_MODS[MID], stop = () => AS.stop, prog = (a, b) => { AS.prog = [a, b]; atDraw(); };
  const wprog = (a, b, ph) => { if (ph) AS.phase = ph; prog(a, b); }, useW = atwOk();
  let R = null;
  atRandReset(); AT_UNIT = A.kind === "bars" && AS.opt.unit === "em" ? "em" : "atr";   // v6.07
  AT_STOP = AS.opt.stop;   // v6.12 each alert is scored as a trade with this stop
  AT_EXIT = A.kind === "bars" && AS.opt.exit === "noon" ? "noon" : "close";   // v6.15 same-day exit (bars modules)
  try {
    let ev;
    if (A.kind === "bars") {
      const tks = A.tks || (AS.opt.tks === "ALL" ? TKS : [AS.opt.tks]);
      AS.phase = "Finding every alert"; AS.nTk = tks.length;
      if (useW) {
        const out = await atwCall("bars", { mod: MID, tks, nEnt: A.ents.length, F: A.F, maxF: AS.opt.maxF, cool: S.cool, unit: AT_UNIT, stop: AT_STOP, exit: AT_EXIT }, wprog);
        AS.nDays = out.nDays; AS.ev = out.ev; R = { combos: out.combos, sets: out.sets, view: out.view };
      } else {
        ev = await atCollectBars(MID, tks, prog, stop); if (!ev) throw new Error("stopped");
        AS.nDays = (await loadBars(tks[0])).days.length;
      }
    } else if (A.kind === "vix") {   // ☠ v6.05: the REAPER VIX king alert replayed from the VIX levels, scored on the tickers in ③
      if (!SRV) throw new Error("the VIX levels are on your server: add it in Settings");
      const days = (S.days.size ? [...S.days] : allDays()).slice().sort();
      if (!days.length) throw new Error("no recorded days");
      const half = d => days.indexOf(d) < days.length / 2 ? 0 : 1, dm = {}, nf = [];
      const get = async (path, q) => { const x = await fetch(api(path, q), { cache: "no-store" }); return x.ok ? x.json() : null; };
      ev = []; AS.phase = "Replaying the VIX king"; AS.nDays = days.length;
      const tks = new Set();
      for (let i = 0; i < days.length; i++) {
        if (stop()) throw new Error("stopped");
        const day = days[i], L = await get("/api/levels", `&symbol=VIX&date=${day}`), fires = atVixFires((L && L.rows || []).map(r => [r.ts, r.spot, r.gex_king]));
        nf.push(fires.length);
        if (!fires.length) { AS.skipped.push(`${day.slice(5)} (no VIX king moves)`); prog(i + 1, days.length); continue; }
        const syms = scopeSyms(await symsFor(day));
        for (let q = 0; q < syms.length; q += 4) {
          if (stop()) throw new Error("stopped");
          await Promise.all(syms.slice(q, q + 4).map(async sym => {
            try {
              if (!(sym in dm)) dm[sym] = atDaily(sym);
              const [d1, ba] = await Promise.all([dm[sym], get("/api/phoenix/bars", `&sym=${encodeURIComponent(sym)}&date=${day}`)]);
              if (!d1) { if (!AS.skipped.includes(sym + " (no daily ATR)")) AS.skipped.push(sym + " (no daily ATR)"); return; }
              if (atVixDay(sym, day, fires, (ba && ba.bars) || [], d1, half(day), ev)) tks.add(sym); else AS.skipped.push(`${sym} ${day.slice(5)} (no bars or ATR)`);
            } catch (e) { AS.skipped.push(`${sym} ${day.slice(5)} (${e.message})`); }
          }));
        }
        prog(i + 1, days.length);
      }
      AS.nTk = tks.size;
      AS.halves = [days.filter(d => half(d) === 0), days.filter(d => half(d) === 1)];
    } else if (A.kind === "trinity") {   // 🔺 v6.04: TRINITY's logged episodes (server), measured on SPY's 1-minute bars
      if (!SRV) throw new Error("TRINITY's episodes are on your server: add it in Settings");
      AS.phase = "Reading TRINITY's episodes";
      const r = await fetch(api("/api/trinity/episodes"), { cache: "no-store" });
      if (!r.ok) throw new Error(r.status === 404 ? "the server isn't on the TRINITY auto test build yet" : `server said ${r.status}`);
      const j = await r.json(), cols = j.cols || [], byDay = {};
      for (const row of j.episodes || []) { const o = Object.fromEntries(cols.map((k, i) => [k, row[i]])); (byDay[o.date_et] = byDay[o.date_et] || []).push(o); }
      const days = Object.keys(byDay).sort();
      if (!days.length) throw new Error("no TRINITY episodes logged yet");
      const half = d => days.indexOf(d) < days.length / 2 ? 0 : 1, d1 = await atDaily("SPY");
      if (!d1) throw new Error("no daily SPY bars for the ATR");
      ev = []; AS.phase = "Replaying TRINITY on SPY"; AS.nDays = days.length; AS.nTk = 1;
      for (let i = 0; i < days.length; i += 4) {
        if (stop()) throw new Error("stopped");
        await Promise.all(days.slice(i, i + 4).map(async day => {
          try {
            const x = await fetch(api("/api/phoenix/bars", `&sym=SPY&date=${day}`), { cache: "no-store" }), ba = x.ok ? await x.json() : null;
            if (!atTrinityDay(day, byDay[day], (ba && ba.bars) || [], d1, half(day), ev)) AS.skipped.push(`SPY ${day.slice(5)} (no bars or ATR)`);
          } catch (e) { AS.skipped.push(`SPY ${day.slice(5)} (${e.message})`); }
        }));
        prog(Math.min(i + 4, days.length), days.length);
      }
      AS.halves = [days.filter(d => half(d) === 0), days.filter(d => half(d) === 1)];
    } else if (A.kind === "ghost") {   // 👻 v6.03: GHOST's saved runs (server), 1-minute bars for the moves
      if (!SRV) throw new Error("GHOST's saved runs are on your server: add it in Settings");
      AS.phase = "Reading GHOST's saved days";
      const r = await fetch(api("/api/ghost/days"), { cache: "no-store" });
      if (!r.ok) throw new Error(r.status === 404 ? "the server isn't on the GHOST archive build yet" : `server said ${r.status}`);
      const D = (await r.json()).days || {}, days = Object.keys(D).sort(), jobs = days.flatMap(d => D[d].map(s => [s, d]));
      if (!jobs.length) throw new Error("no saved GHOST runs yet");
      const half = d => days.indexOf(d) < days.length / 2 ? 0 : 1, dm = {};
      ev = []; AS.phase = "Replaying GHOST's runs"; AS.nDays = days.length; AS.nTk = new Set(jobs.map(j => j[0])).size;
      const get = async (path, q) => { const x = await fetch(api(path, q), { cache: "no-store" }); return x.ok ? x.json() : null; };
      for (let i = 0; i < jobs.length; i += 4) {   // 4 at a time
        if (stop()) throw new Error("stopped");
        await Promise.all(jobs.slice(i, i + 4).map(async ([sym, day]) => {
          try {
            if (!(sym in dm)) dm[sym] = atDaily(sym);
            const [d1, ru, ba] = await Promise.all([dm[sym], get("/api/ghost/runs", `&symbol=${encodeURIComponent(sym)}&date=${day}`), get("/api/phoenix/bars", `&sym=${encodeURIComponent(sym)}&date=${day}`)]);
            if (!d1) { if (!AS.skipped.includes(sym + " (no daily ATR)")) AS.skipped.push(sym + " (no daily ATR)"); return; }
            if (!atGhostDay(sym, day, (ru && ru.runs) || [], (ba && ba.bars) || [], d1, half(day), ev)) AS.skipped.push(`${sym} ${day.slice(5)} (no bars or ATR)`);
          } catch (e) { AS.skipped.push(`${sym} ${day.slice(5)} (${e.message})`); }
        }));
        prog(Math.min(i + 4, jobs.length), jobs.length);
      }
      AS.halves = [days.filter(d => half(d) === 0), days.filter(d => half(d) === 1)];
    } else {
      const days = (S.days.size ? [...S.days] : allDays()).slice().sort(), jobs = [];
      AS.phase = "Listing the recorded days";
      for (const day of days) { const ss = scopeSyms(await symsFor(day)); ss.forEach(s => jobs.push([s, day])); }
      if (!jobs.length) throw new Error("no recorded maps for these tickers and days");
      const half = d => days.indexOf(d) < days.length / 2 ? 0 : 1, dm = {}, done = new Set();
      ev = []; AS.phase = "Replaying the maps"; AS.nDays = days.length; AS.nTk = new Set(jobs.map(j => j[0])).size;
      for (let i = 0; i < jobs.length; i++) {
        if (stop()) throw new Error("stopped");
        const [sym, day] = jobs[i];
        if (!(sym in dm)) dm[sym] = await atDaily(sym);
        if (!dm[sym]) { if (!done.has(sym)) AS.skipped.push(sym + " (no daily ATR)"); done.add(sym); }
        else { try { const d = await loadDay(sym, day); if (!atMapDay(MID, d, sym, day, dm[sym], half(day), ev)) AS.skipped.push(`${sym} ${day.slice(5)} (no ATR)`); } catch (e) { AS.skipped.push(`${sym} ${day.slice(5)} (${e.message})`); } }
        prog(i + 1, jobs.length);
      }
      AS.halves = [days.filter(d => half(d) === 0), days.filter(d => half(d) === 1)];
    }
    if (!R) {
      if (A.kind !== "bars") atRandDone();   // v6.07: the random-entry pools of the days just replayed
      AS.ev = ev.length; AS.phase = "Testing every combination";
      if (useW) {
        const out = await atwCall("sweep", { ev, nEnt: A.ents.length, F: A.F, maxF: AS.opt.maxF, cool: S.cool }, wprog);
        R = { combos: out.combos, sets: out.sets, view: out.view };
      } else { R = await atSweep(ev, A.ents.length, A.F, { maxF: AS.opt.maxF, cool: S.cool }, prog, stop); if (!R) throw new Error("stopped"); }
    }
    if (AS.stop) throw new Error("stopped");
    AS.R = R;
  } catch (e) { AS.err = e.message; }
  AS.running = false; AS.phase = ""; atDraw();
  if (AS.R) atSave();
}
/* every finished run goes to your server, so Claude can read it (GexVex connector › gexvex_autotest) */
async function atSave() {
  if (!SRV) { AS.saved = "Not saved: no server in Settings."; atDraw(); return; }
  AS.saved = "Saving to your server…"; atDraw();
  try {
    const bars = atKind() === "bars", days = bars ? null : [...(AS.halves || [[], []])[0], ...(AS.halves || [[], []])[1]];
    const meta = { periods: atPer(), tickers: bars ? (AT_MODS[MID].tks || (AS.opt.tks === "ALL" ? TKS : [AS.opt.tks])) : AS.R.by ? [...new Set(AS.R.by.flat().map(x => x.tk))].sort() : null,
      days: bars ? ["2024-01-03", "2026-12-11"] : [days[0], days[days.length - 1]], halves: bars ? [] : AS.halves, events: AS.ev, app: APPV,
      maxF: AS.opt.maxF, min: AS.opt.min || (bars ? 100 : 10), reveal: !!AS.opt.reveal, sel: AS.sel, unit: bars ? AS.opt.unit : "atr", stop: AS.opt.stop, exit: bars ? AT_EXIT : "close" };
    const body = AS.R.by ? JSON.stringify(atPack(MID, AS.R, meta, S.cool))
      : await atwCall("pack", { mod: MID, meta: { ...meta, sel: AS.sel ? { e: AS.sel.e, fs: AS.sel.fs } : null }, cool: S.cool });
    const r = await fetch(api("/api/autotest/save"), { method: "POST", headers: { "Content-Type": "application/json" }, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `server said ${r.status}`);
    AS.saved = `☁ Saved to your server (run ${j.id}). Claude can read it through the GexVex connector.`;
  } catch (e) { AS.saved = `Not saved: ${e.message}.`; }
  atDraw();
}

/* ---------------- the written summary ---------------- */
function atSummary(rows) {
  const A = AT_MODS[MID], o = AS.opt, P = atPer(), tp = `TP ${AT_LV[o.lv] * 100}%`, hd = o.hold === 2 ? "held up to 2 days" : "same day", nk = o.hold === 2 ? "n2" : "n";
  const R = AS.R, top = rows.slice(0, 10), held = rows.filter(c => c.held), best = held[0], u = atU();
  const xs = x => x == null ? "–" : (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2), pf = x => x == null ? "no loss" : x.toFixed(2);
  const L = [];
  L.push(`Tested <b>${R.combos.length.toLocaleString()}</b> combinations on <b>${AS.ev.toLocaleString()}</b> raw alerts (${AS.nTk} ticker${AS.nTk === 1 ? "" : "s"}, ${atKind() === "bars" ? "2024–25, 2026 locked" : AS.nDays + " recorded days"}), each traded with a <b>${atStopTxt()}</b> and ${tp}, ${hd}. Ranked on ${P[0].toLowerCase()}, checked on ${P[1].toLowerCase()}.${atViewOn() ? ` Every number counts <b>${atSideTxt()}</b>.` : ""}`);
  if (best) L.push(`<b>Best that made money in both:</b> ${esc(atNmTxt(best))}. <b>${xs(best.tune)} ${u}</b> a trade (PF ${pf(best.pt)}) on ${best.P[0][nk]} alerts in ${P[0].toLowerCase()}, then <b>${xs(best.chk)} ${u}</b> (PF ${pf(best.pc)}) on ${best.P[1][nk]} in ${P[1].toLowerCase()}.`);
  else L.push(`<b>None of the ranked combinations made money in both</b> ${P[0].toLowerCase()} and ${P[1].toLowerCase()} with this stop and TP.`);
  if (top.length) L.push(`<b>${top.filter(c => c.held).length} of the top ${top.length}</b> made money in both.`);
  const cnt = {}; held.slice(0, 20).forEach(c => c.fs.forEach(i => { cnt[i] = (cnt[i] || 0) + 1; }));
  const fav = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (fav.length) L.push(`Filters seen most in the top 20 that made money in both: ${fav.map(([i, n]) => `${esc(A.F[i].nm)} (${n})`).join(", ")}.`);
  // against a coin-flip entry in the same window, side and γ-switch state, traded the same way
  const beat = rows.filter(c => c.beat), bb = beat.slice().sort((a, b) => Math.min(b.et, b.ec) - Math.min(a.et, a.ec))[0];
  if (top.length && top[0].rt != null) L.push(`<b>${top.filter(c => c.beat).length} of the top ${top.length}</b> beat a random entry in both ${P[0].toLowerCase()} and ${P[1].toLowerCase()}.` +
    (bb ? ` Biggest lead in both: ${esc(atNmTxt(bb))}, ${xs(bb.tune)} vs ${xs(bb.rt)} random, then ${xs(bb.chk)} vs ${xs(bb.rc)} (${u} a trade).` : " None did."));
  const plain = rows.filter(c => !c.fs.length).sort((a, b) => (b.tune ?? -9) - (a.tune ?? -9))[0];
  if (plain) L.push(`Best entry with no filter: ${esc(A.ents[plain.e])}, ${xs(plain.tune)} then ${xs(plain.chk)} ${u} a trade.`);
  if (atKind() === "maps") L.push(`Only ${AS.nDays} recorded days: read these as leads, not rules.`);
  return L.map(x => `<p>${x}</p>`).join("");
}

/* ---------------- drawing ---------------- */
function atLeft() {
  const A = AT_MODS[MID], o = AS.opt, bars = atKind() === "bars";
  if (o.min == null) o.min = bars ? 100 : 10;
  const nSets = atSets(A.F, o.maxF).length;
  let tk;
  if (atKind() === "trinity") tk = `<div class="note big">TRINITY grades SPX; each episode is measured on SPY, on every day your server has logged TRINITY (from Nov 30). Moves are read on 1-minute bars.</div>`;
  else if (atKind() === "ghost") tk = `<div class="note big">Every ticker GHOST covers, on every day your server has saved GHOST's runs (it keeps them from v6.03 on, plus the 10 days before). Moves are read on 1-minute bars.</div>`;
  else if (bars && A.tks) tk = `<div class="note big">SPY only: v3.0 reads the pre-market range and extended-hours EMAs, which only SPY's file has. Signals Jan 2024 to Dec 11 2026; entry at the signal bar's close.</div>`;
  else if (bars) tk = `<div class="abs">${atB(o.tks === "ALL", `data-a="tks|ALL"`, "ALL 8")}${TKS.map(t => atB(o.tks === t, `data-a="tks|${t}"`, t)).join("")}</div>`;
  else {
    const known = new Set([...Object.keys(STORE), ...Object.values(SD.syms).flat()]), quick = QUICK.filter(t => known.has(t) || !known.size);
    tk = `<div class="abs">${quick.map(t => atB(S.scope.t === t, `data-tk="${t}"`, t)).join("")}${atB(!!S.scope.all, `data-all="1"`, "ALL ▸", "y")}${LISTS.map(l => atB(S.scope.list === l.name, `data-list="${esc(l.name)}"`, "☰ " + esc(l.name), "y")).join("")}</div>
     <div class="note big">${S.days.size ? S.days.size : allDays().length} recorded days${S.days.size ? " (picked in BACKTEST)" : ""}. ALL loads about 80 tickers a day: slow on a phone.${atKind() === "vix" ? " The VIX king alert is read from VIX's levels each day and scored on the tickers picked here, on their 1-minute bars." : ""}</div>`;
  }
  return `<div class="sh">① WHAT IT TESTS</div>
  <div class="box atxt"><p><b>${A.ents.length} entries</b> × ${nSets} filter sets (none, one, or ${o.maxF === 2 ? "two" : "one"} of ${A.F.length}).</p>
   <p>Each alert is a <b>trade</b> in its direction with the <b>STOP</b> picked below and the TP step picked in the results (25% to 150% of ${atUnitTxt()}). It exits at the TP, at the stop, or at the hold's close. A bar that touches both counts as the stop.</p>
   <p><b>${atU()} / TRADE</b> = the average result per trade in ${atU()}: what the combo makes, wins and losses together. <b>PF</b> = everything won ÷ everything lost: under 1 loses money, 1.2 or more is worth a paper log. <b>BEST / WORST</b> = the average best and worst move from the entry to the close. <b>TP%</b> (the old score) = share of alerts that touched the TP at any point.</p>
   <p>Two holds: to the <b>same day's close</b>, and to the <b>next session's close</b>. Raw numbers only.</p>
   <p><b>VS RANDOM</b>: every combo is also traded as a coin-flip entry in the same time window and side${bars ? ", in the same γ-switch state," : ""} on any day of that ticker and ${bars ? "year" : "half"}, with the same stop and TP. A combo that can't beat it adds nothing beyond the time of day.</p>
   ${AT_ABOUT[MID] || ""}
   ${bars || atKind() === "trinity" ? "" : atKind() === "vix" ? "<p>Each VIX king alert is tested as the alert says (king above VIX = short the ticker, below = long) and the other way.</p>" : atKind() === "ghost" ? "<p>Each GHOST signal points at a node, not a side, so each is tested both ways: toward the node and away from it. A signal is what changed since GHOST's run before (about 5 minutes).</p>" : "<p>Map alerts have a level, not a side, so each is tested both ways: toward the level and away from it.</p>"}</div>
  <div class="sh">② FILTERS PER COMBINATION</div><div class="box"><div class="abs">${[0, 1, 2].map(n => atB(o.maxF === n, `data-a="maxF|${n}"`, n ? `UP TO ${n}` : "NONE")).join("")}</div></div>
  <div class="sh">③ TICKERS</div><div class="box">${tk}</div>
  ${bars ? `<div class="sh">TP UNIT <small>sets the TP steps; runs again</small></div><div class="box"><div class="abs">${atB(o.unit !== "em", `data-a="unit|atr"`, "DAILY ATR")}${atB(o.unit === "em", `data-a="unit|em"`, "EXPECTED MOVE")}</div></div>` : ""}
  ${bars ? `<div class="sh">SAME-DAY EXIT <small>runs again</small></div><div class="box"><div class="abs">${atB(o.exit !== "noon", `data-a="exit|close"`, "AT THE CLOSE")}${atB(o.exit === "noon", `data-a="exit|noon"`, "BY NOON")}</div><div class="note big">BY NOON: an alert before 12:00 ET is out at the 12:00 close (TP and stop watched until then). Alerts from 12:00 on still run to the close. 2 DAYS is unchanged.</div></div>` : ""}
  <div class="sh">STOP <small>every trade uses it; runs again</small></div><div class="box"><div class="abs">${AT_STOPS.map(v => atB(o.stop === v, `data-a="stp|${v}"`, v ? `${v} ${atU()}` : "NO STOP")).join("")}</div></div>
  <div class="sh">④ COOL-DOWN <small>same as live</small></div><div class="box"><div class="abs">${OPT.cool.map(c => atB(S.cool === c, `data-cool="${c}"`, c ? c + " MIN" : "OFF")).join("")}</div></div>
  <div class="box">${AS.running ? `<button class="ab go2 stop" data-a="stop|1">■ STOP</button><div class="note big">${esc(AS.phase)} ${AS.prog[1] ? `${AS.prog[0] | 0}/${AS.prog[1]}` : "…"}</div>${AS.prog[1] ? `<div class="bar big"><i style="width:${(AS.prog[0] / AS.prog[1] * 100).toFixed(0)}%"></i></div>` : ""}`
    : `<button class="ab go2" data-a="run|1">⚡ RUN AUTO TEST</button>`}
   ${S.building ? `<div class="note big">The server is building ${esc(S.building)} from its snapshots (about 20 s, once per day)…</div>` : ""}
   ${AS.err ? `<div class="note big">${AS.err === "stopped" ? "Stopped." : "Problem: " + esc(AS.err)}</div>` : ""}
   ${AS.saved ? `<div class="note big">${esc(AS.saved)}</div>` : ""}</div>`;
}
function atRight() {
  const o = AS.opt, P = atPer(), bars = atKind() === "bars";
  if (!AS.R) return `<div class="sh">⑤ RESULTS</div><div class="msg big">${AS.running ? "Working… results show here when it's done." : "Press ⚡ RUN AUTO TEST. Every entry is tried with every filter set, then ranked."}</div>`;
  const rows = atRank(AS.R, o), show = rows.filter(c => (!o.held || c.held) && (!o.beat || c.beat)).slice(0, 60), nk = o.hold === 2 ? "n2" : "n", h = o.hold === 2 ? "tp2" : "tp1";
  const rv = bars && o.reveal, two = o.hold === 2, mcol = two ? "m2" : "m1", wcol = two ? "wr2" : "wr1", xk = two ? "x2" : "x1", pk = two ? "pf2" : "pf1", u = atU();
  // v6.12: per period N · ATR / TRADE · PF · TP% (the old score); data-l labels each number on a phone, where every row shows as a card
  const per = (c, p) => `<td class="n" data-l="${P[p]} N">${c.P[p][nk]}</td><td class="n hi" data-l="${P[p]} ${u}/TRADE">${atX(c.P[p][xk] && c.P[p][xk][o.lv])}</td>
    <td class="n" data-l="${P[p]} PF">${atPf(c.P[p][pk] && c.P[p][pk][o.lv], c.P[p][nk])}</td><td class="n" data-l="${P[p]} TP%">${atPc(c.P[p][h][o.lv])}</td>`;
  const tr = show.map((c, i) => `<tr class="at${AS.sel === c ? " sel" : ""}" data-ac="${rows.indexOf(c)}"><td class="n rk">${i + 1}</td><td class="cmb">${atNm(c)}</td>
    ${per(c, 0)}${per(c, 1)}${rv ? per(c, 2) : ""}<td class="n" data-l="HELD">${c.held ? '<b class="pos">✓ YES</b>' : '<b class="neg">✗ NO</b>'}</td><td class="n" data-l="VS RANDOM">${atX(c.et)} / ${atX(c.ec)}</td>
    <td class="n" data-l="BEST / WORST">${c.P[0][mcol] == null ? "–" : c.P[0][mcol].toFixed(2)} / ${c.P[0][wcol] == null ? "–" : c.P[0][wcol].toFixed(2)}</td></tr>`).join("");
  const hp = p => `<th>${p} N</th><th>${u} / TRADE</th><th>PF</th><th>TP%</th>`;
  return `<div class="sh">⑤ RESULTS <small>${rows.length} ranked · ${atSideTxt()} · min ${o.min} alerts in ${P[0].toLowerCase()}</small></div>
  <div class="box"><div class="atsum">${atSummary(rows)}</div>
   <div class="lbl2">SIDE</div><div class="abs">${atB(o.side === "B", `data-a="side|B"`, "BOTH")}${atB(o.side === "L", `data-a="side|L"`, "▲ LONGS")}${atB(o.side === "S", `data-a="side|S"`, "▼ SHORTS")}</div>
   <div class="lbl2">SESSION <small>(alert time, ET)</small></div><div class="abs">${atB(o.sess === "A", `data-a="sess|A"`, "ALL DAY")}${atB(o.sess === "M", `data-a="sess|M"`, "AM · BEFORE 12:00")}${atB(o.sess === "P", `data-a="sess|P"`, "PM · 12:00 ON")}</div>
   <div class="lbl2">HOLD</div><div class="abs">${atB(o.hold === 1, `data-a="hold|1"`, atNoonOn() ? "SAME DAY · BY NOON" : "SAME DAY")}${atB(o.hold === 2, `data-a="hold|2"`, "2 DAYS")}</div>
   <div class="lbl2">TP STEP (${atUnitShort()})</div><div class="abs">${AT_LV.map((l, k) => atB(o.lv === k, `data-a="lv|${k}"`, l * 100 + "%")).join("")}</div>
   <div class="lbl2">MIN ALERTS IN ${P[0]}</div><div class="abs">${atMinOpts().map(m => atB(o.min === m, `data-a="min|${m}"`, m)).join("")}</div>
   <div class="lbl2">SORT</div><div class="abs">${[["tune", P[0] + " " + atU() + "/TRADE"], ["chk", P[1] + " " + atU() + "/TRADE"], ["edge", "BEATS RANDOM"], ["pf", "PROFIT FACTOR"], ["tp", "TP% " + P[0]], ["n", "MOST ALERTS"]].map(([k, l]) => atB(o.sort === k, `data-a="sort|${k}"`, l)).join("")}</div>
   <div class="lbl2">SHOW</div><div class="abs">${atB(o.held, `data-a="held|${o.held ? 0 : 1}"`, "HELD ONLY", "y")}${atB(o.beat, `data-a="beat|${o.beat ? 0 : 1}"`, "BEATS RANDOM ONLY", "y")}${bars ? atB(o.reveal, `data-a="reveal|${o.reveal ? 0 : 1}"`, o.reveal ? "🔓 2026 SHOWN" : "🔒 SHOW 2026", "y") : ""}</div>
   ${show.length ? `<div class="tw attw"><table class="atb main"><tr><th>#</th><th>COMBINATION</th>${hp(P[0])}${hp(P[1])}${rv ? hp(P[2]) : ""}<th>HELD</th><th>VS RANDOM ${u}</th><th>BEST / WORST ${u}</th></tr>${tr}</table></div>`
     : `<div class="msg big">No combination has ${o.min}+ alerts${o.held ? " and made money in both" : ""}${o.beat ? " and beat a random entry" : ""}. Lower MIN ALERTS${o.held || o.beat ? " or turn off the ONLY buttons" : ""}.</div>`}
   <div class="note big">Every alert is a trade with a ${atStopTxt()} and TP ${AT_LV[o.lv] * 100}%, ${o.hold === 2 ? "out by the next session's close" : atNoonOn() ? "out by 12:00 ET (alerts from noon on: the close)" : "out by the close"}. ${u} / TRADE = the average result per trade. PF = won ÷ lost. TP% = share of alerts that touched the TP (the old score; it ignores the losers). HELD = made money (above 0 per trade) in both ${P[0].toLowerCase()} and ${P[1].toLowerCase()}. VS RANDOM = the lead in ${u} per trade over a coin-flip entry traded the same way. BEST / WORST = average best and worst move from the entry to the close, in ${u} (${P[0].toLowerCase()}).${bars ? "" : atKind() === "vix" ? " Each ticker's move is read on its 1-minute bars from the alert's minute; the 2-day hold uses the next session's high and low. BY TICKER in the detail shows which tickers react most." : atKind() === "trinity" ? " TRINITY episodes are measured on SPY's 1-minute bars from the episode's minute; the 2-day hold uses the next session's high and low." : atKind() === "ghost" ? " GHOST moves use 1-minute bars from the alert's minute; the 2-day hold uses the next session's high and low." : " Map moves use the map's price each minute; the 2-day hold uses the next session's high and low."}${AS.skipped.length ? ` Skipped: ${esc(AS.skipped.slice(0, 8).join(", "))}${AS.skipped.length > 8 ? "…" : ""}.` : ""}</div></div>
  ${AS.sel ? atDetail(AS.sel) : ""}`;
}
function atDetail(c) {
  const o = AS.opt, P = atPer(), bars = atKind() === "bars", per = bars && !o.reveal ? P.slice(0, 2) : P.slice(0, bars ? 3 : 2);
  const lad = (h, n) => `<tr><th>${h === "tp1" ? "SAME DAY" : "2 DAYS"}</th>${per.map((_, p) => `<th>${P[p]} (${c.P[p][n]})</th>`).join("")}</tr>` +
    AT_LV.map((l, k) => `<tr><td>TP ${l * 100}%</td>${per.map((_, p) => { const r = c.P[p][h === "tp1" ? "rp1" : "rp2"];
      return `<td class="n${k === o.lv ? " hi" : ""}">${atPc(c.P[p][h][k])}${r && r[k] != null ? ` <span class="atf">rnd ${r[k].toFixed(1)}</span>` : ""}</td>`; }).join("")}</tr>`).join("");
  // v6.12: the trade at every TP step with the run's stop, for the hold picked: ATR per trade, PF and a random entry's ATR per trade
  const two = o.hold === 2, u = atU(), xk = two ? "x2" : "x1", pk = two ? "pf2" : "pf1", rk = two ? "rx2" : "rx1", nn = two ? "n2" : "n";
  const trd = `<tr><th>${two ? "2 DAYS" : "SAME DAY"} · ${atStopTxt().toUpperCase()}</th>${per.map((_, p) => `<th>${P[p]} (${c.P[p][nn]})</th>`).join("")}</tr>` +
    AT_LV.map((l, k) => `<tr><td>TP ${l * 100}%</td>${per.map((_, p) => { const q = c.P[p];
      return `<td class="n${k === o.lv ? " hi" : ""}">${atX(q[xk] && q[xk][k])} <span class="atf">PF</span> ${atPf(q[pk] && q[pk][k], q[nn])}${q[rk] && q[rk][k] != null ? ` <span class="atf">rnd ${q[rk][k] >= 0 ? "+" : "−"}${Math.abs(q[rk][k]).toFixed(2)}</span>` : ""}</td>`; }).join("")}</tr>`).join("");
  const DT = atDet(c), T = DT ? DT.T : {}, h = o.hold === 2 ? "tp2" : "tp1", nk = o.hold === 2 ? "n2" : "n";
  const tk = Object.entries(T).sort((a, b) => (b[1][0][nk] + b[1][1][nk]) - (a[1][0][nk] + a[1][1][nk])).map(([t, v]) => `<tr><td><b>${t}</b></td>${per.map((_, p) => `<td class="n">${v[p][nk]}</td><td class="n hi">${atX(v[p][xk] && v[p][xk][o.lv])}</td><td class="n">${atPc(v[p][h][o.lv])}</td>`).join("")}</tr>`).join("");
  // entry, the close each hold exits at, the best price before it and that move in ATR; "open" = the next session hasn't closed yet
  const px = v => v == null ? '<span class="atf">open</span>' : v.toFixed(2), mv = (x, v) => v == null ? "" : ` <span class="${x.dir * (v - x.px) > 0 ? "pos" : x.dir * (v - x.px) < 0 ? "neg" : ""}">${x.dir * (v - x.px) >= 0 ? "+" : ""}${(x.dir * (v - x.px) / x.px * 100).toFixed(2)}%</span>`;
  const lst = (DT ? DT.L : []).map(x => `<tr class="at2"><td class="cmb" data-l="ET">${x.date.slice(2)} ${atHM(x.m)} · <b>${x.tk}</b> ${x.dir > 0 ? '<b class="pos">▲ LONG</b>' : '<b class="neg">▼ SHORT</b>'}</td>
    <td class="n hi en" data-l="ENTRY">${x.px.toFixed(2)}</td>
    <td class="n hi" data-l="TRADE SAME DAY">${x.v ? atX(x.v[o.lv]) : "–"}</td><td class="n hi" data-l="TRADE 2 DAYS">${x.v && x.f2 != null ? atX(x.v[AT_LV.length + o.lv]) : '<span class="atf">open</span>'}</td>
    <td class="n" data-l="${atNoonOn() ? "EXIT (NOON)" : "EXIT AT CLOSE"}">${px(x.x1)}${mv(x, x.x1)}</td><td class="n" data-l="BEST SAME DAY">${px(x.b1)}</td><td class="n hi" data-l="BEST ${atUnitOn() ? "EM" : "ATR"}">${x.f1.toFixed(2)}</td>
    <td class="n" data-l="EXIT 2 DAYS">${px(x.x2)}${mv(x, x.x2)}</td><td class="n" data-l="BEST 2 DAYS">${px(x.b2)}</td><td class="n hi" data-l="BEST ${atUnitOn() ? "EM" : "ATR"} 2D">${x.f2 == null ? '<span class="atf">open</span>' : x.f2.toFixed(2)}</td></tr>`).join("");
  // the same combination with the King filter on the other side: a fake-level check
  const A = AT_MODS[MID], sw = { kF3: "kM3", kM3: "kF3", kF5: "kM5", kM5: "kF5", kT: "kA", kA: "kT" }, ki = c.fs.find(i => sw[A.F[i].id]);
  let fake = "";
  if (ki != null) { const j = A.F.findIndex(f => f.id === sw[A.F[ki].id]), fs = c.fs.map(i => i === ki ? j : i).sort((a, b) => a - b), m = AS.R.combos.find(x => x.e === c.e && x.fs.join() === fs.join());
    fake = `<div class="note big"><b>King on the other side</b> (${esc(A.F[j].nm)}): ${m ? `${atPc(m.P[0][h][o.lv])} (${m.P[0][nk]}) then ${atPc(m.P[1][h][o.lv])} (${m.P[1][nk]})` : "no alerts"}. If it's about the same, the King isn't what's working.</div>`; }
  return `<div class="sh" id="atdh"><div>⑥ ${atNm(c)}${atViewOn() ? ` <span class="atf">· ${atSideTxt()}</span>` : ""}</div></div><div class="box">
   <button class="ab" data-a="close|1">✕ CLOSE</button>
   <div class="atg"><div><div class="lbl2">${u} PER TRADE BY TP STEP</div><table class="atb">${trd}</table>
   <div class="lbl2">TP LADDER <small>(share that touched each step)</small></div><table class="atb">${lad("tp1", "n")}${lad("tp2", "n2")}</table></div>
   <div><div class="lbl2">BY TICKER (TP ${AT_LV[o.lv] * 100}%, ${o.hold === 2 ? "2 DAYS" : "SAME DAY"}, ${atStopTxt()})</div><table class="atb"><tr><th>TICKER</th>${per.map(p => `<th>${p} N</th><th>${u}/TRADE</th><th>TP%</th>`).join("")}</tr>${tk}</table>${DT ? (DT.err ? `<div class="note big">Problem: ${esc(DT.err)}</div>` : "") : `<div class="note big">Loading…</div>`}</div></div>
   ${fake}
   <div class="lbl2">NEWEST ALERTS · times ET, 24-hour</div><div class="tw attw"><table class="atb main al"><tr><th>DAY TIME · TICKER · SIDE</th><th>ENTRY</th><th>TRADE SAME DAY ${u}</th><th>TRADE 2 DAYS ${u}</th><th>${atNoonOn() ? "EXIT (NOON)" : "EXIT AT CLOSE"}</th><th>BEST SAME DAY</th><th>BEST ${atUnitOn() ? "EM" : "ATR"}</th><th>EXIT 2 DAYS</th><th>BEST 2 DAYS</th><th>BEST ${atUnitOn() ? "EM" : "ATR"}</th></tr>${lst}</table></div></div>`;
}
function atDraw() {
  if (S.mode !== "auto") return;
  const app = $("#app"), sc = [...document.querySelectorAll(".col")].map(e => e.scrollTop), top = $("main").scrollTop;
  if (!app.querySelector(".grid.atg0")) app.innerHTML = `<div class="grid atg0"><div class="col" id="cL"></div><div class="col" id="cR"></div></div>`;
  $("#cL").innerHTML = atLeft();
  const rk = JSON.stringify([AS.R && AS.R.combos.length, AS.opt, AS.sel && AS.sel.e, AS.sel && AS.sel.fs, AS.running && AS.phase, S.cool]);
  if (atDraw.rk !== rk || !AS.R) { atDraw.rk = rk; $("#cR").innerHTML = atRight(); }
  document.querySelectorAll(".col").forEach((e, i) => { if (sc[i]) e.scrollTop = sc[i]; }); $("main").scrollTop = top;
}
/* one press each; returns true when it handled the press */
function atClick(t) {
  const d = t.dataset;
  if (d.ac != null) { const rows = atRank(AS.R, AS.opt); AS.sel = rows[+d.ac] || null; atDraw(); setTimeout(() => { const h = $("#atdh"); if (h) h.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50); return true; }
  if (!d.a) return false;
  const [k, v] = d.a.split("|");
  if (k === "run") { atRun(); return true; }
  if (k === "stop") { AS.stop = true; atwKill(); return true; }
  if (k === "close") { AS.sel = null; atDraw(); return true; }
  if (k === "tks") AS.opt.tks = v;
  else if (k === "held" || k === "reveal" || k === "beat") AS.opt[k] = v === "1";
  else if (k === "sort" || k === "side" || k === "sess" || k === "unit" || k === "exit") AS.opt[k] = v;
  else if (k === "stp") AS.opt.stop = +v;   // v6.12
  else AS.opt[k] = +v;
  if (k === "maxF" || k === "tks" || k === "unit" || k === "stp" || k === "exit") { AS.R = null; AS.sel = null; }
  atDraw(); return true;
}
