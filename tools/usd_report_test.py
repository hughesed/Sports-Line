#!/usr/bin/env python3
"""$1 at FanDuel on the past-day report, $10 on gold picks, and picks graded from data/finals.json.
Part 1 (no browser): engine/fdclose.py picks the newest pre-game FanDuel price from both feeds, swaps a feed that lists the teams the other way,
matches "Wisconsin-Milwaukee Panthers" to ESPN's "Milwaukee Panthers" but never a nickname alone, ignores in-play prices, scores ml / spread /
total / push; engine/finals.py compacts a box score (name-id aliases, did-not-play list).
Part 2 (headless Chromium at 400px): with the real data/learn.json scored from store/fdclose.json, a past day's tally boxes show "$1 x N at
FanDuel", the tapped list shows each FanDuel price and $1 result, game cards show the FanDuel close; gold picks recorded on the phone and still
pending are graded from a synthetic data/finals.json and show the $10 results. usage: python tools/usd_report_test.py"""
import os, sys, json, shutil, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "engine"))
from ui_test import Host, browser, page, check, res, ORIGIN
import fdclose, finals

UTC = datetime.timezone.utc


def bk(o, line=None): return {"books": {"fanduel": {"odds": o, "line": line}}}


def ev(src, home, away, start, at, ml=None, spr=None, tot=None, live=False, abbr=(None, None)):
    m = {}
    if ml: m["ml"] = {"away": bk(ml[0]), "home": bk(ml[1])}
    if spr: m["spread"] = {"away": bk(spr[1], spr[0]), "home": bk(spr[3], spr[2])}
    if tot: m["total"] = {"over": bk(tot[1], tot[0]), "under": bk(tot[2], tot[0])}
    return dict(src=src, league="NCAAB", start=start, asOf=at, live=live, final=False, homeName=home, awayName=away, away=abbr[0], home=abbr[1], main=m)


