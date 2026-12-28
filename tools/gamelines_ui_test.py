#!/usr/bin/env python3
"""Browser test of the live game lines card (src/gamelines.js). usage: python tools/gamelines_ui_test.py [screenshot_dir]
Takes one basketball and one football game of data/slate.json, gives them FanDuel in-play lines (through engine/fdapi.live_lines) and a running game, and checks the card."""
import os, sys, json, time, shutil, socket, subprocess, tempfile, datetime, random
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, "tools"))
import fd_live_test as T, fdapi
shots = sys.argv[1] if len(sys.argv) > 1 else None; bad = 0
def check(n, c, x=""):
    global bad; bad += not c; print(("PASS " if c else "FAIL ") + n + (f" - {str(x)[:300]}" if x != "" else ""), flush=True)
def plays(per_len, el, pts, scores):
    random.seed(4); out = []; h = a = 0
    ts = sorted(random.uniform(5, el) for _ in range(pts))
    for t in ts:
        v = random.choice(scores)
        if random.random() < .5: h += v
        else: a += v
        q = int(t // per_len) + 1; left = per_len - (t - (q - 1) * per_len); out.append({"period": {"number": q}, "clock": {"displayValue": f"{int(left // 60)}:{int(left % 60):02d}"}, "homeScore": str(h), "awayScore": str(a)})
    return out, h, a
def main():
    slate = json.load(open(f"{ROOT}/data/slate.json")); now = datetime.datetime.now(datetime.timezone.utc)
    pick = {}
    for g in slate["games"]:
        k = g.get("key") or g["lg"]; fam = "bb" if k in ("nba", "cbb", "wnba") else "fb" if k in ("nfl", "cfb") else None
        if fam and g["lines"].get("total") and (fam not in pick or k in ("nba", "nfl")): pick[fam] = g
    site = tempfile.mkdtemp(); shutil.copytree(f"{ROOT}/data", site + "/data"); shutil.copy(f"{ROOT}/index.html", site)
    iso = (now - datetime.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ"); evs = []
    for fam, g in pick.items():
        g["iso"] = iso; A, H = g["teams"]["away"]["name"], g["teams"]["home"]["name"]; k = g.get("key") or g["lg"]
        ev = {"id": "fd" + g["id"], "src": "fanduel-live", "league": fdapi.LEAGUE[k], "start": iso, "live": True, "final": False, "home": None, "away": None, "homeName": H, "awayName": A, "eventLinks": {}, "main": {}, "props": [], "asOf": now.strftime("%Y-%m-%dT%H:%M:%SZ")}
        fdapi.live_lines(ev, T.markets(A, H) if fam == "bb" else [x for x in T.markets(A, H) if x["marketId"] in ("1", "2", "6", "10")] + [T.m("3", "TOTAL_POINTS_(OVER/UNDER)", "Total Points", [T.r("Over", -110, 47.5), T.r("Under", -110, 47.5)])]); evs.append(ev)
    json.dump(slate, open(site + "/data/slate.json", "w")); o = json.load(open(site + "/data/odds.json")); o["events"] = evs + [e for e in o["events"] if not any(e.get("homeName") == x["homeName"] for x in evs)]; o["liveAt"] = evs[0]["asOf"]; json.dump(o, open(site + "/data/odds.json", "w"))
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", site], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else r.abort()); pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_timeout(2500)
            for fam, g in pick.items():
                k = g.get("key") or g["lg"]; gid = g["id"]; halves = k == "cbb"; pl = 1200 if halves else 900 if fam == "fb" else 600 if k == "wnba" else 720
                el = pl * (1.75 if halves else 2.98 if fam == "bb" else 1.97); rows, h, a = plays(pl, el, 68 if fam == "bb" else 7, [1, 2, 2, 3] if fam == "bb" else [3, 7, 7])
                left = pl - el % pl; per = int(el // pl) + 1
                pg.evaluate("""([gid,k,rows,h,a,per,clk])=>{ const L=window.__LS; L.lf.feedIn(gid,{t:Date.now(),st:{s:'in',per:per,clk:clk,det:clk+' - Q'+per},hs:h,as:a,plays:[],p:{},tl:L.gl.timeline(k,rows)}); }""", [gid, k, rows, h, a, per, f"{int(left // 60)}:{int(left % 60):02d}"])
                pg.wait_for_timeout(300); home = pg.evaluate("id=>{const e=document.querySelector('#game-'+id+' .llou');return e?e.innerText:''}", gid); check(f"{k}: home card shows where the total is heading", "projected total" in home.lower(), home)
                pg.locator('.bnav [data-k="live"]').click(); pg.wait_for_timeout(500); op = pg.locator(f'#live-{gid} .ilh[aria-expanded="false"]'); (op.click() if op.count() else None); pg.wait_for_timeout(300); card = pg.locator(f"#lv-ou-{gid}"); txt = card.inner_text()
                check(f"{k}: trend word", any(w in txt for w in ("Trending up", "Trending down", "Holding steady")), txt)
                check(f"{k}: no player props on the live card", "player prop" not in pg.locator(f"#live-{gid}").inner_text().lower())
                R = pg.evaluate("id=>{const D=__LS.gl.build(id);return {segs:D.segs,tl:D.tl.length,sums:D.segs.map(s=>{const m=__LS.gl.markets(id,s);return m.filter(x=>x.cells.length).map(x=>x.cells[0].p+x.cells[1].p+(x.none||0));})}}", gid)
                check(f"{k}: open parts of the game {R['segs']}, both sides add to 100%", all(abs(x - 1) < .002 for q in R["sums"] for x in q))
                if shots: card.scroll_into_view_if_needed(); card.screenshot(path=f"{shots}/{k}_game.png")
                seg = "h2" if halves else "q4" if fam == "bb" else "h2"
                card.locator(f'.glsg [data-seg="{seg}"]').click(); pg.wait_for_timeout(200); t2 = card.inner_text()
                if fam == "bb" and not halves: check(f"{k}: race to 15 and 20 in the quarter, at FanDuel's price", "Race to 15" in t2 and "Race to 20" in t2 and "+110" in t2, t2)
                if shots: card.screenshot(path=f"{shots}/{k}_{seg}.png")
                b0 = pg.evaluate("([id,s])=>__LS.gl.markets(id,s)[0].cells[0].p", [gid, seg]); card.locator('[data-k="tot"][data-act="gl-up"]').click(); pg.wait_for_timeout(150); b1 = pg.evaluate("([id,s])=>__LS.gl.markets(id,s)[0].cells[0].p", [gid, seg])
                check(f"{k}: raising the line lowers the over", b1 < b0, (b0, b1)); check(f"{k}: a line you set shows no FanDuel price", pg.evaluate("([id,s])=>__LS.gl.markets(id,s)[0].cells[0].price", [gid, seg]) is None)
                card.locator('[data-act="gl-rs"]').first.click(); card.locator('.glsg [data-seg="game"]').click(); pg.wait_for_timeout(150)
                n0 = pg.evaluate("()=>__LS.S.slip.length"); [card.locator(f'.glr [data-act="leg"][data-tok*="{x}"]').first.click() for x in (":tot:over", ":spr:home", ":ml:home")]; pg.wait_for_timeout(200)
                legs = pg.evaluate("n=>__LS.S.slip.slice(n).map(l=>[l.label,l.price,l.spec,l.closed])", n0); check(f"{k}: total, spread and winner go on the slip at FanDuel's price", len(legs) == 3 and not legs[2][3] and [l[1] for l in legs] == [-110, -108, -1700], legs)
                print("   leans:", pg.evaluate("id=>__LS.gl.leans(id).map(x=>x.seg+' '+x.c.lab+' '+x.c.p.toFixed(2)+' '+x.c.price)", gid)); pg.locator('.bnav [data-k="pre"]').click(); pg.wait_for_timeout(300)
            check("no page errors", not errs, errs[:3]); check("no sideways scroll", pg.evaluate("document.documentElement.scrollWidth<=innerWidth")); b.close()
    finally: srv.terminate(); shutil.rmtree(site, ignore_errors=True)
    return bad
if __name__ == "__main__": sys.exit(1 if main() else 0)
