/* ================= live games around the world + closed game cards on the Live tab =================
   Eddie, 2026-12-28: "add international live games like the ones listed" (hockey, tennis, table tennis, soccer, basketball) with the lines that fit each sport, and every
   live game closed to teams, points, moneyline, projected total and spread until it is tapped.
   - Source: BetRivers Michigan's public odds feed (Kambi), read by the page itself every few seconds: scores, clocks and prices in one place. FanDuel's pages for these
     leagues are not read by the bot. Prices are the book's own; nothing is invented. "ours" marks a number worked out here because the book has not posted it.
   - The percent beside a price is the chance the prices imply with the book's cut taken out.
   - Worked out here: table tennis race / odd-even / total points (one chance per point, fitted to the live match price and score), hockey race to 5 (goal rates fitted to
     the live total and moneyline), soccer draw no bet / double chance (from the 3-way price) when the book has none.
   - View only: the practice bank settles from ESPN, which does not carry these leagues. */
const IL={host:'https://eu-offering-api.kambicdn.com/offering/v2018/rsiusmi/',q:'lang=en_US&market=US-MI&client_id=2&channel_id=1',f:'all',ev:{},ids:[],det:{},sup:{},open:{},more:{},us:{},at:0,err:0,busy:false,busyD:{},unread:{},every:8000,sig:''};
const IL_SP=[['ice_hockey','Hockey','🏒'],['tennis','Tennis','🎾'],['table_tennis','Table Tennis','🏓'],['football','Soccer','⚽'],['basketball','Basketball','🏀']];
const IL_HOME=/^(NHL|NHL .*|NBA|WNBA|NCAAB|NCAAB .*|NCAA.*|NBA .*)$/i;             // leagues the slate already covers
const IL_UNIT={ice_hockey:'goals',football:'goals',tennis:'games',table_tennis:'points',basketball:'points'};
const ilSp=e=>({ICE_HOCKEY:'ice_hockey',TENNIS:'tennis',TABLE_TENNIS:'table_tennis',FOOTBALL:'football',BASKETBALL:'basketball'})[e.sport]||'';
function ilGet(path,extra){
  const ctl=typeof AbortController==='function'?new AbortController():null, t=ctl?setTimeout(()=>ctl.abort(),9000):0;
  return fetch(IL.host+path+'?'+IL.q+(extra||''),{cache:'no-store',credentials:'omit',signal:ctl?ctl.signal:undefined}).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); }).finally(()=>clearTimeout(t));
}
/* ---------- numbers ---------- */
const ilImp=a=>a==null?null:a<0?-a/(100-a):100/(100+a);
const ilFair=p=>{ p=clamp(p,.005,.995); const a=amerOfDec(1/p); return Math.abs(a)<100?100:a; };
const ilPct=p=>p==null?'':p>.99?'99%+':p<.01?'<1%':pct(p);
function ilNoVig(cells){ const im=cells.map(c=>ilImp(c.o)); if(cells.length<2||im.some(x=>x==null)) return false; const s=im.reduce((a,b)=>a+b,0); if(s<.9) return false; cells.forEach((c,i)=>{ c.p=im[i]/s; }); return true; }
/* chance that side 1 wins from a two-sided price, also when one side is off the board */
function ilTwo(m){ if(!m) return null; const a=ilImp(m.cells[0].o), b=ilImp(m.cells[1].o); return a!=null&&b!=null?a/(a+b):a!=null?clamp(a-.02,.01,.99):b!=null?clamp(1-b+.02,.01,.99):null; }
function ilSolve(fn,want,lo,hi){ for(let i=0;i<34;i++){ const m=(lo+hi)/2; if(fn(m)<want) lo=m; else hi=m; } return (lo+hi)/2; }
/* table tennis: one game to 11 (two clear) from a:b, p = chance side 1 wins a point -> [1 wins & even total, 1 & odd, 2 & even, 2 & odd, points still to play] */
function ilTTGame(p,a,b){
  const q=1-p, M={}, f=(x,y)=>{ const k=x*100+y; if(M[k]) return M[k]; let r;
    if((x>=11||y>=11)&&Math.abs(x-y)>=2){ const o=(x+y)%2; r=x>y?(o?[0,1,0,0,0]:[1,0,0,0,0]):(o?[0,0,0,1,0]:[0,0,1,0,0]); }
    else if(x===y&&x>=10){ const w=p*p/(p*p+q*q); r=[w,0,1-w,0,2/(p*p+q*q)]; }                       // from deuce the game always ends on an even total
    else { const u=f(x+1,y), v=f(x,y+1); r=[0,1,2,3].map(i=>p*u[i]+q*v[i]); r.push(1+p*u[4]+q*v[4]); }
    return M[k]=r; };
  return f(a,b);
}
/* the match from games h:a (first to W), current game c1:c2 -> {win, even (rest of the match adds an even number to what the finished games hold), left} */
function ilTTMatch(p,h,a,W,c1,c2){
  const F=ilTTGame(p,0,0), C=ilTTGame(p,c1,c2), M={};
  const step=(G,x,y)=>{ const A=m(x+1,y), B=m(x,y+1), w=G[0]+G[1], l=G[2]+G[3]; return {win:w*A.win+l*B.win, even:G[0]*A.even+G[1]*(1-A.even)+G[2]*B.even+G[3]*(1-B.even), left:G[4]+w*A.left+l*B.left}; };
  function m(x,y){ if(x>=W) return {win:1,even:1,left:0}; if(y>=W) return {win:0,even:1,left:0}; const k=x+'|'+y; return M[k]||(M[k]=step(F,x,y)); }
  if(h>=W||a>=W) return {win:h>a?1:0,even:1,left:0,G:null};
  const r=step(C,h,a); r.G=C; return r;
}
function ilTTRace(p,a,b,N){ const M={}, f=(x,y)=>x>=N?1:y>=N?0:(M[x*50+y]!=null?M[x*50+y]:(M[x*50+y]=p*f(x+1,y)+(1-p)*f(x,y+1))); return f(a,b); }
/* goals still to come: rate from the live over / under, the share of side 1 from the live moneyline (a tie counts half, as overtime does) */
const ilPois=(l,n)=>{ const o=[]; let p=Math.exp(-l); for(let k=0;k<=n;k++){ o.push(p); p*=l/(k+1); } return o; };
function ilGoals(ev,main,tot){
  const s=ev.sc; let lam=null;
  if(tot&&tot.line!=null){ const po=ilTwo(tot), need=Math.floor(tot.line)-(s.h+s.a); if(po!=null){ if(need<0) lam=null; else lam=ilSolve(l=>1-ilPois(l,need).reduce((x,y)=>x+y,0),clamp(po,.004,.996),0.001,14); } }
  if(lam==null) return null;
  const out={lam:lam,total:s.h+s.a+lam}, pw=ilTwo(main);
  if(pw!=null&&main.cells.length===2) out.share=ilSolve(r=>{ const H=ilPois(lam*r,16), A=ilPois(lam*(1-r),16), d=s.h-s.a; let w=0; for(let i=0;i<17;i++) for(let j=0;j<17;j++){ const x=d+i-j; w+=H[i]*A[j]*(x>0?1:x===0?.5:0); } return w; },clamp(pw,.01,.99),.02,.98);
  return out;
}
/* first to N goals inside regulation: {h, a, none} */
function ilGoalRace(lam,r,h,a,N){
  const P=ilPois(lam,30); let st={}, wh=0, wa=0, H=0, A=0; st[h+','+a]=1;
  for(let n=0;n<=30;n++){ H+=P[n]*wh; A+=P[n]*wa; const nx={}; Object.keys(st).forEach(k=>{ const v=k.split(',').map(Number), p=st[k]; if(v[0]+1>=N) wh+=p*r; else { const q=(v[0]+1)+','+v[1]; nx[q]=(nx[q]||0)+p*r; } if(v[1]+1>=N) wa+=p*(1-r); else { const q=v[0]+','+(v[1]+1); nx[q]=(nx[q]||0)+p*(1-r); } }); st=nx; }
  return {h:H,a:A,none:Math.max(0,1-H-A)};
}
/* ---------- the feed -> one shape ---------- */
function ilEvent(x){
  const e=x.event||{}, sp=ilSp(e), L=x.liveData||{}, sc=L.score||{}, st=(L.statistics||{}).sets, ck=L.matchClock||null, path=(e.path||[]).slice(1).map(p=>p.name);
  if(!sp||e.state!=='STARTED'||!e.homeName||!e.awayName) return null;
  if((sp==='ice_hockey'||sp==='basketball')&&(IL_HOME.test(e.group||'')||path.some(n=>IL_HOME.test(n)))) return null;
  const ev={id:String(e.id),sp:sp,h:e.homeName,a:e.awayName,lg:Array.from(new Set(path)).join(' · ')||e.group||'',start:e.start,awayTop:(e.tags||[]).indexOf('AWAY_HOME')>=0,ck:ck,sc:{h:parseInt(sc.home,10)||0,a:parseInt(sc.away,10)||0,rh:String(sc.home==null?'':sc.home),ra:String(sc.away==null?'':sc.away)},info:sc.info||'',sets:null,mk:[]};
  if(st&&Array.isArray(st.home)){
    const H=st.home, A=st.away, n=H.length, done=(i)=>{ const x1=H[i], y=A[i]; if(x1<0||y<0) return false; const hi=Math.max(x1,y), d=Math.abs(x1-y); return sp==='tennis'?(hi>=6&&d>=2)||hi>=7:hi>=11&&d>=2; };
    let sh=0,sa=0,cur=0,pts=0; for(let i=0;i<n;i++){ if(done(i)){ if(H[i]>A[i]) sh++; else sa++; cur=i+1; pts+=H[i]+A[i]; } else break; }
    ev.sets={H:H,A:A,h:sh,a:sa,cur:Math.min(cur,n-1),W:Math.floor(n/2)+1,donePts:pts,serve:st.homeServe===true?'h':st.homeServe===false?'a':''};
    if(sp==='tennis') ev.sets.g=[Math.max(0,H[ev.sets.cur]),Math.max(0,A[ev.sets.cur])];
  }
  ev.mk=ilMarkets(x.betOffers||[],ev);
  return ev;
}
const IL_SKIP=/corner|card|booking|shot|player|scorer|never trail|exact|deuce|point \d|most games|half ?time\s*\/|margin|offside|3-?way (handicap|spread)|minute|interval|qualify|tiebreaks|both halves|highest|clean sheet|to nil|to score in|method|penalty awarded|free kick|throw|foul|asian|goal ?kick|save|scores? (first|last)/i;
/* what one offer is: {k (market), seg, side} or null */
function ilKind(b,ev){
  const c=b.criterion||{}, t=(b.betOfferType||{}).id, ord=c.order||[], raw=c.englishLabel||c.label||''; let L=raw.replace(/\s*-?\s*including overtime.*$/i,'').replace(/\s*-?\s*inc\.? ot.*$/i,'').trim(); const reg=/regular time/i.test(L); L=L.replace(/\s*-?\s*regular time/i,'').trim();
  const sp=ev.sp, n=(b.outcomes||[]).length, race=+c.raceToValue||+((/(?:race to|first to(?: score)?)\s*(\d+)/i.exec(L)||[])[1]||0);
  let seg='game', m;
  if(/^half time$/i.test(L)||/1st half|first half/i.test(L)) seg='1st half'; else if(/2nd half|second half/i.test(L)) seg='2nd half';
  else if((m=/(?:period|quarter) (\d)/i.exec(L)||/(\d)(?:st|nd|rd|th) (?:period|quarter)/i.exec(L))) seg=(sp==='ice_hockey'?'Period ':'Q')+m[1];
  else if(sp==='tennis'&&(m=/set (\d+)\s*(?:,|-)\s*game (\d+)/i.exec(L))) seg='Set '+m[1]+' game '+m[2];
  else if(sp==='tennis'&&(m=/set (\d)/i.exec(L))) seg='Set '+m[1];
  else if(sp==='table_tennis'&&(m=/game (\d)/i.exec(L))) seg='Game '+m[1];
  if(sp==='table_tennis'&&/ - point \d/i.test(L)) return null;
  const team=L.indexOf(ev.h)>=0?'h':L.indexOf(ev.a)>=0?'a':/home team/i.test(L)?'h':/away team/i.test(L)?'a':'';
  if(race>1) return {k:'race',N:race,seg:seg};
  if(IL_SKIP.test(L.replace(ev.h,'').replace(ev.a,''))) return null;
  if(t===10||/odd ?\/ ?even|odd or even/i.test(L)) return {k:'oe',seg:seg,side:team};
  if(t===12) return {k:'dc',seg:seg};
  if(t===18){ if(/both teams to score/i.test(L)) return {k:'btts',seg:seg}; if(/tie ?break in set/i.test(L)) return {k:'tb',seg:seg}; if(/win at least one set/i.test(L)) return {k:'oneset',seg:'game',side:team}; return null; }
  if(t===3) return /^set betting/i.test(L)?{k:'setbet',seg:'game'}:null;
  if(t===6){ if(!/total/i.test(L)) return null; const what=/sets/i.test(L)?'sets':sp==='table_tennis'&&/total games/i.test(L)?'games':''; return {k:team?'tt':what?'tot'+what:'tot',seg:seg,side:team,reg:reg}; }
  if(t===1) return {k:/set handicap/i.test(L)?'sprsets':'spr',seg:seg,reg:reg};
  if(t===2){ if(/draw no bet|tie no bet/i.test(L)) return {k:sp==='ice_hockey'&&seg!=='game'?'ml':'dnb',seg:seg};
    if(/(first|next) goal/i.test(L)||/^goal \d/i.test(L)) return {k:'next',seg:'game'};
    if(/match odds|moneyline|full time|half time$|^(1st|2nd) half$|^(period|quarter) \d$|^\d\w\w (period|quarter)$|^set \d$|^game \d$|^set \d+ - game \d+$|^match$|^result$|^$/i.test(L)) return {k:n===3?'ml3':'ml',seg:seg,reg:reg};
    return null; }
  return null;
}
function ilMarkets(offers,ev){
  const out={}, nm={h:ilShort(ev,'h'),a:ilShort(ev,'a')};
  offers.forEach(b=>{ const K=ilKind(b,ev); if(!K){ const c=(b.criterion||{}).englishLabel||''; if(c) (IL.unread[ev.sp]=IL.unread[ev.sp]||{})[c.replace(ev.h,'X').replace(ev.a,'X').replace(/\d+/g,'#')]=1; return; }
    const ty={OT_ONE:'h',OT_TWO:'a',OT_CROSS:'x',OT_OVER:'over',OT_UNDER:'under',OT_YES:'yes',OT_NO:'no',OT_ONE_OR_CROSS:'hx',OT_CROSS_OR_TWO:'xa',OT_ONE_OR_TWO:'ha',OT_ODD:'odd',OT_EVEN:'even'};
    const cells=(b.outcomes||[]).map(o=>({s:ty[o.type]||'',o:!b.suspended&&o.status==='OPEN'&&o.odds?(o.oddsAmerican==='Evens'?100:parseInt(o.oddsAmerican,10)||null):null,ln:o.line!=null?o.line/1000:null,lab:o.englishLabel||o.label||'',hs:o.homeScore,as:o.awayScore}));
    if(!cells.length||cells.some(c=>!c.s&&K.k!=='setbet')) return;
    const rank={h:0,over:0,yes:0,hx:0,odd:0,x:1,ha:1,a:2,under:2,no:2,xa:2,even:2}; if(K.k!=='setbet') cells.sort((x,y)=>rank[x.s]-rank[y.s]);
    if(/^(ml|spr|sprsets|tot|totsets|totgames|tt|dnb)$/.test(K.k)&&cells.length!==2) return;
    const key=[K.k,K.seg,K.side||'',K.N||'',K.reg?'reg':''].join('|'), line=cells[0].ln;
    cells.forEach(c=>{ const team=c.s==='h'?nm.h:c.s==='a'?nm.a:''; c.lab=K.k==='setbet'?'':c.s==='x'?(K.k==='next'?'No more goals':'Draw'):c.s==='over'?'Over '+c.ln:c.s==='under'?'Under '+c.ln:c.s==='yes'?'Yes':c.s==='no'?'No':c.s==='odd'?'Odd':c.s==='even'?'Even':c.s==='hx'?nm.h+' or draw':c.s==='xa'?nm.a+' or draw':c.s==='ha'?'Either team wins':team+(c.ln!=null?' '+sg(c.ln):'');
      if(K.k==='setbet'){ const hw=+c.hs>+c.as; c.s=hw?'h':'a'; c.lab=(hw?nm.h:nm.a)+' '+Math.max(+c.hs,+c.as)+'–'+Math.min(+c.hs,+c.as); c.key=c.hs+'-'+c.as; } });
    if(K.k==='dc'){ const im=cells.map(c=>ilImp(c.o)); if(cells.length===3&&im.every(x=>x!=null)){ const s=im.reduce((a,b)=>a+b,0); cells.forEach((c,i)=>{ c.p=Math.min(.995,2*im[i]/s); }); } }
    else if(K.k==='setbet'){ const op=cells.filter(c=>c.o!=null); if(op.length>1) ilNoVig(op); cells.sort((x,y)=>x.s<y.s?1:x.s>y.s?-1:0); }
    else ilNoVig(cells);
    (out[key]=out[key]||[]).push({k:K.k,seg:K.seg,side:K.side||'',N:K.N||0,reg:!!K.reg,line:line,cells:cells,main:(b.tags||[]).indexOf('MAIN_LINE')>=0||(b.tags||[]).indexOf('MAIN')>=0,open:cells.some(c=>c.o!=null)}); });
  const bal=m=>{ const p=ilTwo(m); return p==null?9:Math.abs(p-.5); };
  return Object.keys(out).map(k=>{ const v=out[k].sort((x,y)=>(y.open-x.open)||(y.main-x.main)||bal(x)-bal(y)), m=v[0]; m.alts=v.slice(1).filter(x=>x.open).sort((x,y)=>(x.line||0)-(y.line||0)); return m; });
}
const ilFind=(mk,k,seg,side,reg)=>mk.find(m=>m.k===k&&m.seg===(seg||'game')&&(m.side||'')===(side||'')&&(reg==null||m.reg===reg));
function ilShort(ev,s){ const n=ev[s]; if(ev.sp!=='tennis'&&ev.sp!=='table_tennis') return n; if(n.indexOf('/')>=0) return n; const w=n.replace(/,.*$/,'').split(/\s+/); return w.length>1?w[0][0]+'. '+w.slice(1).join(' '):n; }
/* closed rows: the surname is enough and fits a phone */
function ilLast(ev,s){ const n=ilShort(ev,s); return n===ev[s]?n:n.replace(/^\S\. /,''); }
/* the full menu once the card has been opened, else the few lines of the list */
function ilMk(ev){ const d=IL.det[ev.id]; return d&&IL.open[ev.id]&&Date.now()-d.t<40000?d.mk:ev.mk; }
function ilHead(ev){ const mk=ilMk(ev), sp=IL.sup[ev.id], any=(k)=>ilFind(mk,k)||ilFind(ev.mk,k)||(sp&&Date.now()-sp.t<40000?ilFind(sp.mk,k):null); return {ml:any('ml'),ml3:any('ml3'),spr:any('spr'),tot:any('tot')}; }
/* projected total, and the model behind the "ours" lines */
function ilModel(ev){
  const H=ilHead(ev), out={};
  if(ev.sp==='table_tennis'&&ev.sets){ const s=ev.sets, pw=ilTwo(H.ml); if(pw!=null){ out.p=ilSolve(p=>ilTTMatch(p,s.h,s.a,s.W,ev.sc.h,ev.sc.a).win,clamp(pw,.01,.99),.25,.75); out.m=ilTTMatch(out.p,s.h,s.a,s.W,ev.sc.h,ev.sc.a); out.now=s.donePts+ev.sc.h+ev.sc.a; out.total=out.now+out.m.left; } }
  else if(ev.sp==='ice_hockey'||ev.sp==='football'){ const g=ilGoals(ev,H.ml||null,H.tot); if(g){ out.g=g; out.total=g.total; } }
  else if(H.tot&&H.tot.line!=null){ const p=ilTwo(H.tot); out.total=H.tot.line+(p==null?0:(p-.5)*(ev.sp==='tennis'?8:16)); }
  return out;
}
/* ---------- drawing ---------- */
function ilWhen(ev){
  const c=ev.ck; if(ev.sets){ const n=ev.sets.cur+1; return ev.sp==='tennis'?'Set '+n:'Game '+n; }
  if(!c) return 'Live'; const p=String(c.period||'').replace(/\bperiod\b/i,'period'), z=x=>String(x).padStart(2,'0');
  if(ev.sp==='football') return (c.minute!=null?c.minute+"' ":'')+p;
  if(c.minutesLeftInPeriod===0&&c.secondsLeftInMinute===0&&!c.running) return 'End of '+p;
  return p+(c.minutesLeftInPeriod!=null?' '+c.minutesLeftInPeriod+':'+z(c.secondsLeftInMinute||0):''); }
