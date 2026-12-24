# Scout's Daily 3 — playbook (one 3-leg parlay a day)

The Daily 3 is **one bet slip: a 3-leg parlay**, each leg from a different game. The rules the 8 AM pick session follows and the 7 AM review session updates. The review session may change anything in sections 2–5, but every change goes in the **Change log** (section 7) with the evidence behind it. Section 1 is the starting evidence and stays as it is.

## 1. Why this exists (starting evidence, 2026-12-19)

The site's Overs & Unders picks from Dec 10–19 went **361-162 (69%) but lost $33.75 on $523** at $1 each (store/oulog.json). By FanDuel price:

| Price | Hit rate | Needed to break even | Result on $1 each |
|---|---|---|---|
| -300 or shorter | 76% (236-73) | 75%+ | −$11.36 |
| -299 to -200 | 65% (61-33) | 67–75% | −$7.69 |
| -199 to -130 | 56% (56-44) | 57–67% | −$9.68 |
| -129 to +100 | 37% (7-12) | 50–56% | −$6.10 |

Lesson: a high hit rate is not the goal; **beating the price** is. The model mostly agrees with FanDuel, so it pays the vig on every pick. The Daily 3 only bets where research finds something the price has not caught up with.


### 30-day backtest (2026-12-19): 52,712 graded FanDuel player legs (Nov 28–Dec 19) + 762 graded games

- **A 30-day streak of 3-for-3 is not a realistic target.** Even legs that hit 85% make a 3-leg slip hit 61% (0.85³), and 30 of those in a row is about 1 in 3 million. The best rule tested had a longest streak of 5 days; the honest walk-forward screen won 38–46% of slips with legs hitting 72–74%. The goal is slips that win often enough at +175 to +250 to make money, and legs that keep hitting ~72%+.
- **Leg price -250 to -176 is the sweet spot.** Same rule (top bot chance, one leg per game) at -300..-176 won 3 of 22 slips; at -250..-176 with the losing segments removed it won 11 of 22 (+$103 on $220). Legs at -300 and shorter hit more but pay too little; -130 and longer hit too rarely.
- **What beat FanDuel's price (legs -250..+150):** NFL passing yards overs (hit 67% vs 57% implied, +19% ROI), NFL receiving yards overs (62% vs 56%, +9%, 473 player-games, positive in both halves of the month), CFB receiving yards overs (+5%). In the -250..-176 band: NFL rec yds overs 72% vs 68% implied (+6%), CFB rec yds overs 73% vs 68% (+8%).
- **What lost:** NBA overs of every kind (−6% to −10%), NHL points/shots/assists overs, rushing yards overs (NFL and CFB), NFL unders, new-team overs (47% hit). NBA unders and NBA assists overs were close to break-even.
- **The model's biggest "edges" on NBA overs are a trap:** legs where the bot rated itself 10+ pts above FanDuel hit 44% vs 52% implied (−15% ROI). Trust FanDuel's price over the model's on NBA overs.
- **Team-side trends flip:** NBA games went over 44% of the time Nov 19–Dec 4, then 62% Dec 5–19. NBA underdogs of 9+ points covered 31 of 48 (65%) — worth watching, too small to be a rule. The team model's spread and total leans had no edge (49–54%).

Break-even chances: -200 → 66.7% · -175 → 63.6% · -150 → 60.0% · -130 → 56.5% · -110 → 52.4% · +100 → 50.0% · +120 → 45.5% · +150 → 40.0% · +200 → 33.3%.

## 2. Price and edge rules (per leg and for the slip)

