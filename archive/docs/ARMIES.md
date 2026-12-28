# Armies, recovery and a changing world

> **Archived v1 specification.** Priorities, controls and comparison arms below reflect their original milestone. [Current guide](../README.md) uses O for Auto, F to interact, B for construction and T for up to three squads. Barracks train over time. X1 and 60 stay off. See [next scope](CIVILIZATION-PLAN.md).

[简体中文](ARMIES.zh-CN.md) · [32–45](PROGRESSION.md) · [46–50](FRONTLINES.md) · [Acceptance](PROGRESSION-TESTS.md) · [Log](IMPLEMENTATION.md)

**Approved v1 design, 27 December 2026.** Apply this addendum first, then Frontlines, then Progression. Keep the single 1v1 / practice battlefield. The point of gaining ground is to fight from it. Lead a real retreat, patch up at a forward workshop, fend off a raid and take a different route into the next fight. Combat stays live during decisions. All controls work with keyboard and trackpad. Preserve F, equal human footprints, possession and 30 s return, independent choices and permanent individual deaths. The only winning objective is camp destruction with the existing comparison at 20 minutes.

## Evidence and dependencies

The original demo remains at `3161b4b`. P0 control A (`d5edcd4`, 15 matches, seed 127, sizes 40/100/250) had **4/21/5** sides with zero/one/two or more qualifying exchanges. 16 of the 21 lost their native major by the end of that engagement. Of 25 native majors that made contact, 20 subsequently died, six within five seconds. In the separate tactical set all 24 sides had repeats, yet nine native majors perished within ten seconds of contact. For B2 (`9f8dd95`) the counts became 3/16/11. Nine of 25 contacting natives died within ten seconds. Measure deployment, actual participation and survival separately. The two policy sets cannot estimate human enjoyment.

In an uncontested B2 test with the same starting size of 100, explicit choices and 90 s of training after the branch landmark, Modern fielded eight riflemen, nine knights, five artillery and a tank. Magic fielded eight mages, seven healers and one wizard. Reusing mage as a final role made the branch hard to see. The pre-extension calendar stops after two events and the old Charge reorganization sends troops toward home. Keep these behaviors only in historical comparisons.

## 51, 52, 54 and 55 · An army under orders

1. Explicit command precedes mission, then formation, local survival and target choice. Use shared neighborhood queries, short-lived assignments, cooldowns and actual collisions. No unit teleports, takes another's HP, receives free invulnerability or gains movement speed or damage by standing near a leader.
2. At roughly 75% HP and up, fit infantry relieve openings. At 50–75%, stay connected. Below half, seek cover behind a healthy neighbor. Below a quarter, favor the safer edge of the same group. Remain able to defend and strike. Consider flanks, local odds, casualties, friendly ground, commander and horn through positioning and cohesion. No morale meter.
3. **1** escorts and protects even in a last stand. Disabled or advancing commanders retain their escorts. **2** anchors interception and recovery inside the defended area. **3** permits a brief local reorganization after heavy losses. Repeat 3 to press on immediately. **4** keeps firing positions. Short 1 releases Pin and leaves T squads intact. Hold 1 to recall all. A capture party can gather near the objective, guards stay committed, siege escorts screen equipment, raiders may return when finished or overwhelmed, returning parties prioritize the commander.
4. Track real deaths in a rolling 15 s window against initial strength. Rate-limit the count and a useful action, such as pressing 1. Prioritize critical asset HP, attacked production or medical sites, event danger and interrupted repairs over optional hints. Reuse command cues from 40.
5. The practice commander expands, trains and builds through normal inputs. Evaluate recent losses, friendly and hostile strength, health, supply, defensible ground, infrastructure and event warnings. Withdraw with an escort to nearby safe ground, recover, then actually re-engage. Bound waits, use hysteresis and vary raids, local defense, pushes and final sieges. Record resulting contacts. No privileged economy or scripted victory.

## 61 and 65–68, 72 · Military identity

