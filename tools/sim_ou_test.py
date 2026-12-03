#!/usr/bin/env python3
"""Browser test for the 2026-12-03 additions (developer tool, needs `pip install playwright` + a Chromium).  usage: python tools/sim_ou_test.py [site_dir]
Checks on the real data/ files, at 400px:
- home tabs (Games / Picks / Parlays / Bot) switch without a re-render and every pane is built (tracked picks are still written down)
- every pregame card that has a projection has a Simulate button; the sheet opens, runs, shows win chances, players and one sample game, closes
- the simulator agrees with the card's own projection (average score within a point or so)
- every pregame card has an Overs & Unders section; rows are FanDuel legs at or above the bar, one per player per side
- back from injury (src/risk.js): a returner or a teammate who filled in has no over leg in any builder, and his under legs say why
- no page errors, no horizontal scroll"""
import os, sys, json, time, socket, subprocess
from playwright.sync_api import sync_playwright
SITE = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
res = []
def check(name, cond, extra=""):
    res.append((bool(cond), name)); print(("PASS " if cond else "FAIL ") + name + ((" - " + str(extra)[:220]) if extra else ""), flush=True)
def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p

def main():
    port = free_port(); srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", SITE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(); pg = b.new_page(viewport={"width": 400, "height": 900}); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else r.abort())
            pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_timeout(2500)
            # ---- home tabs
            panes = pg.evaluate("[...document.querySelectorAll('.hpane')].map(p=>[p.getAttribute('data-pane'),p.hidden,p.innerHTML.length])")
            check("home: four panes built (games, picks, parlays, bot), one shown", len(panes) == 4 and sum(1 for x in panes if not x[1]) == 1 and all(x[2] > 50 for x in panes), panes)
            for k in ("picks", "parlays", "bot", "games"):
                pg.locator(f'.htab[data-k="{k}"]').click(); pg.wait_for_timeout(150)
                vis = pg.evaluate("[...document.querySelectorAll('.hpane')].filter(p=>!p.hidden).map(p=>p.getAttribute('data-pane'))")
                check(f"home tab '{k}' shows its pane only", vis == [k], vis)
            # ---- Simulate
            info = pg.evaluate("""()=>{ const L=window.__LS; const gs=window.__LSDATA.slate.games.filter(g=>document.getElementById('game-'+g.id));
              return gs.map(g=>({id:g.id,able:L.gs.able(g),btn:!!document.querySelector('#game-'+g.id+' [data-act=gs-open]'),pre:!document.querySelector('#game-'+g.id+' .llive'),ou:!!document.querySelector('#game-'+g.id+' .ousec')})); }""")
            check("every card with a projection has a Simulate button next to the game", info and all(x["btn"] == x["able"] for x in info), [x for x in info if x["btn"] != x["able"]][:3])
            check("every pregame card has an Overs & Unders section", all(x["ou"] for x in info if x["pre"]), [x["id"] for x in info if x["pre"] and not x["ou"]][:5])
            gid = next(x["id"] for x in info if x["btn"] and x["pre"])
            pg.locator(f'#game-{gid} [data-act="gs-open"]').click(); pg.wait_for_timeout(900)
            sheet = pg.inner_text("#gsheet")
            check("Simulate: the sheet opens with win chances and the simulation count", "simulations" in sheet and "%" in sheet, sheet[:160].replace("\n", " | "))
            pg.locator('[data-act="gs-tab"][data-k="pl"]').click(); pg.wait_for_timeout(200)
            check("Simulate: Players tab lists players", pg.locator("#gsheet .gsrow").count() > 2)
            pg.locator('[data-act="gs-tab"][data-k="one"]').click(); pg.locator('#gsheet [data-act="gs-one"]').first.click(); pg.wait_for_timeout(200)
            check("Simulate: one sample game has a final score", pg.locator("#gsheet .gsfinal").count() == 1)
            pg.locator('#gsheet .gsx').click(); pg.wait_for_timeout(200)
            check("Simulate: the sheet closes", pg.evaluate("document.getElementById('gsheet').hidden"))
            agree = pg.evaluate("""()=>{ const L=window.__LS, out=[]; window.__LSDATA.slate.games.filter(g=>L.gs.able(g)&&(g.players||[]).length).forEach(g=>{ const r=L.gs.run(g,3000), c=g.crossroads;
                out.push([g.id,Math.abs(r.avgH-c.projHome),Math.abs(r.avgA-c.projAway),c.projHome]); }); return out; }""")
            bad = [a for a in agree if max(a[1], a[2]) > max(1.2, 0.04 * a[3])]
            check("Simulate: average scores match the card's projection", agree and not bad, bad[:3])
            # ---- Overs & Unders rows
            ou = pg.evaluate("""()=>{ const L=window.__LS, bad=[]; let n=0; window.__LSDATA.slate.games.forEach(g=>{ if(!document.querySelector('#game-'+g.id+' .ousec')) return; const r=L.ou.legs(g);
                const chk=(arr,lo)=>{ const seen={}; arr.forEach(l=>{ n++; if(l.book!=='fanduel'||l.p<lo||l.price<-450) bad.push(l.label); if(l.pid){ if(seen[l.pid]) bad.push('dup '+l.label); seen[l.pid]=1; } }); };
                chk(r.overs,0.68); chk(r.unders,0.58); }); return {n:n,bad:bad.slice(0,5)}; }""")
            check("Overs & Unders: FanDuel legs at or above the bar, one per player per side", ou["n"] > 0 and not ou["bad"], ou)
            # ---- back from injury
            rk = pg.evaluate("""()=>{ const L=window.__LS, out={ret:0,rep:0,overs:[],unders:0,why:0}; window.__LSDATA.slate.games.forEach(g=>{ const r=L.rk.scan(g); const ids=Object.keys(r.ret).filter(k=>!r.ret[k].small).concat(Object.keys(r.rep));
                out.ret+=Object.keys(r.ret).length; out.rep+=Object.keys(r.rep).length;
                L.hp.legs(g).forEach(l=>{ if(!l.pid||ids.indexOf(l.pid)<0) return; if(l.spec&&l.spec.dir==='ge') out.overs.push(l.label); if(l.spec&&l.spec.dir==='lt'){ out.unders++; if(/back|Back/.test(l.why||'')) out.why++; } }); }); out.overs=out.overs.slice(0,5); return out; }""")
            check("back from injury: returners / fill-ins found on the board", rk["ret"] + rk["rep"] > 0, rk)
            check("back from injury: none of them has an over leg in the builders", not rk["overs"], rk["overs"])
            check("back from injury: their under legs carry the reason", rk["unders"] == 0 or rk["why"] > 0, rk)
            check("no horizontal scroll at 400px", pg.evaluate("document.documentElement.scrollWidth") <= 400, pg.evaluate("document.documentElement.scrollWidth"))
            check("no page errors", not errs, errs[:3])
            b.close()
    finally:
        srv.terminate()
    bad = [n for ok, n in res if not ok]; print(f"\n{len(res) - len(bad)}/{len(res)} passed"); return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main())