const ilOdd=(top,o)=>'<span class="ilo'+(o==null&&!top?' off':'')+'">'+(top?'<i>'+esc(top)+'</i>':'')+'<b class="mono">'+(o==null?(top?'closed':'–'):fo(o))+'</b></span>';
function ilPts(ev,s){
  if(!ev.sets) return '<span class="ilp big">'+ev.sc[s]+'</span>'; const S=ev.sets, raw=s==='h'?ev.sc.rh:ev.sc.ra;
  return '<span class="ilp big" title="'+(ev.sp==='tennis'?'Sets':'Games')+' won">'+S[s]+'</span>'+(S.g?'<span class="ilp" title="Games in this set">'+S.g[s==='h'?0:1]+'</span>':'')+'<span class="ilp now" title="Points now">'+esc(raw===''?'0':raw)+'</span>'; }
/* one closed row for any game: {id, act, open, tag, when, live, rows:[{n,chip,pts,spr,tot,ml}], foot, sprName} */
function ilTop(x){
  return '<button class="ilh" data-act="'+x.act+'" data-id="'+esc(x.id)+'" aria-expanded="'+x.open+'"><span class="ilm"><span class="illg">'+esc(x.tag)+'</span>'+(x.live?'<span class="ilv"><i class="livedot"></i>'+esc(x.when)+'</span>':'<span class="ilw">'+esc(x.when)+'</span>')+'<span class="ilx" aria-hidden="true">'+(x.open?'▴':'▾')+'</span></span>'+
    '<span class="ilg"><span class="ilgh"><span></span><span>'+esc(x.sprName)+'</span><span>Total</span><span>Win</span></span>'+x.rows.map(r=>'<span class="ilr"><span class="ilt">'+(r.chip||'')+'<span class="iln">'+esc(r.n)+(r.srv?' <i class="srv" title="Serving">●</i>':'')+'</span><span class="ils mono">'+r.pts+'</span></span>'+r.spr+r.tot+r.ml+'</span>').join('')+'</span>'+
    (x.foot?'<span class="ilf">'+x.foot+'</span>':'')+'</button>';
}
function ilCard(ev){
  const open=!!IL.open[ev.id], H=ilHead(ev), M=ilModel(ev), W=H.ml||H.ml3, ord=ev.awayTop?['a','h']:['h','a'], pick=(m,s)=>m&&m.cells.find(c=>c.s===s);
  const rows=ord.map((s,i)=>{ const sp=pick(H.spr,s), t=pick(H.tot,i?'under':'over'), w=pick(W,s); return {n:ilLast(ev,s),srv:ev.sets&&ev.sets.serve===s,pts:ilPts(ev,s),spr:ilOdd(sp?sg(sp.ln):'',sp?sp.o:null),tot:ilOdd(t?(i?'U ':'O ')+t.ln:'',t?t.o:null),ml:ilOdd('',w?w.o:null)}; });
  const dr=pick(H.ml3,'x'), foot=(M.total!=null?'Projected total <b class="mono">'+n1(M.total)+'</b> '+IL_UNIT[ev.sp]:'')+(dr&&dr.o!=null&&!H.ml?(M.total!=null?' · ':'')+'Draw <b class="mono">'+fo(dr.o)+'</b>':'');
  return '<article class="game il islive'+(open?' op':'')+'" id="il-'+ev.id+'">'+ilTop({id:ev.id,act:'il-open',open:open,tag:ev.lg,when:ilWhen(ev),live:true,rows:rows,foot:foot,sprName:ev.sp==='ice_hockey'?'Puck line':'Spread'})+(open?'<div class="ilb">'+ilBody(ev,H,M)+'</div>':'')+'</article>';
}
function ilCell(c,lead){ return '<div class="ilc'+(lead?' lead':'')+(c.o==null&&!c.own?' off':'')+'"><span class="l">'+esc(c.lab)+'</span><b>'+ilPct(c.p)+'</b><span class="p mono">'+(c.own?'fair '+fo(ilFair(c.p)):c.o==null?'closed':fo(c.o))+'</span></div>'; }
/* cells follow the order of the teams at the top of the card */
function ilOrder(ev,cells){ const l=cells.length-1; return ev.awayTop&&/^h/.test(cells[0].s)&&/a$/.test(cells[l].s)?cells.slice().reverse():cells; }
function ilRow(ev,name,cells,o){
  cells=ilOrder(ev,cells);
  o=o||{}; const ps=cells.map(c=>c.p==null?-1:c.p), mx=Math.max.apply(null,ps), own=cells.some(c=>c.own);
  return '<div class="ilrow"><div class="ilrh"><b>'+esc(name)+'</b>'+(own?'<span class="ilown">our number</span>':'')+(o.note?'<span class="small muted">'+esc(o.note)+'</span>':'')+'</div><div class="ilcs n'+(cells.length===4?2:Math.min(3,cells.length))+'">'+cells.map(c=>ilCell(c,c.p!=null&&c.p===mx&&mx>=.55)).join('')+'</div>'+(o.after||'')+'</div>'; }
