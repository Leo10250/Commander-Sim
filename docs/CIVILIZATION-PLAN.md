# Civilization & Expansion · implementation contract

Planning checkpoint only. No production feature in this document is live. The direction below is the independent recommendation for an implementation request. Activating the [handoff](ASTRA-CIVILIZATION-HANDOFF.md) authorizes the bounded core and gated comparisons, never publication or all ideas in a draft.

## Read and decide

1. Current explicit user instructions govern. Verify [checkpoint and log](CIVILIZATION-IMPLEMENTATION.md). This plan owns IDs, scope, exceptions and milestone order. A trial is required to **evaluate**, never required to ship.
2. [Gameplay](CIVILIZATION.md) owns rules and experimental constants. [UI](CIVILIZATION-UI.md) owns interaction. [Technical assessment](CIVILIZATION-TECH.md) owns safety and budgets. [Tests](CIVILIZATION-TESTS.md) own validation and adoption. All gates apply. Prefer preserving the current behavior where a trial is not admitted. Resolve inconsistencies here before adding systems.
3. Read [research](CIVILIZATION-REFERENCES.md), [inventory](../BACKLOG.md), [current player rules](../MULTIPLAYER.md), [design index](../DESIGN.md), [controls](../README.md) and [existing evidence](RESULTS.md). Check Chinese equivalents for player-facing changes. English and 简体中文 describe one design. If translations differ, reconcile against the domain owner and verify both.
4. Production source and repeatable observations determine **what exists**. Previous Progression, Frontlines, Armies and their test/handoff notes explain earlier decisions. No old balance experiment, untracked concept, private discussion or other handoff expands this scope. The archived reference at 3161b4b is not the starting point. No attachment is needed.

## Disposition ledger

Numbers 75–100 extend the [bilingual backlog](../BACKLOG.md). CE identifiers preserve proposal history. Every row inherits the current → alternative → selected rules in [gameplay](CIVILIZATION.md), the corresponding panel in [UI](CIVILIZATION-UI.md), and the **exit gate** named in [tests](CIVILIZATION-TESTS.md). S/M/L estimates compare effort and risk. Net/cost describes the added state or limiting path. Dependencies include all earlier milestone exits. C = conditional, D = deferred, X = rejected for standard play. These are decisions, not completion marks.

| # / proposal | Current friction → decision, player evidence | Milestone, dependency → gate | Risk, net / cost, remaining question |
| --- | --- | --- | --- |
| 75 CE-01 | Era art misses deeds → add evolving home and retained scars, distinguish two same-era towns | M1–2, 34/40 + TECH-08 → H | M, compact marks / culled decor. Will players remember returning? |
| 76 CE-02 | Similar options → group output, roster, defense, landmarks in B. Compare actual marginal change | M1, 22/24 → H | M, reuse definitions / DOM. Do choices compete? |
| 77 CE-03 | Vanishing choices → expose physical capacity and replacement. X proposed nine home slots | M1, 76 → H | S, host validates cap / few plots. C one extra if informed players run out |
| 78 CE-04 | No wallet → keep scarce land and labor. C single automated stock if choices lack cost | M4 gate, 77/80 + TECH-10 → E | L, ledger / fixed integers. Does price add a decision? |
| 79 CE-05 | Existing drops → merge exploration. C one cache only after C wallet stalls. X repetitive chopping | M4, 78/83 → E | S, claim ID / bounded. Is F ambiguous? |
| 80 CE-06 | Real builders only → add representative households and evacuation | M1–2, TECH-02/08 → H/R | M, deadline / local animation. Are actors mistaken for targets? |
| 81 CE-07 | Isolated flags → show terrain sectors and actual rally cost | M2, 46–50/80 → R | M, derive from flag / polygons. Is losing a front recoverable? |
| 82 CE-08 | Existing alternate routes → retain ten sites, D bigger procedural map | M2, 81, later TECH-05/07 → R | L if added, index/terrain limits. Are openings repetitive? |
| 83 CE-09 | Encounters easy to miss → public rescue and lasting home trace, no duplicate payout | M2, 29/42/75 → R | M, once per source / cues. Is the trip contested? |
| 84 CE-10 | Known layout → clues within public information. D actual fog and secret RNG | M2, 83, later TECH-13 → R | S now, L filtered views. Are clues misleading? |
| 85 CE-11 | Three-party overhead → one suggested expedition, retain three | M2/M4, T + 95 → R/M | M, existing IDs / focus. Can casual players ignore it? |
| 86 CE-12 | Orders lack outcome → destination preview, retarget and return | M2/M4, 85 → M | M, serial check / routing. Do orders match expectations? |
| 87 CE-13 | Ferry value unclear → same-yard ETA and actual wave impact, retain crossings | M4, 86 + TECH-06 → M | M, pier state / path cache. Does gathering erase its advantage? |
| 88 CE-14 | Fixed size → trial mirrored 40 to 250 base growth | M3, TECH-04 → G | L, validated pool / crowd. Do armies actually meet at scale? |
| 89 CE-15 | Growth can hide losses → separate unused IDs from existing paid recovery. X1 off | M3, 23/88 → G | L, life state / occupancy. Is there a recovery cliff? |
| 90 CE-16 | Existing earned eras → keep paths, expose cause, reflect actual training | M1–3, 35/61/75 → H/G | M, existing phase / art. Can delayed players recover? |
| 91 CE-17 | Late raids can be worthless → show missed output and recovery, D convoys | M4, 81/87/89 → M | M, counters / site. Is damage economically relevant? |
| 92 CE-18 | World already threatens both → extend to crews and routes, scale by public time in G | M2–4, 59/69–71 → W | M, band and timers / bounded horde. Can depleted sides respond? |
| 93 CE-19 | Crown Keep already exists → X duplicate capital, C one ram only on stall evidence | M4 gate, 91 → W | S, one global claim / current ram. Does it force center? |
| 94 CE-20 | Crowded close view → current zoom plus live M overview. D seamless new camera | M4, 81/85 → M/U | M, derived layer / detail. Does player lose hero? |
| 95 CE-21 | Fragmented work → redesign B and local focus together | M0–1, 32/33/74 → H/U | L, bounded state / HTML. How fast from alert to action? |
| 96 CE-22 | Repetitive visits → auto-safe maintenance, visible global sweep and opt-in improvements | M1, 95 + TECH-10 → H | L, one queue / worker. Does siege still matter? |
| 97 CE-23 | AI uses preset thresholds → same rules, active opportunities and cost | all, each feature → P | M, host only / decision cadence. Avoid scripted optimal path |
| 98 CE-24 | Soldiers use a shared hero light loop → role-specific attack, legal target, rhythm and control handback | M0a, 12/41/46 + TECH-04 → P1 | L, stable body/weapon identity. Can a short takeover matter? |
| 99 CE-25 | Swing cue hides ranged attacks → correct visuals, impact, feedback and sound, including commander bow | M0a, 01/32/98 + TECH-03 → P1 | M, bounded controlled releases. Can both players read the shot? |
| 100 CE-26 | Automatic numbers miss personal growth → teach and test earned actions and one optional choice | M2b, 10/11/30/98 + TECH-10 → P2 | M, validated rank/style. Can both styles feel growth without snowballing? |

