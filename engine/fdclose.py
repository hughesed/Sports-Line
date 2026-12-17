"""FanDuel closing prices: the last FanDuel moneyline, spread and total posted before each game started, so finished days can be scored at the
price you would really have bet ("$1 on every pick").

store/fdclose.json  {espn_game_id: {lg, d (ET date), start, at (when FanDuel posted that price), ml: [away, home],
                                    spr: [awayLine, awayPrice, homeLine, homePrice], tot: [line, overPrice, underPrice]}}

Every run, each game that has not started yet (today's and tomorrow's schedule plus the slate cards) is matched to the FanDuel events in
data/odds.json (SportsGameOdds' FanDuel book and FanDuel's own site JSON, src "fanduel") and to data/fdodds.json "lines" (the main
lines of every game on FanDuel's league pages, engine/fdapi.py page_lines). The newest FanDuel price posted before the start
replaces the stored one; once a game starts its record is frozen. A market FanDuel never posted stays empty (that pick is left out of the
dollar count, never priced from another book).

attach(window, store) puts the record on every past-day game (g["fd"]) and scores each call on it: v[kind]["fd"] = {o: price, l: line, r: W/L/P, n: net on $1}.
Spread and total leans are scored at FanDuel's own number for that side, which can differ from the closing line the lean was judged against."""
import json, os, datetime
from timeutil import parse_iso, et_date_of

KEEP_DAYS = 31        # the calendar shows 30 past days
MATCH_HOURS = 4                     # the feeds' start times drift from ESPN's by minutes (tip-off vs listed time); a doubleheader is never this close
KEYLG = {"nfl": "NFL", "cfb": "NCAAF", "nba": "NBA", "cbb": "NCAAB", "mlb": "MLB", "wnba": "WNBA", "nhl": "NHL"}


def _fd(x, key="odds"):
    b = ((x or {}).get("books") or {}).get("fanduel") or {}
    return b.get(key)


def _prices(e):
    """FanDuel's main markets of one feed event -> (ml, spr, tot) lists (None where FanDuel has not posted)"""
    m = e.get("main") or {}
    ml = sp = tot = None
    a, h = _fd((m.get("ml") or {}).get("away")), _fd((m.get("ml") or {}).get("home"))
    if a is not None and h is not None: ml = [int(a), int(h)]
    S = m.get("spread") or {}
    al, ap, hl, hp = _fd(S.get("away"), "line"), _fd(S.get("away")), _fd(S.get("home"), "line"), _fd(S.get("home"))
    if None not in (al, ap, hl, hp): sp = [float(al), int(ap), float(hl), int(hp)]
    T = m.get("total") or {}
    tl, to, tu = _fd(T.get("over"), "line"), _fd(T.get("over")), _fd(T.get("under"))
    if None not in (tl, to, tu): tot = [float(tl), int(to), int(tu)]
    return ml, sp, tot


def _flip(ml, sp, tot):
    """the feed lists the teams the other way round (neutral site): swap away/home"""
    return ([ml[1], ml[0]] if ml else None), ([sp[2], sp[3], sp[0], sp[1]] if sp else None), tot


def targets(learn_out, games, now):
    """games worth tracking this run: not started yet, starting within ~36 h. -> [{id, lg, iso, teams}] in the shape fanduel._team_eq expects"""
    out, seen = [], set()
    horizon = now + datetime.timedelta(hours=36)
    for g in games or []:
        lg = g.get("key") or g.get("lg")
        if lg not in KEYLG or g.get("bookOnly") or g.get("oddsId"): continue
        try: t = parse_iso(g["iso"])
        except Exception: continue
        if not (now < t <= horizon): continue
        tm = g.get("teams") or {}
        out.append(dict(id=str(g["id"]), lg=lg, iso=g["iso"], teams={s: {k: (tm.get(s) or {}).get(k) for k in ("abbr", "name", "short", "loc")} for s in ("home", "away")}))
        seen.add(str(g["id"]))
    for d, gs in ((learn_out or {}).get("sched") or {}).items():
        for x in gs:
            if x.get("tbd") or str(x.get("id")) in seen or x.get("lg") not in KEYLG: continue
            try: t = parse_iso(x["date"])
            except Exception: continue
            if not (now < t <= horizon): continue
            nm = x.get("names") or {}
            out.append(dict(id=str(x["id"]), lg=x["lg"], iso=x["date"], teams={s: dict(abbr=x.get(s), name=nm.get(s)) for s in ("home", "away")}))
            seen.add(str(x["id"]))
    return out


def _loose_eq(ev, side, t):
    """a school the feed writes differently ("Wisconsin-Milwaukee Panthers" / ESPN "Milwaukee Panthers", "California Riverside Highlanders" /
    "UC Riverside Highlanders"): the two full names end the same way, and that shared ending is longer than the nickname alone
    (so "Highlanders" never matches another "Highlanders"). Only used when the other team matches exactly."""
    from fanduel import _canon
    mine, theirs = _canon(t.get("name")), _canon(ev.get(side + "Name"))
    if not mine or not theirs: return False
    k = 0
    while k < min(len(mine), len(theirs)) and mine[-1 - k] == theirs[-1 - k]: k += 1
    nick = _canon((t.get("name") or "").split()[-1]) if (t.get("name") or "").split() else ""
    return k >= len(nick) + 4 and k >= 8


def _teams_eq(e, H, A):
    from fanduel import _team_eq
    h, a = _team_eq(e, "home", H), _team_eq(e, "away", A)
    return (h and a) or (h and _loose_eq(e, "away", A)) or (a and _loose_eq(e, "home", H))


