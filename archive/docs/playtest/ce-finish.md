# M4 · Can a defender survive? Can an attacker finish?

Keep the 20-minute match, immediate camp victory and the existing reward at Crown Keep. In 240 complete simulated games, **236 ended with a camp destroyed**. Twenty winners held no exterior flag at the end. Twenty-five winners had fallen behind on camp health before coming back. These are scripted decisions and timings, with ordinary combat and no granted resources or preset buildings.

[All 240 results by seed](ce-finishes.csv) · [Setup and counters](../../../bench/finish.ts) · [Fronts and real-time play](ce-strategy.md) · [Earlier fixed and growth comparison](ce-growth.md)

## Is the gate deciding the battle?

The defending commander first visits the home village, holds at home from 47 s or earlier if threatened, then starts a counteroffensive from 360 s if home is clear. In one arm the player requests a home gate first. In the control they skip that order, keeping the same barracks and tower priorities. Construction competes for real soldiers, so later build times can differ. Use the matched change within a size. Comparing between sizes also changes army mass, recruitment and world threats.

The attacker either runs straight at camp with Auto and Follow (**rush**), takes a village and outpost before advancing in formation from 135 s with direct attacks on works (**siege**), or advances in era IV with one tactical fallback after heavy losses (**counter**). All use equal paths, immediate project choices and active personal progression. Seeds 127, 377, 1 and 17 with reversed sides. Each row contains 24 games, eight per attacking plan. Each win column counts the **defender**.

| Size | Home | Rush | Siege | Counter | Wins | End s | Breach s | Engines | Camp hit | Reversal | Flagless | Contact | Assault | Can act |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 40 | wall | 8 | 5 | 8 | 21 | 493.95 | 168.1 | 0 | 7 | 5 | 2 | 31 | 79 | 112 |
| 40 | open | 8 | 2 | 6 | 16 | 576.3 | — | 1 | 13 | 3 | 5 | 28.5 | 51 | 116 |
| 100 | wall | 8 | 6 | 7 | 21 | 472.6 | 167.12 | 6 | 7 | 3 | 4 | 45.5 | 63.5 | 102.5 |
| 100 | open | 8 | 0 | 1 | 9 | 420.5 | — | 8 | 15 | 1 | 4 | 83 | 55 | 113.5 |
| 250 | wall | 8 | 0 | 0 | 8 | 355.7 | 162.97 | 16 | 20 | 4 | 0 | 109.5 | 79 | 115.5 |
| 250 | open | 8 | 0 | 0 | 8 | 341.75 | — | 15 | 19 | 2 | 0 | 66.5 | 52.5 | 113.5 |
| growth | wall | 8 | 4 | 6 | 18 | 482.05 | 166.87 | 14 | 9 | 2 | 1 | 93.5 | 54 | 116 |
| growth | open | 8 | 0 | 3 | 11 | 411.6 | — | 9 | 15 | 1 | 1 | 100.5 | 58.5 | 116 |

End and breach are medians from the start. All 96 requested circuits went up, with the first gate at a median 12.5 s. Every one was breached. Engines counts games with damage to home works from a ram, demolisher or behemoth. Camp hit counts defenders who actually took camp damage. Reversal counts games the winner trailed on camp health and then led. Flagless counts any winner without an exterior flag.

The last three columns are median seconds in the final 120. Contact counts seconds with damage between sides. Assault is the larger of the two sides’ counts of seconds receiving damage to home works or camp. Can act counts the **losing** side with a living controllable body in either of the half-second checks, including a soldier. It does not measure input quality. Pressure, combat and possession can overlap.

At fixed 100, protection bought the defender time against the two formation attacks, winning 13/16 with the gate and 1/16 without. At 250, both formation attackers won every game even against gates. At that size the wall lengthened the median siege from 220.2 to 274.65 seconds. At 40 the defender could win faster by breaking an assault. The wall adds a real choice, with particularly strong returns at 100. These samples are too narrow to set a new global durability value.

## Who could come back?

- **100, seed 1, blue counter versus red wall.** Red lost the first section at 200.6 s. Both sides later held the camp lead. Blue struck red's camp until 540.98 s. Red won at 541.22 s with **37 HP**, 24 living soldiers against two and one exterior flag against two. Each side had two qualifying advanced fights.
- **100, seed 377, rush versus defender.** Neither bank’s rush got a ground soldier inside the siege ring with or without a gate. The runs ended with no living attackers, 162–165 attacking deaths and the defending camp still at 3,000. Across all sizes in this comparison, the rush lost 64/64. Its median closing force was zero. That tactic outruns its soldiers, takes no deliberate recruitment route and keeps trying the same approach.
- **100, seed 17, blue wall versus red siege.** Blue won after 571.7 s with no exterior flags. Ownership can help sustain a fight. It is never a victory requirement.

The CSV records who held each bank. For each camp, `raised`, `broken`, `firstEnemyInside`, `firstCamp` and `lastCamp` are times in seconds with 0 for an event never seen. The siege-ring check includes ground troops and occupied bodies. `siege` counts engine damage to home works. `pressure`, `last30`, `camp` and `canAct` count seconds in the last 120 (last 30 for `last30`). Flags, lives, reserves and HP are final. Losses include replacements. Fights use the [advanced engagement rule](../../../bench/engagements.ts). The result for the loser reports the last observed opportunity to damage the winner, an earlier lead or a clock result. It cannot determine what a human player intended.

## Does slowing the early rush solve it?

