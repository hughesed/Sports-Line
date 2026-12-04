/* ================= Simulate: play a game thousands of times with tonight's rosters and injuries =================
   The Simulate button next to every game opens a sheet that plays the game 5,000 times on the phone (no server):
   - Team scores come from the card's projection (crossroads projHome / projAway), which already has the injury report in it (out and doubtful
     players cost their team points), rest and context, blended with FanDuel's lines the way the model learned. Basketball and football draw the
     margin and the total around that projection with the spread the model measured on past games; hockey, baseball and soccer draw goals / runs
     (baseball with extra spread for blowouts). Ties go to overtime / extra innings / a shootout, the way the sport settles them.
   - Players: everyone active on the card (out players are not in the game; a questionable player plays in his share of the games), with the
     projection the card shows (teammates who are out already moved into it), scaled by how his team scored in that simulated game. A player
     back from injury plays with his usual projection; the Overs & Unders section and the picks treat his first games back more carefully.
   - Teams with no player cards (most college games) use the battle rosters (data/sim.json, season averages) minus the injury report.
   Shows win chances, the projected and most common scores, the chance to cover FanDuel's spread and to go over / under its total, each
   player's numbers against his FanDuel line, the biggest gaps between the simulation and FanDuel, and one full sample game with a box score.
   It uses the same numbers as the model, so it is a way to see them, not a second opinion. Practice only. */
const GS={N:5000,gid:null,res:{},one:{},sim:null,simBusy:false,tab:'sum'};
const GS_BOX={
  nba:['pts','reb','ast','fg3'], wnba:['pts','reb','ast','fg3'], cbb:['pts','reb','ast','fg3'],
  nfl:['passYds','passTD','rushYds','rec','recYds'], cfb:['passYds','passTD','rushYds','rec','recYds'],
  nhl:['sog','pts','ast','saves'], mlb:['hits','tb','rbi','runs','k'], soccer:['gls','sot','ast']
};
const GS_LAB={pts:'PTS',reb:'REB',ast:'AST',fg3:'3PM',passYds:'PASS',passTD:'P TD',rushYds:'RUSH',rec:'REC',recYds:'REC YDS',sog:'SOG',saves:'SV',hits:'H',tb:'TB',rbi:'RBI',runs:'R',k:'K',gls:'G',sot:'SOT'};
/* how much each stat moves with its team's score in a simulated game (1 = in step) */
const GS_EXP={pts:0.95,reb:0.3,ast:0.7,fg3:0.6,passYds:0.75,passTD:1,rushYds:0.45,rec:0.55,recYds:0.7,sog:0.35,saves:-0.35,hits:0.6,tb:0.75,rbi:1,runs:1,k:-0.35,gls:1,sot:0.6};
const GS_COUNT={fg3:1,passTD:1,rec:1,sog:1,hits:1,tb:1,rbi:1,runs:1,k:1,gls:1,sot:1,saves:0,ast:0};
const GS_OT={nba:5/48,wnba:5/40,cbb:5/40};
function gsKey(g){ return keyOf(g); }
function gsAble(g){ const k=gsKey(g); return !!(g&&g.teams&&!g.bookOnly&&k!=='tennis'&&g.crossroads&&g.crossroads.projHome!=null&&g.crossroads.projAway!=null); }
function gsBtn(g){ if(!gsAble(g)) return ''; return '<button class="gsbtn" data-act="gs-open" data-gid="'+esc(g.id)+'" aria-label="Simulate '+esc(g.teams.away.abbr+' at '+g.teams.home.abbr)+'"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>Simulate</span></button>'; }
/* ---------- random numbers ---------- */
function gsGamma(rng,k){ if(k<1){ return gsGamma(rng,k+1)*Math.pow(rng()||1e-9,1/k); } const d=k-1/3, c=1/Math.sqrt(9*d);
  for(;;){ let x,v; do{ x=gauss(rng); v=1+c*x; }while(v<=0); v=v*v*v; const u=rng(); if(u<1-0.0331*x*x*x*x) return d*v; if(Math.log(u)<0.5*x*x+d*(1-v+Math.log(v))) return d*v; } }
