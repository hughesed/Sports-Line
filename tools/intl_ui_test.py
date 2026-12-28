#!/usr/bin/env python3
"""World games on the Live tab (src/intl.js): the odds feed is replaced by answers in its own shape (labels and ids copied from real answers of 2026-12-28).
usage: python tools/intl_ui_test.py [folder for screenshots]"""
import os, sys, json, re, shutil, socket, subprocess, tempfile, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); shots = sys.argv[1] if len(sys.argv) > 1 else None; bad = []
def check(n, ok, x=None):
    print(("ok   " if ok else "FAIL ") + n + ("" if ok else f"  -> {str(x)[:700]}")); ok or bad.append(n)
N = [100]
def off(label, t, outs, tags=(), **crit):
    N[0] += 1
    return dict(id=N[0], criterion=dict(id=1, label=label, englishLabel=label, order=[], **crit), betOfferType=dict(id=t), tags=list(tags), outcomes=[dict(id=1, type="OT_" + ty, label=lb, englishLabel=lb, **({"odds": 1900, "oddsAmerican": str(o)} if o else {}), status="OPEN" if o else "SUSPENDED", **({"line": int(ln * 1000)} if ln is not None else {}), **(dict(homeScore=lb.split("-")[0], awayScore=lb.split("-")[1]) if t == 3 else {})) for ty, lb, o, ln in outs])
ml = lambda l, h, a, **k: off(l, 2, [("ONE", "1", h, None), ("TWO", "2", a, None)], ["MAIN"], **k)
ml3 = lambda l, h, x, a: off(l, 2, [("ONE", "1", h, None), ("CROSS", "X", x, None), ("TWO", "2", a, None)])
ou = lambda l, ln, o, u, m=True: off(l, 6, [("OVER", "Over", o, ln), ("UNDER", "Under", u, ln)], ["MAIN_LINE"] if m else [])
hc = lambda l, ln, h, a, m=True: off(l, 1, [("ONE", "1", h, ln), ("TWO", "2", a, -ln)], ["MAIN_LINE"] if m else [])
yn = lambda l, y, n: off(l, 18, [("YES", "Yes", y, None), ("NO", "No", n, None)])
dc = lambda l, a, b, c: off(l, 12, [("ONE_OR_CROSS", "1X", a, None), ("ONE_OR_TWO", "12", b, None), ("CROSS_OR_TWO", "X2", c, None)])
OT = " - Including Overtime and Penalty Shootout"
def ev(i, sport, h, a, path, live, offers, tags=(), state="STARTED"):
    return dict(event=dict(id=i, homeName=h, awayName=a, sport=sport, group=path[-1], path=[dict(name=sport)] + [dict(name=p) for p in path], tags=list(tags), state=state, start="2026-12-28T16:30:00Z"), betOffers=offers, liveData=live)
