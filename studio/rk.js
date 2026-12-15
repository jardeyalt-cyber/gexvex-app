/* ☠ REAPER backtest engine (v5.82). Runs REAPER's alerts minute by minute over PHOENIX day files (phRows in phx.js).
   The King here is REAPER's: the raw biggest |GEX| strike of the nearest expiry each minute (not PHOENIX's STEADY rail).
   Live twins (bot reaper.py): rk_kdist = kdist(), rk_wall = wall_setup()/wall_check(), rk_flip = flip_check().
   roll_mode.py for rk_roll. The others are backtest-only reads of REAPER's scanner (WOULD-BE KINGS, GROWING, a tracked node). */
"use strict";
const RK = { KDIST_REARM: 0.5, WALL_TGT: 0.2, MIN_USD: 4, FLIP_BUF: 0.03, ROLL_LEAD: 0.10, ROLL_HOLD: 3, ROLL_SHRINK: 0.25, ROLL_CHAIN: 45 };
const rkKing = row => { let k = null; for (const [s, g] of row) if (k === null || Math.abs(g) > Math.abs(row.get(k))) k = s; return k; };
const rkMinMove = spot => Math.max(1.0, spot * 0.0015);
const rkM = x => { x = Math.abs(x) * 1e5; return x >= 1e9 ? `$${(x / 1e9).toFixed(1)}B` : x >= 1e6 ? `$${(x / 1e6).toFixed(0)}M` : `$${(x / 1e3).toFixed(0)}K`; };  // rows are $0.1M

