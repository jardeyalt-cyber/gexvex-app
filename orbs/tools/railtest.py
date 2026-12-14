# When price comes within 0.25% of the ceiling (biggest node above) or floor (biggest below), does that wall
# break within 30 min? Split by whether the wall grew or shrank over the prior 15 min. One test per wall per day.
import json, glob, sys, collections, statistics as st, math
G = sys.argv[1]; NEAR, H, W = 0.25, 30, 15
def walls(row, ks, px, mx):
    C = F = None
    for j, k in enumerate(ks):
        a = abs(row[j])
        if a < 0.1 * mx: continue
        if k > px and (C is None or a > abs(row[C])): C = j
        if k < px and (F is None or a > abs(row[F])): F = j
    return C, F
R = collections.defaultdict(list)
for f in glob.glob(f"{G}/*/*.json"):
    d = json.load(open(f)); K, S, M = d["k"], d["spot"], d["g0"]; seen = set()
    for t in range(W, len(S) - H):
        mx = max(abs(x) for x in M[t]) or 1
        C, F = walls(M[t], K, S[t], mx)
        for side, j in (("ceil", C), ("floor", F)):
            if j is None or (side, j) in seen: continue
            dist = abs(K[j] - S[t]) / S[t] * 100
            if dist > NEAR: continue
            seen.add((side, j))
            g = abs(M[t][j]) / max(abs(M[t - W][j]), 1)
            grow = "grew" if g >= 1.2 else "shrank" if g <= 0.8 else "flat"
            fut = S[t + 1: t + 1 + H]
            broke = any(p > K[j] * 1.0005 for p in fut) if side == "ceil" else any(p < K[j] * 0.9995 for p in fut)
            mv = (fut[-1] / S[t] - 1) * 100 * (1 if side == "ceil" else -1)   # + = through the wall
            R[(side, grow)].append((broke, mv, d["date"], d["sym"]))
            R[(side, "all")].append((broke, mv, d["date"], d["sym"]))
for side in ("ceil", "floor"):
    for grow in ("all", "grew", "flat", "shrank"):
        v = R[(side, grow)]
        if not v: continue
        byd = collections.defaultdict(list)
        for b, m, day, s in v: byd[day].append(m)
        da = [sum(x) / len(x) for x in byd.values()]
        t = (sum(da) / len(da)) / (st.stdev(da) / math.sqrt(len(da))) if len(da) > 2 and st.stdev(da) else float("nan")
        print(f"{side:5} {grow:6} n={len(v):4} broke {sum(b for b,_,_,_ in v)/len(v)*100:5.1f}%  move through it in 30m avg {sum(m for _,m,_,_ in v)/len(v):+.3f}%  day t {t:+.2f}")
