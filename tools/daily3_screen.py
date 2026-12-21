#!/usr/bin/env python3
"""Daily 3 data screen: the first step of the 8 AM parlay session (research/daily3_playbook.md section 2b).

Ranks today's FanDuel player legs (store/propbot/state.json open legs, which carry FanDuel's price and the bot's calibrated chance ps) by what
actually held up over the graded legs of the last 30 days (store/propbot/graded-*.jsonl):
  * segment = league + stat + side (over/under). Each segment's real hit rate is compared with FanDuel's implied chance on the same legs;
    the gap, shrunk toward 0 by sample size (n / (n + 400) player-games) and capped at ±5 pts, adjusts the bot's chance.
  * segments that lost more than 5% of stake over 40+ player-games are left out (as of 2026-12-19: NBA overs, NHL points, rushing yards overs...).
  * leg price band -250 to -176 by default (best slip results in the 30-day backtest), one rung per player, one leg per game,
    bot "avoid" flags and new-team overs left out.
Output: a ranked shortlist (default 15) for the research session to check against injuries / news before choosing the 3 legs.
The research still decides; this only says where the numbers have and have not beaten FanDuel.

usage: python tools/daily3_screen.py [--date YYYY-MM-DD] [--lo -250] [--hi -176] [--top 15] [--backtest]
"""
import os, sys, json, glob, math, argparse, datetime, collections
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def imp(o): return (-o) / (-o + 100) if o < 0 else 100 / (o + 100)
def pay(o): return o / 100 if o > 0 else 100 / (-o)
def seg_of(r): return (r["lg"], r["s"], r["r"])

def load_graded(days=30, before=None):
    rows = []
    for f in sorted(glob.glob(os.path.join(ROOT, "store", "propbot", "graded-*.jsonl"))):
        d = os.path.basename(f)[7:17]
        if before and d >= before: continue
        for line in open(f):
            try: r = json.loads(line)
            except Exception: continue
            if r.get("y") is None or not r.get("pr"): continue
            rows.append(r)
    if rows:
        last = max(r["d"] for r in rows)
        cut = (datetime.date.fromisoformat(last) - datetime.timedelta(days=days - 1)).isoformat()
        rows = [r for r in rows if r["d"] >= cut]
    return rows

def segments(rows, lo=-250, hi=150):
    """per segment: player-games, hit rate, implied, ROI, on legs in the price band"""
    S = collections.defaultdict(lambda: dict(n=0, w=0, ex=0.0, net=0.0, cl=set()))
    for r in rows:
        if not (lo <= r["pr"] <= hi): continue
        s = S[seg_of(r)]; s["n"] += 1; s["w"] += r["y"]; s["ex"] += imp(r["pr"]); s["net"] += pay(r["pr"]) if r["y"] else -1; s["cl"].add((r["g"], r["i"]))
    out = {}
    for k, s in S.items():
        n = s["n"]; cl = len(s["cl"])
        out[k] = dict(n=n, cl=cl, hit=s["w"] / n, impl=s["ex"] / n, roi=s["net"] / n, gap=s["w"] / n - s["ex"] / n)
    return out

SETTLING = set()   # player ids flagged in data/slate.json as back from an absence (filled in main)

def adj_chance(r, seg):
    s = seg.get(seg_of(r))
    if not s: return r["ps"], None
    w = s["cl"] / (s["cl"] + 400.0)
    return max(0.02, min(0.97, r["ps"] + max(-0.05, min(0.05, w * s["gap"])))), s

def blocked(r, seg):
    s = seg.get(seg_of(r))
    if s and s["cl"] >= 40 and s["roi"] < -0.05: return "segment lost %.0f%% over %d player-games" % (-100 * s["roi"], s["cl"])
    if r.get("av"): return "bot avoid flag"
    if r.get("nt"): return "new to team (<10 games): no props either side"   # Eddie 2026-12-20, playbook section 4
    if str(r.get("i")) in SETTLING: return "role still settling (back from absence / minutes changing): no props"
    if r["lg"] == "nhl" and (r["r"] != "o" or r["s"] not in ("pts", "ast", "sog", "saves")): return "NHL: overs on pts/ast/sog/saves only"
    return None

def screen(legs, seg, lo=-250, hi=-176, top=15):
    best = {}
    for r in legs:
        if not (lo <= r["pr"] <= hi) or blocked(r, seg): continue
        a, s = adj_chance(r, seg)
        e = a - imp(r["pr"])
        if e < 0: continue
        k = (r["g"], r["i"])
        if k not in best or a > best[k][0]: best[k] = (a, e, s, r)
    ranked = sorted(best.values(), key=lambda x: (x[0], x[1]), reverse=True)
    out, games = [], collections.Counter()
    for a, e, s, r in ranked:
        if games[r["g"]] >= 2: continue          # keep a second option per game for the research step, the slip itself uses one per game
        games[r["g"]] += 1; out.append(dict(leg=r, adj=a, edge=e, seg=s))
        if len(out) >= top: break
    return out

