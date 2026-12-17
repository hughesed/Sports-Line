#!/usr/bin/env python3
"""Overs & Unders record: writes down the Overs & Unders picks each game card shows (src/ou.js), so past days can show how they did.

The picks are built in the page (FanDuel lines + the model + every rule in hpLegs), so this opens the real page in headless Chrome on the
current data/ files and reads, for every game that has not started, exactly what its card shows: the top 2 overs, the top 2 unders and the
game-total lean. A game's entry is replaced on every run until it starts, so the record holds the last picks the page showed before the
game (the same idea as FanDuel's closing price). engine/oulog.py grades them from data/finals.json and puts the results in learn.json.

usage:  python tools/ou_snap.py                 (refresh workflow step, after refresh.py; never fails the run)
        snap(site_dir, at=None) is also used by tools/ou_backfill.py with the page's clock set to a past moment."""
import os, sys, json, time, socket, subprocess, datetime, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "engine"))
import oulog

HORIZON_H = 14          # games starting within this many hours are written down (and rewritten on every run until they start)

JS = r"""(h)=>{ const L=window.__LS, D=window.__LSDATA; if(!L||!L.ou||!D||!D.slate) return null;
  const now=Date.now(), out=[];
  const pick=(g,l,d)=>({tok:l.tok,lab:l.label,d:d,k:l.spec.k,spec:l.spec,o:l.price,p:Math.round(l.p*1000)/1000,pf:l.pFair!=null?Math.round(l.pFair*1000)/1000:null,
     why:(function(){ try{ return L.ou.why(g,l)||''; }catch(e){ return ''; } })(),rk:l.rk||null,link:l.link||null});
  (D.slate.games||[]).forEach(g=>{ const t=Date.parse(g.iso||''); if(!isFinite(t)||t-120000<=now||t>now+h*3600e3) return;
    let r=null; try{ r=L.ou.legs(g); }catch(e){ return; } if(!r) return;
    const legs=r.overs.map(l=>pick(g,l,'o')).concat(r.unders.map(l=>pick(g,l,'u')));
    let tl=null; const cr=g.crossroads||{};
    if(r.tot.length===2&&cr.projTotal!=null){ const o=r.tot.find(l=>l.spec.dir==='over'), u=r.tot.find(l=>l.spec.dir==='under'); const b=o.p>=u.p?o:u;
      if(b.p>=0.55){ tl=pick(g,b,b===o?'o':'u'); tl.proj=Math.round(cr.projTotal*10)/10; } }
    if(!legs.length&&!tl) return;
    out.push({id:String(g.id),key:g.key||g.lg,lg:g.lg,start:g.iso,game:g.teams.away.abbr+' @ '+g.teams.home.abbr,legs:legs,tl:tl});
  });
  return out; }"""


def _port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def _launch(p):
    """Chrome that is already on the machine (GitHub's runners have Google Chrome), else Playwright's own Chromium"""
    tries = [dict(channel="chrome"), dict()]
    for path in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.exists(path): tries.insert(1, dict(executable_path=path))
    err = None
    for kw in tries:
        try: return p.chromium.launch(args=["--no-sandbox"], **kw)
        except Exception as ex: err = ex
    raise err


def snap(site, at=None, horizon_h=HORIZON_H, browser=None, wait_ms=20000):
    """site: folder with index.html and data/. at: datetime (UTC) to set the page's clock to (None = real time). -> list of game entries"""
    from playwright.sync_api import sync_playwright
    port = _port()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "-d", site, "--bind", "127.0.0.1"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try: socket.create_connection(("127.0.0.1", port), 0.2).close(); break
            except Exception: time.sleep(0.1)
        def run(b):
            ctx = b.new_context(viewport={"width": 400, "height": 900}, service_workers="block")
            pg = ctx.new_page()
            if at is not None: pg.clock.install(time=at)
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else r.abort())
            pg.goto(f"http://127.0.0.1:{port}/index.html")
            pg.wait_for_function("()=>window.__LS&&window.__LS.ou&&window.__LSDATA&&window.__LSDATA.slate", timeout=wait_ms)
            if at is not None: pg.clock.run_for(1500)
            else: pg.wait_for_timeout(1500)
            res = pg.evaluate(JS, horizon_h)
            ctx.close()
            return res or []
        if browser is not None: return run(browser)
        with sync_playwright() as p:
            b = _launch(p)
            try: return run(b)
            finally: b.close()
    finally:
        srv.terminate()


def main():
    now = datetime.datetime.now(datetime.timezone.utc)
    path = os.path.join(ROOT, "store", "oulog.json")
    t0 = time.time()
    try:
        ents = snap(ROOT)
    except Exception as ex:
        print(f"ou_snap: could not read the page ({type(ex).__name__}: {str(ex)[:200]})"); return 0
    S = oulog.load(path)
    n = oulog.merge(S, ents, now)
    oulog.save(path, S, now)
    print(f"ou_snap: {len(ents)} upcoming games with Overs & Unders picks, {n} written ({sum(len(e['legs']) for e in ents)} picks), {time.time() - t0:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
