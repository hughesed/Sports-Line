/* ================= live game lines: basketball and football =================
   Eddie, 2026-12-27: "show if the projected total is trending down or up", a sharper spread, halves and quarters (total, spread, moneyline), race to 15 / 20 each quarter,
   no player props. One card on the Live tab, the big screen and (short) on the home board, in place of the old live over / under list.
   - Numbers: src/gamemodel.js on ESPN's score timeline (doc.tl, every score change), so they move with every basket.
   - Lines: FanDuel's in-play line where the bot's last pull has one (engine/fdapi.py refresh_live: main, tt, per, race). Where it has none the card starts at the
     model's own number, says so, and shows no price. Any line can be set to what your book shows (minus / plus, or tap the number); the chances follow.
   - Full-game FanDuel lines go on the practice slip like before (fl: tokens). Half, quarter and race lines open FanDuel: the practice bank cannot settle them yet.
   - "Leans" need a FanDuel line pulled in the last 3 minutes; against an older one a gap is usually just the line having moved. */
const GLX={seg:{},line:{},lean:0.55,freshMin:3,maxAge:20};
const GL_NAME={game:'Game',h1:'1st half',h2:'2nd half',q1:'Q1',q2:'Q2',q3:'Q3',q4:'Q4'};
const GL_WIN={nba:360,wnba:300,cbb:300,nfl:600,cfb:600};            // the trend looks back this many seconds of game time
const GL_BAND={bb:[[1,5],[6,10],[11,200]],fb:[[1,6],[7,12],[13,200]]};
/* ESPN's plays -> every score change: [second, home, away] */
function glTimeline(key,plays){
  const P=GM[key]; if(!P) return []; const n=P.halves?2:4, len=P.T/n, out=[], rows=[];
  (plays||[]).forEach((p,i)=>{ const q=(p.period||{}).number; if(!q||p.homeScore==null||p.awayScore==null) return; const c=parseClock((p.clock||{}).displayValue), left=c[0]*60+c[1];
    rows.push([q<=n?(q-1)*len+Math.max(0,len-left):P.T+(q-n-1)*P.ot+Math.max(0,P.ot-left),sToi(p.homeScore),sToi(p.awayScore),i]); });
  rows.sort((a,b)=>a[0]-b[0]||a[3]-b[3]); let h=0,a=0;
  rows.forEach(r=>{ const H=Math.max(h,r[1]), A=Math.max(a,r[2]); if(H!==h||A!==a){ h=H; a=A; out.push([Math.round(r[0]),h,a]); } });
  return out;
}
function glPre(g,useModel){
  const cr=g.crossroads||{}, L=g.lines||{}, mix=(book,own)=>book==null||!isFinite(book)?own:(!useModel||own==null||!isFinite(own))?book:0.85*book+0.15*own;
  const mar=mix(L.sprHome==null?null:-L.sprHome,cr.projMargin), tot=mix(L.total,cr.projTotal); return tot>0&&isFinite(mar)?{mar:mar,tot:tot}:null; }
/* the live model behind every full-game number on the page (teamProbs) */
function glProbs(g,st,useModel){
  const P=GM[g.key||g.lg], pre=glPre(g,useModel); if(!pre) return null; const n=glNow(g,st);
  const r=gmSeg(P,pre,n.x,st.home+st.away,{h:st.home,a:st.away},'game'); if(n.ot&&!st.final) glOt(P,pre,n,r,st);
  if(st.final){ const m=st.home-st.away, t=st.home+st.away; return {win:m>0?1:m<0?0:.5,cover:l=>m+l>0?1:m+l<0?0:.5,over:l=>t>l?1:0,projMargin:m,projTotal:t,ctx:CTX_NEUTRAL,projHome:st.home,projAway:st.away}; }
  return {win:r.win,cover:r.cover,over:r.over,projMargin:r.M,projTotal:r.T,ctx:useModel?ctxOf(g,st):CTX_NEUTRAL,projHome:r.h,projAway:r.a};
}
/* overtime: what is left of the extra period at the game's normal scoring rate */
function glOt(P,pre,n,r,st){ const d=Math.max(0.0005,n.otLeft/P.T), t=pre.tot*d, m=pre.mar*d, sT=Math.sqrt(P.vT[0]*d), sM=Math.sqrt(P.vM[0]*d);
  r.T=st.home+st.away+t; r.M=st.home-st.away+m; r.h=(r.T+r.M)/2; r.a=(r.T-r.M)/2; r.done=false; r.left=d; r.rest={t:t,m:m,sT:sT,sM:sM,d:d};
  r.over=L=>1-phi((L-r.T)/sT); r.cover=L=>phi((r.M+L)/sM); r.win=r.cover(0); const s2=Math.sqrt(sT*sT+sM*sM)/2; r.team=(side,L)=>1-phi((L-(side==='home'?r.h:r.a))/s2); r.band=(lo,hi)=>phi((hi+.5-r.M)/sM)-phi((lo-.5-r.M)/sM); }