def best_prices(t, events):
    """newest FanDuel prices for one target among every feed event of that game (both feeds can list it). -> dict or None"""
    lg = KEYLG.get(t["lg"])
    try: gt = parse_iso(t["iso"])
    except Exception: return None
    best = None
    for e in events:
        if e.get("league") != lg or e.get("live") or e.get("final"): continue
        try:
            st = parse_iso(e.get("start") or "")
            if abs((st - gt).total_seconds()) > MATCH_HOURS * 3600: continue
            at = e.get("asOf") or ""
            if at and parse_iso(at) >= gt: continue           # posted after the start: an in-play price, not a closing one
        except Exception:
            continue
        H, A = t["teams"]["home"], t["teams"]["away"]
        if _teams_eq(e, H, A): flip = False
        elif _teams_eq(e, A, H): flip = True
        else: continue
        ml, sp, tot = _prices(e)
        if flip: ml, sp, tot = _flip(ml, sp, tot)
        if not (ml or sp or tot): continue
        rec = dict(at=at, ml=ml, spr=sp, tot=tot, src=e.get("src") or "sgo")
        if best is None or at > best["at"]: best = rec
        elif at == best["at"]:                                 # same moment: fill in markets the other feed lacked
            for k in ("ml", "spr", "tot"):
                if best[k] is None and rec[k] is not None: best[k] = rec[k]
    return best


def load(path):
    try:
        with open(path) as f: return json.load(f)
    except Exception:
        return {}


def save(path, store, today):
    cut = str(today - datetime.timedelta(days=KEEP_DAYS))
    store = {k: v for k, v in store.items() if (v.get("d") or "") >= cut}
    tmp = path + ".tmp"
    with open(tmp, "w") as f: json.dump(store, f, separators=(",", ":"), sort_keys=True)
    os.replace(tmp, path)
    return store


def update(store, odds, tg, now, extra=None):
    """store: dict (mutated). odds: data/odds.json. tg: targets(). extra: more FanDuel events (fdodds.json "lines": every game on FanDuel's
    league pages). -> number of games whose closing prices changed"""
    events = ((odds or {}).get("events") or []) + list(extra or [])
    n = 0
    for t in tg:
        b = best_prices(t, events)
        if not b: continue
        old = store.get(t["id"])
        if old and (old.get("at") or "") > b["at"]: continue
        if old and (old.get("at") or "") == b["at"]:
            for k in ("ml", "spr", "tot"):
                if b[k] is None: b[k] = old.get(k)
        rec = dict(lg=t["lg"], d=str(et_date_of(t["iso"])), start=t["iso"], at=b["at"], ml=b["ml"], spr=b["spr"], tot=b["tot"], src=b["src"])
        if rec != old: store[t["id"]] = rec; n += 1
    return n


# ---------------------------------------------------------------- scoring
def _win(o):
    """profit on a $1 winner at American odds o"""
    return o / 100.0 if o > 0 else 100.0 / abs(o)


def _res(x):
    """x > 0 win, < 0 loss, 0 push"""
    return "W" if x > 0 else "L" if x < 0 else "P"


def _score(o, r, l=None):
    d = dict(o=o, r=r, n=round(_win(o) if r == "W" else -1.0 if r == "L" else 0.0, 2))
    if l is not None: d["l"] = l
    return d


def score_game(g, rec):
    """adds the FanDuel price and $1 result to each call of one past-day game (in place)"""
    hs, as_ = g.get("hs"), g.get("as_")
    if hs is None or as_ is None or not rec: return
    margin = hs - as_; total = hs + as_
    g["fd"] = {k: rec.get(k) for k in ("ml", "spr", "tot", "at")}
    v = g.get("v") or {}
    ml = rec.get("ml")
    for k in ("ml", "mlLean"):
        c = v.get(k)
        if not c or not ml: continue
        home = c["pick"] == g["home"]; o = ml[1] if home else ml[0]
        c["fd"] = _score(o, _res(margin if home else -margin))
    c, sp = v.get("spr"), rec.get("spr")
    if c and sp:
        home = c["pick"] == g["home"]; line, o = (sp[2], sp[3]) if home else (sp[0], sp[1])
        c["fd"] = _score(o, _res((margin if home else -margin) + line), line)
    c, tt = v.get("tot"), rec.get("tot")
    if c and tt:
        over = c["pick"] == "Over"; line = tt[0]; o = tt[1] if over else tt[2]
        c["fd"] = _score(o, _res((total - line) if over else (line - total)), line)


def attach(window, store):
    """g["fd"] + v[kind]["fd"] on every past-day game FanDuel priced. -> number of games priced"""
    n = 0
    for gs in (window or {}).values():
        for g in gs:
            rec = store.get(str(g.get("id")))
            if rec:
                score_game(g, rec); n += 1
    return n


def run(path, learn_out, games, odds, now, today, log=print, extra=None):
    """the refresh step: record this run's prices, then score the past days. -> status string for meta.json"""
    store = load(path)
    tg = targets(learn_out, games, now)
    ch = update(store, odds, tg, now, extra)
    store = save(path, store, today)
    n = attach(learn_out.get("window"), store)
    tot = sum(len(v) for v in (learn_out.get("window") or {}).values())
    msg = f"ok: {ch} closing prices updated ({len(tg)} upcoming games checked); past days: FanDuel prices on {n} of {tot} games"
    log("  fanduel closing: " + msg)
    return msg
