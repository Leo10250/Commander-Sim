# Commander Sim feature backlog

[简体中文](BACKLOG.zh-CN.md) · [Play](README.md) · [Design](DESIGN.md) · [Results by ID](docs/RESULTS.md)

## Civilization & Expansion · 75–100 proposed

[Decision ledger and dependencies](docs/CIVILIZATION-PLAN.md) · [Gameplay](docs/CIVILIZATION.md) · [UI](docs/CIVILIZATION-UI.md) · [TECH-01–13](docs/CIVILIZATION-TECH.md) · [Gates](docs/CIVILIZATION-TESTS.md). M is a planned milestone, ? requires evidence, D defers the larger proposal. No CE change is live. Keep v1 01–74 history below. X1 and 60 stay off. Engineering IDs are separate. Ship no paid economy or longer match by assumption.

| ID | Proposal | Stage | Related | Disposition |
| --- | --- | --- | --- | --- |
| 75 | CE-01 | M1–2 | 34/40 | Add evolving home and scars |
| 76 | CE-02 | M1 | 22/24 | Group structures by real output |
| 77 | CE-03 | M1 | 76 | Keep capacity, expose plots. Extra land conditional |
| 78 | CE-04 | M4? | 77/80 | Land first. One wallet only on evidence |
| 79 | CE-05 | M4? | 78/83 | Optional single cache, no harvesting loop |
| 80 | CE-06 | M1–2 | 75 | Local households and shared site activity |
| 81 | CE-07 | M2 | 04/80 | Show sector and staging effect |
| 82 | CE-08 | D | 81 | Keep ten sites, defer larger procedural map |
| 83 | CE-09 | M2 | 25/29/75 | Rescue with visible return |
| 84 | CE-10 | D | 83 | Public clues now, true fog deferred |
| 85 | CE-11 | M2–4 | 03/95 | One obvious mission, retain three parties |
| 86 | CE-12 | M2–4 | 85 | Show outcomes and retarget |
| 87 | CE-13 | M4 | 04/86 | Ferry and same-target route comparison |
| 88 | CE-14 | M3 | 89 | Trial independent growth from forty |
| 89 | CE-15 | M3 | 23 | Separate first entry from paid replacement |
| 90 | CE-16 | M1–3 | 05/06/35 | Preserve earned paths, show training |
| 91 | CE-17 | M4 | 81/87/89 | Actual production raids, no convoys |
| 92 | CE-18 | M2–4 | 59/69–71 | Events interrupt real work and routes |
| 93 | CE-19 | M4? | 91 | Keep only, no new capital. Conditional ram |
| 94 | CE-20 | M4 | 81/85 | Live map plus existing zoom |
| 95 | CE-21 | M0–1 | 32/33/74 | Unify global works and local actions |
| 96 | CE-22 | M1 | 95 | Safe repairs and opt-in upgrades |
| 97 | CE-23 | M0–5 | 55 | Practice parity every step |
| 98 | CE-24 | M0a | 12/41/46 | Ground takeover uses the actual soldier's attack, target and reload. |
| 99 | CE-25 | M0a | 01/32/98 | Make controlled shots, landing zones, impact and sound readable on both seats. |
| 100 | CE-26 | M2b | 10/11/30/98 | Earn visible personal techniques. Compare timing independently of army expansion. |

**Later opportunities.** Keep 62–64 and 73 deferred. City plans, player roads, trade, storage, housing, livestock, hospitals, occupations, persistent ruins, management profiles, ports and naval transport need a second investment decision worth managing. Revisit maps, biomes, caves, portals, lost technologies, hidden or recruitable civilizations, seasonal ecology, corruption, multi-stage bosses, more siege, moats, traps, hybrid creatures and vehicles, captains, veteran histories, role controls and thousand-unit trials separately. Keep campaign 13, undead 16, Last Army Standing 17, Conquest 18, Siege 19, Co-op Survival 20, zombie multiplayer 21, alliances, 3–8 seat free-for-all and sandbox outside standard play.

**Declined.** Repeated harvesting, individual labor assignments, mandatory food upkeep, deep prerequisites, tiny percentage ladders, real-time construction, training collection, permanent competitive power, forced commuting, multi-army chores, unstoppable collapse, compulsory flag chains and a second capital.

## Progression and Discovery v1 · implemented scope and exceptions