function glNow(g,st){
  const P=GM[g.key||g.lg], f=FEED[g.id], n=P.halves?2:4, sim=st.mode==='sim'||!f||!f.st;
  if(sim) return {x:st.f,el:st.f*P.T,ot:false,otLeft:0};
  const per=f.st.per||1, c=parseClock(f.st.clk), left=c[0]*60+c[1];
  if(per>n) return {x:1,el:P.T,ot:true,otLeft:Math.min(P.ot,left)};
  const len=P.T/n, el=(per-1)*len+Math.max(0,len-left); return {x:el/P.T,el:el,ot:false,otLeft:0};
}
const glAt=(tl,s)=>{ let r=[0,0]; for(let i=0;i<tl.length;i++){ if(tl[i][0]<=s) r=[tl[i][1],tl[i][2]]; else break; } return r; };
/* everything the card needs for one game */
function glBuild(g){
  const st=stateOf(g), P=GM[g.key||g.lg], pre=glPre(g,true), f=FEED[g.id]; if(!pre||!f) return null;
  const n=glNow(g,st), tl=(f.tl||[]).filter(r=>r[1]<=st.home&&r[2]<=st.away).slice(), known=!!(f.tl&&f.tl.length)||st.home+st.away===0;
  const last=tl.length?tl[tl.length-1]:[0,0,0]; if(last[1]!==st.home||last[2]!==st.away) tl.push([n.ot?P.T+1:Math.round(n.el),st.home,st.away]);
  const segs=['game'].concat(P.halves?['h1','h2']:['h1','h2','q1','q2','q3','q4']).filter(s=>s==='game'||(known&&!n.ot&&n.x<GM_SEG[s][1]));
  const out={g:g,st:st,P:P,pre:pre,now:n,tl:tl,known:known,segs:segs,R:{}};
  segs.forEach(s=>{ const b=glAt(tl,GM_SEG[s][0]*P.T-(s==='game'?0:.001)), open=n.x>=GM_SEG[s][0], sc=open?{h:st.home-(s==='game'?0:b[0]),a:st.away-(s==='game'?0:b[1])}:{h:0,a:0};
    const r=gmSeg(P,pre,n.x,st.home+st.away,sc,s); if(s==='game'&&n.ot) glOt(P,pre,n,r,st); r.sc=sc; r.base=b; r.open=open; r.seg=s; out.R[s]=r; });
  return out;
}
/* the projected total of a segment as it stood at second s */
function glProjAt(D,seg,s){ const P=D.P, x=Math.max(0,Math.min(1,s/P.T)), q=glAt(D.tl,s), b=glAt(D.tl,GM_SEG[seg][0]*P.T-.001), o=x>=GM_SEG[seg][0];
  return gmSeg(P,D.pre,x,q[0]+q[1],seg==='game'?{h:q[0],a:q[1]}:o?{h:q[0]-b[0],a:q[1]-b[1]}:{h:0,a:0},seg).T; }
function glTrend(D,seg){
  const T=D.R[seg].T, s0=GM_SEG[seg][0]*D.P.T, el=D.now.el, start=glProjAt(D,seg,0), W=GL_WIN[D.g.key||D.g.lg], back=Math.max(0,el-W);
  const ago=glProjAt(D,seg,back), d=T-ago, pts=[]; for(let i=0;i<=28;i++) pts.push(i===28?T:glProjAt(D,seg,el*i/28));
  return {now:T,start:start,d:d,dir:d>=1.5?'up':d<=-1.5?'down':'flat',mins:Math.round((el-back)/60),pts:pts,sinceStart:T-start,s0:s0};
}
/* FanDuel's line for a market of a segment */
function glEv(g){ const e=lfEvent(g), age=e?lfAge(e):null; return e&&age!=null&&age<=GLX.maxAge?{e:e,age:age}:null; }
function glBook(F,seg){ if(!F) return {tt:{},race:{}}; const e=F.e, s=seg==='game'?{ml:(e.main||{}).ml,spread:(e.main||{}).spread,total:(e.main||{}).total,tt:e.tt,race:e.race}:((e.per||{})[seg]||{});
  return {ml:s.ml,spread:s.spread,total:s.total,tt:s.tt||{},race:s.race||{}}; }
