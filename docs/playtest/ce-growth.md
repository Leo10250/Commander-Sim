# M3 · A growing army has to survive

**Decision.** Keep the finite growth trial selectable by the host in practice and online. Start a new game on fixed 100. Keep fixed 40 and 250. Casualties lasted, tactical fights could reach hundreds and the low-loss patrol reached full size. The broad repeat-fight target failed, particularly in rushes and long one-way assaults. Losing the last arrivals with an empty store could leave a commander fighting alone. We have no human preference data.

## Rules under test

- The opening is fixed 40. Eras unlock base headroom of 40, 80, 150 and 250. A trained capacity bonus can raise the ceiling to 300. Only the next unused base positions through #250 qualify for first entry. Wounded, possessed, commissioned or converted bodies count once.
- A 10 s clock starts with Era II. Up to five first entries walk in at home, at most three with the yard out. A paid wave on the separate 20 s clock needs age ≥18 s for deaths, physical space and stock. Six or four with the yard out. A training slot always costs stock. An occupied route can delay a wave, without spending stock. Recovery does not backfill all missed waves. See [muster](../../src/game/muster.ts) and [boundary cases](../../tests/muster.test.ts).
- The four [isolated arithmetic cases](../CIVILIZATION.md) reproduced in tests, including entrant #250 at 520, 520, 610 and 485 s respectively. A separate production-clock run reaches 300 living on each side including 50 paid, retaining high serials when training changes. No free revival from an empty army, rebalance of the shared major slot, or recurring free training cohort.
- Growth uses the actual formation and cumulative base for their respective decisions. Threat bands use the world clock at warning, 40 below 240 s, 100 below 480 s, then 250, retained for the event. Holding back a choice or losing troops cannot weaken the announced threat.
- The v24 frame transmits stable indices. A standalone opening omits 520 locked binary rows, saving 5,200 bytes. A paid side carries its 50 extra positions. Both seats, rejoin and results use public muster totals. Invalid timings, duplicate provenance, impossible occupancy and old versions fail admission. A valid shot from a previous life still resolves.

[Compact host preset](ce-growth-choice.png) · [Simultaneous clocks](ce-growth-clocks.png) · [Breakdown of losses](ce-growth-recap.png). The latter two are scheduled test fixtures.

## Four matched rules

Frozen fixed controls at `749fb5a` with the trial selector, G at `ee6b99f`. Eight shared seeds × twelve ordered pairs each, two sides per game. Both orderings of rush/counter, rush/village, escort/defend, counter/defend and escort/village plus charge/charge and counter/counter. Active personal upgrades, equal paths, immediate choices. These are scripted policies. Repeating all 96 G games after wire packing produced the same gameplay outcomes. We count them once. Median times are seconds. A clock finish can have a winner.

|Rule|Duration median / p95|Under 180|At 1200|Blue / Red / draw|Rush won /32|First PvP|PvP seconds in final 120|
|---|---|---|---|---|---|---|---|
|40|283 / 1200|25|6|43 / 53 / 0|27|80.6|52.5|
|100|268.25 / 1200|26|7|45 / 51 / 0|28|79.8|80.5|
|250|214.65 / 1200|18|5|48 / 47 / 1|16|79.6|98.5|
|G|276.15 / 826.9|24|2|41 / 54 / 1|24|80.3|110.5|

[Observer](../../bench/engagements.ts) unchanged. The fully developed branch must trade within contested action by both sides for ≥5 active seconds and ≥5 s span. A new fight requires ≥10 s of quiet. Simultaneous fronts cannot double the count. [Journey](../../bench/journey.ts) separately checks cross-side damage with the controlled actor involved after IV. It samples the two living counts **together** at actual opposing damage, recording the largest smaller side. Counts are living anywhere at that instant. They do not imply every soldier took a swing.

|Rule|Reached IV /192|Two fights /192|Two among IV|Both repeated /96|Direct at IV, sides / median seconds among all IV|Median paired peak|Both ≥100 /96|Living at IV / close, IV sides|
|---|---|---|---|---|---|---|---|---|
|40|138|66|66/138|28|126 / 30|40|0|29.5 / 3|
|100|140|64|64/140|29|129 / 47.5|100|57|82.5 / 6|
|250|157|64|64/157|29|129 / 40|249|96|192 / 27|
|G|144|51|51/144|24|137 / 74|53.5|16|54.5 / 11.5|

