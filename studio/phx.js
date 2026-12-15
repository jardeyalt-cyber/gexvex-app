/* 🔥 PHOENIX alerts engine for the 🧪 Alert Studio (v5.81). A line-for-line copy of the bot's phoenix_alerts.py, so a
   replay shows exactly what the live alert would have pushed. No DOM.
   Day files are PHOENIX's packed format (orbs/data/SYM/DAY.json or /api/phoenix): k strikes, t seconds after t0,
   s spot ×100, g0 nearest-expiry GEX per minute per strike in $0.1M. */
"use strict";
const PHX = { TF: 3, CLAMP: 0.10, LEAD: 1.2, BUF: 0.0025, HOLD: 3, POP_X: 2, POP_W: 15, POP_SHARE: 0.10, POP_LO: 0.15, POP_HI: 1.5, KEEP: 45 };
const PH_LV = { king: "♛ King", ceiling: "▲ ceiling", floor: "▼ floor", flip: "γ flip" };
const phG = x => String(+(+x).toPrecision(6));          // python format(x, "g")
const phHM = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
const phEtMin = ts => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false, hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ts * 1000)).map(x => [x.type, x.value])); return (+p.hour % 24) * 60 + +p.minute; };

/* a packed day -> [{m, spot, row: Map(strike -> gex)}], one per stored minute (market hours) */
function phRows(d) {
  const out = [];
  for (let i = 0; i < d.t.length; i++) {
    const m = phEtMin(d.t0 + d.t[i]); if (m < 570 || m > 960) continue;
    const row = new Map(), G = d.g0[i];
    for (let j = 0; j < d.k.length; j++) if (G[j]) row.set(d.k[j], G[j]);
    out.push({ m, spot: d.s[i] / 100, row, i });
  }
  return out;
}
const phSorted = row => [...row.keys()].sort((a, b) => a - b);
function phFlipAt(row, spot) {
  let pk = null, pg = 0, best = null;
  for (const k of phSorted(row)) { const g = row.get(k) || 0; if (!g) continue;
    if (pk !== null && pg * g < 0) { const f = (pk + k) / 2; if (best === null || Math.abs(f - spot) < Math.abs(best - spot)) best = f; }
    pk = k; pg = g; }
  return best;
}
class PhSym {
  constructor() { this.mins = new Map(); this.done = -1; this.cur = { K: null, C: null, F: null }; this.hold = {}; this.flip = null; this.flipHold = null; this.nbars = 0; this.pops = new Set(); this.sides = {}; this.last = -1; }
  bar(row, px) {
    const ev = [], cur = this.cur; let mx = 0; for (const v of row.values()) mx = Math.max(mx, Math.abs(v));
    const A = k => Math.abs(row.get(k) || 0), big = k => k !== null && A(k) > 0 && A(k) >= PHX.CLAMP * mx;
    const side = { K: () => true,
      C: k => k === cur.F ? false : (k > px || (k === cur.C && k > px * (1 - PHX.BUF))),
      F: k => k === cur.C ? false : (k < px || (k === cur.F && k < px * (1 + PHX.BUF))) };
    const pick = {}, ks = phSorted(row);
    for (const f of ["K", "C", "F"]) {
      let w = null; for (const k of ks) if (big(k) && side[f](k) && (w === null || A(k) > A(w))) w = k;
      const c = cur[f]; if (w !== null && c !== null && w !== c && big(c) && side[f](c) && A(w) < PHX.LEAD * A(c)) w = c;
      pick[f] = w;
    }
    const nx = {};
    for (const f of ["K", "C", "F"]) {
      const v = pick[f];
      if (this.nbars === 0 || cur[f] === null) { nx[f] = v; this.hold[f] = null; continue; }
      if (v === cur[f]) { nx[f] = v; this.hold[f] = null; continue; }
      const h = this.hold[f]; this.hold[f] = h && h[0] === v ? [v, h[1] + 1] : [v, 1];
      nx[f] = this.hold[f][1] >= PHX.HOLD ? v : cur[f];
    }
    for (const [f, nm] of [["K", "king"], ["C", "ceiling"], ["F", "floor"]]) if (cur[f] !== null && nx[f] !== null && nx[f] !== cur[f]) ev.push([nm, cur[f], nx[f]]);
    this.cur = nx;
    const v = phFlipAt(row, px), p = this.flip;
    if (this.nbars === 0 || p === null) { this.flip = v; this.flipHold = null; }
    else if (v !== p) { const h = this.flipHold; this.flipHold = h && h[0] === v ? [v, h[1] + 1] : [v, 1]; if (this.flipHold[1] >= PHX.HOLD) this.flip = v; }
    else this.flipHold = null;
    this.nbars++;
    return ev;
  }
  levels() { return { king: this.cur.K, ceiling: this.cur.C, floor: this.cur.F, flip: this.flip }; }
  ago(m, back) { const t = m - back; let best = null; for (const x of this.mins.keys()) if (best === null || Math.abs(x - t) < Math.abs(best - t)) best = x;
    return best !== null && Math.abs(best - t) <= 2 && best < m ? this.mins.get(best) : null; }
}
class PhTracker {
  constructor() { this.days = new Map(); this.events = []; }
  add(sym, m, spot, row) {
    let sd = this.days.get(sym); if (!sd) this.days.set(sym, sd = new PhSym());
    sd.mins.set(m, [spot, row]);
    for (const x of [...sd.mins.keys()]) if (x < m - PHX.KEEP) sd.mins.delete(x);
    const bucket = m - m % PHX.TF, bs = [...new Set([...sd.mins.keys()].map(x => x - x % PHX.TF))].filter(b => b < bucket && b > sd.done).sort((a, b) => a - b);
    for (const b of bs) {
      const last = Math.max(...[...sd.mins.keys()].filter(x => x - x % PHX.TF === b)), [px, r] = sd.mins.get(last);
      for (const [nm, a, b2] of sd.bar(r, px)) this.events.push([sym, "rail_" + nm, last, `${sym} ${PH_LV[nm]} ${phG(a)} → ${phG(b2)} at ${phHM(last)} (spot ${phG(px)})`, { k: b2 }]);
      sd.done = b;
    }
    if (m === sd.last) return;
    sd.last = m;
    const old = sd.ago(m, PHX.POP_W);
    if (old) {
      let tot = 0; for (const v of row.values()) tot += Math.abs(v); tot = tot || 1;
      for (const [k, g] of row) {
        const a = Math.abs(g || 0), b = Math.abs(old[1].get(k) || 0);
        if (sd.pops.has(k) || !b || a < PHX.POP_SHARE * tot || a < PHX.POP_X * b) continue;
        const dist = spot ? Math.abs(k - spot) / spot * 100 : 0; if (dist < PHX.POP_LO || dist > PHX.POP_HI) continue;
        sd.pops.add(k); this.events.push([sym, "pop", m, `${sym} ⚡ pop ${phG(k)} ${(a / b).toFixed(1)}× in 15 min (spot ${phG(spot)})`, { k }]);
      }
    }
    for (const [nm, lv] of Object.entries(sd.levels())) {
      if (lv === null || !spot) { delete sd.sides[nm]; continue; }
      const s = spot > lv ? 1 : spot < lv ? -1 : 0, prev = sd.sides[nm];
      if (prev && prev[1] === lv && s && prev[0] && s !== prev[0]) this.events.push([sym, "cross_" + nm, m, `${sym} crossed ${s > 0 ? "above" : "below"} ${PH_LV[nm]} ${phG(lv)} (spot ${phG(spot)})`, { k: lv }]);
      if (s) sd.sides[nm] = [s, lv];
    }
  }
}
/* rules.py + phoenix_alerts.conditions: {key: [text, level strike] | null} for one rule on one ticker */
function phConditions(r, tr, sym) {
  const p = r.p, k = r.kind, out = {}, sd = tr.days.get(sym);
  if (["ph_rail", "ph_pop", "ph_cross"].includes(k)) {
    const want = { ph_rail: "rail_" + p.which, ph_pop: "pop", ph_cross: "cross_" + p.level }[k];
    for (const [s, typ, m, txt, x] of tr.events) if (typ === want && s === sym) out[`${s}|${typ}|${m}|${x.k}`] = [txt, x.k];
    return out;
  }
  if (!sd || sd.last < 0) return out;
  const [spot, row] = sd.mins.get(sd.last);
  if (k === "ph_near") {
    const lv = sd.levels()[p.level]; if (lv === null || lv === undefined) return out;
    const d = Math.abs(spot - lv); out[`${sym}|near|${p.level}`] = d <= p.dist ? [`${sym} ${phG(spot)} is $${d.toFixed(2)} from ${PH_LV[p.level]} ${phG(lv)}`, lv] : null;
    return out;
  }
  if (!row.size) return out;
  let kg = null; for (const [s, g] of row) if (kg === null || Math.abs(g) > Math.abs(row.get(kg))) kg = s;
  const kv = Math.abs(row.get(kg)) || 1;
  if (k === "ph_wbk") for (const [s, g] of row) { if (s === kg) continue; const sh = Math.abs(g) / kv * 100;
    out[`${sym}|wbk|${phG(s)}`] = sh >= p.share ? [`${sym} node ${phG(s)} is ${sh.toFixed(0)}% of the King ${phG(kg)} (spot ${phG(spot)})`, s] : null; }
  if (k === "ph_grow") {
    const old = sd.ago(sd.last, +p.mins); if (!old) return out;
    for (const [s, g] of row) { const o = Math.abs(old[1].get(s) || 0); if (!o || Math.abs(g) < p.share / 100 * kv) continue;
      const gr = (Math.abs(g) - o) / o * 100;
      out[`${sym}|grow|${phG(s)}`] = gr >= p.pct ? [`${sym} node ${phG(s)} grew ${gr >= 0 ? "+" : ""}${gr.toFixed(0)}% in ${+p.mins} min (${(Math.abs(g) / kv * 100).toFixed(0)}% of the King, spot ${phG(spot)})`, s] : null; }
  }
  return out;
}
/* Replay a set of rules over one ticker's day, the way rules.check runs them live (edge, cool-down per key; rails and
   crosses cool down per ticker). -> {fires: [{ri, m, i, spot, txt, k}], rails: [{m, K, C, F, flip}], rows} */