const glPct=p=>p>.99?'99%+':p<.01?'<1%':pct(p);
const glHalf=x=>Math.floor(x)+.5;
/* the line shown for a market: yours, FanDuel's, or the model's own number */
function glLine(g,seg,k,fd,own){ const mine=GLX.line[g.id+'|'+seg+'|'+k]; if(mine!=null) return {v:mine,src:'you'}; if(fd!=null&&isFinite(fd)) return {v:+fd,src:'fd'}; return {v:own,src:'own'}; }
function glMarkets(D,seg){
  const g=D.g, r=D.R[seg], F=glEv(g), B=glBook(F,seg), A=g.teams.away, H=g.teams.home, out=[], pr=x=>lfFd(x);
  const cell=(lab,p,fd,use,tok)=>({lab:lab,p:p,price:use&&fd?+fd.odds:null,link:use&&fd?fd.link:null,tok:use&&fd&&seg==='game'?tok:null});
  { const o=pr(B.total&&B.total.over), u=pr(B.total&&B.total.under), L=glLine(g,seg,'tot',o&&o.line,glHalf(r.T)), use=L.src==='fd', p=r.over(L.v);
    out.push({k:'tot',name:'Total points',line:L,cells:[cell('Over '+L.v,p,o,use,'fl:'+g.id+':tot:over:'+L.v),cell('Under '+L.v,1-p,u,use,'fl:'+g.id+':tot:under:'+L.v)]}); }
  { const h=pr(B.spread&&B.spread.home), a=pr(B.spread&&B.spread.away), L=glLine(g,seg,'spr',h&&h.line,-(Math.round(r.M-.5)+.5)), use=L.src==='fd', p=r.cover(L.v);
    out.push({k:'spr',name:'Spread',line:L,cells:[cell(A.abbr+' '+sg(-L.v),1-p,a,use,'fl:'+g.id+':spr:away:'+(-L.v)),cell(H.abbr+' '+sg(L.v),p,h,use,'fl:'+g.id+':spr:home:'+L.v)]}); }
  { const h=pr(B.ml&&B.ml.home), a=pr(B.ml&&B.ml.away); out.push({k:'ml',name:seg==='game'?'To win':'Wins the '+(seg[0]==='h'?'half':'quarter'),note:seg==='game'?'':'a tie is a push',cells:[cell(A.abbr,1-r.win,a,true,'fl:'+g.id+':ml:away'),cell(H.abbr,r.win,h,true,'fl:'+g.id+':ml:home')]}); }
  const races=D.P.ev==='bb'?(seg[0]==='q'?[15,20]:[]):(seg==='game'?[10,15,20]:[]);
  races.forEach(X=>{ const fd=B.race[X]||B.race[String(X)]||{}, first=glFirst(D,seg,X), q=first?null:gmRace(D.P,r.rest,r.sc.h,r.sc.a,X);
    out.push({k:'race'+X,race:X,name:'Race to '+X,first:first,none:q?q.none:0,cells:first?[]:[cell(A.abbr+' first',q.away,pr(fd.away),true,null),cell(H.abbr+' first',q.home,pr(fd.home),true,null)]}); });
  if(seg==='game'||seg[0]==='h'||B.tt.home||B.tt.away) ['away','home'].forEach(side=>{ const tt=B.tt[side]||{}, o=pr(tt.over), u=pr(tt.under), t=g.teams[side], L=glLine(g,seg,'tt'+side,o&&o.line,glHalf(side==='home'?r.h:r.a)), use=L.src==='fd', p=r.team(side,L.v);
    out.push({k:'tt'+side,name:t.abbr+' points',line:L,cells:[cell('Over '+L.v,p,o,use,'fl:'+g.id+':tt:'+side+':over:'+L.v),cell('Under '+L.v,1-p,u,use,'fl:'+g.id+':tt:'+side+':under:'+L.v)]}); });
  return out;
}
/* who got to X first in the segment, if someone has */
function glFirst(D,seg,X){ const s=GM_SEG[seg], b=D.R[seg].base; if(!D.R[seg].open) return null;
  for(let i=0;i<D.tl.length;i++){ const t=D.tl[i]; if(t[0]<s[0]*D.P.T) continue; if(t[1]-(seg==='game'?0:b[0])>=X) return 'home'; if(t[2]-(seg==='game'?0:b[1])>=X) return 'away'; } return null; }