CB, LI = "Ceske Budejovice", "HC Verva Litvinov"
hk_main = [ml("Moneyline - Including Overtime and penalty shootout", -8500, 2000), hc("Puck Line" + OT, -2.5, -140, 110), ou("Total Goals" + OT, 7.5, 160, -210)]
hk = ev(1, "ICE_HOCKEY", CB, LI, ["Czech Republic", "Extraliga"], dict(matchClock=dict(minutesLeftInPeriod=11, secondsLeftInMinute=27, period="3rd period", running=True), score=dict(home="4", away="2", info="P1: 3-0 | P2: 0-2 | P3: 1-0")), hk_main, ["AWAY_HOME"])
nhl = ev(2, "ICE_HOCKEY", "Wild", "Golden Knights", ["NHL"], dict(score=dict(home="0", away="0")), hk_main)
tt = ev(3, "TABLE_TENNIS", "Tadeas Zika", "Pavel Wawrosz", ["Czech Republic", "Czech Liga Pro"], dict(score=dict(home="4", away="6"), statistics=dict(sets=dict(home=[11, 8, -1, -1, -1], away=[5, 11, -1, -1, -1], homeServe=True))), [ml("Match Odds", -115, -132), hc("Game Handicap", 1.5, -375, 205)])
tn = ev(4, "TENNIS", "Cadence Benchetrit", "Alexander Simone", ["UTR Pro Tennis Series", "USA - Philadelphia"], dict(score=dict(home="0", away="15"), statistics=dict(sets=dict(home=[3, -1, -1], away=[2, -1, -1], homeServe=False))), [ml("Match Odds", -230, 150), hc("Game Handicap", -2.5, -162, 107), ou("Total Games", 22.5, -110, -137)])
sc = ev(5, "FOOTBALL", "Maritimo Funchal", "S.C. Braga", ["Portugal", "Primeira Liga"], dict(matchClock=dict(minute=40, second=17, period="1st half", running=True), score=dict(home="0", away="0")), [ml3("Full Time", 350, 185, -127), ou("Total Goals", 1.5, -167, 105)])
bb = ev(6, "BASKETBALL", "Real Madrid", "Partizan", ["Euroleague"], dict(matchClock=dict(minutesLeftInPeriod=4, secondsLeftInMinute=5, period="2nd quarter", running=True), score=dict(home="40", away="31")), [ml("Moneyline - Including Overtime", -900, 520), hc("Point Spread - Including Overtime", -11.5, -110, -115), ou("Total Points - Including Overtime", 164.5, -112, -112)])
DET = {1: hk_main + [ou("Total Goals" + OT, 6.5, -360, 210, False), ou("Total Goals by " + CB + OT, 4.5, -120, -110), ou("Total Goals by " + LI + OT, 2.5, 140, -190), ml("Draw No Bet - Period 3", -300, 200), ou("Total Goals - Period 3", 1.5, 110, -150), ml3("Regular Time", -5000, 1600, 3300), dc("Double Chance - Regular Time", None, -10000, 1400), off("Correct Score - Regular Time", 3, [("UNTYPED", "4-2", 200, None)]), ml("Most Corners", 100, 100)],
       3: tt["betOffers"] + [ou("Total Games", 3.5, -200, 150), ou("Total Points", 74.5, -110, -120), ml("Game 3", 150, -210), ou("Total Points - Game 3", 18.5, -120, -110), ml("Game 3 - Point 11", 100, -130)],
       4: tn["betOffers"] + [ou("Total Sets", 2.5, 123, -186), hc("Set Handicap", -1.5, 130, -200), ml("Set 1", -186, 120), ml("Set 2", -175, 115), ou("Total games won by Alexander Simone", 10.5, -200, 123), ml("Set 1 - Game 7", -295, 185), yn("Tie Break in Set 1", 310, -590), off("Set Betting", 3, [("UNTYPED", s, o, None) for s, o in (("2-1", 250), ("1-2", 320), ("2-0", 116), ("0-2", 260))]), yn("Deuce in Set 1 - Game 7", 215, -375)],
       5: sc["betOffers"] + [ml3("Half Time", 1000, -835, 575), ml3("2nd Half", 350, 163, -118), hc("Handicap", 0.5, -125, -127), hc("Handicap", 1.5, -560, 265, False), dc("Double Chance", -127, -305, -835), ml("Draw No Bet", 220, -400), yn("Both Teams To Score", 155, -265), ou("Total Goals by Maritimo Funchal", 0.5, -120, -110), ou("Total Goals by S.C. Braga", 1.5, 130, -175), ou("Total Goals - 1st Half", 0.5, 450, -900), ml3("Most Corners", 155, 425, -200)],
       6: bb["betOffers"] + [ml("Moneyline - Quarter 2", -150, 110), ou("Total Points - 1st Half", 88.5, -110, -110), ml("Race to 60 Points", -900, 500)]}