function phReplay(d, rulesIn, sym) {
  const rows = phRows(d), tr = new PhTracker(), st = rulesIn.map(() => ({ prev: {}, last: {} })), fires = [], rails = [];
  for (const r of rows) {
    tr.events = [];
    tr.add(sym, r.m, r.spot, r.row);
    const sd = tr.days.get(sym), L = sd.levels(); rails.push({ m: r.m, i: r.i, K: L.king, C: L.ceiling, F: L.floor, flip: L.flip });
    rulesIn.forEach((rule, ri) => {
      const cur = phConditions(rule, tr, sym), S = st[ri], cool = (rule.cool ?? 15) * 60;
      for (const [key, v] of Object.entries(cur)) {
        if (!v || S.prev[key]) continue;
        const ck = ["ph_rail", "ph_cross"].includes(rule.kind) ? key.split("|").slice(0, 2).join("|") : key, now = r.m * 60;
        if (ck in S.last && now - S.last[ck] < cool) continue;
        S.last[ck] = now;
        fires.push({ ri, m: r.m, i: r.i, spot: r.spot, txt: v[0].startsWith(sym + " ") ? v[0].slice(sym.length + 1) : v[0], k: v[1] });
      }
      S.prev = Object.fromEntries(Object.entries(cur).map(([a, b]) => [a, !!b]));
    });
  }
  return { fires, rails, rows };
}
/* what price did after a fire: move at +15/+30/+60 min (%), toward the fire's level, and whether it touched the level in 60 min */
function phAfter(rows, f) {
  const at = mins => { let best = null; for (const r of rows) if (r.m >= f.m + mins) { best = r; break; } return best; };
  const dir = f.k != null && f.k !== f.spot ? Math.sign(f.k - f.spot) : 0, o = {};
  for (const w of [15, 30, 60]) { const r = at(w); o["m" + w] = r ? (r.spot - f.spot) / f.spot * 100 : null; o["t" + w] = r && dir ? dir * (r.spot - f.spot) / f.spot * 100 : null; }
  let reach = null;
  if (dir) { reach = false; for (const r of rows) { if (r.m <= f.m) continue; if (r.m > f.m + 60) break; if ((dir > 0 && r.spot >= f.k) || (dir < 0 && r.spot <= f.k)) { reach = true; break; } } }
  o.reach = reach; o.dir = dir;
  return o;
}
const PH_KINDS = {
  ph_grow: "🔥 Node grows fast", ph_pop: "⚡ Pop", ph_rail: "🛤 Rail moves", ph_wbk: "🤴 Would-be King", ph_near: "🎯 Price near a rail", ph_cross: "↕ Price crosses a rail" };
