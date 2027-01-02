# M4 · What a raid costs

A squad could cut recruiting without taking the village. A larger column often took the flag first. Defending the working barracks kept recruitment online, even while fighting forced reinforcements to walk from home. Against the orc wave, **meeting it on the road with the commander and main army** protected the village more reliably than a detached guard.

See the [strategy review](ce-strategy.md) for missions and routes. These are controlled host simulations. The results apply to this starting position and these scripted decisions.

## Reproduce

From the project root with Node 22 and the repository dependencies installed, run

```sh
node --import tsx --test tests/disruption.test.ts
node --import tsx bench/disruption.ts
```

The [benchmark](../../../bench/disruption.ts) prints a JSON line per trial on stdout and aggregates on stderr. Defaults use seeds 127, 377, 1 and 17 with each side defending in turn. Nine policies × eight matched starts yielded 72 trials and 6,704 simulated seconds. A repeat produced byte-identical JSON lines for all 72 trials and is excluded from the totals. The [unit tests](../../../tests/disruption.test.ts) also cover the growth setting, same-beat placement, contested exits, serial changes and both languages.

- Fixed 100 per side. Each side already owns its home village, operates one barracks, rallies there, holds a formation and has 50 in storage. Stage 32 losses per side before the first tick. Clear the original site guards. The defender starts south of the village and the opponent beside the central crossing.
- During measurement the host runs normal combat, alarms, capture, repairs, income, placement and squad behavior. Orders start at 1 s. An attacker can resend after 24 s if the enemy still owns the working producer and the squad slot is free. This makes the count of attacks depend on the defense and on whether repairs succeeded.
- In the 110 s panel a merchant warning opens at setup with a 9 s countdown. In the 72 s panel orcs approach from the north after 12 s. No second encounter became active. All camps finished intact.
- Figures below are means per defender unless a column gives a count. Times are seconds. Losses exclude the initial shock. Income counts whole recruits. Paid counts withdrawals on actual arrivals. Reserve is final stock. Every run reconciled **50 + income − paid = reserve** and **68 − further losses + paid = living** before rounding.

## Village comparison over 110 seconds

The 15% raid initially sent 10 of 68. The 30% column and the single defending guard each sent 20. Repairs were automatic except in the last row.

| Policy | Orders to raid | Interruptions / restored | Flags lost / 8 | Offline s | Occupied s | Missed | Income | Paid | Reserve | Rerouted |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Quiet | 0 | 0 / 0 | 0 | 0 | 0 | 0 | 9 | 32 | 27 | 0 |
| 30% column | 12 | 7 / 4 | 8 | 14.34 | 67.01 | 0.96 | 3.50 | 32 | 21.50 | 4 |
| 15% raid | 22 | 15 / 14 | 2 | 50.01 | 8.44 | 3.33 | 4.75 | 32 | 22.75 | 8 |
| Raid + 30% guard | 27 | 0 / 0 | 0 | 0 | 0 | 0 | 9 | 34.38 | 24.63 | 10.13 |
| Raid, repairs off | 8 | 8 / 0 | 0 | 82.98 | 0 | 5.53 | 3 | 32 | 21 | 8 |

**Timing matters.** A full store at dispatch gave zero immediate missed production. The first 15 paid withdrawals were due at 20 s. The smaller raid first interrupted work at 26.53–27.60 s and restored barracks came back after 28.50–28.64 s offline. Seven of eight unguarded villages with repairs suffered another interruption. One interruption ended in a transfer. With repairs off, every first outage lasted to the observation limit.

**Control matters too.** A capture can close service before the building falls. Occupied time measures loss of the original site or structure identity separately from offline time. In the 30% column case all eight villages fell and three already-open interruptions ended at transfer. The old meter stops then. This explains how the column reduced final income more despite fewer missed recruit-equivalents on the raid meter.

**The guard had a cost.** Guarding held every flag and kept recruitment online. Defenders lost 33 more troops across eight runs and attackers lost 235. The fighting disrupted civilian activity for a mean 88.93 s, against 64.54 s unguarded. The defending teams rerouted 81 paid soldiers across eight runs. The estimate of about 7 extra seconds of walking per soldier uses the deployment point and the flag's guard radius. Actual travel time depends on what happens along the way.

## Orc comparison over 72 seconds

A screen means one 30% guard at the producer. Interception uses Follow, movement toward the announced approach, Auto and bash, prioritizing the chief. Mixed adds the opposing 15% raid while the defender holds. These choices change both who engages and when.

| Policy | Interruptions / restored | Offline s | Civilian disruption s | Missed | Income | Paid | Reserve | Rerouted | Further losses |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hold | 12 / 10 | 30.78 | 27.97 | 2.05 | 2.50 | 35.63 | 16.88 | 2.50 | 36.88 |
| Screen | 12 / 8 | 28.56 | 35.49 | 1.90 | 2.50 | 38.75 | 13.75 | 9 | 44.38 |
| Intercept | 0 / 0 | 0 | 0 | 0 | 5 | 33.50 | 21.50 | 0 | 1.50 |
| Mixed | 8 / 8 | 31.09 | 41.17 | 2.07 | 3 | 32 | 21 | 8 | 0 |

In four of eight mixed scenes the enemy destroyed a producer already disabled by an invader. The receipt preserves the opening creature and subsequent raid on a single interval. Across both panels 30 interruptions began with enemy damage, 28 with invaders and four with chiefs. Recovery closed 44 intervals, transfer closed four, and 14 were still open at the cutoff. Zero additional defender casualties in the mixed scenes coincided with a mean 54.38 opposing deaths. The overlap redirected the fight.

## What the counters mean

- **Missed** is a fractional recruit-equivalent. The [host](../../../src/game/disruption.ts) compares the actual store with one that retained the affected production, under the same cap and accepted withdrawals. The gap can shrink when storage fills. A working barracks raises fixed-100 recruitment from 2 to 6 per minute. An independent absolute balance checked 57,056 income steps during outages. A shortfall does not remove a soldier or spend a reserve.
- **Rerouted** counts actual paid troops that had a safe physical forward pad available in the same-front placement comparison, but had to leave from home. Captures and blocked pads alone earn no diversion credit. Civilian disruption includes evacuation, waiting for quiet and return.
- For a **yard**, the live forecast compares current eligibility, expected stock, the wave cap and routes. At fixed 100 the ceiling falls from 15 to 10, while a wave with four ready stays at four. The incident report compares actual placements on each beat. On a joint growth beat the intact-yard comparison reserves extra first arrivals' pads and headroom before counting delayed replacements. The counters are delayed places on waves, never claims of permanent losses.
- Both seat projections were encoded and decoded every 5 s. The target receipts matched the host throughout. The largest sampled packet was 10,703 bytes. This is an accounting check. It provides no network latency or full-load performance estimate.
