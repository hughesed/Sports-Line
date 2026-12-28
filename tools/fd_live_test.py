"""Offline test of FanDuel's in-play game lines (engine/fdapi.py refresh_live): game, half, quarter, race markets; no player props. Run: python tools/fd_live_test.py"""
import os, sys, json, tempfile, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, "engine"))
import fdapi
NOW = datetime.datetime(2026, 12, 28, 2, 50, tzinfo=datetime.timezone.utc)
def r(name, odds, h=0, sid=1): return {"selectionId": sid, "runnerName": name, "handicap": h, "runnerStatus": "ACTIVE", "winRunnerOdds": {"americanDisplayOdds": {"americanOddsInt": odds}}}
def m(mid, mt, nm, rs, st="OPEN"): return {"marketId": mid, "marketType": mt, "marketName": nm, "marketStatus": st, "inPlay": True, "runners": rs}
def markets(A, H):
    return [m("1", "MONEY_LINE", "Moneyline", [r(A, 900), r(H, -1700)]), m("2", "MATCH_HANDICAP_(2-WAY)", "Spread", [r(A, -112, 14.5), r(H, -108, -14.5)]),
        m("3", "TOTAL_POINTS_(OVER/UNDER)", "Total Points", [r("Over", -110, 214.5), r("Under", -110, 214.5)]),
        m("4", "X", "2nd Half Total Points", [r("Over", -115, 108.5), r("Under", -105, 108.5)]), m("5", "X", "2nd Half Spread", [r(A, -110, 1.5), r(H, -110, -1.5)]),
        m("6", "X", "4th Quarter Moneyline", [r(A, 102), r(H, -124)]), m("7", "X", "4th Quarter Total", [r("Over 55.5", -108), r("Under 55.5", -114)]),
        m("8", "X", "4th Quarter Spread", [r(A + " +1.5", -115), r(H + " -1.5", -105)]), m("9", "X", "4th Quarter Race To 20 Points", [r(A, 110), r(H, -140), r("Neither", 5000)]),
        m("10", "X", "Race To 15 Points - 4th Quarter", [r(A, 105), r(H, -135)]), m("11", "X", A + " 4th Quarter Total Points", [r("Over", -110, 27.5), r("Under", -110, 27.5)]),
        m("17", "X", "4th Quarter DEN Nuggets Total Pts", [r("Over", -110, 28.5), r("Under", -110, 28.5)]), m("18", "X", "2nd Quarter Mystery Total Points", [r("Over", -110, 9.5), r("Under", -110, 9.5)]), m("12", "X", "4th Quarter Winner (3-Way)", [r(A, 115), r("Tie", 1600), r(H, -115)]), m("13", "X", "4th Quarter Total Odd/Even", [r("Odd", -110), r("Even", -110)]),
        m("14", "X", "Pascal Siakam - 4th Quarter Points", [r("Over", -110, 5.5), r("Under", -110, 5.5)]), m("15", "X", "3rd Quarter Spread", [r(A, -110, 1.5), r(H, -110, -1.5)], "SUSPENDED"),
        m("16", "X", "Pascal Siakam - Points", [r("Pascal Siakam Over", -110, 20.5), r("Pascal Siakam Under", -110, 20.5)])]
A, H = "Indiana Pacers", "Denver Nuggets"
g = {"id": "1", "key": "nba", "iso": "2026-12-28T01:10:00Z", "teams": {"home": {"name": H, "short": "Nuggets", "loc": "Denver"}, "away": {"name": A, "short": "Pacers", "loc": "Indiana"}}}
over = {"id": "2", "key": "nba", "iso": "2026-12-27T17:00:00Z", "teams": g["teams"]}
fdapi._page = lambda lg: {"attachments": {"events": {"9": {"eventId": 9, "name": f"{A} @ {H}", "openDate": "2026-12-28T01:10:00.000Z", "inPlay": True}}}}
fdapi._event = lambda eid, tab=None: {"layout": {"tabs": {"1": {"title": "Popular"}, "2": {"title": "Player Points"}, "3": {"title": "4th Quarter"}}}, "attachments": {"markets": {x["marketId"]: x for x in markets(A, H)}}}
bad = 0
def check(c, w):
    global bad; print(("PASS " if c else "FAIL ") + w); bad += not c
fd = lambda x: x["books"]["fanduel"]
if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as d:
        o = os.path.join(d, "odds.json"); stale = {"id": "s", "league": "NCAAB", "start": "2026-12-24T00:00:00Z", "live": True, "main": {}}; done = {"id": "fd8", "src": "fanduel-live", "league": "NBA", "start": "2026-12-27T17:00:00Z", "asOf": "2026-12-28T00:00:00Z", "live": True, "main": {}}
        json.dump({"events": [stale, done]}, open(o, "w")); st, n = fdapi.refresh_live(os.path.join(d, "none.json"), o, [g, over], NOW); print(st)
        O = json.load(open(o)); e = O["events"][0]; p = e["per"]
        check(n == 1 and len(O["events"]) == 1 and e["live"] and O["liveAt"] == "2026-12-28T02:50:00Z", "one game in play; the finished and the stuck event are gone")
        check(fd(e["main"]["total"]["over"])["line"] == 214.5 and fd(e["main"]["spread"]["home"])["line"] == -14.5 and fd(e["main"]["ml"]["away"])["odds"] == 900, "full-game lines, although the markets are in play")
        check(fd(p["h2"]["total"]["over"])["line"] == 108.5 and fd(p["h2"]["spread"]["away"])["line"] == 1.5, "2nd half total and spread")
        check(fd(p["q4"]["total"]["under"]) ["line"] == 55.5 and fd(p["q4"]["spread"]["home"])["line"] == -1.5 and fd(p["q4"]["ml"]["home"])["odds"] == -124, "4th quarter: line read from the runner's name, 3-way winner not mixed in")
        check(set(p["q4"]["race"]) == {"15", "20"} and fd(p["q4"]["race"]["20"]["away"])["odds"] == 110, "race to 15 and 20 in the 4th quarter")
        check(fd(p["q4"]["tt"]["away"]["over"])["line"] == 27.5, "team total of the quarter")
        check(fd(p["q4"]["tt"]["home"]["over"])["line"] == 28.5 and "q2" not in p, "team total by nickname; a total with unknown words is not taken for the period total")
        check("q3" not in p, "a suspended market is left out"); check(e["props"] == [] and fd(p["q4"]["total"]["over"])["line"] != 5.5, "no player props")
        fdapi._event = lambda *a: (_ for _ in ()).throw(RuntimeError("HTTP 500"))
        st, n = fdapi.refresh_live("x", o, [g], NOW + datetime.timedelta(minutes=10)); check(n == 0 and len(json.load(open(o))["events"]) == 1, "a failed pull keeps the last lines: " + st)
        st, n = fdapi.refresh_live("x", o, [], NOW + datetime.timedelta(hours=3)); check(not json.load(open(o))["events"], "nothing in play: the in-play event is dropped")
    sys.exit(1 if bad else 0)