/* one rule's state machine; feed(r, ago) -> [{txt, k}] fired this minute */
function rkRule(rule) {
  const p = rule.p, st = { far: null, fk: null, ft: null, armed: true, king: null, side: null, f: null, base: null, peak: null, near: null, shrunk: false, tk: null,
    roll: { cand: null, n: 0, peak: {}, last: null }, open: null, done: false };
  const cool = (rule.cool ?? 15);
  return function feed(r, ago) {
    const row = r.row, spot = r.spot, m = r.m, out = [], king = rkKing(row); if (king === null) return out;
    const kg = Math.abs(row.get(king));
    if (rule.kind === "rk_kdist") {           // reaper.kdist
      if (st.done) return out;
      const d = +(king - spot).toFixed(2), far = Math.abs(d) >= p.dist;
      if (st.far !== null && Math.abs(d) < p.dist - RK.KDIST_REARM) st.far = null;
      const newKing = st.far !== null && st.fk !== king, ok = st.ft === null || m - st.ft >= cool;
      if (far && ok && (st.far === null || (p.rep === "every" && newKing))) {
        st.far = true; st.fk = king; st.ft = m; if (p.rep !== "every") st.done = true;
        out.push({ txt: `king ${phG(king)} is $${Math.abs(d).toFixed(2)} ${d > 0 ? "above" : "below"} spot (≥ $${p.dist})`, k: king });
      }
    }
    if (rule.kind === "rk_wall") {            // reaper.wall_setup + wall_check, one ticker
      if (st.king !== null && st.king !== king) st.armed = true;
      st.king = king;
      if (spot >= king || (king - spot) / spot * 100 > 2 * p.pct) st.armed = true;
      const g = row.get(king);
      if (g > 0 && king > spot) {
        const lag = ago(15), lg = lag ? lag.row.get(king) : null, grow = lg ? Math.round(100 * (Math.abs(g) / Math.abs(lg) - 1)) : null;
        let tgt = null, tg = 0; for (const [s, x] of row) if (s <= spot - RK.MIN_USD && Math.abs(x) >= RK.WALL_TGT * Math.abs(g) && Math.abs(x) > tg) { tg = Math.abs(x); tgt = s; }
        const pct = (king - spot) / spot * 100;
        if (tgt !== null && pct <= p.pct && !(grow !== null && grow < 0) && st.armed && (st.ft === null || m - st.ft >= cool)) {
          st.armed = false; st.ft = m;
          out.push({ txt: `🧱 cyan wall ${phG(king)} · spot $${(king - spot).toFixed(2)} under · target ${phG(tgt)} ($${(spot - tgt).toFixed(2)})`, k: tgt });
        }
      }
    }
    if (rule.kind === "rk_flip") {            // reaper.flip_check (flip = zero40's, unheld)
      const f = phFlipAt(row, spot); if (f === null) return out;
      const past = Math.abs(spot - f) / spot * 100 >= RK.FLIP_BUF, side = spot > f ? "above" : "below";
      if (st.f === null || Math.abs(st.f - f) > Math.max(1.0, 0.005 * spot)) { st.f = f; st.side = past ? side : null; return out; }
      st.f = f; if (!past) return out;
      if (st.side === null) { st.side = side; return out; }
      if (side === st.side) return out;
      st.side = side;
      let up = null; for (const [s, g] of row) if (s > f && (up === null || s < up[0])) up = [s, g];
      const intoPos = (side === "above") === (!!up && up[1] > 0);
      if (p.side !== "both" && p.side !== (side === "above" ? "up" : "down")) return out;
      if (st.ft !== null && m - st.ft < cool) return out;
      st.ft = m; out.push({ txt: `${side === "above" ? "▲ above" : "▼ below"} γ flip ${phG(f)} · now ${intoPos ? "+γ" : "−γ"}`, k: null });
    }
    if (rule.kind === "rk_wbk") {             // 🔥 WOULD-BE KINGS: fastest 15m grower (not the King) at share % of the King
      const lag = ago(15); if (!lag) return out;
      let best = null, bg = 0; for (const [s, g] of row) { if (s === king) continue; const o = Math.abs(lag.row.get(s) || 0); if (!o) continue; const gr = Math.abs(g) / o - 1; if (gr > bg) { bg = gr; best = s; } }
      const sh = best === null ? 0 : Math.abs(row.get(best)) / kg * 100, on = best !== null && sh >= p.share;
      const key = on ? best : null;
      if (on && st.tk !== key && (st.ft === null || m - st.ft >= cool)) { st.ft = m; out.push({ txt: `🔥 would-be King ${phG(best)} · ${sh.toFixed(0)}% of King ${phG(king)} · +${(bg * 100).toFixed(0)}% in 15 min`, k: best }); }
      st.tk = key;
    }
    if (rule.kind === "rk_kgrow") {           // 🔥 GROWING: the King's size vs the first map of the day
      if (st.open === null) st.open = kg;
      const gr = st.open ? (kg / st.open - 1) * 100 : 0, on = gr >= p.pct;
      if (on && !st.near && (st.ft === null || m - st.ft >= cool)) { st.ft = m; out.push({ txt: `King ${phG(king)} grew +${gr.toFixed(0)}% since the open (${rkM(kg)})`, k: king }); }
      st.near = on;
    }
    if (rule.kind === "rk_track") {           // a REAPER node track on the King of the 10:00 / 12:00 map
      if (st.tk === null) { if (m < (p.at === "12:00" ? 720 : 600)) return out; st.tk = king; }
      const k = st.tk, ag = Math.abs(row.get(k) || 0), dist = +(k - spot).toFixed(2), fired = [];
      if (st.base === null) st.base = ag; st.peak = Math.max(st.peak || 0, ag);
      if (p.grow && st.base && ag >= st.base * (1 + p.grow / 100)) { fired.push(`grew +${Math.round(100 * (ag / st.base - 1))}%`); st.base = ag; }
      if (p.near) { const close = Math.abs(dist) <= p.near;
        if (close && st.near !== false) { if (st.near === true) fired.push(`price within $${Math.abs(dist).toFixed(2)}`); st.near = false; }
        else if (!close && (st.near === null || Math.abs(dist) > 2 * p.near)) st.near = true; }
      if (p.shrink && !st.shrunk && st.peak && ag <= st.peak * (1 - p.shrink / 100)) { fired.push(`shrank ${Math.round(100 * (1 - ag / st.peak))}% from its peak`); st.shrunk = true; }
      if (fired.length && (st.ft === null || m - st.ft >= cool)) { st.ft = m; out.push({ txt: `tracked ${phG(k)} (${p.at} King) · ${fired.join(" · ")}`, k }); }
    }
    if (rule.kind === "rk_roll") {            // ⇣ ROLL MODE rolls (roll_mode.py): new King 10% over the runner-up, $1+ away, 3 reads, old King −25% from its peak
      const R = st.roll; for (const [s, g] of row) R.peak[s] = Math.max(R.peak[s] || 0, Math.abs(g));
      if (st.king === null) { st.king = king; return out; }
      const cur = st.king;
      if (king !== cur) {
        let ru = 0; for (const [s, g] of row) if (s !== king) ru = Math.max(ru, Math.abs(g));
        const ok = kg >= (1 + RK.ROLL_LEAD) * ru && Math.abs(king - cur) >= rkMinMove(spot) && Math.abs(row.get(cur) || 0) <= (1 - RK.ROLL_SHRINK) * (R.peak[cur] || 0);
        if (ok) { R.n = R.cand === king ? R.n + 1 : 1; R.cand = king; } else { R.cand = null; R.n = 0; }
        if (R.n >= RK.ROLL_HOLD) {
          const dir = king > cur ? "up" : "down"; st.king = king; R.cand = null; R.n = 0;
          const chain = R.last && R.last.dir === dir && m - R.last.m <= RK.ROLL_CHAIN; R.last = { dir, m };
          if ((p.need === "any" || chain) && (p.from === "all" || m >= 870) && (st.ft === null || m - st.ft >= cool)) {
            st.ft = m; out.push({ txt: `${chain ? (dir === "down" ? "⇣ ROLLING CEILING" : "⇡ ROLLING FLOOR") : "King roll " + dir} ${phG(cur)} → ${phG(king)}`, k: king });
          }
        }
      } else { R.cand = null; R.n = 0; }
    }
    return out;
  };
}
/* replay rules over one ticker's day -> {fires, rows, lines: {king, flip}} */
function rkReplay(d, rules, sym) {
  const rows = phRows(d), feeds = rules.map(rkRule), fires = [], lines = [];
  const byM = new Map(rows.map(r => [r.m, r]));
  for (const r of rows) {
    const ago = back => { for (let b = back; b <= back + 2; b++) { const x = byM.get(r.m - b); if (x) return x; } return null; };
    lines.push({ m: r.m, K: rkKing(r.row), flip: phFlipAt(r.row, r.spot) });
    feeds.forEach((f, ri) => { for (const x of f(r, ago)) fires.push({ ri, m: r.m, i: r.i, spot: r.spot, txt: x.txt, k: x.k }); });
  }
  return { fires, rows, rails: lines.map(x => ({ m: x.m, K: x.K, C: null, F: null, flip: x.flip })) };
}
const RK_KINDS = { rk_kdist: "👑 King far from spot", rk_wall: "🧱 Cyan wall short", rk_flip: "⚡ γ flip cross", rk_roll: "⇣ King roll / rolling ceiling-floor",
  rk_wbk: "🔥 Would-be King", rk_kgrow: "🔥 King growing", rk_track: "📌 Track the King" };
