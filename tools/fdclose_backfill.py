#!/usr/bin/env python3
"""One-off backfill from git history: replays every earlier data refresh commit through engine/fdclose.py (FanDuel closing prices) and adds the
slate cards of those commits to store/finals.json's "want" list (the bot then reads their finals). Only needed once, when the feature is added
or after a gap; the refresh bot keeps both files up to date by itself.

    git fetch --shallow-since=2026-11-25 origin main      # history of the days to fill
    python tools/fdclose_backfill.py [HISTORY_REPO] [SINCE_ISO]

HISTORY_REPO defaults to this repo. Only commits after SINCE_ISO (default: 9 days ago) are replayed."""
import os, sys, json, subprocess, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "engine"))
import fdclose
from timeutil import et_date_of, ET

UTC = datetime.timezone.utc


def show(repo, h, path):
    r = subprocess.run(["git", "-C", repo, "show", f"{h}:{path}"], capture_output=True)
    if r.returncode: return None
    try: return json.loads(r.stdout)
    except Exception: return None


def main():
    repo = sys.argv[1] if len(sys.argv) > 1 else ROOT
    now = datetime.datetime.now(UTC)
    since = datetime.datetime.fromisoformat(sys.argv[2].replace("Z", "+00:00")) if len(sys.argv) > 2 else now - datetime.timedelta(days=9)
    log = subprocess.run(["git", "-C", repo, "log", "--format=%h %ct", "HEAD" if len(sys.argv) < 4 else sys.argv[3]], capture_output=True, text=True).stdout.split()
    commits = sorted((datetime.datetime.fromtimestamp(int(log[i + 1]), UTC), log[i]) for i in range(0, len(log), 2))
    commits = [c for c in commits if c[0] >= since]
    fpath = os.path.join(ROOT, "store", "fdclose.json"); store = fdclose.load(fpath)
    npath = os.path.join(ROOT, "store", "finals.json")
    try: fin = json.load(open(npath))
    except Exception: fin = {"want": {}, "docs": {}}
    want = fin.setdefault("want", {}); fin.setdefault("docs", {})
    changed = 0
    for i, (t, h) in enumerate(commits):
        odds = show(repo, h, "data/odds.json"); slate = show(repo, h, "data/slate.json") or {}; learn = show(repo, h, "data/learn.json") or {}
        games = slate.get("games") or []
        if odds: changed += fdclose.update(store, odds, fdclose.targets(learn, games, t), t)
        for g in games:
            key = g.get("key") or g.get("lg")
            if key == "tennis" or not g.get("iso"): continue
            gid = str(g["id"]); w = want.get(gid) or {}
            want[gid] = dict(lg=g.get("lg"), key=key, d=str(et_date_of(g["iso"])), start=g["iso"], props=bool(w.get("props") or g.get("players")), tries=0,
                             **({"esl": g["esl"]} if g.get("esl") else {}))
        if i % 50 == 0: print(f"{i}/{len(commits)} {t:%m-%d %H:%M} closing prices on file: {len(store)}", flush=True)
    today = now.astimezone(ET).date()
    store = fdclose.save(fpath, store, today)
    with open(npath, "w") as f: json.dump(fin, f, separators=(",", ":"), sort_keys=True)
    print(f"done: {len(commits)} commits replayed, {changed} price changes, {len(store)} games with FanDuel closing prices, {len(want)} cards wanted for finals")


if __name__ == "__main__":
    main()