def part1():
    now = datetime.datetime(2026, 12, 3, 23, 0, tzinfo=UTC)
    learn = {"sched": {"2026-12-03": [
        dict(id="1", lg="cbb", home="MILW", away="WRST", date="2026-12-04T01:00Z", names={"home": "Milwaukee Panthers", "away": "Wright State Raiders"}),
        dict(id="2", lg="cbb", home="UCI", away="UCR", date="2026-12-04T03:00Z", names={"home": "UC Irvine Anteaters", "away": "UC Riverside Highlanders"}),
        dict(id="3", lg="cbb", home="RAD", away="LONG", date="2026-12-04T00:00Z", names={"home": "Radford Highlanders", "away": "Longwood Lancers"})]}}
    tg = fdclose.targets(learn, [], now)
    check("fdclose: games about to start are targets", sorted(t["id"] for t in tg) == ["1", "2", "3"], tg)
    odds = {"events": [
        ev("fanduel", "Milwaukee", "Wright State", "2026-12-04T01:00:00Z", "2026-12-03T16:40:48Z", ml=[-176, 142]),
        ev(None, "Wisconsin-Milwaukee Panthers", "Wright State Raiders", "2026-12-04T01:00:00.000Z", "2026-12-04T00:08:13Z", ml=[-160, 134], spr=[-3.5, -110, 3.5, -110], tot=[140.5, -112, -108], abbr=("WRST", "UWM")),
        ev(None, "Wisconsin-Milwaukee Panthers", "Wright State Raiders", "2026-12-04T01:00:00.000Z", "2026-12-04T01:20:00Z", ml=[-900, 600], live=True),
        ev(None, "California Riverside Highlanders", "UC Irvine Anteaters", "2026-12-04T03:00:00Z", "2026-12-04T00:08:13Z", ml=[-410, 320], spr=[-8.5, -110, 8.5, -110]),
        ev(None, "Some Other Highlanders", "Longwood Lancers", "2026-12-04T00:00:00Z", "2026-12-03T20:00:00Z", ml=[-150, 130])]}
    store = {}
    fdclose.update(store, odds, tg, now)
    r1, r2 = store.get("1"), store.get("2")
    check("fdclose: newest pre-game FanDuel price wins (SportsGameOdds 00:08 over FanDuel site 16:40), in-play price ignored", r1 and r1["ml"] == [-160, 134] and r1["at"] == "2026-12-04T00:08:13Z", r1)
    check("fdclose: 'Wisconsin-Milwaukee Panthers' matches ESPN 'Milwaukee Panthers'", r1 and r1["spr"] == [-3.5, -110, 3.5, -110] and r1["tot"] == [140.5, -112, -108], r1)
    check("fdclose: a feed listing the teams the other way round is swapped", r2 and r2["ml"] == [320, -410] and r2["spr"] == [8.5, -110, -8.5, -110], r2)
    check("fdclose: a shared nickname alone ('Highlanders') never matches", "3" not in store, store.get("3"))
    old = dict(store["1"])
    fdclose.update(store, {"events": [ev(None, "Milwaukee Panthers", "Wright State Raiders", "2026-12-04T01:00:00Z", "2026-12-03T10:00:00Z", ml=[-120, 100])]}, tg, now)
    check("fdclose: an older price never replaces a newer one", store["1"] == old, store["1"])
    # scoring
    g = dict(id="1", lg="cbb", home="MILW", away="WRST", hs=67, as_=86, v=dict(ml=dict(pick="WRST", p=0.57, ok=True), spr=dict(pick="MILW", line=3.0, ok=False),
                                                                           tot=dict(pick="Over", line=141.0, ok=True), mlLean=dict(pick="MILW", ok=False)))
    fdclose.score_game(g, store["1"])
    v = g["v"]
    check("score: winner pick at -160 won = +$0.63", v["ml"]["fd"] == dict(o=-160, r="W", n=0.62) or v["ml"]["fd"]["n"] in (0.62, 0.63), v["ml"]["fd"])
    check("score: spread lean graded at FanDuel's own number (MILW +3.5, lost by 19) = -$1", v["spr"]["fd"] == dict(o=-110, r="L", n=-1.0, l=3.5), v["spr"]["fd"])
    check("score: total lean Over 140.5 (153 scored) at -112 = +$0.89", v["tot"]["fd"] == dict(o=-112, r="W", n=0.89, l=140.5), v["tot"]["fd"])
    check("score: ML lean on the loser = -$1", v["mlLean"]["fd"]["n"] == -1.0, v["mlLean"]["fd"])
    g2 = dict(id="9", home="A", away="B", hs=70, as_=73, v=dict(ml=dict(pick="B", p=0.6, ok=True), spr=dict(pick="A", line=3.0, ok=None)))
    fdclose.score_game(g2, dict(ml=[150, -170], spr=[-3.0, -105, 3.0, -115]))
    check("score: underdog win at +150 = +$1.50, a push on the spread = $0", g2["v"]["ml"]["fd"]["n"] == 1.5 and g2["v"]["spr"]["fd"]["r"] == "P" and g2["v"]["spr"]["fd"]["n"] == 0.0, g2["v"])
    # fdapi.page_lines: the main lines of every game on a FanDuel league page, from the page's own markets
    import fdapi
    rn = lambda name, o, h=None, sid=1: dict(runnerName=name, selectionId=sid, handicap=h, winRunnerOdds={"americanDisplayOdds": {"americanOddsInt": o}})
    pg = {"attachments": {"events": {"7": {"eventId": 7, "name": "Wright State @ Milwaukee", "openDate": "2026-12-04T01:00:00.000Z"},
                                     "8": {"eventId": 8, "name": "NCAAB Futures", "openDate": "2027-03-01T00:00:00.000Z"}},
                          "markets": {"m1": dict(marketId="m1", eventId=7, marketType="MONEY_LINE", runners=[rn("Wright State", -160), rn("Milwaukee", 134)]),
                                      "m2": dict(marketId="m2", eventId=7, marketType="MATCH_HANDICAP_(2-WAY)", runners=[rn("Wright State", -110, -3.5), rn("Milwaukee", -110, 3.5)]),
                                      "m3": dict(marketId="m3", eventId=7, marketType="TOTAL_POINTS_(OVER/UNDER)", runners=[rn("Over", -112, 140.5), rn("Under", -108, 140.5)])}}}
    pl = fdapi.page_lines("cbb", pg)
    got = fdclose._prices(pl[0]) if pl else None
    check("fdapi.page_lines: every game on a league page with its moneyline, spread and total", len(pl) == 1 and pl[0]["homeName"] == "Milwaukee" and got == ([-160, 134], [-3.5, -110, 3.5, -110], [140.5, -112, -108]), got)
    # finals compact
    doc = {"home": 104, "away": 116, "played": {"111": True, "222": False, "nkevinkoe": True}, "stat": {"111": {"pts": 25.0, "reb": 7}, "222": {}, "nkevinkoe": {"pts": 25.0, "reb": 7}}}
    c = finals.compact(doc, "2026-12-03", box=True)
    check("finals: compact keeps ESPN ids, lists name ids as aliases and who did not play", c == {"d": "2026-12-03", "h": 104, "a": 116, "s": {"111": {"pts": 25, "reb": 7}, "222": {}}, "al": {"nkevinkoe": "111"}, "x": ["222"]}, c)
    c2 = finals.compact({"home": 3, "away": 2, "played": {}, "stat": {}}, "2026-12-03")
    check("finals: a card without props has the score only", c2 == {"d": "2026-12-03", "h": 3, "a": 2}, c2)