All four rules reached 48/48 repeats for the tactical subset (counter/defend, defend/counter, counter/counter). G achieved 15/16 and 1/8 paired ≥100 across those two combinations. Its best pair was 108/110 at 224.8 s. Elsewhere G repeated on 2/32 escort/defend and 1/32 escort/village sides, zero across rush and charge pairs. Excluding charge/charge still leaves 51/176 repeated. The two-thirds goal is 128/192 overall. 62 G sides had zero substantial fights, 79 had one, 42 had two, 9 had three. For the 141 below target the observer recorded 48 early endings, 54 first major losses, 23 single or short fights, 11 offline branches, four without major contact and one unfinished branch. These classifications describe the first matching condition.

|First major|Fielded|Median time / left|Non-camp fight|Credited damaging strikes, sides|Damage incl. camp|Lost / survived to end|Median life when lost|
|---|---|---|---|---|---|---|---|
|40|131|168 / 196.6|122|115|64,800|91 / 40|46.9|
|100|118|168 / 211.35|109|103|44,710|91 / 27|64|
|250|129|167.7 / 116.3|118|115|43,262|81 / 48|67.8|
|G|132|168 / 229.25|128|107|35,191|103 / 29|61.3|

Strike attribution here uses the existing observer's current body and slot. It counts damage events against the opposing side, including camps, without inferring distinct victims. Major life is conditional on observed death. More clock time after deployment often coexisted with fewer repeats. No evidence for X1, an extra major or passive regeneration.

## Irreversible losses

[Per-tick observer](../../bench/muster.ts) checked distinct slots, serial and legal source, crew and conversion changes, pad and accounting. 121,341 detailed records on the rerun. Closing living = 7,680 starting + 21,757 first entries + 4,179 paid − 28,248 deaths = 5,368. Closing stock = 3,840 starting + 569 completed − 4,179 paid = 230. 43,202 conversions and 2,267 job transitions were separate. 4,403 attempts, 122 blocked, 177 split, 1,238 missed stock windows, no missed age or pad windows, no coincident first and paid admissions in these games. The same-tick fixture admits five plus six with independent accounting. Earliest paid replacement age was exactly 18 s.

The table uses side medians at that minute **only while still playing**. Entered includes the original 40. Median columns cannot be added across sides.

|Minute|Sides left|Entered|Paid|Died|Alive|Produced|Stock|
|---|---|---|---|---|---|---|---|
|2|158|70|1|7.5|61.5|0|19|
|4|114|130|21|96|47.5|1|0|
|6|78|190|22|182.5|22.5|2|0|
|8|50|250|23|246|26|3|0|
|10|30|250|25|274|1|5|0|
|12|22|250|26|276|0|6|0|
|15|8|250|29|278|1|9|0|
|18|4|250|31|281|0|11|0|

45/192 exhausted first entries at median 480 s (480–520). None reached 250 living in this policy set. Compare the arithmetic three-battle model's 127 living at 600 s with a median of one in surviving games. 42 sides ever emptied. Over 192 sides time empty averaged 20.8 s, p95 168.5, p99 426.08, worst 431.73. At most one soldier averaged 36.73 s, p95 254.17, worst 653.62. Both G clock finishes were counter vs defense. Seed 1 ended level with both camps unharmed, 0/1 living and seven seconds of PvP over the last 120. Seed 811 ended for Red with 2/3 living and nine such seconds. Neither outcome argues for five more minutes.

[Controlled 30-loss shock, all twelve cells](ce-recovery.md). An equal-pressure minute on each side of #250, with working and down yards, rear defense held out of the fight. Across 192 shocks no more than three fresh lives reached the original position by +20 s. In all 64 stocked cases with no staged help, zero reached it by +20 s. Delaying new troops further would penalize sides already struggling to field a soldier. Keep the five-person rate in this opt-in trial only. Count reserves, rally and first arrivals separately throughout.

## Threat counterplay

[Staged depleted line](../../bench/growth-threat.ts), four seeds, public warning at seconds 155, 335 and 565, both sides, eight observations per cell. 16 left at setup, spent store, actual play from warning, 60 scenes, 120 sides. Peak 31,160 bytes over 9,240 sampled seat frames. Entries below are mean values in **ignore / intercept callers / protect production** order.

