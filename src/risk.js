/* ================= Back from injury: players returning and the teammates who filled in (risk layer) =================
   Eddie's rule (2026-12-03): when a player comes back from an injury, look at him AND at the teammates whose numbers went up while he was out.
   - RETURNER: a player who is active tonight after missing 2+ straight team games, and has played at most 2 games since (or is on the injury
     report as "returning"). His first games back are often on a minutes limit: his overs are left out of every builder, his unders stay.
   - FILLED IN (replacement): a teammate whose stat went up 15%+ (and by a real amount) in the games the returner missed, compared with the games
     they played together. With the returner back that extra role goes away, so his overs are left out of every builder and his FanDuel unders get
     the "with him back" record blended in, with the reason written on the leg.
   Found from the slate's own game logs (pl.slots + st.v15, the same 15 team games for every player of a team), so it needs no extra download.
   Also here: a record check on every player leg (a chance far above the player's own record at that number is pulled back toward the record).
   Practice only. */
const RK={by:new WeakMap(),minRise:0.15};
/* stats compared per sport, and the smallest rise (per game) that counts */
const RK_ST={
  nba:{pts:3,reb:1.5,ast:1.5,fg3:0.8,pra:4}, wnba:{pts:3,reb:1.5,ast:1.5,fg3:0.8,pra:4}, cbb:{pts:3,reb:1.5,ast:1.5,fg3:0.8,pra:4},
  nfl:{rushYds:15,carries:3,recYds:12,rec:1.2,passYds:30}, cfb:{rushYds:15,carries:3,recYds:12,rec:1.2,passYds:30},
  nhl:{sog:0.6,pts:0.3}, mlb:{}
};
/* the returner must matter: his own average in this stat family */
const RK_MIN_ROLE={nba:['pts',8],wnba:['pts',7],cbb:['pts',7],nfl:['rr',25],cfb:['rr',25],nhl:['sog',1.5]};
const rkMean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const rkR1=x=>Math.round(x*10)/10;
function rkStatOf(pl,k){ return (pl&&pl.stats||[]).find(s=>s.key===k)||null; }
/* a player's own value of one stat per team game (eid): null = did not play */
function rkSeries(pl,k){
  const st=rkStatOf(pl,k), sl=pl.slots||[]; if(!st||!Array.isArray(st.v15)||st.v15.length!==sl.length) return null;
  const m={}; sl.forEach((s,i)=>{ if(s&&s.eid&&!s.post) m[s.eid]=s.dnp?null:(st.v15[i]==null?null:+st.v15[i]); }); return m;
}
function rkRoleAvg(pl,key){
  const r=RK_MIN_ROLE[key]; if(!r) return null; const k=r[0];
  if(k==='rr'){ const a=rkStatOf(pl,'rr')||rkStatOf(pl,'rushYds'), b=rkStatOf(pl,'recYds'); if(a&&a.key==='rr') return a.avg; return (a?a.avg||0:0)+(b?b.avg||0:0); }
  const s=rkStatOf(pl,k); return s?s.avg:null;
}
const rkPos=p=>{ const x=String(p||'').toUpperCase(); if(x==='QB') return 'QB'; if(x==='RB'||x==='FB') return 'RB'; if(x==='WR'||x==='TE') return 'WR'; if(x==='G'||x==='PG'||x==='SG') return 'G'; if(x==='F'||x==='SF'||x==='PF') return 'F'; if(x==='C') return 'C'; return x; };
/* who is back from an absence in this game: {pid: {name, side, missed, since, gone, why, src}}
   The engine's own flags decide who missed games (build.py: "Back from an absence: missed N of the last 6 team games, played the latest",
   "Did not play the latest team game (missed N of the last 6)"; propbot.py: "Has not played since ..."; the injury report's "returning").
   The game log slots only give the absence window for the with / without split, and only when they agree with the flag (a log can miss a
   game the player did play when ESPN files it under another event). */