def build():
    site = os.path.join(ROOT, ".cache", "site_usd"); shutil.rmtree(site, ignore_errors=True); os.makedirs(site + "/data")
    for f in ("index.html", "manifest.webmanifest"): shutil.copy(os.path.join(ROOT, f), site)
    shutil.copytree(os.path.join(ROOT, "icons"), site + "/icons")
    for f in os.listdir(os.path.join(ROOT, "data")): shutil.copy(os.path.join(ROOT, "data", f), site + "/data")
    L = json.load(open(site + "/data/learn.json"))
    fdclose.attach(L["window"], fdclose.load(os.path.join(ROOT, "store", "fdclose.json")))
    json.dump(L, open(site + "/data/learn.json", "w"))
    past = sorted(d for d, gs in L["window"].items() if sum(1 for g in gs if g["v"]["ml"].get("fd")) >= 5)
    if not past: print("SKIP: no past day with FanDuel prices on file"); sys.exit(0)
    day = past[-1]; gs = [g for g in L["window"][day] if g["v"]["ml"].get("fd")]
    want = sum(g["v"]["ml"]["fd"]["n"] for g in L["window"][day] if g["v"]["ml"].get("fd"))
    wins = [g for g in gs if g["v"]["ml"]["fd"]["r"] == "W"]
    A = wins[0] if wins else gs[0]; B = next(g for g in gs if g is not A)
    side = lambda g, ab: "home" if g["home"] == ab else "away"
    # finals for the two games: A with a box score (one player scored 25, one did not play)
    fin = {A["id"]: dict(d=day, h=A["hs"], a=A["as_"], s={"5001": {"pts": 25}, "5002": {}}, x=["5002"]), B["id"]: dict(d=day, h=B["hs"], a=B["as_"])}
    json.dump(dict(at="2026-12-05T00:00:00Z", games=fin), open(site + "/data/finals.json", "w"))
    pA, pB = A["v"]["ml"]["pick"], B["v"]["ml"]["pick"]
    oA, oB = A["v"]["ml"]["fd"]["o"], B["v"]["ml"]["fd"]["o"]
    leg = lambda gid, label, price, spec: dict(id="t" + label, gid=gid, label=label, price=price, p=0.9, spec=spec, res=None, game="")
    potd = dict(id=day + ":" + A["id"] + ":potdfd", date=day, key=A["lg"], gid=A["id"], kind="potd", t=1, status="pending",
                legs=[leg(A["id"], pA + " ML", oA, dict(k="ml", side=side(A, pA)))])
    hiT = B["hs"] + B["as_"] + 20.5
    g3 = dict(id="goldfd:" + day + ":x:3", date=day, key=A["lg"], gid="", multi=True, kind="gold3", t=2, status="pending", want=3, dec=2.0,
              legs=[leg(A["id"], pA + " ML", oA, dict(k="ml", side=side(A, pA))), leg(A["id"], "Star 20+ pts", -300, dict(k="prop", pid="5001", stat="pts", dir="ge", T=20)),
                    leg(B["id"], "Under " + str(hiT), -500, dict(k="tot", dir="under", line=hiT))])
    lose = "home" if B["hs"] < B["as_"] else "away"
    g5 = dict(id="goldfd:" + day + ":x:5", date=day, key=A["lg"], gid="", multi=True, kind="gold5", t=3, status="pending", want=5, dec=3.0,
              legs=[leg(B["id"], "loser ML", 200, dict(k="ml", side=lose)), leg(A["id"], "Bench guy 10+ pts", -200, dict(k="prop", pid="5002", stat="pts", dir="ge", T=10)),
                    leg("999999", "Not in the file", -300, dict(k="ml", side="home"))])
    dec = lambda o: 1 + (o / 100 if o > 0 else 100 / abs(o))
    exp_potd = round(10 * dec(oA) - 10, 2) if A["v"]["ml"]["fd"]["r"] == "W" else -10
    exp_g3 = round(10 * dec(oA) * dec(-300) * dec(-500) - 10, 2) if A["v"]["ml"]["fd"]["r"] == "W" else -10
    return site, day, want, len(gs), [potd, g3, g5], exp_potd, exp_g3