const gsNB=(rng,mu,r)=>mu<=0?0:poisson(rng,mu*gsGamma(rng,r)/r);          // a count with a little more spread than a Poisson
/* ---------- rosters ---------- */
function gsOutList(g,side){ return ((g.teams[side]||{}).injuries||[]).filter(i=>i.kind==='out'||i.kind==='doubtful'||/^out|doubtful|suspen/i.test(String(i.status||''))); }
function gsSimRoster(g,side){
  const S0=GS.sim&&GS.sim.sports&&GS.sim.sports[gsKey(g)]; if(!S0||!S0.players) return null; const t=g.teams[side], list=S0.players[t.abbr]; if(!Array.isArray(list)||!list.length) return null;
  const outs=gsOutList(g,side), isOut=p=>outs.some(i=>String(i.id)===String(p.pid)||i.name===p.name);
  const map=gsKey(g)==='nfl'||gsKey(g)==='cfb'?{passYds:'py',passTD:'ptd',rushYds:'ry',rec:'rec',recYds:'ly'}:{pts:'pts',reb:'reb',ast:'ast',fg3:'fg3'};
  const want=GS_BOX[gsKey(g)]||[]; const out=[];
  list.slice(0,12).forEach(p=>{ if(isOut(p)) return; const st=p.stats||{}; const s=[]; want.forEach(k=>{ const v=st[map[k]]; if(v!=null&&isFinite(+v)&&(+v>0.05)) s.push({key:k,proj:+v,sd:null,line:null}); });
    if(s.length) out.push({id:'sim:'+p.pid,name:p.name,pos:p.pos,side:side,avail:1,stats:s,src:'season'}); });
  return out.length?out:null;
}
function gsRoster(g,side){
  const want=GS_BOX[gsKey(g)]||[]; const ps=(g.players||[]).filter(p=>p.side===side&&!(p.status&&p.status.kind==='out')&&p.avail!==0);
  const out=ps.map(p=>({id:p.id,name:p.name,pos:p.pos,side:side,avail:p.avail==null?1:+p.avail,pl:p,
    stats:want.map(k=>{ const st=(p.stats||[]).find(s=>s.key===k); if(!st) return null; const mu=st.proj!=null?+st.proj:(st.avg!=null?+st.avg:null); if(mu==null||!isFinite(mu)) return null;
      return {key:k,proj:mu,sd:st.sd!=null?+st.sd:null,line:st.line!=null?+st.line:null,lineSrc:st.lineSrc,over:st.overPrice,under:st.underPrice,st:st}; }).filter(Boolean)})).filter(p=>p.stats.length);
  if(out.length) return out;
  return gsSimRoster(g,side);
}
function gsNeedSim(g){ return ['home','away'].some(s=>!(g.players||[]).some(p=>p.side===s)); }
function gsLoadSim(cb){
  if(GS.sim||(typeof BT!=='undefined'&&BT.sim&&(GS.sim=BT.sim))) return cb();
  if(GS.simBusy) return; GS.simBusy=true;
  fetch('data/sim.json?v='+encodeURIComponent((window.__LSDATA&&window.__LSDATA.meta&&window.__LSDATA.meta.generatedAt)||'')).then(r=>r.ok?r.json():null).catch(()=>null).then(j=>{ GS.simBusy=false; GS.sim=j&&j.sports?j:{sports:{}}; cb(); });
}
/* ---------- one simulated final ---------- */
function gsScore(g,rng){
  const k=gsKey(g), cr=g.crossroads, ln=cr.learn||{}, sd=ln.sd||{}; let h, a, ot=0;
  const ph=cr.pHome!=null?cr.pHome:0.5;
  if(k==='nhl'||k==='soccer'){ h=poisson(rng,Math.max(0.2,cr.projHome)); a=poisson(rng,Math.max(0.2,cr.projAway));
    if(h===a&&k==='nhl'){ ot=1; const pw=0.5+0.5*(cr.projHome/(cr.projHome+cr.projAway)-0.5)+0.15*(ph-0.5); if(rng()<pw) h++; else a++; } }
  else if(k==='mlb'){ h=gsNB(rng,Math.max(0.5,cr.projHome),7); a=gsNB(rng,Math.max(0.5,cr.projAway),7); let n=0; while(h===a&&n<12){ ot=1; h+=poisson(rng,0.75); a+=poisson(rng,0.75); n++; } if(h===a){ if(rng()<ph) h++; else a++; } }
  else {
    const sdM=+(sd.m||(typeof SDM!=='undefined'&&SDM[k])||12), sdT=+(sd.t||(typeof SDT!=='undefined'&&SDT[k])||16);
    const M=cr.projMargin+gauss(rng)*sdM, T=cr.projTotal+gauss(rng)*sdT;
    h=Math.round((T+M)/2); a=Math.round((T-M)/2);
    if(k==='nfl'||k==='cfb'){ h=Math.max(0,h); a=Math.max(0,a); if(h===1) h=rng()<0.5?0:3; if(a===1) a=rng()<0.5?0:3;
      if(h===a){ ot=1; const r=rng(); if(k==='nfl'&&r<0.08){ /* stays a tie */ } else { const add=rng()<0.62?3:(k==='cfb'?7:6); if(rng()<ph) h+=add; else a+=add; } } }
    else { const f=GS_OT[k]||0.1, lo=0.35; h=Math.max(Math.round(cr.projHome*lo),h); a=Math.max(Math.round(cr.projAway*lo),a); let n=0;
      while(h===a&&n<4){ ot++; h+=Math.max(0,Math.round(cr.projHome*f+gauss(rng)*3.2)); a+=Math.max(0,Math.round(cr.projAway*f+gauss(rng)*3.2)); n++; } if(h===a){ if(rng()<ph) h++; else a++; } }
  }
  return {h:h,a:a,ot:ot};
}
/* each player's line in one simulated game */
function gsPlayers(g,ros,sc,rng){
  const k=gsKey(g), cr=g.crossroads, out={};
  ['home','away'].forEach(side=>{ const proj=side==='home'?cr.projHome:cr.projAway, got=side==='home'?sc.h:sc.a, opp=side==='home'?sc.a:sc.h, oppProj=side==='home'?cr.projAway:cr.projHome;
    const f=clamp(proj>0?got/proj:1,0.45,1.8), fo_=clamp(oppProj>0?opp/oppProj:1,0.45,1.8), lead=(got-opp)/(Math.abs(proj)+Math.abs(oppProj)+1);
    (ros[side]||[]).forEach(p=>{ const row={}; out[p.id]=row; if(p.avail<1&&rng()>p.avail){ row._dnp=1; return; }
      p.stats.forEach(s=>{ let e=GS_EXP[s.key]!=null?GS_EXP[s.key]:0.5, base=e<0?fo_:f; e=Math.abs(e);
        let m=s.proj*Math.pow(base,e);
        if(s.key==='rushYds') m*=clamp(1+lead*1.6,0.7,1.35); else if(s.key==='passYds') m*=clamp(1-lead*0.9,0.8,1.2);
        let v; if(GS_COUNT[s.key]||m<5) v=gsNB(rng,m,9);
        else { const sd=(s.sd&&s.sd>0?s.sd:Math.sqrt(m)*1.15)*0.85; v=Math.max(0,Math.round(m+gauss(rng)*sd)); }
        row[s.key]=v; }); }); });
  /* basketball: the listed players' points add up to their share of the team's score, so a sample box score is consistent */
  if(k==='nba'||k==='wnba'||k==='cbb') ['home','away'].forEach(side=>{ const ps=(ros[side]||[]).filter(p=>out[p.id]&&!out[p.id]._dnp&&out[p.id].pts!=null); if(!ps.length) return;
    const proj=side==='home'?cr.projHome:cr.projAway, got=side==='home'?sc.h:sc.a; const share=clamp(ps.reduce((s,p)=>s+p.stats.find(x=>x.key==='pts').proj,0)/Math.max(1,proj),0.4,1);
    const tgt=got*share, sum=ps.reduce((s,p)=>s+out[p.id].pts,0); if(sum>0){ const r=tgt/sum; ps.forEach(p=>{ out[p.id].pts=Math.max(0,Math.round(out[p.id].pts*r)); }); }
    ps.forEach(p=>{ const b=out[p.id]; if(b.fg3!=null&&b.fg3*3>b.pts) b.fg3=Math.floor(b.pts/3); }); });       // a three is three points
  return out;
}
/* ---------- many games ---------- */
function gsRun(g,n){
  n=n||GS.N; const rng=mulberry32((Date.now()^(+String(g.id).slice(-6)||7))>>>0), L=g.lines||{}, k=gsKey(g);
  const ros={home:gsRoster(g,'home')||[],away:gsRoster(g,'away')||[]};
  let hw=0,aw=0,tie=0,ot=0,sh=0,sa=0,cov=0,covN=0,ovr=0,und=0,totN=0; const hs=[],as=[],marg={},fin={};
  const acc={}; ['home','away'].forEach(s=>ros[s].forEach(p=>{ acc[p.id]={p:p,played:0,v:{}}; p.stats.forEach(x=>{ acc[p.id].v[x.key]=[]; }); }));
  for(let i=0;i<n;i++){
    const sc=gsScore(g,rng); hs.push(sc.h); as.push(sc.a); sh+=sc.h; sa+=sc.a; if(sc.ot) ot++;
    if(sc.h>sc.a) hw++; else if(sc.a>sc.h) aw++; else tie++;
    const m=sc.h-sc.a; marg[m]=(marg[m]||0)+1; const fk=sc.a+'-'+sc.h; fin[fk]=(fin[fk]||0)+1;
    if(L.sprHome!=null){ const x=m+(+L.sprHome); if(x!==0){ covN++; if(x>0) cov++; } }
    if(L.total!=null){ const t=sc.h+sc.a; if(t!==+L.total){ totN++; if(t>+L.total) ovr++; else und++; } }
    if(i<1500||n<=1500){ const pr=gsPlayers(g,ros,sc,rng); Object.keys(pr).forEach(id=>{ const r=pr[id], A=acc[id]; if(!A||r._dnp) return; A.played++; Object.keys(r).forEach(kk=>{ if(A.v[kk]) A.v[kk].push(r[kk]); }); }); }
  }
  const med=a=>{ const b=a.slice().sort((x,y)=>x-y); return b.length?b[Math.floor(b.length/2)]:null; }, mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
  const top=Object.keys(fin).sort((x,y)=>fin[y]-fin[x]).slice(0,3).map(x=>({s:x,p:fin[x]/n}));
  const players=Object.keys(acc).map(id=>{ const A=acc[id], st={}; Object.keys(A.v).forEach(kk=>{ const v=A.v[kk]; if(!v.length) return; const s=A.p.stats.find(x=>x.key===kk);
      const r={mean:mean(v),med:med(v)}; if(s&&s.line!=null){ r.line=s.line; r.over=v.filter(x=>x>s.line).length/v.length; r.src=s.lineSrc; r.op=s.over; r.up=s.under; } st[kk]=r; });
    return {id:id,p:A.p,played:A.played,st:st}; });
  return {n:n,when:Date.now(),hw:hw/n,aw:aw/n,tie:tie/n,ot:ot/n,avgH:sh/n,avgA:sa/n,medH:med(hs),medA:med(as),cov:covN?cov/covN:null,ovr:totN?ovr/totN:null,und:totN?und/totN:null,top:top,marg:marg,players:players,ros:ros,season:['home','away'].some(s=>(ros[s][0]||{}).src==='season')};
}
function gsOne(g){ const rng=mulberry32((Date.now()*7919)>>>0); const ros={home:gsRoster(g,'home')||[],away:gsRoster(g,'away')||[]}; const sc=gsScore(g,rng); return {sc:sc,box:gsPlayers(g,ros,sc,rng),ros:ros,when:Date.now()}; }
/* ---------- the sheet ---------- */
const gsPc=x=>x==null?'–':(x<0.005?'<1%':x>0.995?'>99%':Math.round(x*100)+'%');
const gsImp=o=>o==null?null:(o<0?(-o)/(-o+100):100/(o+100));
function gsFair(op,up){ const a=gsImp(op), b=gsImp(up); if(a==null) return null; if(b==null) return a*0.955; return a/(a+b); }
function gsBar(pa,ph,A,H){ const a=Math.round(pa*100), h=100-a; return '<div class="gswin"><div class="gswinb"><i style="width:'+a+'%;background:'+esc(A.color||'#334155')+'"></i><i style="width:'+h+'%;background:'+esc(H.color||'#334155')+'"></i></div><div class="gswinl"><span><b>'+esc(A.abbr)+'</b> '+gsPc(pa)+'</span><span>'+gsPc(ph)+' <b>'+esc(H.abbr)+'</b></span></div></div>'; }
function gsHist(r,g){
  const ks=Object.keys(r.marg).map(Number); if(!ks.length) return ''; const k=gsKey(g), step=(k==='nhl'||k==='mlb'||k==='soccer')?1:(k==='nfl'||k==='cfb')?7:5;
  const b={}; ks.forEach(m=>{ const x=Math.max(-4,Math.min(4,Math.round(m/step))); b[x]=(b[x]||0)+r.marg[m]; }); const mx=Math.max.apply(null,Object.values(b));
  const A=g.teams.away.abbr, H=g.teams.home.abbr; let bars='';
  for(let x=-4;x<=4;x++){ const v=b[x]||0; const lab=x===0?(step===1?'tie':'close'):(x<0?A:H)+' '+(Math.abs(x)===4?(step*4-(step>1?step/2|0:0))+'+':step===1?Math.abs(x):(Math.abs(x)*step-(step/2|0))+'–'+(Math.abs(x)*step+(step/2|0)));
    bars+='<div class="gsh" title="'+esc(lab)+': '+gsPc(v/r.n)+'"><i style="height:'+Math.max(2,Math.round(v/mx*100))+'%" class="'+(x<0?'a':x>0?'h':'t')+'"></i></div>'; }
  return '<div class="gshist">'+bars+'</div><div class="gshl"><span>'+esc(A)+' by more</span><span>close</span><span>'+esc(H)+' by more</span></div>';
}
function gsPlayersHtml(g,r,side){
  const k=gsKey(g), cols=GS_BOX[k]||[], t=g.teams[side]; const ps=r.players.filter(x=>x.p.side===side&&x.played>0);
  if(!ps.length) return '<div class="small muted">No player numbers for '+esc(t.abbr)+' in this game.</div>';
  ps.sort((x,y)=>{ const a=x.st[cols[0]], b=y.st[cols[0]]; return ((b&&b.mean)||0)-((a&&a.mean)||0); });
  const used=cols.filter(c=>ps.some(x=>x.st[c]));
  const gc=' style="grid-template-columns:minmax(0,1.7fr) repeat('+used.length+',minmax(0,1fr))"';
  const head='<div class="gsrow gshd"'+gc+'><span>'+esc(t.abbr)+'</span>'+used.map(c=>'<span>'+GS_LAB[c]+'</span>').join('')+'</div>';
  const rows=ps.slice(0,9).map(x=>{ const lines=used.map(c=>x.st[c]&&x.st[c].line!=null?'<span class="gsln">'+GS_LAB[c]+' '+x.st[c].line+': <b class="'+(x.st[c].over>=0.5?'ov':'un')+'">'+(x.st[c].over>=0.5?'O ':'U ')+gsPc(Math.max(x.st[c].over,1-x.st[c].over))+'</b></span>':'').filter(Boolean).join('');
    const pl=x.p.pl, rt=pl&&typeof rkRet==='function'&&rkRet(pl), rp=pl&&typeof rkRep==='function'&&rkRep(pl);
    return '<div class="gsrow"'+gc+'><span class="gsnm"><span class="gsnmt">'+esc(surname(x.p.name))+'</span>'+(x.p.avail<1?' <i class="gsq" title="questionable: plays in '+Math.round(x.p.avail*100)+'% of the games">Q</i>':'')+(rt?' <i class="gsq back" title="back from injury">BACK</i>':'')+(rp?' <i class="gsq fill" title="filled in for a returning teammate">FILL</i>':'')+'</span>'+
      used.map(c=>'<span class="mono">'+(x.st[c]?n1(x.st[c].mean):'–')+'</span>').join('')+'</div>'+(lines?'<div class="gslines">'+lines+'</div>':''); }).join('');
  return '<div class="gstab">'+head+rows+'</div>';
}
function gsEdges(g,r){
  const out=[]; r.players.forEach(x=>{ Object.keys(x.st).forEach(c=>{ const s=x.st[c]; if(s.line==null||s.src!=='FanDuel') return; const f=gsFair(s.op,s.up); if(f==null) return;
    const d=s.over-f; if(Math.abs(d)>=0.08) out.push({x:x,c:c,s:s,f:f,d:d}); }); });
  out.sort((a,b)=>Math.abs(b.d)-Math.abs(a.d));
  if(!out.length) return '';
  return '<div class="gssec"><h4>Biggest gaps vs FanDuel</h4>'+out.slice(0,5).map(e=>{ const ov=e.d>0, pl=e.x.p.pl, ok=!ov||!pl||typeof botOverOK!=='function'||botOverOK(pl);
    return '<div class="gsedge"><span><b>'+esc(surname(e.x.p.name))+'</b> '+(ov?'Over ':'Under ')+e.s.line+' '+esc(typeof ouStatLab==='function'?ouStatLab(e.c):e.c)+(ok?'':' <span class="muted">(left out of the picks: overs off for him)</span>')+'</span><span class="mono">sim '+gsPc(ov?e.s.over:1-e.s.over)+' · FD '+gsPc(ov?e.f:1-e.f)+'</span></div>'; }).join('')+
    '<div class="small muted">FanDuel without its margin. The simulation uses the model\'s projections, so a gap is the model disagreeing with the book, not a sure thing.</div></div>';
}
function gsInjHtml(g){
  const side=s=>{ const t=g.teams[s], outs=gsOutList(g,s), q=((t.injuries||[]).filter(i=>i.kind==='questionable'||i.kind==='dtd'||i.kind==='info'));
    const bumps=(g.players||[]).filter(p=>p.side===s&&p.boostNotes&&p.boostNotes.length&&p.avail!==0).slice(0,3).map(p=>esc(surname(p.name))+' <span class="muted">('+esc(p.boostNotes[0])+')</span>');
    const rk=typeof rkScan==='function'?rkScan(g):null, back=rk?Object.keys(rk.ret).map(k=>rk.ret[k]).filter(x=>x.side===s&&!x.small):[], fill=rk?Object.keys(rk.rep).map(k=>rk.rep[k]).filter(x=>x.side===s):[];
    return '<div class="gsinj"><b>'+esc(t.abbr)+'</b>'+(outs.length?'<div><span class="gsk out">Out</span> '+outs.slice(0,8).map(i=>esc(i.name)+(i.reason?' <span class="muted">('+esc(String(i.reason).toLowerCase())+')</span>':'')).join(', ')+(outs.length>8?' +'+(outs.length-8)+' more':'')+'</div>':'<div class="muted">Nobody out.</div>')+
      (q.length?'<div><span class="gsk q">Questionable</span> '+q.slice(0,5).map(i=>esc(i.name)).join(', ')+'</div>':'')+
      (back.length?'<div><span class="gsk back">Back</span> '+back.map(x=>esc(x.name)+' <span class="muted">('+esc(x.why)+')</span>').join(', ')+'</div>':'')+
      (fill.length?'<div><span class="gsk fill">Filled in</span> '+fill.map(x=>esc(x.name)+' <span class="muted">for '+esc(Object.keys(x.from).map(surname).join(', '))+'</span>').join(', ')+'</div>':'')+
      (bumps.length?'<div><span class="gsk up">Steps up</span> '+bumps.join(', ')+'</div>':'')+'</div>'; };
  const im=s=>{ const x=g.teams[s].injImpact; return x&&x.off?esc(g.teams[s].abbr)+' '+sg(-x.off)+' pts':''; };
  const imp=[im('away'),im('home')].filter(Boolean).join(' · ');
  return '<div class="gssec"><h4>Who is playing</h4>'+side('away')+side('home')+(imp?'<div class="small muted">Injuries are in the projection: '+imp+'.</div>':'')+'</div>';
}
function gsOneHtml(g){
  const o=GS.one[g.id]; if(!o) return '<div class="gssec gsone"><button class="btn solid" data-act="gs-one" data-gid="'+esc(g.id)+'">Play one game</button><span class="small muted">a single simulated final with a box score</span></div>';
  const A=g.teams.away, H=g.teams.home, k=gsKey(g), cols=GS_BOX[k]||[]; const sc=o.sc, w=sc.h>sc.a?H:sc.a>sc.h?A:null;
  const box=side=>{ const ps=(o.ros[side]||[]).filter(p=>o.box[p.id]&&!o.box[p.id]._dnp); if(!ps.length) return ''; const used=cols.filter(c=>ps.some(p=>o.box[p.id][c]!=null));
    ps.sort((x,y)=>(o.box[y.id][used[0]]||0)-(o.box[x.id][used[0]]||0));
    const gc=' style="grid-template-columns:minmax(0,1.7fr) repeat('+used.length+',minmax(0,1fr))"';
    return '<div class="gstab"><div class="gsrow gshd"'+gc+'><span>'+esc(g.teams[side].abbr)+'</span>'+used.map(c=>'<span>'+GS_LAB[c]+'</span>').join('')+'</div>'+ps.slice(0,8).map(p=>'<div class="gsrow"'+gc+'><span class="gsnm">'+esc(surname(p.name))+'</span>'+used.map(c=>'<span class="mono">'+(o.box[p.id][c]!=null?o.box[p.id][c]:'–')+'</span>').join('')+'</div>').join('')+'</div>'; };
  const star=(()=>{ let best=null; ['home','away'].forEach(s=>(o.ros[s]||[]).forEach(p=>{ const b=o.box[p.id]; if(!b||b._dnp) return; const v=b[cols[0]]; if(v!=null&&(!best||v>best.v)) best={p:p,v:v}; })); return best?esc(best.p.name)+' '+best.v+' '+String(GS_LAB[cols[0]]||'').toLowerCase():''; })();
  return '<div class="gssec gsone"><h4>One simulated game</h4><div class="gsfinal"><span>'+esc(A.abbr)+' <b class="mono">'+sc.a+'</b></span><span class="muted">'+(sc.ot?(k==='nhl'?'OT/SO':k==='mlb'?'extra innings':'OT'):'final')+'</span><span><b class="mono">'+sc.h+'</b> '+esc(H.abbr)+'</span></div>'+
    '<div class="small">'+(w?esc(w.short||w.abbr)+' win':'Tie')+(star?' · top performer '+star:'')+'</div>'+box('away')+box('home')+
    '<div class="btnrow"><button class="btn" data-act="gs-one" data-gid="'+esc(g.id)+'">Play another</button></div></div>';
}
function gsSheetHtml(g){
  const r=GS.res[g.id], A=g.teams.away, H=g.teams.home, L=g.lines||{}, k=gsKey(g);
  const hd='<div class="gshead"><div><div class="gst">'+(typeof chipOf==='function'?chipOf(A):'')+'<b>'+esc(A.abbr)+'</b> <span class="muted">@</span> <b>'+esc(H.abbr)+'</b>'+(typeof chipOf==='function'?chipOf(H):'')+'</div><div class="small muted">'+esc((g.startDate||'')+' · '+(g.start||''))+' · '+(r?r.n.toLocaleString()+' simulations':'simulating…')+'</div></div><button class="gsx" data-act="gs-close" aria-label="Close">✕</button></div>';
  if(!r) return hd+'<div class="gsbody"><div class="small muted">Loading rosters…</div></div>';
  const spr=L.sprHome!=null?(r.cov!=null?'<div class="kv"><div class="k">'+esc(H.abbr)+' '+sg(+L.sprHome)+'</div><div class="v">'+gsPc(r.cov)+'</div><div class="s">'+esc(A.abbr)+' '+sg(+L.sprAway)+' '+gsPc(1-r.cov)+'</div></div>':''):'';
  const ov=r.ovr!=null&&r.ovr>=r.und;
  const tot=L.total!=null&&r.ovr!=null?'<div class="kv"><div class="k">Total '+L.total+'</div><div class="v">'+(ov?'Over ':'Under ')+gsPc(ov?r.ovr:r.und)+'</div><div class="s">'+(ov?'under ':'over ')+gsPc(ov?r.und:r.ovr)+'</div></div>':'';
  const low=k==='nhl'||k==='mlb'||k==='soccer', mm=r.medH-r.medA;
  const score='<div class="kv"><div class="k">'+(low?'Avg score':'Typical final')+'</div><div class="v mono">'+(low?n1(r.avgA)+'–'+n1(r.avgH):r.medA+'–'+r.medH)+'</div><div class="s">'+(low?'most common '+esc(r.top.length?r.top[0].s:'–')+(r.top.length?' ('+gsPc(r.top[0].p)+')':''):(mm===0?'even':esc((mm>0?H:A).abbr)+' by '+Math.abs(mm))+' (median)')+'</div></div>';
  const extra=(r.ot>0.005?'<span>'+(k==='nhl'?'OT / shootout':k==='mlb'?'extra innings':'overtime')+' '+gsPc(r.ot)+'</span>':'')+(r.tie>0.002?'<span>tie '+gsPc(r.tie)+'</span>':'');
  const book=(L.mlHome!=null&&L.mlAway!=null)?(()=>{ const a=gsImp(L.mlAway), h=gsImp(L.mlHome); return '<span>FanDuel: '+esc(H.abbr)+' '+gsPc(h/(a+h))+'</span>'; })():'';
  const tabs=[['sum','Summary'],['pl','Players'],['one','One game']].map(([kk,l])=>'<button class="gstb" data-act="gs-tab" data-k="'+kk+'" aria-pressed="'+(GS.tab===kk)+'">'+l+'</button>').join('');
  let body='';
  if(GS.tab==='pl') body='<div class="gssec">'+gsPlayersHtml(g,r,'away')+gsPlayersHtml(g,r,'home')+'<div class="small muted">Average of the simulations; each line shows the side the simulation favours against FanDuel\'s number.'+(r.season?' Teams without player cards use season averages from the battle rosters.':'')+'</div></div>'+gsEdges(g,r);
  else if(GS.tab==='one') body=gsOneHtml(g);
  else body=gsBar(r.aw,r.hw,A,H)+'<div class="gsextra">'+extra+book+'</div><div class="proj gsk3">'+score+spr+tot+'</div>'+gsHist(r,g)+gsInjHtml(g);
  return hd+'<div class="gstabs" role="group" aria-label="Simulation view">'+tabs+'</div><div class="gsbody">'+body+
    '<div class="btnrow gsfoot"><button class="btn" data-act="gs-again" data-gid="'+esc(g.id)+'">Run again</button><span class="small muted">Same model numbers the card uses. For fun and practice only.</span></div></div>';
}
/* keep the sheet inside what the phone actually shows (Safari's toolbars, the keyboard, pinch zoom) */
function gsVV(){ const el=document.getElementById('gsheet'); if(!el||el.hidden) return; const v=window.visualViewport; if(!v) return;
  el.style.setProperty('--gsvh',Math.round(v.height)+'px'); el.style.setProperty('--gsvt',Math.round(v.offsetTop)+'px'); }