Target roughly 0/35/65/85% specialized ordinary troops in I/II/III/IV. The operational chain caps each stage. II requires the explicitly built family, III the branch, IV a working final landmark. The secondary remains optional. Report ordinary living roster, equipped count, branch portion and the separate native or captured major. Show actual progress on change and offer detail on demand. Use a rolling, capacity-scaled training budget and pick by role deficits. Graduates keep wounds proportionally, life history, experience and assignment. Skip active attacks, workers, pinned or detached responsibilities, recovery, reserved crews and special assets. Recruits enter the same pipeline. Broken tech suspends dependent training. No downgrade of survivors. A lost major leaves a recognizable army.

| Path | Ordinary formation and signature | Counter |
| --- | --- | --- |
| Modern | Armored line, firearms, heavy fire support, mobile raiders, medics and guns | Close the gap, flank the guns |
| Alien | Energy line, precision beams, protection and repair drones, hover raiders and plasma | Concentrate ranged fire |
| Magic | Spellblades, casters, guardians, short flanks, healing and siege spells | Interrupt casts, pressure the rear |
| Mythic | Drake guards, burning arrows, winged raiders, priests and fire siege | Spread out and shoot flyers |
| Horde | Orc line, hunters, berserkers, wolf flankers, shamans and demolition | Form a screen and cover it with volleys |
| Monster | Mutants, spitters, giants, ravagers, regeneration support and crushing siege | Kite the slow front |

Share role targeting and animation primitives across variants. Different weapons, stances, timing, priorities, projectiles, effects, attack sounds and silhouettes must convey the differences with the HUD hidden. Tie 39 and 41 to the same family and branch. Keep allegiance shapes, fixed combat geometry and consistent human size. Tie 44 and Chronicle 43 to actual careers and encountered kinds.

### Reading the roster

Press **Z** for reserves, wave destinations and the formation serving now. Click either team's reserves for its breakdown. The short equipment count also appears for 12 seconds after a completed landmark or advance. The denominator counts living ordinary soldiers, including the player during takeover. A captured asset and the army's major are outside this calculation. The branch count is a **subset** of the equipped count. Pin, squads, workers and other current duties can delay the target. Release Pin or recall a party when you want its members to retrain.

| 100 ordinary soldiers available to train | Family only | Branch | Universal |
| --- | ---: | ---: | ---: |
| Tribal | 0 | 0 | 100 |
| Family online in II | 35 | 0 | 65 |
| Branch online in III | 23 | 42 | 35 |
| Same chain in IV | 22 | 63 | 15 |

On each half-second cycle up to 1, 2 or 4 eligible soldiers at 40, 100 or 250 change equipment. Training prefers their existing combat role and respects wound fraction. An archery range shifts about seven percentage points of training to ranged roles, including the branch's own gunners, lasers or storm callers. A broken branch stops new branch graduates. Those already trained keep their equipment. Conventional field healers handle recent ordinary wounds. Drones can also treat ordinary machines. A major needs the facilities described below.

Individual service numbers survive retraining and possession. Death retires the number. At 4 and 10 merit a soldier wears one and two gold chevrons. Merit comes from actual kills, construction, aid, rescuing infected troops, commander kills and a last defense under 12% army strength. The recap names an outstanding survivor if someone earned merit. Ranks have no combat modifier.

## 53 and 56–58 · Surviving the first engagement

Majors retain the personal tell, impact and punishable recovery in 42. Avoid exposure below ~60% HP, fight from protection below ~40%, seek nearby cover below ~20%. Follow and Hold still bind. Tanks face fire while reversing. Dragons dive, circle and avoid wounded repeat dives. UFOs move after beams and avoid bow concentrations. Wizards stay behind a screen and use barriers. Trolls knock pursuers back. Titans make room with a defensive slam and disengage slowly. Pursuit, arrows, interrupts, vulnerable support and salvage remain real counters.