susp = ev(7, "ICE_HOCKEY", "Kometa Brno", "HC Pardubice", ["Czech Republic", "Extraliga"], dict(matchClock=dict(minute=48, second=0, minutesLeftInPeriod=12, secondsLeftInMinute=0, period="3rd period", running=True), score=dict(home="4", away="2")), [ml("Moneyline - Including Overtime and penalty shootout", None, 1050), hc("Puck Line" + OT, -2.5, None, None), ou("Total Goals" + OT, 7.5, 114, -177)], ["AWAY_HOME"])
dead = ev(8, "ICE_HOCKEY", "Bili Tygri Liberec", "Ocelari Trinec", ["Czech Republic", "Extraliga"], dict(score=dict(home="3", away="1")), [ml("Moneyline - Including Overtime and penalty shootout", None, None), ou("Total Goals" + OT, 5.5, None, None)], ["AWAY_HOME"])
DET[7] = susp["betOffers"] + [hc("Puck Line - Regular Time", -1.5, -150, 115), ou("Total Goals - Period 3", 1.5, None, 130), ml("Draw No Bet - Period 3", None, None)]; DET[8] = dead["betOffers"]
LIST = {"american_football": [], "ice_hockey": [hk, nhl, susp, dead], "table_tennis": [tt], "tennis": [tn], "football": [sc], "basketball": [bb]}
def route(r):
    u = r.request.url; m = re.search(r"listView/(\w+)/", u)
    if m: return r.fulfill(json=dict(events=LIST[m.group(1)]), headers={"access-control-allow-origin": "*"})
    m = re.search(r"betoffer/event/([\d,]+)", u); ty = re.search(r"type=([\d,]+)", u); ty = [int(x) for x in ty.group(1).split(",")] if ty else None; return r.fulfill(json=dict(betOffers=[dict(o, eventId=int(i)) for i in m.group(1).split(",") for o in DET[int(i)] if not ty or o["betOfferType"]["id"] in ty]), headers={"access-control-allow-origin": "*"}) if m else r.abort()