function rkReturners(g){
  const out={};
  (g.players||[]).forEach(pl=>{
    const k=pl.status&&pl.status.kind; if(k==='out'||k==='doubtful'||pl.avail===0) return;
    const fl=(pl.flags||[]).join(' | '); let n=0, since=null, m;
    if((m=fl.match(/Back from an absence: missed (\d+) of the last (\d+) team games, played the latest/i))){ n=+m[1]; since=1; }
    else if((m=fl.match(/Did not play the latest team game \(missed (\d+) of the last (\d+)\)/i))){ n=+m[1]; since=0; }
    const bot=!!(pl.bot&&pl.bot.avoid&&/has not played since|first games? back|back from/i.test(pl.bot.avoid));
    if(!(n>=2||bot||k==='returning')) return;
    /* the absence window from the slots, when they agree with the flag */
    const sl=(pl.slots||[]).filter(s=>s&&s.eid&&!s.post).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    let i=sl.length-1, sn=0; while(i>=0&&!sl[i].dnp){ sn++; i--; }
    let missed=0; while(i>=0&&sl[i].dnp){ missed++; i--; }
    const m6=sl.slice(-6).filter(s=>s.dnp).length, agree=sl.length>=6&&sl.some(s=>!s.dnp)&&(!n||m6===n);
    if(agree&&sn>2&&!bot) return;                                                // came back more than 2 games ago: settled in
    const gone=agree&&missed>=1?sl.slice(i+1,i+1+missed).map(s=>s.eid):null;
    const ss=agree?sn:since;
    const lc=x=>x.charAt(0).toLowerCase()+x.slice(1);
    const why=bot?lc(String(pl.bot.avoid).replace(/:.*/,''))+(n?' (missed '+n+' of the last 6)':''):
      !n?'listed as returning on the injury report':
      ss===0?(missed>=2&&agree?'missed the last '+missed+' games':'missed '+n+' of the last 6 games, including the latest')+'; listed to play tonight':
      (missed>=2&&agree?'back '+ss+' game'+(ss>1?'s':'')+' after missing '+missed+' straight':agree?'in and out: missed '+n+' of the last 6 games':'back after missing '+n+' of the last 6 games');
    out[pl.id]={name:pl.name,side:pl.side,missed:missed||n,since:ss==null?1:ss,gone:gone,src:'log',why:why};
  });
  /* the injury report's "returning" players (full practice, active) who have no card of their own */
  const foot=keyOf(g)==='nfl'||keyOf(g)==='cfb';
  ['home','away'].forEach(side=>{ ((g.teams[side]||{}).injuries||[]).forEach(i=>{ if(i.kind!=='returning'||out[i.id]) return;
    if(foot&&!/^(QB|RB|FB|WR|TE)$/i.test(String(i.pos||''))) return;          // linemen and defenders do not move anyone's props
    if((g.players||[]).some(p=>p.id===i.id||p.name===i.name)) return;
    out['inj:'+i.id]={name:i.name,side:side,pos:i.pos,missed:null,since:0,gone:null,src:'inj',why:'back on the injury report as active'+(i.reason?' ('+String(i.reason).toLowerCase()+')':'')}; }); });
  return out;
}
/* the teammates who filled in: compare each stat in the games the returner missed with the games they played together */
function rkScan(g){
  if(!g) return null; let r=RK.by.get(g); if(r) return r;
  r={ret:{},rep:{}}; RK.by.set(g,r);
  try{
    const key=keyOf(g), stats=RK_ST[key]; if(!stats||!(g.players||[]).length) return r;
    r.ret=rkReturners(g);
    Object.keys(r.ret).forEach(rid=>{ const R=r.ret[rid], Rpl=(g.players||[]).find(p=>p.id===rid);
      /* the returner has to carry a real role, or his return moves nobody */
      if(Rpl){ const role=rkRoleAvg(Rpl,key), mr=RK_MIN_ROLE[key]; if(mr&&role!=null&&role<mr[1]) { R.small=true; return; } }
      const foot=key==='nfl'||key==='cfb', rp=rkPos(Rpl?(Rpl.fam||Rpl.pos):R.pos);
      (g.players||[]).forEach(T=>{ if(T.id===rid||T.side!==R.side) return; const tk=T.status&&T.status.kind; if(tk==='out'||T.avail===0) return;
        /* football: the work goes to the same kind of player (a running back's carries to the other backs, a receiver's targets to the receivers and tight ends) */
        const tp=rkPos(T.fam||T.pos); if(foot&&tp!==rp) return;
        Object.keys(stats).forEach(k=>{
          if(foot&&((rp==='QB')!==(k==='passYds'))) return;
          if(foot&&rp==='WR'&&(k==='rushYds'||k==='carries')) return;
          let A=[], B=[];
          if(Rpl&&R.gone&&R.gone.length){
            const ts=rkSeries(T,k); if(!ts) return;
            const gone={}, withR={}; R.gone.forEach(e=>{ gone[e]=1; }); (Rpl.slots||[]).forEach(s=>{ if(s&&s.eid&&!s.dnp&&!s.post) withR[s.eid]=1; });
            Object.keys(ts).forEach(e=>{ const v=ts[e]; if(v==null) return; if(gone[e]) A.push(v); else if(withR[e]) B.push(v); });
          } else if(R.src==='inj'){
            /* no log for the returner: a same-position teammate whose last 3 games ran well above his own 15-game level */
            if(rkPos(T.pos)!==rkPos(R.pos)) return; const st=rkStatOf(T,k); if(!st||!Array.isArray(st.v15)) return;
            const v=st.v15.filter(x=>x!=null).map(Number); if(v.length<6) return; A=v.slice(-3); B=v.slice(0,-3);
          } else return;
          if(A.length<2||B.length<2) return;
          const a=rkMean(A), b=rkMean(B); if(a==null||b==null||b<0) return;
          const rise=b>0?a/b-1:(a>0?1:0); if(rise<RK.minRise||a-b<stats[k]) return;
          const rep=r.rep[T.id]||(r.rep[T.id]={name:T.name,side:T.side,from:{},stats:{}});
          rep.from[R.name]=1;
          const prev=rep.stats[k]; if(!prev||rise>prev.rise) rep.stats[k]={a:rkR1(a),b:rkR1(b),nA:A.length,nB:B.length,rise:rise,from:R.name,with:B.slice(),soft:R.src==='inj'}; });
      }); });
  }catch(e){ try{ console.error('Line Scout: back-from-injury scan failed',g&&g.id,e); }catch(_){} }
  return r;
}
function rkGameOf(pl){ if(!pl) return null; if(pl._rkg) return pl._rkg; for(const g of (DATA.games||[])){ if((g.players||[]).indexOf(pl)>=0){ try{ Object.defineProperty(pl,'_rkg',{value:g,enumerable:false}); }catch(e){} return g; } } return null; }
/* is this player a returner / a fill-in tonight? */
function rkRet(pl){ const g=rkGameOf(pl); if(!g) return null; const r=rkScan(g); const x=r&&r.ret[pl.id]; return x&&!x.small?x:null; }
function rkRep(pl){ const g=rkGameOf(pl); if(!g) return null; const r=rkScan(g); return (r&&r.rep[pl.id])||null; }
function rkRepTxt(rep,k){ const s=k&&rep.stats[k]||rep.stats[Object.keys(rep.stats)[0]]; if(!s) return ''; const lab=(typeof BOT_ST!=='undefined'&&BOT_ST[k])||k;
  return s.soft?surname(s.from)+' is back: '+lab+' ran '+s.a+' over his last 3 vs '+s.b+' before'
    :surname(s.from)+' is back: '+s.b+' '+lab+' with him ('+s.nB+' g) vs '+s.a+' while he was out ('+s.nA+' g)'; }

