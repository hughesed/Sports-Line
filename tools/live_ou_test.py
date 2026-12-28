#!/usr/bin/env python3
"""Browser test for the live overs & unders (src/liveou.js). usage: python tools/live_ou_test.py [site_dir]   (needs playwright + Chromium)
The ESPN feed is not reachable offline, so the test feeds one in-play game state into the page (feedIn) for every game that has a FanDuel
in-play event in data/odds.json, then checks:
- the Live tab card, the big screen and the home board's live card show the section
- every row is a FanDuel in-play line: its price and line are FanDuel's, and the slip leg carries FanDuel's own link
- the chance moves with the game state (a player far past his line is not offered; the game total follows the score)
- hockey: no player unders; no over for a player new to his team, back from injury, or who filled in
- a leg FanDuel no longer lists is closed; no page errors
Skips (exit 0) when the odds file has no in-play event to test with."""
import os, sys, time, socket, subprocess
from playwright.sync_api import sync_playwright
SITE = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
res = []
def check(name, cond, extra=""):
    res.append((bool(cond), name)); print(("PASS " if cond else "FAIL ") + name + ((" - " + str(extra)[:240]) if extra else ""), flush=True)
def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p
INJECT = """() => { const L=window.__LS, D=window.__LSDATA; L.lf.cfg.maxAge=1e9; L.lf.cfg.staleAge=1e9; const out=[];
  D.slate.games.forEach(g=>{ const e=L.lf.anyEv(g.id); if(!e||!e.live) return;
    const p={}; (g.players||[]).forEach(pl=>{ const row={}; pl.stats.forEach(s=>{ row[s.key]=Math.round((s.proj||0)*0.5); }); p[pl.id]=row; });
    L.lf.feedIn(g.id,{t:Date.now(),st:{s:'in',per:3,clk:'6:00',det:'6:00 - 3rd'},hs:Math.round((g.crossroads&&g.crossroads.projHome||50)*0.55),as:Math.round((g.crossroads&&g.crossroads.projAway||50)*0.55),plays:[],p:p});
    out.push(g.id); }); return out; }"""

def main():
    port = free_port(); srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", SITE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(viewport={"width": 400, "height": 900}); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else r.abort())
            pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_timeout(2500)
            gids = pg.evaluate(INJECT); pg.wait_for_timeout(600)
            if not gids:
                print("SKIP no FanDuel in-play event in data/odds.json"); return 0
            check("games with FanDuel in-play lines get a live state", len(gids) > 0, gids)
            home = pg.evaluate("ids=>ids.filter(id=>{ const el=document.querySelector('#game-'+id+' .llou'); return el&&el.textContent.length>40; }).length", gids)
            check("home board: live cards show live overs & unders", home > 0, f"{home}/{len(gids)}")
            pg.locator('.bnav [data-k="live"]').click(); pg.wait_for_timeout(800)
            live = pg.evaluate("ids=>ids.map(id=>{ const el=document.getElementById('lv-ou-'+id); return el?el.querySelectorAll('.ourow').length:-1; })", gids)
            check("Live tab: every game in play has the section", all(x >= 0 for x in live), live)
            check("Live tab: rows are shown", sum(max(0, x) for x in live) > 0, live)
            chk = pg.evaluate("""ids=>{ const L=window.__LS, bad=[], info={rows:0,nhlUnder:0,overNo:0,passed:0};
              ids.forEach(id=>{ const g=L.lf.game(id), st=L.lf.state(id), e=L.lf.ev(id), rows=L.lf.rows(g,st), odKey=L.lf.odKey;
                rows.forEach(r=>{ info.rows++;
                  // the price and line are FanDuel's own
                  let src=null; if(r.kind==='tot') src=e.main.total[r.side]; else if(r.kind==='ml') src=e.main.ml[r.team]; else if(r.kind==='spr') src=e.main.spread[r.team]; else if(r.kind==='tt') src=e.tt[r.team][r.side];
                  else src=(e.props||[]).find(p=>p.side===r.side&&p.stat===r.stat&&p.books.fanduel&&+p.books.fanduel.line===r.line&&odKey(p.name)===odKey(r.pl.name));
                  const fd=src&&src.books&&src.books.fanduel; if(!fd||+fd.odds!==r.price||(r.kind!=='ml'&&+fd.line!==r.line)||fd.link!==r.link) bad.push(r.label);
                  if(r.kind==='prop'){ if(L.lf.key(id)==='nhl'&&r.side==='under') info.nhlUnder++;
                    if(r.side==='over'&&(L.lf.newTeam(r.pl)||L.rk.ret(r.pl)||L.rk.rep(r.pl))) info.overNo++;
                    const c=(st.cur[r.pid]||{})[r.stat]||0; if(c>=r.T) info.passed++; }
                  const l=L.lf.leg(r.tok); if(!l||l.price!==r.price||!l.links||l.links.fanduel!==r.link) bad.push('leg '+r.label); }); });
              return {bad:bad.slice(0,5),info:info}; }""", gids)
            check("every row is FanDuel's in-play line and price, and its slip leg has FanDuel's link", chk["info"]["rows"] > 0 and not chk["bad"], chk)
            check("hockey: no player unders", chk["info"]["nhlUnder"] == 0, chk["info"])
            check("no over for a player new to his team / back from injury / filled in", chk["info"]["overNo"] == 0, chk["info"])
            check("a line the player is already past is not offered", chk["info"]["passed"] == 0, chk["info"])
            mv = pg.evaluate("""ids=>{ const L=window.__LS, id=ids[0], g=L.lf.game(id), r0=L.lf.rows(g,L.lf.state(id)).find(r=>r.kind==='tot'&&r.side==='over'); if(!r0) return null;
              L.lf.feedIn(id,{t:Date.now()+1000,st:{s:'in',per:4,clk:'2:00',det:'2:00 - 4th'},hs:Math.round(r0.line*0.6),as:Math.round(r0.line*0.6),plays:[],p:{}});
              const r1=L.lf.rows(g,L.lf.state(id)).find(r=>r.kind==='tot'&&r.side==='over'); return [r0.p,r1&&r1.p]; }""", gids)
            check("the game total's chance follows the score (way past the line late = near certain over)", mv is None or (mv[1] is not None and mv[1] > 0.9), mv)
            gone = pg.evaluate("ids=>{ const l=window.__LS.lf.leg('fl:'+ids[0]+':p:nobody:pts:ge:30'); return !!(l&&l.closed); }", gids)
            check("a leg FanDuel no longer lists is closed", gone)
            btn = pg.locator(f'[data-act="fs"][data-g="{gids[0]}"]')
            if btn.count():
                btn.first.click(); pg.wait_for_timeout(600)
                check("big screen: live overs & unders in the side panel", pg.locator("#fs-ou").count() == 1)
            check("no page errors", not errs, errs[:3])
            b.close()
    finally:
        srv.terminate()
    bad = [n for ok, n in res if not ok]; print(f"\n{len(res) - len(bad)}/{len(res)} passed"); return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main())