|Band|Deaths|Conversions|Village away, seconds|Yard offline, seconds|End survivors|
|---|---|---|---|---|---|
|40|3.38 / 0 / 0.25|2.38 / 0 / 0.25|43.59 / 0 / 21.51|0 / 0 / 0|55.63 / 59 / 58.75|
|100|23.38 / 0 / 2.38|11.88 / 0 / 1.5|57.77 / 11.62 / 26.74|15.07 / 0 / 14.17|31.38 / 58 / 52.63|
|250|17 / 5.38 / 15.75|14.75 / 0.13 / 12|58.29 / 31.83 / 45.97|39.35 / 19.04 / 29.51|1 / 13 / 2.75|

The earliest two bands still had first admissions due. Interceptors struck at 12.05 s on average, shortly after the warning ended. Late interception kept ≥11 alive in all eight cases, at a cost of seven commander downs and five interrupted barracks. A separate paired attack on a distracted hunter knocked out the opposing barracks on 24/24 sides. All camps survived these probes. Retain the announced bands. An attack on the source can save the army and still expose production. Actor counts, masks and frozen warning scale are checked separately in [threat tests](../../tests/growth-threat.test.ts).

## Local Chrome matches using the actual controls

Separate from the policy comparisons and scheduled scenes. Same observer injected in the test worker for these runs only. Normal match clock and world, fixed seed, scripted keys and pointer choices, no state edits during play. These are local agent-run matches, without a human opponent. The repeat count covers the army. Direct IV seconds are recorded separately for each controlled actor.

|Run|Match end, camps Blue / Red|Living at peak contact and time|First major times|Repeat counts|Direct IV seconds|Closing living|
|---|---|---|---|---|---|---|
|Practice 12, sword Auto vs AI|358.68, 0 / 3000|95 / 90 at 153.1|148 / 123|2 / 2|110 / 91|0 / 61|
|Paired 127, EN host vs 中文|1102.13, 2783 / 0|140 / 140 at 250|158 / 158|4 / 2|188 / 198|8 / 0|
|Paired 133, 中文 host vs EN|800.20, 3000 / 0|250 / 250 at 641.6|138 / 138|2 / 2|50 / 57|70 / 1|

- Practice lost after the AI pressed through, before the Moon due at 375. [Control after defeat](ce-growth-watch.png).
- Seed 127 paired a modern bow commander on Auto with a manual mythic greatsword. Both pushed, withdrew and returned. Opening battle 249.5–270, next from 318.8. Both first majors fell around 410 s. [Advance](ce-growth-rally.png) · [Armored possession](ce-growth-armor.png) · [Result](ce-growth-result.png). The opposite camp runs stalled, including 90 / 409.5 s with ≤1 body over the match, nine seconds of any PvP in the last 120. Repeated scripted attacks from a fixed tolerance can miss a camp. Treat this as an attrition warning, with limited evidence about human siege skill.
- Seed 133 used a deliberately low-loss patrol before a monster vs alien assault. Both reached #250 at 460 s. At 569 s the warning gave the pair time to position. At 585 s the natural [Blood Moon](ce-growth-moon.png) had 204 enemies, four callers. At 591.3 there were two callers and 247 / 244 living, at 614.1 one caller and five marked bites, at 616.6 none of either. Both recovered to 250 by 635. [Bridge fight](ce-growth-clash.png) from 641.6 to 663.7, second from 708.5. The first Titan fell at 717.3 and the UFO survived. This illustrates a possible peak with cooperative timing, distinct from the earlier uncoordinated rushes.
- All three reached a rematch. Language swaps and controlled practice do not establish whether people would ask for another round.


## Multiplayer and layout

Two [Chrome runs](../../bench/link.mjs) over loopback RTC, EN host / 中文 host. p95 measured round trip, displayed frame age and key to visible HUD in ms. Each key phase has only four probes. Moderate 50 ms at 8 Mbit/s, target and recruiting 100 at 8, reduced 100 at 4, limited 200 at 2, 1/3% transport loss at 100 and 8. Application drop independently removed every fifth outgoing sample (46 each). Queued bytes are before sending. Frame skips show backpressure. The active reload occurred after recruitment and the terminal reload in a separate duel.