/* ---------- hooks into the builders (bot.js / home_picks.js): every builder already asks botOverOK / botAvoid / hpLegs ---------- */
(function(){
  if(typeof botOverOK!=='function'||typeof hpLegs!=='function') return;
  const okOver=botOverOK, avoid=botAvoid, notes=botNotesFor, legs=hpLegs;
  /* no overs in the picks for a returner (minutes limit) or a fill-in (his extra role is gone) */
  botOverOK=function(pl){ return okOver(pl)&&!rkRet(pl)&&!rkRep(pl); };
  /* the bot keeps a player who has just come back out of the picks entirely; his UNDERS are fine (the overs stay out through botOverOK) */
  botAvoid=function(pl){ const a=avoid(pl); if(a&&/has not played since|first games? back|back from/i.test(a)) return null; return a; };
  botNotesFor=function(pl,st){ const out=notes(pl,st); const r=rkRet(pl), p=rkRep(pl);
    if(r) out.push('<span class="w">Back from injury: '+esc(r.why)+'. Overs left out of the picks (minutes are often limited at first); unders only.</span>');
    if(p) out.push('<span class="w">Filled in while '+esc(Object.keys(p.from).map(surname).join(', '))+' '+(Object.keys(p.from).length>1?'were':'was')+' out: '+esc(rkRepTxt(p,st&&p.stats[st.key]?st.key:null))+'. Overs left out of the picks; unders favoured.</span>');
    return out; };
  /* legs: the fill-in's unders get his "with the returner" record blended in; every player leg gets the record check */
  hpLegs=function(g){ const ls=legs(g); if(!ls||ls._rk) return ls; try{ rkApply(g,ls); }catch(e){ try{ console.error('Line Scout: risk layer failed',e); }catch(_){} } try{ Object.defineProperty(ls,'_rk',{value:1,enumerable:false}); }catch(e){} return ls; };
  try{ if(window.__LS&&window.__LS.hp) window.__LS.hp.legs=hpLegs; if(window.__LS&&window.__LS.bot){ window.__LS.bot.overOK=botOverOK; window.__LS.bot.avoid=botAvoid; window.__LS.bot.notes=botNotesFor; } }catch(e){}
})();
/* the record check: how often the player cleared (or stayed under) this number in his last 15 full games. A chance more than 15 points above that
   record (12 points of slack) is pulled 60% of the way back to it (a 90% leg on a player who cleared it 9 of 15 times is not a 90% leg). Unders of a fill-in use the games WITH
   the returner as the record instead. */