def slip_from(cands):
    gs, s = set(), []
    for c in cands:
        if c["leg"]["g"] in gs: continue
        gs.add(c["leg"]["g"]); s.append(c["leg"])
        if len(s) == 3: break
    return s if len(s) == 3 else None

def backtest(lo, hi):
    files = sorted(glob.glob(os.path.join(ROOT, "store", "propbot", "graded-*.jsonl")))
    days = [os.path.basename(f)[7:17] for f in files]
    res, legs_w, legs_n, net, streak, best = [], 0, 0, 0.0, 0, 0
    for d in days[7:]:                            # needs a week of history before the first day; segment stats use only earlier days
        hist = load_graded(30, before=d); seg = segments(hist)
        today = [json.loads(l) for l in open(os.path.join(ROOT, "store", "propbot", "graded-%s.jsonl" % d))]
        today = [r for r in today if r.get("y") is not None and r.get("pr")]
        s = slip_from(screen(today, seg, lo, hi, top=40))
        if not s: print(d, "no slip"); continue
        win = all(r["y"] for r in s); legs_w += sum(r["y"] for r in s); legs_n += 3
        dec = 1.0
        for r in s: dec *= 1 + pay(r["pr"])
        net += 10 * (dec - 1) if win else -10
        streak = streak + 1 if win else 0; best = max(best, streak); res.append(win)
        print(d, "WON " if win else "lost", "+%d" % round((dec - 1) * 100), " | ".join("%s %s %s%s %d %s" % (r["n"], r["s"], r["r"], r["t"], r["pr"], "✓" if r["y"] else "✗") for r in s))
    print("walk-forward: %d slips, won %d (%.0f%%), legs %d/%d (%.0f%%), $10 each net %+.2f, best streak %d"
          % (len(res), sum(res), 100 * sum(res) / max(1, len(res)), legs_w, legs_n, 100 * legs_w / max(1, legs_n), net, best))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date"); ap.add_argument("--lo", type=int, default=-250); ap.add_argument("--hi", type=int, default=-176)
    ap.add_argument("--top", type=int, default=15); ap.add_argument("--backtest", action="store_true")
    a = ap.parse_args()
    if a.backtest: return backtest(a.lo, a.hi)
    try:
        from zoneinfo import ZoneInfo
        d = a.date or datetime.datetime.now(ZoneInfo("America/New_York")).date().isoformat()
    except Exception:
        d = a.date or datetime.date.today().isoformat()
    seg = segments(load_graded(30))
    st = json.load(open(os.path.join(ROOT, "store", "propbot", "state.json")))
    legs = [r for r in (st.get("open") or {}).values() if r.get("d") == d and r.get("pr")]
    names = {}
    try:
        for g in json.load(open(os.path.join(ROOT, "data", "slate.json")))["games"]:
            t = g.get("teams") or {}; names[str(g["id"])] = "%s @ %s %s" % ((t.get("away") or {}).get("abbr", "?"), (t.get("home") or {}).get("abbr", "?"), g.get("iso", ""))
    except Exception: pass
    try:
        for g in json.load(open(os.path.join(ROOT, "data", "slate.json")))["games"]:
            for pl in g.get("players") or []:
                if any("Back from an absence" in f for f in (pl.get("flags") or [])): SETTLING.add(str(pl.get("id")))
    except Exception: pass
    print("Daily 3 screen for %s: %d open FanDuel legs, band %d..%d" % (d, len(legs), a.lo, a.hi))
    print("\nSegments that beat FanDuel over the last 30 days (40+ player-games, ROI > 0):")
    for k, s in sorted(seg.items(), key=lambda x: -x[1]["roi"]):
        if s["cl"] >= 40 and s["roi"] > 0: print("  %-28s hit %.0f%% vs implied %.0f%%  ROI %+.0f%%  (%d player-games)" % ("/".join(k), 100 * s["hit"], 100 * s["impl"], 100 * s["roi"], s["cl"]))
    print("Blocked (lost >5%% over 40+ player-games): " + ", ".join("/".join(k) for k, s in seg.items() if s["cl"] >= 40 and s["roi"] < -0.05))
    print("\nShortlist (adjusted chance = bot chance + the segment's real-vs-implied gap):")
    for i, c in enumerate(screen(legs, seg, a.lo, a.hi, a.top), 1):
        r = c["leg"]; s = c["seg"]
        print("%2d. %-22s %-7s %s %-6s %5d  adj %.0f%% vs FD %.0f%% (edge %+.1f)  [%s]  %s%s" % (i, r["n"], r["s"], "o" if r["r"] == "o" else "u", r["t"], r["pr"], 100 * c["adj"], 100 * imp(r["pr"]), 100 * c["edge"],
              r["lg"].upper(), names.get(r["g"], r["g"]), ("  seg %+.0f%% ROI" % (100 * s["roi"])) if s else "")
              + ("  CHECK: edge >10 pts, find what FanDuel knows or skip" if c["edge"] > 0.10 else ""))

if __name__ == "__main__":
    main()
