#!/usr/bin/env python3
"""The Live page must open with every started game on it, with and without FanDuel lines, at any point of the game. usage: python tools/live_page_test.py [screenshot.png]
ESPN is answered with a summary in ESPN's own shape for every slate game, so the whole path (feed -> timeline -> card) runs."""
import os, re, sys, json, time, socket, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); G = {g["id"]: g for g in json.load(open(ROOT + "/data/slate.json"))["games"]}; NOW = {"per": 3, "clk": "5:00", "s": "in"}; bad = 0
def check(n, c, x=""):
    global bad; bad += not c; print(("PASS " if c else "FAIL ") + n + (f" - {str(x)[:400]}" if x != "" else ""), flush=True)
def summ(gid):
    g = G[gid]; k = g.get("key") or g["lg"]; n = {"cbb": 2, "nhl": 3}.get(k, 4); per = NOW["per"]; fb = k in ("nfl", "cfb"); plays = []; h = a = 0
    for i in range(per * 20):
        v = (7 if i % 9 == 0 else 0) if fb else (1 if i % 15 == 0 else 0) if k == "nhl" else 2
        if i % 2: h += v
        else: a += v
        plays.append({"id": str(i), "sequenceNumber": str(i), "period": {"number": i // 20 + 1}, "clock": {"displayValue": f"{11 - (i % 20) // 3}:{(i * 7) % 60:02d}"}, "homeScore": h, "awayScore": a, "text": "play", "type": {"text": "Rush"}, "start": {"team": {"id": "1"}, "yardsToEndzone": 50}, "end": {"team": {"id": "1"}, "yardsToEndzone": 45}})
    C = [{"homeAway": s, "team": {"id": i, "abbreviation": g["teams"][s]["abbr"]}, "score": str(x)} for s, i, x in (("home", "1", h), ("away", "2", a))]
    d = {"header": {"competitions": [{"competitors": C, "status": {"period": per, "displayClock": NOW["clk"], "type": {"state": NOW["s"], "detail": "test"}}}]}, "boxscore": {}, "plays": plays}
    if fb: d["drives"] = {"previous": [{"id": "1", "team": {"id": "1"}, "plays": plays}]}; del d["plays"]
    return d
def main():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close(); srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    H = {"Access-Control-Allow-Origin": "*"}
    def rt(r):
        u = r.request.url; m = re.search(r"summary\?event=(\d+)", u)
        if f"127.0.0.1:{port}" in u: r.continue_()
        elif m and m[1] in G: r.fulfill(json=summ(m[1]), headers=H)
        elif "scoreboard" in u: r.fulfill(json={"events": []}, headers=H)
        else: r.abort()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            for per, clk, st in ((1, "12:00", "in"), (1, "0:00", "in"), (2, "0:00", "in"), (3, "5:00", "in"), (4, "0:03", "in"), (4, "0:00", "in"), (5, "2:30", "in"), (4, "0:00", "post")):
                NOW.update(per=per, clk=clk, s=st); pg = b.new_page(viewport={"width": 390, "height": 844}); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("console", lambda m: errs.append(m.text[:300]) if m.text.startswith(("live lines", "live card")) else None)
                pg.route("**/*", rt); pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_timeout(3500); pg.locator('.bnav [data-k="live"]').click(); pg.wait_for_timeout(700)
                r = pg.evaluate("""()=>{ const L=__LS, bad=[]; let n=0,tabs=0; const cards=document.querySelectorAll('article[id^="live-"]').length;
                  Object.keys(L.FEED).forEach(id=>{ n++; const D=L.gl.GM[L.lf.key(id)]&&L.FEED[id].st.s==='in'?L.gl.build(id):null; if(!D) return; D.segs.forEach(s=>{ tabs++; L.gl.cfg.seg[id]=s; const h=L.lf.html(L.lf.game(id)); if(/NaN|undefined|Infinity|could not be/.test(h)) bad.push(id+' '+s+' '+(h.match(/.{30}(NaN|undefined|Infinity|could not be).{20}/)||[''])[0]); }); }); return {n,tabs,cards,bad}; }""")
                check(f"period {per} {clk} {st}: Live page opens, {r['n']} games fed, {r['tabs']} boards", r["cards"] == len(G) and r["n"] > 0 and not r["bad"] and not errs, {"cards": r["cards"], "of": len(G), "bad": r["bad"][:3], "errs": errs[:3]})
                if len(sys.argv) > 1 and per == 3: pg.locator('.game.islive').first.scroll_into_view_if_needed(); pg.wait_for_timeout(200); pg.screenshot(path=sys.argv[1])
                pg.close()
            b.close()
    finally: srv.terminate()
    return bad
if __name__ == "__main__": sys.exit(1 if main() else 0)
