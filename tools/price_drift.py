"""Daily 3 helper: two-week FanDuel price drift for player-prop rungs (playbook 2c, 2027-01-02).

For every FanDuel rung in data/odds.json (main line and alts) of one league/stat/side,
compare today's price with the same player's SHORTEST price at the same rung 8-18 days
earlier in store/propbot/graded-*.jsonl, in points of implied chance.
A 2+ or higher rung at -600..-176 whose price has drifted 5+ pts LONGER is flagged DRIFT
(NBA 3PM overs: such legs hit 55% vs 73% implied, -25.9% ROI, 62 bot legs Dec 11-Jan 1).

    python tools/price_drift.py                 # NBA made-threes overs (default)
    python tools/price_drift.py nba pts over    # any league / stat / side
"""
import datetime as dt
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def implied(p):
    return 100 / (p + 100) if p > 0 else -p / (-p + 100)


def norm(name):
    return re.sub(r"[^a-z]", "", (name or "").lower().replace("jr", "").replace("iii", "").replace("ii", ""))


def main(argv):
    lg, stat, side = (argv + ["nba", "fg3", "over"][len(argv):])[:3]
    r_side = "o" if side.startswith("o") else "u"
    today = dt.datetime.now(dt.timezone.utc).date()
    odds = json.load(open(os.path.join(ROOT, "data", "odds.json")))
    events = odds["events"] if isinstance(odds["events"], list) else list(odds["events"].values())

    hist = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "store", "propbot", "graded-*.jsonl"))):
        for line in open(f):
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if r.get("lg") != lg or r.get("s") != stat or r.get("r") != r_side:
                continue
            age = (today - dt.date.fromisoformat(r["d"])).days
            if 8 <= age <= 18:
                k = (norm(r["n"]), r["t"])
                hist[k] = max(hist.get(k, 0), implied(r["pr"]))

    rows = []
    for e in events:
        if (e.get("league") or "").lower() != lg:
            continue
        for p in e.get("props") or []:
            if p.get("stat") != stat or p.get("side") != side:
                continue
            fd = (p.get("books") or {}).get("fanduel")
            if not fd:
                continue
            for rung in [fd] + (fd.get("alts") or []):
                if rung.get("odds") is None or rung.get("line") is None:
                    continue
                t = int(rung["line"] + 0.5) if r_side == "o" else rung["line"]
                now = implied(rung["odds"])
                old = hist.get((norm(p["name"]), t))
                drift = None if old is None else (now - old) * 100
                flag = "DRIFT" if (drift is not None and drift <= -5 and -600 <= rung["odds"] <= -176 and t >= 2) else ""
                rows.append((flag != "", p["name"], t, rung["odds"], old, drift, flag, e.get("away") or e.get("awayName"), e.get("home") or e.get("homeName")))

    rows.sort(key=lambda x: (not x[0], x[1], x[2]))
    print(f"{lg} {stat} {side}: today's FanDuel price vs shortest price 8-18 days ago (pts of implied chance)")
    for _, name, t, o, old, drift, flag, a, h in rows:
        old_s = "   n/a" if old is None else f"{old * 100:5.1f}%"
        d_s = "   n/a" if drift is None else f"{drift:+5.1f}"
        print(f"{flag:5} {name:26} {t}+ {o:>6}  now {implied(o) * 100:5.1f}%  2wk-short {old_s}  drift {d_s}  {a} @ {h}")


if __name__ == "__main__":
    main(sys.argv[1:])
