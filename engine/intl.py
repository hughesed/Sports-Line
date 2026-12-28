"""World games in play: a short history of each game's live total (data/intl.json), so the page can say on the first look whether the projected total is going
up, down or holding (src/intl.js reads the current odds itself; it cannot know what they were before it was opened).
Source: BetRivers Michigan's public odds feed (Kambi). One list request per sport and run. Never raises into the caller.
data/intl.json: {"at": iso, "g": {event id: [[epoch, home, away, line, over, under], ...]}}; a game that is over leaves the file."""
import json, os, time, urllib.request
HOST = "https://eu-offering-api.kambicdn.com/offering/v2018/rsiusmi/"
Q = "?lang=en_US&market=US-MI&client_id=2&channel_id=1&useCombined=true"
SPORTS = ("ice_hockey", "tennis", "football", "basketball", "american_football")      # table tennis matches are over between two runs

def _get(path):
    r = urllib.request.Request(HOST + path + Q, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
    with urllib.request.urlopen(r, timeout=8) as f: return json.loads(f.read().decode("utf-8"))

def _row(x, now):
    s = ((x.get("liveData") or {}).get("score")) or {}
    for b in x.get("betOffers") or []:
        if (b.get("betOfferType") or {}).get("id") != 6 or b.get("suspended"): continue
        if (x.get("event") or {}).get("sport") == "TENNIS" and (b.get("criterion") or {}).get("englishLabel") != "Total Games": continue      # not service breaks or sets
        o = {c.get("type"): c for c in b.get("outcomes") or []}; ov, un = o.get("OT_OVER"), o.get("OT_UNDER")
        if not ov or not un or not ov.get("oddsAmerican") or not un.get("oddsAmerican") or ov.get("line") is None: continue
        am = lambda c: 100 if c["oddsAmerican"] == "Evens" else int(c["oddsAmerican"])
        n = lambda v: int(v) if str(v or "").isdigit() else 0
        return [now, n(s.get("home")), n(s.get("away")), ov["line"] / 1000, am(ov), am(un)]
    return None

def refresh(path, now=None):
    now = int(now or time.time()); ok = 0
    try: old = json.load(open(path)).get("g") or {}
    except Exception: old = {}
    g, errs = {}, []
    for sp in SPORTS:
        try: evs = _get(f"listView/{sp}/all/all/all/in-play.json").get("events") or []; ok += 1
        except Exception as ex: errs.append(f"{sp}: {type(ex).__name__} {getattr(ex, 'code', '')}".strip()); continue
        for x in evs:
            try:
                e = x.get("event") or {}
                if e.get("state") != "STARTED": continue
                i = str(e["id"]); h = [r for r in old.get(i, []) if now - r[0] < 3 * 3600]; r = _row(x, now); g[i] = (h + ([r] if r else []))[-9:]
            except Exception: continue
    if not ok: return "error: " + "; ".join(errs[:2])
    g = {k: v for k, v in g.items() if v}
    tmp = path + ".tmp"; json.dump({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)), "g": g}, open(tmp, "w"), separators=(",", ":")); os.replace(tmp, path)
    return f"ok: live totals of {len(g)} world games" + (f"; {'; '.join(errs[:2])}" if errs else "")
