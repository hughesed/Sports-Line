#!/usr/bin/env python3
"""Browser test of Scout's Daily 3 (src/daily3.js): with a sample data/daily3.json (today's three + yesterday's graded three) the Picks tab
shows the section, the record ($10 each), every pick with odds / edge / reasons, the Games tab teaser, past days, and no page errors.
usage: python tools/daily3_ui_test.py [--shot out.png]"""
import os, sys, json, shutil, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from ui_test import Host, browser, page, check, res, ORIGIN
from playwright.sync_api import sync_playwright
from zoneinfo import ZoneInfo

def sample():
    et = datetime.datetime.now(ZoneInfo("America/New_York")); td = et.date(); yd = td - datetime.timedelta(days=1)
    st = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=6)).strftime("%Y-%m-%dT%H:%M:%SZ")
    pk = lambda r, bet, o, pr, res=None, fin=None: dict(rank=r, league="nba", game="UTA @ CLE", start=st, bet=bet, market="spread", odds=o, prob=pr, conf="high",
        why=["Reason one", "Reason two", "Reason three"], risk="Bench minutes", sources=[dict(t="ESPN injuries", u="https://www.espn.com/nba/injuries")],
        link="https://sportsbook.fanduel.com/addToBetslip?marketId=1&selectionId=2", result=res, final=fin)
    return dict(version=1, updatedAt=st, rules="Test rules", days=[
        dict(date=td.isoformat(), picks=[pk(1, "Cavaliers -8.5", -110, 0.60), pk(2, "Over 221.5", +105, 0.55), pk(3, "Mitchell 25+ pts", -150, 0.66)],
             threes=dict(parlay=dict(units=1), picks=[pk(1, "Bane 3+ 3PM", -240, 0.75), pk(2, "Camara 3+ 3PM", -152, 0.68), pk(3, "Brown 3+ 3PM", -130, 0.63)]),
             ou=dict(parlay=dict(units=1), picks=[pk(1, "Diggs 30+ rec yds", -215, 0.75), pk(2, "Under 47.5", -116, 0.57)])),
        dict(date=yd.isoformat(), review="Two research hits, one variance loss.", picks=[pk(1, "A", -110, 0.6, "W", "CLE 118-104"), pk(2, "B", +120, 0.5, "L", "x"), pk(3, "C", -150, 0.66, "W", "y")])])

def main():
    site = os.path.join(ROOT, ".cache", "site_d3"); shutil.rmtree(site, ignore_errors=True); os.makedirs(site + "/data")
    for f in ("index.html", "manifest.webmanifest"): shutil.copy(os.path.join(ROOT, f), site)
    shutil.copytree(os.path.join(ROOT, "icons"), site + "/icons")
    for f in os.listdir(os.path.join(ROOT, "data")): shutil.copy(os.path.join(ROOT, "data", f), site + "/data")
    json.dump(sample(), open(site + "/data/daily3.json", "w"))
    shot = sys.argv[sys.argv.index("--shot") + 1] if "--shot" in sys.argv else None
    with sync_playwright() as p:
        host = Host(site); b, c = browser(p, host); errs = []
        pg = page(c, errs); pg.goto(ORIGIN + "/"); pg.wait_for_timeout(5000)
        check("data loaded", pg.evaluate("!!(window.__LSDATA&&window.__LSDATA.d3&&window.__LSDATA.d3.days.length===2)"))
        check("games tab teaser", pg.locator(".d3teaser").count() == 1)
        pg.locator(".htab[data-k=picks]").click(); pg.wait_for_timeout(400)
        check("section on picks tab", pg.locator(".hpane[data-pane=picks] .d3").count() == 1)
        check("one ML slip with 3 legs", pg.locator(".hpane[data-pane=picks] .d3pane[data-d3p=ml] > .d3slip").count() == 1 and pg.locator(".hpane[data-pane=picks] .d3pane[data-d3p=ml] > .d3slip .d3p").count() == 3)
        txt = pg.locator(".hpane[data-pane=picks] .d3pane[data-d3p=ml]").inner_text()
        check("record: slips 0-1, -$10, legs 2-1", "slips 0-1" in txt and "$10.00" in txt and "legs 2-1" in txt, txt[:300])
        check("parlay price +552 and $55.23 to win", "+552" in txt and "$55.23" in txt, txt[:400])
        check("edge shown", "edge" in txt and "+7.6 pts" in txt)
        check("reasons + FanDuel link", pg.locator(".hpane[data-pane=picks] .d3 .d3why li").count() >= 9 and pg.locator(".hpane[data-pane=picks] .d3fd").count() >= 3)
        check("past days", pg.locator(".hpane[data-pane=picks] .d3day").count() >= 1)
        check("three tabs", pg.locator(".hpane[data-pane=picks] .d3tab").count() == 3)
        pg.locator(".hpane[data-pane=picks] .d3tab[data-d3k=threes]").click(); pg.wait_for_timeout(200)
        tp = pg.locator(".hpane[data-pane=picks] .d3pane[data-d3p=threes]")
        check("3 pointers tab shows its slip", tp.is_visible() and tp.locator(".d3p").count() == 3 and "Bane 3+ 3PM" in tp.inner_text())
        check("other panes hidden", not pg.locator(".hpane[data-pane=picks] .d3pane[data-d3p=ml]").is_visible())
        pg.locator(".hpane[data-pane=picks] .d3tab[data-d3k=ou]").click(); pg.wait_for_timeout(200)
        check("O/U tab shows its slip", "Diggs 30+ rec yds" in pg.locator(".hpane[data-pane=picks] .d3pane[data-d3p=ou]").inner_text())
        pg.locator(".hpane[data-pane=picks] .d3tab[data-d3k=ml]").click(); pg.wait_for_timeout(200)
        if shot:
            pg.set_viewport_size({"width": 400, "height": 1400}); pg.locator(".hpane[data-pane=picks] .d3").screenshot(path=shot)
        errs = [e for e in errs if "Failed to load resource" not in e]
        check("no page errors", not errs, errs[:3])
        b.close()
    sys.exit(0 if all(ok for ok, _, _ in res) else 1)

if __name__ == "__main__":
    main()
