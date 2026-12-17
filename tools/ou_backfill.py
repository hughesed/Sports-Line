#!/usr/bin/env python3
"""Rebuilds the Overs & Unders record for past days from the repo's own history (developer tool, needs `pip install playwright` + Chrome).

For every card that started between FROM and TO (ET dates, from store/finals.json "want"), it takes the last "data refresh" commit made at
least 2 minutes before the start, opens today's page on that commit's data/ files with the page clock set to the commit time, and reads the
Overs & Unders picks exactly as ou_snap.py does live. The page code has not changed since 2026-12-04, so this is what the cards showed.
Then grades them from store/finals.json (engine/oulog.py) and writes store/oulog.json + data/oulog.json.

usage: python tools/ou_backfill.py 2026-12-10 2026-12-16"""
import os, sys, json, subprocess, tempfile, shutil, datetime, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "engine")); sys.path.insert(0, os.path.join(ROOT, "tools"))
import oulog, ou_snap
UTC = datetime.timezone.utc


def git(*a):
    return subprocess.run(["git", "-C", ROOT] + list(a), capture_output=True, text=True, check=True).stdout


def main(d0, d1):
    want = json.load(open(os.path.join(ROOT, "store", "finals.json")))["want"]
    games = {gid: w for gid, w in want.items() if d0 <= w["d"] <= d1 and w.get("key") != "tennis"}
    print(len(games), "cards between", d0, "and", d1)
    t0 = min(oulog._parse(w["start"]) for w in games.values()) - datetime.timedelta(days=2)
    t1 = max(oulog._parse(w["start"]) for w in games.values())
    log = git("log", "--format=%H %cI", f"--since={t0.isoformat()}", f"--until={t1.isoformat()}", "--", "data/slate.json")
    commits = sorted((datetime.datetime.fromisoformat(t).astimezone(UTC), h) for h, t in (l.split() for l in log.splitlines() if l.strip()))
    print(len(commits), "data commits in range")
    use = {}
    for gid, w in games.items():
        st = oulog._parse(w["start"]) - datetime.timedelta(minutes=2, seconds=30)
        best = None
        for c in commits:
            if c[0] < st: best = c
            else: break
        if best: use.setdefault(best, []).append(gid)
    print(len(use), "snapshots to read")
    S = {"games": {}}
    tmp = tempfile.mkdtemp(prefix="oubf_")
    shutil.copy(os.path.join(ROOT, "index.html"), os.path.join(tmp, "index.html"))
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = ou_snap._launch(p)
        for i, (c, gids) in enumerate(sorted(use.items())):
            at, h = c
            dd = os.path.join(tmp, "data")
            if os.path.exists(dd): shutil.rmtree(dd)
            os.makedirs(dd)
            ar = subprocess.run(["git", "-C", ROOT, "archive", h, "data"], capture_output=True, check=True).stdout
            subprocess.run(["tar", "-x", "-C", tmp], input=ar, check=True)
            t = time.time()
            try:
                ents = ou_snap.snap(tmp, at=at + datetime.timedelta(seconds=20), horizon_h=48, browser=b)
            except Exception as ex:
                print("  fail", h[:9], at, ex); continue
            ents = [e for e in ents if e["id"] in gids]
            n = oulog.merge(S, ents, at + datetime.timedelta(seconds=20))
            print(f"  {i + 1}/{len(use)} {h[:9]} {at:%m-%d %H:%M}Z: {len(gids)} cards starting next, {len(ents)} with picks, {sum(len(e['legs']) for e in ents)} legs ({time.time() - t:.1f}s)", flush=True)
        b.close()
    shutil.rmtree(tmp, ignore_errors=True)
    path = os.path.join(ROOT, "store", "oulog.json")
    cur = oulog.load(path)
    for gid, g in S["games"].items():
        if gid not in cur["games"]: cur["games"][gid] = g
    oulog.save(path, cur, datetime.datetime.now(UTC))
    print(oulog.run(path, os.path.join(ROOT, "data", "oulog.json"), os.path.join(ROOT, "store", "finals.json"), datetime.datetime.now(UTC)))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
