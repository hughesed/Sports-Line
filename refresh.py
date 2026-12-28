#!/usr/bin/env python3
"""Line Scout data refresh. One command, no arguments, stdlib only:

    python refresh.py

Pulls ESPN (scoreboards, odds, props, injuries, results), appends finished games to store/, re-learns the ratings (walk-forward model),
grades its own earlier predictions, rebuilds the slate and writes data/slate.json, data/learn.json, data/pastp.json, data/meta.json.
Safe to run any time and as often as you like. A failing league keeps its last good data and is reported in data/meta.json.

Environment (all optional):  LS_ROOT repo root | LS_CACHE scratch dir | LS_NOW=2026-10-01T18:00:00Z pretend it is that moment
                             LS_SIMULATE_FAIL=nba,cfb make those leagues fail (test the keep-last-good path) | LS_ONLY=nfl,mlb only those leagues
                             LS_DEADLINE=120 seconds after which no new ESPN request is started (the run then finishes from what it has and still writes valid files)
                             LS_MIN_PUBLISH_GAP_MIN=100 publish at most once per 100 minutes (see README, hosting with a deploy cap)
                             LS_BUDGET=70 seconds allowed for the slower player-level builds (default: 55% of LS_DEADLINE, or 840 without a deadline)
Social features (optional, see README "Accounts, chat, leaderboard and Battles"):
                             SUPABASE_URL + SUPABASE_ANON_KEY  -> written to data/config.json so the page can sign people in (both are public by design)
                             SUPABASE_SERVICE_KEY (secret)     -> the bot settles practice bets, uploads lines/props and battle data, runs the daily reset
                             Without them those steps are skipped and the page works as before (no sign-in)."""
import os, sys, json, time, datetime, traceback, copy, threading
ROOT = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("LS_ROOT", ROOT)
sys.path.insert(0, os.path.join(ROOT, "engine"))

import espn
from timeutil import ET, UTC, today_et
from store import Store, LEAGUES, fetch_range, scan_start, ingest
import games_all, learn, learn_export as LEX, build as B1, ctxfactors as CF
from predlog import PredLog
import slate as SL
from pastp import build_pastp
import simdata, social, odds as ODDS

DATA = os.path.join(ROOT, "data")
SCHEMA = 1
T0 = time.time()

def log(*a):
    print(f"[{time.time() - T0:6.1f}s]", *a, flush=True)

def read_json(path, default=None):
    try:
        with open(path) as f: return json.load(f)
    except Exception:
        return default

def write_json(path, obj, compact=True):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(obj, f, separators=(",", ":") if compact else None, indent=None if compact else 1, ensure_ascii=False)
    os.replace(tmp, path)

def _safe(fn, log):
    try: fn()
    except Exception as ex: log(f"  background step failed: {type(ex).__name__}: {ex}"[:200])

def sim_fail(lg):
    return lg in [x.strip() for x in os.environ.get("LS_SIMULATE_FAIL", "").split(",") if x.strip()]

def validate_slate(s):
    assert isinstance(s, dict) and isinstance(s.get("games"), list) and "asOf" in s, "slate shape"
    for g in s["games"]:
        for k in ("id", "lg", "teams", "lines", "crossroads", "players", "iso", "day"):
            assert k in g, f"game {g.get('id')} lacks {k}"
        for k in ("projHome", "projAway", "projTotal", "pHome", "leans", "learn", "matchups", "ctx"):
            assert k in g["crossroads"], f"crossroads lacks {k}"
    return True

def validate_learn(l):
    for k in ("leagues", "days", "window", "gen"):
        assert k in l, f"learn lacks {k}"
    assert len(l["days"]) == LEX.PAST_DAYS + 5 and l["leagues"], "learn days/leagues"
    return True

