/* ================= Live overs & unders: FanDuel's in-play lines, judged on how the game is going =================
   On the Live tab (the broadcast card and the full-screen big screen) and on the home board's live cards. Every row is a line FanDuel has posted
   IN PLAY for this game (the bot's live pull: data/odds.json events marked live, FanDuel only), at FanDuel's line and price, with FanDuel's own
   add-to-betslip link. Nothing is estimated: a line FanDuel has not posted is not shown.
   The chance next to it is the live model's, from the score, the clock and every player's numbers so far (ESPN feed, every 30-60 s):
   - game total: the pace-adjusted projected total (teamProbs) against the line;
   - team totals: each team's share of that projection;
   - player props: what he has now + what he should add in the time left (propProb: his projection, blended with his pace tonight, the game flow,
     and his record at that number), so "Over 24.5 points" means 25 or more at the end.
   The reason says why: what he has, what he needs, what he is on pace for, the time left.
   Rules kept from the pregame picks: hockey player props are overs only (points, shots, saves, assists); a player new to his team, back from
   injury, or who filled in for a returning teammate shows unders only.
   FanDuel moves live lines every few seconds; the bot pulls them about every 10 minutes, so each row says how old the line is, and the page picks
   up a newer pull by itself (no reload). FanDuel shows its current price when you open the link. Lines older than 20 minutes are not shown.
   Tap a row to add it to the practice slip at FanDuel's price; it settles on the final like any other leg. Practice only. */
const LF={minP:0.60,maxP:0.97,minPrice:-500,n:3,nMore:6,maxAge:20,staleAge:12,more:{},seen:''};
const lfFd=x=>{ const b=x&&x.books&&x.books.fanduel; return b&&b.odds!=null&&isFinite(+b.odds)?b:null; };
const lfImp=o=>o==null?null:(o<0?(-o)/(-o+100):100/(o+100));
function lfFair(a,b){ const x=lfImp(a), y=lfImp(b); if(x==null) return null; if(y==null) return x/1.045; return x/(x+y); }
function lfEvent(g){ let e=null; try{ e=bkEvent(g); }catch(_){} return e&&e.live&&!e.final?e:null; }
function lfAge(e){ const O=(window.__LSDATA&&window.__LSDATA.odds)||{}; const t=Date.parse((e&&e.asOf)||O.liveAt||''); return isFinite(t)?Math.max(0,(Date.now()-t)/60000):null; }
function lfClock(g){ try{ return pbLabel(g,FEED[g.id]); }catch(_){ return ''; } }
const lfLab=k=>(typeof BOT_ST!=='undefined'&&BOT_ST[k])||k;
const lfLeftTxt=st=>Math.round(Math.max(0,1-st.f)*100)+'% of the game left';
/* a player who may only be played under (pregame rules carried into the live board) */
function lfNoOver(g,pl,stat){
  if(keyOf(g)==='nhl'&&!/^(pts|sog|saves|ast)$/.test(stat)) return 'not offered';
  if(typeof botUnder==='function'&&botUnder(pl)) return 'new to his team';
  if(typeof rkRet==='function'&&rkRet(pl)) return 'back from injury';
  if(typeof rkRep==='function'&&rkRep(pl)) return 'filled in for a returning teammate';
  return '';
}
/* each team's live projection: the pace-adjusted total split the way the model splits what is left */
function lfTeamProj(g,st,M){ const remH=Math.max(0,M.projHome-st.home), remA=Math.max(0,M.projAway-st.away), remT=Math.max(0,M.projTotal-st.home-st.away), s=remH+remA;
  return {home:st.home+(s>0?remT*remH/s:remT/2),away:st.away+(s>0?remT*remA/s:remT/2)}; }
