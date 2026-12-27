# Commander Sim feature backlog

**Latest v1 requirements** · [51–74, integration order and design decisions](docs/ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

**Current rules.** [Approved items 46–50](docs/FRONTLINES.md) take precedence for skills, recruitment, siege, T and 1. References below to a finite lifetime budget, one-time barracks, two short wings, or a single detachment describe control A only. Preserve the original measurements. Keep X1 disabled.

[简体中文](BACKLOG.zh-CN.md) · [Playable rules](README.md) · [Original design notes](DESIGN.md) · [Alder Basin map study](docs/territory-research.md)

## Next phase · Progression and discovery v1

| ID | Stage | Outcome |
| --- | --- | --- |
| 51, 52, 54, 55 | E | Local rotations, binding orders, casualty feedback and real AI counterattacks. |
| 61, 65, 66, 67, 68, 72 | F | Six recognizable armies, gradual role transitions, behavior, equipment and composition feedback. |
| 53, 56, 57, 58 | G | Six major survival patterns, facility care, forward staging and status. |
| 59, 69, 70, 71 | H | Recurring shared events, atmosphere, later variants and consequences. |
| 74 | Integrated | Independent first-time-player inspection after 50, fixes and retests. |
| 60 | Conditional | Trial only on persistent premature loss evidence. Off by default. |
| 62, 63, 64, 73 | Deferred | AI personalities, hospitals, extended history and hybrid armies. |

Use the [design](docs/PROGRESSION.md), [verification plan](docs/PROGRESSION-TESTS.md) and [Astra handoff](docs/ASTRA-HANDOFF.md). See [implementation status](docs/IMPLEMENTATION.md) for items 32–74. Validate P0 first, then complete P1 and P2. X1 depends on the evidence.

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
| [X1](docs/PROGRESSION.md#x1) | Test | 23, 38 | Only if attrition still prevents late fights, compare a finite reserve split. |

## Existing scope of the main multiplayer mode

[Battle for Alder Basin](MULTIPLAYER.md) describes the original **24 main-mode features** and **7 separate experiences**. The list mixes implemented mechanics and proposals. For shipped behavior at 3161b4b see the [playable rules](README.md). For changes in this phase use 32–45 above.

| ID | Feature | What the player can do |
| --- | --- | --- |
| 01 | Archers and volleys | Interrupt the caller, dodge a marked volley or attack the undefended rear. Test 80 warriors and 20 archers first. |
| 02 | Group orders | Use Follow, Hold, Charge and Pin support. Give the same order to archers, artillery and beam craft. |
| 03 | Flanking and detachments | Send one existing party to guard, raid, move or retreat. Compare with wing presets if needed. |
| 04 | Nonlinear territory | Take, lose or bypass Ashwick, Bramble, Crown Keep and Reed Ferry. |
| 05 | Independent eras | Advance over time and earn a lead by taking or defending settlements, finishing key buildings, defeating commanders or bosses, destroying enemy production or surviving a Blood Moon. Limit repeat rewards. Track the time from unlock to deployment. |
| 06 | Civilization tree | Start in the Tribal era and reach Settlement. Choose Industry for Modern or Alien, Arcane for Magic or Mythic, or Savage for Horde or Monster. |
| 07 | Mixed forces | Mix infantry, cavalry, ranged troops, builders, siege crews, beasts, tanks, dragons and UFOs. Each has a role and a counter. |
| 08 | Builders and breaches | Protect workers, ram gates, breach walls or flank siege crews. Keep an alternative route open. |
| 09 | Large battles and online access | Preserve private PC and Mac play, bilingual controls and trackpad support. Test 250 per side before a 1,000-per-side stress run. |
| 10 | Commander builds | Both players can mix weapons, armor and skills across Berserker, Warlord, Guardian, Assassin and Ranger regardless of civilization. |
| 11 | Frontline rewards | Charge the horn by fighting, parrying or protecting soldiers. Preserve infantry movement speed. |
| 12 | Soldier stories | Inherit a soldier’s gear during the 30-second return. Recognize a standout soldier as captain in the recap. |
| 14 | Random world events | Draw encounters from the current world stage. Show both players the same warning, affected routes and countdown. |
| 15 | Blood Moon | Protect bitten troops on either side. Turned soldiers spread the outbreak until dawn. |
| 22 | Construction without menus | Compare physical foundations and tap G to build while fighting. Keep economic and landmark sites separate. |
| 23 | Recruitment and production | Distinguish limited reserves, active slots, wave throughput and forward deployment. Make raids affect the next wave. |
| 24 | Fortification | Place towers, gates and walls to defend important sites. Upgrade an outpost into a fort or castle. |
| 25 | Optional objectives inside a match | Secure a mine, improve a weapon, rescue cavalry or earn a temporary shrine power. Defeat a neutral boss to earn civilization progress. |
| 26 | Three strongholds | Defend the camp, muster yard and bastion. Disabling both outer sites exposes the camp. The camp remains decisive. |
| 27 | Independent factions | Orcs hunt production workers and buildings. Packs pick off stragglers, dragons attack crowds and UFOs disable machines. |
| 28 | Primary and secondary paths | In battle choose one family, one final branch and optionally one early technique from another family. Skipping a step never triggers an automatic route. See 35. |
| 29 | Stolen technology | Protect workers repairing a tank or recovering a dragon egg, UFO weapon, wizard’s relic or ancient device. Recruit surviving orcs. Opponents can interrupt recovery. Test one captured asset at a time. A stolen tank or dragon also fills the major unit slot. Each prize gives one use or one unit, never production rights. |
| 30 | Commander growth | Fight, parry and defeat bosses for personal weapons, armor and skills. Commander progress is independent of civilization advances and resets each match. |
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

The existing [Alder Basin study](docs/territory-research.md) supplies the routes and site ideas. Its mandatory two-flag rule belongs to Conquest. The standard match keeps direct assaults possible.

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
- [ ] Compare local G, remote hold-G and delayed choices. Can both players keep fighting and identify which secondary upgrades are available?
- [ ] Raid a factory, protect the workers repairing a captured tank and lose the tank. Check that the raid grants no tank production, permanent unlock or repeat reward from the same wreck.
- [ ] Trigger a shared event while players are in different eras. Confirm both see the same warning and keep their own commander and civilization progress.
