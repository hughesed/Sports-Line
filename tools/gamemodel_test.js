// Checks src/gamemodel.js on real games it was not fitted on: node tools/gamemodel_test.js <games.json>
// games.json = {nba:[{m: closing home margin, t: expected total, tl: [[second, home, away], ...]}], nfl:[...]}, built from public play-by-play (sportsdataverse, nflverse)
const fs=require('fs'), path=require('path');
const erf=x=>{ const s=x<0?-1:1; x=Math.abs(x); const t=1/(1+0.3275911*x); return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x)); };
const phi=x=>0.5*(1+erf(x/Math.SQRT2));
const M=new Function('phi',fs.readFileSync(path.join(__dirname,'..','src','gamemodel.js'),'utf8')+';return {GM,gmSeg,gmRest,gmRace,GM_SEG};')(phi);
const D=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const at=(tl,s)=>{ let r=[0,0]; for(const x of tl){ if(x[0]<=s) r=[x[1],x[2]]; else break; } return r; };
let bad=0;
for(const lg of ['nba','nfl']){ const P=M.GM[lg], B={};
  const put=(k,p,y)=>{ const f=Math.max(p,1-p), hit=p>=.5?y:1-y, b=Math.min(9,Math.floor(f*20)-10); ((B[k]=B[k]||{})[b]=B[k][b]||[0,0,0]); const c=B[k][b]; c[0]++; c[1]+=f; c[2]+=hit; };
  for(const g of D[lg]) for(let c=1;c<16;c++){ const x=c/16, now=at(g.tl,x*P.T), pre={tot:g.t,mar:g.m};
    for(const sg of ['game','h1','h2','q1','q2','q3','q4']){ const s=M.GM_SEG[sg]; if(x>=s[1]||(sg[0]==='q'&&x<s[0])||(sg==='h2'&&x<.5)) continue;
      const b=at(g.tl,s[0]*P.T), e=sg==='game'?at(g.tl,1e9):at(g.tl,s[1]*P.T), sc={h:now[0]-b[0],a:now[1]-b[1]}, y={h:e[0]-b[0],a:e[1]-b[1]};
      const r=M.gmSeg(P,pre,x,now[0]+now[1],sc,sg), kind=sg==='game'?'game':sg[0]==='h'?'half':'quarter';
      for(const o of [-6.5,-2.5,2.5,6.5]){ const L=Math.floor(r.T)+.5+Math.trunc(o); put(kind+' total',r.over(L),y.h+y.a>L?1:0); const m=Math.floor(r.M)+.5+Math.trunc(o); put(kind+' spread',r.cover(-m),y.h-y.a>m?1:0); }
      if(y.h!==y.a) put(kind+' winner',r.win,y.h>y.a?1:0);
      const races=lg==='nba'?(sg[0]==='q'?[15,20]:[]):(sg==='game'?[10,15,20]:[]);
      for(const X of races){ if(sc.h>=X||sc.a>=X) continue; const q=M.gmRace(P,r.rest,sc.h,sc.a,X); let w=null; for(const t of g.tl){ if(t[0]>s[1]*P.T&&sg!=='game') break; if(t[1]-b[0]>=X){w='home';break;} if(t[2]-b[1]>=X){w='away';break;} }
        ['home','away'].forEach(k=>put('race to '+X,q[k],w===k?1:0)); put('race to '+X+' (nobody)',q.none,w?0:1); }
    } }
  for(const k in B){ let n=0,f=0,h=0,worst=0; const cells=Object.keys(B[k]).map(b=>{ const c=B[k][b]; n+=c[0]; f+=c[1]; h+=c[2]; if(c[0]>400) worst=Math.max(worst,Math.abs(c[1]-c[2])/c[0]); return Math.round(100*c[1]/c[0])+'>'+Math.round(100*c[2]/c[0]); }).join(' ');
    const ok=worst<(k==='quarter total'&&lg==='nfl'?.13:.08);      // football points come in 3s and 7s: single numbers in a quarter are lumpy
     if(!ok) bad++; console.log((ok?'PASS ':'FAIL ')+lg+' '+k+': said '+(100*f/n).toFixed(1)+'%, happened '+(100*h/n).toFixed(1)+'% (n '+n+')  '+cells); } }
process.exit(bad?1:0);