def main():
    only = [x.strip() for x in os.environ.get("LS_ONLY", "").split(",") if x.strip()]
    leagues = [lg for lg in LEAGUES if not only or lg in only]
    now = datetime.datetime.fromisoformat(os.environ["LS_NOW"].replace("Z", "+00:00")) if os.environ.get("LS_NOW") else datetime.datetime.now(UTC).replace(microsecond=0)
    today = today_et(now)
    deadline = float(os.environ.get("LS_DEADLINE", "0") or 0)
    if deadline: espn.set_deadline(T0 + deadline)
    budget = float(os.environ.get("LS_BUDGET") or (deadline * 0.55 if deadline else 840))
    gap = float(os.environ.get("LS_MIN_PUBLISH_GAP_MIN", "0") or 0)       # optional throttle for hosts that cap deploys (Cloudflare Pages free = 500/month): publish at most once per gap
    if gap:
        pm = read_json(f"{DATA}/meta.json", {}) or {}
        try:
            age = (now - datetime.datetime.fromisoformat(pm["generatedAt"].replace("Z", "+00:00"))).total_seconds() / 60
        except Exception:
            age = None
        if age is not None and 0 <= age < gap:
            print(f"throttled: the last publish was {age:.0f} min ago (< LS_MIN_PUBLISH_GAP_MIN={gap:.0f}); nothing to do"); return 0
    log(f"Line Scout refresh. now={now.isoformat()}  ET today={today}  leagues={','.join(leagues)}")
    os.makedirs(DATA, exist_ok=True)
    espn.prune_cache()
    B1.set_now(now); CF.set_now(now); learn.set_today(today)
    cfg_on = social.write_config(DATA)            # data/config.json (public URL + anon key) for the page's sign-in
    supa_on = social.supa.enabled()

    prev_slate = read_json(f"{DATA}/slate.json")
    prev_learn = read_json(f"{DATA}/learn.json")
    prev_meta = read_json(f"{DATA}/meta.json", {})
    errors = []          # human-readable list for meta.json
    lstat = {lg: dict(status="ok", games=0, playerLevel=0, teamLevel=0, carried=0, error=None) for lg in LEAGUES}

    # ---------------------------------------------------------------- 1. store: scoreboards -> finished games
    st = Store(); games_all.set_store(st)
    boards = {}
    log("1/7 scoreboards + history store")
    for lg in leagues:
        try:
            if sim_fail(lg): raise RuntimeError("simulated failure (LS_SIMULATE_FAIL)")
            start = scan_start(st, lg, today)
            evs, complete = fetch_range(lg, start, today + datetime.timedelta(days=5))
            if not evs and not complete: raise RuntimeError("scoreboard unavailable")
            boards[lg] = evs
            info = ingest(st, lg, evs, today, start, complete, log)
            lstat[lg].update(newFinals=info["new"], storeGames=info["games"])
            if not complete: errors.append(f"{lg}: some scoreboard days did not load; will retry next run")
        except Exception as ex:
            boards[lg] = None
            msg = f"{type(ex).__name__}: {ex}"[:300]
            lstat[lg].update(status="error", error=msg); errors.append(f"{lg} scoreboard: {msg}")
            log(f"  {lg}: scoreboard step failed: {msg}")
    if leagues and all(boards.get(lg) is None for lg in leagues):
        raise RuntimeError("ESPN is unreachable (no scoreboard loaded for any league); nothing was changed")
    for lg in LEAGUES:
        lstat[lg].setdefault("storeGames", len(st.games[lg]))
        ld = st.last_date(lg); lstat[lg]["lastFinal"] = ld
    learn.set_odds(st.odds)

    # ---------------------------------------------------------------- social (background thread while the rest runs: adds ~no time)
    #   battle player averages (ESPN, cached for a day) and, when Supabase is configured, settlement of practice bets + daily reset
    runner = social.Runner(log, (T0 + deadline + 3) if deadline else None)     # no Supabase call starts after the deadline (+3 s)
    sim_cache = {}
    def sim_refresh():
        sim_cache["c"] = simdata.refresh(now, log)
    if supa_on:
        runner.start_settle(st, sim_refresh)
    else:
        runner.t = threading.Thread(target=lambda: _safe(sim_refresh, log), daemon=True); runner.t.start()

    # ---------------------------------------------------------------- 2. grade earlier predictions, derive bounded adjustments
    log("2/7 grading earlier predictions")
    pred = PredLog()
    ngr = pred.grade(st)
    live = pred.summary()
    slopes = pred.slopes()
    LEX.CALIB.clear(); LEX.CALIB.update(slopes)
    B1.LIVE_LEANS.clear(); B1.LIVE_LEANS.update({lg: v.get("leans") or {} for lg, v in live.items() if lg != "_all"})
    log(f"  graded +{ngr}; total graded {live['_all']['n']}; win-chance slopes {slopes or 'none yet (need 40 graded games per league)'}")

    # ---------------------------------------------------------------- prop bot: grade earlier player legs from ESPN box scores, learn from them (engine/propbot.py)
    pbot, pbot_note = None, None
    try:
        import propbot as PBOT
        pbot = PBOT.PropBot(log=log)
        pbot.grade(st, now, log)
        pbot.learn(now, log)
    except Exception as ex:
        traceback.print_exc(); pbot_note = f"error: {type(ex).__name__}: {ex}"[:160]; pbot = None

    # ---------------------------------------------------------------- 3. slate
    log("3/7 slate")
    games = []
    try:
        board_for_slate = {lg: (boards.get(lg) if lg in leagues else None) for lg in LEAGUES}
        for lg in LEAGUES:
            if lg not in leagues: board_for_slate[lg] = None
        # leagues outside LS_ONLY keep their previous cards (only matters for partial test runs)
        games, sstat = SL.build_slate(now, today, board_for_slate, st, prev_slate, budget, log)
        for lg in LEAGUES:
            s = sstat[lg]
            if lg not in leagues: continue
            if lstat[lg]["status"] == "error":      # scoreboard failed: keep the error message from step 1
                s = dict(s); s["error"] = lstat[lg]["error"]; s["status"] = "stale" if s.get("carried") else "error"
            lstat[lg].update({k: v for k, v in s.items() if v is not None or k == "error"})
            if s.get("error") and lstat[lg]["status"] == "ok": lstat[lg]["status"] = "partial"
            if s.get("error"): errors.append(f"{lg}: {s['error']}")
    except Exception as ex:
        traceback.print_exc()
        errors.append(f"slate: {type(ex).__name__}: {ex}"[:300])
        games = list((prev_slate or {}).get("games", []))
        for lg in LEAGUES: lstat[lg]["status"] = "stale"
    all_failed = all(lstat[lg]["status"] in ("error", "stale") for lg in leagues) and not games and prev_slate and prev_slate.get("games")
    if all_failed:
        games = prev_slate["games"]; log("  every league failed: keeping the previous slate untouched")
    slate = dict(asOf=now.astimezone(ET).strftime("%a %b %-d, %Y, ~%-I:%M %p ET"), games=games)
    validate_slate(slate)
    log(f"  slate: {len(games)} games " + str({lg: sum(1 for g in games if (g.get('key') or g['lg']) == lg) for lg in LEAGUES}))

    # ---------------------------------------------------------------- sportsbook prices: FanDuel is the main book on every card (lines, props, links)
    try: odds_status = ODDS.refresh(f"{DATA}/odds.json", log, games=games)
    except Exception as ex: odds_status = "error"
    log(f"  odds: {odds_status}")
    try:      # FanDuel straight from FanDuel's own site JSON: works while the odds feed is rate limited, and replaces its numbers for the same games
        import fdapi
        def _soon(evs):        # a league with games in the next 30 h: its FanDuel league page is read too (closing prices for games without a card)
            for e in evs or []:
                try:
                    if now < datetime.datetime.fromisoformat(e["date"].replace("Z", "+00:00")) <= now + datetime.timedelta(hours=30): return True
                except Exception: pass
            return False
        fd_direct = fdapi.refresh(f"{DATA}/fdodds.json", f"{DATA}/odds.json", games, now, page_leagues=[lg for lg in leagues if _soon(boards.get(lg))])
    except Exception as ex:
        fd_direct = f"error: {type(ex).__name__}: {ex}"[:160]
    log(f"  fanduel direct: {fd_direct}")
    try:      # FanDuel players a card is missing (NHL and college cards have none): their team, ESPN id and game log from ESPN, before FanDuel's prices go on
        import fdenrich
        xref_status = fdenrich.enrich(games, read_json(f"{DATA}/odds.json", {}), now, log)
    except Exception as ex:
        xref_status = f"error: {type(ex).__name__}: {ex}"[:160]
    log(f"  espn cross-reference: {xref_status}")
    if pbot is not None:      # before FanDuel's prices go on: rest days, teammates out, home/road, day of week, injury report and news move each player's projection
        try: pbot.research(games, now, CF.fetch, log, store=st)
        except Exception as ex: traceback.print_exc(); pbot_note = f"research error: {type(ex).__name__}: {ex}"[:160]
    try:
        import fanduel as FD
        fd_status = FD.apply(games, read_json(f"{DATA}/odds.json", {}), now)
    except Exception as ex:
        fd_status = f"error: {type(ex).__name__}: {ex}"[:160]
    log(f"  fanduel: {fd_status}")
    if pbot is not None:      # after: the learned calibration goes on each player stat, and every FanDuel player leg is written down to be graded
        try: pbot.snapshot(games, now, log)
        except Exception as ex: traceback.print_exc(); pbot_note = f"snapshot error: {type(ex).__name__}: {ex}"[:160]

    # ---------------------------------------------------------------- 4. learning export
    log("4/7 learning (walk-forward ratings, tuning, blend weights)")
    sched_events = {lg: [e for e in (boards.get(lg) or [])] for lg in LEAGUES}
    learn_out = LEX.build_learn(today, len(games), sched_events, prev_learn, {**{lg: v for lg, v in live.items() if lg != "_all"}, "_all": live["_all"]}, log)
    # a league whose scoreboard failed this run keeps its last known schedule (the "future days" in the calendar)
    for lg in leagues:
        if boards.get(lg) is None and prev_learn:
            for dd, gs in (prev_learn.get("sched") or {}).items():
                k = [x for x in gs if x.get("lg") == lg and dd >= str(today)]
                if k: learn_out.setdefault("sched", {}).setdefault(dd, []).extend(k)
    for d in learn_out["days"]:
        if d["kind"] == "future":
            d["n"] = len([x for x in learn_out.get("sched", {}).get(d["date"], []) if not x.get("tbd")]); d["ok"] = d["n"] > 0
    for dd in learn_out.get("sched", {}): learn_out["sched"][dd].sort(key=lambda x: (x["date"], x["id"]))
    for lg, msg in learn_out.pop("errors", {}).items():
        errors.append(f"{lg} learning: {msg}")
        if lstat[lg]["status"] == "ok": lstat[lg]["status"] = "stale"
        lstat[lg]["error"] = (lstat[lg].get("error") or "") + f" learning: {msg}"
    # learning log (one entry per change in the amount of data)
    hist_f = os.path.join(ROOT, "store", "learn_history.json")
    hist = read_json(hist_f, [])
    entry = dict(ts=now.strftime("%Y-%m-%dT%H:%MZ"), leagues={lg: dict(n=v["n"], acc=v["summary"].get("accFinal"), maeM=v["summary"].get("maeFinalM"), maeT=v["summary"].get("maeFinalT")) for lg, v in learn_out["leagues"].items()})
    if not hist or {k: v["n"] for k, v in hist[-1]["leagues"].items()} != {k: v["n"] for k, v in entry["leagues"].items()}: hist.append(entry)
    hist = hist[-120:]
    learn_out["history"] = hist[-6:]
    validate_learn(learn_out)

    # FanDuel closing prices: the last FanDuel line before each game starts is kept (store/fdclose.json), and every past-day call is scored as $1 at that price
    try:
        import fdclose
        fdclose_status = fdclose.run(os.path.join(ROOT, "store", "fdclose.json"), learn_out, games, read_json(f"{DATA}/odds.json", {}), now, today, log,
                                    extra=(read_json(f"{DATA}/fdodds.json", {}) or {}).get("lines"))
    except Exception as ex:
        traceback.print_exc(); fdclose_status = f"error: {type(ex).__name__}: {ex}"[:160]

    # ---------------------------------------------------------------- 5. recaps
    log("5/7 past-day recaps")
    try:
        cut7 = str(today - datetime.timedelta(days=7))        # player SGP recaps (ESPN box scores) for the last 7 days only; older days show the rest of the report
        pastp, nfetch, nfail = build_pastp({k: v for k, v in learn_out["window"].items() if k >= cut7}, ROOT, log)
    except Exception as ex:
        traceback.print_exc(); errors.append(f"recaps: {ex}")
        pastp = read_json(f"{DATA}/pastp.json", {})

    # finals for the page's own pick record: scores and box scores of the cards it showed in the last 8 days (data/finals.json), so picks written
    # down on the phone (gold picks and slips, safe slips, stacks, combos) are graded even if the app was closed when the game ended
    try:
        import finals as FINALS
        finals_status = FINALS.update(os.path.join(ROOT, "store", "finals.json"), f"{DATA}/finals.json", games, st, now, log)
    except Exception as ex:
        traceback.print_exc(); finals_status = f"error: {type(ex).__name__}: {ex}"[:160]
    log(f"  finals: {finals_status}")

    # Overs & Unders record: the picks each card showed before its game (written down by tools/ou_snap.py after every run), graded from the finals
    try:
        import oulog as OULOG
        oulog_status = OULOG.run(os.path.join(ROOT, "store", "oulog.json"), f"{DATA}/oulog.json", os.path.join(ROOT, "store", "finals.json"), now, log)
    except Exception as ex:
        traceback.print_exc(); oulog_status = f"error: {type(ex).__name__}: {ex}"[:160]

    # ---------------------------------------------------------------- 6. log this run's pre-game predictions
    log("6/7 prediction log")
    nlog = pred.log_games(games, now, slopes)
    log(f"  logged {nlog} new pre-game snapshots (first snapshot per game is kept); {len(pred.recs)} on file")

    # first basket (NBA / WNBA): who is likeliest to score it (put on each card as g["fb"]), and a record of who did (ESPN play-by-play, once the game is final)
    fbk, fb_out, fb_note = None, None, None
    try:
        import firstbasket as FBK
        fbk = FBK.FirstBasket()
        n_new = fbk.log_games(games, read_json(f"{DATA}/odds.json", {}), now)
        n_set = fbk.settle(st, now, log)
        fb_out = fbk.summary(now)
        fb_note = f"{n_new} new snapshots, {n_set} graded, " + ", ".join(f"{lg} {v['n']} graded" for lg, v in fb_out["leagues"].items())
    except Exception as ex:
        traceback.print_exc(); fb_note = f"error: {type(ex).__name__}: {ex}"[:160]
    log(f"  first basket: {fb_note}")

    tennis_note = None
    try:      # tennis: book-only match cards from the odds feed (isolated: a problem here never touches the other leagues). Added after the prediction log, before the uploads
        import tennis as TEN
        tc = TEN.cards(read_json(f"{DATA}/odds.json", {}), now)
        games.extend(tc); tennis_note = dict(status="ok", games=len(tc), playerLevel=0, teamLevel=len(tc), carried=0, error=None)
        log(f"  tennis: {len(tc)} match cards")
    except Exception as ex:
        tennis_note = dict(status="error", games=0, playerLevel=0, teamLevel=0, carried=0, error=f"{type(ex).__name__}: {ex}"[:160])

    soccer_note, soccer_cards = None, []
    try:      # soccer: book-priced match cards keyed by their ESPN event (isolated like tennis: a problem here never touches the other leagues)
        import soccer as SOC
        soccer_cards = SOC.cards(read_json(f"{DATA}/odds.json", {}), now, log=log)
        games.extend(soccer_cards)
        soccer_note = dict(status="ok", games=len(soccer_cards), playerLevel=sum(1 for c in soccer_cards if c["players"]), teamLevel=len(soccer_cards), carried=0, error=None)
    except Exception as ex:
        soccer_note = dict(status="error", games=0, playerLevel=0, teamLevel=0, carried=0, error=f"{type(ex).__name__}: {ex}"[:160])

    try:      # leagues ESPN gave no cards for (NHL, MLB) but the odds feed lists: book-only cards with FanDuel lines and props
        import fanduel as FD
        fc = FD.feed_cards(read_json(f"{DATA}/odds.json", {}), games, now)
        if fc:
            games.extend(fc)
            for k in {c["key"] for c in fc}:
                n = sum(1 for c in fc if c["key"] == k)
                lstat[k].update(status="ok", games=n, playerLevel=0, teamLevel=n, carried=0, error=None, note="book lines only (ESPN had no cards)")
            log(f"  feed cards: {len(fc)} games from FanDuel for leagues ESPN left empty")
    except Exception as ex:
        log(f"  feed cards failed: {type(ex).__name__}: {ex}"[:200])

    try:      # FanDuel's CURRENT lines for games in play: the page shows these on a live game (never the frozen pregame lines, which stay on the card only so open bets settle)
        import fdapi          # straight from FanDuel first (game, half and quarter lines); the odds feed only when that brings nothing
        live_status, n_live = fdapi.refresh_live(f"{DATA}/fdodds.json", f"{DATA}/odds.json", games)
        if not n_live: live_status += " | feed: " + ODDS.refresh_live(f"{DATA}/odds.json", games, now, log)
    except Exception as ex:
        live_status = f"error: {type(ex).__name__}"[:60]
    log(f"  odds live: {live_status}")
    try:      # world games in play: the history of each live total, for the up / down / steady tag on the Live tab
        import intl
        log(f"  world games: {intl.refresh(f'{DATA}/intl.json')}")
    except Exception as ex: log(f"  world games: error {type(ex).__name__}")

    # ---------------------------------------------------------------- social: battle data file, uploads, wait for the background work
    social_info = runner.finish(((T0 + deadline + 3) - time.time()) if deadline else 90)
    try:
        try:       # tennis players come from the book lines of the matches that are on the board (a problem here only drops tennis from battles)
            import tennis as TEN
            ten_sim = TEN.sim_sport(TEN.cards(read_json(f"{DATA}/odds.json", {}), now))
        except Exception as ex:
            ten_sim = None; social_info.setdefault("errors", []).append(f"tennis battle data: {ex}"[:200])
        try:
            import soccer as SOC
            soc_sim = SOC.sim_sport(soccer_cards)
        except Exception as ex:
            soc_sim = None; social_info.setdefault("errors", []).append(f"soccer battle data: {ex}"[:200])
        sim = simdata.build(learn_out, sim_cache.get("c") or simdata.load_cache(), tennis=ten_sim, soccer=soc_sim)
        write_json(f"{DATA}/sim.json", sim)
        social_info["simTeams"] = {lg: len(v["teams"]) for lg, v in sim["sports"].items()}
        if supa_on and not (deadline and time.time() > T0 + deadline): runner.uploads(games, sim)
    except Exception as ex:
        traceback.print_exc(); social_info.setdefault("errors", []).append(f"battle data: {ex}"[:200])
    social_info["configured"] = cfg_on
    if supa_on: log(f"  social: {json.dumps({k: v for k, v in social_info.items() if k != 'errors'})[:300]}" + (f" errors: {social_info['errors'][:3]}" if social_info.get("errors") else ""))

    # ---------------------------------------------------------------- 7. write everything (atomic, only after validation)
    log("7/7 writing data/ and store/")
    pred.save(today)
    if fbk is not None:
        try: fbk.save(today)
        except Exception as ex: errors.append(f"first basket save: {ex}"[:200])
    if pbot is not None:
        try:
            pb_out = pbot.page(now); pbot.save(now); write_json(f"{DATA}/propbot.json", pb_out)
            i_ = pb_out.get("info") or {}; gr = pb_out.get("graded") or {}
            pbot_note = pbot_note or (f"ok: {gr.get('n', 0)} legs graded in {pb_out['keepDays']} days ({i_.get('graded', 0)} this run), {pb_out.get('open', 0)} waiting; "
                                      f"researched {i_.get('researched', 0)} players, moved {i_.get('adjusted', 0)}, kept out {i_.get('avoid', 0)}; "
                                      f"calibration on: {', '.join(k for k, v in (pb_out.get('byLeague') or {}).items() if v.get('on')) or 'not yet'}")
        except Exception as ex:
            traceback.print_exc(); pbot_note = f"save error: {type(ex).__name__}: {ex}"[:160]
    log(f"  prop bot: {pbot_note}")
    if espn.STATS["skipped"]:
        errors.append(f"time limit reached: {espn.STATS['skipped']} ESPN requests were skipped to stay inside the run budget; the next run catches up")
    run_no = int(os.environ.get("GITHUB_RUN_NUMBER") or (prev_meta.get("runNumber") or 0) + 1)
    meta = dict(schema=SCHEMA, runNumber=run_no, deadlineHit=bool(espn.STATS["skipped"]), generatedAt=now.strftime("%Y-%m-%dT%H:%M:%SZ"), generatedAtET=now.astimezone(ET).strftime("%a %b %-d, %-I:%M %p ET"), today=str(today),
                lastRunAt=now.strftime("%Y-%m-%dT%H:%M:%SZ"), lastRunError=None,
                ok=not any(v["status"] in ("error", "stale") for lg, v in lstat.items() if lg in leagues),
                leagues={**{lg: lstat[lg] for lg in LEAGUES}, **({'tennis': tennis_note} if tennis_note else {}), **({'soccer': soccer_note} if soccer_note else {})},
                counts=dict(slate=len(games), playerCards=sum(1 for g in games if g["players"]), teamCards=sum(1 for g in games if not g["players"]), window=sum(len(v) for v in learn_out["window"].values()),
                            sched=sum(len(v) for v in learn_out.get("sched", {}).values()), pastp=len(pastp), predictions=len(pred.recs), graded=live["_all"]["n"], storeGames=sum(len(st.games[lg]) for lg in LEAGUES)),
                calibration=dict(slopes=slopes, graded=live["_all"]["n"], accML=live["_all"].get("accML"), accBook=live["_all"].get("accBook")),
                social=social_info, firstBasket=fb_note, propBot=pbot_note, odds=odds_status, oddsLive=live_status, fanduel=fd_status, fanduelDirect=fd_direct, espnXref=xref_status, fanduelClosing=fdclose_status, finals=finals_status, oversUnders=oulog_status, errors=errors[:20], requests=espn.STATS["requests"], failedRequests=espn.STATS["fails"], retries=espn.STATS["retries"], seconds=round(time.time() - T0, 1))
    write_json(f"{DATA}/slate.json", slate)
    write_json(f"{DATA}/learn.json", learn_out)
    write_json(f"{DATA}/pastp.json", pastp)
    if fb_out is not None: write_json(f"{DATA}/firstbasket.json", fb_out)
    write_json(hist_f, hist)
    st.save()
    write_json(f"{DATA}/meta.json", meta, compact=False)
    log(f"done in {time.time() - T0:.0f}s: {meta['counts']}  requests={espn.STATS['requests']} failed={espn.STATS['fails']} retries={espn.STATS['retries']} slowest={espn.STATS['slowest']}")
    if errors: log("notes: " + " | ".join(errors[:6]))
    return 0

if __name__ == "__main__":
    try:
        rc = main()
    except SystemExit:
        raise
    except Exception as ex:               # catastrophic: leave data/ untouched, only note it in meta.json (so the Actions run shows red but nothing good is lost)
        traceback.print_exc()
        try:
            m = read_json(f"{DATA}/meta.json", {}) or {}
            m["lastRunAt"] = datetime.datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"); m["lastRunError"] = f"{type(ex).__name__}: {ex}"[:400]
            os.makedirs(DATA, exist_ok=True); write_json(f"{DATA}/meta.json", m, compact=False)
        except Exception: pass
        rc = 1
    sys.exit(rc)