const glImpl=o=>o<0?-o/(100-o):100/(100+o);
/* the few spots where the model is on one side of a FanDuel line that is fresh enough to compare */
function glLeans(D){ const F=glEv(D.g); if(!F||F.age>GLX.freshMin) return []; const out=[];
  D.segs.forEach(s=>glMarkets(D,s).forEach(m=>{ if(m.line&&m.line.src!=='fd') return; m.cells.forEach(c=>{ if(c.price==null||c.price<-400||c.price>250||c.p<(m.k==='ml'||m.race?.35:GLX.lean)) return; const e=c.p-glImpl(c.price); if(e>=.03&&e<=.2) out.push({seg:s,m:m,c:c,edge:e}); }); }));
  const seen={}; return out.sort((a,b)=>b.edge-a.edge).filter(x=>{ const k=x.seg+(x.m.k==='ml'||x.m.k==='spr'?'side':x.m.k); if(seen[k]) return false; seen[k]=1; return true; }).slice(0,3); }
/* ---------- drawing ---------- */
function glSpark(t,line,seg){
  const W=132,H=40, ys=t.pts.concat(line!=null?[line]:[]), lo=Math.min.apply(null,ys), hi=Math.max.apply(null,ys), sp=Math.max(6,hi-lo), mid=(hi+lo)/2, Y=v=>H/2-(v-mid)/sp*(H-8), X=i=>3+i*(W-8)/(t.pts.length-1);
  return '<svg class="glsp" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Projected total through the game">'+(line!=null?'<line x1="0" x2="'+W+'" y1="'+Y(line).toFixed(1)+'" y2="'+Y(line).toFixed(1)+'" class="ln"/>':'')+'<path d="'+t.pts.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join('')+'"/><circle cx="'+X(t.pts.length-1).toFixed(1)+'" cy="'+Y(t.now).toFixed(1)+'" r="3"/></svg>'; }
function glHero(D,seg){
  const t=glTrend(D,seg), r=D.R[seg], B=glBook(glEv(D.g),seg), fd=lfFd(B.total&&B.total.over), L=glLine(D.g,seg,'tot',fd&&fd.line,null);
  const word=t.dir==='up'?'▲ Trending up':t.dir==='down'?'▼ Trending down':'Holding steady', mv=(t.d>=0?'+':'−')+n1(Math.abs(t.d));
  const so=r.sc.h+r.sc.a;
  return '<div class="glhero '+t.dir+'"><div class="glh1"><span class="small muted">'+(seg==='game'?'Projected total':GL_NAME[seg]+' projected total')+'</span><b class="mono">'+n1(t.now)+'</b><span class="gltr">'+word+'</span></div><div class="glh2">'+glSpark(t,L.v,seg)+'<span class="small muted">'+(t.mins>=1?mv+' in the last '+t.mins+' min of play':'just started')+'</span></div>'+
    '<div class="small muted glh3">'+(r.open?so+' scored so far':'not started yet')+' · expected before the game '+n1(t.start)+(L.v!=null?' · '+(L.src==='you'?'your line ':'FanDuel ')+L.v:'')+'</div></div>'; }
