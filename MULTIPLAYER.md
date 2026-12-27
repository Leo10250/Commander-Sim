# Battle for Alder Basin

**Current 1v1 and practice.** Use the [live controls](README.md), build and [evidence](docs/RESULTS.md) over historical specifications 32–74. O toggles Auto, F interacts, B manages sites and T controls up to three squads. The old single barracks grant has been superseded.

**Next, unpublished.** [Civilization & Expansion](docs/CIVILIZATION.md) keeps private codes, mirrored starts and fixed counts. Global safe maintenance, rescues, territory and optional growth need matched rule versions, authoritative ownership, idempotent orders and verified resume. See [the plan](docs/CIVILIZATION-PLAN.md) and [two-seat gates](docs/CIVILIZATION-TESTS.md).

[简体中文](MULTIPLAYER.zh-CN.md) · [Play together](README.md) · [Test results](docs/RESULTS.md) · [Backlog and demo findings](BACKLOG.md)

**Commander Sim · Standard multiplayer design · 1v1**
Lead your army in person. Break an enemy line, choose what your soldiers build on the ground you take, and exploit the next change in the world before your opponent does.

**One match, one map, one goal.** Destroy the opposing home camp. Both sides start with the same barbarians and hunters. By the final assault, your armored orcs might guard a castle as an enemy dragon circles overhead. The tank crossing the frozen river could be the one you stole.

Use the [play guide](README.md) for current v1 inputs and [ARMIES](docs/ARMIES.md) for exact unit, recovery and event rules. The previous lobby-route build is preserved at `3161b4b`. Numbers in parentheses are backlog references. The studies at the end of this document are design history.

## How a match plays

**Opening.** You take the south road with your warriors. The enemy goes north to Crown Keep. You could race them to the keep, but you spot an undefended crossing and take Reed Ferry instead.

**First decision.** Your opponent reaches Settlement first. You duck behind cover, then dash in to interrupt a volley. Your own archers arrive. Pin them on the bank with **4** and send the warriors ahead with **3**. When your commander falls, you take over an archer you just saved.

**Investment.** Press **B**, select a captured village and build a tower, or tap **F** at its plot. Fight while one soldier travels and works. An occupied settlement can also redirect some reserve arrivals.

**World event.** The sky turns red. Look for two callers on your bank. A wounded soldier has six seconds before conversion. Break the infection and stop the second wave by killing its caller. An exposed producer on the other bank is now a tempting target for a ferry raid.

**Finish.** Your first assault wrecks their outer defenses. The enemy commander returns and pushes you back. The damage and casualties stand. Send a small party around the side, draw the dragon into a dive and lead your survivors through the breach.

### Three strongholds, one way to win (26)

| Target | What it does | Why attack it |
| --- | --- | --- |
| Home camp | Houses the commander and a protected share of recruitment. | Destroy it for victory. Higher remaining camp health wins at the time limit. Equal health or simultaneous destruction gives a draw. |
| Muster yard | Adds wave capacity, separate from how fast the barracks train reserves. | A raid cuts the cap from 15 to 10 in a 100-soldier battle and removes one layer of camp protection. |
| Bastion | Guards one approach. Builders can turn it into a castle. | Silence its fire and open the direct route. A side road remains available. |

The yard and bastion start as light structures on separate approaches. Their destruction leaves rebuildable ruins. **A camp can take damage when any one of three conditions holds.** An attacking ground soldier is in the camp ring, no defending ground troops remain, or both outer strongholds are down. Restoring a stronghold removes only that last opening. Camp damage persists. Foot soldiers under player control count. Air units, summoned decoys and event monsters cannot unlock or finish a camp.

A player can win through a direct assault, raids or attrition. Capturing flags is never a prerequisite. Army elimination alone never ends this mode. The separate two-of-three victory idea stays with the alternate rules below.

## Combat and commander progression

### Read the attack, choose the response (01, 10–12)