- Only real FanDuel lines and prices, read from `data/odds.json` (events → main / props / alt lines, `books.fanduel`). No invented rungs, no estimated prices. Keep each leg's FanDuel `link` when the feed has one.
- **Leg price band: -250 to +150.** Never shorter than -250 (no -300/-400 "safe" legs). At most **one** leg at plus money.
- **Slip price target: +175 to +600** (product of the three legs' decimal odds). Three legs in the -250..-176 sweet spot (section 1) price about +175 to +260; over +600 means the slip hits too rarely.
- **Edge per leg** = our chance − FanDuel's implied chance. Minimum **+4 pts** on every leg. Our chance must be written down from the evidence before comparing to the price, not backed out of it.
- **Big-edge check (2026-12-20):** if our edge on a leg is **more than 10 pts**, treat it as a warning, not a gift. Write down the specific fact FanDuel's price is missing. If FanDuel's own fair price at that line (`fair` in odds.json) leans the other way, or the gap comes from a role that is changing (see section 4), skip the leg. Murray under 19.5 showed a +12.5 edge while FanDuel's fair price leaned over, and the over won.
- **The third league's leg needs the same quality as the others.** When the two-per-league cap forces a leg from another league, it still has to pass every rule here. If nothing clean is left, take the shortest-priced clean leg from that league, even if the edge is smaller, rather than a long-priced "value" leg.
- Our chance per leg capped at **75%**. Slip chance = product of the three (legs from different games are treated as independent).
- Every leg is a must-hit, so the weakest leg decides the slip: when in doubt, swap the shakiest leg for a shorter one with a cleaner story rather than chase price.
- Stake: 1 unit ($10) per slip. Record keeps leg hit rate as well as slip results, so the review can tell bad legs from bad luck.

Parlay math (3 legs): -250 ×3 ≈ +175 (36% if each is 71%) · -200 ×3 ≈ +238 (30% at 67%) · -150 ×3 ≈ +363 (22% at 60%) · -110 ×3 ≈ +596 (14% at 52%). A slip needs about 1 win in (1 + price/100) to break even; the edge on each leg multiplies into the slip.

## 2b. Data screen (run first, every morning)

Run `python tools/daily3_screen.py` before the research. It ranks today's FanDuel player legs (bot chance + how that league/stat/side actually did against FanDuel's price over the last 30 days, shrunk by sample size and capped at ±5 pts), drops segments that lost more than 5% over 40+ player-games, keeps -250..-176, one rung per player. It recomputes the segment table from the graded legs every day, so it keeps learning.

