# Node pop test: a 0DTE node's |GEX| grows >= X times in W minutes and holds >= SH of the map.
# Does price go to it in the next H minutes? Compared with a fake level at the same distance on the other side.
import json, glob, os, sys, statistics as st, math, collections
G = sys.argv[1]
def run(X=2.0, W=15, SH=0.10, H=60, key="g0", lo=0.15, hi=1.5, syms=None):
    ev = []
    for f in glob.glob(f"{G}/*/*.json"):
        d = json.load(open(f)); sym = d["sym"]
        if syms and sym not in syms: continue
        K, S, M = d["k"], d["spot"], d[key]; n = len(S)
        done = set()
        for t in range(W, n - 5):
            tot = sum(abs(x) for x in M[t]) or 1
            for i, k in enumerate(K):
                if k in done: continue
                a, b = abs(M[t][i]), abs(M[t - W][i])
                if a < SH * tot or a < X * max(b, 1e-9) or b == 0 and a < SH * tot: continue
                if b == 0: continue  # needs a prior value to call it growth
                sp = S[t]; dist = (k - sp) / sp * 100
                if not (lo <= abs(dist) <= hi): continue
                done.add(k)
                fut = S[t + 1: min(n, t + 1 + H)]
                end = fut[-1]
                hit = any((p >= k) if k > sp else (p <= k) for p in fut)
                fk = sp - (k - sp)
                fhit = any((p >= fk) if fk > sp else (p <= fk) for p in fut)
                sgn = 1 if k > sp else -1
                mv = (end / sp - 1) * 100
                ev.append(dict(sym=sym, day=d["date"], t=t, dist=dist, pos=M[t][i] > 0, hit=hit, fhit=fhit,
                               dirmv=sgn * mv, longmv=mv, toward=sgn * mv > 0))
    return ev
def rep(ev, lab):
    if not ev: print(lab, "no events"); return
    n = len(ev); m = lambda xs: sum(xs) / len(xs)
    byd = collections.defaultdict(list)
    for e in ev: byd[e["day"]].append(e["dirmv"])
    da = [m(v) for v in byd.values()]
    t = m(da) / (st.stdev(da) / math.sqrt(len(da))) if len(da) > 2 and st.stdev(da) else float("nan")
    print(f"{lab}: n={n} days={len(byd)} | reached {m([e['hit'] for e in ev])*100:.1f}% vs fake {m([e['fhit'] for e in ev])*100:.1f}%"
          f" | toward node {m([e['toward'] for e in ev])*100:.1f}% avg {m([e['dirmv'] for e in ev]):+.3f}%"
          f" | just long {m([e['longmv']>0 for e in ev])*100:.1f}% avg {m([e['longmv'] for e in ev]):+.3f}%"
          f" | day-avg toward {m(da):+.3f}% t={t:.2f} up-days {sum(x>0 for x in da)}/{len(da)}")
if __name__ == "__main__":
    IDX = {"SPY", "QQQ", "SPX", "IWM"}
    base = run(); rep(base, "MAIN all tickers 2x/15m share10% 60m")
    rep([e for e in base if e["sym"] in IDX], "  index only")
    rep([e for e in base if e["sym"] not in IDX], "  single stocks")
    rep([e for e in base if e["pos"]], "  +GEX nodes")
    rep([e for e in base if not e["pos"]], "  -GEX nodes")
    rep([e for e in base if e["dist"] > 0], "  node above spot")
    rep([e for e in base if e["dist"] < 0], "  node below spot")
    for X, W, SH in [(1.5, 15, .1), (3, 15, .1), (2, 5, .1), (2, 30, .1), (2, 15, .2), (2, 15, .05)]:
        rep(run(X=X, W=W, SH=SH), f"variant {X}x/{W}m share{int(SH*100)}%")
    rep(run(key="gA"), "all-expiry map 2x/15m share10%")
    rep(run(H=30), "horizon 30m"); rep(run(H=120), "horizon 120m")