| ID | Stage | Outcome |
| --- | --- | --- |
| 51, 52, 54, 55 | E | Local rotations, binding orders, casualty feedback and real AI counterattacks. |
| 61, 65, 66, 67, 68, 72 | F | Six recognizable armies, gradual role transitions, behavior, equipment and composition feedback. |
| 53, 56, 57, 58 | G | Six major survival patterns, facility care, forward staging and status. |
| 59, 69, 70, 71 | H | Recurring shared events, atmosphere, later variants and consequences. |
| 74 | Integrated | Independent first-time-player inspection after 50, fixes and retests. |
| 60 | Off | Revisit if the first major routinely dies before it can fight despite staging and care. |
| 62, 63, 64, 73 | Deferred | AI personalities, hospitals, extended history and hybrid armies. |

Entries 32–59, 61, 65–72 and 74 have implementation and test records. The table tracks the original priorities. Review [the measurements and remaining tests](docs/RESULTS.md) and [the log](docs/IMPLEMENTATION.md) alongside the [design](docs/PROGRESSION.md) and [test plan](docs/PROGRESSION-TESTS.md).

| ID | Priority | Related work | Player outcome to verify |
| --- | --- | --- | --- |
| [32](docs/PROGRESSION.md#b32) | P0 | 05, 09, 23, 30, 31 | Read the goal, era, unlocks, army, fighter, world and immediate action at a glance. |
| [33](docs/PROGRESSION.md#b33) | P0 | 01–04, 14, 22 | Learn by playing with optional, remembered, order-independent objectives. |
| [34](docs/PROGRESSION.md#b34) | P0 | 08, 22–26, 29 | Compare plots and actual costs, preview consequences and see results, including lost production. |
| [35](docs/PROGRESSION.md#b35) | P0 | 05, 06, 28, 29 | Choose family at II, final branch at III, one outside technique at IV. Support physical and remote orders. |
| [36](docs/PROGRESSION.md#b36) | P0 | 05, 14, 31 | Recognize a transition, new training and enemy milestones even during overlapping events. |
| [37](docs/PROGRESSION.md#b37) | P0 | 04, 07, 24 | See structures, settlements and equipment evolve with mixed generations and equal human scale. |
| [38](docs/PROGRESSION.md#b38) | P0 | 02, 05, 23, 26 | Rotate wounded troops, prepare a major and test for two meaningful late engagements. |
| [39](docs/PROGRESSION.md#b39) | P1 | 04, 06, 28 | Identify each civilization by its territory while preserving routes and hazards. |
| [40](docs/PROGRESSION.md#b40) | P1 | 02, 03, 11, 29 | Give orders, sound the horn and see soldiers respond. Follow a captured asset through recovery. |
| [41](docs/PROGRESSION.md#b41) | P1 | 10, 12, 30 | Recognize commander, gear, family and takeover without enlarging the hero. |
| [42](docs/PROGRESSION.md#b42) | P1 | 01, 07, 09, 27 | Distinguish all six majors, allies, enemy attacks and counters in crowds. |
| [43](docs/PROGRESSION.md#b43) | P2 | 06, 07, 25, 27 | Keep a bilingual Chronicle of discoveries across matches with no competitive power. |
| [44](docs/PROGRESSION.md#b44) | P2 | 07, 12, 30 | Track individual feats, visible veteran status, promotion and recap through real training. |
| [45](docs/PROGRESSION.md#b45) | P2 | 14, 15, 25, 27, 29, 31 | Test six optional encounter discoveries alongside theft. Guarantee ordinary paths. |
| [46](docs/FRONTLINES.md#b46) | Phase 1 | 32, 41 | Read current skill names, actual effects, cooldown and blocked reasons with keyboard or pointer. |
| [47](docs/FRONTLINES.md#b47) | Phase 2 | 23, 34, 38 | Recruit into capped storage, preserve losses and protect supply buildings. |
| [48](docs/FRONTLINES.md#b48) | Phase 3 | 24, 34, 39, 42 | Build a defensive line in one order, flank it, break through and repair. |
| [49](docs/FRONTLINES.md#b49) | Phase 4 | 03, 40 | Aim T independently of combat, send, retask, reinforce and recall three groups. |
| [50](docs/FRONTLINES.md#b50) | Phase 5 | 32–49 | Verify two-client battles, usability, four matched balance passes and performance. |
| [X1](docs/PROGRESSION.md#x1) | Off | 23, 38 | A split of the old lifetime reserve was conditional. Continuous capped recruitment superseded the lifetime budget. |

## Existing scope of the main multiplayer mode

[Battle for Alder Basin](MULTIPLAYER.md) covers the original **24 main features** and **7 separate experiences**. These entries include proposals and older trials. See the [current rules](README.md) and [release review](docs/RESULTS.md) for what is playable.

| ID | Feature | What the player can do |
| --- | --- | --- |
| 01 | Archers and volleys | Interrupt the caller, dodge a marked volley or attack the undefended rear. Test 80 warriors and 20 archers first. |
| 02 | Group orders | Use Follow, Hold, Charge and Pin support. Give the same order to archers, artillery and beam craft. |
| 03 | Flanking and detachments | Use the map, B or an alert for ordinary missions. Keep T for detailed assignments to up to three squads. |
| 04 | Nonlinear territory | Contest two villages, Crown Keep or Reed Ferry. A ferry raid gathers real soldiers, crosses in four seconds and tries to break production. |
| 05 | Independent eras | Advance over time and earn a lead by taking or defending settlements, finishing key buildings, defeating commanders or bosses, destroying enemy production or surviving a Blood Moon. Limit repeat rewards. Track the time from unlock to deployment. |
| 06 | Civilization tree | Start in the Tribal era and reach Settlement. Choose Industry for Modern or Alien, Arcane for Magic or Mythic, or Savage for Horde or Monster. |
| 07 | Mixed forces | Mix infantry, cavalry, ranged troops, builders, siege crews, beasts, tanks, dragons and UFOs. Each has a role and a counter. |
| 08 | Builders and breaches | Protect workers, ram gates, breach walls or flank siege crews. Keep an alternative route open. |
| 09 | Large battles and online access | Preserve private PC and Mac play, bilingual controls and trackpad support. Test 250 per side before a 1,000-per-side stress run. |
| 10 | Commander builds | Both players can mix weapons, armor and skills across Berserker, Warlord, Guardian, Assassin and Ranger regardless of civilization. |
| 11 | Frontline rewards | Charge the horn by fighting, parrying or protecting soldiers. Preserve infantry movement speed. |
| 12 | Soldier stories | Inherit a soldier’s gear during the 30-second return. Honor merit and an outstanding survivor in the recap. |
| 14 | Random world events | Draw encounters from the current world stage. Show both players the same warning, affected routes and countdown. |
| 15 | Blood Moon | Protect bitten troops on either side. Turned soldiers spread the outbreak until dawn. |
| 22 | Construction without menus | Compare physical foundations and tap F to build while fighting. Keep economic and landmark sites separate. |
| 23 | Recruitment and production | Distinguish limited reserves, active slots, wave throughput and forward deployment. Make raids affect the next wave. |
| 24 | Fortification | Defend sites with towers, gates and walls. Upgrade the home bastion to a fort and castle. |
| 25 | Optional objectives inside a match | Secure a mine, improve a weapon, rescue cavalry or earn a temporary shrine power. Defeat a neutral boss to earn civilization progress. |
| 26 | Three strongholds | Defend the camp, muster yard and bastion. Disabling both outer sites exposes the camp. The camp remains decisive. |
| 27 | Independent factions | Orcs hunt production workers and buildings. Packs pick off stragglers, dragons attack crowds and UFOs disable machines. |
| 28 | Primary and secondary paths | In battle choose one family, one final branch and optionally one early technique from another family. Skipping a step never triggers an automatic route. See 35. |
| 29 | Stolen technology | Protect workers repairing a tank or recovering a dragon egg, UFO weapon, wizard’s relic or ancient device. Recruit surviving orcs. Opponents can interrupt recovery. Test one captured asset at a time. A stolen tank or dragon also fills the major unit slot. Each prize gives one use or one unit, never production rights. |
| 30 | Commander growth | Combat, parries and bosses improve personal offense, defense and mastery independently from the civilization. Reset on rematch. |
| 31 | Shared world progression | Time and global conditions move the world through four stages, from wolf packs and merchants to invasions and world bosses. Neither player’s era sets the world stage. |

Deferred additions include moats, advanced traps, freehand walls, box selection, per-class counts, formation editing, independent officers, synchronized attacks and tactical scripts.

## Separate experiences

| ID | Project | What belongs here |
| --- | --- | --- |
| 13 | Story campaign | A world map, nations, recurring captains, permanent unlocks and story missions. Try a tribal conflict, woodland ambush, armored kingdom, mounted rival and fortress siege. |
| 16 | Play as the undead | Grow a horde through infection and conquer AI human towns with different defenses. |
| 17 | Last Army Standing | Limited starting armies, no reinforcements and elimination as the objective. |
| 18 | Conquest | Compare control scoring, a two-flag siege requirement or victory by destroying any two of three strongholds. |
| 19 | Siege | Asymmetric attack and defense with role reversal in the next round. |
| 20 | Co-op Survival | Multiple commanders defend a shared camp against escalating waves. |
| 21 | Zombie multiplayer | Cooperative outbreak survival or a player-controlled horde against another commander. |

The original local Alder Basin study supplied route ideas. See [territory and site decisions](docs/CIVILIZATION.md). Its mandatory two-flag rule belongs to Conquest. The standard match keeps direct assaults possible.

## Rules to protect in the current demo

- In Camp Assault, the camp decides the match. A wiped-out army exposes its camp. A commander without a surviving soldier waits out the original 30-second timer or takes over the next available reinforcement.
- Both sides start with equal armies and finite reserves. Follow never accelerates troops. Hold Shift to walk with them. Keep flanking possible when the opponent leaves a route open.
- Preserve equal character scale, clear attack warnings, independent auto-attack, keyboard and trackpad controls, private room codes and English and Simplified Chinese text.

## First demo debrief

Build [83c09f9](https://github.com/Leo10250/Commander-Sim/commit/83c09f9) is the stopping point for this playtest. These answers separate design decisions from observed results.

| Question | Answer so far |
| --- | --- |
| Can two players use a PC and a MacBook? | The demo uses a browser room code, with the host simulating the battle. Two browser sessions worked on one PC. The actual M1 Max, two separate networks and long matches still need a paired playtest. |
| How does the commander feel distinct? | Keep the same size as infantry and use a gold marker. Give the commander free movement, stamina, dodge, parry, interrupts and heavier attacks. Optional auto-attack handles basic swings. We still need player feedback on attack readability in crowds. |
| What do orders mean? | Follow protects the commander. Hold plants a flag, gives soldiers inside 20% protection against soldier hits and lets the commander move away. Charge advances independently. Press 2 again to move the flag. |
| Why did a direct rush win so easily? | Follow could accelerate infantry to 336 units per second. A soldier normally moves at 66–82. The speed bonus is gone, the horn only speeds attacks and Shift lets the commander walk with the army. In a scripted 100 vs. 100 rush against the AI, the old build won in under 10 seconds. The new rush did no camp damage in 32 seconds. An open flank remained viable. |
| Why did progress disappear? | Unlimited replacements erased casualties. After 125 seconds of 100 vs. 100 with idle commanders, the old armies received 402 and 404 replacements and both camps were untouched. The new armies used 50 each and one camp fell at 155.5 seconds. These are controlled runs, not typical player match times. |
| How much recovery should a side get? | Test reserves equal to half the army. Waves arrive every 20 seconds after losses, capped at 15% rounded up. A vacancy must be 18 seconds old. Camp health rose from 2,100 to 3,000 and troop damage per camp hit from 7 to 9. Keep these values provisional. |
| Does an army wipe end a match? | The camp remains the objective. If no soldier is available, watch the camp until the commander timer ends or a reserve arrives. A soldier dying never resets that timer. Keep elimination for Last Army Standing. |

**Open for the next discussion.** Does a successful push last long enough to exploit? Can the defender see a counterplay before the camp falls? Does marching with Shift feel natural on both keyboards? Can both players recognize the hit that defeated them? Is the 30-second return still fun when there is no soldier left?

## Earlier scenarios retained for regression testing

First play two 100 vs. 100 rounds on the current build. Swap host and guest. Try a direct push in one round and a flank in the other. Note the first camp hit, the first reinforcement wave and any time spent waiting without a soldier. Discuss the open questions above before choosing the next feature.

If the current battle feels good, try 01 and 02 together. Give both players the same warriors and archers. Hold archers back and send warriors forward, then swap roles. Record whether the opponent could read the volley, whether the rear line stayed put and whether either player had to stop fighting to give orders.

**Progression regressions**

- [ ] Record when each side unlocks and fields its first archers. Check whether the lead gives the attacker an opening and the defender a chance to counter.
- [ ] Compare local F, remote hold-F, B and delayed choices. Can both players keep fighting and identify the available secondary upgrades?
- [ ] Raid a factory, protect the workers repairing a captured tank and lose the tank. Check that the raid grants no tank production, permanent unlock or repeat reward from the same wreck.
- [ ] Trigger a shared event while players are in different eras. Confirm both see the same warning and keep their own commander and civilization progress.