| Threat | Warning | Response |
| --- | --- | --- |
| Axe or greatsword | The weapon rises and a fan fills. | Bash before release to save nearby allies, parry, or step outside the arc. |
| Armored rush or tank charge | A straight lane locks before impact. | Dodge sideways and punish the recovery. A bash cannot stop the charge. |
| Archer volley | Bows rise together. One landing area locks about a second before impact. | Break the volley by interrupting its caller, move out, or bait it onto empty ground. Resolve one hit per target per volley. |
| Dragon dive or UFO beam | A shadow and a direction marker show the flight path or sweep. | Move across it. Ranged troops can punish the attacker during its exposed recovery. |

Keep the commander the same body size as ordinary infantry. Use the cape, gold arrow and ground ring to locate the player in the angled pixel-art view. Fade tall buildings that hide fighters. Use pose, shape and sound together. Stagger large AI attacks near the player, leave an escape and always display deliberate human attacks.

**Controls.** WASD moves, mouse or movement aims. Tap/hold J or left click for ordinary/heavy attacks. K or right click guards and parries. Space dodges. Q interrupts, E rushes, R rallies. Inspect abilities with I and left/right. O switches auto-attack. F interacts where you stand. B manages sites remotely. V inspects discoveries, Z supply and L the Chronicle.

Keep 100 stamina, free light attacks, 20 for a heavy swing and 25 for a dodge. Guarding spends stamina on hits. A perfect parry restores 15. Let defense cancel a light windup. A committed heavy attack has a punishable recovery. Infantry yield to allies and obstruct enemies. Dodge through infantry, stop at walls and large bodies, and prevent repeated infantry stuns.

**Loadout.** Before the round, combine a weapon, armor weight and a specialization. Try sword and shield, greatsword, twin axes, warhammer, spear and bow. Armor trades protection against recovery. Keep the same access for both players. Each troop type arrives with its own gear.

| Specialization | Moment to shine |
| --- | --- |
| Berserker | Recover some health by staying in close combat after a risky heavy hit. |
| Warlord | Rally a formation as the enemy line breaks. |
| Guardian | Intercept a strike or protect wounded allies. |
| Assassin | Dash behind a shield line to interrupt the enemy commander. |
| Ranger | Place a trap, reposition and shoot into an exposed flank. |

### Personal progression (30)

Equipped gear and specialization stay fixed for a match. At 6, 16 and 32 renown the commander gains damage, protection and an elite skill upgrade. Check I for the current result. A takeover changes the body and removes commander-only abilities.

Earn a horn charge through combat. The six-second attack boost and Follow give no movement bonus. A shrine can grant one temporary skill use. Multiplayer power resets in a rematch.

**Death and soldier stories.** The 30-second return timer runs through every takeover. A possessed ground soldier keeps its HP and unit identity. Current direct control shares the light-attack loop across roles. A ranged attack can show a melee swing, and a controlled catapult currently attacks along a line. [CE-24–26](docs/CIVILIZATION.md) address these limitations and personal progression in the next plan. Fire with J or use O for auto-attack. With no troops, watch home and keep issuing orders until an eligible soldier arrives or the commander returns. Service marks at 4 and 10 merit and one survivor's story in the recap confer no combat advantage.

## Army orders that scale

### Four orders across every era (02, 03, 07)

Assign every unit a **job**, a way to move and a preferred target. Only the job determines which command it follows. Species, size, technology and flight influence how it carries out that command. An orc with a bow belongs beside the archers. An assault tank belongs beside the shield line.

| Input | Result |
| --- | --- |
| **1 · Follow** | Clear Pin and gather the main force. A short press preserves separate missions. Hold 1 to recall all. Follow adds no movement speed. |
| **2 · Hold here** | Plant a visible flag. Unpinned soldiers defend the ring, intercept intruders and return. Retain 20% protection against soldier hits inside it. Press again to replant. |
| **3 · Charge** | Unpinned troops advance and fight through blockers. Ranged troops stop at effective range. With no other target, advance on the enemy camp. |
| **4 · Pin support** | Anchor the main army’s ranged support at its current firing line. It stays through Hold and Charge. New support joins the pin at normal speed. Press 4 again to rejoin the current order. Show a bow flag and count. |