/* every FanDuel in-play over / under of a game, with the live model's chance: [{tok,kind,side,label,line,price,link,p,fair,why,pid,stat,...}] */
function lfRows(g,st){
  const e=lfEvent(g); if(!e||!st||!st.started||st.final) return [];
  const out=[], key=keyOf(g), M=teamProbs(g,st,true), r=Math.max(0,1-st.f), clk=lfClock(g), A=g.teams.away, H=g.teams.home;
  /* game total */
  const T0=e.main&&e.main.total, o=lfFd(T0&&T0.over), u=lfFd(T0&&T0.under);
  [['over',o,u],['under',u,o]].forEach(([d,b,x])=>{ if(!b||b.line==null) return; const ln=+b.line, po=M.over(ln), p=d==='over'?po:1-po;
    out.push({tok:'fl:'+g.id+':tot:'+d+':'+ln,kind:'tot',side:d,label:(d==='over'?'Over ':'Under ')+ln+' total points'.replace('points',key==='nhl'||key==='soccer'?'goals':key==='mlb'?'runs':'points'),line:ln,price:+b.odds,link:b.link,p:p,fair:lfFair(b.odds,x&&x.odds),
      why:A.abbr+' '+st.away+', '+H.abbr+' '+st.home+(clk?' ('+clk+')':'')+' · on pace for '+n1(M.projTotal)+' vs '+ln}); });
  /* moneyline and spread at FanDuel's in-play numbers */
  if(e.main&&key!=='soccer') ['away','home'].forEach(side=>{ const t=g.teams[side], ml=e.main.ml||{}, sp=e.main.spread||{}, oth=side==='home'?'away':'home', b=lfFd(ml[side]), s2=lfFd(sp[side]);
    if(b) out.push({tok:'fl:'+g.id+':ml:'+side,kind:'ml',side:side,team:side,label:t.abbr+' to win',price:+b.odds,link:b.link,p:side==='home'?M.win:1-M.win,fair:lfFair(b.odds,(lfFd(ml[oth])||{}).odds),why:''});
    if(s2&&s2.line!=null){ const ln=+s2.line; out.push({tok:'fl:'+g.id+':spr:'+side+':'+ln,kind:'spr',side:side,team:side,label:t.abbr+' '+sg(ln),line:ln,price:+s2.odds,link:s2.link,p:side==='home'?M.cover(ln):1-M.cover(-ln),fair:lfFair(s2.odds,(lfFd(sp[oth])||{}).odds),why:''}); } });
  /* team totals */
  const TP=lfTeamProj(g,st,M), sdT=Math.max(0.3,(TEAM_SD[key]||10)*Math.sqrt(r));
  ['home','away'].forEach(side=>{ const tt=e.tt&&e.tt[side]; if(!tt) return; const t=g.teams[side], cur=side==='home'?st.home:st.away, pj=TP[side];
    const ov=lfFd(tt.over), un=lfFd(tt.under);
    [['over',ov,un],['under',un,ov]].forEach(([d,b,x])=>{ if(!b||b.line==null) return; const ln=+b.line; if(cur>ln) return;          // already over: settled at FanDuel
      const po=GM[key]?glBuild(g).R.game.team(side,ln):r<=0?(cur>ln?1:0):1-phi((ln-pj)/sdT), p=d==='over'?po:1-po;
      out.push({tok:'fl:'+g.id+':tt:'+side+':'+d+':'+ln,kind:'tt',side:d,team:side,label:t.abbr+' '+(d==='over'?'over ':'under ')+ln,line:ln,price:+b.odds,link:b.link,p:p,fair:lfFair(b.odds,x&&x.odds),
        why:t.abbr+' has '+cur+(clk?' ('+clk+')':'')+' · on pace for '+n1(pj)}); }); });
  /* player props */
  if(LIVE_PROPS&&(g.players||[]).length){
    const byName={}; g.players.forEach(pl=>{ byName[odKey(pl.name)]=pl; });
    const opp={}; (e.props||[]).forEach(p=>{ const b=lfFd(p); if(b&&p.type==='ou') opp[odKey(p.name)+'|'+p.stat+'|'+p.side+'|'+b.line]=b; });
    (e.props||[]).forEach(p=>{
      if(p.type!=='ou'||(p.side!=='over'&&p.side!=='under')) return; const b=lfFd(p); if(!b||b.line==null) return;
      const pl=byName[odKey(p.name)]; if(!pl) return; const s=(pl.stats||[]).find(x=>x.key===p.stat); if(!s) return;
      const a=st.act[pl.id]; if(a==='dnp'||a==='out'||st.gone[pl.id]) return;
      const ln=+b.line, T=Math.floor(ln)+1, c=+((st.cur[pl.id]||{})[s.key]||0); if(c>=T) return;           // already over: FanDuel has settled it
      const pge=propProb(g,st,pl,s,T,true); if(pge==null) return;
      const over=p.side==='over'; if(key==='nhl'&&!over) return;                                        // Eddie's book: no hockey player unders
      if(over&&lfNoOver(g,pl,s.key)) return;
      const mu=propMu(g,st,pl,s,true), x=opp[odKey(p.name)+'|'+p.stat+'|'+(over?'under':'over')+'|'+b.line], lab=lfLab(s.key);
      const why='has '+c+' '+lab+(clk?' ('+clk+')':'')+' · needs '+(T-c)+(over?' more':' or more to beat it')+' · on pace for '+n1(c+mu)+(over?'':', '+lfLeftTxt(st));
      out.push({tok:'fl:'+g.id+':p:'+pl.id+':'+s.key+':'+(over?'ge':'lt')+':'+T,kind:'prop',side:over?'over':'under',label:surname(pl.name)+' '+(over?'Over ':'Under ')+ln+' '+lab,line:ln,T:T,price:+b.odds,link:b.link,
        p:over?pge:1-pge,fair:lfFair(b.odds,x&&x.odds),why:why,pid:pl.id,stat:s.key,pl:pl,
        note:!over&&lfNoOver(g,pl,s.key)?lfNoOver(g,pl,s.key)+': unders only':''});
    });
  }
  return out;
}
/* the leg for the slip (token fl:...): FanDuel's price, the live model's chance, FanDuel's link */
function lfLeg(tok){
  const q=tok.split(':'), g=G[q[1]]; if(!g) return null; const st=stateOf(g);
  const row=lfRows(g,st).find(x=>x.tok===tok);
  const base={id:tok,gid:g.id,live:true,src:'live',bk:'FD',avail:1};
  if(!row){ /* FanDuel no longer lists it (line moved or market closed): keep it readable, closed */
    const prev=(S.slip||[]).find(l=>l.id===tok); return Object.assign({},prev||{label:'FanDuel live line (no longer listed)',price:-110,p:0.5,group:'FL:'+tok,spec:null},base,{closed:true}); }
  let spec, group;
  if(row.kind==='tot'){ spec={k:'tot',dir:row.side,line:row.line}; group='FL:'+g.id+':tot'; }
  else if(row.kind==='ml'){ spec={k:'ml',side:row.team}; group='FL:'+g.id+':ml'; }
  else if(row.kind==='spr'){ spec={k:'spr',side:row.team,line:row.line}; group='FL:'+g.id+':spr'; }
  else if(row.kind==='tt'){ spec={k:'tt',side:row.team,dir:row.side,line:row.line}; group='FL:'+g.id+':tt:'+row.team; }
  else { spec={k:'prop',pid:row.pid,stat:row.stat,T:row.T,dir:row.side==='over'?'ge':'lt'}; group='FL:'+g.id+':'+row.pid+':'+row.stat; }
  return Object.assign(base,{label:row.label+' (live)',price:row.price,p:clamp(row.p,0.01,0.99),pb:row.fair,group:group,pid:row.pid,spec:spec,links:{fanduel:row.link},
    closed:st.final||!st.started||row.p>0.995||row.p<0.005});
}
/* best of each side, one per player */
function lfPick(rows,side,n){ const seen={}, out=[];
  rows.filter(x=>x.side===side&&x.kind!=='tot'&&x.p>=LF.minP&&x.p<=LF.maxP&&x.price>=LF.minPrice).sort((a,b)=>b.p-a.p||b.price-a.price)
    .forEach(x=>{ if(out.length>=n) return; const k=x.pid||(x.kind+(x.team||'')); if(seen[k]) return; seen[k]=1; out.push(x); }); return out; }
