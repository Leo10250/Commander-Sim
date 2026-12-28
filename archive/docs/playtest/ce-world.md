# M4 · When to leave the front

[Strategy](ce-strategy.md) · [Growth and warning bands](ce-growth.md) · [Encounter simulation](../../../bench/growth-threat.ts) · [Summaries](../../../bench/strategy-report.mjs)

**Keep the existing warning bands.** A depleted army has a difficult late Blood Moon but can hold both banks with the starting sword. Wide heavy swings while hunting the callers saved both the soldier line and its commander. Protecting a post from beside the building was a poor defense against some hazards, particularly a storm. The field manual now mentions heavy swings.

## From warning to recovery

Controlled simulation, version 25. Replay the admission and recruitment clocks of the growth preset to seconds 155, 335 and 565. Leave 16 living on each side, no stored reserves, one extra barracks per bank and one owned village. Wipe only the incidental starting creatures during setup. A shared event starts from a real warning. Normal movement, attacks, work, weather, damage, population, captures and recovery run from that point for the same duration within each comparison, including 18 seconds of observation after the scheduled end. The first two bands still have first admissions due. A battle can end this window with more than 16 alive.

Two seeds and both approaches. For each event and warning time, run three symmetric battles and two raids with the attacker swapped. The 390 runs yielded 780 seat observations. Each second and at event end, decode both seat packets. Check event identity, stage, active status, locations, aftermath, actual conversions and interruptions against the host. 54,664 seat samples, up to 31,356 bytes. No second active event and zero camp damage in these scenes. Added a camera estimate and repeated the full comparison. All prior measurements matched. Count each case once.

The entries below read **Hold / Meet / Guard**. Hold leaves the opening line in place. Meet acts one second after warning, approaches the enemy, hunts callers, leaves vents clear or dodges a storm. Guard takes the formation to the barracks, holds the area and attacks nearby enemies. These are fixed responses, including deliberate mistakes. All use sword, mail and Guardian. The first personal hit against an event actor came after 11.33 s on average for Meet (120 observations) and 18.84 s for Guard (106). Attacks from other sources and effects without targetable actors are excluded. A merchant is a chance to visit, without a hostile wave.

Losses and time are seat means. Interruptions count new instances where a world attack disrupted a producer. Several may occur on one bank. An ongoing outage is counted once. Civilian time includes evacuation, sheltering and return at the original village. Different forces can raise the alarm. Each draw has 12 seats per response, each band has 52.

| Encounter | Soldiers lost | World interruptions | Village interrupted, s | Commanders down |
| --- | ---: | ---: | ---: | ---: |
| Wild hunt | 0.83 / 0 / 0 | 0 / 0 / 0 | 8.76 / 0 / 8.64 | 0 / 0 / 0 |
| Bandit ambush | 1.5 / 0 / 0 | 0 / 0 / 0 | 8.55 / 0 / 8.86 | 0 / 0 / 0 |
| Traveling merchant | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Blood Moon | 13.75 / 2 / 6.08 | 14 / 5 / 8 | 53 / 15.55 / 32.39 | 4 / 4 / 2 |
| Orc raid | 11.08 / 1.67 / 0.42 | 6 / 0 / 0 | 14.92 / 0 / 11.99 | 4 / 0 / 0 |
| Monster nest | 10.92 / 1.25 / 0 | 34 / 0 / 6 | 32.14 / 0 / 10.79 | 3 / 0 / 0 |
| Deep freeze | 0.17 / 1.58 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Dragon migration | 12.42 / 4 / 6.67 | 0 / 0 / 0 | 24.46 / 0 / 21.42 | 4 / 0 / 0 |
| Arcane storm | 7.67 / 2 / 9.33 | 0 / 0 / 0 | 0 / 57.2 / 57.2 | 0 / 0 / 0 |
| Roaming giants | 3.33 / 4.17 / 0 | 8 / 0 / 4 | 29.33 / 0 / 11.05 | 0 / 0 / 0 |
| UFO invasion | 9.75 / 0 / 0.08 | 18 / 0 / 9 | 21.7 / 0 / 5.97 | 0 / 0 / 0 |
| Eruption | 13.33 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| World boss | 12.33 / 5.92 / 13 | 0 / 0 / 0 | 0 / 0 / 57.2 | 0 / 0 / 0 |

| Band | Living at end, min | Soldiers lost | Commanders down | World interruptions | Village disruption, s |
| --- | ---: | ---: | ---: | ---: | ---: |
| 40 | 37 / 37 / 37 | 3.85 / 0.58 / 1.67 | 0 / 0 / 0 | 18 / 0 / 4 | 12.01 / 4.4 / 15.2 |
| 100 | 32 / 37 / 37 | 9.19 / 1.37 / 2.21 | 0 / 0 / 0 | 22 / 0 / 9 | 12.73 / 5.3 / 16.78 |
| 250 | 1 / 4 / 1 | 9.37 / 3.27 / 4.33 | 15 / 4 / 2 | 40 / 5 / 14 | 19.77 / 7.09 / 20.06 |

