# Alder Basin · Armies, siege and world events

[简体中文](RESULTS.zh-CN.md) · [Controls and joining](../README.md) · [Detailed experiment log](IMPLEMENTATION.md) · [Criteria](PROGRESSION-TESTS.md)

Branch `feature/alder-basin-armies-siege-and-world-events` · reference `3161b4b` · gameplay `d822831` · room protocol 17

## What to try

Use Node.js 22.12 or newer and open the local URL printed by Vite. For two clients, open separate browser profiles. Create a 100-a-side room, join by code, ready up and start. You can also choose practice, force the first event or play against a friend on the [preview](https://leo10250.github.io/Commander-Sim/progression-v1/).

```sh
npm ci
npm run dev
```

Try **B → Reed Ferry → Capture**, then **Ferry raid**. The party goes around the defense while you stay in the fight. In the two-Chrome production match below (seed 377), 15 soldiers secured the ferry and 12 crossed to destroy the yard. Enemy wave capacity fell from 15 to 10. Both players fielded majors and met a natural Blood Moon. Red won in 294.87 s. A second match with the languages reversed (127) ended in 331.27 s. Both reached IV but neither finished a native deployment. Reaching the era alone cannot guarantee a late fight.

<a id="screens"></a>

[![芦苇渡口 · Reed Ferry](playtest/ferry-raid-zh-CN.png)](playtest/ferry-raid-zh-CN.png)

[![Blood Moon · 血月](playtest/active-blood-en-US.png)](playtest/active-blood-en-US.png)

## Decisions and evidence

- Across the original 15 scripted matches at 40, 100 and 250 per side, 0 / 1 / 2+ late exchanges occurred for 4 / 21 / 5 sides in A, 3 / 16 / 11 with capped production B2 and 3 / 13 / 14 on the current code (seed 127). The last sample had 24 native deployments, 20 sides with at least 90 seconds left and one timeout. In the 12 tactical reruns at the same seed all 24 sides had repeat fights and at least 90 seconds left after deployment. The larger I2 comparison sampled 120 fixed games (52 / 108 / 80 sides) and 96 tactical ones (0 / 34 / 158). These scripts measure opportunities and are sensitive to orders. They are poor predictors of human win rates. Keep the 20-minute limit, X1 off and one major slot.
- In the controlled six-path roster comparison at 100, 90 seconds into IV, the earlier B2 armies had 22 / 22 / 15 / 20 / 24 / 24 ordinary family or branch units (Modern, Alien, Magic, Mythic, Horde, Monster). After modernization, five seconds after losing a major, all six had 84 equipped troops in 99, including 62 branch troops. Live results depend on training uptime. In G4, 143 of 144 majors dealt damage, 21 died within ten seconds of contact, down from 60. Short controlled trials include survivors at cutoff.
- In 2,048 simulated 15-minute calendars, each drew four large events. 1,432 drew one catastrophe. None drew two. At 40 / 100 / 250, Blood Moon starts with 48 / 100 / 200 zombies plus four callers. In staged defense trials, mean losses per side fell from 3.3 / 7.3 / 21.5 when ignored to 0.3 / 2.0 / 4.3 on interception. Measured producer downtime fell from 8.7 / 20.9 / 53.7 seconds to zero. This comparison uses six side observations per policy and size.
- Independent rules review caught possession during boarding, stale raid destinations, repair and salvage eligibility, and information leaking between previews. These were fixed and exercised again. Two reviewers played four English and Chinese practice games without a briefing. Their findings informed the home alert, defense action, worker destination, short confirmations and clearer separation of army, world and personal progress. Rechecks included 40 corner views across five viewport sizes, both zoom limits and both languages. The controlled body cleared the tested HUD elements in all 40.

<a id="performance"></a>
## Verification and limits

| Per side | Reference p95 simulation + encoding | Current p95 | Largest packet before → after |
| ---: | ---: | ---: | ---: |
| 40 | 0.777 ms | 0.875 ms | 9,404 → 14,911 B |
| 100 | 1.075 ms | 1.916 ms | 11,360 → 22,882 B |
| 250 | 2.441 ms | 6.360 ms | 17,631 → 31,588 B |

Two separate Chrome processes, Windows PC, RTX 4070 SUPER, 1280×800, two passes. At 250 per side, median / p95 frame intervals were 6.9 / 7.1 ms before and 6.9 / 7.0 ms now. Guest Pin input to next visible frame p95 was 53.0 → 44.6 ms (100 per side 48.4 → 43.9 ms). Same-machine comparisons include scheduling variation. CPU and bandwidth costs rose. Physical M1 Max, trackpad feel and real cross-network latency remain unverified. Direct connections can fail on restricted networks.

Build and 290 tests passed. Earlier milestones had targeted two-client checks, reconnects, rematches and full games. At handoff the extra clean rerun was stopped after 19 of 56 tests passed, including 500 troops with six squads, walls and Blood Moon. No failure was observed in that portion. Reproduce with `npm test`, `npm run build`, `npm run test:e2e`, `npm run bench` and `npm run pace -- 100 127`. The [log](IMPLEMENTATION.md) distinguishes staged scenes from ordinary play.

## Feature ledger

| ID | Result |
| --- | --- |
| 32 | Combat HUD, supply and single-action prompts |
| 33 | Skippable, remembered lessons |
| 34 | Live B desk, costs, unlocks, site limits, replace and demolish |
| 35 | II family, III branch, IV secondary in combat. F or B, no forced path |
| 36 | Separate era, world and threat announcements |
| 37 | Settlements, buildings and equipment evolve in place |
| 38 | Wounded rotations and paid deployments. Repeat fights depend on orders |
| 39 | Territory adopts family and branch motifs |
| 40 | Order responses, horn and contested recovery |
| 41 | Same-size commander, readable gear and takeover |
| 42 | Six major tells, counters and visible attacks |
| 43 | Bilingual Chronicle of visible encounters, no power bonus |
| 44 | Individual service at 4 and 10 merit and survivor recap |
| 45 | Five alternate finds plus a Blood Moon ward choice via V |
| 46 | I shows live effects and blocked skills |
| 47 | Capped reserve store, continuous training, delayed waves |
| 48 | Walls, gates, breaches, repairs and alternate routes |
| 49 | Three squads, quick site actions, ferry raids and hold 1 recall |
| 50 | Paired room, pacing and performance checks with limits below |
| 51 | Local positioning and relief |
| 52 | Binding orders during retreats, no Follow speed boost |
| 53 | Major-specific positioning and escape |
| 54 | Casualty and defense alerts |
| 55 | Practice AI withdraws, heals and returns |
| 56 | Facility care and mechanical repairs |
| 57 | Forward staging and fallback routes |
| 58 | Recovery status and major indicators |
| 59 | Events threaten troops and production |
| 60 | Conditional replacement off. Preserve one major slot |
| 61 | Ordinary units retain branch identity after major loss |
| 62 | Deferred · AI personalities |
| 63 | Deferred · dedicated hospitals |
| 64 | Deferred · expanded history beyond current recap |
| 65 | Six formations with different role shares |
| 66 | Gradual training with continuity of service |
| 67 | Distinct regular-unit silhouettes |
| 68 | Branch-specific behavior |
| 69 | Seeded world calendar with quiet windows |
| 70 | Lighting, field changes, audio and reduced motion |
| 71 | Scaled waves, variants and separate Blood Moon callers |
| 72 | Expanded six-branch roster |
| 73 | Deferred · full hybrid rosters |
| 74 | Independent English and Chinese playthroughs, revised HUD, desk and edge checks |
