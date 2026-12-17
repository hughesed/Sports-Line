#!/usr/bin/env python3
"""Overs & Unders record (engine/oulog.py, tools/ou_snap.py, src/oupast.js).  usage: python tools/ou_past_test.py [--no-browser]
Part 1: grading (over / under / void / push / team total, ESPN-id aliases), the "last snapshot before the start wins" merge, $1 results.
Part 2 (headless Chromium): ou_snap reads the cards' Overs & Unders from the page; a past day shows the Overs & Unders box with its list,
and the 7-day and 30-day totals show it too."""
import os, sys, json, datetime, shutil, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "engine")); sys.path.insert(0, os.path.join(ROOT, "tools"))
import oulog
UTC = datetime.timezone.utc
res = []
def check(name, cond, extra=""):
    res.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + ((" - " + str(extra)[:200]) if extra else ""), flush=True)

def leg(k, d, o, **sp):
    return dict(lab="x", d=d, k=k, o=o, p=0.7, spec=dict(k=k, **sp))

def part1():
    doc = dict(d="2026-12-14", h=110, a=99, s={"1": {"pts": 25, "fg3": 2}, "2": {"pts": 8}}, al={"nbob": "2"}, x=["3"])
    G = lambda l: oulog.grade_leg(l, doc)
    check("prop over hits at T", G(leg("prop", "o", -200, pid="1", stat="pts", T=25, dir="ge")) == ("W", 25))
    check("prop under (x < T) loses at T", G(leg("prop", "u", -120, pid="1", stat="fg3", T=2, dir="lt")) == ("L", 2))
    check("prop through a feed-name alias", G(leg("prop", "u", -120, pid="nbob", stat="pts", T=10, dir="lt")) == ("W", 8))
    check("did not play = void", G(leg("prop", "o", -150, pid="3", stat="pts", T=5, dir="ge"))[0] == "V")
    check("missing stat = void", G(leg("prop", "o", -150, pid="2", stat="reb", T=5, dir="ge"))[0] == "V")
    check("game total under", G(leg("tot", "u", -110, dir="under", line=215.5)) == ("W", 209))
    check("game total push = void", G(leg("tot", "o", -110, dir="over", line=209))[0] == "V")
    check("team total over (home)", G(leg("tt", "o", -110, side="home", dir="over", line=105.5)) == ("W", 110))
    check("box score not read yet: waits", oulog.grade_leg(leg("prop", "o", -150, pid="1", stat="pts", T=5, dir="ge"), dict(h=1, a=2)) == (None, None))
    S = {"games": {}}
    st = "2026-12-15T00:00:00Z"
    e = lambda o: [dict(id="9", key="nba", lg="nba", start=st, game="TOR @ CHA", legs=[leg("prop", "o", o, pid="1", stat="pts", T=25, dir="ge")], tl=None)]
    t = lambda h, m: datetime.datetime(2026, 12, 14, h, m, tzinfo=UTC)
    oulog.merge(S, e(-200), t(22, 0)); oulog.merge(S, e(-250), t(23, 50)); oulog.merge(S, e(-300), t(23, 59))
    check("merge: the last snapshot before the start wins, none after it", S["games"]["9"]["legs"][0]["o"] == -250 and S["games"]["9"]["d"] == "2026-12-14", S["games"]["9"]["at"])
    oulog.merge(S, e(-180), t(21, 0))
    check("merge: an older snapshot never replaces a newer one", S["games"]["9"]["legs"][0]["o"] == -250)
    n = oulog.grade(S, {"9": doc}); l = S["games"]["9"]["legs"][0]
    check("grade: $1 at -250 that wins pays +$0.40", n == 1 and l["r"] == "W" and l["n"] == 0.4, l)
    pd = oulog.page_doc(S, t(23, 59))
    check("page copy has no spec / token / link", "spec" not in pd["days"]["2026-12-14"][0]["legs"][0] and pd["days"]["2026-12-14"][0]["score"] == [99, 110])

def part2():
    import ou_snap
    ents = ou_snap.snap(ROOT, horizon_h=72)
    ok = all(l["o"] >= -450 and ((l["d"] == "o" and l["p"] >= 0.68) or (l["d"] == "u" and l["p"] >= 0.58)) for e in ents for l in e["legs"])
    check("ou_snap: reads each upcoming card's Overs & Unders (FanDuel price -450 or better, over 68%+, under 58%+)", ok, len(ents))
    check("ou_snap: at most 2 overs and 2 unders a card", all(sum(1 for l in e["legs"] if l["d"] == d) <= 2 for e in ents for d in "ou"))
    from playwright.sync_api import sync_playwright
    import subprocess, socket, time
    od = json.load(open(os.path.join(ROOT, "data", "oulog.json")))
    day = max(d for d in od["days"] if any(l.get("r") for g in od["days"][d] for l in g["legs"]))
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(viewport={"width": 400, "height": 900}); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else r.abort())
            pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_timeout(2500)
            pg.locator(".calbtn").click(); pg.wait_for_timeout(300)
            ncal = pg.locator(".dcell").count()
            check("calendar: every day of learn.json (30 back, 4 ahead when the bot has written them)", ncal == len(json.load(open(os.path.join(ROOT, "data", "learn.json")))["days"]), ncal)
            pg.locator(f'.dcell[data-d="{day}"]').click(); pg.wait_for_timeout(1200)
            box = pg.locator('[data-act="rep-cat"][data-k="ou"]')
            check(f"past day {day}: an Overs & Unders box with its record and $1 at FanDuel", box.count() == 1 and "$1 ×" in box.inner_text(), box.inner_text()[:120] if box.count() else "")
            box.click(); pg.wait_for_timeout(300)
            want = sum(1 for g in od["days"][day] for l in g["legs"])
            rows = pg.locator(".rcl-box .rcr").count()
            check("tapped: every pick of the day listed", rows == want, (rows, want))
            txt = pg.inner_text("#app")
            check("Last 7 days together and Last 30 days together both show Overs & Unders", "Last 7 days together".upper() in txt.upper() and "Last 30 days together".upper() in txt.upper() and txt.upper().count("OVERS & UNDERS") >= 3)
            check("no page errors, no sideways scroll", not errs and not pg.evaluate("document.documentElement.scrollWidth>innerWidth"), errs)
            b.close()
    finally:
        srv.terminate()

part1()
if "--no-browser" not in sys.argv: part2()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