function glCell(c,lead){
  const cls='glc'+(lead?' lead':''), inner='<span class="l">'+esc(c.lab)+'</span><b>'+esc(glPct(c.p))+'</b><span class="p mono">'+(c.price!=null?fo(c.price)+(c.tok?'':' ↗'):'')+'</span>';
  if(c.tok) return '<button class="'+cls+(inSlip(c.tok)?' on':'')+'" data-act="leg" data-tok="'+esc(c.tok)+'" aria-pressed="'+inSlip(c.tok)+'">'+inner+'</button>';
  if(c.link&&/^https:\/\//i.test(c.link)) return '<a class="'+cls+'" href="'+esc(c.link)+'" target="_blank" rel="noopener" aria-label="'+esc(c.lab)+', open on FanDuel">'+inner+'</a>';
  return '<div class="'+cls+'">'+inner+'</div>'; }
function glRow(D,seg,m){
  const at='data-gid="'+esc(D.g.id)+'" data-seg="'+seg+'" data-k="'+m.k+'"', L=m.line, src=!L?'':L.src==='fd'?'FanDuel':L.src==='you'?'your line':'our number';
  const step=L?'<span class="glst"><button data-act="gl-dn" '+at+' data-v="'+L.v+'" aria-label="Lower the line">−</button><button class="v mono" data-act="gl-set" '+at+' data-v="'+L.v+'" aria-label="Type a line">'+(m.k==='spr'?esc(D.g.teams.home.abbr)+' '+sg(L.v):L.v)+'</button><button data-act="gl-up" '+at+' data-v="'+L.v+'" aria-label="Raise the line">+</button></span>':'';
  const head='<div class="glrh"><span><b>'+esc(m.name)+'</b> <span class="small muted">'+(src||esc(m.note||''))+'</span>'+(L&&L.src==='you'?' <button class="linkbtn small" data-act="gl-rs" '+at+'>reset</button>':'')+'</span>'+step+'</div>';
  if(m.race&&m.first) return '<div class="glr">'+head+'<div class="small muted">'+esc(D.g.teams[m.first].abbr)+' got there first.</div></div>';
  const hi=m.cells[0].p>=m.cells[1].p?0:1, max=m.cells[hi].p;
  return '<div class="glr">'+head+'<div class="glcs">'+m.cells.map((c,i)=>glCell(c,i===hi&&max>=GLX.lean)).join('')+'</div>'+(m.race&&m.none>=.05?'<div class="small muted">Nobody gets there: '+pct(m.none)+'</div>':'')+'</div>'; }
function glMargin(D){ const r=D.R.game, bs=GL_BAND[D.P.ev], one=(side,b)=>side==='home'?r.band(b[0],b[1]):r.band(-b[1],-b[0]);
  return '<details class="ihow glm" '+(GLX.mopen?'open':'')+'><summary>Winning margin chances</summary><table class="glt"><tr><th></th>'+bs.map(b=>'<th>'+(b[1]>99?b[0]+'+':b[0]+'–'+b[1])+'</th>').join('')+'</tr>'+['away','home'].map(s=>'<tr><th>'+esc(D.g.teams[s].abbr)+' by</th>'+bs.map(b=>'<td class="mono">'+esc(glPct(one(s,b)))+'</td>').join('')+'</tr>').join('')+'</table></details>'; }
/* a problem in one game's card stays in that card: it never stops the Live page or the home board from drawing */
function glHtml(g,compact){
  try{ return glHtmlRaw(g,compact); }catch(e){ try{ console.warn('live lines',g&&g.id,e); }catch(_){} return compact?'':'<h3>Live game lines</h3><div class="small muted">These lines could not be worked out right now. The score still updates.</div>'; }
}
function glHtmlRaw(g,compact){
  const f=FEED[g.id], st=stateOf(g), head='<h3>Live game lines <span class="hint">trend, spread, halves, quarters</span></h3>';
  if(!f||f.st.s==='pre'||!st.started) return compact?'':head+'<div class="small muted">Once the game starts this shows where the total is heading, the spread, and every half and quarter.</div>';
  if(st.final||f.st.s==='post') return compact?'':head+'<div class="small muted">The game is over.</div>';
  const D=glBuild(g); if(!D) return compact?'':head+'<div class="small muted">No pregame line for this game, so there is nothing to project from.</div>';
  if(compact) return '<h3>Where it is heading</h3>'+glHero(D,'game')+'<div class="small muted">'+D.segs.filter(s=>s!=='game'&&D.R[s].open).map(s=>GL_NAME[s]+': '+(D.R[s].sc.h+D.R[s].sc.a)+' now, projected '+n1(D.R[s].T)).join(' · ')+'</div>';
  let seg=GLX.seg[g.id]||'game'; if(D.segs.indexOf(seg)<0) seg='game';
  const F=glEv(g), ln=glLeans(D), T=D.segs.map(s=>'<button data-act="gl-seg" data-gid="'+esc(g.id)+'" data-seg="'+s+'" aria-pressed="'+(s===seg)+'">'+GL_NAME[s]+(s!=='game'&&D.R[s].open?' <i>now</i>':'')+'</button>').join('');
  const n=F?Object.keys(F.e.per||{}).length:0;
  const meta=F?'<div class="small lfmeta'+(F.age>GLX.freshMin?' llstale':'')+'">FanDuel lines pulled '+esc(llAgeText(F.age))+(F.age>GLX.freshMin?'. The score has moved since, so set the line your book shows now before you trust a gap.':'.')+(n?'':' No half or quarter lines were posted in that pull.')+'</div>'
    :'<div class="small lfmeta">No current FanDuel line for this game, so the card starts at our own number (a coin flip by design). Set each line to what your book shows.</div>';
  const lean=ln.length?'<div class="glle"><b>Leans vs FanDuel</b>'+ln.map(x=>'<button data-act="gl-seg" data-gid="'+esc(g.id)+'" data-seg="'+x.seg+'"><span>'+GL_NAME[x.seg]+' · '+(x.m.k.indexOf('tt')===0||x.m.race?esc(x.m.name)+' ':'')+esc(x.c.lab)+(x.m.k==='ml'?' to win':'')+'</span><span class="mono">'+pct(x.c.p)+' vs '+pct(glImpl(x.c.price))+' at '+fo(x.c.price)+'</span></button>').join('')+'</div>':'';
  return head+glHero(D,seg)+lean+'<div class="glsg" role="group" aria-label="Part of the game">'+T+'</div>'+glMarkets(D,seg).map(m=>glRow(D,seg,m)).join('')+(seg==='game'?glMargin(D):'')+meta+
    '<details class="ihow"><summary>How to read this</summary><div class="small muted">The percent is how often that side comes in from this score and clock. At −110 a bet needs 52.4% to break even. A trend tells you where the total is going, not that the bet is good: books move their line with it, and in past games a hot or cold start mostly faded. Only the gap between the percent and the price matters.</div></details>'; }
/* taps */
function glPaint(gid){ const g=G[gid]; if(!g) return; const el=document.getElementById('lv-ou-'+gid); if(el) el.innerHTML=lfHtml(g); if(typeof FSV!=='undefined'&&FSV.gid===gid){ const f=document.getElementById('fs-ou'); if(f) f.innerHTML=lfHtml(g); } }
document.addEventListener('click',function(e){ const t=e.target.closest&&e.target.closest('[data-act^="gl-"]'); if(!t) return; e.preventDefault(); e.stopPropagation();
  const a=t.getAttribute('data-act'), gid=t.getAttribute('data-gid'), seg=t.getAttribute('data-seg'), key=gid+'|'+seg+'|'+t.getAttribute('data-k'), v=parseFloat(t.getAttribute('data-v'));
  if(a==='gl-seg') GLX.seg[gid]=seg; else if(a==='gl-up') GLX.line[key]=v+1; else if(a==='gl-dn') GLX.line[key]=v-1; else if(a==='gl-rs') delete GLX.line[key];
  else if(a==='gl-set'){ const spr=t.getAttribute('data-k')==='spr', s=window.prompt(spr?'Spread for '+G[gid].teams.home.abbr+' on your book (for example -6.5)':'The line on your book',String(v)); if(s==null) return; const x=parseFloat(String(s).replace('−','-').replace(/[^0-9.\-]/g,'')); if(isFinite(x)&&Math.abs(x)<400&&(spr||x>=0)) GLX.line[key]=x; }
  glPaint(gid); },true);
document.addEventListener('toggle',function(e){ if(e.target&&e.target.classList&&e.target.classList.contains('glm')) GLX.mopen=e.target.open; },true);
try{ if(window.__LS) window.__LS.gl={build:gid=>glBuild(G[gid]),markets:(gid,s)=>glMarkets(glBuild(G[gid]),s),trend:(gid,s)=>glTrend(glBuild(G[gid]),s),leans:gid=>glLeans(glBuild(G[gid])),timeline:glTimeline,cfg:GLX,GM:GM}; }catch(e){}
