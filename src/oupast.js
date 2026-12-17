/* ================= Overs & Unders on past days: how the picks each game card showed did =================
   tools/ou_snap.py writes down each card's Overs & Unders (top 2 overs, top 2 unders, the game-total lean) on every bot run until the game
   starts, so the record holds the last picks the card showed. engine/oulog.py grades them from the finals (a player who did not play is a void,
   as at FanDuel) and writes data/oulog.json, which this file loads the first time a past day is opened. $1 on each pick at the FanDuel price
   the card showed. */
const OUL={d:null,busy:false,at:0,err:false};
function oulLoad(){
  if(OUL.busy||(OUL.d&&Date.now()-OUL.at<10*60e3)||(OUL.err&&Date.now()-OUL.at<60e3)) return;
  OUL.busy=true;
  const v=(window.__LSDATA&&window.__LSDATA.meta&&window.__LSDATA.meta.generatedAt)||Date.now();
  fetch('data/oulog.json?v='+encodeURIComponent(v),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{
    OUL.busy=false; OUL.at=Date.now(); OUL.err=!(d&&d.days);
    if(d&&d.days){ const was=OUL.d; OUL.d=d; if(S.view==='pre'&&S.date<TODAY&&(!was||was.at!==d.at)){ const y=window.scrollY; render(); window.scrollTo(0,y); } }
  }).catch(()=>{ OUL.busy=false; OUL.at=Date.now(); OUL.err=true; });
}
const oulFirst=()=>{ const k=Object.keys((OUL.d&&OUL.d.days)||{}).sort(); return k[0]||null; };
/* the card entries of days from..to (inclusive), this league only */
function oulGames(from,to){
  const D=(OUL.d&&OUL.d.days)||{}, out=[];
  Object.keys(D).sort().forEach(d=>{ if(d<from||d>to) return; D[d].forEach(g=>{ if(leagueOK(g.key||g.lg)) out.push(g); }); });
  return out;
}
function oulTally(games){
  const z=()=>({w:0,l:0,v:0,wait:0,ow:0,ol:0,uw:0,ul:0,net:0,n:0});
  const t={ou:z(),tl:z(),games:games.length};
  const add=(u,l)=>{ if(!l.r){ u.wait++; return; } if(l.r==='V'){ u.v++; return; } const w=l.r==='W';
    if(w) u.w++; else u.l++; if(l.d==='o'){ if(w) u.ow++; else u.ol++; } else { if(w) u.uw++; else u.ul++; }
    if(l.n!=null){ u.n++; u.net+=l.n; } };
  games.forEach(g=>{ (g.legs||[]).forEach(l=>add(t.ou,l)); if(g.tl) add(t.tl,g.tl); });
  t.ou.net=Math.round(t.ou.net*100)/100; t.tl.net=Math.round(t.tl.net*100)/100;
  return t;
}
/* the two tally boxes (inside the day's .proj grid): the card's over/under rows, and its game-total lean */
function oulBoxes(t,sel,note){
  const box=(k,lab,u,sub)=>{
    const a=(u.w+u.l)?u.w+'/'+(u.w+u.l):'–';
    const s=[sub,u.v?u.v+' void':'',u.wait?u.wait+' waiting on finals':''].filter(Boolean).join(' · ');
    const usdL=u.n?'<div class="s usd '+(u.net>0?'ok':u.net<0?'bad':'')+'">$1 × '+u.n+' at FanDuel: <b>'+usd(u.net)+'</b></div>':'';
    return sel?'<button class="kv kvb'+(S.repCat===k?' on':'')+'" data-act="rep-cat" data-k="'+k+'" aria-pressed="'+(S.repCat===k)+'"><div class="k">'+lab+'</div><div class="v">'+a+'</div>'+(s?'<div class="s">'+s+'</div>':'')+usdL+'<div class="s kvtap">'+(S.repCat===k?'Hide the list':'Tap to see each one')+'</div></button>'
      :'<div class="kv"><div class="k">'+lab+'</div><div class="v">'+a+'</div>'+(s?'<div class="s">'+s+'</div>':'')+usdL+'</div>';
  };
  if(!OUL.d) return '<div class="kv"><div class="k">Overs &amp; Unders</div><div class="v">…</div><div class="s">'+(OUL.err?'could not load the record; it tries again in a minute':'loading the record')+'</div></div>';
  if(!t.games) return note?'<div class="kv"><div class="k">Overs &amp; Unders</div><div class="v">–</div><div class="s">'+note+'</div></div>':'';
  return box('ou','Overs &amp; Unders',t.ou,'▲ overs '+t.ou.ow+'-'+t.ou.ol+' · ▼ unders '+t.ou.uw+'-'+t.ou.ul)+
    ((t.tl.w+t.tl.l+t.tl.v+t.tl.wait)?box('out','O/U game-total leans',t.tl,'the card\'s "leans over / under"'):'');
}
function oulDayBoxes(date,sel){
  oulLoad();
  const f=oulFirst(), gs=oulGames(date,date);
  return oulBoxes(oulTally(gs),sel,f&&date<f?'not recorded yet (the record starts '+mon(f)+' '+dnum(f)+')':'no Overs & Unders picks that day');
}
function oulRangeBoxes(from,to){ oulLoad(); return oulBoxes(oulTally(oulGames(from,to)),false,''); }
/* the list behind a tapped box: every pick of that day, game by game, right or wrong */
function oulWhat(l){
  if(l.r==='V') return typeof l.x==='string'?'void: '+l.x:'push';
  if(l.x==null) return '';
  return (l.k==='prop'?'had ':l.k==='tt'?'team scored ':'scored ')+l.x;
}
function oulRows(date,k){
  const gs=oulGames(date,date); const rows=[]; let w=0,lo=0;
  gs.forEach(g=>{
    const legs=k==='out'?(g.tl?[g.tl]:[]):(g.legs||[]);
    legs.forEach(l=>{
      const st=l.r==='W'?'ok':l.r==='L'?'bad':'', mk=l.r==='W'?'✓':l.r==='L'?'✗':l.r==='V'?'–':'…'; if(l.r==='W') w++; else if(l.r==='L') lo++;
      const sc=g.score&&g.score[0]!=null?' · final '+esc(String(g.score[0]))+'–'+esc(String(g.score[1])):'';
      const what=oulWhat(l);
      const fd='<span class="small rcfd oufd '+(l.n>0?'okc':l.n<0?'badc':'')+'">FanDuel '+fo(l.o)+' · app '+Math.round((l.p||0)*100)+'%'+(l.proj!=null?' · model '+n1(l.proj):'')+(what?' · '+esc(what):'')+(l.r&&l.n!=null?' · $1 → '+usd(l.n):l.r?'':' · waiting on the final')+'</span>';
      rows.push('<div class="rcr ourc '+st+'"><span class="rcm">'+mk+'</span><span class="rcl"><b>'+(l.d==='o'?'▲ ':'▼ ')+esc(l.lab)+'</b><span class="small muted">'+esc(g.game||'')+sc+'</span>'+fd+(l.why?'<span class="small muted">'+esc(l.why)+'</span>':'')+'</span><span class="badge">'+esc(String(g.key||g.lg||'').toUpperCase())+'</span></div>');
    });
  });
  const u=oulTally(gs)[k==='out'?'tl':'ou'];
  return '<div class="rcl-box"><div class="rch"><b>'+(k==='out'?'O/U game-total leans':'Overs &amp; Unders')+'</b><span class="small"><span class="okc">'+w+' right</span> · <span class="badc">'+lo+' wrong</span>'+(u.v?' · '+u.v+' void':'')+'</span></div>'+
    (u.n?'<div class="small rcusd">$1 on each at the FanDuel price the card showed: staked $'+u.n+', back $'+(u.n+u.net).toFixed(2)+' → <b class="'+(u.net>0?'okc':u.net<0?'badc':'')+'">'+usd(u.net)+'</b> ('+u.w+'-'+u.l+(u.v?'; '+u.v+' void, refunded':'')+')</div>':'')+
    (rows.length?rows.join(''):'<div class="small muted">None that day.</div>')+
    '<div class="small muted">The picks the game card showed last before the game started: the top 2 overs and top 2 unders, and the game-total lean when the card leaned one way. A player who did not play is a void, as at FanDuel.</div></div>';
}
try{ if(window.__LS) window.__LS.oul={load:oulLoad,tally:oulTally,games:oulGames,get d(){ return OUL.d; }}; }catch(e){}
