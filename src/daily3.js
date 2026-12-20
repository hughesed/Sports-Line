/* ================= Scout's Daily 3 (2026-12-20) =================
   Three researched bets a day, picked by a scheduled Claude session around 8 AM ET (ESPN, injury reports, news, matchups, trends, FanDuel's own
   price from data/odds.json). Not the -300/-400 "safe" legs: each pick has to beat FanDuel's price by our own estimate (edge), at roughly -200 to +200.
   A second session at ~7 AM ET grades yesterday's three from the box scores, writes what it learned into research/daily3_playbook.md and changes
   the rules there. This file only shows data/daily3.json: today's three, the record, every past day. Practice only. */
const D3={open:{past:false}};
function d3Data(){ try{ const d=window.__LSDATA&&window.__LSDATA.d3; return d&&Array.isArray(d.days)?d:null; }catch(e){ return null; } }
function d3EtDate(t){ try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(t?new Date(t):new Date()); }catch(e){ return new Date().toISOString().slice(0,10); } }
function d3Time(iso){ try{ return new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'})+' ET'; }catch(e){ return ''; } }
function d3Pay(o){ o=+o; if(!isFinite(o)||o===0) return null; return o>0?o/100:100/(-o); }
function d3Imp(o){ o=+o; if(!isFinite(o)||o===0) return null; return o<0?(-o)/(-o+100):100/(o+100); }
function d3Am(o){ o=+o; return isFinite(o)?(o>0?'+'+o:String(o)):''; }
/* $10 on every graded pick at the FanDuel price that was posted */
function d3Sum(days){ const t={w:0,l:0,p:0,n:0,net:0,risk:0,wait:0}; days.forEach(d=>(d.picks||[]).forEach(p=>{ const r=p.result;
  if(r==='W'){ const x=d3Pay(p.odds); if(x==null) return; t.w++; t.n++; t.net+=10*x*(p.units||1); t.risk+=10*(p.units||1); }
  else if(r==='L'){ t.l++; t.n++; t.net-=10*(p.units||1); t.risk+=10*(p.units||1); }
  else if(r==='P'||r==='V') t.p++; else t.wait++; })); t.net=Math.round(t.net*100)/100; return t; }
function d3SumTxt(t,lab){ if(!t.n) return '<span class="d3st"><b>'+esc(lab)+'</b> no graded picks yet</span>';
  const roi=t.risk?Math.round(100*t.net/t.risk):0;
  return '<span class="d3st"><b>'+esc(lab)+'</b> '+t.w+'-'+t.l+(t.p?'-'+t.p:'')+' · '+Math.round(100*t.w/t.n)+'% · <span class="'+(t.net>=0?'okc':'badc')+'">'+(t.net>=0?'+':'−')+'$'+Math.abs(t.net).toFixed(2)+'</span> on $10 each · ROI '+(roi>=0?'+':'')+roi+'%</span>'; }
function d3Badge(r){ return r==='W'?'<span class="d3r w">Won</span>':r==='L'?'<span class="d3r l">Lost</span>':r==='P'?'<span class="d3r p">Push</span>':r==='V'?'<span class="d3r p">Void</span>':'<span class="d3r q">Pending</span>'; }
function d3PickHtml(p,full){
  const imp=d3Imp(p.odds), ch=p.prob!=null?+p.prob:null, edge=ch!=null&&imp!=null?Math.round((ch-imp)*1000)/10:null;
  const why=(p.why||[]).slice(0,6).map(x=>'<li>'+esc(x)+'</li>').join('');
  const src=(p.sources||[]).filter(s=>s&&s.u&&/^https:\/\//.test(s.u)).slice(0,6).map(s=>'<a href="'+esc(s.u)+'" target="_blank" rel="noopener">'+esc(s.t||'source')+'</a>').join(' · ');
  const link=p.link&&/^https:\/\/(sportsbook|[a-z]+\.sportsbook)\.fanduel\.com\//.test(p.link)?'<a class="d3fd" href="'+esc(p.link)+'" target="_blank" rel="noopener">Open on FanDuel ›</a>':'';
  const x=p.result==='W'?d3Pay(p.odds):null;
  const money=p.result==='W'&&x!=null?'<span class="okc">+$'+(10*x*(p.units||1)).toFixed(2)+'</span>':p.result==='L'?'<span class="badc">−$'+(10*(p.units||1)).toFixed(2)+'</span>':'';
  return '<div class="d3p'+(p.result==='W'?' won':p.result==='L'?' lost':'')+'">'+
    '<div class="d3h"><span class="d3n">'+esc(String(p.rank||''))+'</span><span class="d3m"><span class="d3lg">'+esc(String(p.league||'').toUpperCase())+'</span> '+esc(p.game||'')+(p.start?' <span class="muted small">· '+esc(d3Time(p.start))+'</span>':'')+'</span>'+d3Badge(p.result)+'</div>'+
    '<div class="d3bet"><b>'+esc(p.bet||'')+'</b> <span class="mono d3o">'+esc(d3Am(p.odds))+'</span>'+(p.units&&p.units!==1?' <span class="d3u">'+esc(String(p.units))+'u</span>':'')+'</div>'+
    '<div class="small d3nums">'+(ch!=null?'Our chance <b>'+Math.round(ch*100)+'%</b>':'')+(imp!=null?' · FanDuel implies '+Math.round(imp*100)+'%':'')+(edge!=null?' · edge <b class="'+(edge>=0?'okc':'badc')+'">'+(edge>=0?'+':'')+edge+' pts</b>':'')+(p.conf?' · confidence '+esc(String(p.conf)):'')+'</div>'+
    (p.final?'<div class="small"><b>Final:</b> '+esc(p.final)+(money?' · '+money:'')+'</div>':'')+
    (full&&why?'<ul class="d3why">'+why+'</ul>':'')+
    (full&&p.risk?'<div class="small d3risk"><b>What beats it:</b> '+esc(p.risk)+'</div>':'')+
    (full&&p.lesson?'<div class="small d3les"><b>Lesson:</b> '+esc(p.lesson)+'</div>':'')+
    (full&&(src||link)?'<div class="small d3src">'+src+(src&&link?' · ':'')+link+'</div>':'')+
  '</div>';
}
function d3Today(){ const D=d3Data(); if(!D) return null; const td=d3EtDate(); return D.days.find(d=>d.date===td)||null; }
function d3Html(){
  const D=d3Data();
  const head='<div class="d3hd"><b>🎯 Scout\'s Daily 3</b><span class="small muted">Three researched bets, posted about 8 AM ET · graded and reviewed at 7 AM</span></div>';
  if(!D) return '<section class="game d3"><div class="sec">'+head+'<div class="small muted">The first Daily 3 posts tomorrow around 8 AM ET.</div></div></section>';
  const td=d3EtDate(), days=D.days.slice().sort((a,b)=>a.date<b.date?1:-1);
  const today=days.find(d=>d.date===td), past=days.filter(d=>d.date<td);
  const all=d3Sum(days), wk=d3Sum(days.filter(d=>d.date>d3EtDate(Date.now()-7*864e5)));
  let h=head+'<div class="d3rec">'+d3SumTxt(all,'All time')+d3SumTxt(wk,'Last 7 days')+'</div>';
  if(today&&(today.picks||[]).length){
    h+=(today.note?'<div class="small d3note">'+esc(today.note)+'</div>':'')+today.picks.map(p=>d3PickHtml(p,true)).join('');
  } else {
    const y=past[0];
    h+='<div class="small muted d3wait">Today\'s three post around 8 AM ET'+(today&&today.note?': '+esc(today.note):'.')+'</div>';
    if(y) h+='<div class="small"><b>Last posted ('+esc(y.date)+')</b></div>'+(y.picks||[]).map(p=>d3PickHtml(p,true)).join('')+(y.review?'<div class="small d3les"><b>Morning review:</b> '+esc(y.review)+'</div>':'');
  }
  if(past.length){
    const rows=past.slice(0,30).map(d=>{ const s=d3Sum([d]);
      return '<details class="d3day"><summary><b>'+esc(d.date)+'</b> · '+(s.n?s.w+'-'+s.l+(s.p?'-'+s.p:'')+' · <span class="'+(s.net>=0?'okc':'badc')+'">'+(s.net>=0?'+':'−')+'$'+Math.abs(s.net).toFixed(2)+'</span>':(s.wait?'waiting on finals':'no picks'))+'</summary>'+
        (d.picks||[]).map(p=>d3PickHtml(p,true)).join('')+(d.review?'<div class="small d3les"><b>Morning review:</b> '+esc(d.review)+'</div>':'')+'</details>'; }).join('');
    h+='<details class="d3past"'+(D3.open.past?' open':'')+'><summary class="small"><b>Past days</b> ('+past.length+')</summary>'+rows+'</details>';
  }
  if(D.rules) h+='<details class="d3how"><summary class="small">How the three are picked</summary><div class="small">'+esc(D.rules)+'</div></details>';
  h+='<div class="small muted d3fine">Practice picks, not advice and not a guarantee. $10 figures use the FanDuel price posted with each pick.</div>';
  return '<section class="game d3"><div class="sec">'+h+'</div></section>';
}
/* one-line teaser for the Games tab */
function d3Teaser(){ const t=d3Today(); if(!t||!(t.picks||[]).length) return '';
  const s=d3Sum([t]); const done=s.n+(t.picks.filter(p=>p.result==='P'||p.result==='V').length);
  return '<button class="hteaser d3teaser" data-act="htab" data-k="picks"><span><b>🎯 Today\'s Daily 3</b><br><span class="small">'+t.picks.map(p=>esc(p.bet)+' <span class="mono">'+esc(d3Am(p.odds))+'</span>').join(' · ')+(done?' · '+s.w+'-'+s.l+' so far':'')+'</span></span><span class="go">See why ›</span></button>'; }
try{ if(window.__LS) window.__LS.d3={data:d3Data,html:d3Html,sum:d3Sum}; }catch(e){}