- Start the shortlist from the screen's top 15, then research each (injuries, role, QB status, weather, game script). The research can strike any leg; it should add a leg from outside the screen only with a strong news reason (and note "outside screen").
- Prefer legs from segments the screen lists as beating FanDuel (as of Dec 22: NFL and CFB receiving yards overs, CFB receptions overs, NFL passing yards overs in good weather; not CFB passing yards). On days without football, use what the screen allows and lean harder on the news.
- **NBA player props: screen list only, -250..-176 only (2026-12-21).** No NBA prop from the screen's "wider list" or outside the screen, and none priced -175 or longer. Evidence (bot legs, store/propbot/graded-*.jsonl, Dec 14–20): NBA unders turned from near break-even (Dec 7–13: 55.0% vs 56.1% implied, −2.3%, 1,827 legs) to losing (50.9% vs 55.8%, −8.8%, 3,642 legs; −9.7% at -130..-101). NBA overs at -175 or longer lost in both weeks (−4% to −13%); only -250..-176 overs were near break-even (−0.4%, 1,366 legs). The one Daily 3 NBA leg so far (Murray under, -106, outside the screen) lost. If the screen has no clean NBA leg, the third leg comes from another league or the slip waits for football.
- **NHL shots-on-goal overs: -250..-176 only (2026-12-22).** None priced -175 or longer. Evidence (bot legs, store/propbot/graded-*.jsonl, about Dec 1–21): -250..-176 hit 68% vs 68% implied (0%, 452 legs); -175..-131 57% vs 60% (−5%, 440); -130..-101 48% vs 54% (−12%, 215); plus money 32% vs 48% (−34%, 38). Jarvis at -154 won on Dec 21, but one win does not beat 700 legs.
- **College passing-yard overs: not allowed (2026-12-22).** Bot legs at -250..+150 hit about 50% vs 57% implied (≈ −11% ROI, 129 legs); −18% at -130..-101 (87 legs); last 7 days −4% (64). The one Daily 3 leg (Brad Jackson, outside the screen) lost. NFL pass-yd overs are a separate segment and still follow the screen.
- Team sides and totals are allowed only with a specific news edge; the team model's leans alone have not beaten the line.
- **Break-even segments need fresh news (2026-12-23).** If the screen line for a leg shows **seg ROI at 0% or below** (the segment has not beaten FanDuel's price over 30 days), the leg goes on the slip only with a specific news fact from the **last 48 hours** that the price may not have caught yet (a starter ruled out this morning, a goalie change, a lineup change announced today), named first in the `why`. A player's recent streak or hit rate since an older injury or lineup change is **not** such a fact: it is in the price. Write the segment's seg ROI in the `why` of every leg. If this leaves fewer than three clean legs, the slip waits (as in the NBA rule above). Evidence: Daily 3 legs from segments with positive 30-day ROI went 3-1; legs from break-even or losing segments went 1-4 (Murray, Jackson, Flagg, Geekie lost; Jarvis won). Flagg (NBA assists overs, -4%) and Geekie (NHL shot overs, 0%) both rested on 5–6-game streaks the price already showed.

## 3. Evidence checklist (each pick needs at least 3 separate reasons)

1. **Injuries / lineup** — ESPN injury report and team news checked the same morning. Who is out, who is questionable, who gets the missing minutes / touches / ice time. Confirm starting goalies (NHL) and starting pitchers (MLB) where they apply.
2. **Matchup** — pace, defense against that position or play type, opposing goalie/pitcher, rebounding/height (the app's matchup data in `data/slate.json` crossroads), weather for outdoor games.
3. **Form in full games** — this season's regular season first, last season's regular season second; ignore playoff/preseason numbers and partial games. Minutes/usage trend, not just results.
4. **Schedule spot** — back-to-backs, 3 games in 4 nights, travel, rest days, letdown/lookahead spots.
5. **Market** — line movement since open, FanDuel vs other books in the feed, a price that has not moved after news broke.
6. **Situation** — motivation, rivalry, coaching tendencies, playoff/standings pressure.

## 4. Hard rules (from Eddie)

- **Role still settling = no prop at all, over OR under** (Eddie, 2026-12-20, after the Dejounte Murray loss). Skip the player entirely if any of these apply:
  - **New to the team**: fewer than **10 games** with the new team (recent trade, signing, waiver claim). Check trade news and `propbot.json` `today[].under` ("New team: N games").
  - **Back from injury**: within his first **5 games** back from an absence of 3+ games, or on (or just coming off) a minutes restriction / snap count. This also covers the teammates who filled in for him.
  - **Minutes or role changing today**: a teammate who shares his minutes or touches is out or questionable today (for example, a starting guard out moves a backup guard into the starting lineup), and the player has fewer than 3 full games in that new role. Check `boostNotes` in `data/slate.json`.
  - **Low numbers from a trade or a ramp are not real form** (Eddie, 2026-12-20). Games where a player was held back don't count when judging his form. That covers sitting or getting cut minutes while a trade was being worked out, first games after a trade, and games on a minutes limit. Never bet an under because of those games: once the trade or the limit is over, his minutes come back and the line is usually right. Before using a player's recent average, check whether the low games were trade-limbo or minutes-limit games (news, minutes column) and drop them.
  - Overs on these players once their role is settled: still not allowed while the bans above apply. Over the 30-day backtest, new-team overs hit 47% (bot: called 68%, landed 61% over 1,128 legs). The review logs each traded player whose numbers dipped before or after the trade, and what he did over the next 5 games. It revisits after 10+ cases.
  - Why: the line and our evidence are both built on a role that is about to change. Murray had 5 games with PHX after a long injury; his minutes went 18 → 20 → 27 → 32 and he went over 19.5 pts+ast by half a point. An under is not "safe" just because his recent numbers are low.
- **Blowout favorites: no QB passing-yard overs, and no other starter's yardage over that needs a full game, when his team is favored by 10+ points** (any football league; 2026-12-22, research miss with a clear fix). A big lead means fewer throws in the second half and the backup in late. Brad Jackson (TXST -13.5) threw 23 times and missed 200 by 10 yds in a 65-17 win; we had written that exact risk down. Receiving-yard overs for the favorite's No. 1 target are still allowed, but count the blowout script as a risk.
- **A written-down risk that is likely is a reason to skip.** If the "risk" line describes something the price itself expects (a double-digit spread → blowout, a big total → shootout for the other side), the leg does not go on the slip.
- **Questionable / game-time decision** players: no props on them, and no side/total that depends on them.
- **NHL player props: overs only**, and only points, assists, shots on goal and saves.
- Regular-season stats drive picks (this season, then last season). Not playoffs, not preseason.

## 5. Slate rules

- Three legs from **three different games**, at most **two from one league**, no two legs that depend on the same event (it is a normal parlay, not a same-game parlay).
- Games must start **at or after 10:00 AM ET** on the pick date (so the injury news is out) and before 6:00 AM ET the next day. Prefer legs whose games start close together, so late news can't break the slip after it is posted.
- Prefer spots where news created a mismatch the price has not caught: a starter out → teammate's usage, a backup goalie, a team on the second night of a back-to-back against a rested one.
- Avoid: lines that moved hard toward our side already (the value is gone), and coin-flip totals with no edge story.

## 6. What the review session tracks

- Slip record and $10 ROI; leg hit rate (target 70%+ legs for the slips to win often enough).
- Leg record by price band, league, market type (side, total, player prop, alt line), and confidence.
- **Calibration**: our posted chance vs how often those picks hit (needs 20+ picks to mean anything).
- Each lost pick: **variance or research miss?** (Variance = the reasons held up and it still lost; research miss = a fact we missed or misread, e.g. a minutes limit, a lineup change, a wrong goalie.) Research misses become rules; variance does not.
- Do not change a rule on fewer than 10 graded picks of that kind unless it was a research miss with a clear fix.

## 7. Change log

- 2026-12-19 — Playbook created from the Dec 10–19 O/U results (section 1).
- 2026-12-19 — 30-day backtest added to section 1; section 2b data screen (tools/daily3_screen.py) added as the first step. Walk-forward on Dec 5–19: 13 slips, 5–6 won, legs 72–74%, positive at $10 each, best streak 2. Slip target lowered to +175 so three sweet-spot legs qualify.
- 2026-12-20 — Eddie: low numbers caused by a trade (held out or limited while the deal was worked out, or the first games after it) are not real form. Added to section 4: drop those games when judging form, and never bet an under off them. The overs version ("traded player with low numbers = easy over") is on watch, not a rule, because new-team overs lost in the 30-day data. Murray himself was 5 games past the trade, and his low Suns numbers came from a minutes limit after a month out injured.
- 2026-12-20 — Eddie, after the Dec 20 slip lost on the Murray leg (20 vs under 19.5): section 4 now bans all props, over or under, on players whose role is still settling (fewer than 10 games with a new team, first 5 games back from injury or a minutes limit, minutes changing because a teammate is out). This replaces "new-team / back-from-injury: unders only". Section 2: added a big-edge check (edge > 10 pts → find what FanDuel knows or skip) and made the cross-league leg meet the same standard. Eddie suggested QB passing-yard unders against strong pass defenses (Burrow 257, under 305.5, on Dec 20). That is on watch, not a rule: over the last 30 days NFL pass-yard unders hit 36% vs 53% implied (−32% ROI, 41 QB-games), and Carolina's pass D was rated weak (31/100, Jaycee Horn out). The review should log pass-yard unders against top-10 pass defenses and revisit after 10+ graded cases.
- 2026-12-21 — Review of the Dec 20 slip (lost 2-of-3, broken by the NBA leg). Section 2b: NBA player props now come only from the screen's list and only at -250..-176. Evidence: bot legs Dec 14–20, NBA unders 50.9% vs 55.8% implied (−8.8%, 3,642 legs; −9.7% at -130..-101), down from −2.3% the week before; NBA overs at -175 or longer −4% to −13% both weeks. The 2b line calling NBA unders "near break-even" was removed. data/daily3.json `rules` synced (slip target +175, role-settling ban, NBA unders dropped).
- 2026-12-22 — Review of the Dec 21 slip (lost 2-of-3, broken by Brad Jackson 200+ pass yds at 190 in a 65-17 rout). Section 4: no QB pass-yd overs (or other full-game starter yardage overs) when his team is favored by 10+ points, and a likely written-down risk means skip (research miss with a clear fix). Section 2b: college pass-yd overs banned (bot legs ≈ −11% ROI on 129 at -250..+150); NHL shots-on-goal overs only at -250..-176 (−5% on 440 legs at -175..-131, −12% on 215 at -130..-101, 0% on 452 at -250..-176). data/daily3.json `rules` synced.
- 2026-12-23 — Review of the Dec 22 slip (lost 0-of-3: Lawson 66 vs 70+, Flagg 7 vs 8+ ast, Geekie 1 vs 2+ SOG). Section 2b: legs from segments with screen seg ROI at 0% or below now need a news fact from the last 48 hours that the price may not have caught; recent streaks do not count. Evidence: Daily 3 legs from positive-ROI segments 3-1, from break-even/losing segments 1-4; bot legs in those segments match FanDuel's price over hundreds of legs (NHL SOG overs -250..-176: 0% over 30 days, -3% on 160 over the last 7), so a +4 edge there can only come from news. Tightening only; revisit when each side has 10 Daily 3 legs. data/daily3.json `rules` synced.
- 2026-12-19 — Eddie: the Daily 3 is one 3-leg parlay slip, not three single bets. Leg band changed to -250..+150 (at most one plus-money leg), slip target +200..+600, leg edge ≥ +4 pts, leg chance cap 75%.

## 8. Lessons (newest first)

Running record (after the Dec 22 slip): **slips 0-3, −$30 on $30 (ROI −100%)**. Legs 4-5 (44%). By price: -250..-176 3-4, -175..-131 1-0, -130..-101 0-1. By league: NFL 3-0, NHL 1-1, CFB 0-2, NBA 0-2. By market: player prop 2-2, alt line 2-3. By segment at pick time: positive 30-day ROI 3-1, break-even or losing 1-4. Screen legs 4-2 (Geekie's card gave no screen rank); outside the screen 0-2. Losing legs by slot: rank 1 once, rank 2 twice, rank 3 twice. Calibration (9 legs, too few): average posted chance 72%, FanDuel's implied 65%, actual 44%. At FanDuel's own prices three straight lost slips happen about 1 time in 3, so this is not yet proof the method is broken; the leg hit rate is the number to watch (target 70%+). Check again at 20+ legs.

- **2026-12-24 review — no slip on Dec 23, nothing to grade.** Only one leg passed every rule (Cade Keith 25+ rec yds, -245, Frisco Bowl), so the slip waited. That was the playbook working as written, not a miss. Record unchanged. Keith's leg was not graded yet at review time, so there is no counterfactual to log.
- **2026-12-24 review — other graded picks on Dec 23 (NBA + CFB only).** Bot legs at -250..+150: NBA overs lost across the board again (pts −14%, PRA −16%, reb −18%, ast −8%; 140–370 legs each). NBA unders were mixed (reb+ast +14%, pts+ast +9%, PRA +5%, pts −1%, ast −15%). CFB rec yds overs +12% (99). Last 7 days (Dec 17–23): NFL rec yds overs +11% (647), NFL receptions overs +7% (167), CFB receptions overs +11% (85), CFB rec yds overs +3% (392), NHL SOG overs −1% (363), CFB pass yds overs −60% (78, so the ban holds). **NFL pass yds overs −4% over 7 days (78 legs)**, after the snowy, windy Dec 20 Sunday. For the Christmas NFL games, a pass-yd over needs good weather and a seg ROI above 0% on the screen, or it falls under the break-even rule. Site O/U picks Dec 23: 45-14, +$4.94 on $59.

- **2026-12-23 review — slip lost 0-of-3 (about +225).** Every leg missed, two of them barely. Two lessons: (1) two legs (Flagg, Geekie) were in segments that only break even against FanDuel, and their "edge" was a 5–6-game streak the price already reflected — new 2b rule; (2) the pick card already called Geekie "the thinnest leg". When the card has to say that, swap it or wait.
- **2026-12-23 review — Lawson 70+ rec yds: variance (66).** The script went our way (Washington passed for 275 while leading 31-14 at half, only 63 rush yds), but Roebuck got the volume (8 for 76). Bowl games can spread targets; CFB rec yds overs lost on Dec 22 (46% vs 56% implied, 67 bot legs) after a strong week. Keep the leg type; one day is noise.
- **2026-12-23 review — Flagg 8+ ast: variance, but a weak edge (7).** He scored 29 with Curry out for Golden State, which was the written risk ("goes scoring-first"). His 6-game assist streak with Irving out was real but known.
- **2026-12-23 review — Geekie 2+ SOG: variance, no real edge (1).** Boston trailed most of the night and he still had one shot. The 3.6-a-game run since four Bruins went down was the whole case, and -225 had already priced it.
- **2026-12-23 review — other graded picks on Dec 22.** Bot legs at -250..+150: NBA overs had a good night (pts +24%, pts+reb +25%, PRA +11%; ~75 legs each), NBA unders lost again (pts −30%, pts+reb −34%), NHL SOG overs −4% (85), NHL points −25% (35), CFB rec yds overs −18% (67), CFB rush yds overs −36% (41). Last 7 days: NFL rec yds overs still the best large segment (+14% at -130..-101 on 334; +2% at -250..-176 on 130); NBA assists overs -250..-176 +8% (131) and NBA 3PM overs -250..-176 +10% (148) are positive — on watch, not rules. Site O/U picks Dec 22: 34-11, +$0.18 on $45.

- **2026-12-22 review — slip lost (Jackson leg).** Kelce 30+ rec yds won (5 rec, 62; NE won 23-20 at KC). Jarvis 2+ SOG won (3 SOG and a goal; VGK won 4-1). Brad Jackson 200+ pass yds lost at 190: TXST won 65-17, he threw 23 times and ran 11, backups threw the last 4. Verdict: **research miss** — the blowout risk was on the card and the spread (-13.5) said it was likely. New section 4 rule. Slip price was about +253.
- **2026-12-22 review — Kelce: research hit.** The Dec 20 weather lesson worked again: in 30+ mph gusts Mahomes threw for 109 yds, and Kelce's short routes still got 62. Keep high-volume TE/slot legs in wind; strike QB pass yds in wind.
- **2026-12-22 review — Jarvis: win, but in a losing segment.** Reasons held (rested CAR vs VGK on a back-to-back, 12 of 15 with 2+ shots). The bot data say NHL shot overs at -175 or longer lose to FanDuel, so that price range is out (section 2b).
- **2026-12-22 review — both losses came from outside the screen** (Murray, Jackson); all four screen legs hit. Too few to be a rule (2 cases); the 8 AM session should treat "outside screen" as needing a news reason the price cannot have caught yet, not a season-long stat line. Revisit at 10 outside-screen legs.
- **2026-12-22 review — other graded picks on Dec 21.** Bot legs at -250..+150: NFL rec yds overs +6% (55 legs; last 7 days +11% on 647), CFB rec yds overs +11% over 7 days (313), CFB receptions overs +22% (71). NBA overs lost again across the board (−13% to −27%); only NBA rebounds unders (+10%, 88) and reb+ast unders (+14%, 62) beat the price on the day — one day, on watch only. NHL SOG overs −30% (44) on the day.

- **2026-12-21 review — McBride 50+ rec yds won (6 catches, 71 yds; Jets won 35-14 at ARI).** Research hit, with some luck. The trailing-script reason held (ARI lost by 21), and the risk we listed did happen: Slovis left hurt and Beck came in. McBride got his yards from both QBs. Lesson: a team's No. 1 target on a team likely to trail is the steadiest leg type we have; a QB change hurts wide receivers' deep shots more than a tight end's short, high-volume targets.
- **2026-12-21 review — other graded picks on Dec 20.** Bot legs at -250..+150: NFL receiving yds overs beat the price again (59% vs 57%, +6%, 462 legs), NFL receptions overs +8% (124). NFL passing yds overs lost (46% vs 58%, −20%, 59 legs) on a snowy, windy Sunday. The pick session's weather strikes (Rudolph, Sanders) were right; weather matters more for passing yds than for catches. NBA unders lost across the board (46% vs 56%, −18%, 617 legs), which with Dec 14–19 led to the 2b NBA rule.
- **2026-12-21 review — slip wrap-up.** Both football legs from the screen's winning segments hit. The one leg from outside the screen, in a price band that loses (-130..-101) and a market that loses (NBA unders), broke the slip. The rules already said to prefer the screen; now they say it for NBA.
- **Watch list (log here, revisit at 10+ cases):** traded players whose numbers dipped around the trade, and their next 5 games (Murray: the Dec 20 slip game was 15 pts, 5 ast, 32 min = 20; next game Dec 21: 18 pts, 5 ast = 23, over the 19.5 again; Dec 23: 3 pts, 3 ast = 6 in 17 min of a 29-pt blowout, so that game says nothing about form); QB passing-yard unders against top-10 pass defenses (0 cases so far).
- **2026-12-20 — slip lost (Murray leg).** Chase 7+ receptions won (9). Dejounte Murray under 19.5 pts+ast lost: 15 pts and 5 ast in 32 min. McBride 50+ rec yds won (graded in the Dec 21 review). Verdict on Murray: **research miss**. We knew he was 5 games into a new team after a long injury, that his minutes target was rising, and that two guards were out. We wrote all of that down as the risk and picked him anyway, because the edge looked large. Fix: section 4 "role still settling" rule and the section 2 big-edge check. Lesson: a low recent average is not evidence for an under when the player's minutes are growing; it is the reason the line is higher than his recent numbers.