## Opportunity cost

Attack sends the commander to the opposing village barracks, withdrawing after it stops operating. The other seat uses Meet. All 156 raids saw the opposing building go offline. Average damage from the attacker to the measured buildings was 1,103.62 HP. Storms and other world attacks also contributed damage. The distracted defender's own attackers, active formations, real route choices and limited store matter. This staged comparison should not be read as a general raid success rate.

| Plan | Alarms | Ongoing at stop | Return after first alarm, s | Barracks offline, s | Yard offline, s | World damage¹ | World interruptions beyond camera² |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Hold | 98 | 8 | 39.1 | 4.86 | 3.53 | 299.02 | 0 / 29 / 75 |
| Meet | 22 | 0 | 47.2 | 0.65 | 0.51 | 82.33 | 0 / 0 / 3 |
| Guard | 103 | 1 | 32.19 | 0.8 | 2.45 | 194.71 | 0 / 0 / 16 |
| Attack | 99 | 8 | 39.14 | 4.76 | 3.23 | 305.81 | 6 / 13 / 30 |
| Distracted defender | 13 | 0 | 20.84 | 28.86 | 0.41 | 45.46 | 0 / 0 / 0 |

Alarm counts are seats with at least one new shelter during the event. Return measures seconds from the first alarm to the final all-clear among seats that completed recovery. An unsettled secondary location can keep that clock open. Only 22 of 156 Meet seats ever needed it. Their conditional recovery time is long because less dangerous cases never evacuated. Across all seats, meeting the threat reduced village disruption from 14.83 s to 5.60 s and soldier losses from 7.47 to 1.74.

¹ Mean world damage in HP to the original village barracks and muster yard combined. Interruptions can hit other producers too. Village activity and worksite availability have distinct clocks.

² World interruptions outside the estimated 1280 × 800 camera at minimum / opening / maximum zoom. Uses the building center, fighter location and normal camera clamps. Excludes camera lag, prediction, HUD and shake. These are visibility estimates. The two-client tests separately exercise real alerts, interruption reports and a guest reconnect.

## One late Blood Moon, eight ways to fight it

At second 565 the same 16 survivors face four callers and 200 zombies across both banks. No more free admissions remain. Compare eight seeds with two seat observations each per response. Mail, sword and Guardian unless specified. First change just the armor, then just the weapon. Heavy uses the same starter sword and holds the attack at close range when stamina permits. The last two responses approach from the side, aim manually and try to keep out of crowds. The bow stays farther back. They were poor at reaching the callers.

| Response | Commander fallen | Mob damage | Callers defeated | Losses | Converted | Least alive | Yard offline, s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sword, Auto | 13 | 559.97 | 1.63 | 5 | 0.06 | 11 | 18.94 |
| Plate armor | 4 | 438.75 | 1.88 | 1.19 | 0.06 | 11 | 15.51 |
| Greatsword | 0 | 285.88 | 2 | 0 | 0 | 17 | 5.98 |
| Spear | 8 | 491.85 | 1.69 | 2.69 | 0 | 10 | 19.46 |
| Axes | 3 | 467.4 | 1.94 | 0.88 | 0 | 13 | 15.61 |
| Sword, hold for heavy | 0 | 350.06 | 2 | 0 | 0 | 18 | 11.96 |
| Sword, manual from the side | 16 | 600 | 0.06 | 17 | 13.94 | 0 | 35.04 |
| Bow, manual at range | 0 | 40.06 | 0.13 | 14.44 | 13.5 | 0 | 35.74 |

Commander falls are counts out of 16. Other columns are means except minimum living. Conversions are included in total losses. All 13 fallen commanders on the ordinary interception were killed by zombies. They accounted for 503.60 of 559.97 damage on average. With the same kit, holding the heavy swing avoided all deaths and conversions, and averaged two callers defeated per side. The yard still spent almost 12 seconds offline on average. This leaves a real choice between a clean defense at home and an expedition. It does not establish a universal best weapon or a human difficulty rating.

## Reproduce

Use separate output names in a new scratch directory. Run these from the repository root.

```sh
node --import tsx bench/growth-threat.ts 127,377 155,335,565 all > events.jsonl
node --import tsx bench/growth-threat.ts 127,377,1,17,5,233,533,77 565 blood hunters > hunters.jsonl
node --import tsx bench/growth-threat.ts 127,377,1,17,5,233,533,77 565 blood kit > kit.jsonl
node bench/strategy-report.mjs world events.jsonl
node bench/strategy-report.mjs world hunters.jsonl
node bench/strategy-report.mjs world kit.jsonl
```

The ordinary intercept appears in both follow-ups as a shared control. Its results matched. Keep the files separate to avoid counting it twice. The [normal cadence](../../../src/game/calendar.ts), [wave response](../../../src/game/encounters.ts) and [shelter rules](../../../src/game/activity.ts) stay in production.
