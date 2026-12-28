/* ================= live game-line model: basketball and football =================
   Fitted on play-by-play of the last three NBA and NFL seasons (2024-2026: 3,943 NBA and 808 NFL games), checked on the 2026 season it was not fitted on
   (tools/gamemodel_test.js keeps that check). What it learned, and why it replaced the old one:
   - a hot or cold scoring start mostly fades. In the NBA only a sliver of it carries over, in the NFL none that could be measured. The old model carried about
     half of it, so its "70%" live overs and unders came in about half the time.
   - scoring is not spread evenly: NFL 2nd and 4th quarters score far more than the 1st and 3rd.
   - the margin so far stands and the rest of the game goes the way the closing spread said. FanDuel's closing spread is at least as good as our own
     projection in every league, so the spread is 85% FanDuel's close, 15% ours.
   College and WNBA use the same shapes scaled to their own totals (not separately checked).
   All times are seconds of regulation. st = {el, h, a, qh, qa} (elapsed, score, score when the current period began is looked up from the timeline). */
const GM_S={nba:[0,.0582,.1233,.187,.2513,.309,.3709,.4343,.5023,.5626,.6278,.6909,.7565,.8137,.8737,.9336,1],
  nfl:[0,.0244,.0842,.1403,.2025,.2546,.3153,.3723,.5034,.5297,.5897,.6477,.719,.7828,.8435,.9034,1],
  cbb:[0,.0535,.1105,.1685,.2275,.2875,.3485,.4105,.4735,.5335,.5955,.6585,.7225,.7885,.8555,.9245,1]};
const GM={nba:{T:2880,S:'nba',k:5.96,vT:[286.4,53.3],vM:[304.8,-119.3],ev:'bb',ot:300},
  nfl:{T:3600,S:'nfl',k:200,vT:[188.8,-24.9],vM:[240,-97.3],ev:'fb',ot:600},
  wnba:{T:2400,S:'nba',k:5.96,vT:[233,43],vM:[192,-75],ev:'bb',ot:300},
  cbb:{T:2400,S:'cbb',k:5.96,vT:[247,46],vM:[264,-103],ev:'bb',ot:300,halves:true},
  cfb:{T:3600,S:'nfl',k:200,vT:[282,-37],vM:[380,-154],ev:'fb',ot:600}};
/* share of a game's points scored by moment x (0-1) */
function gmShare(P,x){ const S=GM_S[P.S], y=Math.max(0,Math.min(1,x))*16, i=Math.min(15,Math.floor(y)); return S[i]+(S[i+1]-S[i])*(y-i); }
const GM_SEG={game:[0,1],h1:[0,.5],h2:[.5,1],q1:[0,.25],q2:[.25,.5],q3:[.5,.75],q4:[.75,1]};
/* what is still to come between now and the end of a segment. pre = {tot, mar} (closing total, home margin); returns means and sds of the points and margin to come */
function gmRest(P,pre,x,tot,seg){
  const s=GM_SEG[seg], a=Math.max(x,s[0]), b=s[1]; if(a>=b) return {t:0,m:0,sT:0,sM:0,d:0};
  const now=gmShare(P,x), dS=gmShare(P,b)-gmShare(P,a), d=b-a;
  const t=dS*(pre.tot+(now/(now+P.k))*(tot/Math.max(now,1e-6)-pre.tot)), m=dS*pre.mar;
  return {t:Math.max(0,t),m:m,sT:Math.sqrt(Math.max(.01,P.vT[0]*d+P.vT[1]*d*d)),sM:Math.sqrt(Math.max(.01,P.vM[0]*d+P.vM[1]*d*d)),d:d};
}
/* the whole answer for one segment. sc = points already scored inside the segment {h,a}; tot = the game's points so far */
function gmSeg(P,pre,x,tot,sc,seg){
  const R=gmRest(P,pre,x,tot,seg), T=sc.h+sc.a+R.t, M=sc.h-sc.a+R.m, done=R.d<=0;
  const over=L=>done?(T>L?1:T<L?0:.5):1-phi((L-T)/R.sT);
  const cover=L=>done?(M+L>0?1:M+L<0?0:.5):phi((M+L)/R.sM);                       // home side with home line L
  const sTeam=Math.sqrt(R.sT*R.sT+R.sM*R.sM)/2;
  const team=(side,L)=>{ const mu=(T+(side==='home'?M:-M))/2; return done?(mu>L?1:mu<L?0:.5):1-phi((L-mu)/sTeam); };
  const band=(lo,hi)=>done?(M>=lo&&M<=hi?1:0):phi((hi+.5-M)/R.sM)-phi((lo-.5-M)/R.sM);
  return {T:T,M:M,h:(T+M)/2,a:(T-M)/2,win:cover(0),over:over,cover:cover,team:team,band:band,done:done,left:R.d,started:x>GM_SEG[seg][0],rest:R};
}
/* race to X points inside a segment: every scoring play goes to a team by its share of the points to come; stops when a team reaches X or time runs out.
   -> {home, away, none}. h, a = points each already has in the segment (both below X) */
const GM_EV={bb:[[1,.29],[2,.48],[3,.23]],fb:[[7,.52],[3,.35],[6,.07],[8,.04],[2,.02]]};
function gmRace(P,R,h,a,X){
  if(h>=X||a>=X) return h>=X&&a>=X?null:{home:h>=X?1:0,away:a>=X?1:0,none:0};
  if(R.d<=0) return {home:0,away:0,none:1};
  const ev=GM_EV[P.ev], mean=ev.reduce((s,e)=>s+e[0]*e[1],0);
  const ph=Math.max(.05,Math.min(.95,.5+(R.m/Math.max(R.t,.1))/2)), mu=R.t/mean, sd=Math.sqrt(Math.max(.3,mu*(P.ev==='bb'?.55:.6)));
  const alive=n=>1-phi((n-.5-mu)/sd);                                                  // chance at least n more scoring plays happen
  let D={}; D[h+','+a]=1; let H=0,A=0;
  for(let n=1;n<=2*X+2;n++){
    const w=alive(n); if(w<1e-5) break; const N={}; let any=false;
    for(const k in D){ const p=D[k], c=k.split(','), x=+c[0], y=+c[1];
      ev.forEach(e=>{ const q=p*e[1];
        if(x+e[0]>=X) H+=q*ph*w; else { const kk=(x+e[0])+','+y; N[kk]=(N[kk]||0)+q*ph; any=true; }
        if(y+e[0]>=X) A+=q*(1-ph)*w; else { const kk=x+','+(y+e[0]); N[kk]=(N[kk]||0)+q*(1-ph); any=true; } }); }
    D=N; if(!any) break; }
  const z=H+A; if(z<=0) return {home:0,away:0,none:1};
  /* teams trade possessions, so a lead holds better than coin flips say: stretched to what happened (basketball 15 / 20 in a quarter, football 10 / 15 / 20 in a game) */
  const c=P.ev==='bb'?1.28:X<=10?1.65:X<=15?1.4:1.1, o=Math.pow(Math.max(1e-6,H)/Math.max(1e-6,A),c), sh=o/(1+o);
  return {home:z*sh,away:z*(1-sh),none:Math.max(0,1-z)};
}
