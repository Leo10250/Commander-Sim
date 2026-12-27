# Progression and discovery · Verification plan

> **Archived v1 specification.** Priorities, controls and comparison arms below reflect their original milestone. [Current guide](../README.md) uses O for Auto, F to interact, B for construction and T for up to three squads. Barracks train over time. X1 and 60 stay off. See [next scope](CIVILIZATION-PLAN.md).

**Historical v1 precedence** · [51–74, integration order and design decisions](ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

**At this milestone.** [Approved items 46–50](FRONTLINES.md) take precedence for skills, recruitment, siege, T and 1. References below to a finite lifetime budget, one-time barracks, two short wings, or a single detachment describe control A only. Preserve the original measurements. Keep X1 disabled.

**v1 · Companion to [design 32–45](PROGRESSION.md)** · [简体中文](PROGRESSION-TESTS.zh-CN.md) · [Implementation handoff](ASTRA-HANDOFF.md)

Use this as a test plan. Only the historical table below reports previous measurements. No proposed feature has passed merely because it appears here.

## Baseline evidence

The starting point is [feature/alder-basin at 3161b4b](https://github.com/Leo10250/Commander-Sim/commit/3161b4b705d754e0ad5f81ceda69bb68265e7c42). Preserve its [playable rules](../README.md) and prior local playtest notes (current [results](RESULTS.md) are separate) for comparison. Use Node from `.nvmrc` (22.23.3 at baseline) and the repository lockfile. Install with `npm ci` in a clean checkout if needed.

### What the old measurements actually say

The recorded `bench/pace.ts` runs used **one seed (127)**, three sizes, mixed starting plans and five policy pairs. In 15 games, **6 of 30 sides** never showed a major, **8** had under 90 seconds left on first sighting and **16** had at least 90 seconds left. Thus 14/30 sides had little or no opportunity by that measure. Each pair shares the same match. This sample cannot establish a typical human experience.

The old script sampled the occupied major slot every half second and at match end. It included stolen assets. Time from that sample to match end is only an opportunity window. A major can die immediately or never fight. Keep the legacy metric separately for comparison.

Each side’s cell shows **living soldiers at II/III/IV · first major second → remaining seconds**. A shorter sequence means an era was never reached. A dash means no major was observed. Values are transcribed from the 15 baseline runs, so future work needs no private logs.

| Start | Blue / Red policy | End (s) | Blue | Red |
| ---: | --- | ---: | --- | --- |
| 40 | charge / charge | 279.2 | 20/16/15 · 221 → 58.2 | 20/4/0 · — |
| 40 | escort / ai | 290.2 | 40/14/10 · 168.5 → 121.7 | 40/33/23 · 155 → 135.2 |
| 40 | village / ai | 318.7 | 32/32/32 · 189.5 → 129.2 | 40/34/29 · 165.5 → 153.2 |
| 40 | rush / ai | 256.5 | 9/1/0 · — | 18/27/26 · 146 → 110.5 |
| 40 | escort / escort | 239.4 | 40/6/14 · 178 → 61.4 | 40/12/16 · 165 → 74.4 |
| 100 | charge / charge | 744.4 | 23/17/7 · 242 → 502.4 | 56/26/21 · 223 → 521.4 |
| 100 | escort / ai | 271.6 | 100/69/43 · 160 → 111.6 | 100/80/48 · 154 → 117.6 |
| 100 | village / ai | 305.8 | 80/50/37 · 171 → 134.8 | 100/83/55 · 154 → 151.8 |
| 100 | rush / ai | 268 | 15/0/0 · — | 39/43/41 · 190 → 78 |
| 100 | escort / escort | 371 | 100/28/28 · 163.5 → 207.5 | 100/27/35 · 161.5 → 209.5 |
| 250 | charge / charge | 174.3 | 171/173/96 · — | 122/61 · — |
| 250 | escort / ai | 230.2 | 247/212/139 · 155.5 → 74.7 | 250/220/149 · 158 → 72.2 |
| 250 | village / ai | 212.2 | 227/170/55 · 186 → 26.2 | 250/218/185 · 153.5 → 58.7 |
| 250 | rush / ai | 263.5 | 73/43/0 · — | 100/128/110 · 136.5 → 127 |
| 250 | escort / escort | 1200 | 247/121/80 · 161.5 → 1038.5 | 247/121/74 · 164 → 1036 |

At 100, the rush vs AI had 15 Blue survivors at 90 s, zero at 152 s and none at 218 s. Escort vs AI had 69 at 106 s and fielded a major by 160 s. The comparison motivates testing survival. It does not isolate a cause. The 1,200 s finish also shows why pushing up average duration alone is risky.

### Capture comparable evidence before tuning

1. Run the following on the baseline before changing behavior, or use the table if the old revision is unavailable. Keep seed, policy, side, map, army size and branch decisions attached to each result.
2. On the new build, give the practice AI and scripted players legal, explicit orders as their options open. Mirror old branch intents first. Separate runs for abstaining, delaying, losing a site or stealing an early major. Never reintroduce a human preset for benchmarks. Record timing differences caused by the new rules.
3. Compare in stages with matched seeds and orders. Measure survival changes with existing era thresholds and finite reserves. Then isolate III preparation and IV deployment. Compare multiple seeds and swap sides before changing timing. Retain a no-choice control and real early wins. Report the effect of each change and the remaining failure cases.

```sh
npm run pace -- 40 127
npm run pace -- 100 127
npm run pace -- 250 127
npm run pace -- 100 audit charge-charge equal
```

The last command runs the existing equal-loadout 32-map bias check separately. Also repeat mixed strategies with multiple seeds, for example `npm run pace -- 100 127,377,512,937`. Do not merge the audit into the historical 30-side sample.

## What counts as two late-game engagements

**Design goal 38** is player participation in two distinct substantial late battles. The following reproducible starting definition is a proposed measurement convention. Check it against replays and player reports before using it to tune balance.

- Per side after IV, record windows of opposing contact involving that side’s major or trained final-branch troops. Include contested sieges. Tag native and captured participants separately. Track pre-IV stolen units separately. An undefended camp hit, idle movement, a lone neutral kill or a major sitting alive cannot satisfy the goal.
- Suggested scripted proxy — require at least 5 seconds of active exchange, participation by a late unit, and hostile actions from both sides. Split after 10 seconds out of contact followed by a fresh clash. Do not count two simultaneous skirmishes as two consecutive player fights. Report damage, deaths, actions and location so close calls can be reviewed. An unusually short but decisive clash merits human review.
- In human sessions confirm the player actually fought, defended or commanded that force in each engagement. Ask them to describe both. Record scripted opportunities and confirmed experiences separately. Show results for **all** sides, plus the subset that chose a branch. Report 0, 1 and 2+ fights, median count and distribution by size and policy. Include early losses and abstentions in the all-sides denominator. A median of at least two is a proposed indicator. It cannot replace human testing.
- Per side record era times and live counts, reserves and eligible vacancies, first bow, chosen projects and downtime, first major ready/deployed/contact/death, actual fighting seconds, remaining match time, major source and blockers. Record first camp damage, wave sizes, commander deaths, time without a body, winner, timeout, match length and comeback opportunities. Log whether a miss was caused by choice, wiped army, no crew, lost landmark, blocked slot, travel or early victory.
- **X1 decision.** Compare the unsplit version first. If depletion still accounts for missed fights, test a disabled-by-default split at equal total budget. At 40/100/250 a proportional trial would split 20/50/125 reserves into 12+8, 30+20, 75+50. Compare early idle time, locked reserves at defeat, total recruits, two-fight rate and fast-win frequency. If the cause is late choice, poor pathing or delayed deployment, fix it directly. Document why the split was skipped, rejected or retained for further tests.

## Implementation risks in the current code

These are navigation hints for the baseline. Confirm them against the actual working tree.

| Area | What must move together |
| --- | --- |
| Lobby, persistence and input | `src/menu.ts`, `main.ts`, `input.ts` and `game/content.ts` currently couple loadout to route. Separate saved gear from match choices. Migrate old local plans without selecting a path. Distinguish short G from hold before dispatch. Keep keyboard, mouse and touchpad usable. |
| Host and guest | `src/room.ts` uses version 5. Audit `game/model.ts`, `runner.ts`, `wire.ts` and `validate.ts` together. Validate choices against sender, current era, legal branch, slot, site and crew on the host. Represent undecided state explicitly. Version incompatible messages, reject mismatches cleanly and retain snapshot size checks. Reconstruct guest state on rejoin. Clear match choices on rematch. |
| Rules and AI | `game/map.ts` offers early plots, `construction.ts` uses a planned route and delayed automatic construction, and `basin.ts` trains by tech level with a delay after era change. Align availability, execution and eligibility. Guard native deployment at IV even if tech level 2 is ready in III. Ensure pending salvage blocks a conflicting spawn. AI currently skips landmark actions. Update `bench/pace.ts` and AI with the rules. |
| Survival | Review `game/skirmish.ts` wound handling, `maneuver.ts`, `formation.ts` and `basin.ts` regroup and order transitions. Build on existing withdrawal. Check for oscillation, map-wide retreat, unreachable anchors and unexpected acceleration. |
| Display and feedback | `view/hud.ts`, `hud.css`, `basin.css`, `sound.ts`, `i18n.ts` and `lexicon.ts` need distinct era, time and fighter states. A replaceable notice cannot be the only signal. A guest needs authoritative one-time bonus status, choices, progress and reason codes. Send stable state or event IDs and localize locally. |
| Battlefield | `view/art.ts`, `basinArt.ts`, `basinTerrain.ts`, `basinFX.ts` and `world.ts` should reflect real owner, building state, training and hazards. Maintain sprite batching. Bound effects and new state. Avoid particle or label work per soldier when zoomed out. |

## Acceptance checklist

Collect evidence by ID. For each item record build, setup, expected outcome, observation and any unresolved issue. Test both sides and both languages. Use real controls for at least one complete match.

| ID | Scenario and observable pass condition |
| --- | --- |
| 32 | A novice can point to goal, both armies, personal status, era/next unlock and useful action without opening help. The branch never replaces the era. English and Chinese fit at laptop size, wider desktop and both zoom extremes. |
| 33 | From a fresh profile capture a different village, skip a hint, build early, reach II with no support, then train archers. No stale step. Complete 4 then 3, disable, reload, change language and reset. Repeat with unavailable storage. Event warnings agree with a veteran peer. |
| 34 | At all three sizes compare plots before approach. Check first/repeat barracks, training gain/loss with excess survivors, disabled yard, range, smith, tower radius, gate wings, site limits, contested capture, repair, rally and travel. Verify forecast equals host result on both screens. No new troops from cap alone. |
| 35 | Play all six branches and both permissible secondary families per branch. Test no choice through IV, late sequential choices, stale preset, invalid combinations, queued change, project loss, no crew, repair and simultaneous salvage. No automatic commitment or duplicate major. Hold G and cancel, lose focus, use T+1–3 and fight during a remote order. Verify AI, host and guest. |
| 36 | Trigger era, building finish, commander death and event warning together. Observe one readable transition with real unlocks, usable controls, audible and muted cases, preserved danger, smaller enemy notice and correct rejoin state. |
| 37 | Capture the same viewpoint in I–IV and a mixed army during training. Verify proportional wounds, same-size human sprites, real flag ownership and no fake walls or instant mass upgrades. |
| 38 | Compare measurements above. Exercise wounded rotation, isolated archers, retreat to friendly ground, Pin, Hold, renewed Charge, open flank and failed rush. No passive healing, new speed bonus, endless reinforcements or survival-based victory. |
| 39–42 | Identify two different civilizations across the river. Test each major’s tell and counter. Observe Hold flag, Charge, Pin, Follow, squad, horn and recovery feedback. Check commander identity on death and return. Record a crowded 250 vs 250 event siege with performance data and readable attacks. |
| 43 | Discover a troop, structure, creature and family. Confirm silhouettes, correct counters, bilingual reference, persistence and no mechanical advantage after rematch. No pause or hidden information leak. |
| 44 | Follow one soldier through combat, retraining, promotion and recap. Kill it and refill the slot. No inherited history or full heal. Test an opponent’s ability to identify the veteran. |
| 45 | Force all six encounter triggers in controlled tests, repeat and contest each. Confirm bounded reward, expiry, equal eligibility and no research via salvage. Run with no corresponding event and reach every normal branch. Check Blood Moon with unequal eras. |
| 46 · H2 | Read all six labels and cards by pointer and keyboard in both languages. Compare weapons, specialty, rank, E loot, possession and return against actual effects. Inspect laptop, desktop, minimum and maximum zoom. |
| 47 · H3 | At 40/100/250 test zero, one and several barracks, fractional rates, cap, empty recovery, field limits, destruction, repair, transfer, disable, repeated rebuilding, safe camp and forward arrivals, new lives and one native major. No instant grant or hidden bank. |
| 48 · H1 | Match the preview to real works. Test enemy movement, dash, allied gate, flyer, sight lines, ram, shell, gap, repair, defender response and detour. Measure stalls, route changes and invalidation. |
| 49 · H4 | Hold, tap, arrows, pointer, F, cancel, blur, resize, map, retarget, reinforce, recall and wipe three groups. Test worker and unique-unit exclusion. Short 1 preserves squads. Long 1 clears all. Check T, G and combat precedence. |
| 50 · H5–H6 | Play expansion, rush, counter, raid, late siege and crowded 250 event siege with groups. Swap language and room roles. Inspect images and measure rAF, input, simulation, navigation, packets and contact. Record A–D deaths, production/minute, emptiness, survivor counts, deployment, late opportunities, first camp damage, comebacks, duration and timeouts. Separate local and simulated checks from physical and WAN evidence. |
| X1 | Record the evidence-based decision even when no experiment runs. If tested, compare equal totals and prove each finite life and major is charged once. |

### Regression and delivery checks

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run bench
```

Use the [project setup](../README.md) for local signaling and browser prerequisites. Extend the existing tests, including `tests/play.spec.ts`, progression, territory, orders, encounters, reinforcements, combat and review cases. Keep the 60 Hz combat and 30 Hz infantry baseline in view. Compare update cost, snapshot bytes, renderer frame times and input response under the same conditions. The 60 FPS target needs measured evidence. `npm run bench` alone cannot measure rendering.

- Open two independent browser clients. Create and join by code, switch languages independently, ready up, move and fight, disconnect/rejoin during construction, finish, rematch, then return to the room. Check old-protocol rejection and Duel separately. A second tab on one machine does not establish real cross-device or WAN quality.
- Play a direct push, flank and defense with host and guest reversed. Target Windows PC with mouse and M1 Max MacBook with keyboard/trackpad and F. Compare normal network conditions and ~100 ms round trip when available. Report simulated, local and physical coverage separately. Leave unavailable tests marked unverified.
- Protect the camp rule. A ground attacker in the ring, no defending ground troops or both outer strongholds down can expose the camp. Confirm earlier damage persists, a ground wipe alone never ends play and the 20-minute camp-health comparison still works. Verify 20 s wave timers, 18 s vacancy eligibility, 30 s return, no timer reset on takeover death and waiting if nobody remains.
- Have an independent reviewer inspect the diff and separately play the built game without relying on the author’s summary. Ask what changed, how to counter it and what to do next. Resolve serious findings and replay the failing cases. Save English/Chinese screenshots of the first capture, construction preview, branching, mixed troops, era transition and crowded siege. Record a short playtest report with results, limitations, balance decisions and next tests. Do not mark planned tests as passed.

<a id="integrated-review"></a>
## Extended acceptance · E to H, then 50 and 74

Run automated rules and a real room or practice session at every checkpoint before the next group. Preserve timing and command traces. Use the same seeds and policies when changing one component. Add deliberate maneuvers when a frozen policy gets stuck. Keep both outcomes. Keep a working P0 archive. Record interventions, contact-to-death, active seconds and late opportunities. A deployed unit without contact is not evidence of survival under fire. Use [the updated design](ARMIES.md).

| ID | Required checks |
| --- | --- |
| 51, 52, 54 | Wound a flank in Follow, Hold, Charge, pinned and independent groups. Check relief, distance and anchoring, repeat Charge, 15 s losses, commander fall, horn, escort during retreat, raid return, local regroup and warning cooldown. No stat change or global retreat. |
| 55 | Reproduce expansion, defenses, losses, a retreat, actual return to combat, a raid and an assault through legal inputs. Watch for idle loops and timeouts. |
| 61, 65–68, 72 | All six paths at all sizes. Compare family, branch, mixed and universal counts versus time. Break and restore tech. Inspect new recruits and survivors for HP, experience, assignments, crew and continued identity after major death. Compare screenshots with HUD hidden, attack effects and actual counters. |
| 53, 56–58, 60 | Observe all six in contact, behind allies, during pursuit and loss. Compare time alive against A/B2 including rushes and tactical play. Test each facility, wrong type, range, 8 s, 5+1 places, attacks, stacking, contest, disable, loss, interruption, ETA and safe arrivals under fire. Record the decision for 60. |
| 59, 69–71, 45 | Simulate full calendars over multiple seeds and inspect real warnings and resolution. At all sizes, stages and paths compare weak/absent defenses, active interception and prepared posts. Record casualties, damage, destroyed and threatened sites, lost production, response time, commander participation and diverted objectives. Check outbreaks, quiet periods, late variants, catastrophe count, mute and reduced motion. Compare both banks and all six discoveries. |
| 50 | Replay H1–H6. Check 250+250 with bonus seats, three parties each, intact circuits, major warnings, events and collisions. Validate largest snapshots, malformed frames, reconnect and rematch. Record input latency, packets per second, bytes, simulation and rendering percentiles separately. |
| 74 | Independently inspect actual English and 简体中文 frames without design notes. Identify goal, controlled body, vitals, skill availability, era progress, route, orders, supply, next action, building consequences, blockage and threats. Fix and recheck. |

Capture menu, loadout, create and join, opening, capture, building comparisons, full slots, demolition and substitution, landmark choice, era, retraining, skill inspection, production and empty storage, T aiming, three squads, major arrival and critical damage, care, takeover, event warning and Blood Moon, siege and 250 crowd, notification collisions, Chronicle and recap. Include advancement under a red moon, siege orders, takeover with a wounded asset and building preview during a raid. Inspect 1152×720, 1280×800, 1440×900, 1920×1080 and an additional laptop viewport, both zoom limits. Check Chinese legibility, clipping, overlap, central space, contrast and non-hover access. Use sequences and actual images. Physical M1 Max and public WAN require separate evidence.