function ilLine(ev,name,m,o){ if(!m) return ''; o=o||{}; const k=ev.id+'|'+m.k+m.seg+m.side+m.reg, n=m.alts.length;
  const alts=n?'<details class="ilmore" data-k="'+esc(k)+'"'+(IL.more[k]?' open':'')+'><summary>Other lines ('+n+')</summary>'+m.alts.map(x=>'<div class="ilcs n2">'+ilOrder(ev,x.cells).map(c=>ilCell(c,false)).join('')+'</div>').join('')+'</details>':'';
  return ilRow(ev,name,m.cells,{note:o.note,after:alts}); }
function ilBody(ev,H,M){
  const mk=ilMk(ev), F=(k,seg,side,reg)=>ilFind(mk,k,seg,side,reg), sec=(t,h)=>h?'<section class="ilsec"><h4>'+esc(t)+'</h4>'+h+'</section>':'', U=IL_UNIT[ev.sp], hn=ilShort(ev,'h'), an=ilShort(ev,'a');
  const loaded=!!IL.det[ev.id], order=ev.awayTop?['a','h']:['h','a']; let out='';
  const nums=(re)=>Array.from(new Set(mk.map(m=>m.seg).filter(s=>re.test(s)))).sort((x,y)=>x.localeCompare(y,undefined,{numeric:true}));
  const bookRace=(N,seg)=>mk.find(m=>m.k==='race'&&m.N===N&&m.seg===seg);
  const missing=(name,why)=>'<div class="ilrow"><div class="ilrh"><b>'+esc(name)+'</b><span class="small muted">'+esc(why||'not posted right now')+'</span></div></div>';
  const totName={ice_hockey:'Total goals',football:'Total goals',tennis:'Total games',table_tennis:'Total points',basketball:'Total points'}[ev.sp];
  if(ev.info||ev.sets) out+='<div class="ilscore small mono">'+(ev.sets?order.map(s=>esc(ilShort(ev,s))+' '+(s==='h'?ev.sets.H:ev.sets.A).map((x,i)=>x<0?(ev.sp==='table_tennis'&&i===ev.sets.cur?ev.sc[s]:''):x).filter(x=>x!=='').join(' ')).join('<br>'):esc(ev.info))+'</div>';
  if(ev.sp==='tennis'){
    out+=sec('Match',ilLine(ev,'Match winner',H.ml)+ilLine(ev,'Game spread',H.spr)+ilLine(ev,'Total games',H.tot)+ilLine(ev,'Set spread',F('sprsets'))+ilLine(ev,'Total sets',F('totsets')));
    const sw=nums(/^Set \d$/).map(s=>ilLine(ev,s+' winner',F('ml',s),{note:ev.sets&&s==='Set '+(ev.sets.cur+1)?'on now':'next'})+(F('tot',s)?ilLine(ev,s+' total games',F('tot',s)):'')+(F('tb',s)?ilLine(ev,s+' goes to a tiebreak',F('tb',s)):'')).join('');
    out+=sec('Set winner predictions',sw||(loaded?missing('Set winner'):''));
    const sb=F('setbet'); let sbc=null;
    if(sb&&sb.open) sbc=sb.cells.filter(c=>c.o!=null); else if(loaded&&H.ml&&ev.sets){ const c=ilSetOdds(ev,ilTwo(H.ml)); if(c) sbc=c; }
    out+=sec('Set betting (final score in sets)',sbc&&sbc.length?ilRow(ev,'Exact sets',sbc):(loaded?missing('Exact sets'):''));
    out+=sec('Player games',order.map(s=>ilLine(ev,ilShort(ev,s)+' total games',F('tt','game',s))).join(''));
    const gm=nums(/^Set \d+ game \d+$/).map(s=>ilLine(ev,s+' winner',F('ml',s))).join(''); out+=sec('This game',gm);
  } else if(ev.sp==='table_tennis'){
    const cur=ev.sets?'Game '+(ev.sets.cur+1):'Game 1', a=ev.sc.h, b=ev.sc.a;
    out+=sec('Match',ilLine(ev,'Match winner',H.ml)+ilLine(ev,'Spread (games)',H.spr)+ilLine(ev,'Total games',F('totgames'))+(F('tot')?ilLine(ev,'Total points in the match',F('tot')):''));
    let r=ilLine(ev,cur+' winner',F('ml',cur))+ilLine(ev,cur+' point spread',F('spr',cur))+ilLine(ev,cur+' total points',F('tot',cur));
    out+=sec(cur+' now, '+a+'–'+b,r||(loaded?missing(cur+' winner'):''));
    let rc=''; const own=[5,7,9]; mk.filter(m=>m.k==='race'&&m.seg===cur).forEach(m=>{ if(own.indexOf(m.N)<0) own.push(m.N); }); own.sort((x,y)=>x-y);
    if(M.p!=null) own.forEach(N=>{ const bk=bookRace(N,cur); if(bk&&bk.open){ rc+=ilRow(ev,'Race to '+N+' points',bk.cells); return; }
      if(a>=N||b>=N){ if(a>=N&&b>=N) return; rc+='<div class="ilrow"><div class="ilrh"><b>Race to '+N+' points</b><span class="small muted">'+esc(a>=N?hn:an)+' got there first</span></div></div>'; return; }
      const p=ilTTRace(M.p,a,b,N); rc+=ilRow(ev,'Race to '+N+' points',[{s:'h',lab:hn,p:p,own:1},{s:'a',lab:an,p:1-p,own:1}]); });
    out+=sec('Race to points, '+cur.toLowerCase(),rc);
    let oe=''; if(M.m&&M.m.G){ const g=F('oe',cur), t=F('oe'), ge=M.m.G[0]+M.m.G[2], me=ev.sets.donePts%2?1-M.m.even:M.m.even;
      oe+=g&&g.open?ilRow(ev,cur+' total points',g.cells):ilRow(ev,cur+' total points',[{s:'odd',lab:'Odd',p:1-ge,own:1},{s:'even',lab:'Even',p:ge,own:1}],{note:'10–10 always ends even'});
      oe+=t&&t.open?ilRow(ev,'Whole match total points',t.cells):ilRow(ev,'Whole match total points',[{s:'odd',lab:'Odd',p:1-me,own:1},{s:'even',lab:'Even',p:me,own:1}]); }
    out+=sec('Odd or even',oe);
  } else if(ev.sp==='football'){
    const m3=H.ml3; out+=sec('Moneyline',ilLine(ev,'Full game',m3,{note:'90 minutes'})+ilLine(ev,'1st half',F('ml3','1st half'))+ilLine(ev,'2nd half',F('ml3','2nd half'),{note:'goals in that half only'}));
    out+=sec('Spread',ilLine(ev,'Full game spread',H.spr)+ilLine(ev,'1st half spread',F('spr','1st half')));
    const q=m3&&m3.cells.length===3&&m3.cells.every(c=>c.p!=null)?m3.cells.map(c=>c.p):null; let db=F('dnb'), dc=F('dc'), h2='';
    h2+=db&&db.open?ilLine(ev,'Draw no bet',db,{note:'a draw is refunded'}):q?ilRow(ev,'Draw no bet',[{s:'h',lab:hn,p:q[0]/(q[0]+q[2]),own:1},{s:'a',lab:an,p:q[2]/(q[0]+q[2]),own:1}],{note:'a draw is refunded'}):'';
    h2+=dc&&dc.open?ilLine(ev,'Double chance',dc):q?ilRow(ev,'Double chance',[{s:'hx',lab:hn+' or draw',p:q[0]+q[1],own:1},{s:'ha',lab:'Either team wins',p:q[0]+q[2],own:1},{s:'xa',lab:an+' or draw',p:q[1]+q[2],own:1}]):'';
    h2+=ilLine(ev,'1st half draw no bet',F('dnb','1st half')); out+=sec('Draw no bet and double chance',h2);
    const bt=F('btts'); out+=sec('Both teams to score',ev.sc.h&&ev.sc.a?'<div class="ilrow small muted">Both teams have already scored.</div>':bt&&bt.open?ilLine(ev,'Both teams to score',bt):(loaded?missing('Both teams to score'):''));
    out+=sec('Total goals',ilLine(ev,'Full game',H.tot)+ilLine(ev,'1st half',F('tot','1st half'))+ilLine(ev,'2nd half',F('tot','2nd half')));
    const tt=order.map(s=>ilLine(ev,ilShort(ev,s)+' goals',F('tt','game',s))).join(''); out+=sec('Team total goals',tt||(loaded?missing('Team totals'):''));
  } else {
    const hk=ev.sp==='ice_hockey'; out+=sec('Game',ilLine(ev,'To win',H.ml,{note:hk?'overtime counts':''})+(H.ml?'':ilLine(ev,'To win',H.ml3))+ilLine(ev,hk?'Puck line':'Spread',H.spr)+ilLine(ev,totName,H.tot));
    if(hk){ const bk=bookRace(5,'game'); let rc='';
      if(bk&&bk.open) rc=ilRow(ev,'First to 5 goals',bk.cells); else if(ev.sc.h>=5||ev.sc.a>=5) rc='<div class="ilrow small muted">'+(ev.sc.h>=5&&ev.sc.a>=5?'Both teams already have 5.':esc(ev.sc.h>=5?hn:an)+' got to 5 first.')+'</div>';
      else if(M.g&&M.g.share!=null){ const x=ilGoalRace(M.g.lam,M.g.share,ev.sc.h,ev.sc.a,5), c={h:{s:'h',lab:hn+' first',p:x.h,own:1},a:{s:'a',lab:an+' first',p:x.a,own:1}}; rc=ilRow(ev,'First to 5 goals',order.map(s=>c[s]).concat([{s:'x',lab:'Nobody gets to 5',p:x.none,own:1}])); }
      else if(loaded) rc=missing('First to 5 goals','needs a live total and moneyline, which are closed right now');
      out+=sec('Race to 5',rc); out+=sec('Next goal',ilLine(ev,'Next goal',F('next')));
    } else mk.filter(m=>m.k==='race'&&m.open).forEach(m=>{ out+=sec('Race to '+m.N,ilRow(ev,(m.seg==='game'?'Game':m.seg)+' race to '+m.N,m.cells)); });
    out+=sec('Team totals',order.map(s=>ilLine(ev,ilShort(ev,s)+' '+U,F('tt','game',s))).join(''));
    nums(/^(Period \d|Q\d|1st half|2nd half)$/).forEach(s=>{ out+=sec(s,ilLine(ev,'Wins it',F('ml',s)||F('ml3',s)||F('dnb',s))+ilLine(ev,'Spread',F('spr',s))+ilLine(ev,totName,F('tot',s))+order.map(t=>ilLine(ev,ilShort(ev,t)+' '+U,F('tt',s,t))).join('')); });
    if(hk) out+=sec('60 minutes, no overtime',ilLine(ev,'Winner',H.ml?F('ml3'):null)+ilLine(ev,'Double chance',F('dc'))+ilLine(ev,'Total goals',F('tot','game','',true)));
  }
  if(!loaded) out+='<div class="small muted ilload">Loading every line for this game…</div>';
  return out+'<div class="small muted ilnote">Live odds from BetRivers Michigan. The percent is the chance those odds imply with the book\'s cut removed. “Our number” means the book has no price, so it is worked out from the live score and odds. FanDuel and DraftKings will price it a little differently, so check your book before you bet.</div>';
}
/* exact set scores from the live match price when the book has none: one chance per set from here on */
function ilSetOdds(ev,pw){ const S=ev.sets, W=S.W; if(pw==null||S.h>=W||S.a>=W) return null;
  const run=(s)=>{ const o={}; const f=(h,a,p)=>{ if(h>=W||a>=W){ o[h+'-'+a]=(o[h+'-'+a]||0)+p; return; } f(h+1,a,p*s); f(h,a+1,p*(1-s)); }; f(S.h,S.a,1); return o; };
  const win=s=>{ const o=run(s); return Object.keys(o).reduce((t,k)=>t+(+k.split('-')[0]>=W?o[k]:0),0); }, o=run(ilSolve(win,clamp(pw,.01,.99),.01,.99));
  return Object.keys(o).sort((x,y)=>(+y.split('-')[0])-(+x.split('-')[0])||(+x.split('-')[1])-(+y.split('-')[1])).map(k=>{ const v=k.split('-').map(Number), hw=v[0]>v[1]; return {s:hw?'h':'a',lab:ilShort(ev,hw?'h':'a')+' '+Math.max(v[0],v[1])+'–'+Math.min(v[0],v[1]),p:o[k],own:1}; }); }