function phDesc(r) {
  const p = r.p || {}, lv = PH_LV[p.level] || "";
  return { ph_grow: `a node (≥${p.share}% of King) grows ≥ ${p.pct}% in ${p.mins} min`, ph_pop: "⚡ pop (2× in 15 min)", ph_rail: `STEADY ${p.which} moves`,
    ph_wbk: `a node reaches ${p.share}% of the King`, ph_near: `price within $${p.dist} of ${lv}`, ph_cross: `price crosses ${lv}` }[r.kind] || r.kind;
}
/* one-tap starting strategies (each a set of rules) */
const PH_PRESETS = [
  { id: "pop", nm: "⚡ POP WATCH", ds: "A strike doubles in 15 min and is 10%+ of the map, near price.", rules: [{ kind: "ph_pop", p: {} }] },
  { id: "build", nm: "🔥 FAST BUILD", ds: "A node at least 25% of the King grows 50% in 15 min.", rules: [{ kind: "ph_grow", p: { pct: 50, mins: 15, share: 25 } }] },
  { id: "rapid", nm: "🚀 5-MIN SURGE", ds: "A node at least 25% of the King grows 30% in 5 min.", rules: [{ kind: "ph_grow", p: { pct: 30, mins: 5, share: 25 } }] },
  { id: "king", nm: "👑 KING MOVES", ds: "The STEADY King moves to a new strike (held 3 candles).", rules: [{ kind: "ph_rail", p: { which: "king" } }] },
  { id: "rails", nm: "🧱 CEILING / FLOOR MOVE", ds: "The ceiling or the floor moves (a roll up or down).", rules: [{ kind: "ph_rail", p: { which: "ceiling" } }, { kind: "ph_rail", p: { which: "floor" } }] },
  { id: "wbk", nm: "🤴 WOULD-BE KING", ds: "A node reaches 80% of the King: a King change may be coming.", rules: [{ kind: "ph_wbk", p: { share: 80 } }] },
  { id: "intoking", nm: "🎯 INTO THE KING", ds: "Price comes within $0.50 of the King (pin / magnet test).", rules: [{ kind: "ph_near", p: { level: "king", dist: 0.5 } }] },
  { id: "break", nm: "↕ RAIL BREAK", ds: "Price closes through the ceiling or the floor.", rules: [{ kind: "ph_cross", p: { level: "ceiling" } }, { kind: "ph_cross", p: { level: "floor" } }] },
  { id: "flip", nm: "γ FLIP CROSS", ds: "Price crosses the γ flip (regime change).", rules: [{ kind: "ph_cross", p: { level: "flip" } }] },
  { id: "roll", nm: "🔄 KING ROLL + TEST", ds: "The King moves, and price comes within $0.50 of the King.", rules: [{ kind: "ph_rail", p: { which: "king" } }, { kind: "ph_near", p: { level: "king", dist: 0.5 } }] }];
const PH_DEF = { ph_grow: { pct: 50, mins: 15, share: 25 }, ph_pop: {}, ph_rail: { which: "king" }, ph_wbk: { share: 80 }, ph_near: { level: "king", dist: 0.5 }, ph_cross: { level: "ceiling" } };
if (typeof module !== "undefined") module.exports = { PHX, phRows, phFlipAt, PhSym, PhTracker, phConditions, phReplay, phAfter, PH_PRESETS, PH_KINDS, PH_DEF, phDesc };
