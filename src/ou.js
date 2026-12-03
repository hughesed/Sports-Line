/* ================= Overs & Unders: the highest-chance FanDuel overs and unders of every game, each with the reason =================
   Built from hpLegs (home_picks.js), so every row is a bet FanDuel lists at FanDuel's line and price, with every rule the builders follow: the prop
   bot's calibration, the new-team rule (unders only), NHL player props overs only (points, shots, saves, assists), questionable players left out,
   and the back-from-injury layer (risk.js): a returner or a teammate who filled in for him has no overs here, and his unders carry the reason.
   "High chance" = overs 68%+, unders 58%+ (an under at the main line rarely goes past 70%), at a price that still pays (-450 or better), and never a
   silly rung ("1+ rebounds" for a player who averages 9). The game total row shows the model's number against FanDuel's line either way.
   Tap a row to put it in the slip. Practice only. */
const OU={pOver:0.68,pUnder:0.58,minPrice:-450,n:2,nMore:5,open:{}};
const ouStatLab=k=>(typeof BOT_ST!=='undefined'&&BOT_ST[k])||k;
const ouIsOver=l=>!!(l.spec&&(l.spec.dir==='ge'||l.spec.dir==='over'));
const ouIsUnder=l=>!!(l.spec&&(l.spec.dir==='lt'||l.spec.dir==='under'));
function ouGameTxt(g){ return g.teams.away.abbr+' @ '+g.teams.home.abbr; }
/* recent scoring of a team (its last 10 results on the card): average points for + against */
function ouTeamPace(t){ const r=(t&&t.recent||[]).filter(x=>x&&x.pf!=null&&x.pa!=null&&!x.post); if(r.length<3) return null; return {n:r.length,tot:r.reduce((s,x)=>s+(+x.pf)+(+x.pa),0)/r.length,pf:r.reduce((s,x)=>s+(+x.pf),0)/r.length}; }
/* why a leg is a good over / under: 2-3 short facts, most telling first */
function ouWhy(g,l){
  const out=[]; const sp=l.spec||{};
  if(sp.k==='prop'){
    const pl=findPlayer(g,l.pid||sp.pid), st=pl&&(pl.stats||[]).find(s=>s.key===sp.stat); if(!pl||!st) return l.why||'';
    const under=sp.dir==='lt', T=+sp.T, lab=ouStatLab(st.key);
    const rp=typeof rkRep==='function'?rkRep(pl):null, rt=typeof rkRet==='function'?rkRet(pl):null;
    if(rp&&under){ out.push(rkRepTxt(rp,rp.stats[st.key]?st.key:null)); }
    if(rt&&under) out.push('back from injury ('+rt.why+'): minutes often limited');
    const rec=l.rec; if(rec&&rec.n>=5) out.push((under?'under '+(T-0.5)+' in ':'hit '+T+'+ in ')+rec.h+' of his last '+rec.n);
    if(st.proj!=null){ const pj=+st.proj; const gap=under?(T-0.5)-pj:pj-(T-0.5); if(gap>0) out.push('projects '+n1(pj)+' '+lab+' vs the '+(T-0.5)+' line'); }
    if(!under&&st.safeAdj!=null&&+st.safeAdj>=T) out.push('has reached '+st.safeAdj+'+ in every recent game');
    if(!under&&st.boost>0&&pl.boostNotes&&pl.boostNotes.length) out.push('more usage: '+pl.boostNotes.slice(0,2).join(', '));
    if(st.matchupNote&&Math.abs(+st.matchup||0)>=0.04&&((st.matchup>0)!==under)) out.push(String(st.matchupNote).replace(/^[^:]*?rating \d+ vs /i,'vs '));
    if(st.hot==='hot'&&!under) out.push('hot: '+st.hotNote); else if(st.hot==='cold'&&under) out.push('cold: '+st.hotNote);
    if(under&&typeof botUnder==='function'&&botUnder(pl)) out.push('new to his team: unders only');
    if(l.bot) out.push(String(l.bot).replace(/^Bot: /,'bot: '));
  } else if(sp.k==='tot'||sp.k==='tt'){
    const cr=g.crossroads||{}, over=sp.dir==='over', ln=+sp.line;
    if(sp.k==='tot'&&cr.projTotal!=null) out.push('model total '+n1(cr.projTotal)+' vs '+ln);
    if(sp.k==='tt'&&cr.projTotal!=null&&cr.projMargin!=null){ const pj=(cr.projTotal+(sp.side==='home'?1:-1)*cr.projMargin)/2; out.push('model '+n1(pj)+' for '+g.teams[sp.side].abbr+' vs '+ln); }
    const a=ouTeamPace(g.teams.away), h=ouTeamPace(g.teams.home);
    if(sp.k==='tot'&&a&&h) out.push('last 10: '+g.teams.away.abbr+' games avg '+n1(a.tot)+', '+g.teams.home.abbr+' '+n1(h.tot));
    const ii=['away','home'].map(s=>{ const t=g.teams[s], im=t.injImpact; return im&&Math.abs(im.off)>=1?t.abbr+' missing '+n1(im.off)+' pts of offense':''; }).filter(Boolean);
    if(ii.length&&!over) out.push(ii.join(', '));
    if(l.pFair!=null) out.push('FanDuel no-vig '+Math.round(l.pFair*100)+'%');
  }
  return out.filter(Boolean).slice(0,OU.why||3).join(' · ');
}
/* the candidates of one game, best first */
function ouLegs(g,n){
  n=n||OU.n;
  let ls=[]; try{ ls=hpLegs(g)||[]; }catch(e){ ls=[]; } const key=keyOf(g);
  const ok=l=>{ if(!l||!l.spec||l.price==null||!isFinite(l.price)) return false; const k=l.spec.k; if(!(k==='prop'||k==='tot'||k==='tt')) return false;
    if(l.price<OU.minPrice) return false;                                           // pays too little to be worth a row
    if(k==='prop'&&ouIsOver(l)){ const pl=findPlayer(g,l.pid||l.spec.pid), st=pl&&(pl.stats||[]).find(s=>s.key===l.spec.stat);
      const mu=st&&st.proj!=null?+st.proj:(st&&st.avg!=null?+st.avg:null); if(mu!=null&&+l.spec.T<0.45*mu) return false;
      if(typeof GOLD_YDS!=='undefined'&&GOLD_YDS[l.spec.stat]&&+l.spec.T<10) return false; }
    return true; };
  const c=ls.filter(ok);
  const rank=(a,b)=>b.p-a.p||b.price-a.price;
  const pick=(arr,n)=>{ const out=[], ply={}, grp={}; for(const l of arr.sort(rank)){ if(out.length>=n) break; if(l.pid&&ply[l.pid]) continue; if(grp[l.group]) continue; out.push(l); if(l.pid) ply[l.pid]=1; grp[l.group]=1; } return out; };
  const overs=pick(c.filter(l=>ouIsOver(l)&&l.p>=OU.pOver),n), unders=pick(c.filter(l=>ouIsUnder(l)&&l.p>=OU.pUnder),n);
  const more=pick(c.filter(l=>ouIsOver(l)&&l.p>=OU.pOver),n+1).length>n||pick(c.filter(l=>ouIsUnder(l)&&l.p>=OU.pUnder),n+1).length>n;
  const nearO=overs.length?null:pick(c.filter(ouIsOver),1)[0]||null, nearU=unders.length?null:pick(c.filter(ouIsUnder),1)[0]||null;
  const tot=['over','under'].map(d=>ls.find(l=>l.spec&&l.spec.k==='tot'&&l.spec.dir===d&&l.tok.indexOf(':atot:')<0)).filter(Boolean);
  return {overs:overs,unders:unders,nearO:nearO,nearU:nearU,tot:tot,nhl:key==='nhl',more:more};
}
function ouRow(g,l,dir){
  const on=inSlip(l.tok), why=ouWhy(g,l), flag=l.rk==='rep'?'<span class="ouflag">filled in</span>':l.rk==='ret'?'<span class="ouflag">back from injury</span>':'';
  return '<button class="ourow '+dir+(on?' on':'')+'" data-act="leg" data-tok="'+esc(l.tok)+'" aria-pressed="'+on+'"><span class="oul"><span class="oun">'+esc(l.label)+flag+'</span>'+(why?'<span class="ouw">'+esc(why)+'</span>':'')+'</span><span class="oup"><b>'+Math.round(l.p*100)+'%</b><span class="mono">'+fo(l.price)+'</span></span></button>';
}
/* the section on a game card */
/* no FanDuel lines for this game yet: say so, and show where the model has the total against the posted line (marked as not FanDuel) */
function ouWait(g){
  const L=g.lines||{}, cr=g.crossroads||{}, key=keyOf(g); let t='';
  if(L.total!=null&&cr.projTotal!=null&&typeof TOTS!=='undefined'&&TOTS[key]){ const po=logistic((cr.projTotal-(+L.total))/TOTS[key]), ov=po>=0.5, p=ov?po:1-po;
    t='<div class="small"><b>Game total '+esc(String(L.total))+'</b> <span class="muted">('+esc((L.src&&L.src.tot)||'DraftKings')+'): model '+n1(cr.projTotal)+' · '+(p>=0.55?'leans '+(ov?'over':'under')+' '+Math.round(p*100)+'%':'no strong lean')+'</span></div>'; }
  return '<div class="sec ousec"><h3>Overs &amp; Unders <span class="hint">waiting for FanDuel</span></h3><div class="small muted">FanDuel has not posted this game\'s props yet. The highest-chance overs and unders show here, with the reasons, as soon as it does.</div>'+t+'</div>';
}
function ouHtml(g){
  if(!g||(typeof preOK==='function'&&!preOK(g))) return '';
  if((typeof hpOdds==='function'&&!hpOdds())||(typeof bkEvent==='function'&&!bkEvent(g))) return ouWait(g);
  const big=!!OU.open[g.id], r=ouLegs(g,big?OU.nMore:OU.n); if(!r.overs.length&&!r.unders.length&&!r.tot.length&&!r.nearO&&!r.nearU) return ouWait(g);
  const col=(dir,arr,near,empty)=>'<div class="oucol '+dir+'"><div class="ouh">'+(dir==='ov'?'▲ Overs':'▼ Unders')+'</div>'+
    (arr.length?arr.map(l=>ouRow(g,l,dir)).join(''):'<div class="small muted ouempty">'+empty+(near?' Closest: '+esc(near.label)+' '+Math.round(near.p*100)+'%.':'')+'</div>')+'</div>';
  const cr=g.crossroads||{}; let tl='';
  if(r.tot.length===2&&cr.projTotal!=null){ const o=r.tot.find(l=>l.spec.dir==='over'), u=r.tot.find(l=>l.spec.dir==='under'); const best=o.p>=u.p?o:u, lean=best.p>=0.55;
    tl='<div class="outot"><span><b>Game total '+esc(String(best.spec.line))+'</b> <span class="muted small">model '+n1(cr.projTotal)+' · '+(lean?'leans '+(best===o?'over':'under'):'no strong lean')+'</span></span>'+
      '<span class="outb"><button class="odd sm'+(inSlip(o.tok)?' on':'')+'" data-act="leg" data-tok="'+esc(o.tok)+'"><span class="o1">O '+Math.round(o.p*100)+'%</span><span class="o2 mono">'+fo(o.price)+'</span></button><button class="odd sm'+(inSlip(u.tok)?' on':'')+'" data-act="leg" data-tok="'+esc(u.tok)+'"><span class="o1">U '+Math.round(u.p*100)+'%</span><span class="o2 mono">'+fo(u.price)+'</span></button></span></div>'; }
  const rk=typeof rkScan==='function'?rkScan(g):null, back=rk?Object.keys(rk.ret).map(k=>rk.ret[k]).filter(x=>!x.small):[], fill=rk?Object.keys(rk.rep).map(k=>rk.rep[k]):[];
  const inj=(back.length||fill.length)?'<div class="ouinj"><b>Back from injury</b> '+back.map(x=>esc(surname(x.name))+' <span class="muted">('+esc(x.why)+')</span>').join(' · ')+
    (fill.length?'<br><b>Filled in</b> '+fill.map(x=>esc(surname(x.name))+' <span class="muted">for '+esc(Object.keys(x.from).map(surname).join(', '))+'</span>').join(' · ')+' <span class="muted">→ unders only in the picks</span>':' <span class="muted">→ their overs are left out of the picks</span>')+'</div>':'';
  return '<div class="sec ousec"><h3>Overs &amp; Unders <span class="hint">'+(typeof fdMark==='function'?fdMark():'FanDuel')+' · tap to add</span></h3>'+
    '<div class="ougrid">'+col('ov',r.overs,r.nearO,'No over reaches '+Math.round(OU.pOver*100)+'% at a usable price.')+
    col('un',r.unders,r.nearU,r.nhl?'FanDuel offers no player unders in hockey.':'No under reaches '+Math.round(OU.pUnder*100)+'%.')+'</div>'+
    ((r.more||big)?'<button class="linkbtn oumore" data-act="ou-more" data-gid="'+esc(g.id)+'">'+(big?'Show fewer':'More overs &amp; unders ›')+'</button>':'')+tl+inj+'</div>';
}
/* the board's best overs and unders, all games (Picks tab) */
function ouBoardHtml(){
  if(typeof hpOdds==='function'&&!hpOdds()) return '';
  const all={ov:[],un:[]}; boardGames().filter(g=>(S.league==='all'||keyOf(g)===S.league)&&preOK(g)&&(typeof hpInWin!=='function'||hpInWin(g))).forEach(g=>{ const r=ouLegs(g); r.overs.forEach(l=>all.ov.push([g,l])); r.unders.forEach(l=>all.un.push([g,l])); });
  const top=a=>{ const per={}, out=[]; a.sort((x,y)=>y[1].p-x[1].p||y[1].price-x[1].price).forEach(x=>{ if(out.length>=6) return; const k=x[0].id; if((per[k]||0)>=2) return; per[k]=(per[k]||0)+1; out.push(x); }); return out; };      // at most 2 per game
  const col=(dir,a)=>'<div class="oucol '+dir+'"><div class="ouh">'+(dir==='ov'?'▲ Best overs':'▼ Best unders')+'</div>'+(a.length?a.map(x=>ouRow(x[0],x[1],dir).replace('<span class="oul">','<span class="oul"><span class="oug">'+esc(ouGameTxt(x[0]))+' · '+esc(x[0].startDate||'')+'</span>')).join(''):'<div class="small muted ouempty">Nothing clears the bar right now.</div>')+'</div>';
  if(!all.ov.length&&!all.un.length) return '';
  return '<section class="game hpsec"><div class="sec">'+hpFold('ouall','Best overs & unders','every game on the board · FanDuel',
    '<div class="ougrid">'+col('ov',top(all.ov))+col('un',top(all.un))+'</div><div class="small muted">Overs '+Math.round(OU.pOver*100)+'%+ and unders '+Math.round(OU.pUnder*100)+'%+ at FanDuel\'s line and price, one per player. Players back from injury and the teammates who filled in for them show unders only.</div>',true)+'</div></section>';
}
document.addEventListener('click',function(e){ const t=e.target.closest&&e.target.closest('[data-act="ou-more"]'); if(!t) return; e.preventDefault(); e.stopPropagation();
  const gid=t.getAttribute('data-gid'); OU.open[gid]=!OU.open[gid]; const y=window.scrollY; renderGame(gid); window.scrollTo(0,y); },true);
try{ if(window.__LS) window.__LS.ou={legs:ouLegs,html:ouHtml,why:ouWhy,board:ouBoardHtml}; }catch(e){}
