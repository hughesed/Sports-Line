/* ================= Sportsbook layout (2026-12-03): home tabs, tidier cards =================
   The home screen had every section stacked (gold picks, combos, parlays, stacks, first basket, prop bot, track record) above the games, so the
   games started ~9,000 px down. Now it is split like a sportsbook app: Games (the board, with a one-line gold-pick teaser on top), Picks (gold picks
   and the best overs & unders of the day), Parlays (combos, same-game parlays, stacks, first basket) and Bot (prop bot, track record, how the numbers
   work). Every tab is still built on every render, only hidden, so tracked picks are written down exactly as before whatever tab is open.
   Also: the second, identical "Sportsbook lines" box on each card is gone (FanDuel is the only book, and the grid above already shows it), long
   explanations fold behind "How this works", and the footer folds. Practice only. */
const LGS={nfl:'NFL',cfb:'CFB',nba:'NBA',cbb:'CBB',wnba:'WNBA',mlb:'MLB',nhl:'NHL',soccer:'Soccer',tennis:'Tennis'};
const HT={tab:(function(){ try{ const v=localStorage.getItem('ls_htab'); return /^(games|picks|parlays|bot)$/.test(v||'')?v:'games'; }catch(e){ return 'games'; } })()};
function htCount(gs){ return gs.length; }
function homeHtml(body){
  /* build every pane (each builder logs its own tracked picks while rendering) */
  let d3='', d3t='', gold='', ouB='', cx='', hp='', bot='', tr='', info='';
  try{ d3=typeof d3Html==='function'?d3Html():''; d3t=typeof d3Teaser==='function'?d3Teaser():''; }catch(e){ d3=''; d3t=''; }
  try{ gold=typeof goldHtml==='function'?goldHtml():''; }catch(e){ gold=''; }
  try{ ouB=typeof ouBoardHtml==='function'?ouBoardHtml():''; }catch(e){ ouB=''; }
  try{ cx=typeof cxHtml==='function'?cxHtml():''; }catch(e){ cx=''; }
  try{ hp=hpHomeHtml(); }catch(e){ hp=''; }
  try{ bot=typeof botHtml==='function'?botHtml():''; }catch(e){ bot=''; }
  try{ tr=hpFold('track','Track record','',trackRecordHtml(),false); }catch(e){ tr=''; }
  try{ info=infoBlock(); }catch(e){ info=''; }
  const gs=boardGames().filter(g=>S.league==='all'||keyOf(g)===S.league);
  let nGold=0, top=null; try{ const keys=[]; DATA.games.forEach(g=>{ const k=keyOf(g); if(keys.indexOf(k)<0&&leagueOK(k)&&(S.league==='all'||S.league===k)) keys.push(k); });
    keys.forEach(k=>{ const r=goldPick(k); if(r&&r.best){ nGold++; if(!top||r.best.ps>top.ps) top=r.best; } }); }catch(e){}
  const nPar=(HP.list||[]).length;
  const tabs=[['games','Games',gs.length+' game'+(gs.length===1?'':'s')],['picks','Picks',nGold?nGold+' gold':'overs & unders'],['parlays','Parlays',nPar?nPar+' built':'combos'],['bot','Bot','record']];
  const tb='<div class="htabs" role="tablist" aria-label="Home">'+tabs.map(([k,l,s])=>'<button class="htab" role="tab" data-act="htab" data-k="'+k+'" aria-pressed="'+(HT.tab===k)+'" aria-selected="'+(HT.tab===k)+'">'+l+'<small>'+esc(s)+'</small></button>').join('')+'</div>';
  const teaser=top?'<button class="hteaser" data-act="htab" data-k="picks"><span><b>🏅 '+nGold+' gold pick'+(nGold>1?'s':'')+' today</b><br><span class="small">'+esc(top.label)+' · '+Math.round(top.ps*100)+'% <span class="mono">'+fo(top.price)+'</span></span></span><span class="go">See picks ›</span></button>':'';
  const pane=(k,h)=>'<div class="hpane" data-pane="'+k+'"'+(HT.tab===k?'':' hidden')+' role="tabpanel">'+h+'</div>';
  return tb+pane('games',d3t+teaser+body)+pane('picks',d3+(gold||'')+(ouB||'')+(gold||ouB?'':'<section class="game"><div class="sec"><div class="small muted">No picks on the board right now.</div></div></section>'))+pane('parlays',cx+hp)+pane('bot',bot+(tr?'<section class="game hpsec"><div class="sec">'+tr+'</div></section>':'')+info);
}
function htSet(k){
  if(!/^(games|picks|parlays|bot)$/.test(k)) return; HT.tab=k; try{ localStorage.setItem('ls_htab',k); }catch(e){}
  document.querySelectorAll('.htab').forEach(b=>{ const on=b.getAttribute('data-k')===k; b.setAttribute('aria-pressed',on); b.setAttribute('aria-selected',on); });
  document.querySelectorAll('.hpane').forEach(p=>{ p.hidden=p.getAttribute('data-pane')!==k; });
  const t=document.querySelector('.htabs'); if(t){ const y=t.getBoundingClientRect().top+window.scrollY-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdh'))||0)-8; if(window.scrollY>y) window.scrollTo(0,Math.max(0,y)); }
  if(typeof slSyncAll==='function') slSyncAll();
}
document.addEventListener('click',function(e){
  const t=e.target.closest&&e.target.closest('[data-act="htab"]'); if(t){ e.preventDefault(); e.stopPropagation(); htSet(t.getAttribute('data-k')); return; }
  /* a leg tapped anywhere: every copy of that leg on the page (game card, Picks tab, gold) shows it is in the slip */
  const l=e.target.closest&&e.target.closest('[data-act="leg"]'); if(l) setTimeout(function(){ try{ syncLegButtons(); document.querySelectorAll('.ourow[data-tok]').forEach(b=>b.classList.toggle('on',inSlip(b.getAttribute('data-tok')))); }catch(_){} },0);
},true);
/* the header is sticky: the home tabs stick right under it */
function htHdr(){ const h=document.getElementById('hdr'); if(h) document.documentElement.style.setProperty('--hdh',h.getBoundingClientRect().height+'px'); }
window.addEventListener('resize',htHdr);
/* ---------- tidy after each render ---------- */
function sbkTidy(){
  htHdr();
  const app=document.getElementById('app'); if(!app) return;
  app.querySelectorAll('.small.muted,.plfoot').forEach(el=>{ if(el.closest('details.ihow,.pnotes,.foot,.ourow,.lserr,.gsheet,.llive')) return; const t=(el.textContent||'').trim(); if(t.length<280) return;
    if(el.querySelector('button,input,select,textarea')) return;
    const d=document.createElement('details'); d.className='ihow'; d.innerHTML='<summary>How this works</summary>'; el.parentNode.insertBefore(d,el); d.appendChild(el); });
}
/* ---------- one sportsbook box per card ---------- */
(function(){
  /* odds_ui.js used to add a second "Sportsbook lines" box under the grid (same FanDuel prices again): not any more */
  if(typeof odPaint==='function'){ odPaint=function(){ document.querySelectorAll('#app .odbox').forEach(x=>x.remove()); }; }
  /* the per-book comparison table only when there is more than one book to compare */
  if(typeof bkBlock==='function'){ const bk=bkBlock; bkBlock=function(g){ try{ const e=bkEvent(g); if(!e||!e.main) return ''; const M=e.main, n={}; ['ml','spread','total'].forEach(k=>Object.keys(M[k]||{}).forEach(s=>Object.keys((M[k][s]||{}).books||{}).forEach(b=>{ n[b]=1; }))); if(Object.keys(n).length<2) return ''; }catch(_){ return ''; } return bk(g); }; }
})();
function footHtml(){
  return '<div class="foot"><div><b>Practice coins only.</b> Not a sportsbook. 21+. Gambling problem? Call 1-800-GAMBLER.</div><details><summary>Sources and fine print</summary>'+
    '<div>Source: ESPN game logs (up to 15 games shown, last 10 feed the model), standings, results, live play-by-play, injury reports, and FanDuel lines (DraftKings via ESPN where FanDuel has not posted). Pregame numbers are a snapshot, so lines and injury news will change before game time.</div>'+
    '<div>Boost types shown are ones sportsbooks have advertised: <a href="https://www.cbssports.com/betting/news/nfl-sportsbook-boosts-promo-codes-for-week-1-best-draftkings-bet365-betmgm-betting-promotions" target="_blank" rel="noopener">CBS Sports</a>, <a href="https://www.actionnetwork.com/education/best-sportsbooks-same-game-parlays" target="_blank" rel="noopener">Action Network</a>, <a href="https://www.oddschecker.com/us/insight/football/nfl/20251020-fanduel-sportsbook-choose-your-own-reward-promotion-2x-25pp-profit-boosts-or-30pp-sgp-profit-boost-on-monday-night-football" target="_blank" rel="noopener">Oddschecker</a>, <a href="https://rg.org/bonuses/parlay-bonuses" target="_blank" rel="noopener">rg.org</a>. They are not live offers.</div>'+
    '<div>Practice money is pretend. Live scores and plays come from ESPN and can lag or contain errors. For information only. Sportsbook buttons may open partner links. Sports betting involves risk, so only stake what you can afford to lose. This app is not affiliated with any sportsbook.</div></details></div>';
}
try{ if(window.__LS) window.__LS.ht={set:htSet,home:homeHtml,tidy:sbkTidy}; }catch(e){}
