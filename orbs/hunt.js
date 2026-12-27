/* 🎯 HUNT (v6.37): how node traders find a play, drawn on PHOENIX.
   Built from the Dec 27 study of three SkyLit traders' posts (Glitch, Simply, Tirth): they all trade a bounce off the
   ceiling or floor node on its 1st or 2nd touch and target the next big node; Glitch skips the middle of the two
   biggest nodes; Simply wants a steady map; Tirth watches ceilings and floors roll.
   Tested on 17 stored SPY days (Dec 2-24, 79 touch plays): the touch alone was a coin flip (24 hit, 39 stopped);
   steady map and node speed did not help; only the touched node's DNA split them: churning nodes 5 of 28 hit,
   loading / drifting 10 of 26. So HUNT shows three lanes (TOUCH, DNA, REGIME), skips a churning node, and says so.
   Always on the nearest expiry's GEX (g0), whatever map is picked above. Nothing here is a tested edge yet. */
"use strict";
const HUNT = { on: (() => { try { return localStorage.getItem("ph_hunt") !== "0"; } catch (e) { return true; } })(),
               cache: {}, dna: {}, dnaAt: {}, dnaErr: {} };
const HU = { touch: 0.35, rearm: 0.8, edge: 0.75, near: 10, roll: 20, minK: 0.25, popMin: 400 };   // $ / minutes; popMin in $0.1M
const HU_TEST = "On 17 days, bounces off churning nodes hit 5 of 28";

function huIdx(P) { const d = P.d; return Math.min(S.rp && S.cur != null ? S.cur : d.T.length - 1, d.T.length - 1); }
const huMin = (d, i) => { const x = new Date(d.T[i] * 1000); return x.getUTCHours() * 60 + x.getUTCMinutes(); };

// every minute of the day: King, ceiling, floor, middle, regime, touches and the touch plays (outcome known only once
// price got there, so a replay never shows what came later)
function huSeries(d) {
  const key = d.sym + d.date, hit = HUNT.cache[key];   // one per ticker and day; rebuilt when the live day grows
  if (hit && hit.n === d.T.length && hit.d === d) return hit.v;
  const M = d.g0, n = d.T.length, out = [], taps = {}, plays = [];
  for (let i = 0; i < n; i++) {
    const row = M[i] || [], px = d.P[i];
    let K = -1, C = -1, F = -1, net = 0;
    for (let j = 0; j < row.length; j++) {
      const a = Math.abs(row[j] || 0); net += row[j] || 0; if (!a) continue;
      if (K < 0 || a > Math.abs(row[K])) K = j;
      if (Math.abs(d.k[j] - px) > HU.near) continue;
      if (d.k[j] > px + 0.15 && (C < 0 || a > Math.abs(row[C]))) C = j;
      if (d.k[j] < px - 0.15 && (F < 0 || a > Math.abs(row[F]))) F = j;
    }
    const near = row.map((v, j) => [Math.abs(v || 0), j]).filter(x => x[0] && Math.abs(d.k[x[1]] - px) <= HU.near).sort((a, b) => b[0] - a[0]);
    let eq = null;
    if (near.length > 1) { const a = d.k[near[0][1]], b = d.k[near[1][1]]; if (Math.min(a, b) < px && px < Math.max(a, b) && Math.abs(a - b) >= 4) eq = (a + b) / 2; }
    let j0 = i; while (j0 > 0 && d.T[i] - d.T[j0 - 1] <= HU.roll * 60) j0--;
    const was = out[j0] || {};
    const rc = C < 0 || was.C == null || was.C < 0 ? 0 : Math.sign(d.k[C] - d.k[was.C]), rf = F < 0 || was.F == null || was.F < 0 ? 0 : Math.sign(d.k[F] - d.k[was.F]);
    const e = { C, F, K, eq, net, rc, rf, tc: 0, tf: 0 };
    for (const j of new Set([C, F, K].filter(x => x >= 0))) {
      const t = taps[j] || (taps[j] = { n: 0, armed: true }), dist = Math.abs(px - d.k[j]);
      if (dist <= HU.touch && t.armed) {
        t.n++; t.armed = false;
        const side = j === C ? -1 : j === F ? 1 : 0, big = Math.abs(row[j]) >= HU.minK * Math.abs(row[K]) || j === K;
        if (side && t.n <= 2 && big && huMin(d, i) <= 930) {
          const tg = huNext(d.k, row, d.k[j], side), stop = d.k[j] - side;
          plays.push({ i, side, k: d.k[j], tap: t.n, entry: px, stop, tgt: tg != null ? tg : d.k[j] + 2 * side, res: null, x: null });
        }
      } else if (dist >= HU.rearm) t.armed = true;
    }
    if (C >= 0) e.tc = taps[C]?.n || 0;
    if (F >= 0) e.tf = taps[F]?.n || 0;
    out.push(e);
  }
  for (const p of plays) for (let q = p.i + 1; q < n; q++) {
    const px = d.P[q];
    if (p.side < 0 ? px >= p.stop : px <= p.stop) { p.res = "STOP"; p.x = q; break; }
    if (p.side < 0 ? px <= p.tgt : px >= p.tgt) { p.res = "TARGET"; p.x = q; break; }
  }
  const v = { ev: out, plays }; HUNT.cache[key] = { n, d, v }; return v;
}
// the biggest node 1.5 to 10 points past k in the bounce direction
function huNext(ks, row, k, dir) {
  let best = null, bv = 0;
  ks.forEach((x, j) => { const ok = dir > 0 ? x >= k + 1.5 && x <= k + 10 : x <= k - 1.5 && x >= k - 10; if (ok && Math.abs(row[j] || 0) > bv) { bv = Math.abs(row[j]); best = x; } });
  return best;
}