const RK_GAP=0.12, RK_PULL=0.6;
function rkApply(g,ls){
  ls.forEach(l=>{ if(!l||!l.spec||l.spec.k!=='prop'||!l.pid) return; const pl=findPlayer(g,l.pid); if(!pl) return; const st=rkStatOf(pl,l.spec.stat); if(!st) return;
    const T=+l.spec.T, under=l.spec.dir==='lt'; if(!isFinite(T)) return;
    const rep=rkRep(pl), rs=rep&&rep.stats[l.spec.stat];
    if(under&&rs&&rs.with&&rs.with.length>=2){                     // fill-in's under: his numbers with the returner on the floor
      const emp=rs.with.filter(x=>x<T).length/rs.with.length, w=rs.with.length/(rs.with.length+3), p0=l.p;
      const p1=clamp(l.p+(emp-l.p)*w*0.6,0.02,0.95); l.p=l.ps=p1; l.rk='rep';
      l.why=(l.why?l.why+'; ':'')+rkRepTxt(rep,l.spec.stat)+(Math.abs(p1-p0)>=0.01?' (chance '+(p1>p0?'+':'−')+Math.round(Math.abs(p1-p0)*100)+' pts)':''); return; }
    if(under&&rkRet(pl)){ l.rk='ret'; l.why=(l.why?l.why+'; ':'')+'Back from injury: '+rkRet(pl).why; }
    const rec=l.rec; if(!rec||!rec.n||rec.n<8) return;
    const hr=rec.h/rec.n; if(l.p-hr>RK_GAP){ const p0=l.p; l.p=l.ps=clamp(l.p-(l.p-hr-RK_GAP)*RK_PULL,0.02,0.97); l.rkRec=1;
      if(p0-l.p>=0.015) l.why=(l.why?l.why+'; ':'')+'Record check: '+rec.h+'/'+rec.n+' at this number, chance held back '+Math.round((p0-l.p)*100)+' pts'; }
  });
}
/* gold needs a record to match: a player leg rated 85%+ (gold slip / gold pick range) whose player cleared that number in under 80% of his last 8+
   full games is capped just under 85%, so it can still be a combo or parlay leg but never gold */
const RK_GOLD_REC=0.8;
(function(){
  if(typeof goldLegsOf!=='function') return; const gl=goldLegsOf;
  goldLegsOf=function(g){ const ls=gl(g); if(!ls||ls._rkg) return ls;
    ls.forEach(l=>{ const r=l.rec; if(!l.spec||l.spec.k!=='prop'||!r||!r.n||r.n<8||l.ps<0.85) return; if(r.h/r.n>=RK_GOLD_REC) return;
      l.ps=l.p=0.849; l.rkGold=1; l.bot=(l.bot?l.bot+' · ':'')+'record '+r.h+'/'+r.n+': not gold'; });
    try{ Object.defineProperty(ls,'_rkg',{value:1,enumerable:false}); }catch(e){} return ls; };
  try{ if(window.__LS&&window.__LS.gold) window.__LS.gold.legs=goldLegsOf; }catch(e){}
})();
/* every returner and fill-in on the board, for the Overs & Unders section and the simulator */
function rkBoard(){ const out=[]; (DATA.games||[]).forEach(g=>{ const r=rkScan(g); if(!r) return;
  Object.keys(r.ret).forEach(id=>{ const x=r.ret[id]; if(!x.small) out.push({g:g,kind:'ret',id:id,x:x}); });
  Object.keys(r.rep).forEach(id=>out.push({g:g,kind:'rep',id:id,x:r.rep[id]})); }); return out; }
try{ if(window.__LS) window.__LS.rk={scan:rkScan,ret:rkRet,rep:rkRep,board:rkBoard,apply:rkApply}; }catch(e){}
