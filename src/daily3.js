/* ================= Scout's Daily 3 parlay (2026-12-20; three tabs since 2026-12-26: moneyline, 3 pointers, overs & unders) =================
   One researched 3-leg parlay a day (one bet slip), picked by a scheduled Claude session around 11 AM ET (ESPN, injury reports, news, matchups,
   trends, FanDuel's own price per leg from data/odds.json). Each leg has to beat FanDuel's price by our own estimate (edge); legs come from
   3 different games. A second session at ~10 AM ET grades yesterday's slip from the box scores, writes what it learned into
   research/daily3_playbook.md and changes the rules there. This file only shows data/daily3.json: today's slip, the record, every past day.
   Slip math: parlay price = product of the legs' decimal FanDuel odds (or day.parlay.odds when FanDuel's own slip price was recorded);
   a pushed / void leg drops out and the price is recomputed from the rest; any lost leg loses the slip. Practice only. */
const D3={open:{past:false}};
function d3Data(){ try{ const d=window.__LSDATA&&window.__LSDATA.d3; return d&&Array.isArray(d.days)?d:null; }catch(e){ return null; } }
function d3EtDate(t){ try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(t?new Date(t):new Date()); }catch(e){ return new Date().toISOString().slice(0,10); } }
function d3Time(iso){ try{ return new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'})+' ET'; }catch(e){ return ''; } }
function d3Dec(o){ o=+o; if(!isFinite(o)||o===0) return null; return o>0?1+o/100:1+100/(-o); }
function d3Imp(o){ o=+o; if(!isFinite(o)||o===0) return null; return o<0?(-o)/(-o+100):100/(o+100); }
function d3Am(o){ o=+o; return isFinite(o)?(o>0?'+'+o:String(o)):''; }
function d3DecAm(d){ if(!(d>1)) return null; return d>=2?Math.round((d-1)*100):Math.round(-100/(d-1)); }
/* the slip: price, chances, result, $10 result */
function d3Slip(day){
  const ls=(day&&day.picks)||[]; if(!ls.length) return null;
  let dec=1, decLive=1, pr=1, imp=1, ok=true, lost=false, wait=false, live=0;
  ls.forEach(p=>{ const d=d3Dec(p.odds), i=d3Imp(p.odds); if(d==null){ ok=false; return; } dec*=d; imp*=i; pr*=(p.prob!=null?+p.prob:i);
    if(p.result==='L') lost=true; else if(p.result==='W'){ decLive*=d; live++; } else if(p.result==='P'||p.result==='V'){} else { wait=true; decLive*=d; live++; } });
  if(!ok) return null;
  const fixed=day.parlay&&isFinite(+day.parlay.odds)&&+day.parlay.odds!==0?+day.parlay.odds:null;
  const anyPV=ls.some(p=>p.result==='P'||p.result==='V');
  const payDec=fixed!=null&&!anyPV?d3Dec(fixed):(anyPV?decLive:dec), price=fixed!=null&&!anyPV?fixed:d3DecAm(payDec);
  const stake=10*((day.parlay&&+day.parlay.units)||1);
  let res=null, net=null;
  if(lost){ res='L'; net=-stake; }
  else if(!wait){ if(live===0){ res='P'; net=0; } else { res='W'; net=Math.round(stake*(payDec-1)*100)/100; } }
  return {price:price, payDec:payDec, pr:pr, imp:imp, edge:Math.round((pr-imp)*1000)/10, res:res, net:net, stake:stake, n:ls.length, won:ls.filter(p=>p.result==='W').length};
}
function d3Sum(days){ const t={w:0,l:0,p:0,n:0,net:0,risk:0,wait:0,legW:0,legL:0}; days.forEach(d=>{ const s=d3Slip(d); if(!s) return;
  (d.picks||[]).forEach(p=>{ if(p.result==='W') t.legW++; else if(p.result==='L') t.legL++; });
  if(s.res==='W'){ t.w++; t.n++; t.net+=s.net; t.risk+=s.stake; } else if(s.res==='L'){ t.l++; t.n++; t.net+=s.net; t.risk+=s.stake; } else if(s.res==='P') t.p++; else t.wait++; });
  t.net=Math.round(t.net*100)/100; return t; }
function d3SumTxt(t,lab){ if(!t.n) return '<span class="d3st"><b>'+esc(lab)+'</b> no graded slips yet</span>';
  const roi=t.risk?Math.round(100*t.net/t.risk):0, legs=t.legW+t.legL;
  return '<span class="d3st"><b>'+esc(lab)+'</b> slips '+t.w+'-'+t.l+(t.p?'-'+t.p:'')+' · <span class="'+(t.net>=0?'okc':'badc')+'">'+(t.net>=0?'+':'−')+'$'+Math.abs(t.net).toFixed(2)+'</span> on $10 each · ROI '+(roi>=0?'+':'')+roi+'%'+(legs?' · legs '+t.legW+'-'+t.legL+' ('+Math.round(100*t.legW/legs)+'%)':'')+'</span>'; }
function d3Badge(r,big){ const c=big?' big':''; return r==='W'?'<span class="d3r w'+c+'">'+(big?'Slip won':'Hit')+'</span>':r==='L'?'<span class="d3r l'+c+'">'+(big?'Slip lost':'Missed')+'</span>':r==='P'?'<span class="d3r p'+c+'">Push</span>':r==='V'?'<span class="d3r p'+c+'">Void</span>':'<span class="d3r q'+c+'">Pending</span>'; }
function d3LegHtml(p){
  const imp=d3Imp(p.odds), ch=p.prob!=null?+p.prob:null, edge=ch!=null&&imp!=null?Math.round((ch-imp)*1000)/10:null;
  const why=(p.why||[]).slice(0,6).map(x=>'<li>'+esc(x)+'</li>').join('');
  const src=(p.sources||[]).filter(s=>s&&s.u&&/^https:\/\//.test(s.u)).slice(0,6).map(s=>'<a href="'+esc(s.u)+'" target="_blank" rel="noopener">'+esc(s.t||'source')+'</a>').join(' · ');
  const link=p.link&&/^https:\/\/(sportsbook|[a-z]+\.sportsbook)\.fanduel\.com\//.test(p.link)?'<a class="d3fd" href="'+esc(p.link)+'" target="_blank" rel="noopener">Add leg on FanDuel ›</a>':'';
  return '<div class="d3p'+(p.result==='W'?' won':p.result==='L'?' lost':'')+'">'+
    '<div class="d3h"><span class="d3n">'+esc(String(p.rank||''))+'</span><span class="d3m"><span class="d3lg">'+esc(String(p.league||'').toUpperCase())+'</span> '+esc(p.game||'')+(p.start?' <span class="muted small">· '+esc(d3Time(p.start))+'</span>':'')+'</span>'+d3Badge(p.result)+'</div>'+
    '<div class="d3bet"><b>'+esc(p.bet||'')+'</b> <span class="mono d3o">'+esc(d3Am(p.odds))+'</span></div>'+
    '<div class="small d3nums">'+(ch!=null?'Our chance <b>'+Math.round(ch*100)+'%</b>':'')+(imp!=null?' · FanDuel implies '+Math.round(imp*100)+'%':'')+(edge!=null?' · edge <b class="'+(edge>=0?'okc':'badc')+'">'+(edge>=0?'+':'')+edge+' pts</b>':'')+'</div>'+
    (p.final?'<div class="small"><b>Final:</b> '+esc(p.final)+'</div>':'')+
    (why?'<details class="d3more"><summary class="small">Why this leg</summary><ul class="d3why">'+why+'</ul>'+(p.risk?'<div class="small d3risk"><b>What beats it:</b> '+esc(p.risk)+'</div>':'')+(src?'<div class="small d3src">'+src+'</div>':'')+'</details>':'')+
    (p.lesson?'<div class="small d3les"><b>Lesson:</b> '+esc(p.lesson)+'</div>':'')+
    (link?'<div class="small">'+link+'</div>':'')+
  '</div>';
}
function d3SlipHtml(day){
  const s=d3Slip(day); if(!s) return '';
  const pay=s.payDec>1?Math.round(s.stake*(s.payDec-1)*100)/100:null;
  return '<div class="d3slip'+(s.res==='W'?' won':s.res==='L'?' lost':'')+'">'+
    '<div class="d3sh"><span><b>'+s.n+'-leg parlay</b> <span class="mono d3so">'+esc(d3Am(s.price))+'</span></span>'+d3Badge(s.res,true)+'</div>'+
    '<div class="small d3nums">Our chance all '+s.n+' hit <b>'+Math.round(s.pr*100)+'%</b> · FanDuel implies '+Math.round(s.imp*100)+'% · edge <b class="'+(s.edge>=0?'okc':'badc')+'">'+(s.edge>=0?'+':'')+s.edge+' pts</b></div>'+
    '<div class="small">$'+s.stake+' to win <b>$'+(pay!=null?pay.toFixed(2):'?')+'</b>'+(s.res==='W'?' · <span class="okc">+$'+s.net.toFixed(2)+'</span>':s.res==='L'?' · <span class="badc">−$'+s.stake.toFixed(2)+'</span> ('+s.won+' of '+s.n+' legs hit)':'')+'</div>'+
    (day.note?'<div class="small d3note">'+esc(day.note)+'</div>':'')+
    '<div class="d3legs">'+(day.picks||[]).map(d3LegHtml).join('')+'</div>'+
    ((day.picks||[]).some(p=>p.link)?'<div class="small muted">FanDuel: tap "Add leg" on each of the '+s.n+' legs to build the one slip, then bet it as a parlay.</div>':'')+
    (day.review?'<div class="small d3les"><b>Morning review:</b> '+esc(day.review)+'</div>':'')+
  '</div>';
}
function d3Today(){ const D=d3Data(); if(!D) return null; const td=d3EtDate(); return D.days.find(d=>d.date===td)||null; }
/* three slips a day since 2026-12-26 (Eddie): Daily 3 = moneyline parlay of 3 teams (day.picks), 3 Pointers = NBA 3-pointers-made props
   (day.threes.picks), Overs & Unders = game totals or player props (day.ou.picks). Each is one 3-leg parlay with its own record.
   Days before 2026-12-26 keep their old prop/alt-line slips under the Daily 3 tab. */
const D3K=[['ml','🎯 Daily 3','moneyline'],['threes','🏀 3 Pointers','3PM props'],['ou','📈 Overs & Unders','totals + props']];
D3.tab=(function(){ try{ const v=localStorage.getItem('ls_d3tab'); return /^(ml|threes|ou)$/.test(v||'')?v:'ml'; }catch(e){ return 'ml'; } })();
function d3Of(d,k){ if(!d) return d; if(k==='ml') return d; const x=d[k]||{}; return Object.assign({date:d.date},x,{picks:x.picks||[]}); }
function d3Pane(D,k,lab){
  const td=d3EtDate(), days=D.days.slice().sort((a,b)=>a.date<b.date?1:-1).map(d=>d3Of(d,k));
  const today=days.find(d=>d.date===td), past=days.filter(d=>d.date<td);
  const all=d3Sum(days), wk=d3Sum(days.filter(d=>d.date>d3EtDate(Date.now()-7*864e5)));
  let h='<div class="d3rec">'+d3SumTxt(all,'All time')+d3SumTxt(wk,'Last 7 days')+'</div>';
  if(today&&(today.picks||[]).length) h+=d3SlipHtml(today);
  else {
    const y=past.find(d=>(d.picks||[]).length);
    h+='<div class="small muted d3wait">Today\'s '+esc(lab)+' slip posts around 11 AM ET'+(today&&today.note?': '+esc(today.note):'.')+'</div>';
    if(y) h+='<div class="small"><b>Last posted ('+esc(y.date)+')</b></div>'+d3SlipHtml(y);
  }
  const pd=past.filter(d=>(d.picks||[]).length||d.note);
  if(pd.length){
    const rows=pd.slice(0,30).map(d=>{ const s=d3Slip(d);
      const sum=!s?'no slip':s.res==='W'?'<span class="okc">won '+esc(d3Am(s.price))+' · +$'+s.net.toFixed(2)+'</span>':s.res==='L'?'<span class="badc">lost · '+s.won+'/'+s.n+' legs</span>':s.res==='P'?'push':'waiting on finals';
      return '<details class="d3day"><summary><b>'+esc(d.date)+'</b> · '+sum+'</summary>'+(s?d3SlipHtml(d):(d.note?'<div class="small muted">'+esc(d.note)+'</div>':'')+(d.review?'<div class="small d3les"><b>Morning review:</b> '+esc(d.review)+'</div>':''))+'</details>'; }).join('');
    h+='<details class="d3past"'+(D3.open.past?' open':'')+'><summary class="small"><b>Past days</b> ('+pd.length+')</summary>'+rows+'</details>';
  }
  return h;
}
function d3Html(){
  const head='<div class="d3hd"><b>🎯 Scout\'s Daily 3</b><span class="small muted">Three researched 3-leg slips (moneyline · 3 pointers · overs &amp; unders), posted about 11 AM ET · graded and reviewed at 10 AM</span></div>';
  const D=d3Data();
  if(!D) return '<section class="game d3"><div class="sec">'+head+'<div class="small muted">The first Daily 3 slips post tomorrow around 11 AM ET.</div></div></section>';
  const td=d3EtDate(), t=D.days.find(d=>d.date===td);
  const tabs='<div class="d3tabs" role="tablist">'+D3K.map(([k,l,s])=>{ const n=t?(d3Of(t,k).picks||[]).length:0;
    return '<button class="d3tab" role="tab" data-d3k="'+k+'" aria-selected="'+(D3.tab===k)+'">'+l+'<small>'+esc(n?n+' legs today':s)+'</small></button>'; }).join('')+'</div>';
  let h=head+tabs+D3K.map(([k,l])=>'<div class="d3pane" data-d3p="'+k+'"'+(D3.tab===k?'':' hidden')+'>'+d3Pane(D,k,l.replace(/^\S+\s/,''))+'</div>').join('');
  const rules=D.rulesBy||{};
  if(D.rules||rules.ml) h+='<details class="d3how"><summary class="small">How the slips are picked</summary><div class="small">'+esc(rules.all||D.rules||'')+'</div>'+
    D3K.map(([k,l])=>rules[k]?'<div class="small"><b>'+esc(l)+':</b> '+esc(rules[k])+'</div>':'').join('')+'</details>';
  h+='<div class="small muted d3fine">Practice picks, not advice and not a guarantee. A parlay only pays if every leg hits. $10 figures use the FanDuel prices posted with the slip.</div>';
  return '<section class="game d3"><div class="sec">'+h+'</div></section>';
}
document.addEventListener('click',function(e){
  const b=e.target.closest&&e.target.closest('.d3tab'); if(!b) return; e.preventDefault();
  const k=b.getAttribute('data-d3k'); if(!/^(ml|threes|ou)$/.test(k||'')) return; D3.tab=k; try{ localStorage.setItem('ls_d3tab',k); }catch(err){}
  document.querySelectorAll('.d3tab').forEach(x=>x.setAttribute('aria-selected',x.getAttribute('data-d3k')===k));
  document.querySelectorAll('.d3pane').forEach(p=>{ p.hidden=p.getAttribute('data-d3p')!==k; });
});
/* one-line teaser for the Games tab */
function d3Teaser(){ const t=d3Today(); if(!t) return ''; const ks=D3K.filter(([k])=>(d3Of(t,k).picks||[]).length); if(!ks.length) return '';
  const parts=ks.map(([k,l])=>{ const s=d3Slip(d3Of(t,k)); return s?esc(l.replace(/^\S+\s/,''))+' <span class="mono">'+esc(d3Am(s.price))+'</span>'+(s.res?' ('+(s.res==='W'?'won':s.res==='L'?'lost':'push')+')':''):''; }).filter(Boolean);
  return '<button class="hteaser d3teaser" data-act="htab" data-k="picks"><span><b>🎯 Today\'s Daily 3 slips</b><br><span class="small">'+parts.join(' · ')+'</span></span><span class="go">See slips ›</span></button>'; }
try{ if(window.__LS) window.__LS.d3={data:d3Data,html:d3Html,sum:d3Sum,slip:d3Slip,of:d3Of}; }catch(e){}