// ---- simple DNA: the GHOST file's session letters (all expiries), last 5 sessions before today ----
const HU_DOT = c => c === "O" ? "#4ade80" : c === "F" ? "#fbbf24" : c === "S" ? "#f87171" : c === "-" ? "#1e293b" : "#64748b";
const HU_WORD = { LOADING: ["▲ LOADING", "#4ade80"], DRIFTING: ["≈ DRIFTING", "#cbd5e1"], CHURNING: ["⟳ CHURNING", "#fbbf24"], FADING: ["▼ FADING", "#f87171"] };
const HU_SAYS = { O: "new contracts opened", F: "traded more than its OI", S: "shrank", P: "price came closer", T: "time to expiry", V: "IV moved it", M: "price, IV or time", "=": "flat", "-": "no reading" };
function huState(L) {
  if (!L) return null;
  if (L.slice(-1) === "S" || (L.match(/S/g) || []).length >= 3) return "FADING";
  if ((L.match(/F/g) || []).length >= 2) return "CHURNING";
  if ((L.match(/O/g) || []).length >= 2) return "LOADING";
  return "DRIFTING";
}
async function huLoadDna(sym) {
  if (HUNT.dnaAt[sym] && Date.now() - HUNT.dnaAt[sym] < 300000) return;
  HUNT.dnaAt[sym] = Date.now();
  try {
    const id = (localStorage.getItem("gexvex_gist_id") || "").trim(); if (!id) { HUNT.dnaErr[sym] = "no Gist set in the app"; return; }
    let owner = localStorage.getItem(`gexvex_gist_owner_${id}`);
    if (!owner) { const r = await fetch(`https://api.github.com/gists/${id}`, { cache: "no-store" }); owner = r.ok ? (await r.json()).owner?.login : null;
      if (!owner) { HUNT.dnaErr[sym] = "couldn't find the Gist"; return; } localStorage.setItem(`gexvex_gist_owner_${id}`, owner); }
    const r = await fetch(`https://gist.githubusercontent.com/${owner}/${id}/raw/gexvex_ghost_${sym}.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) { HUNT.dnaErr[sym] = r.status === 404 ? `no GHOST file for ${sym}` : `GHOST file error ${r.status}`; return; }
    const j = await r.json(), b = j.block || {};
    const m = {}; (b.k || []).forEach((k, i) => { if (b.dna?.[i]) m[+k] = b.dna[i]; });
    HUNT.dna[sym] = { date: j.date || "", m }; HUNT.dnaErr[sym] = "";
  } catch (e) { HUNT.dnaErr[sym] = "GHOST file unreachable"; }
  PANES.forEach(P => P.sym === sym && P.d && huntCard(P));
}
// letters known at the open of S.day: GHOST's last letter is "today so far" when its file is from that day
function huDna(sym, k) {
  const D = HUNT.dna[sym]; if (!D || !D.m[k] || !S.day) return null;
  if (D.date && S.day < D.date) return null;   // a past day: its DNA isn't stored here
  const s = D.m[k], L = (D.date === S.day ? s.slice(0, -1) : s).slice(-5);
  return L.length ? { L, st: huState(L) } : null;
}

// ---- the play right now ----
function huTicket(P, i) {
  const d = P.d, e = huSeries(d).ev[i], px = d.P[i], k = j => j >= 0 ? d.k[j] : null;
  if (e.eq != null && Math.abs(px - e.eq) < HU.edge) return { head: "WAIT · price is in the middle", tone: "#facc15", l1: `Midpoint ${fmtK(e.eq)} of the two biggest nodes. Dealers do best there.`, dir: 0 };
  const dc = e.C >= 0 ? k(e.C) - px : 99, df = e.F >= 0 ? px - k(e.F) : 99;
  if (Math.min(dc, df) <= HU.edge) {
    const up = dc <= df, node = up ? k(e.C) : k(e.F), tc = up ? e.tc : e.tf, tap = Math.abs(px - node) <= HU.touch ? Math.max(tc, 1) : tc + 1;
    if (tap >= 3) return { head: `SKIP · touch ${tap} on ${fmtK(node)}`, tone: "#fb923c", l1: "The 3rd and later touches break more often. Wait for a fresh node.", dir: 0, node };
    const N = huDna(P.sym, node);
    if (N && N.st === "CHURNING") return { head: `SKIP · ${fmtK(node)} is churning`, tone: "#fbbf24", l1: `Traded through on 2+ of its last 5 days. ${HU_TEST}.`, dir: 0, node };
    const tg = huNext(d.k, mat0(d, i), node, up ? -1 : 1) ?? node + (up ? -2 : 2);
    return { head: `${up ? "SHORT ▼" : "LONG ▲"} off ${fmtK(node)} · touch ${tap}`, tone: up ? "#fb923c" : "#22c55e", dir: up ? -1 : 1, node, stop: node + (up ? 1 : -1), tgt: tg,
             l1: `Stop ${fmtK(node + (up ? 1 : -1))} · target ${fmtK(tg)}, the next big node ${up ? "below" : "above"}${N ? ` · node ${HU_WORD[N.st][0].slice(2).toLowerCase()}` : ""}.` };
  }
  return { head: "WAIT · no edge in reach", tone: "#facc15", l1: `Ceiling ${e.C >= 0 ? fmtK(k(e.C)) : "—"} is ${dc < 99 ? dc.toFixed(2) : "—"} up · floor ${e.F >= 0 ? fmtK(k(e.F)) : "—"} is ${df < 99 ? df.toFixed(2) : "—"} down.`, dir: 0 };
}
const mat0 = (d, i) => d.g0[i] || [];

// ---- on the chart: three lanes along the bottom, the play's lines, and the day's touch plays ----
window.huntPaint = (P, c, m) => {
  const d = P.d; if (!HUNT.on || !d || !d.g0 || !P.bars.length) return;
  const H = huSeries(d), ts = P.ch.timeScale(), barW = Math.max(2, ts.options().barSpacing || 6), i = huIdx(P), Y = k => P.se.priceToCoordinate(k);
  const lane = [m.height - 66, m.height - 57, m.height - 48];   // above the chart logo in the bottom corner
  c.save();
  c.fillStyle = "rgba(0,0,0,.72)"; c.fillRect(0, lane[0] - 3, m.width, 31);
  for (const b of P.bars) {
    const x = ts.timeToCoordinate(b.time); if (x == null || b.last > i) continue;
    const e = H.ev[b.last], px = d.P[b.last], mid = e.eq != null && Math.abs(px - e.eq) < HU.edge;
    const dc = e.C >= 0 ? d.k[e.C] - px : 99, df = e.F >= 0 ? px - d.k[e.F] : 99, up = dc <= df, j = up ? e.C : e.F, edge = !mid && Math.min(dc, df) <= HU.edge;
    const tn = edge ? Math.max(1, (up ? e.tc : e.tf) + (Math.min(dc, df) <= HU.touch ? 0 : 1)) : 0, N = j >= 0 ? huDna(P.sym, d.k[j]) : null;
    const w = Math.max(1, barW - 1), x0 = x - barW / 2;
    c.fillStyle = mid ? "#a16207" : edge ? (N?.st === "CHURNING" ? "#fbbf24" : tn <= 2 ? "#22c55e" : "#fb923c") : "#111827"; c.fillRect(x0, lane[0], w, 7);
    c.fillStyle = N ? { LOADING: "#4ade80", DRIFTING: "#64748b", CHURNING: "#fbbf24", FADING: "#f87171" }[N.st] : "#1e293b"; c.fillRect(x0, lane[1], w, 7);
    c.fillStyle = e.net < 0 ? "#38bdf8" : "#a78bfa"; c.fillRect(x0, lane[2], w, 7);
  }
  c.font = "700 8px Roboto Mono, monospace"; c.textBaseline = "middle"; c.textAlign = "left"; c.fillStyle = "#e2e8f0";
  ["TOUCH", "DNA", "γ"].forEach((t, r) => { c.fillStyle = "rgba(0,0,0,.8)"; c.fillRect(2, lane[r] - 1, c.measureText(t).width + 4, 9); c.fillStyle = "#e2e8f0"; c.fillText(t, 4, lane[r] + 3.5); });
  // the day's touch plays so far: ▲ / ▼ at the entry, ✓ or × once it ended
  c.font = "800 11px Roboto Mono, monospace"; c.textAlign = "center";
  for (const p of H.plays) {
    if (p.i > i) continue;
    const t = d.T[p.i] - (d.T[p.i] % (S.tf * 60)), x = ts.timeToCoordinate(t), y = Y(p.entry); if (x == null || y == null) continue;
    const done = p.res && p.x <= i, col = done ? (p.res === "TARGET" ? "#22c55e" : "#fb923c") : "#e2e8f0";
    c.fillStyle = col; c.fillText((p.side > 0 ? "▲" : "▼") + (done ? (p.res === "TARGET" ? "✓" : "×") : ""), x, y + (p.side > 0 ? 12 : -10));
  }
  // the play now: entry, stop and target from the live edge to the right side
  const T = huTicket(P, i), last = P.bars[P.bars.length - 1], xn = ts.timeToCoordinate(last.time);
  if (T.dir && xn != null) {
    [[T.node, "#facc15", [], "IN"], [T.stop, "#fb923c", [4, 3], "STOP"], [T.tgt, "#22c55e", [4, 3], "TGT"]].forEach(([k, col, dash, lab]) => {
      const y = Y(k); if (y == null) return;
      c.strokeStyle = col; c.lineWidth = 1.4; c.setLineDash(dash); c.beginPath(); c.moveTo(xn, y); c.lineTo(m.width, y); c.stroke(); c.setLineDash([]);
      c.font = "800 9px Roboto Mono, monospace"; c.textAlign = "right"; c.fillStyle = col; c.fillText(`${lab} ${fmtK(k)}`, m.width - 4, y - 6);
    });
  }
  // touches on today's ceiling and floor, next to the live edge
  const e = H.ev[i];
  if (xn != null) [[e.C, e.tc], [e.F, e.tf]].forEach(([j, n]) => { if (j < 0 || !n) return; const y = Y(d.k[j]); if (y == null) return;
    c.font = "800 10px Roboto Mono, monospace"; c.textAlign = "left"; c.fillStyle = n >= 3 ? "#fb923c" : "#facc15"; c.fillText(`T${n}`, xn + 8, y); });
  c.restore();
};

// ---- the HUNT card under the node ladder ----
window.huntTog = () => { HUNT.on = !HUNT.on; try { localStorage.setItem("ph_hunt", HUNT.on ? "1" : "0"); } catch (e) {} PANES.forEach(P => { huntCard(P); P.prim.req && P.prim.req(); }); };
window.huntJump = dir => { const P = PANES[0], d = P?.d; if (!d) return;
  const pts = huSeries(d).plays.map(p => p.i), i = huIdx(P);
  const n = dir > 0 ? pts.find(x => x > i) : pts.filter(x => x < i).pop();
  if (n == null) { flash(dir > 0 ? "No later touch play today." : "No earlier touch play today."); return; }
  if (!S.rp) { S.rp = true; S.play = false; PANES.forEach(p => p.key = ""); }
  seek(n);
};
window.huntCard = P => {
  const el = P.el.querySelector(".hunt"), d = P.d; if (!el) return;
  if (!d || !d.g0) { el.innerHTML = ""; return; }
  if (!HUNT.on) { el.innerHTML = `<button class="hu-off" onclick="huntTog()">🎯 HUNT off · tap to show</button>`; return; }
  if (!HUNT.dna[P.sym] && !HUNT.dnaErr[P.sym]) huLoadDna(P.sym);
  const i = huIdx(P), T = huTicket(P, i), e = huSeries(d).ev[i], H = huSeries(d);
  const chip = (role, j, col) => { if (j < 0) return ""; const k = d.k[j], N = huDna(P.sym, k);
    return `<div class="hu-c" style="border-color:${col}"><i style="color:${col}">${role}</i><b>${fmtK(k)}</b>`
      + (N ? `<em style="color:${HU_WORD[N.st][1]}">${HU_WORD[N.st][0]}</em><span title="${[...N.L].map(x => HU_SAYS[x] || x).join(" · ")}">${[...N.L].map(x => `<s style="background:${HU_DOT(x)}"></s>`).join("")}</span>` : `<em class="mu">no DNA</em>`) + `</div>`; };
  const done = H.plays.filter(p => p.res && p.x <= i);
  const why = HUNT.dnaErr[P.sym] ? `DNA: ${HUNT.dnaErr[P.sym]}.` : HUNT.dna[P.sym] && S.day < HUNT.dna[P.sym].date ? "DNA shows on today only." : "";
  el.innerHTML = `<div class="hu" style="border-color:${T.tone}"><div class="hu-h"><b>🎯 HUNT</b><span class="hu-v" style="color:${T.tone}">${T.head}</span><button class="hu-x" onclick="huntTog()" aria-label="Hide HUNT">✕</button></div>`
    + `<div class="hu-l">${T.l1}</div>`
    + `<div class="hu-cs">${chip("♛ KING", e.K, "#facc15")}${chip("▲ CEILING", e.C, "#f87171")}${chip("▼ FLOOR", e.F, "#4ade80")}</div>`
    + `<div class="hu-f"><button class="hu-j" onclick="huntJump(-1)">⏮ touch</button><span>${done.length ? `${done.filter(p => p.res === "TARGET").length} hit · ${done.filter(p => p.res === "STOP").length} stopped today` : "no touch play ended yet"}${why ? ` · ${why}` : ""}</span><button class="hu-j" onclick="huntJump(1)">touch ⏭</button></div>`
    + `<div class="hu-t">Lanes: TOUCH green playable · amber churning node · orange 3rd touch · DNA of the nearest edge · γ blue negative (runs), violet positive (chops). Not a tested edge: on 17 days the touch alone was a coin flip.</div></div>`;
};