/* ---------- the block on the Live tab ---------- */
function ilWanted(){ const by={all:null,soccer:['football'],tennis:['tennis','table_tennis'],nhl:['ice_hockey']}[S.league]; if(by===undefined) return []; return IL_SP.map(s=>s[0]).filter(s=>(!by||by.indexOf(s)>=0)&&(IL.f==='all'||IL.f===s)); }
function ilChips(){
  if(S.league!=='all') return ''; const n={}; let tot=0; Object.keys(IL.ev).forEach(id=>{ const s=IL.ev[id].sp; n[s]=(n[s]||0)+1; tot++; });
  const us=DATA.games.filter(g=>isLive(g.id)).length, b=(k,l,c)=>'<button data-act="il-f" data-k="'+k+'" aria-pressed="'+(IL.f===k)+'">'+l+(c==null?'':' <i>'+c+'</i>')+'</button>';
  return b('all','All live',tot+us)+b('us','US games',us)+IL_SP.map(s=>b(s[0],s[2]+' '+s[1],n[s[0]]||0)).join('');
}
function ilList(){
  if(IL.f==='us'&&S.league==='all') return ''; const w=ilWanted(); if(!w.length) return '';
  if(!IL.at) return '<div class="livenote">'+(IL.err>1?'<b>The world games feed is not answering.</b> Trying again every few seconds.':'<i class="livedot dim"></i> Loading live games from around the world…')+'</div>';
  const late=Date.now()-IL.at>45000?'<div class="livenote"><b>World games last updated '+Math.round((Date.now()-IL.at)/1000)+' seconds ago.</b> The feed is not answering, so scores and odds may have moved.</div>':'';
  const h=w.map(sp=>{ const L=IL.ids.map(id=>IL.ev[id]).filter(e=>e&&e.sp===sp), d=IL_SP.find(s=>s[0]===sp); return L.length?'<h3 class="ilsp">'+d[2]+' '+d[1]+' <span class="hint">'+L.length+' live</span></h3>'+L.map(ilSafe).join(''):''; }).join('');
  return late+(h||'<div class="livenote">No '+(IL.f==='all'?'world':esc((IL_SP.find(s=>s[0]===IL.f)||['',''])[1].toLowerCase()))+' games are live right now.</div>');
}
function ilSafe(ev){ try{ return ilCard(ev); }catch(e){ try{ console.warn('world game',ev&&ev.id,e); }catch(_){} return '<article class="game il" id="il-'+ev.id+'"><div class="sec"><b>'+esc(ev.h+' vs '+ev.a)+'</b><div class="small muted">This game could not be drawn right now.</div></div></article>'; } }
function ilPaint(){
  if(S.view!=='live'||S.pressing) return; const box=E('il-list'), ch=E('il-chips'); if(!box) return; if(ch){ const c=ilChips(); if(ch.getAttribute('data-h')!==c){ const x=ch.scrollLeft; ch.innerHTML=c; ch.setAttribute('data-h',c); ch.scrollLeft=x; } }
  const w=ilWanted(), stale=IL.at&&Date.now()-IL.at>45000, sig=S.league+IL.f+(IL.at?'':'0'+IL.err)+stale+IL.ids.filter(id=>IL.ev[id]&&w.indexOf(IL.ev[id].sp)>=0).join();
  if(sig!==IL.sig||!box.firstChild||stale){ IL.sig=sig; box.innerHTML=ilList(); return; }
  IL.ids.forEach(id=>{ const el=E('il-'+id), ev=IL.ev[id]; if(!el||!ev) return; const h=ilSafe(ev); if(el._h===h) return; const t=document.createElement('div'); t.innerHTML=h; const nx=t.firstElementChild; nx._h=h;
    const f=document.activeElement&&el.contains(document.activeElement)&&document.activeElement.classList.contains('ilh'); el.replaceWith(nx); if(f){ const b=nx.querySelector('.ilh'); if(b) b.focus({preventScroll:true}); } });
}
function ilPull(){
  if(IL.busy||S.view!=='live'||document.hidden) return; const w=ilWanted().length||IL.f==='us'?IL_SP.map(s=>s[0]):[]; if(!w.length||Date.now()-(IL.last||0)<3000) return; IL.busy=true; IL.last=Date.now();
  Promise.all(w.map(sp=>ilGet('listView/'+sp+'/all/all/all/in-play.json','&useCombined=true').then(d=>({sp:sp,ok:true,ev:(d.events||[]).map(x=>{ try{ return ilEvent(x); }catch(e){ return null; } }).filter(Boolean)})).catch(()=>({sp:sp,ok:false})))).then(rs=>{
    const good=rs.filter(r=>r.ok); if(good.length){ const ev={}; rs.forEach(r=>{ if(r.ok) r.ev.forEach(e=>{ ev[e.id]=e; }); else Object.keys(IL.ev).forEach(id=>{ if(IL.ev[id].sp===r.sp) ev[id]=IL.ev[id]; }); });
      IL.ev=ev; IL.ids=Object.keys(ev).sort((x,y)=>{ const a=ev[x],b=ev[y]; return a.lg<b.lg?-1:a.lg>b.lg?1:a.start<b.start?-1:a.start>b.start?1:+x-+y; }); Object.keys(IL.det).forEach(id=>{ if(!ev[id]) delete IL.det[id]; }); Object.keys(IL.sup).forEach(id=>{ if(!ev[id]) delete IL.sup[id]; }); if(good.length===rs.length){ IL.at=Date.now(); IL.err=0; } else { IL.err++; if(!IL.at) IL.at=Date.now(); } } else IL.err++;
    IL.busy=false; ilPaint(); ilSup('football',1); ilSup('table_tennis',6); Object.keys(IL.open).filter(id=>IL.open[id]&&IL.ev[id]).slice(-6).forEach(ilDetail);
  }).catch(()=>{ IL.busy=false; IL.err++; });
}
/* the list leaves out the soccer spread and the table tennis point total: one more request brings them for every live game of that sport */
function ilSup(sp,type){ const ids=IL.ids.filter(id=>IL.ev[id]&&IL.ev[id].sp===sp).slice(0,40), k='sup'+sp; if(!ids.length||IL.busyD[k]||ilWanted().indexOf(sp)<0) return; IL.busyD[k]=1;
  ilGet('betoffer/event/'+ids.join(',')+'.json','&includeParticipants=false&type='+type).then(d=>{ const by={}; (d.betOffers||[]).forEach(b=>{ (by[b.eventId]=by[b.eventId]||[]).push(b); }); ids.forEach(id=>{ const ev=IL.ev[id]; if(ev) IL.sup[id]={t:Date.now(),mk:ilMarkets(by[id]||[],ev)}; }); }).catch(()=>{}).then(()=>{ delete IL.busyD[k]; ilPaint(); }); }
