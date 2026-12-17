"""Overs & Unders record: the picks each game card showed before it started (written down by tools/ou_snap.py), graded from the finals.

store/oulog.json   {"games": {gid: {d, key, lg, start, game, at, legs: [leg], tl: leg|null}}}
leg                {tok, lab, d: "o"|"u", k: prop|tot|tt, spec, o: FanDuel price, p: chance shown, pf, why, rk, link,
                    r: W|L|V (after the final), x: what happened (stat or score), n: net on $1 at that price}
data/oulog.json    {"at": ..., "days": {date: [game entries without spec/tok/link]}} for the page's past days (last KEEP_DAYS days)

A leg is graded exactly like the page grades a tracked pick (src/picks.js finGrade): a player who did not play, or is missing from the box score,
is a void (FanDuel voids those), a total that lands on the line is a push. $1 at the price the card showed: a win at -150 is +$0.67, a loss -$1,
a void or push $0."""
import json, os, datetime

KEEP_DAYS = 31


def load(path):
    try:
        with open(path) as f: d = json.load(f)
        return {"games": d.get("games") or {}}
    except Exception:
        return {"games": {}}


def _parse(s):
    return datetime.datetime.fromisoformat(str(s).replace("Z", "+00:00"))


def _et_date(iso):
    try:
        from timeutil import et_date_of
        return str(et_date_of(iso))
    except Exception:
        dt = _parse(iso) - datetime.timedelta(hours=5)
        return str(dt.date())


def merge(S, ents, at):
    """ents: ou_snap entries taken at `at` (UTC datetime). A game is (re)written while it has not started; a later snapshot replaces an
    earlier one, so the record ends up with the last picks shown before the start. -> number written"""
    G = S["games"]; n = 0; ts = at.strftime("%Y-%m-%dT%H:%M:%SZ")
    for e in ents or []:
        try: st = _parse(e["start"])
        except Exception: continue
        if at >= st - datetime.timedelta(minutes=2): continue
        old = G.get(e["id"])
        if old and (old.get("at") or "") > ts: continue
        rec = dict(d=_et_date(e["start"]), key=e.get("key"), lg=e.get("lg"), start=e["start"], game=e.get("game"), at=ts, legs=e.get("legs") or [], tl=e.get("tl"))
        if old and old.get("legs") == rec["legs"] and old.get("tl") == rec["tl"]: old["at"] = ts; continue
        G[e["id"]] = rec; n += 1
    return n


def save(path, S, now):
    cut = str((now - datetime.timedelta(hours=5)).date() - datetime.timedelta(days=KEEP_DAYS))
    S["games"] = {k: v for k, v in S["games"].items() if (v.get("d") or "") >= cut}
    tmp = path + ".tmp"
    with open(tmp, "w") as f: json.dump(S, f, separators=(",", ":"), sort_keys=True)
    os.replace(tmp, path)
    return S


def _win(o):
    return o / 100.0 if o > 0 else 100.0 / abs(o)


def grade_leg(l, d):
    """-> (result, what happened) or (None, None) while the box score is not in yet"""
    sp = l.get("spec") or {}; k = sp.get("k")
    if k == "prop":
        s = d.get("s")
        if s is None: return None, None
        pid = str(sp.get("pid")); pid = pid if pid in s else ((d.get("al") or {}).get(pid) or pid)
        if pid in (d.get("x") or []): return "V", "did not play"
        row = s.get(pid)
        if not row or row.get(sp.get("stat")) is None: return "V", "not in the box score"
        x = row[sp["stat"]]; T = float(sp["T"])
        hit = x >= T if sp.get("dir") in ("ge", "over") else x < T
        return ("W" if hit else "L"), x
    h, a = d.get("h"), d.get("a")
    if h is None or a is None: return None, None
    if k == "tot":
        t = h + a; ln = float(sp["line"])
        if t == ln: return "V", t
        return ("W" if (sp.get("dir") == "over") == (t > ln) else "L"), t
    if k == "tt":
        t = h if sp.get("side") == "home" else a; ln = float(sp["line"])
        if t == ln: return "V", t
        return ("W" if (sp.get("dir") == "over") == (t > ln) else "L"), t
    return "V", None


def grade(S, docs):
    """grades every leg whose game is in the finals (store/finals.json docs). -> number of legs graded this time"""
    n = 0
    for gid, g in S["games"].items():
        d = (docs or {}).get(gid)
        if not d: continue
        for l in (g.get("legs") or []) + ([g["tl"]] if g.get("tl") else []):
            if l.get("r"): continue
            r, x = grade_leg(l, d)
            if not r: continue
            o = l.get("o")
            l["r"] = r; l["x"] = x
            l["n"] = round(_win(o) if r == "W" else -1.0 if r == "L" else 0.0, 2) if o is not None else None
            n += 1
        g["score"] = [d.get("a"), d.get("h")]
    return n


def page_doc(S, now):
    """the page's copy: per day, every game's picks with their results (spec, token and link left out)"""
    days = {}
    keep = ("lab", "d", "k", "o", "p", "pf", "why", "rk", "r", "x", "n", "proj")
    def sm(l):
        o = {k: l[k] for k in keep if l.get(k) is not None}
        if o.get("why"): o["why"] = o["why"][:150]
        return o
    for gid, g in sorted(S["games"].items(), key=lambda kv: (kv[1].get("start") or "", kv[0])):
        days.setdefault(g["d"], []).append(dict(id=gid, key=g.get("key"), lg=g.get("lg"), game=g.get("game"), start=g.get("start"), at=g.get("at"),
                                                score=g.get("score"), legs=[sm(l) for l in g.get("legs") or []], tl=sm(g["tl"]) if g.get("tl") else None))
    return dict(at=now.strftime("%Y-%m-%dT%H:%M:%SZ"), days=days)


def run(path, out_path, finals_path, now, log=print):
    """refresh step: grade what has finished, write data/oulog.json. -> status string"""
    S = load(path)
    try:
        with open(finals_path) as f: docs = (json.load(f) or {}).get("docs") or {}
    except Exception:
        docs = {}
    n = grade(S, docs)
    S = save(path, S, now)
    doc = page_doc(S, now)
    tmp = out_path + ".tmp"
    with open(tmp, "w") as f: json.dump(doc, f, separators=(",", ":"), sort_keys=True)
    os.replace(tmp, out_path)
    legs = [l for g in S["games"].values() for l in (g.get("legs") or [])]
    w = sum(1 for l in legs if l.get("r") == "W"); lo = sum(1 for l in legs if l.get("r") == "L")
    msg = f"ok: {len(S['games'])} games on file, {n} legs graded this run, record {w}-{lo}, {sum(1 for l in legs if not l.get('r'))} pending"
    log("  overs & unders: " + msg)
    return msg