function lfRowHtml(x,dir){
  const on=inSlip(x.tok), edge=x.fair!=null&&!LF.stale?x.p-x.fair:null;            // no "beats FanDuel" tag on an old pull: the gap may just be the line moving
  const tag=edge!=null&&edge>=0.05?'<span class="lfedge">+'+Math.round(edge*100)+' vs FD</span>':'';
  return '<button class="ourow '+dir+(on?' on':'')+'" data-act="leg" data-tok="'+esc(x.tok)+'" aria-pressed="'+on+'"><span class="oul"><span class="oun">'+esc(x.label)+tag+(x.note?'<span class="ouflag">'+esc(x.note)+'</span>':'')+'</span><span class="ouw">'+esc(x.why)+(x.fair!=null?' · FanDuel '+Math.round(x.fair*100)+'%':'')+'</span></span><span class="oup"><b>'+Math.round(x.p*100)+'%</b><span class="mono">'+fo(x.price)+'</span></span></button>';
}
/* the section. compact=true: the home board's live card (2 a side, no team totals) */
function lfHtml(g,compact){
  if(GM[keyOf(g)]) return glHtml(g,compact);              // basketball, football: total trend, spread, halves, quarters, races (gamelines.js)
  const st=stateOf(g), f=FEED[g.id];
  const head='<h3>Live overs &amp; unders <span class="hint">'+(typeof fdMark==='function'?fdMark():'FanDuel')+' in-play · tap to add</span></h3>';
  if(!f||f.st.s==='pre'||!st.started) return compact?'':head+'<div class="small muted">FanDuel\'s in-play overs and unders show here once the game starts, with the chance each one hits from how the game is going.</div>';
  if(st.final||f.st.s==='post') return compact?'':head+'<div class="small muted">The game is over.</div>';
  const e=lfEvent(g); if(!e) return head+'<div class="small muted">FanDuel\'s in-play lines for this game are not in yet. They arrive with the bot\'s next live pull (about every 10 minutes).</div>';
  const age=lfAge(e); if(age!=null&&age>LF.maxAge) return head+'<div class="small muted">The last FanDuel in-play pull for this game is '+Math.round(age)+' minutes old, too old to show against the score now. The next pull replaces it by itself.</div>';
  LF.stale=age!=null&&age>LF.staleAge;
  const rows=lfRows(g,st), big=!compact&&!!LF.more[g.id], n=compact?2:big?LF.nMore:LF.n;
  const ov=lfPick(rows,'over',n), un=lfPick(rows,'under',n);
  const col=(dir,arr,empty)=>'<div class="oucol '+dir+'"><div class="ouh">'+(dir==='ov'?'▲ Overs':'▼ Unders')+'</div>'+(arr.length?arr.map(x=>lfRowHtml(x,dir)).join(''):'<div class="small muted ouempty">'+empty+'</div>')+'</div>';
  const key=keyOf(g), o=rows.find(x=>x.kind==='tot'&&x.side==='over'), u=rows.find(x=>x.kind==='tot'&&x.side==='under');
  const tl=(o||u)?'<div class="outot"><span><b>Game total '+esc(String((o||u).line))+'</b> <span class="muted small">'+esc((o||u).why)+'</span></span><span class="outb">'+[o,u].filter(Boolean).map(x=>'<button class="odd sm'+(inSlip(x.tok)?' on':'')+'" data-act="leg" data-tok="'+esc(x.tok)+'"><span class="o1">'+(x.side==='over'?'O ':'U ')+Math.round(x.p*100)+'%</span><span class="o2 mono">'+fo(x.price)+'</span></button>').join('')+'</span></div>':'';
  const lo=Math.round(LF.minP*100), stale=age!=null&&age>LF.staleAge;
  const meta='<div class="small lfmeta'+(stale?' llstale':'')+'">FanDuel in-play lines pulled '+esc(llAgeText(age))+(stale?' · they may have moved since; FanDuel shows its current price when you open the pick':' · chances update with every play')+'.</div>';
  const more=compact?'':((ov.length>=LF.n||un.length>=LF.n||big)?'<button class="linkbtn oumore" data-act="lf-more" data-gid="'+esc(g.id)+'">'+(big?'Show fewer':'More live overs &amp; unders ›')+'</button>':'');
  return head+'<div class="ougrid">'+col('ov',ov,'No FanDuel over is at '+lo+'%+ right now.')+col('un',un,'No FanDuel under is at '+lo+'%+ right now.')+'</div>'+more+tl+meta;
}
/* slip legs, grading (tt is graded by soccer.js for every sport) */
(function(){
  if(typeof legFor!=='function') return; const lf0=legFor;
  legFor=function(tok){ if(typeof tok==='string'&&tok.indexOf('fl:')===0) return lfLeg(tok); return lf0(tok); };
})();
document.addEventListener('click',function(e){ const t=e.target.closest&&e.target.closest('[data-act="lf-more"]'); if(!t) return; e.preventDefault(); e.stopPropagation();
  const gid=t.getAttribute('data-gid'); LF.more[gid]=!LF.more[gid]; ['lv-ou-'+gid,'fs-ou'].forEach(id=>{ const el=document.getElementById(id); if(el&&(id!=='fs-ou'||FSV.gid===gid)) el.innerHTML=lfHtml(G[gid]); }); },true);
