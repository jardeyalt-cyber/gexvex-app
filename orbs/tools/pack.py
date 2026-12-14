import json, glob, os, sys
sys.path.insert(0, os.path.dirname(__file__))
G, OUT = sys.argv[1], sys.argv[2]
SYMS = sorted(s for s in os.listdir(G) if os.path.isdir(f"{G}/{s}") and s not in ("SPXW",))   # v5.55: every ticker the backups hold
idx = {}
for sym in SYMS:
    for f in sorted(glob.glob(f"{G}/{sym}/*.json")):
        d = json.load(open(f)); day = d["date"]
        q = lambda M: [[round(x / 1e5) for x in r] for r in M]   # $0.1M units
        out = {"sym": sym, "date": day, "exp0": d["exp0"], "nexp": len(d["exps"]), "k": d["k"],
               "t": [t - d["t"][0] for t in d["t"]], "t0": d["t"][0], "s": [round(x * 100) for x in d["spot"]],
               "g0": q(d["g0"]), "gA": q(d["gA"]), "v0": q(d["v0"]), "vA": q(d["vA"])}
        os.makedirs(f"{OUT}/{sym}", exist_ok=True)
        json.dump(out, open(f"{OUT}/{sym}/{day}.json", "w"), separators=(",", ":"))
        idx.setdefault(sym, []).append(day)
json.dump(idx, open(f"{OUT}/index.json", "w"))
print(idx)