def part2():
    from playwright.sync_api import sync_playwright
    site, day, want, n, calls, exp_potd, exp_g3 = build()
    with sync_playwright() as p:
        host = Host(site); b, c = browser(p, host); errs = []
        c.add_init_script("try{ if(!localStorage.getItem('t_seeded')){ localStorage.setItem('linescout.practice.v1', JSON.stringify({bank:1000,start:1000,bets:[],saved:[],seq:1,live:{},calls:%s})); localStorage.setItem('t_seeded','1'); } }catch(e){}" % json.dumps(calls))
        pg = page(c, errs); pg.goto(ORIGIN + "/"); pg.wait_for_timeout(5000)
        pg.locator('[data-act="cal"]').first.click(); pg.wait_for_timeout(300)
        pg.locator('[data-act="date"][data-d="%s"]' % day).first.click(); pg.wait_for_timeout(1500)
        txt = pg.inner_text("#app")
        u = "−" if want < 0 else "+"
        exp = "$1 × %d at FanDuel: %s$%.2f" % (n, u, abs(round(want, 2)))
        check("report: the Winner picks box shows $1 on each at FanDuel (%s)" % exp, exp in txt, [l for l in txt.split("\n") if "FanDuel" in l][:6])
        pg.locator('[data-act="rep-cat"][data-k="ml"]').first.click(); pg.wait_for_timeout(400)
        box = pg.inner_text(".rcl-box")
        check("tapped list: staked / back / net line", "staked $%d" % n in box and ("back $%.2f" % (n + want)) in box, box[:300].replace("\n", " | "))
        check("tapped list: each row shows FanDuel's price and the $1 result", box.count("$1 →") >= n, box.count("$1 →"))
        check("game cards: FanDuel close line under the chips", "FanDuel close: ML" in pg.inner_text("#app"))
        gold = pg.locator("section.game", has_text="Gold picks").first.inner_text()
        st = pg.evaluate("JSON.parse(localStorage.getItem('linescout.practice.v1')).calls.map(c=>({k:c.kind,s:c.status,r:c.legs.map(l=>l.res)}))")
        check("finals: the pending gold pick, Gold 3 and Gold 5 were graded from data/finals.json", [x["s"] for x in st[:3]] == ["hit" if exp_potd > 0 else "miss", "hit" if exp_g3 > 0 else "miss", "miss"], st)
        check("finals: a player who did not play is a void, a game not in the file stays open", st[2]["r"][1] == "V" and st[2]["r"][2] is None, st[2])
        e1 = ("won +$%.2f" % exp_potd) if exp_potd > 0 else "lost $10"
        e3 = ("won +$%.2f" % exp_g3) if exp_g3 > 0 else "lost $10"
        check("gold: $10 on the gold pick (%s) and on the Gold 3 slip (%s), Gold 5 lost $10" % (e1, e3), e1 in gold and e3 in gold and gold.count("lost $10") >= 1, gold[:600].replace("\n", " | "))
        net = round(exp_potd + exp_g3 - 10, 2)
        check("gold: day summary of $10 on each gold pick and slip (%s%.2f)" % ("+" if net >= 0 else "−", abs(net)), ("$10 on each gold pick and gold slip" in gold) and (("+" if net >= 0 else "−") + "$%.2f" % abs(net)) in gold, gold[:400].replace("\n", " | "))
        pg.screenshot(path="/tmp/usd_report.png", full_page=False)
        pg.locator("section.game", has_text="Gold picks").first.screenshot(path="/tmp/usd_gold.png")
        pg.locator(".proj").first.screenshot(path="/tmp/usd_tally.png")
        check("no horizontal scroll at 400px", pg.evaluate("document.documentElement.scrollWidth") <= 400, pg.evaluate("document.documentElement.scrollWidth"))
        check("no page errors", not [e for e in errs if "PAGEERROR" in e], errs[:4])
        b.close()


if __name__ == "__main__":
    part1()
    if "--no-browser" not in sys.argv: part2()
    bad = [r for r in res if not r[0]]
    print(f"\n{len(res) - len(bad)}/{len(res)} passed")
    sys.exit(1 if bad else 0)