if(window.visualViewport){ window.visualViewport.addEventListener('resize',gsVV); window.visualViewport.addEventListener('scroll',gsVV); }
window.addEventListener('resize',gsVV);
/* top=true: a new tab or a new run starts at the top of the sheet; otherwise the scroll position is kept */
function gsPaint(top){ const el=document.getElementById('gsheet'); const g=GS.gid&&G[GS.gid]; if(!el||!g) return; const box=el.querySelector('.gsbody'); const y=box&&!top?box.scrollTop:0;
  el.innerHTML='<div class="gsback" data-act="gs-close"></div><div class="gsin" role="dialog" aria-modal="true" aria-label="Game simulation">'+gsSheetHtml(g)+'</div>'; const nb=el.querySelector('.gsbody'); if(nb) nb.scrollTop=y; gsVV(); }
function gsOpen(gid){
  const g=G[gid]; if(!g||!gsAble(g)) return; GS.gid=g.id; GS.tab='sum';
  let el=document.getElementById('gsheet'); if(!el){ el=document.createElement('div'); el.id='gsheet'; el.className='gsheet'; document.body.appendChild(el); }
  el.hidden=false; GS.y=window.scrollY; document.body.style.top=(-GS.y)+'px'; document.body.classList.add('gslock'); gsPaint(true);
  const go=()=>{ setTimeout(()=>{ try{ GS.res[g.id]=gsRun(g); }catch(e){ try{ console.error('Line Scout: simulation failed',e); }catch(_){} GS.res[g.id]=null; } gsPaint(); },30); };
  if(gsNeedSim(g)) gsLoadSim(go); else go();
}
function gsClose(){ const el=document.getElementById('gsheet'); if(el){ el.hidden=true; el.innerHTML=''; } const locked=document.body.classList.contains('gslock'); document.body.classList.remove('gslock'); document.body.style.top=''; if(locked) window.scrollTo(0,GS.y||0); GS.gid=null; }
document.addEventListener('click',function(e){
  const t=e.target.closest&&e.target.closest('[data-act^="gs-"]'); if(!t) return; const act=t.getAttribute('data-act'); e.preventDefault(); e.stopPropagation();
  if(act==='gs-open') return gsOpen(t.getAttribute('data-gid'));
  if(act==='gs-close') return gsClose();
  if(act==='gs-tab'){ GS.tab=t.getAttribute('data-k'); return gsPaint(true); }
  if(act==='gs-again'){ const g=G[GS.gid]; if(g){ GS.res[g.id]=null; gsPaint(); setTimeout(()=>{ GS.res[g.id]=gsRun(g); delete GS.one[g.id]; gsPaint(); },30); } return; }
  if(act==='gs-one'){ const g=G[t.getAttribute('data-gid')]; if(g){ GS.one[g.id]=gsOne(g); GS.tab='one'; gsPaint(true); } return; }
},true);
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&GS.gid) gsClose(); });
try{ if(window.__LS) window.__LS.gs={run:gsRun,one:gsOne,open:gsOpen,able:gsAble,roster:gsRoster}; }catch(e){}
