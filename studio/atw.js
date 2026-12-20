/* ⚡ AUTO TEST worker (v6.06). Runs the auto test engine (auto.js, unchanged) on its own thread, so a run never freezes
   the app, its replay or the live pages. The page sends the job; the worker keeps the full result (every alert of every
   entry) and answers the page's questions about it: one combination's tickers and newest alerts, and the run to save.
   Memory: the 5-min bars are dropped as soon as the alerts are found; ending the worker frees the rest. */
"use strict";
importScripts("engine.js", "real.js", "rip.js", "rq.js", "auto.js");
let R = null;
const find = k => (k && R ? R.combos.find(c => c.e === k.e && c.fs.join() === k.fs.join()) : null) || null;
async function sweep(ev, a, prog) {
  R = await atSweep(ev, a.nEnt, a.F, { maxF: a.maxF, cool: a.cool }, (x, y) => prog(x, y, "Testing every combination"), () => false);
  return { combos: R.combos, sets: R.sets, view: R.view, ev: ev.length };
}
onmessage = async e => {
  const { id, op, a } = e.data, prog = (x, y, phase) => postMessage({ prog: [x, y], phase });
  try {
    let out;
    if (op === "bars") {   // ☁️ RIPSTER / 📐 MARTIS: find every alert on the bundled bars, then test every combination
      R = null; AT_UNIT = a.unit === "em" ? "em" : "atr";   // v6.07 TP unit
      if (a.stop != null) AT_STOP = +a.stop;   // v6.12 the stop each alert is scored with
      AT_EXIT = a.exit === "noon" ? "noon" : "close";   // v6.15 same-day exit
      const ev = await atCollectBars(a.mod, a.tks, (x, y) => prog(x, y, "Finding every alert"), () => false);
      const nDays = RB[a.tks[0]] ? RB[a.tks[0]].days.length : 0;
      for (const k in RB) delete RB[k];
      for (const k in RM) delete RM[k];
      out = await sweep(ev, a, prog); out.nDays = nDays;
    } else if (op === "sweep") {   // map modules: the page found the alerts (server data), the worker tests the combinations
      R = null; out = await sweep(a.ev, a, prog);
    } else if (op === "detail") {   // ⑥ one combination: by ticker and its newest alerts
      const c = find(a.c), o = a.o;
      if (!c) throw new Error("run the test again");
      out = { T: atByTicker(R.by, c, a.cool, o), L: atList(R.by, c, a.cool, 25, x => (o.reveal || !a.bars || x.p < 2) && atViewOk(o, x)) };
    } else if (op === "pack") {   // the run for your server, as the JSON text to send
      if (!R) throw new Error("run the test again");
      const m = a.meta;
      if (!m.tickers) m.tickers = [...new Set(R.by.flat().map(x => x.tk))].sort();
      m.sel = find(m.sel);
      out = JSON.stringify(atPack(a.mod, R, m, a.cool));
    } else throw new Error("unknown job " + op);
    postMessage({ id, out });
  } catch (err) { postMessage({ id, err: String((err && err.message) || err) }); }
};