**Care starts at a physical facility.** Initial design uses eight seconds since last damage, five ordinary places at 2% max HP/s and one major place at 1.5%/s per working facility. Require proximity, ownership and safety. Stop on attack or damage, moving away, a contest, disable, loss or destruction. A recovering soldier cannot continuously attack, stack facilities or double as crew. Field healing keeps a separate combat role. No resurrection. Barracks serve basic troops, training grounds advanced ground troops, foundry and factory machinery, observatory alien machines, sanctuary and mage tower casters, roost dragons, lodge and war camp orcs, lair monsters. Show occupancy near the site, plus major identity, HP, behavior, facility and estimated time or interruption. Avoid per-patient panels.

A safe forward settlement may stage reinforcements, recovery and commander returns. Check moving danger and solid buildings at departure. A contested or unsafe site cannot provide protected staging. Keep home fallback and safe wave rules. Distance and access create logistical cost.

### How to withdraw and recover

1. Face back toward an owned, safe village or forward outpost and press **1**. Use a working building appropriate to the troop. Landmarks can serve the local formation. Press **G** at the flag of a different secure village or outpost to change the rally.
2. Stop next to it and press **2**. The dotted mint circle shows the radius of 146 world units. Five eligible ordinary troops and one compatible major can recover at once. A ready crew, construction worker or infected soldier must resolve that duty or danger first. The last hit delays treatment by eight seconds. An attack delays it by three. Patients cannot attack, retrain or work.
3. Read the major's HP, current action and time to full at upper left. Press **Z** to find its nearest working service and occupancy. Press **3** to break off and fight. A hit, losing the facility, damage to it or a contest can also end treatment. Warlord horn restores active ordinary soldiers only. Kills are permanent.
4. A returning commander seeks the nearest safe owned village or outpost. A wave may deploy up to half its wave limit at the rally. An enemy battery covering the exact arrival point, an incoming harmful attack, bodies, water or masonry can close a forward approach. Supplies still travel from home when forward staging is unsafe.

| Warning | Response and counter |
| --- | --- |
| Tank treads | Sidestep the fixed lane and nose. Brace pikes and hit the rear when it reverses. |
| Beam with chevrons | Leave the marked lane. Cover the strafe with ranged troops. |
| Spell rune | Bash the caster or leave the circle. A successful cast shields its position. |
| Dragon wings | Leave the fire circle. The small ring marks the landing. Concentrated troops can force a shorter swoop. Walls invite a full dive. Shoot or strike during the landing. |
| Four or eight notches | Leave the troll or titan's circle. Respect the knockback, then rush back in as the attacker recovers. |

The amber bar below a major marks a brief opening. A tank can be stopped by masonry, water or braced pikes. Once underway, a ram resists an interrupt. Other major windups can be interrupted. A new Follow respects the commander’s current movement, even in the siege ring.

**60 remains conditional.** Keep a single native deployment, shared major slot, real crew, support chain and salvage. Reconsider only if premature losses persist across multiple sizes, seeds and policies after survival and recovery. Compare one extra new life with a 120–180 s preparation and a working final landmark separately before any adoption. Short lifetimes in an unsupported rush alone are insufficient. Keep X1 off. No artificial camp HP increases.

## 59 and 69–71 · A shared living world

One authoritative seeded calendar across both sides. Aim for minor opportunities at 60–120 s intervals and major warnings every 150–240 s, with quiet time, no overlapping disasters, roughly 3–5 substantial events by minute 15, and at most one catastrophe. Earlier threats can recur with later variants. Avoid canceling the next major for a minor encounter. Both sides get the same lead time, stage and pressure budget based on starting size and shared elapsed progress. Apply identical local targeting rules and let actual defenses, casualties and geography change outcomes. No secret handicap.

- Blood Moon darkens gradually, with a red moon, warm village lights, sound and mapped outbreaks on both banks. Recent deaths can attract outbreaks. Bound infection and multiplication separately from human recruitment. Advanced waves introduce tougher threats.
- War drums, banners and chiefs lead orcs against supply and recovery. Dragon shadows and roars cross the field with visible fire zones. Alien ships arrive from the edges with landing and beam warnings on both sides.
- Frozen crossings, storms and eruptions must show playable changes where they happen. Keep warnings, team and controlled fighter above lighting. Respect mute and reduced motion.
- Announce danger, location and a response. Retain options to ignore, defend, counterraid or pursue an encounter. Six real triggers from 45 give a bounded, optional match opportunity. Keep salvage, stolen technology, Chronicle knowledge and native development distinct. No double claims or required random research.