We kept the same seeds, both attacking sides and the direct route to camp at 100. The two rush rows are the 16 controls above. The other [48 results](ce-formations.csv) are additional games. March uses the Shift speed instead of running. Drive orders Charge at the start. Column does both. No other changes to the attacking inputs. The defenders use their original home opening.

| Attacker | Home | Wins | Inside | Camp hit | Home HP | Attacker losses | Left (attack) | Left (home) | Can act | End s |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| rush | wall | 0 | 1 | 0 | 3000 | 162 | 0 | 51.5 | 83 | 434.55 |
| rush | open | 0 | 0 | 0 | 3000 | 162 | 0 | 33.5 | 84.5 | 425.15 |
| march | wall | 0 | 0 | 0 | 3000 | 163.5 | 1 | 38 | 95.5 | 459.65 |
| march | open | 0 | 3 | 2 | 3000 | 169.5 | 0 | 14.5 | 104.5 | 449.75 |
| drive | wall | 0 | 1 | 1 | 3000 | 166 | 0 | 28 | 72 | 430.4 |
| drive | open | 0 | 3 | 2 | 3000 | 162 | 0 | 22 | 109.5 | 437.45 |
| column | wall | 0 | 1 | 1 | 3000 | 168 | 1 | 11.5 | 100.5 | 458.75 |
| column | open | 0 | 0 | 0 | 3000 | 164 | 0 | 24 | 104.5 | 435.55 |

Each row contains eight games. Wins counts attackers. Inside counts games in which an attacking ground unit reached the siege ring. Camp hit counts games with damage to the defending camp. The remaining columns are medians. Can act counts seconds for the losing side in the last 120 as above.

In seed 17 against the open defense, marching let both banks start doing camp damage around second 37. Neither finished. Across the 64 attacks the most damage at the end was just 126 of 3,000 HP, and no attacker had more than three soldiers left. Forty-seven depleted the reserve entirely. The failure persists with slower movement and a charge order, so outrunning followers alone cannot explain it. Charging unconditionally, repeatedly taking the same approach and failing to establish a supply route together make a poor opening against these particular defenders. A later push via the village and outpost beat the open defense 8/8 at the same size. That strategy also changes timing, target selection and use of cover. This comparison does not isolate the value of any one flag or predict human win rates.

## Patient attackers and the clock

At fixed 100, two more attackers use the siege setup but delay the push to 315 s. From 97 s one waits at its own outpost (**patrol**). The other tries to hold the rival village (**occupation**). Twelve seeds, both banks, a gate every time. Again every perimeter was breached.

| Attacker | Attacker wins | Median end s | Median breach s | Contact | Assault | Loser can act | Timeouts | With last 30 s pressure |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Patrol | 10 / 24 | 602.3 | 223.59 | 93.5 | 74.5 | 114.5 | 3 | 2 |
| Occupation | 13 / 24 | 506.6 | 265.53 | 94.5 | 73.5 | 110 | 1 | 0 |

Only four games needed the health comparison at 20 minutes. No draw. Pressured means at least one actual hit to home works or camp in the last 30 s, a generous proxy. Camp damage alone would count fewer.

| Seed | Blue / red | HP left | Contact | Final 30 s hits by second, received by blue / red |
| --- | --- | --- | ---: | --- |
| 127 | Patrol / wall | 1,262 / 3,000 | 86 | 0 / 0 |
| 101 | Wall / patrol | 1,438 / 2,676 | 79 | 13 / 0 |
| 811 | Wall / patrol | 788 / 3,000 | 95 | 11 / 0 |
| 77 | Occupation / wall | 3,000 / 1,401 | 84 | 0 / 0 |

## Conditional decisions

No cohort of at least 20 games reached the 20% threshold behind unbroken defenses or the separate 20% threshold under pressure. No human evidence of wanting more time. Keep both trials closed. The low repeat-fight rate for some attackers remains a concern. A longer clock cannot give them another battle after a camp has fallen.

Keep labor, site capacity and proximity as the costs. [Remote replacement and upkeep](ce-home.md) give full sites alternatives. There is no evidence that informed testers found no useful option in three of eight developed towns. No new plot. There is also no informed feedback that the same opening in at least 12 of 16 balanced games lacked meaningful cost. Scripted choices cannot establish that. Retain the unpriced rules (D). A wallet (C) and resource caches conditional on a stall in C stay out of play. [World event responses](ce-world.md) and [growth pacing](ce-growth.md) were tested independently.

## Reproduce with PowerShell

Run from the repository root. Use a fresh output path. Each command appends to the file. The reporter rejects duplicate starts or missing reverse seats. Earlier raw samples were split across local files. Order may differ.

```powershell
$env:PACE_FINISH = '1'
$env:PACE_PERSONAL = 'active'
$env:PACE_LOG = 'finish-series.jsonl'
foreach ($size in '40','100','250','growth') {
  foreach ($plan in 'forts','open') {
    node --import tsx bench/pace.ts $size '127,377,1,17' $plan equal now
  }
}
foreach ($plan in 'occupation','patrol') {
  node --import tsx bench/pace.ts 100 '127,377,1,17,63,101,811,2027,5,233,533,77' $plan equal now
}
node bench/strategy-report.mjs finish $env:PACE_LOG
node bench/strategy-report.mjs ledger $env:PACE_LOG > finish-series.csv
$env:PACE_LOG = 'formation-series.jsonl'
node --import tsx bench/pace.ts 100 '127,377,1,17' formation equal now
node bench/strategy-report.mjs ledger $env:PACE_LOG > formation-series.csv
```