## Playable order

Treat unchanged home, loadout, lobby, audio, settings and results flows in the interface spec as a preservation and regression checklist. Implement only missing essentials for access, threatened work, rescue, growth, map and their explanations/recap in their owning milestones. Defer a new general lobby, menu reskin, full territory replay and settings suite.

**At every exit** keep movement, hero combat, takeover, formations, loadouts, variants, observation, finite reserves, accessible inputs, victory and online features in [gameplay](CIVILIZATION.md). Localize **every** new string, announcement, failure, recap and accessible name in EN and zh-CN in the same patch. Follow [the full gate protocol](CIVILIZATION-TESTS.md) including performance and AI P at each milestone. All stated numbers are reversible defaults. Commit working increments with tests and [log](CIVILIZATION-IMPLEMENTATION.md) before continuing. If acceptance fails fix and rerun or isolate that experiment and continue the remaining compatible work. Do not silently relax gates.

### M0 · A trustworthy control

Reproduce today's games. Benchmark two players charging the bridge, then duel, takeover and rematch. Inspect current panels in both languages. No new modes, balancing or visual reskin. TECH-01/03/10. Measure existing bounds first. Introduce mutation receipts when a new command needs them. Capture natural rank times and role-specific footage before changing combat. In bench/, tests/, src/game/{runner,battle,wire,validate}.ts, room, main, input and view add only missing measurement, replay, versioning and focus safety. Record edge release and browser-to-worker timestamps, one seat's true payload, allocations, outcome and decision log. Exercise Practice without changing strategy. Test stale rounds, blur, duplicate commands, full frame and reconnect. Run P/U/N against current and instrumented build. Exit on parity within budget, verified baselines and both reviewable shots and digests. Remove intrusive instrumentation from release.

### M0a · Fight as the body you inherit

After M0, before M1. CE-24/25 and CE-26 promotion feedback only. First reproduce controlled archer, bow commander and catapult. Separate the cue fix from the role mechanics change to isolate damage regressions. Cover all eligible ground attack families through shared role definitions, including heal, ram and majors. Host resolves targets and impacts. Keep Auto, defense, return clock, camp rules and AI parity. Use the [combat additions](CIVILIZATION.md), [technical contract](CIVILIZATION-TECH.md) and [UI](CIVILIZATION-UI.md). No new role selection, flight, extra life, army-growth rules or global projectile rewrite. Verify P1, P/U/N on both seats in a crowded fight. Checkpoint only when primary action, visuals and damage agree. If needed simplify the effect or retune cadence, never silently fall back to sword attacks.

### M1 · Leave home with work underway