## Milestones and acceptance

Validate each group with real browser play before proceeding. Retain matched checkpoints and results. Historical and tactical policies stay separate. Use 0–2 min for exploration, 2–4 for contact, 4–6 for specialization, 6–8 for a late fight, 8–10 for fallback or events, 10–12 for renewed assault, 12–15 for a decision and up to 20 for close games as hypotheses only. Measure active contact and agency alongside repetitions. Early victories remain possible.

| Checkpoint | Scope |
| --- | --- |
| A, B | Verified P0, combat cards and continuous production. Preserve historical results. |
| C, D | Finish 48 and 49 individually, including real breaches, repairs, three parties and long recall. |
| E | 51, 52, 54, 55 and the command response in 40. |
| F | 61, 65–68, 72 with 39, 41 and continuity for 44. |
| G | 53, 56–58 and 42. Assess 60 separately. |
| H | 59, 69–71. Connect encounters to 45. |
| P1/P2 closeout | Verify 39–42 together, then 43–45 with persistence, recap and rematch tests. |
| 50 and 74 | Integrated balance, network, timing and gameplay tests. Independent code and gameplay assessments, then a dedicated fresh-player UI pass and revised captures. |

**74.** Preserve the center for attacks and the controlled fighter. Next prioritize resources and abilities, danger to the army, objective and era, contextual building or squad choices, optional teaching, decoration. Consolidate competing alerts and quiet tutorials in combat. Keep actions accessible without hovering or pausing. Inspect both languages from menu to recap and both zoom extremes. See the [full scenario matrix](PROGRESSION-TESTS.md#integrated-review).

**Later.** 62 commander personalities, 63 separate hospitals, 64 expanded battle history, 73 hybrid army variants. Keep the already-approved standout veteran, encounter journal and limited discoveries in v1.

## 74 revision · First-time building and controls

The latest player feedback overrides earlier keys in 32–36 and 46–50. Keep one interaction key, **F**. Tap at a valid site or hold anywhere for landmark choices. Use **O** or the visible auto button to toggle automatic attacks. F must never toggle attacks. No remap of core combat or T.
- Collapse the automatic plot table into spatial icons and one selected effect. Keep a compact slot count and reason. Show the consequence before committing and a result when it happens.
- Offer an optional, non-pausing **B** building guide. Show live state, location, timing, upgrade chain and unlock reason. Give a direct way to find the relevant physical plot. Keep G-era physical and remote rules, slot limits and worker validation. Keep troop orders and movement usable.
- Explicitly distinguish your era from the shared world clock. Preserve real unlocks and give both transitions a visible and audible cue even on the same tick. Keep normal HUD text short. Check the interaction again after Chronicle and discovery integration under 74.

## Latest playtest amendment · 32–36, 49, 69–71, 74

- Replace the optional guide with a live, non-pausing **B** construction center. Choose a settlement from anywhere. See used slots, available and locked buildings, genuine upgrades, next era, cost, time and one concrete effect. Dispatch the real crew without walking to the plot. Keep **F** for immediate interaction or hold for civilization, **O** and the on-screen switch for auto. Rebuild the battle HUD as a whole. Limit secondary text to the active selection. Put optional squad actions on the map and threatened sites.
- The old ferry required a separate detachment, the commander at a pier and 14 seconds, despite a walkable bridge. Make the alternate route useful from the map. Display eligible travelers, destination, boarding and arrival. Compare against marching, with no speed buff, free soldiers or automatic capture. Contesting the ferry can interrupt it.
- Distinguish personal era, world stage and event with visible field changes, bounded announcements and sound, including simultaneous transitions. Blood Moon should visibly alter the entire battlefield and threaten both front and rear. Test 100 visible zombies in 100-per-side and 200 in 250, multiple warning markers and separately interruptible leaders. Measure losses for ignoring, intercepting and fortifying. Check every other event's priority and counterplay as part of 74.