function ilDetail(id){ if(IL.busyD[id]) return; const e0=IL.ev[id]; if(!e0) return; IL.busyD[id]=1;
  ilGet('betoffer/event/'+id+'.json','&includeParticipants=false'+(e0.sp==='tennis'?'':'&type=1,2,6,10,12,18')).then(d=>{ const ev=IL.ev[id]; if(ev) IL.det[id]={t:Date.now(),mk:ilMarkets(d.betOffers||[],ev)}; }).catch(()=>{}).then(()=>{ delete IL.busyD[id]; ilPaint(); }); }
setInterval(ilPull,IL.every); document.addEventListener('visibilitychange',()=>{ if(!document.hidden) ilPull(); });
/* ---------- the slate's own games, closed the same way ---------- */
function lvTop(g){
  const f=FEED[g.id], live=isLive(g.id), fin=f&&f.st.s==='post', on=!!(f&&f.st.s!=='pre'), st=stateOf(g), sim=st.mode==='sim'&&st.started, L=llLines(g), book=on?(L.kind==='ok'?L.rows:null):null, X=g.lines||{}, dec=x=>x==null||!isFinite(x)?null:x;
  let proj=null; try{ proj=on||sim?teamProbs(g,st,true).projTotal:g.crossroads.projTotal; }catch(e){}
  const pre=!on&&!sim, soc=(g.key||g.lg)==='soccer', cell=s=>{ const o=s==='away'?'over':'under', sp=book&&book.spr[s], t=book&&book.tot[o], w=book&&book.ml[s];
    if(pre) return {spr:ilOdd(dec(s==='home'?X.sprHome:X.sprAway)==null?'':sg(s==='home'?X.sprHome:X.sprAway),dec(s==='home'?X.prHome:X.prAway)),tot:ilOdd(dec(X.total)==null?'':(s==='away'?'O ':'U ')+X.total,dec(s==='away'?X.over:X.under)),ml:ilOdd('',dec(s==='home'?X.mlHome:X.mlAway))};
    return {spr:ilOdd(sp&&sp.line!=null?sg(+sp.line):'',sp?+sp.odds:null),tot:ilOdd(t&&t.line!=null?(s==='away'?'O ':'U ')+t.line:'',t?+t.odds:null),ml:ilOdd('',w?+w.odds:null)}; };
  const pts=s=>on?(s==='home'?f.hs:f.as):sim?st[s]:null;
  const rows=['away','home'].map(s=>{ const p=pts(s); return Object.assign({n:g.teams[s].short,chip:chipOf(g.teams[s]),pts:'<span class="ilp big">'+(p==null?'':p)+'</span>'},cell(s)); });
  const det=String((f&&f.st.det)||'').trim(), note=on&&!fin&&!book?' · no live FanDuel line right now':'';
  return ilTop({id:g.id,act:'lv-card',open:!!IL.us[g.id],tag:(typeof LGS!=='undefined'&&LGS[keyOf(g)])||g.league,live:live,when:live?det||'Live':fin?det||'Final':sim?'Simulated':g.start,rows:rows,foot:fin?'':(proj!=null&&isFinite(proj)?'Projected total <b class="mono">'+n1(proj)+'</b>'+(soc?' goals':''):'')+note,sprName:keyOf(g)==='mlb'?'Run line':keyOf(g)==='nhl'?'Puck line':'Spread'});
}
function lvRetop(gid){ const a=E('live-'+gid), b=a&&a.querySelector('.ilh'); if(!b) return; try{ const h=lvTop(G[gid]); if(b._h===h) return; const t=document.createElement('div'); t.innerHTML=h; t.firstElementChild._h=h; b.replaceWith(t.firstElementChild); }catch(e){} }
/* taps: opening a card must not jump the page */
document.addEventListener('click',function(e){ const t=e.target.closest&&e.target.closest('[data-act="il-open"],[data-act="il-f"],[data-act="lv-card"]'); if(!t) return; e.preventDefault(); e.stopPropagation(); S.pressing=false;
  const a=t.getAttribute('data-act'), id=t.getAttribute('data-id');
  if(a==='il-f'){ IL.f=t.getAttribute('data-k'); IL.sig=''; const c=E('il-chips'), x=c?c.scrollLeft:0; render(); const c2=E('il-chips'); if(c2) c2.scrollLeft=x; return; }
  if(a==='lv-card'){ IL.us[id]=!IL.us[id]; redrawCard(id); const b=document.querySelector('#live-'+CSS.escape(id)+' .ilh'); if(b) b.focus({preventScroll:true}); return; }
  if(IL.open[id]){ delete IL.open[id]; delete IL.det[id]; } else { IL.open[id]=Date.now(); ilDetail(id); } ilPaint(); },true);
document.addEventListener('toggle',function(e){ const t=e.target; if(t&&t.classList&&t.classList.contains('ilmore')) IL.more[t.getAttribute('data-k')]=t.open; },true);
try{ if(window.__LS) window.__LS.il={IL:IL,event:ilEvent,markets:ilMarkets,model:ilModel,ttGame:ilTTGame,ttMatch:ilTTMatch,ttRace:ilTTRace,goalRace:ilGoalRace,goals:ilGoals,setOdds:ilSetOdds,paint:ilPaint,pull:ilPull}; }catch(e){}
/* a link that opens straight on the Live tab, with a sport if wanted: .../#live or .../#live=tennis */
try{ const m=/^#live(?:=(\w+))?$/.exec(location.hash); if(m){ S.view='live'; if(m[1]&&(m[1]==='us'||IL_SP.some(s=>s[0]===m[1]))) IL.f=m[1]; } }catch(e){}