const RK_LIVE = { rk_kdist: 1, rk_wall: 1, rk_flip: 1 };
function rkDesc(r) {
  const p = r.p || {};
  return { rk_kdist: `King ≥ $${p.dist} from spot (${p.rep === "every" ? "recurring" : "once"})`, rk_wall: `+γ King within ${p.pct}% above spot, target $4+ below`,
    rk_flip: `price crosses the γ flip (${p.side})`, rk_roll: `${p.need === "chain" ? "rolling ceiling / floor (2 rolls)" : "any King roll"}${p.from === "close" ? " after 2:30" : ""}`,
    rk_wbk: `fastest grower reaches ${p.share}% of the King`, rk_kgrow: `King grows ${p.pct}% since the open`,
    rk_track: `track the ${p.at} King: ${[p.grow ? "grows " + p.grow + "%" : "", p.near ? "price within $" + p.near : "", p.shrink ? "shrinks " + p.shrink + "%" : ""].filter(Boolean).join(", ")}` }[r.kind] || r.kind;
}
const RK_DEF = { rk_kdist: { dist: 4, rep: "every" }, rk_wall: { pct: 0.25 }, rk_flip: { side: "both" }, rk_roll: { need: "chain", from: "all" }, rk_wbk: { share: 70 },
  rk_kgrow: { pct: 100 }, rk_track: { at: "10:00", grow: 50, near: 0.5, shrink: 50 } };
const RK_PRESETS = [
  { id: "kfar", nm: "👑 KING FAR $4", ds: "The King sits $4+ from spot (REAPER's 👑 track, recurring).", rules: [{ kind: "rk_kdist", p: { dist: 4, rep: "every" } }] },
  { id: "kfar2", nm: "👑 KING FAR $2", ds: "Same at $2: more fires, for SPY / QQQ-size moves.", rules: [{ kind: "rk_kdist", p: { dist: 2, rep: "every" } }] },
  { id: "wall", nm: "🧱 CYAN WALL SHORT", ds: "+γ King just above spot (≤0.25%), a $4+ target below, King not shrinking.", rules: [{ kind: "rk_wall", p: { pct: 0.25 } }] },
  { id: "flip", nm: "⚡ FLIP CROSS", ds: "Price crosses the gamma flip, either way.", rules: [{ kind: "rk_flip", p: { side: "both" } }] },
  { id: "rollc", nm: "⇣ ROLLING CEILING / FLOOR", ds: "Two King rolls the same way inside 45 min (ROLL MODE).", rules: [{ kind: "rk_roll", p: { need: "chain", from: "all" } }] },
  { id: "rolllate", nm: "⇣ LAST-HOUR ROLLS", ds: "Any King roll after 2:30 PM (ROLL MODE window).", rules: [{ kind: "rk_roll", p: { need: "any", from: "close" } }] },
  { id: "wbk", nm: "🔥 WOULD-BE KINGS", ds: "The fastest-growing node reaches 70% of the King.", rules: [{ kind: "rk_wbk", p: { share: 70 } }] },
  { id: "kgrow", nm: "🔥 KING DOUBLES", ds: "The King's GEX doubles since the first map.", rules: [{ kind: "rk_kgrow", p: { pct: 100 } }] },
  { id: "track", nm: "📌 TRACK THE 10:00 KING", ds: "Grows 50%, price within $0.50, or shrinks 50% from its peak.", rules: [{ kind: "rk_track", p: { at: "10:00", grow: 50, near: 0.5, shrink: 50 } }] }];
if (typeof module !== "undefined") module.exports = { RK, rkRule, rkReplay, RK_KINDS, RK_PRESETS, RK_DEF, rkDesc, RK_LIVE };