| Job | Examples | Default behavior |
| --- | --- | --- |
| Front line | Barbarians, axe fighters, shield infantry, spearmen, orc bruisers, assault tanks | Screen allies, intercept threats and hold ground. Spears brace against charges. Tanks turn slowly and expose their rear. |
| Fire support | Archers, riflemen, spellcasters, artillery tanks, beam UFOs | Fire from behind the screen. Seek a clear shot within the assigned area. **4** affects this group. |
| Raiders | Cavalry, mounted archers, wolf riders, diving dragons, interceptor UFOs | Flank exposed shooters or crews, finish one pass, then return. Flyers show their approach and need ground troops to take sites. |
| Engineers | Builders, medics, ram crews, siege engines | Work on a marked foundation, help a wounded ally or breach the nearest blocking defense. Shelter behind the line between jobs. |

**Up to three squads.** For most raids and captures use B, pick a site and its action. A home alert opens a guard card. Enter can send defenders without changing the main order. To redirect an individual group, hold T and choose 1–3. Release T to commit or tap to aim and tap again to confirm. Pick with arrows or pointer. B reinforces while aiming, C recalls, Esc cancels.

The wheel and ± set 10/15/30/50% of eligible troops. A crew, a recovering or possessed soldier, major assets and troops already on a different mission stay assigned. Preview composition, number, arrival estimate and the capture threshold. The squad strip tracks its target and strength. A destroyed producer, invalidated order and lost squad have different outcomes.

## The battlefield

