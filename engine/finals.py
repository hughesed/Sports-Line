"""Finals for the page's own pick record (data/finals.json): the final score, and for cards with player props the ESPN box score, of every
game the page showed in the last 8 days. The page grades the picks it wrote down on the phone (gold picks, gold slips, safe slips, stacks,
combos) from this file, so they get their results even when the app was closed when the game ended.

store/finals.json  {"want": {gid: {lg, key, d, start, props, tries}}, "docs": {gid: compact final}}
compact final      {d, h, a, s: {pid: {stat: value}} (only when the box score was read), al: {name id: pid}, x: [pids who did not play]}

Every slate card is added to "want". Once it has ended, a card without player props takes its score from the results store; a card with
props has its ESPN summary read (at most MAX_FETCH a run, newest first; a game that never comes back final is dropped after MAX_TRIES)."""
import json, os, datetime
from timeutil import parse_iso, et_date_of, ET

KEEP_DAYS = 9
MAX_FETCH = 40
MAX_TRIES = 12


def _load(path):
    try:
        with open(path) as f: d = json.load(f)
        return {"want": d.get("want") or {}, "docs": d.get("docs") or {}}
    except Exception:
        return {"want": {}, "docs": {}}


def compact(doc, d, box=False):
    """social.final_doc -> the small form the page reads. Players built from the sportsbook feed ("n" + name) are listed as aliases of the ESPN id"""
    out = dict(d=d, h=doc["home"], a=doc["away"])
    stat = doc.get("stat") or {}
    if stat or box:
        ids = {k: v for k, v in stat.items() if k[:1].isdigit()}
        s = {k: {sk: (int(sv) if float(sv).is_integer() else sv) for sk, sv in v.items() if sv is not None} for k, v in ids.items()}
        al = {}
        for k, v in stat.items():
            if k in ids: continue
            same = next((i for i, r in ids.items() if r == v), None)
            if same: al[k] = same
            else: s[k] = {sk: sv for sk, sv in v.items() if sv is not None}
        out["s"] = s
        if al: out["al"] = al
    x = sorted(k for k, p in (doc.get("played") or {}).items() if p is False and k[:1].isdigit())
    if x: out["x"] = x
    return out


def update(path, out_path, games, store, now, log=print):
    import social
    S = _load(path)
    want, docs = S["want"], S["docs"]
    for g in games or []:
        key = g.get("key") or g.get("lg")
        if key == "tennis" or not g.get("iso"): continue
        gid = str(g["id"])
        w = want.get(gid) or {}
        want[gid] = dict(lg=g.get("lg"), key=key, d=str(et_date_of(g["iso"])), start=g["iso"], props=bool(w.get("props") or g.get("players")),
                         tries=w.get("tries", 0), **({"esl": g["esl"]} if g.get("esl") else {}))
    cut = str(now.astimezone(ET).date() - datetime.timedelta(days=KEEP_DAYS))
    want = {k: v for k, v in want.items() if v["d"] >= cut and v.get("tries", 0) < MAX_TRIES}
    docs = {k: v for k, v in docs.items() if v.get("d", "") >= cut}
    pend = []
    for gid, w in want.items():
        if gid in docs:
            if docs[gid].get("s") is not None or not w.get("props"): continue      # a prop card read before its box score was: read it again
        try:
            if parse_iso(w["start"]) > now - datetime.timedelta(hours=1, minutes=30): continue
        except Exception:
            continue
        pend.append(dict(gid=gid, lg=w["lg"], key=w["key"], start=w["start"], props=w.get("props"), **({"esl": w["esl"]} if w.get("esl") else {})))
    pend.sort(key=lambda x: x["start"], reverse=True)
    batch = [p for p in pend if not p.get("props")] + [p for p in pend if p.get("props")][:MAX_FETCH]     # scores come from the results store (no request); box scores are read MAX_FETCH at a time
    got = social.finals_for(batch, store, log, max_fetch=MAX_FETCH) if batch else []
    new = 0
    for doc in got:
        gid = str(doc["gid"]); w = want.get(gid)
        if not w: continue
        docs[gid] = compact(doc, w["d"], box=bool(w.get("props"))); new += 1
    for p in batch:
        if p["gid"] not in docs or (want[p["gid"]].get("props") and docs[p["gid"]].get("s") is None):
            want[p["gid"]]["tries"] = want[p["gid"]].get("tries", 0) + 1
    tmp = path + ".tmp"
    with open(tmp, "w") as f: json.dump({"want": want, "docs": docs}, f, separators=(",", ":"), sort_keys=True)
    os.replace(tmp, path)
    page = dict(at=now.strftime("%Y-%m-%dT%H:%M:%SZ"), games=docs)
    tmp = out_path + ".tmp"
    with open(tmp, "w") as f: json.dump(page, f, separators=(",", ":"), sort_keys=True)
    os.replace(tmp, out_path)
    waiting = sum(1 for p in pend if p["gid"] not in docs)
    return f"ok: {len(docs)} finals for the page ({sum(1 for d in docs.values() if d.get('s') is not None)} with box scores), {new} new this run, {waiting} ended games waiting"