def main():
    site = tempfile.mkdtemp(); shutil.copytree(ROOT + "/data", site + "/data"); shutil.copy(ROOT + "/index.html", site); now = int(time.time()); json.dump({"at": "", "g": {"4": [[now - 1500, 0, 0, 20.5, -110, -110], [now - 600, 1, 1, 20.5, -110, -110]], "6": [[now - 600, 20, 15, 171.5, -110, -110]], "1": [[now - 600, 4, 2, 7.5, 160, -210]]}}, open(site + "/data/intl.json", "w")); s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", site], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        with sync_playwright() as p:
            exe = shutil.which("google-chrome"); b = p.chromium.launch(**({"executable_path": exe} if exe else {})); pg = b.new_page(viewport=dict(width=390, height=844), device_scale_factor=2); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append(m.text[:300]) if "world game" in m.text or "live card" in m.text else None)
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else route(r) if "kambicdn" in r.request.url else r.abort())
            pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_timeout(2000); pg.locator('.bnav [data-k="live"]').click(); pg.wait_for_selector("#il-1"); pg.wait_for_timeout(900)
            T = lambda i: pg.locator(f"#il-{i}").inner_text()
            t = T(1); check("hockey closed: teams, points, puck line, total, moneyline, clock, projected total", all(x in t for x in (LI, CB, "+2.5", "+110", "-140", "O 7.5", "+160", "U 7.5", "-210", "+2000", "-8500", "3rd period 11:27", "Projected total")), t)
            check("away team on top, as the book lists it", t.index(LI) < t.index(CB)); check("closed cards hold nothing else", pg.locator(".ilb").count() == 0 and pg.locator("#app .boardx, #app [id^=lv-board-]").count() == 0)
            check("NHL is left to the slate", pg.locator("#il-2").count() == 0); check("five sports, seven games", pg.locator("article.il.islive").count() == 7, pg.locator("article.il").count())
            if shots: pg.screenshot(path=shots + "/closed.png")
            t = T(5); check("soccer closed card has its spread", "+0.5" in t and "-127" in t, t); t = T(3); check("table tennis closed card has total points", "O 74.5" in t, t)
            check("trend: tennis total up on 10 minutes ago", "Going up" in T(4) and "last 10 min" in T(4), T(4)); check("trend: basketball total down", "Going down" in T(6), T(6)); check("trend: hockey steady", "Steady" in T(1), T(1)); check("trend tag on every closed card with a total", all(re.search("Going up|Going down|Steady", T(i)) for i in (1, 3, 4, 5, 6, 7)))
            pg.wait_for_timeout(9000); t = T(7); check("closed side shows the chance instead, and the regular-time puck line fills in", "%" in t and "+1050" in t and "+1.5" in t and "+115" in t and "–" not in t, t)
            t = T(8); check("a game with every bet closed has no empty boxes", pg.locator("#il-8 .ilo").count() == 0 and "Betting is paused" in t, t); check("nothing says closed", "closed" not in pg.locator("#app").inner_text().lower())
            pg.locator("#il-7 .ilh").click(); pg.wait_for_timeout(700); t = T(7); check("open card leaves out closed bets", "Period 3" in t and "Wins it" not in t and "Over 1.5" not in t and "Under 1.5" in t, t); pg.locator("#il-7 .ilh").click()
            def op(i, nm):
                pg.evaluate("window.scrollTo(0,0)"); pg.locator(f"#il-{i} .ilh").click(); pg.wait_for_timeout(700); x = T(i)
                if shots: pg.locator(f"#il-{i}").screenshot(path=f"{shots}/{nm}.png")
                pg.locator(f"#il-{i} .ilh").click(); pg.wait_for_timeout(150); check(nm + ": closes again", pg.locator(f"#il-{i} .ilb").count() == 0); return x
            t = op(1, "hockey"); check("hockey: race to 5, team totals, period 3, 60 minutes", all(x in t for x in ("Race to 5", "Nobody gets to 5", "our number", "Period 3", "60 minutes", CB + " goals", "Other lines (1)")), t); check("hockey: no correct score, no corners", "Correct" not in t and "Corner" not in t)
            t = op(3, "table_tennis"); check("a race already won is gone", "Race to 5" not in t, t); check("table tennis: race, odd / even, points total", all(x in t for x in ("Race to 7 points", "Odd", "Even", "Total points in the match", "Game 3 winner")), t); check("table tennis: nothing from other sports", not re.search("goal|half|period|set ", t, re.I), t)
            t = op(4, "tennis"); check("tennis: set winners, set betting, spread, total", all(x in t for x in ("Set 1 winner", "Set 2 winner", "Exact sets", "C. Benchetrit 2–0", "A. Simone 2–1", "Game spread", "Set 1 game 7 winner")), t); check("tennis: nothing from other sports", not re.search("goal|half|race|odd or even|point spread", t, re.I), t)
            t = op(5, "soccer"); check("soccer: everything asked for", all(x in t for x in ("Full game", "1st half", "2nd half", "Spread", "Draw no bet", "Double chance", "S.C. Braga or draw", "Both teams to score", "Team total goals", "S.C. Braga goals", "Draw +185")), t); check("soccer: no corners", "orner" not in t)
            t = op(6, "basketball"); check("basketball: quarter, half, race", all(x in t for x in ("Q2", "1st half", "Race to 60", "Total points")), t)
            m = pg.evaluate("""()=>{ const I=__LS.il, brute=(p,a,b,h,s)=>{ let W=0,E=0,T=0,n=60000; const pl=(x,y)=>{ while(!((x>=11||y>=11)&&Math.abs(x-y)>=2)) Math.random()<p?x++:y++; return [x,y]; }; for(let i=0;i<n;i++){ let H=h,S=s,q=0,f=true; while(H<3&&S<3){ const g=f?pl(a,b):pl(0,0); q+=g[0]+g[1]-(f?a+b:0); f=false; g[0]>g[1]?H++:S++; } W+=H>S; E+=(q+a+b)%2===0; T+=q; } return [W/n,E/n,T/n]; };
              const e=I.ttMatch(.53,1,1,3,4,6), b=brute(.53,4,6,1,1), r=I.goalRace(2,.6,3,2,5); let c=0,nn=0; for(let i=0;i<60000;i++){ let L=Math.exp(-2),k=0,q=Math.random(); while(q>L){ q*=Math.random(); k++; } let h=3,a=2; while(k-->0&&h<5&&a<5) Math.random()<.6?h++:a++; c+=h>=5; nn+=h<5&&a<5; }
              const g=I.ttGame(.5,10,10); return {e:[e.win,e.even,e.left],b:b,r:[r.h,r.none],s:[c/60000,nn/60000],deuce:g[1]+g[3],race:I.ttRace(.5,0,0,5)}; }""")
            check("table tennis math agrees with 60,000 played-out matches", all(abs(x - y) < tol for x, y, tol in zip(m["e"], m["b"], (.01, .01, .3))), m); check("race to 5 goals agrees with 60,000 played-out games", all(abs(x - y) < .01 for x, y in zip(m["r"], m["s"])), m); check("deuce always ends even; an even race is 50%", m["deuce"] == 0 and abs(m["race"] - .5) < 1e-9, m)
            hk["liveData"]["score"]["home"] = "5"; hk_main[0]["outcomes"][1]["oddsAmerican"] = "4000"; pg.wait_for_timeout(9000); t = T(1); check("a goal and a price move show up by themselves", "+4000" in t and "5" in t, t)
            pg.locator('#il-chips [data-k="tennis"]').click(); pg.wait_for_timeout(300); check("sport chip leaves only that sport", pg.locator("article.il").count() == 1 and pg.locator("#il-4").count() == 1); pg.locator('#il-chips [data-k="all"]').click(); pg.wait_for_timeout(300)
            us = pg.locator('[id^="live-"]').first; gid = us.get_attribute("id")[5:]; check("US games are closed too", us.locator(".ilh").count() == 1 and "Projected total" in us.inner_text() and pg.locator("[id^=lv-board-]").count() == 0, us.inner_text()); us.scroll_into_view_if_needed()
            if shots: pg.screenshot(path=shots + "/us.png")
            us.locator(".ilh").click(); pg.wait_for_timeout(400); check("a US game opens on a tap", pg.locator(f"#lv-board-{gid}").count() == 1); pg.locator(f"#live-{gid} .ilh").click(); pg.wait_for_timeout(200); check("and closes", pg.locator(f"#lv-board-{gid}").count() == 0)
            g = next(x for x in json.load(open(site + "/data/slate.json"))["games"] if (x.get("key") or x["lg"]) == "nba"); A, H = g["teams"]["away"], g["teams"]["home"]; x = ev(9, "BASKETBALL", H["short"], A["short"], ["NBA"], dict(score=dict(home="50", away="55")), [ml("Moneyline - Including Overtime", 135, -165), hc("Point Spread - Including Overtime", 3.5, -108, -112), ou("Total Points - Including Overtime", 229.5, -110, -110)]); x["event"]["englishName"] = H["name"] + " - " + A["name"]; LIST["basketball"].append(x)
            pg.evaluate("""id=>{ __LS.lf.feedIn(id,{t:Date.now(),st:{s:'in',per:2,clk:'4:00',det:'4:00 - 2nd'},hs:50,as:55,plays:[],p:{},tl:[]}); }""", g["id"]); pg.wait_for_timeout(9500); t = pg.locator(f"#live-{g['id']}").inner_text(); check("US game without a FanDuel line gets BetRivers' line, a trend and no gray boxes", "+3.5" in t and "229.5" in t and "BetRivers" in t and re.search("Going|Steady", t) and "+85" not in t, t); check("and is not listed twice", pg.locator("#il-9").count() == 0)
            if shots: pg.locator(f"#live-{g['id']}").screenshot(path=shots + "/us_live.png")
            LIST["tennis"].clear(); pg.wait_for_timeout(9000); check("a finished game leaves the list", pg.locator("#il-4").count() == 0)
            check("no sideways scroll", pg.evaluate("document.documentElement.scrollWidth<=innerWidth")); check("no page errors", not errs, errs[:4]); print("unread labels:", pg.evaluate("__LS.il.IL.unread")); b.close()
    finally: srv.terminate(); shutil.rmtree(site, ignore_errors=True)
    return bad
if __name__ == "__main__": sys.exit(1 if main() else 0)