| Phase | RTT | HUD age | Key to HUD | Peak queued B | Frame skips | Recovery ms | Guest Mbit/s |
| --- | --- | --- | --- | --- | --- | --- | --- |
| direct | 0.6 / 1.2 | 33.1 / 32.8 | 42.9 / 42.9 | 0 / 0 | 0 / 0 | 19 / 34 | 1.71 / 1.71 |
| moderate | 70.2 / 74.7 | 87.4 / 86.6 | 113.7 / 99.1 | 7113 / 7118 | 0 / 0 | 35 / 17 | 1.7 / 1.7 |
| target | 139.6 / 124 | 129.7 / 131.6 | 158 / 174.8 | 7140 / 7141 | 35 / 37 | 18 / 30 | 1.45 / 1.44 |
| reduced | 122.3 / 142.4 | 134.2 / 133.4 | 188.7 / 201.1 | 8186 / 14355 | 38 / 38 | 10 / 5 | 1.51 / 1.53 |
| limited | 237.5 / 243.7 | 239 / 246.2 | 317.7 / 367.9 | 8226 / 8266 | 118 / 117 | 45 / 55 | 0.98 / 0.97 |
| loss1 | 353.7 / 287.4 | 395.5 / 423.1 | 283.6 / 300.1 | 25154 / 25190 | 127 / 137 | 23 / 53 | 0.92 / 0.82 |
| loss3 | 685.5 / 496.3 | 722.5 / 674.5 | 812.1 / 691.1 | 27024 / 26900 | 182 / 169 | 16 / 34 | 0.45 / 0.54 |
| drop | 0.4 / 0.4 | 59.6 / 59.1 | 68.7 / 69 | 0 / 0 | 0 / 0 | 19 / 8 | 1.72 / 1.72 |
| recruiting | 123.9 / 125.8 | 131 / 126.5 | 205.6 / 183.2 | 8858 / 8688 | 38 / 36 | 20 / 35 | 1.72 / 1.73 |

4,054 + 4,046 publications, zero unmatched guest samples or shared mismatch. Host and guest HUD probes each saw one transient mismatch in the first run. No key took over two seconds. Separate pulse restored at 298 / 249 ms. Active reload at 834 / 903 ms with 50 entrants, 21 paid, 1 produced per side and 54–57 losses. Duel end reload at 616 / 675 ms. Rematch, interrupted input, withheld release, late/duplicate edges, both tab suspensions and room expiry at 45.83 / 45.37 s checked. Poor loss links remain unpleasant despite correct eventual state. No WAN or physical trackpad claim.

5 geometry widths × 4 browser zoom levels × 2 locales, extreme game zoom, grayscale and reduced motion. Ordinary growth pass 440 checks. At fixed window size, six compact Chinese rank-up collisions prompted reserving vertical space for the follow-up and shortening its key cue. [Rerun](ce-growth-compact.png) 440/440, smallest marker clearance 24.8 px. The paired scheduled [UI tests](../../tests/growth-ui.spec.ts) also restore the guest in growth during a warning with pending two-stream recruitment and again after the result before rematch.

## Reproduction

Use the locked dependencies and a fresh output label for each run. PowerShell example below for the G trial. On the fixed baseline use the same selector from [pace](../../bench/pace.ts), omit PACE_MUSTER and replace growth with 40, 100 and 250, writing separate logs. Per-command environment variables are cleared between series. Growth summary checks for identical seed and policy sets and reconciles each final ledger.

```powershell
$env:PACE_PERSONAL = 'active'
$env:PACE_MUSTER = '.local/ce/new-g-records.jsonl'
$env:PACE_LOG = '.local/ce/new-g.jsonl'
node --import tsx bench/pace.ts growth 127,377,1,17,63,101,811,2027 trial equal now
node bench/growth-report.mjs .local/ce/new-40.jsonl .local/ce/new-100.jsonl .local/ce/new-250.jsonl .local/ce/new-g.jsonl
node --import tsx bench/growth-threat.ts 127,377,1,17
node --import tsx bench/growth-recovery.ts recov-new
node bench/play.mjs new-watch growth 12 normal watch
node bench/play.mjs new-rally growth 127 normal rally
node bench/play.mjs new-moon growth 133 swap moon
node bench/link.mjs new-link growth
node bench/link.mjs new-swap growth --swap
node --import tsx bench/pressure.ts growth growth-jobs growth-max --warm
```