The two villages, Crown Keep and Reed Ferry sit on different approaches. See [a map and live controls](docs/RESULTS.md#screens).

### What to fight over (04, 25)

| Place | Reward | Counterplay |
| --- | --- | --- |
| Ashwick and Bramble | Move part of the next scheduled wave to one safe village. | Contest its exits to redirect those soldiers home. Owning both gives a choice of location. |
| Crown Keep | A captain calls a marked volley over one road. | Bash the caller, dodge, or bypass the keep through the woods. |
| Reed Ferry | B → Ferry → Capture. After capture, B → Ferry raid or tap F by the flag or a pier. A pier guard or up to 20 eligible fighters gather, board for four seconds and raid the marked producer across the river. | Contest the flag before launch or defend the visible landing. If the marked target disappears before arrival, the party guards the landing. |
| Ruins and encounter rewards | Inspect a find with V, or take the ordinary reward locally. | Contest the worker or interrupt a channel before it resolves. |

**Capture through combat.** Clear the guards. Hold the flag for six seconds with enough ground troops. The threshold is 7.5% of current ground strength rounded up, at least one and at most six. A lone commander can finish the job if no ground troops remain. Active opposition interrupts capture. Flags can change hands in any order.

## Building while fighting

### From a single ruin to a real choice (08, 22, 24)

**Build remotely or in person.** B works from anywhere, with sites, worker travel, tier, effect and slot count in one place. Tap F at a highlighted footprint. Three ordinary home plots and one per captured settlement (two from III) make the first decision matter. Occupation is automatic. A worker still has to reach a site and can be interrupted. The Crown Keep accepts a tower or a gate. A ferry is a route, never an ordinary build plot.

Choose an existing building in B to compare repairs, replacement and demolition. Confirm removal or the new footprint a second time. X at the site arms a local change, F commits and Esc cancels. Removing the main gate removes that wall circuit. Landmarks are independent. Only a bastion has the full Bastion → Fort → Castle upgrade chain.

| Build | Tactical use | How to break it |
| --- | --- | --- |
| Barracks or training ground | Train reserves faster or raise the active cap. | Disable production or block an arrival route. |
| Archery range or blacksmith | Change the archer share of new training or shorten troop attack intervals to 90% of normal. | Occupation or destruction interrupts the effect. Existing troops keep their type. |
| Watchtower, wall or gate | Cover a worksite, redirect a charge or protect a road. | Dodge the marked shot, ram the gate or use a side route. |
| Fort or castle | Upgrade a defended post with a garrison and marked courtyard fire. | Breach the wall with artillery, attack the crew or exploit a service entrance. |

A ram excels against a gate. Siege engines open walls. Fast infantry can cut down exposed operators. Every fort has an alternate route or a breakable weak point a commander can attack. Replan routes when gates and walls change. Neither side can seal a spawn.

### Limited reserves and ongoing production (23)

At 100 per side, start with 100 active slots and a full store of 50. Active barracks increase total recruitment from 2 to 6, 8, 9, 10 and 11 per minute. Production pauses at full storage. A training ground raises active capacity to 120, creating vacancies. No bonus instantly fills them. The camp still trains at the base rate after all barracks fall.

Vacancies mature after 18 seconds. Each 20-second wave spends stored soldiers, at most 15 with the yard or 10 without. A safe forward site can stage up to half. Blocked arrivals redirect or wait, without spending a recruit. Z shows the last wave and future fallback. See [the size table](docs/FRONTLINES.md#b47).

## Eras and technology

### Three kinds of progress

**Your commander** grows through combat. **Your civilization** earns new ways to train and equip its army. **The world** changes for both sides as time passes. A skilled duelist can lead a young civilization through a late Blood Moon. All three start fresh in the next match.

### Earn a lead (05)

Both sides start with the same troops, technology choices and costs. Each side fills its own progress bar, even while its commander is down. Show each player's current era, the next unlock and the reason for each gain. Preserve **+1 per second** and **100 / 162 / 228** for II / III / IV through the survival comparison.

| What you accomplish | Trial points | When it counts |
| --- | --- | --- |
| Capture a settlement | +15 | Your flag goes up. |
| Defend a settlement | +10 | Repel a contested assault and keep control. |
| Complete a key building | +10 | Finish the original project. Repairs earn nothing. |
| Defeat the enemy commander | +10 | The return timer starts. Further soldier takeovers earn nothing. |
| Destroy enemy production | +15 | A working production building falls. |
| Defeat a neutral boss | +20 | Credit meaningful participation in the kill. |
| Survive a Blood Moon | +10 | Each side that faced the outbreak and held out until dawn qualifies. |

Each award is recorded once per side and key (settlement, structure slot, first commander defeat, boss or outbreak). Rebuilding the same structure cannot generate repeated points. Rank-and-file kills earn no civilization points.

**A 25-second opening.** Blue takes a settlement, finishes a watchtower and defeats Red’s commander. At 65 seconds Blue has 65 + 15 + 10 + 10 = 100. Red defended another village for +10 and reaches 100 at 90 seconds. Blue can start training archers first. Red can rush the range, shelter behind cover or trade space for time. Training consumes part of the lead.

No hard cap on era difference or hidden catch-up bonus. Earlier access opens tactical options. Field units change as replacements and retraining reach them.

### From a tribe to a civilization (06)

| Era | Shared options once your side gets there | Decision on the battlefield |
| --- | --- | --- |
| Tribal | Sword and axe barbarians, hunters, camp and outer posts | Capture a village and try its three basic construction choices. |
| Settlement | Archers, shield troops, spearmen, builders and wider construction | Choose Industry, Arcane or Savage. Pin support and send the line forward. |
| Strongholds | Cavalry, mounted archers, rams and fortifications | Choose a final branch and prepare the first major with a living crew. |
| Great Powers | Advanced forces and major deployment | Field a prepared major when eligible. Add one optional technique from another family. |

| Primary family and landmark | Choose one final branch | How to fight it |
| --- | --- | --- |
| **Industry · Foundry** trains knights and riflemen | **Modern** adds armored infantry, gunners, medics, artillery and a tank. **Alien** adds energy weapons, drones, interceptors and a UFO. | Flank armor, ambush the gun crew or leave the marked beam. |
| **Arcane · Sanctuary** trains mages and healers | **Magic** adds spellblades, shields, siege mages and a wizard. **Mythic** raises drake guards, fire archers and a dragon. | Interrupt a caster, leave the marked area or fire bows into a dive. |
| **Savage · War Lodge** recruits orcs, throwers and beasts | **Horde** fields axe bands, wolf riders and a troll. **Monster** fields mutants, beasts and a titan. | Defend producers, screen the back line and leave the impact circle. |

### One primary path and a limited secondary (28)

Your primary family gives you its early roster and one full final branch. Your secondary comes from a different family. For the first test, allow **one early technique** from that family when you reach Great powers. Only the primary can produce its advanced units. A secondary never opens another final branch or a third family.

Choose exactly one of the two other techniques. Plating reduces troop damage taken by 15%. Ferocity increases troop damage by 28% below 70% health. Enchantment improves shells and spells. A disabled secondary stops its own effect. Separate hybrid rosters remain proposal 73.

**Choose while moving.** Keep commander gear and specialization in the lobby. Start without a civilization route. [Decision 35](docs/PROGRESSION.md#b35) defines the full sequence, order handling and edge cases.

1. **Pick a site.** Tap F locally, use the Civilization tab in B, or hold F and check the location. Tab switches to home when a forward site is suggested. Press 1–3 to submit. Releasing without choosing cancels. Change the order during the 1.5-second commitment window.
2. **Keep choices open.** A player may defer any step even through IV. Shared training and independent era points continue. Only an explicit selection may start a project. A lost construction site can relocate the selected work home. No timer makes a choice.
3. **Specialize in order.** After the Sanctuary, choose Mage Tower or Dragon Roost from III onward. At IV show only compatible outside techniques. A raid can suspend dependent training until repair. Existing troops and earned technology survive.

### Stolen technology (29)

Recover a marked hull or egg with **F** near it. Enemy action can prevent completion. A captured tank or dragon uses both the side's single major slot and its captured unit slot. It grants no replacement, blueprint or change of path. Check the shared limit before paying for a crew.

For the five eligible finds, compare the immediate local reward with an alternate use (**V**, then Enter). A marked ward after Blood Moon has a separate short window. The preview alone spends nothing. Each source pays once. See [the discovery tests](docs/RESULTS.md).

### Why pacing needs a test

Aim for at least **two substantial late-game engagements** with the player involved. Keep the current 20-minute cap and earlier victories. The timing windows in [decision 38](docs/PROGRESSION.md#b38) are hypotheses. Inspect [15 reference matches](docs/PROGRESSION-TESTS.md) before tuning.

Use [the measured distribution](docs/RESULTS.md) to separate a missed choice, a lost landmark, a killed major and an uninterrupted fight. Keep the 20-minute cap, actual soldier costs and rebuilding constraints. [X1](docs/PROGRESSION.md#x1) and a second native major remain off.

## World events and independent creatures

### Shared world, independent armies (14, 15, 27, 31)

Both players get the same calendar, warnings and lighting. The shared stage advances at 60, 240 and 480 seconds. Civilization advances independently. The following are examples, with stronger variants as the match progresses.

| Clock | Shared signal | Available events |
| --- | --- | --- |
| 0:00 | First stage | First local warning at 54–66 seconds. Wolves, bandits or a merchant. |
| 1:00 | Second stage | First large warning at 154–176 seconds. Orc raid, migration or Blood Moon. |
| 4:00 | Third stage | Later draws also include nest, giants, storm and frost. |
| 8:00 | Last stage | Invasion, eruption or a boss may appear once. Rare draws become eligible from 7:30 independently of the fourth-stage banner. |

Over 2,048 seeded 15-minute calendars the scheduler produced four major events per run, with at most one catastrophe. Threats can recur. Local opportunities fill quiet periods. Both players can retain their chosen campaign against each other or divert forces to protect their own production.

**A third army has its own goals.** Neutral creatures use a distinct outline and map symbol, even when a player fields the same species. They can attack either player and fight soldiers, workers or structures. They never join a player's army by default. Give each side a comparable threat near a reachable route. An enemy can exploit the distraction. No neutral spawn can claim an objective, destroy the home camp or appear on a respawn point. A neutral raid cannot remove the last outer stronghold on its own.

| Event and neutral force | Special rule and target priority | What players can do |
| --- | --- | --- |
| **Blood Moon · Zombies** | Seek nearby living infantry and cluster around wounded targets. A marked bite can turn soldiers from either team. Newly turned zombies can infect others. | Break up crowds, guard the wounded or hunt the grave caller. Let the other player draw attention while you raid. |
| **Orc raid · Warband** | Orcs are stronger than ordinary human infantry. They hunt reachable workers first, then production sites such as yards, barracks, ranges and smithies, then other targets. A heavy axe can disable production for the next wave. | Pull workers behind a gate, brace spears at a choke point or interrupt the axe. Take down the raiding chief to scatter the party. |
| **Wild hunt · Pack beasts** | Chase isolated riders, lone archers and stragglers. Surround a separated target but hesitate at an intact shield line. | Recall exposed troops, protect a flank or bait the pack toward enemy scouts. |
| **Dragon migration · Brood** | Circle the densest formation, show the landing zone and leave a temporary strip of fire across a road. | Split the formation, draw the dive away from builders or shoot during the landing. The fire fades. |
| **Falling stars · UFO patrol** | Mark an active tower or siege machine and suspend it with a visible beam. Switch to the next reachable machine after one pass. | Hide the machine, attack the exposed emitter or use the temporary siege opening. No permanent technology loss. |
| **Deep freeze · Winter crossing** | A short stretch of river freezes, opening an extra ground route across the map. | Ambush the new crossing or escort a ram over it. A thaw signal precedes closure. Units still on ice move to the nearest bank. |

The old population limit is retired. Blood Moon opens with 48, 100 or 200 zombies depending on army size, plus four callers split across both banks. Each surviving caller can summon one wave. Killing one scatters that pack. Pending infections count against a separate cap on each bank. At dawn pending marks clear and surviving foes retreat. Converted soldiers remain lost. Participants may keep their ward or trade the remaining time for a marked pulse via V.

A bite has a six-second rescue window. Kill or interrupt the source, or shelter under protection. A marked soldier dying or running out of time converts once. Commanders cannot turn. See [the field tests](docs/RESULTS.md) for losses and production impact.

The initial budget is mirrored. Actual paths diverge with army positions and producer activity. No hidden adjustments based on the leader.

**One warning, two different fights.** Blue can park spearmen by a gate while Red leaves a smithy exposed and pushes toward the enemy camp. A player can use the home alert to send a guard squad without changing the main attack order.

## Lessons from other games

The middle column describes the reference. The last column gives a design decision for Commander Sim. Each link goes to the relevant rules, developer description or review.

| Reference | Mechanic worth studying | Adaptation in this match |
| --- | --- | --- |
| [Terraria · Blood Moon](https://terraria.wiki.gg/wiki/Blood_Moon) | The night changes spawn patterns and behavior. Enemies can open doors, and the danger also offers special rewards. | Let zombies change how formations work. Protect a victim for a few seconds, or risk fighting the caller for a ward. |
| [Terraria · World progression](https://terraria.wiki.gg/wiki/Wall_of_Flesh) | Defeating a major boss changes the world, introducing enemies, equipment and biomes. | Let a boss fight uncover ruins for both sides to contest. Each army still earns its own advances. |
| [WorldBox · Ages, cultures and infection](https://www.superworldbox.com/changelog) | Cultures unlock capabilities. Ages affect the environment, and bitten creatures can turn into zombies. | Give civilizations independent specializations while a shared event changes terrain or creates a spreading third force. |
| [WorldBox · Living kingdoms](https://store.steampowered.com/app/1206560/WorldBox__God_Simulator/) | Individuals have traits, civilizations expand and other creatures can disrupt them. | Let settlements develop visibly. Track individual soldiers who saved a commander and show how the battlefield changed in the recap. |
| [Minecraft Legends · Banner View](https://www.minecraft.net/en-us/article/minecraft-legends-campaign-tips) | Players can group troops by function and choose between fighting en route and focusing a target. | Use the four job groups. A ram focuses on the gate while its escort fights nearby defenders. |
| [Tooth and Tail · Ars Technica review](https://arstechnica.com/gaming/2017/09/tooth-and-tail-review-delightful-rodent-riddled-starcraft-for-the-rest-of-us/) | A commander can rally everyone or just a subset with a small set of inputs. | Keep a universal recall and one independent party. The commander remains a fully playable fighter. |
| [Kingdom · Destructoid review](https://www.destructoid.com/reviews/review-kingdom/) | The monarch pays for a project on location and workers complete it independently. | Tap F at a foundation. Place alternative projects in different physical positions. Let an enemy interrupt the work. |
| [Thronefall · Developer overview](https://store.steampowered.com/app/2239150/Thronefall/) | Income comes from buildings that survive the night. | A surviving barracks improves the next deployment after Blood Moon. It spends the existing pool. |
| [Age of Empires IV · English landmarks](https://www.ageofempires.com/games/age-of-empires-iv/civilizations/english/) | An age landmark can function as an archery producer or a defensive keep. | Show a civilization’s choice on the battlefield. Raiding the landmark denies its local service. |
| [Heroes of the Storm · Alterac Pass](https://news.blizzard.com/en-us/article/21849060/heroes-of-the-storm-patch-notes-june-12-2018) | Rescuing prisoners brings cavalry. Surviving keeps strengthen the general. | A prison wagon releases a finite flanking party. Two destroyed outer defenses leave one clear camp target. |

## Playtests and delivery

**Design history.** These trials informed the single mode. For current results and exact controls, see [the release tests](docs/RESULTS.md) and [the play guide](README.md).

| Test in this order | Introduce into the same match | Question for both players |
| --- | --- | --- |
| 1 · Read the fight | Give each side 80 warriors and 20 archers straight away for this test. Try 4, then 3, then 1. | Could you hold the rear, dodge a volley and recall everyone without looking away? |
| 2 · Choose a route | Add two villages, the keep, ferry and one detachment. | Did a flank change the fight? Did either player feel forced to split every time? |
| 3 · Make a raid pay | Build a producer and test the crossing. | Can you deny a wave without having to turn the entire army around? |
| 4 · Survive a third force | Force one Blood Moon and one orc raid in separate test rounds, then restore the random draw. | Did players choose different tactics? Did they see which building or soldier was in danger? |
| 5 · Earn a lead | Recreate the 65 vs. 90 second example. Swap sides and record the first trained archers and surviving troops each era. | Could the leader act on the advantage? Could the defender win a fight before catching up? |
| 6 · Mix two families | Compare a local F choice, a remote order and a late choice. | Can the player commit in combat and tell what the secondary changes? |
| 7 · Steal a tank | Intercept a repair crew in one round. In another, finish the repair, field the tank and lose it. | Did the crew count against available troops? Could either side reuse the wreck, bypass the limit or produce copies? |

**Scale and access (09).** Preserve private room codes, reconnects, rematches, English and Simplified Chinese, separate auto-attack settings and equal zoom limits. Start with 40, 100 and 250 per side. On a Windows PC and an M1 Max MacBook, swap host, sides and control styles. Test at real network delay and again at 100 ms round trip. Track frame time, warning visibility, first camp damage, recovery after death, surviving troops per era, the gap between advances, comeback rate and time outside combat.

Keep the current browser worker and direct connection for the first test. For 1,000 per side, benchmark infantry, projectiles, creatures and path changes together. Use shared routes, spatial targeting and data-driven units. Evaluate a dedicated match server if host load or connection quality requires it. The larger scale and the target match length remain unverified.

## Separate backlog

All standard features above share one ruleset. Keep these projects available for later. The existing duel and AI practice remain useful for testing.

| ID | Future experience | What stays separate |
| --- | --- | --- |
| 13 | Story campaign | Conquer distinct nations across a world map. Add story chapters, rescue, defense, survival and siege missions, persistent equipment and captain promotions. |
| 16 | Playable undead | Lead a growing horde against AI human factions and overcome different town defenses. |
| 17 | Last Army Standing | Finite starting soldiers, zero reinforcements and an elimination victory. Decide how to treat a last commander. |
| 18 | Conquest | Score territorial control or require holding two sites before a siege. Another variant lets destruction of any two of three strongholds win outright. |
| 19 | Siege | One side attacks a fortress while the other defends, then swap roles. |
| 20 | Co-op Survival | Multiple commanders protect a shared camp against escalating waves. |
| 21 | Zombie multiplayer | Two humans survive an outbreak together, or one player controls the horde against another. |

**Current release.** [Progression and Discovery](docs/PROGRESSION.md) · [Implementation log](docs/IMPLEMENTATION.md) · [Results and remaining questions](docs/RESULTS.md).
