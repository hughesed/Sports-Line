/* ================= v3: boosts, calendar, reports, nav ================= */
const LEARN=__LEARN__;
const PASTP=__PASTP__;
const TODAY=(function(){ /* the ET calendar date wins when it is later than the data's own "today", so the board rolls over at midnight ET instead of waiting for the next refresh */
  const L=(LEARN.days.find(d=>d.kind==='today')||{}).date||''; let c=''; try{ c=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'}); }catch(e){}
  return (c&&/^\d{4}-\d{2}-\d{2}$/.test(c)&&c>L)?c:(L||new Date().toISOString().slice(0,10)); })();
const IC={
  cal:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  home:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  live:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  slip:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
  board:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>',
  chat:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  swords:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M9.5 6.5L21 18v3h-3"/><path d="M5 14l-2 2 4 4 2-2"/></svg>',
  clip:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12l-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8"/></svg>',
  bolt:'<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>'
};
const wd=d=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(d+'T12:00:00').getDay()];
const dnum=d=>+d.slice(8);
const mon=d=>['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+d.slice(5,7)-1];
S.date=TODAY; S.calOpen=false; S.boost=null; S.boardTab='top'; S.learnOpen=false; S.chatDraft='';

/* ---------- boosts: real promo types, labeled by the book that runs them ---------- */
const BOOSTS=[
  {id:'dk50',book:'DraftKings',name:'SGP Profit Boost',pct:50,sgp:true,minLegs:3,rule:'3+ leg same-game parlay',src:'Action Network SGP guide'},
  {id:'bet50',book:'bet365',name:'Profit Boost (primetime)',pct:50,sgp:false,minLegs:2,rule:'Parlay on primetime games',src:'CBS Sports promo roundup, Sep 2025'},
  {id:'fan50',book:'Fanatics',name:'SGP Profit Boost (primetime)',pct:50,sgp:true,minLegs:2,rule:'Same-game parlay, primetime',src:'CBS Sports promo roundup, Sep 2025'},
  {id:'fd30',book:'FanDuel',name:'SGP Profit Boost',pct:30,sgp:true,minLegs:2,rule:'Same-game parlay',src:'FanDuel promo page, Sep 2024; Oddschecker, Oct 2025'},
  {id:'czr30',book:'Caesars',name:'Profit Boost',pct:30,sgp:false,minLegs:2,rule:'Listed for golf; practice use on any parlay',src:'rg.org profit-boost listing, Jun 2026'},
  {id:'fd25',book:'FanDuel',name:'SGP Profit Boost (NBA promo)',pct:25,sgp:true,minLegs:2,rule:'Same-game parlay',src:'rg.org parlay listing, Jun 2026'},
  {id:'dk20',book:'DraftKings',name:'Parlay Boost',pct:20,approx:true,sgp:false,minLegs:2,rule:'Parlay, SGP or SGPx; boost % varies by game',src:'CBS Sports promo roundup, Sep 2025'},
  {id:'mgm10',book:'BetMGM',name:'SGP Token / Parlay Boost',pct:10,approx:true,sgp:true,minLegs:2,rule:'Same-game parlay; token size varies',src:'CBS Sports roundup, Sep 2025; rg.org, Jun 2026'}
];
function slipGames(){ return new Set(S.slip.map(l=>l.gid)).size; }
function boostWhy(b){
  const n=S.slip.length;
  if(S.betMode==='single') return 'Not valid on singles';
  if(n<b.minLegs) return 'Needs '+b.minLegs+'+ legs';
  if(b.sgp&&slipGames()>1) return 'Needs all legs in one game';
  return '';
}
function dkLeg(l){ const p=String(l.id||'').split(':'); if(p[0]!=='g') return ''; const g=G[p[1]]; return (g&&g.lines&&g.lines.dk&&g.lines.dk[p[2]]&&g.lines.dk[p[2]][p[3]])||''; }
function activeBoost(){ const b=BOOSTS.find(x=>x.id===S.boost); if(!b) return null; return boostWhy(b)?null:b; }
function boostedDec(dec,b){ return b?1+(dec-1)*(1+b.pct/100):dec; }
function boostHtml(compact){
  if(!S.slip.length) return '';
  const act=activeBoost();
  const ord=b=>(act&&act.id===b.id)?0:(boostWhy(b)?2:1);
  const items=BOOSTS.map((b,i)=>[b,i]).sort((x,y)=>ord(x[0])-ord(y[0])||x[1]-y[1]).map(x=>x[0]).map(b=>{
    const why=boostWhy(b); const on=act&&act.id===b.id;
    return '<button class="boostc'+(on?' on':'')+'" data-act="boost" data-id="'+b.id+'"'+(why?' disabled':'')+' aria-pressed="'+!!on+'"><span class="bpc">+'+b.pct+'%</span><span class="bnm"><b>'+esc(b.book)+'</b> '+esc(b.name)+'</span><span class="bwh">'+(why?esc(why):on?'Added to slip':'Tap to add')+(b.approx?' · % varies':'')+'</span></button>';
  }).join('');
  return '<div class="booststrip"><div class="bhead">'+IC.bolt+' Boosts <span>'+(act?'+'+act.pct+'% on winnings from '+esc(act.book):'tap one to add it to this slip')+'</span></div><div class="boostrow">'+items+'</div>'+
    (compact?'':'<div class="slipnote">These are boost types sportsbooks have advertised (sources in the page footer). Real boosts change daily, need an account in an eligible state and often have caps. Here a boost raises the winnings (not the stake) in practice mode.</div>')+'</div>';
}

/* ---------- accounts, boards, chat, battles: see social.js and battle.js (Supabase) ---------- */

/* ---------- calendar ---------- */
function calHtml(){
  const ds=LEARN.days; if(!ds.length) return '';
  const lead=new Date(ds[0].date+'T12:00:00').getDay();          // the first day sits under its weekday
  const back=ds.filter(d=>d.kind==='past').length, ahead=ds.filter(d=>d.kind==='future').length;
  const cells=ds.map((d,i)=>{
    const sel=d.date===S.date; const first=i===0||d.date.slice(8)==='01';
    return '<button class="dcell'+(sel?' sel':'')+(d.kind==='today'?' tod':'')+'" data-act="date" data-d="'+d.date+'"'+(d.ok?'':' disabled')+' aria-pressed="'+sel+'" aria-label="'+esc(wd(d.date)+' '+mon(d.date)+' '+dnum(d.date)+(d.ok?', '+d.n+(d.n===1?' game':' games'):', no data'))+'">'+(d.kind==='today'&&anyLive()?'<i class="livedot"></i>':'')+(callCount(d.date)?'<i class="cdot" title="Tracked picks"></i>':'')+'<span class="w'+(first?' mo1':'')+'">'+(first?mon(d.date):'&nbsp;')+'</span>'+'<span class="n">'+dnum(d.date)+'</span><span class="c">'+(d.ok?(d.kind==='past'?d.n+' final':d.kind==='today'?'today':d.n+(d.n===1?' game':' games')):'none')+'</span></button>';
  }).join('');
  const head=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(w=>'<span class="dwk">'+w+'</span>').join('');
  return '<div class="cal"><div class="calhead"><b>Pick a day</b><span class="muted small">'+back+' days back, '+ahead+' ahead. Greyed days have no data.</span></div><div class="dgrid dgrid7">'+head+'</div><div class="dscroll"><div class="dgrid dgrid7">'+'<span></span>'.repeat(lead)+cells+'</div></div></div>';
}
function calScroll(){ try{ const b=document.querySelector('.dscroll'), c=b&&b.querySelector('.dcell.sel')||b&&b.querySelector('.dcell.tod'); if(b&&c) b.scrollTop=Math.max(0,c.offsetTop-b.offsetTop-b.clientHeight+c.offsetHeight+8); }catch(e){} }

/* ---------- player SGP recap (past days) ---------- */
const SGPT={
  nfl:[['py','pass yds',[200,250,300],1],['ry','rush yds',[50,75,100],1.1],['ly','rec yds',[50,75,100],1.1],['rec','rec',[4,6,8],0.9]],
  wnba:[['pts','pts',[10,15,20,25],1],['reb','reb',[5,7,9],1.1],['ast','ast',[4,6,8],1.1],['fg3','3PM',[2,3,4],1.2]],
  mlb:[['h','hits',[1,2,3],1],['rbi','RBI',[1,2,3],1.1],['hr','HR',[1],2.5],['r','runs',[1,2],0.8],['k','K',[5,7,9],1.1]]
};
function sgpLegs(g){
  const rows=PASTP[g.id]; if(!rows||!rows.length) return null;
  const best={};
  rows.forEach(p=>{
    (SGPT[g.lg]||[]).forEach(([k,lab,tiers,w])=>{
      const v=p[k]; if(v==null) return; let idx=-1; tiers.forEach((t,i)=>{ if(v>=t) idx=i; }); if(idx<0) return;
      if(g.lg==='mlb'&&k==='k'&&p.outs!=null&&p.outs<9) return;
      const sc=(idx+1)*w+(tiers.length>1?idx*0.25:0);
      const o=best[p.i]; if(!o||sc>o.sc) best[p.i]={sc,p,txt:tiers[idx]+'+ '+lab,had:v,k};
    });
    if(g.lg==='nfl'){ const td=(p.rtd||0)+(p.ltd||0); if(td>=1){ const sc=2.2; const o=best[p.i]; if(!o||sc>o.sc) best[p.i]={sc,p,txt:'anytime TD',had:td+' TD',k:'td'}; } }
  });
  const list=Object.keys(best).map(k=>best[k]).sort((a,b)=>b.sc-a.sc);
  if(list.length<2) return null;
  return {legs:list.slice(0,4),more:list.slice(4,7)};
}
function sgpRecapHtml(g){
  const r=sgpLegs(g); if(!r) return '';
  const chip=o=>'<span class="vc ok" title="Had '+esc(String(o.had))+'">✓ '+esc(o.p.n)+' '+esc(o.txt)+' <span class="muted">('+esc(String(o.had))+')</span></span>';
  return '<div class="sgpr"><div class="small"><b>Player SGP that hit</b> <span class="muted">'+r.legs.length+' legs, '+esc(g.away)+' @ '+esc(g.home)+'</span></div><div class="vcs">'+r.legs.map(chip).join('')+'</div>'+
    (r.more.length?'<div class="small muted">Also cleared: '+r.more.map(o=>esc(o.p.n)+' '+esc(o.txt)).join(' · ')+'</div>':'')+'</div>';
}

/* ---------- reports (past days) ---------- */
const LN_DEF={nfl:32,wnba:15,mlb:30,nhl:32};
const lnOf=lg=>((LEARN.leagues[lg]||{}).nTeams)||LN_DEF[lg]||30;
const LGN={nfl:'NFL',wnba:'WNBA',mlb:'MLB',nba:'NBA',cfb:'College football',cbb:'College basketball',nhl:'NHL',tennis:'Tennis',soccer:'Soccer'};
const LGT=[['all','All'],['nfl','NFL'],['cfb','CFB'],['nba','NBA'],['cbb','CBB'],['wnba','WNBA'],['mlb','MLB'],['nhl','NHL'],['soccer','Soccer'],['tennis','Tennis']];
const keyOf=g=>g.key||g.lg;
function fmtLine(x){ return x==null?'n/a':(x>0?'+'+x:String(x)); }
function chipOk(label,ok,tip){ const cls=ok===true?'ok':ok===false?'bad':''; return '<span class="vc '+cls+'" title="'+esc(tip||'')+'">'+(ok===true?'✓ ':ok===false?'✗ ':'– ')+esc(label)+'</span>'; }
/* $1 on every call at FanDuel's last price before the game (engine/fdclose.py puts v[kind].fd = {o: price, l: line, r: W/L/P, n: net on $1}) */
const usd=x=>(x<0?'−':'+')+'$'+Math.abs(x).toFixed(2);
function usdAdd(t,k,c,has){ const u=t.usd[k]; if(has) u.of++; if(c&&c.fd){ u.n++; u.net+=c.fd.n; if(c.fd.r==='W') u.w++; else if(c.fd.r==='L') u.l++; else u.p++; } }
function usdLine(u,big){
  if(!u||!u.of) return '';
  if(!u.n) return '<div class="s usd">$1 each: no FanDuel price on file</div>';
  const net=Math.round(u.net*100)/100;
  return '<div class="s usd '+(net>0?'ok':net<0?'bad':'')+'">$1 × '+u.n+' at FanDuel: <b>'+usd(net)+'</b>'+(u.n<u.of?' <span class="muted">('+(u.of-u.n)+' unpriced)</span>':'')+'</div>';
}
function dayTally(games){
  const t={ml:[0,0],spr:[0,0],tot:[0,0],mll:[0,0],close:[0,0],ups:[0,0],upf:[0,0],usd:{}};
  ['ml','spr','tot','mll'].forEach(k=>t.usd[k]={n:0,of:0,net:0,w:0,l:0,p:0});
  games.forEach(g=>{
    const v=g.v; t.ml[1]++; if(v.ml.ok) t.ml[0]++;
    usdAdd(t,'ml',v.ml,true); usdAdd(t,'spr',v.spr,!!(v.spr&&v.spr.ok!==null)); usdAdd(t,'tot',v.tot,!!(v.tot&&v.tot.ok!==null)); usdAdd(t,'mll',v.mlLean,!!v.mlLean);
    if(v.spr&&v.spr.ok!==null){ t.spr[1]++; if(v.spr.ok) t.spr[0]++; }
    if(v.tot&&v.tot.ok!==null){ t.tot[1]++; if(v.tot.ok) t.tot[0]++; }
    if(v.mlLean){ t.mll[1]++; if(v.mlLean.ok) t.mll[0]++; }
    if(v.close.called){ t.close[1]++; if(v.close.actual) t.close[0]++; }
    const homeFav=g.pH>=0.5; const underWon=homeFav?(g.hs<g.as_):(g.hs>g.as_);
    if(underWon){ t.ups[0]++; if(Math.min(g.pH,1-g.pH)>=0.35) t.upf[0]++; }
    t.ups[1]++;
  });
  return t;
}
function tallyHtml(t,sel,extra){
  const row=(k,lab,a,sub)=>sel?'<button class="kv kvb'+(S.repCat===k?' on':'')+'" data-act="rep-cat" data-k="'+k+'" aria-pressed="'+(S.repCat===k)+'"><div class="k">'+lab+'</div><div class="v">'+a+'</div>'+(sub?'<div class="s">'+sub+'</div>':'')+usdLine(t.usd&&t.usd[k])+'<div class="s kvtap">'+(S.repCat===k?'Hide the list':'Tap to see each one')+'</div></button>'
    :'<div class="kv"><div class="k">'+lab+'</div><div class="v">'+a+'</div>'+(sub?'<div class="s">'+sub+'</div>':'')+usdLine(t.usd&&t.usd[k])+'</div>';
  const f=a=>a[0]+'/'+a[1];
  return '<div class="proj">'+row('ml','Winner picks',f(t.ml))+(t.spr[1]?row('spr','Spread leans',f(t.spr)):'')+(t.tot[1]?row('tot','Total leans',f(t.tot)):'')+(t.mll[1]?row('mll','ML leans',f(t.mll)):'')+(t.close[1]?row('close','Close-game calls',f(t.close)):'')+
    row('ups','Upsets',t.ups[0]+' of '+t.ups[1],'flagged ahead (35%+): '+t.upf[0])+(extra||'')+'</div>';
}
/* the list behind a tapped tally box: every bet of that kind on that day, right or wrong */
const REPCAT={ml:'Winner picks',spr:'Spread leans',tot:'Total leans',mll:'ML leans',close:'Close-game calls',ups:'Upsets',ou:'Overs & Unders',out:'O/U game-total leans'};
const REPUSD={ml:'ml',spr:'spr',tot:'tot',mll:'mll'};
function repCatRows(games,k){
  const rows=[];
  games.forEach(g=>{
    const v=g.v, sc=esc(g.away)+' '+g.as_+' – '+esc(g.home)+' '+g.hs, lg='<span class="badge">'+g.lg.toUpperCase()+'</span>';
    let lab=null, ok=null;
    if(k==='ml'){ lab='Pick '+v.ml.pick+' ('+Math.round(v.ml.p*100)+'%)'; ok=v.ml.ok; }
    else if(k==='spr'&&v.spr&&v.spr.ok!==null){ lab=v.spr.pick+' '+fmtLine(v.spr.line); ok=v.spr.ok; }
    else if(k==='tot'&&v.tot&&v.tot.ok!==null){ lab=v.tot.pick+' '+v.tot.line+' (scored '+(g.hs+g.as_)+')'; ok=v.tot.ok; }
    else if(k==='mll'&&v.mlLean){ lab='ML lean '+v.mlLean.pick; ok=v.mlLean.ok; }
    else if(k==='close'&&v.close.called){ lab='Called close (won by '+v.close.margin+')'; ok=!!v.close.actual; }
    else if(k==='ups'){ const homeFav=g.pH>=0.5, uw=homeFav?(g.hs<g.as_):(g.hs>g.as_), pu=Math.min(g.pH,1-g.pH); if(!uw) return;
      lab='Underdog '+(homeFav?g.away:g.home)+' won · app gave '+Math.round(pu*100)+'%'; ok=pu>=0.35; }
    if(lab==null) return;
    const c=k==='ml'?v.ml:k==='spr'?v.spr:k==='tot'?v.tot:k==='mll'?v.mlLean:null;
    const fdl=!c?'':c.fd?'<span class="small rcfd '+(c.fd.n>0?'okc':c.fd.n<0?'badc':'')+'">FanDuel '+(c.fd.l!=null?(k==='spr'?fmtLine(c.fd.l):c.fd.l)+' ':'')+fo(c.fd.o)+' · $1 → '+usd(c.fd.n)+(c.fd.r==='P'?' (push)':'')+'</span>':'<span class="small muted rcfd">no FanDuel price on file</span>';
    rows.push({ok:ok,h:'<div class="rcr '+(ok?'ok':'bad')+'"><span class="rcm">'+(ok?'✓':'✗')+'</span><span class="rcl"><b>'+esc(lab)+'</b><span class="small muted">'+sc+'</span>'+fdl+'</span>'+lg+'</div>'});
  });
  rows.sort((a,b)=>(b.ok?1:0)-(a.ok?1:0));
  const w=rows.filter(r=>r.ok).length;
  const u=REPUSD[k]?dayTally(games).usd[REPUSD[k]]:null;
  return '<div class="rcl-box"><div class="rch"><b>'+REPCAT[k]+'</b><span class="small"><span class="okc">'+w+(k==='ups'?' flagged ahead':' right')+'</span> · <span class="badc">'+(rows.length-w)+(k==='ups'?' not flagged':' wrong')+'</span></span></div>'+
    (u&&u.n?'<div class="small rcusd">$1 on each at FanDuel\'s last price before the game: staked $'+u.n+', back $'+(u.n+u.net).toFixed(2)+' → <b class="'+(u.net>0?'okc':u.net<0?'badc':'')+'">'+usd(u.net)+'</b> ('+u.w+'-'+u.l+(u.p?'-'+u.p:'')+(u.n<u.of?'; '+(u.of-u.n)+' had no FanDuel price on file and are left out':'')+')</div>':'')+
    (rows.length?rows.map(r=>r.h).join(''):'<div class="small muted">None that day.</div>')+'</div>';
}
function fdCloseLine(g){
  const f=g.fd; if(!f) return '';
  const p=[];
  if(f.ml) p.push('ML '+esc(g.away)+' '+fo(f.ml[0])+' / '+esc(g.home)+' '+fo(f.ml[1]));
  if(f.spr) p.push(esc(g.home)+' '+fmtLine(f.spr[2])+' ('+fo(f.spr[3])+')');
  if(f.tot) p.push('O/U '+f.tot[0]+' ('+fo(f.tot[1])+' / '+fo(f.tot[2])+')');
  const v=g.v, bets=[['Pick',v.ml],['Spread lean',v.spr],['Total lean',v.tot],['ML lean',v.mlLean]].filter(x=>x[1]&&x[1].fd);
  const net=bets.reduce((s,x)=>s+x[1].fd.n,0);
  return '<div class="small muted fdc">FanDuel close: '+p.join(' · ')+(bets.length?' · <span class="'+(net>0?'okc':net<0?'badc':'')+'">$1 on '+(bets.length===1?'the pick':'each of '+bets.length+' calls')+': '+usd(net)+'</span>':'')+'</div>';
}
function reportGame(g){
  const hn=g.home, an=g.away; const win=g.hs>g.as_?hn:an; const margin=Math.abs(g.hs-g.as_);
  const v=g.v; const N=lnOf(g.lg); const chips=[];
  chips.push(chipOk('Pick '+v.ml.pick+' '+Math.round(v.ml.p*100)+'%',v.ml.ok,'Moneyline pick from the blended win chance'));
  if(v.spr) chips.push(chipOk('Spread lean '+v.spr.pick+' '+fmtLine(v.spr.line),v.spr.ok,'Model margin differed from the closing line by '+v.spr.gap));
  if(v.tot) chips.push(chipOk('Total lean '+v.tot.pick+' '+v.tot.line,v.tot.ok,'Model total differed from the line by '+v.tot.gap));
  if(v.mlLean) chips.push(chipOk('ML lean '+v.mlLean.pick,v.mlLean.ok,'Model chance beat the book by '+Math.round(v.mlLean.gap*100)+' points'));
  if(v.close.called) chips.push(chipOk('Called close',v.close.actual,'Final margin '+v.close.margin));
  const homeFav=g.pH>=0.5, underWon=homeFav?(g.hs<g.as_):(g.hs>g.as_), pu=Math.min(g.pH,1-g.pH);
  if(underWon) chips.push(chipOk('Upset '+Math.round(pu*100)+'% chance',pu>=0.35,'Underdog won. Flagged ahead of time when the chance was 35% or more.'));
  const rk=g.rk||{}; const hr=rk.home, ar=rk.away;
  const why=(hr&&ar)?'As of that day: '+an+' offense #'+ar[0]+'/'+N+', defense #'+ar[1]+'. '+hn+' offense #'+hr[0]+', defense #'+hr[1]+'. '+(g.mt?'Model total '+g.ft+(g.book&&g.book.total?' (book '+g.book.total+')':'')+', actual '+(g.hs+g.as_)+'.':''):'';
  return '<div class="rg"><div class="rgh"><b>'+esc(an)+' @ '+esc(hn)+'</b><span class="mono">'+g.as_+'–'+g.hs+'</span><span class="badge">'+g.lg.toUpperCase()+'</span></div>'+
    '<div class="small muted">Model: '+esc(hn)+' '+sg(-g.fm)+' · '+Math.round(g.pH*100)+'% '+esc(hn)+(g.book?' · book '+(g.book.spr!=null?esc(hn)+' '+fmtLine(g.book.spr)+', ':'')+(g.book.total?'O/U '+g.book.total:''):'')+' · result: '+esc(win)+' by '+margin+'</div>'+
    '<div class="vcs">'+chips.join('')+'</div>'+fdCloseLine(g)+(why?'<div class="small muted">'+esc(why)+'</div>':'')+sgpRecapHtml(g)+'</div>';
}
function leagueOK(lg){ return S.league==='all'||S.league===lg; }
function dayShift(d,k){ return new Date(Date.parse(d+'T12:00:00Z')+k*864e5).toISOString().slice(0,10); }
function rangeHtml(days,title){
  /* the last N days before today together: every call, $1 at FanDuel, and the Overs & Unders record */
  const from=dayShift(TODAY,-days), to=dayShift(TODAY,-1);
  const all=[].concat.apply([],Object.keys(LEARN.window).filter(k=>k>=from&&k<=to).map(k=>LEARN.window[k])).filter(g=>leagueOK(g.lg));
  const ou=typeof oulRangeBoxes==='function'?oulRangeBoxes(from,to):'';
  return '<section class="game"><div class="sec"><h3>'+title+' <span class="hint">'+all.length+' games · '+mon(from)+' '+dnum(from)+' – '+mon(to)+' '+dnum(to)+'</span></h3>'+tallyHtml(dayTally(all),false,ou)+'</div></section>';
}
function reportView(date){
  const games=(LEARN.window[date]||[]).filter(g=>leagueOK(g.lg)).sort((a,b)=>a.lg.localeCompare(b.lg));
  const t=dayTally(games), oub=typeof oulDayBoxes==='function'?oulDayBoxes(date,true):'';
  const cat=S.repCat&&REPCAT[S.repCat]?((S.repCat==='ou'||S.repCat==='out')?(typeof oulRows==='function'?oulRows(date,S.repCat):''):repCatRows(games,S.repCat)):'';
  return '<section class="game"><div class="sec"><h3>'+wd(date)+' '+mon(date)+' '+dnum(date)+' · what worked <span class="hint">'+games.length+' final'+(games.length===1?'':'s')+'</span></h3>'+
    (games.length||oub?tallyHtml(t,true,oub)+cat+'<div class="small muted">Predictions use only what was known before each game. Leans compare the model with the closing line. A ✓ means the lean beat that line. Player SGPs use standard cutoffs (like 250+ passing yards or 20+ points), not that day\'s book lines, which were not saved. <b>$1 at FanDuel</b>: the net result of $1 on every call of that kind at FanDuel\'s last price before the game (a win at −150 is +$0.67, a loss −$1, a push $0). Leans are scored at FanDuel\'s own number for that side, which can differ from the closing line behind the ✓/✗. Games with no FanDuel price on file are left out of the dollars, never priced from another book. <b>Overs &amp; Unders</b>: the picks each game card showed last before its start, graded from the box score, $1 each at the FanDuel price on the card.</div>':'<div class="small muted">No games in this league on that day.</div>')+
    '</div></section>'+
    (typeof goldDayHtml==='function'?goldDayHtml(date):'')+(typeof cxDayHtml==='function'?cxDayHtml(date):'')+callsDayHtml(date)+
    (games.length?'<section class="game"><div class="sec"><h3>Game by game</h3>'+games.map(reportGame).join('')+'</div></section>':'')+
    rangeHtml(7,'Last 7 days together')+rangeHtml(30,'Last 30 days together')+callsSummaryHtml()+selfCheckHtml()+learnPanel();
}
function liveRecordHtml(){
  /* the bot's own graded record: every pre-game prediction it logs is graded when the final arrives, and the win-chance scale is nudged (never more than 15%) by how those did */
  const lv=LEARN.live; if(!lv||!lv.n) return '<div class="small muted">Bot self-check: it logs its numbers before kickoff and grades them at the final. No graded games yet; the first ones arrive after the next finals.</div>';
  const pc=x=>x==null?'n/a':Math.round(x*100)+'%';
  const per=Object.keys(LEARN.leagues).filter(leagueOK).map(k=>{ const v=LEARN.leagues[k].live; return v&&v.n?'<span class="mono">'+LGN[k]+' '+v.n+' · '+pc(v.accML)+' vs book '+pc(v.accBook)+'</span>':''; }).filter(Boolean).join(' · ');
  return '<div class="small muted"><b>Bot self-check (live, graded after each final):</b> '+lv.n+' games · winner picks '+pc(lv.accML)+', book '+pc(lv.accBook)+(lv.maeM!=null?' · margin error '+n1(lv.maeM)+' vs book '+n1(lv.maeBookM):'')+'. '+per+'</div>';
}
function learnPanel(){
  const L=LEARN.leagues; const nm=LGN;
  const pc=x=>x==null?'n/a':Math.round(x*100)+'%';
  const rows=Object.keys(L).filter(leagueOK).map(lg=>{
    const x=L[lg], s=x.summary, ln=x.leans||{};
    const lean=(k,lab)=>ln[k]?lab+' '+ln[k].hit+'/'+ln[k].n+' ('+Math.round(100*ln[k].hit/ln[k].n)+'%)'+(ln[k].n>=50&&ln[k].hit/ln[k].n<0.52?' · paused':''):'';
    const leans=[lean('spread','Spread'),lean('total','Total'),lean('mlLean','ML')].filter(Boolean).join(' · ');
    const mon_=(x.monthly||[]).map(m=>'<span class="mo" title="'+m.m+': '+m.n+' games"><i style="height:'+Math.round(m.acc*100)+'%"></i><b>'+m.m.slice(5)+'</b></span>').join('');
    return '<div class="lrow"><div class="lh"><b>'+nm[lg]+'</b><span class="muted small">'+x.n+' games learned from</span></div>'+
      '<div class="proj"><div class="kv"><div class="k">Picks winners</div><div class="v">'+pc(s.accFinal)+'</div><div class="s">book alone '+pc(s.accBook)+(s.n?' · '+s.n+' games':'')+'</div></div>'+
      '<div class="kv"><div class="k">Margin error</div><div class="v">'+(s.maeFinalM!=null?n1(s.maeFinalM):'n/a')+'</div><div class="s">book '+(s.maeBookM!=null?n1(s.maeBookM):'n/a')+'</div></div>'+
      '<div class="kv"><div class="k">Total error</div><div class="v">'+(s.maeFinalT!=null?n1(s.maeFinalT):'n/a')+'</div><div class="s">book '+(s.maeBookT!=null?n1(s.maeBookT):'n/a')+'</div></div></div>'+
      '<div class="small muted">Weight on the model vs the book: margin '+(x.blend.m==null?'n/a':Math.round(x.blend.m*100)+'%')+', total '+(x.blend.t==null?'n/a':Math.round(x.blend.t*100)+'%')+', win chance '+(x.blend.p==null?'n/a':Math.round(x.blend.p*100)+'%')+' (fitted on past games, never below 15%). Tuning changed the squared error from '+x.mse0+' to '+x.mse1+'.</div>'+
      (leans?'<div class="small muted">Lean record vs the closing line: '+esc(leans)+'. Lean types under 52% over 50+ games are switched off.</div>':'')+
      (mon_?'<div class="mos" role="img" aria-label="Winner-pick accuracy by month">'+mon_+'</div>':'')+'</div>';
  }).join('');
  const open=S.learnOpen;
  return '<section class="game"><div class="sec"><h3>How the model learns <button class="linkbtn" data-act="learn">'+(open?'Hide':'Show')+'</button></h3>'+(open?
    '<div class="small muted">Every game updates each team\'s offense and defense ratings, one game at a time, and the settings (learning rate, home edge, off-season carry-over) are re-tuned on past results. Then the model is blended with the closing line using weights fitted on past games. Today\'s lines are anchored the same way, with injuries added on top.</div>'+rows+
    liveRecordHtml()+
    '<div class="small muted">What it can and cannot do: the model is rated against the closing line over past games, and it does not call upsets reliably; the book was about as accurate as the model across the season. The honest goal is calibrated chances, not certainty.</div>'
    :'<div class="small muted">Accuracy against the closing line, lean records, and how much weight the model gets.</div>')+'</div></section>';
}

/* ---------- previews (future days) ---------- */
function previewGame(g){
  const b=g.book||{}; const N=lnOf(g.lg); const t=new Date(g.date); const tm=t.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';
  const hn=(g.names&&g.names.home)||g.home, an=(g.names&&g.names.away)||g.away; const ph=Math.round(g.pH*100);
  if(g.tbd) return '<div class="rg"><div class="rgh"><b>'+esc(g.away)+' @ '+esc(g.home)+'</b><span class="muted small">'+esc(tm)+'</span></div><div class="small muted">Teams not set yet.</div></div>';
  return '<div class="rg"><div class="rgh"><b>'+esc(an)+' @ '+esc(hn)+'</b><span class="muted small">'+esc(tm)+'</span><span class="badge">'+g.lg.toUpperCase()+'</span></div>'+
    '<div class="odds3"><div><span class="k">Book</span><span class="mono">'+(b.spr!=null?esc(g.home)+' '+fmtLine(b.spr):(b.mlH!=null?esc(g.home)+' '+fo(b.mlH):'n/a'))+'</span></div><div><span class="k">Total</span><span class="mono">'+(b.total||'n/a')+'</span></div><div><span class="k">Model</span><span class="mono">'+esc(g.home)+' '+ph+'%</span></div><div><span class="k">Proj. total</span><span class="mono">'+g.ft+'</span></div></div>'+
    (g.ctx?previewCtx(g):'')+
    (g.rk&&g.rk.home&&g.rk.away?'<div class="small muted">Learned ratings: '+esc(g.away)+' offense #'+g.rk.away[0]+'/'+N+', defense #'+g.rk.away[1]+' · '+esc(g.home)+' offense #'+g.rk.home[0]+', defense #'+g.rk.home[1]+'. Injuries are not applied until game day.</div>':'')+'</div>';
}
function previewView(date){
  const games=((LEARN.sched||{})[date]||[]).filter(g=>leagueOK(g.lg)).sort((a,b)=>a.date.localeCompare(b.date));
  return '<section class="game"><div class="sec"><h3>'+wd(date)+' '+mon(date)+' '+dnum(date)+' · preview <span class="hint">'+games.length+' game'+(games.length===1?'':'s')+'</span></h3>'+
    '<div class="small muted">Early look from the learned model and the current book lines. Player props, injury adjustments and the SGP builder open on game day.</div>'+(games.length?games.map(previewGame).join(''):'<div class="small muted">No games listed for this league.</div>')+'</div></section>';
}

/* ---------- shell ---------- */
function oddsGrid(g){
  if((g.key||g.lg)==='soccer'&&typeof socOddsGrid==='function') return socOddsGrid(g);
  const L=g.lines,a=g.teams.away,h=g.teams.home; const lgName=g.lg==='mlb'?'Run line':g.lg==='nhl'?'Puck line':g.lg==='tennis'?'Game spread':'Spread';
  const btn=(tok,top,sub)=>{ const on=inSlip(tok); return '<button class="odd'+(on?' on':'')+'" data-act="leg" data-tok="'+esc(tok)+'" aria-pressed="'+on+'"><span class="o1">'+esc(top)+'</span><span class="o2 mono">'+esc(sub)+'</span></button>'; };
  const row=(t,side)=>{
    const sp=side==='home'?L.sprHome:L.sprAway, pr=side==='home'?L.prHome:L.prAway, ml=side==='home'?L.mlHome:L.mlAway;
    const tot=side==='away'?'O '+L.total:'U '+L.total, tp=side==='away'?L.over:L.under;
    return '<div class="orow"><div class="team">'+chipOf(t)+'<div class="tn"><div class="n">'+esc(t.short)+'</div><div class="r">'+esc(t.record)+(side==='away'?' · away':' · home')+'</div></div></div>'+
      btn('g:'+g.id+':spr:'+side,sg(sp),fo(pr))+btn('g:'+g.id+':tot:'+(side==='away'?'over':'under'),tot,fo(tp))+btn('g:'+g.id+':ml:'+side,'ML',fo(ml))+'</div>';
  };
  return '<div class="ogrid"><div class="ohead"><span></span><span>'+lgName+'</span><span>Total</span><span>Money</span></div>'+row(a,'away')+row(h,'home')+'</div>';
}
/* ---------- sportsbook comparison (data/odds.json, written by the bot from the SportsGameOdds key) ---------- */
const BK_NAME={draftkings:'DraftKings',fanduel:'FanDuel',betmgm:'BetMGM',caesars:'Caesars',espnbet:'ESPN BET',bovada:'Bovada',pointsbet:'PointsBet',unibet:'Unibet',williamhill:'William Hill',fanatics:'Fanatics',betrivers:'BetRivers',hardrock:'Hard Rock',betonline:'BetOnline',mybookie:'MyBookie',fliff:'Fliff',prizepicks:'PrizePicks',underdog:'Underdog'};
const BK_LG={nfl:'NFL',nba:'NBA',mlb:'MLB',cfb:'NCAAF',cbb:'NCAAB',wnba:'WNBA',nhl:'NHL'};
/* team names: lower case, no accents, a trailing "St" is "State" ("Florida St" = "Florida State"), letters and digits only */
const bkNorm=s=>{ let x=String(s||''); try{ x=x.normalize('NFD').replace(/[\u0300-\u036f]/g,''); }catch(e){} return x.toLowerCase().trim().replace(/\bst\.?$/,'state').replace(/[^a-z0-9]/g,''); };
/* does the odds feed's home/away side match this team? The feed often has no short code and names colleges without the mascot ("Louisville"),
   so compare its name with the slate team's full name, short name and location, and its code with the slate abbreviation */
function bkTeamEq(e,side,t){ if(!t||!e) return false; const ab=bkNorm(e[side]), nm=bkNorm(e[side+'Name']);
  if(ab&&ab===bkNorm(t.abbr)) return true;
  if(!nm) return false; return nm===bkNorm(t.name)||nm===bkNorm(t.short)||(!!t.loc&&nm===bkNorm(t.loc)); }
function bkEvent(g){
  try{ const O=window.__LSDATA&&window.__LSDATA.odds; if(!O||!Array.isArray(O.events)) return null;
    if(g.oddsId) return O.events.find(e=>e.id===g.oddsId)||null;     /* tennis cards come from the feed itself */
    const lg=BK_LG[g.key||g.lg]; const gt=Date.parse(g.iso);
    return O.events.find(e=>{ if(lg&&e.league!==lg) return false; const st=Date.parse(e.start); if(isFinite(gt)&&isFinite(st)&&Math.abs(st-gt)>30*3600e3) return false;
      return bkTeamEq(e,'home',g.teams.home)&&bkTeamEq(e,'away',g.teams.away); })||null;
  }catch(e){ return null; }
}
/* the odds feed gives BetMGM and Caesars links for ONE state (New Jersey). Those pages do not open from anywhere else, so the state is swapped for yours */
const BK_STATES=[['az','Arizona'],['co','Colorado'],['ct','Connecticut'],['dc','Washington DC'],['ia','Iowa'],['il','Illinois'],['in','Indiana'],['ks','Kansas'],['ky','Kentucky'],['la','Louisiana'],['ma','Massachusetts'],['md','Maryland'],['mi','Michigan'],['nc','North Carolina'],['nh','New Hampshire'],['nj','New Jersey'],['ny','New York'],['oh','Ohio'],['pa','Pennsylvania'],['tn','Tennessee'],['va','Virginia'],['vt','Vermont'],['wv','West Virginia'],['wy','Wyoming']];
function bkState(){ let s=''; try{ s=localStorage.getItem('ls_state')||''; }catch(e){} if(!s){ try{ const tz=(Intl.DateTimeFormat().resolvedOptions()||{}).timeZone||''; if(tz==='America/Detroit') s='mi'; }catch(e){} } return BK_STATES.some(x=>x[0]===s)?s:''; }
function bkSetState(v){ try{ localStorage.setItem('ls_state',v||''); }catch(e){} }
function bkRegion(u){ const st=bkState(); if(!st||typeof u!=='string') return u;
  return u.replace(/(\/\/sports\.)[a-z]{2}(\.betmgm\.com)/i,'$1'+st+'$2').replace(/(sportsbook\.caesars\.com\/us\/)[a-z]{2}(\/)/i,'$1'+st+'$2'); }
function bkBlock(g){
  const e=bkEvent(g); if(!e||!e.main) return '';
  const M=e.main, names={}; ['ml','spread','total'].forEach(k=>Object.keys(M[k]||{}).forEach(s=>Object.keys(M[k][s].books||{}).forEach(b=>{ names[b]=1; })));
  const books=Object.keys(names).sort((x,y)=>(BK_NAME[x]||x).localeCompare(BK_NAME[y]||y)); if(!books.length) return '';
  const cell=(k,s,b,withLine)=>{ const x=M[k]&&M[k][s]&&M[k][s].books&&M[k][s].books[b]; if(!x) return '<td class="mono muted">–</td>';
    const ln=withLine&&x.line!=null?(k==='total'?(s==='over'?'O ':'U ')+x.line:sg(x.line))+' ':''; return '<td class="mono">'+ln+fo(x.odds)+'</td>'; };
  const link=b=>{ const l=bkRegion((e.eventLinks||{})[b]||''); const name=esc(BK_NAME[b]||b); return /^https:\/\//.test(l)?'<a href="'+esc(l)+'" target="_blank" rel="noopener noreferrer">'+name+'</a>':name; };
  const rows=books.map(b=>'<tr><td class="bkn">'+link(b)+'</td>'+cell('ml','away',b)+cell('ml','home',b)+cell('spread','away',b,1)+cell('spread','home',b,1)+cell('total','over',b,1)+cell('total','under',b,1)+'</tr>').join('');
  const when=window.__LSDATA.odds.generatedAt?new Date(window.__LSDATA.odds.generatedAt):null;
  return '<details class="bkbox"><summary>Sportsbook lines <span class="muted small">'+books.length+' books'+(when&&isFinite(when)?' · '+Math.max(0,Math.round((Date.now()-when)/60000))+' min old':'')+'</span></summary><div class="xscroll"><table class="bkt"><thead><tr><th>Book</th><th>'+esc(g.teams.away.abbr)+' ML</th><th>'+esc(g.teams.home.abbr)+' ML</th><th>'+esc(g.teams.away.abbr)+' spread</th><th>'+esc(g.teams.home.abbr)+' spread</th><th>Over</th><th>Under</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="small muted">Real sportsbook prices for comparison only. Practice coins only: this page cannot place a bet.</div></details>';
}
function linesTable(g){ return oddsGrid(g)+bkBlock(g); }
function safeCard(g){
  try{ return gameCard(g); }
  catch(e){ try{ console.error('Line Scout: game card failed',g&&g.id,e); }catch(_){}
    return '<div class="lserr" style="margin:8px 0"><div>Could not display one game ('+esc(((g&&g.teams&&g.teams.away&&g.teams.away.abbr)||'?')+' @ '+((g&&g.teams&&g.teams.home&&g.teams.home.abbr)||'?'))+').</div></div>'; }
}
function learnedBox(g){
  const ln=g.crossroads&&g.crossroads.learn; if(!ln) return '';
  const h=g.teams.home.abbr,a=g.teams.away.abbr; const N=g.n||lnOf(keyOf(g));
  const rk=ln.rk||{}, rkA=rk.away, rkH=rk.home; const hs=ln.leanStats||{}; const bits=[]; if(hs.spread) bits.push('spread '+hs.spread.hit+'/'+hs.spread.n); if(hs.total) bits.push('total '+hs.total.hit+'/'+hs.total.n);
  return '<details class="d lbox"><summary>Learned model vs the book ('+ln.n+' games of training)</summary><ul>'+
    '<li>Raw model margin '+esc(h)+' '+sg(-ln.baseMargin)+' from learned ratings, '+sg(-ln.injMargin)+' for injuries and context = '+sg(-ln.rawMargin)+'. Book '+sg(-ln.bookMargin)+'.</li>'+
    (ln.w?'<li>Blend: '+Math.round(ln.w.m*100)+'% model for margin, '+Math.round(ln.w.t*100)+'% for total, '+Math.round(ln.w.p*100)+'% for win chance, the rest the book. Weights come from past results.</li>':'')+
    ((rkA||rkH)?'<li>Learned ratings: '+(rkA?esc(a)+' offense #'+rkA[0]+'/'+N+', defense #'+rkA[1]:esc(a)+' not rated yet')+' · '+(rkH?esc(h)+' offense #'+rkH[0]+', defense #'+rkH[1]:esc(h)+' not rated yet')+'.</li>':'')+
    (bits.length?'<li>Past lean record vs the line: '+bits.join(', ')+'. Types under 52% are not shown as leans.</li>':'')+'</ul></details>';
}
function commNav(){
  const on=!!(typeof COMM_VIEWS!=='undefined'&&COMM_VIEWS[S.view]); const men=typeof socUnseen==='function'?socUnseen():0;
  const badge=men?'@'+men:((typeof chatNew==='function'&&chatNew())||(typeof shBadge==='function'&&shBadge())||'');
  return '<button class="nv" data-act="'+(on?'view':'comm')+'" data-k="'+esc(on?S.view:(S.comm||'profile'))+'" aria-pressed="'+on+'">'+IC.chat+'<span>Community</span>'+(badge?'<i class="nb">'+badge+'</i>':'')+'</button>';
}
function navHtml(){
  const pend=(typeof socPending==='function'&&socPending()!=null)?socPending():P.bets.filter(b=>b.status==='pending').length;
  const it=(k,ic,l,badge,dot)=>'<button class="nv" data-act="view" data-k="'+k+'" aria-pressed="'+(S.view===k)+'">'+IC[ic]+'<span>'+l+'</span>'+(badge?'<i class="nb">'+badge+'</i>':'')+(dot?'<i class="livedot" title="A game is live"></i>':'')+'</button>';
  const men=typeof socUnseen==='function'?socUnseen():0;
  return it('pre','home','Games')+it('live','live','Live',null,anyLive())+it('slips','slip','My bets',pend||'')+it('battle','swords','Battle',(typeof btPending==='function'&&btPending())||'',typeof btLiveDot==='function'&&btLiveDot())+it('board','board','Board')+commNav();
}
/* the home board: today's games, then later days under "Coming up". Yesterday's games stay out of it: the slate keeps them for ~30 h so open slips can settle, and Past (calendar) has their recaps */
function boardGames(){ return DATA.games.filter(g=>!g.ghost&&(!g.day||g.day>=TODAY)); }
function todayBody(gs){
  const now=gs.filter(g=>!g.day||g.day===TODAY), later=gs.filter(g=>g.day&&g.day>TODAY);
  if(!now.length&&!later.length) return '<section class="game"><div class="sec"><h3>No games on the board yet</h3><div class="small muted">Nothing is listed for today'+(S.league==='all'?'':' in this league')+'. The board refreshes every few minutes; pick another league or day, or check back soon.</div></div></section>';
  return now.map(safeCard).join('')+(later.length?'<div class="sec comingup"><h3>Coming up <span class="hint">'+later.length+' game'+(later.length===1?'':'s')+' on later days</span></h3></div>'+later.map(safeCard).join(''):'');
}
function render(){
  const bg=boardGames();
  const gs = bg.filter(g=>S.league==='all'||keyOf(g)===S.league);
  const counts={all:bg.length}; bg.forEach(g=>{counts[keyOf(g)]=(counts[keyOf(g)]||0)+1;});
  const ltabs=LGT.map(([k,l])=>'<button class="tab" data-act="league" data-k="'+k+'" aria-pressed="'+(S.league===k)+'">'+l+'</button>').join('');
  let body='';
  if(S.view==='pre') body = S.date===TODAY?todayBody(gs):(S.date<TODAY?reportView(S.date):previewView(S.date));
  else if(S.view==='live') body=liveView();
  else if(S.view==='slips') body=slipsView();
  else if(S.view==='board') body=boardView();
  else if(S.view==='battle') body=battleView();
  else if(S.view==='profile') body=profileView();
  else if(S.view==='shop') body=shopView();
  else if(S.view==='vault') body=vaultView();
  else body=chatView();
  if(typeof COMM_VIEWS!=='undefined'&&COMM_VIEWS[S.view]&&typeof commBar==='function') body=commBar()+body;
  const showLeague=S.view==='pre'||S.view==='live';
  const dlabel=S.date===TODAY?'Today':wd(S.date)+' '+mon(S.date)+' '+dnum(S.date);
  document.getElementById('hdr').innerHTML='<div class="hd-in"><div class="hd-row"><button class="calbtn" data-act="cal" aria-expanded="'+S.calOpen+'" aria-label="Pick a day">'+IC.cal+'<span>'+esc(dlabel)+'</span></button><h1 class="logo">LINE<b>SCOUT</b></h1>'+hdrAcctHtml()+'</div>'+
    (S.calOpen?calHtml():'')+(showLeague?'<div class="hd-tools"><div class="tabwrap"><div class="slhint"><span>Slide for more sports</span><span>‹ ›</span></div><div class="slline"><div class="slbar" data-for="ltabs" role="slider" aria-label="Slide for more sports"><i id="slthumb"></i></div>'+(S.view==='pre'?'<button class="themebtn" data-act="theme" aria-label="Switch light or dark mode">'+themeLabel()+'</button>':'')+'</div><div class="tabs" id="ltabs" role="group" aria-label="League">'+ltabs+'</div></div></div>':'')+'</div>';
  slFit();
  const homeToday=S.view==='pre'&&S.date===TODAY;
  $app.innerHTML=(homeToday&&typeof homeHtml==='function'?homeHtml(body):(homeToday?infoBlock()+(typeof goldHtml==='function'?goldHtml():'')+(typeof cxHtml==='function'?cxHtml():'')+hpHomeHtml()+(typeof botHtml==='function'?botHtml():'')+hpFold('track','Track record','',trackRecordHtml(),false):'')+body)+
    (typeof footHtml==='function'?footHtml():'<div class="foot"><div>Source: ESPN game logs (up to 15 games shown, last 10 feed the model), standings, results, live play-by-play, injury reports and DraftKings lines. Pregame numbers are a snapshot, so lines and injury news will change before game time.</div>'+
    '<div>Boost types shown are ones sportsbooks have advertised: <a href="https://www.cbssports.com/betting/news/nfl-sportsbook-boosts-promo-codes-for-week-1-best-draftkings-bet365-betmgm-betting-promotions" target="_blank" rel="noopener">CBS Sports</a>, <a href="https://www.actionnetwork.com/education/best-sportsbooks-same-game-parlays" target="_blank" rel="noopener">Action Network</a>, <a href="https://www.oddschecker.com/us/insight/football/nfl/20251020-fanduel-sportsbook-choose-your-own-reward-promotion-2x-25pp-profit-boosts-or-30pp-sgp-profit-boost-on-monday-night-football" target="_blank" rel="noopener">Oddschecker</a>, <a href="https://rg.org/bonuses/parlay-bonuses" target="_blank" rel="noopener">rg.org</a>. They are not live offers.</div>'+
    '<div>Practice money is pretend. Live scores and plays come from ESPN and can lag or contain errors. For information only. Sportsbook buttons may open partner links. Sports betting involves risk, so only stake what you can afford to lose. 21+. Help: 1-800-GAMBLER. This app is not affiliated with any sportsbook.</div></div>');
  document.getElementById('nav').innerHTML=navHtml();
  document.body.classList.toggle('vchat',S.view==='chat');
  renderSlip(); renderBank(); if(S.view==='live') afterLiveRender();
  calRefresh(); logPre(); if(typeof plLog==='function'){ try{ plLog(); }catch(e){} } if(typeof goldLog==='function'){ try{ goldLog(); }catch(e){} }
  if(typeof finalsSync==='function'){ try{ finalsSync(); }catch(e){} }
  if(typeof socAfterRender==='function') socAfterRender();
  if(typeof sbkTidy==='function'){ try{ sbkTidy(); }catch(e){} }
}

/* ---------- events for the new features ---------- */
document.addEventListener('click',function(e){
  const t=e.target.closest('[data-act]'); if(!t) return;
  const act=t.getAttribute('data-act');
  if(act==='theme'){ themeCycle(); return; }
  if(act==='cal'){ S.calOpen=!S.calOpen; render(); if(S.calOpen) calScroll(); return; }
  if(act==='date'){ S.date=t.getAttribute('data-d'); S.calOpen=false; S.view='pre'; render(); window.scrollTo(0,0); return; }
  if(act==='learn'){ S.learnOpen=!S.learnOpen; render(); return; }
  if(act==='rep-cat'){ const k=t.getAttribute('data-k'); S.repCat=S.repCat===k?null:k; const y=window.scrollY; render(); window.scrollTo(0,y); return; }
  if(act==='boost'){ const id=t.getAttribute('data-id'); S.boost=(S.boost===id)?null:id; S.slipMsg=''; S.forceSlip=true; renderSlip(); S.forceSlip=false; return; }
});
/* ---------- context factors (rest, contract/trade news, dominant opposing players) ---------- */
const CTXK={rest:'Rest',workload:'Workload',trade:'Trade',dispute:'Contract dispute',unsure:'Contract talk',extension:'Extension',cut:'Roster move'};
const fmtp=x=>(x>0?'+':x<0?'\u2212':'')+Math.abs(x).toFixed(Math.abs(x)<0.1&&x!==0?2:1);
function ctxStarText(s,N,unit){
  const c=s.cats[0]; const rk=c.rank===1?'#1':'#'+c.rank;
  return esc(s.name)+(s.pos?' ('+esc(s.pos)+')':'')+' is '+rk+' in the league in '+esc(c.label)+(c.disp?' ('+esc(String(c.disp))+')':'')+'. '+(unit==='defense'?'Their defense matchup':'Their offense matchup')+' rank is #'+s.rank+'/'+N+'.';
}
function ctxSide(g,side){
  const cx=g.crossroads.ctx[side], t=g.teams[side], o=g.teams[side==='home'?'away':'home']; const N=g.n||lnOf(keyOf(g));
  const items=(cx.items||[]).map(i=>'<li><span class="ctxk '+esc(i.kind)+'">'+esc(CTXK[i.kind]||i.kind)+'</span> '+esc(i.text)+' <b class="mono">'+fmtp(i.pts)+'</b>'+(i.date?' <span class="muted small">'+esc(i.src||'')+' · '+esc(i.date)+'</span>':'')+'</li>').join('');
  const stars=(cx.stars||[]).map(s=>'<li><span class="ctxk star">Their star</span> '+ctxStarText(s,N,s.unit)+' Effect on '+esc(t.abbr)+': <b class="mono">'+fmtp(s.pts)+'</b></li>').join('');
  const net=-(cx.off+cx.deff);
  return '<div class="ctxs"><div class="ctxh"><b>'+esc(t.abbr)+'</b> <span class="muted small">net on margin</span> <b class="mono">'+fmtp(net)+'</b></div>'+((items||stars)?'<ul>'+items+stars+'</ul>':'<div class="small muted">Nothing notable.</div>')+'</div>';
}
function ctxBox(g){
  const cx=g.crossroads.ctx; if(!cx) return '';
  const n=(cx.away.items||[]).length+(cx.home.items||[]).length+(cx.away.stars||[]).length+(cx.home.stars||[]).length;
  const sum=g.teams.away.abbr+' '+fmtp(-(cx.away.off+cx.away.deff))+', '+g.teams.home.abbr+' '+fmtp(-(cx.home.off+cx.home.deff));
  return '<details class="d ctxbox"'+(n?' open':'')+'><summary>Context: rest, contract and trade news, star players ('+esc(sum)+')</summary>'+ctxSide(g,'away')+ctxSide(g,'home')+
    '<div class="small muted">Small judgment weights (capped near one point per team), not learned from past games. Rest and workload come from the schedule and game logs. Contract and trade items come from ESPN news and league transaction feeds and are only counted when a named player is involved. A team facing a star gets credit or blame depending on how strong its matching unit is: a weak defense gives up more to a dominant scorer than an elite one does.</div></details>';
}
function previewCtx(g){
  const cx=g.ctx; if(!cx) return '';
  const side=(ab,c)=>{ const bits=[]; (c.items||[]).slice(0,2).forEach(i=>bits.push(esc(CTXK[i.kind]||i.kind)+': '+esc(i.text.length>70?i.text.slice(0,68)+'…':i.text)+' ('+fmtp(i.pts)+')')); (c.stars||[]).slice(0,1).forEach(s=>bits.push('facing '+esc(s.name)+', #'+s.rank+' in '+esc(s.cat)+' ('+fmtp(s.pts)+')')); return bits.length?'<div class="small muted"><b>'+esc(ab)+'</b> '+bits.join(' · ')+'</div>':''; };
  const a=side(g.away,cx.away), h=side(g.home,cx.home);
  return (a||h)?'<div class="ctxp">'+a+h+'</div>':'';
}

/* ---------- light / dark mode (auto follows the phone) and the sports slider bar ---------- */
function themeGet(){ try{ return localStorage.getItem('ls_theme')||'auto'; }catch(e){ return 'auto'; } }
function themeApply(m){ const r=document.documentElement; if(m==='light'||m==='dark') r.setAttribute('data-theme',m); else r.removeAttribute('data-theme'); }
function themeLabel(){ const m=themeGet(); return m==='dark'?'🌙 Dark':m==='light'?'☀️ Light':'◐ Auto'; }
function themeCycle(){ const m=themeGet(); const n=m==='auto'?'light':m==='light'?'dark':'auto'; try{ localStorage.setItem('ls_theme',n); }catch(e){} themeApply(n); const b=document.querySelector('.themebtn'); if(b) b.textContent=themeLabel(); }
themeApply(themeGet());
function slSyncAll(){ document.querySelectorAll('.slbar[data-for]').forEach(function(b){ const t=document.getElementById(b.getAttribute('data-for')), th=b.firstElementChild; if(!t||!th) return; const w=Math.max(0.2,Math.min(1,t.clientWidth/Math.max(1,t.scrollWidth))); th.style.width=(w*100)+'%'; const max=t.scrollWidth-t.clientWidth; th.style.left=(max>0?(t.scrollLeft/max)*(100-w*100):0)+'%'; b.classList.toggle('flat',max<=2); }); }
function slFit(){ slSyncAll(); }
document.addEventListener('scroll',function(e){ if(e.target&&e.target.id) slSyncAll(); },true);
/* every slider bar can be touched or dragged: the thumb follows the finger and scrolls the strip it belongs to */
(function(){ let cur=null;
  function move(e){ if(!cur) return; const t=document.getElementById(cur.getAttribute('data-for')); if(!t) return; const r=cur.getBoundingClientRect(), th=cur.firstElementChild; const tw=th?th.getBoundingClientRect().width:0; const span=Math.max(1,r.width-tw); const f=Math.max(0,Math.min(1,(e.clientX-r.left-tw/2)/span)); t.scrollLeft=f*(t.scrollWidth-t.clientWidth); slSyncAll(); if(e.cancelable) e.preventDefault(); }
  document.addEventListener('pointerdown',function(e){ const b=e.target.closest&&e.target.closest('.slbar[data-for]'); if(!b) return; cur=b; b.classList.add('drag'); try{ b.setPointerCapture(e.pointerId); }catch(_){} move(e); },true);
  document.addEventListener('pointermove',move,true);
  function up(){ if(cur){ cur.classList.remove('drag'); cur=null; } }
  document.addEventListener('pointerup',up,true); document.addEventListener('pointercancel',up,true);
})();
window.addEventListener('resize',slFit);

/* Book-only cards (tennis): there is no ratings model, so Crossroads shows what the sportsbook says instead of an offense-vs-defense matchup */
function bookOnlyBox(g){
  if((g.key||g.lg)==='soccer'&&typeof socBookBox==='function') return socBookBox(g);
  const cr=g.crossroads, a=g.teams.away, h=g.teams.home, L=g.lines;
  return '<div class="sec"><h3>The market <span class="hint">sportsbook consensus</span></h3>'+
    '<div class="proj">'+
      '<div class="kv"><div class="k">'+esc(h.short||h.abbr)+' win chance</div><div class="v">'+pct(cr.pHome)+'</div><div class="s">book, no vig</div></div>'+
      '<div class="kv"><div class="k">'+esc(a.short||a.abbr)+' win chance</div><div class="v">'+pct(1-cr.pHome)+'</div><div class="s">book, no vig</div></div>'+
      '<div class="kv"><div class="k">Game total</div><div class="v">'+n1(L.total)+'</div><div class="s">expected games</div></div>'+
    '</div><div class="small muted">'+esc(g.note||'Book lines only. There is no ratings model for this sport.')+'</div></div>';
}

/* ---------- FanDuel is the main book: the name shown wherever its lines are used. Official artwork goes in icons/fanduel.svg (or .png); until then the name is shown as text ---------- */
function fdMark(){ return '<span class="fdmk" title="FanDuel lines"><img class="fdimg" src="icons/fanduel.svg" alt=""><b>FanDuel</b></span>'; }
document.addEventListener('error',function(e){ const t=e.target; if(t&&t.tagName==='IMG'&&t.classList&&t.classList.contains('fdimg')) t.style.display='none'; },true);
function linesSrcHtml(g){
  const s=(g.lines&&g.lines.src)||{}; const n=['ml','spr','tot'].filter(k=>s[k]==='FanDuel').length;
  if(n===3) return fdMark()+' lines';
  if(n>0) return fdMark()+' lines, DraftKings for the rest';
  return 'DraftKings via ESPN <span class="small muted">(FanDuel has not posted this game yet)</span>';
}