Requires M0a. CE-01/02/03/06/16/21/22/23. TECH-02/07/08/10. M1a proves shared legality and a one-pass safe sweep first. M1b enables the automatic policy only after the same H cases pass. Begin M2 with the basic art and verified sweep if needed. Complete the opt-in upgrade and branch polish before the M3 gate. Preserve all existing costs and legal placements. No material economy. Build a unified list of eligible plots/effects from construction, map, rampart, navigation, economy and content. One input contract for office, local F, overlay and practice. Add queue, site revision, real crew and saved scars, no per-house simulation. B defaults to safe repairs, one sweep even when disabled, improvements opt-in. AI uses the same scheduling. Show first path, occupation, family, ruined and repaired variants. Compare automation off first. Test capture, unfinished build, unsafe segment, priority and stale repair receipt. Play through defense without any management then intentionally replace a tower remotely under pressure. Measure dense walls and both clients H/P/U/N. Exit when zero compulsory maintenance and no siege reset. Revert unsafe automation to a validated batch if necessary, retain manual choice and record why.

### M2 · Something worth bringing home

Requires M1. CE-01/06–12/18/23 on ten sites. TECH-06/08. Use map, basin, construction, economy, encounters, discoveries, memory, practice, squads, tactics, office, minimap and world renderer. Reuse seeded wagon guards and receipt. Derive districts, smoke, family, work activity and route status from authoritative triggers. No new currency, camera, rewards, site count or secret enemy. Enable the first contextual Defend through current T/office and advanced slots. R includes a real send, guard and recall. Leave route comparison and M to M4. AI weighs rescue and producer threat. Compare natural vs authored rescue positions and current vs evacuation-delayed staging separately. Test contested capture, worker death, observation, site recapture and reconnect. Play both banks, rescue, raid, lose every outer site and return, with and without squads. Gates R/P/U/N with zero duplicate awards and legible change on both clients. Remove a powerless timer, keep routing information. This is the first complete slice.

### M2b · Grow as a fighter

After M2, before M3. CE-26 on fixed armies. Build on the M0a rank cues. Use Basin.earn, battle, skillRules, skirmish, I/skills, livery, progress, practice and validated snapshots. Compare current cues/bonuses against one changed rank at a time. Test Riposte, Q style choice and Rally strike. Preserve all starter actions, specialties and earned devices. Provide equal rules to AI, both seats and Auto. No new currency, modal tree or permanent stat boost. Run P2, P/U/N including actual rank-ups and late fights with and without opening I. Test different thresholds separately. A failed timing trial keeps current thresholds. Revise unreadable or unfair techniques and repeat. Record adopted rules and freeze an updated fixed-army comparator before G.

### M3 · Test a finite rising army

Requires M2b and the TECH-04 audit **before** adding the preset. CE-14/15/16/18/23. Reuse model, army, doctrine, cohesion, formation, rotation, economy, practice, basin, raids, encounters, wire, validate, runner, room, lobby, supply and results. Record new source of each soldier and public threat band at warning. Add handshake and rematch settings, distinct first and paid counts, reachability, blocked admission and terminal recap. No price, extra major, reserve split or time extension. AI competes under the actual live and cumulative sizes. Compare fixed controls vs G, then vary one cadence only on evidence. Run G/W/P/U/N including 0 survivors, 300 active, storming full defensive works and interrupted major care. Require equal starting rights, zero life duplication, meaningful early casualties and repeated real advanced fights. Keep fixed standard if the growth trial fails.

### M4 · Choose a front in one gesture

Requires M2b and M3 decision. Works with fixed sizes even if G fails. CE-11/12/13/17/18/20/23. TECH-06/07. Build M overview on the existing battlefield projection, tactics, squadHud, minimap, office, ferry, navigation, calendar, skirmish, raids and economy. Host revalidates target, landing, revisions and endpoints. Estimate only when dirty. Preview actual impact and one suggested action. AI compares walking and crossing, aborts pointless raids and responds to predicted damage. Keep all existing strategic verbs and overlapping event protection. No individual selection or instant crossing outside existing boarding. Match crossingPlan producer ID, serial and prospective eligible party. Hide comparison if any differ. Preserve partial boarders and current fallback. Test T vs M, blocked pier, interrupted gate, freeze, full horde and empty yard. Gates M/W/P/U/N. If estimates routinely mislead, show a range or explicit uncertainty and retain existing T. **Only then** apply E, extra plot, Keep and clock gates independently. Record skip evidence. A conditional comparison that opens requires its own full exit and localized UI before adoption.

### M5 · Would we play again?

Requires documented choices for M0–4. All CE dispositions and TECH gates, no late feature additions. Test natural openings and repeated matches with both players swapping styles and roles. Run the full matrix and benchmark comparison, including old controls and fixed presets. Commission separate blind UX, player and technical reviews after the integrated build, resolve significant issues and independently retest. Require a playable local checkpoint, all material regressions fixed, rejected trials absent from defaults, publishing untouched. If blocked by physical access, separate that evidence gap from passing local work. Finish all bilingual documentation, history and clean tracked outputs per [handoff](ASTRA-CIVILIZATION-HANDOFF.md). Record every ID including no-ops, evidence, risks and instructions.
