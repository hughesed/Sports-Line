# Scout's Daily 3 — playbook

The rules the 8 AM pick session follows and the 7 AM review session updates. The review session may change anything in sections 2–5, but every change goes in the **Change log** (section 7) with the evidence behind it. Section 1 is the starting evidence and stays as it is.

## 1. Why this exists (starting evidence, 2026-12-19)

The site's Overs & Unders picks from Dec 10–19 went **361-162 (69%) but lost $33.75 on $523** at $1 each (store/oulog.json). By FanDuel price:

| Price | Hit rate | Needed to break even | Result on $1 each |
|---|---|---|---|
| -300 or shorter | 76% (236-73) | 75%+ | −$11.36 |
| -299 to -200 | 65% (61-33) | 67–75% | −$7.69 |
| -199 to -130 | 56% (56-44) | 57–67% | −$9.68 |
| -129 to +100 | 37% (7-12) | 50–56% | −$6.10 |

Lesson: a high hit rate is not the goal; **beating the price** is. The model mostly agrees with FanDuel, so it pays the vig on every pick. The Daily 3 only bets where research finds something the price has not caught up with.

Break-even chances: -200 → 66.7% · -175 → 63.6% · -150 → 60.0% · -130 → 56.5% · -110 → 52.4% · +100 → 50.0% · +120 → 45.5% · +150 → 40.0% · +200 → 33.3%.

## 2. Price and edge rules

- Only real FanDuel lines and prices, read from `data/odds.json` (events → main / props / alt lines, `books.fanduel`). No invented rungs, no estimated prices. Keep the FanDuel `link` when the feed has one.
- Price band **-200 to +200**. Never shorter than -200.
- At least **one of the three at -120 or longer** (near even money or plus money). At most **one** shorter than -160.
- **Edge** = our chance − FanDuel's implied chance. Minimum **+5 pts** (+4 pts when the price is -160 to -200). Our chance must be written down before comparing it to the price, from the evidence, not backed out of the price.
- Our chance never above 72% for a single bet; if the evidence says more, the price is probably right and we are missing something.
- Units: 1 each by default. If only two picks clear the edge bar, the third is the best remaining pick at **0.5 units** and says so in its note.

## 3. Evidence checklist (each pick needs at least 3 separate reasons)

1. **Injuries / lineup** — ESPN injury report and team news checked the same morning. Who is out, who is questionable, who gets the missing minutes / touches / ice time. Confirm starting goalies (NHL) and starting pitchers (MLB) where they apply.
2. **Matchup** — pace, defense against that position or play type, opposing goalie/pitcher, rebounding/height (the app's matchup data in `data/slate.json` crossroads), weather for outdoor games.
3. **Form in full games** — this season's regular season first, last season's regular season second; ignore playoff/preseason numbers and partial games. Minutes/usage trend, not just results.
4. **Schedule spot** — back-to-backs, 3 games in 4 nights, travel, rest days, letdown/lookahead spots.
5. **Market** — line movement since open, FanDuel vs other books in the feed, a price that has not moved after news broke.
6. **Situation** — motivation, rivalry, coaching tendencies, playoff/standings pressure.

## 4. Hard rules (from Eddie)

- Players who are **new to their team** (recent trade, first games with a new team): unders only, never overs. Check trade news.
- Players **coming back from injury**, and the teammates who covered for them: unders where possible, never overs.
- **Questionable / game-time decision** players: no props on them, and no side/total that depends on them.
- **NHL player props: overs only**, and only points, assists, shots on goal and saves.
- Regular-season stats drive picks (this season, then last season). Not playoffs, not preseason.

## 5. Slate rules

- Three **different games**, at most **two from one league**, no two picks that win or lose together (no correlated legs).
- Games must start **at or after 10:00 AM ET** on the pick date (so the injury news is out) and before 6:00 AM ET the next day.
- Prefer spots where news created a mismatch the price has not caught: a starter out → teammate's usage, a backup goalie, a team on the second night of a back-to-back against a rested one.
- Avoid: lines that moved hard toward our side already (the value is gone), and coin-flip totals with no edge story.

## 6. What the review session tracks

- Record by price band, league, market type (side, total, player prop, alt line), and confidence.
- **Calibration**: our posted chance vs how often those picks hit (needs 20+ picks to mean anything).
- Each lost pick: **variance or research miss?** (Variance = the reasons held up and it still lost; research miss = a fact we missed or misread, e.g. a minutes limit, a lineup change, a wrong goalie.) Research misses become rules; variance does not.
- Do not change a rule on fewer than 10 graded picks of that kind unless it was a research miss with a clear fix.

## 7. Change log

- 2026-12-19 — Playbook created from the Dec 10–19 O/U results (section 1).

## 8. Lessons (newest first)

_No graded Daily 3 picks yet._
