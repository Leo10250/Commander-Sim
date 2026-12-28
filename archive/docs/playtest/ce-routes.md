# Reed Ferry · same soldiers, same yard

[Strategic play](ce-strategy.md) · [Travel trial](../../../bench/route-trial.ts) · [Route projection](../../../src/game/routes.ts) · [Boarding tests](../../../tests/routes.test.ts)

## What changes the decision

A 15% M raid may compare a walk with Reed Ferry only when both can use the ferry selector’s exact eligible soldiers, squad slot and working producer. Each comparison checks the producer index and serial. The host checks the order again. T, other shares and a mismatched target retain ordinary land selection. A preassigned pier guard must be wholly eligible and fit aboard. Capture or contest of the ferry can interrupt departure. Losing the producer during assembly leaves the group guarding the far pier.

For a party of 15 eligible soldiers, nine within 120 map units start four seconds of loading. Departure carries up to 20 eligible ground troops then present. Late troops walk. The commander stays behind. The assembly order expires after 45 seconds. In isolated checks, disabling one of nine boarders after loading began sent eight. An oversized party, lost pier, changed post, controlled body and stuck approach have separate coverage on both banks.

## Matched journeys

Run from the repository root with Node 22 and installed dependencies.

```sh
node --import tsx --test tests/routes.test.ts
node --import tsx bench/route-trial.ts 127,377,811,63,101,923
```

The controlled 100-per-side setup rotates the 15 starting lives by seed because infantry speeds are fixed by slot. Each pair checks equal slot IDs, life serials and target identity. The first three seeds informed calibration. The last three check other cohorts. Each travels both directions. Both commanders and the defending army start off the road. The clear tests remove independent creatures during setup. Other rows add one challenge. The sentry test retains the original guards outside the claimed ferry, including wolves on applicable seeds. The occupied ice test keeps all ten raiders. A single gate section is destroyed before dispatch in the open-gap case.

The seat decodes a full packet and previews the same order the host receives through the input queue. Steering, combat, boarding and retreat then run without intervention for up to 52 game seconds or until return. Arrival means at least eight original lives together within 112 units of the producer or their effective reach against it. A first hit may come earlier. Replacement lives never count. These are game-time trials without player input after dispatch. They do not measure network delay or predict results against a reacting opponent.

## Results

264 trips, 132 matched pairs. The table gives median seconds per route over 12 trips each, conditional on arrival. Gain is the median of the paired differences. Positive favors the ferry. Yard down is measured from the order. The raider row has only four matched arrivals.

| Setup                      |  Walk | Ferry |  Gain | Yard down by walk / ferry |
| -------------------------- | ----: | ----: | ----: | ------------------------: |
| At the pier                | 21.66 | 14.63 |  7.08 |             32.56 / 25.43 |
| Approaching from the south | 27.56 | 19.12 |  8.64 |             38.48 / 29.97 |
| North                      | 24.60 | 25.80 | −1.18 |             35.38 / 36.67 |
| Distant muster             | 29.15 | 25.50 |  4.09 |             40.18 / 36.20 |
| Clear ice                  | 22.13 | 17.77 |  4.61 |             33.18 / 28.52 |
| Ten raiders on ice         | 22.45 | 17.86 |  4.87 |                   Neither |
| Local sentries             | 21.66 | 14.63 |  7.08 |             32.56 / 25.43 |
| Intact enemy perimeter     | 31.40 | 23.45 |  7.38 |             43.31 / 35.95 |
| Open gate                  | 37.06 | 28.73 |  8.52 |             46.47 / 39.03 |
| One second until thaw      | 23.40 | 17.77 |  5.69 |             34.05 / 28.52 |
| Friendly fort detour       | 28.50 | 20.67 |  7.92 |             39.72 / 31.50 |

On the five clear courses the 60 walks had median / p95 / worst absolute errors of 0.52 / 1.13 / 1.20 s. For 60 ferry trips these were 0.53 / 1.27 / 1.57 s. None exceeded the greater of three seconds and 25% of actual time. The held-out 30 walks and 30 ferry trips had maxima of 0.87 and 1.30 s. The ferry was recommended in 66 pairs. It arrived faster in all 58 with two arrivals. In the other eight, fewer than eight walkers reached the yard. No northern start recommended sailing. Median assembly to the north consumed 11.23 s before loading even began.

## When timing is unsafe

The initial ice run included the freeze event's ten raiders. Isolating that pressure explained why reaching the producer did not guarantee disruption. With raiders present, 4/12 walking parties and 12/12 ferry parties got eight lives to the yard. All 24 retreats began at four survivors. The yard stayed up every time. At seed 127 from the west, walking troops hit it at 20.70 s and withdrew at 24.23 s. Sailing troops landed at 7.13 s, hit it at 16.67 s and withdrew at 29.90 s.

The map now withdraws the affected estimate while a mobile pack occupies the road. Local guards allow extra time. The route cache marks nearby 64-unit cells so moving creatures update danger without another terrain search. This indicates proximity. An imminent thaw suppresses the ice estimate. When the river thaws, the route updates. On the west approach in seed 127 the central bridge replaced the ice after one second.

An intact enemy perimeter shows a breach warning. With the main gate already open, a narrow detour estimate missed eight of eight early trials. On the final panel the raw single number exceeded tolerance in 23/24. The displayed range covered 24/24 including the 12 held-out trips. A leading pair may squeeze through and hit the yard while others attack adjacent wall sections. Keep that uncertainty visible.

To see this effect, run `node --import tsx bench/route-trial.ts 127 gate,breach --trace`. On the west walk at 30 s, the intact start had already lost section 2 beside the yard and 13 attackers were near it. The open-gate start had taken a first hit sooner (26.13 vs 29.63 s) but only two attackers were near the yard at 30 s. Sections 1 and 2 were still standing. Eight arrived at 36.87 s in the displayed 23–44 s window. The detour can slow the column even when the first blow lands earlier.