/* ---------- newer live lines without a reload: while a game is live, check for a fresher bot run every minute and take its live events ---------- */
const LFP={busy:false,at:''};
function lfPoll(){
  if(LFP.busy||document.hidden||!window.__LSDATA||!window.__LSDATA.odds) return; if(!DATA.games.some(g=>typeof isLive==='function'&&isLive(g.id))) return;
  LFP.busy=true;
  fetch('data/meta.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(m=>{
    const O=window.__LSDATA.odds, stamp=m&&m.generatedAt; if(!stamp||stamp===LFP.at) return null;
    return fetch('data/odds.json?v='+encodeURIComponent(stamp),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(n=>{ LFP.at=stamp; if(!n||!Array.isArray(n.events)) return;
      if(n.liveAt&&O.liveAt&&Date.parse(n.liveAt)<=Date.parse(O.liveAt)) return;                 // nothing newer for the games in play
      const ids={}; O.events.forEach((e,i)=>{ ids[e.id]=i; }); let k=0;
      n.events.forEach(e=>{ if(!e.live&&!e.final) return; if(ids[e.id]!=null) O.events[ids[e.id]]=e; else O.events.push(e); k++; });
      if(n.liveAt) O.liveAt=n.liveAt;
      if(k){ if(S.view==='live') DATA.games.forEach(g=>{ const el=document.getElementById('lv-ou-'+g.id); if(el) el.innerHTML=lfHtml(g); if(typeof FSV!=='undefined'&&FSV.gid===g.id){ const f=document.getElementById('fs-ou'); if(f) f.innerHTML=lfHtml(g); } });
        try{ if(typeof llPaint==='function') llPaint(); }catch(_){} }
    });
  }).catch(()=>{}).then(()=>{ LFP.busy=false; });
}
try{ LFP.at=(window.__LSDATA&&window.__LSDATA.meta&&window.__LSDATA.meta.generatedAt)||''; }catch(e){}
setInterval(lfPoll,60e3);
document.addEventListener('visibilitychange',function(){ if(!document.hidden) setTimeout(lfPoll,1500); });
try{ if(window.__LS) window.__LS.lf={cfg:LF,ev:function(gid){ return G[gid]?lfEvent(G[gid]):null; },anyEv:function(gid){ try{ return bkEvent(G[gid]); }catch(e){ return null; } },game:function(gid){ return G[gid]; },key:function(gid){ return keyOf(G[gid]); },odKey:odKey,newTeam:function(pl){ return typeof botUnder==='function'&&!!botUnder(pl); },rows:lfRows,leg:lfLeg,html:lfHtml,poll:lfPoll,feedIn:function(gid,doc){ feedIn(gid,doc); },state:function(gid){ return stateOf(G[gid]); }}; }catch(e){}
