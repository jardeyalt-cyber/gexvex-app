# Build per-ticker per-day strike grids (1-min, RTH) from the bot's history backups.
import sqlite3, zlib, json, sys, os, glob
from datetime import datetime
from zoneinfo import ZoneInfo
ET = ZoneInfo("America/New_York")
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
for db in sorted(glob.glob(f"{src}/h*.db")):
    day = os.path.basename(db)[1:11]
    c = sqlite3.connect(db)
    per = {}  # sym -> {minute: (ts, spot, {exp: (k,g,v)})}
    for ts, z in c.execute("select ts, z from snapshots where date_et=? order by ts", (day,)):
        d = datetime.fromtimestamp(ts, ET); m = d.hour * 60 + d.minute
        if m < 570 or m > 960: continue
        s = json.loads(zlib.decompress(z)); B = (s.get("zero40") or {}).get("blocks") or {}
        for sym, b in B.items():
            ex = b.get("exps") if isinstance(b, dict) else None
            if not ex: continue
            spot = ex[0].get("spot")
            if not spot: continue
            per.setdefault(sym, {})[m] = (ts, spot, {e["exp"]: (e.get("k") or [], e.get("g") or [], e.get("v") or []) for e in ex if e.get("k")})
    for sym, mins in per.items():
        ms = sorted(mins); exps = sorted({e for m in ms for e in mins[m][2]})
        if not exps: continue
        exps = [e for e in exps if e >= day] or exps; e0 = exps[0]
        ks = sorted({k for m in ms for e in mins[m][2] for k in mins[m][2][e][0]})
        ki = {k: i for i, k in enumerate(ks)}
        rows = []
        for m in ms:
            ts, spot, E = mins[m]
            g0 = [0.0] * len(ks); gA = [0.0] * len(ks); v0 = [0.0] * len(ks); vA = [0.0] * len(ks)
            for e, (K, G, V) in E.items():
                if e < day: continue
                for j, k in enumerate(K):
                    i = ki[k]; g = G[j] if j < len(G) else 0; v = V[j] if j < len(V) else 0
                    gA[i] += g or 0; vA[i] += v or 0
                    if e == e0: g0[i] = g or 0; v0[i] = v or 0
            rows.append([ts, spot, g0, gA, v0, vA])
        os.makedirs(f"{out}/{sym}", exist_ok=True)
        json.dump({"sym": sym, "date": day, "exp0": e0, "exps": exps, "k": ks,
                   "t": [r[0] for r in rows], "spot": [r[1] for r in rows],
                   "g0": [r[2] for r in rows], "gA": [r[3] for r in rows], "v0": [r[4] for r in rows], "vA": [r[5] for r in rows]},
                  open(f"{out}/{sym}/{day}.json", "w"), separators=(",", ":"))
    print(day, len(per), "tickers", flush=True)
