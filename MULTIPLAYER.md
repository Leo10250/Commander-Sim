# Battle for Alder Basin

**Latest v1 requirements** · [51–74, integration order and design decisions](docs/ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

**Current rules.** [Approved items 46–50](docs/FRONTLINES.md) take precedence for skills, recruitment, siege, T and 1. References below to a finite lifetime budget, one-time barracks, two short wings, or a single detachment describe control A only. Preserve the original measurements. Keep X1 disabled.

[简体中文](MULTIPLAYER.zh-CN.md) · [Playable rules](README.md) · [Backlog and demo findings](BACKLOG.md) · [Route study](docs/territory-research.md)

**Commander Sim · Standard multiplayer design · 1v1**
Lead your army in person. Break an enemy line, choose what your soldiers build on the ground you take, and exploit the next change in the world before your opponent does.

**One match, one map, one goal.** Destroy the opposing home camp. Both sides start with the same barbarians and hunters. By the final assault, your armored orcs might guard a castle as an enemy dragon circles overhead. The tank crossing the frozen river could be the one you stole.

**Read this with [Progression and discovery v1](docs/PROGRESSION.md).** It governs decisions 32–45 and replaces earlier guidance about presets, era gates and match length. This document retains the broader mode design and experiments. The [playable baseline](README.md) at 3161b4b still uses lobby routes. The [next playtest](docs/PROGRESSION-TESTS.md) checks the changes. Numbers in parentheses refer to the backlog.

## How a match plays

**Opening.** You take the south road with your warriors. The enemy goes north to Crown Keep. You could race them to the keep, but you spot an undefended crossing and take Reed Ferry instead.

**First decision.** Your opponent reaches Settlement first. You duck behind cover, then dash in to interrupt a volley. Your own archers arrive. Pin them on the bank with **4** and send the warriors ahead with **3**. When your commander falls, you take over an archer you just saved.

**Investment.** Tap **G** at the watchtower plot in a captured village. Once you reach Settlement, compare the three landmarks nearby and choose the Foundry for Industry. Your opponent builds a barracks. Raid it before the next wave or defend your builders.

**World event.** The sky turns red. Zombies attack both armies. A wounded spearman is about to turn. You can save him with a timely interrupt, draw the horde into an enemy formation, or cross the river while your opponent is occupied.

**Finish.** Your first assault wrecks their outer defenses. The enemy commander returns and pushes you back. The damage and casualties stand. Send a small party around the side, draw the dragon into a dive and lead your survivors through the breach.

### Three strongholds, one way to win (26)

| Target | What it does | Why attack it |
| --- | --- | --- |
| Home camp | Houses the commander and a protected share of recruitment. | Destroy it for victory. Higher remaining camp health wins at the time limit. Equal health or simultaneous destruction gives a draw. |
| Muster yard | Handles part of each reinforcement wave. A barracks here or at a village can expand the army. | Disrupt the next wave and deny expansion while it is disabled. |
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

**Existing controls.** WASD moves, the mouse aims, J or left click attacks, holding charges a heavy swing, K or right click guards and can parry. Space dodges, Q interrupts, E uses a special, R sounds the horn, F toggles basic auto-attack and Shift walks with troops. Keyboard aim and trackpad play remain available. Use the wheel or plus and minus to zoom.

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

Kills, well-timed parries, rescues and boss fights earn weapons, armor and skills for your commander during this match. A Guardian can improve a shield bash while the army is still Tribal. Your specialization stays independent of civilization choices. Keep earned gear and skills on your commander through death. A soldier you take over uses their own kit.

Earn a horn charge by fighting, parrying or saving allies. Test a six-second attack boost with a cooldown. The horn and Follow give no movement bonus. A shrine can grant one temporary skill use. No permanent multiplayer power carries into a rematch.

**Death and soldier stories.** Keep the original 30-second return timer across all takeovers. Inherit a living ground soldier’s health, weapon and role. An archer can shoot with J or F and use Q to create space. If nobody remains, watch the home camp and queue orders for the next wave. The first arriving ground soldier restores control until the commander returns at a safe point. Never generate a free soldier. Record rescues, last stands and commander kills. Name one standout survivor as a captain in the match recap.

## Army orders that scale

### Four orders across every era (02, 03, 07)

Assign every unit a **job**, a way to move and a preferred target. Only the job determines which command it follows. Species, size, technology and flight influence how it carries out that command. An orc with a bow belongs beside the archers. An assault tank belongs beside the shield line.

| Input | Result |
| --- | --- |
| **1 · Follow** | Clear the rear pin and recall the detachment. Form a screen, protect the commander and withdraw together. Running ahead opens a gap. |
| **2 · Hold here** | Plant a visible flag. Unpinned soldiers defend the ring, intercept intruders and return. Retain 20% protection against soldier hits inside it. Press again to replant. |
| **3 · Charge** | Unpinned troops advance and fight through blockers. Ranged troops stop at effective range. With no other target, advance on the enemy camp. |
| **4 · Pin support** | Anchor the main army’s ranged support at its current firing line. It stays through Hold and Charge. New support joins the pin at normal speed. Press 4 again to rejoin the current order. Show a bow flag and count. |

| Job | Examples | Default behavior |
| --- | --- | --- |
| Front line | Barbarians, axe fighters, shield infantry, spearmen, orc bruisers, assault tanks | Screen allies, intercept threats and hold ground. Spears brace against charges. Tanks turn slowly and expose their rear. |
| Fire support | Archers, riflemen, spellcasters, artillery tanks, beam UFOs | Fire from behind the screen. Seek a clear shot within the assigned area. **4** affects this group. |
| Raiders | Cavalry, mounted archers, wolf riders, diving dragons, interceptor UFOs | Flank exposed shooters or crews, finish one pass, then return. Flyers show their approach and need ground troops to take sites. |
| Engineers | Builders, medics, ram crews, siege engines | Work on a marked foundation, help a wounded ally or breach the nearest blocking defense. Shelter behind the line between jobs. |

**One optional detachment.** Aim at a visible site or ground marker and tap **T** to send up to 20 real troops, capped at one fifth of the starting army. Keyboard aim snaps to the nearest marker in the facing direction. The minimap offers the same action. A second tap on another target redirects survivors. Tap their current flag to withdraw them. Show destination and surviving headcount. They finish the capture and guard it while the main army keeps fighting.

If a player wants finer control, test holding **T** and tapping **1–3** for the detachment only. A quick tap remains Move here. One press of **1** alone is always the panic recall. Keep left, center and right wing presets as an alternative to test if one party proves too restrictive. Avoid permanent hotkeys for individual species.

## The battlefield

![Alder Basin with two home camps, two villages, Crown Keep, Reed Ferry and multiple bypasses](docs/alder-basin.svg)

*The existing road study shows the four permanent neutral sites. Home defenses, construction plots and rotating points of interest would sit beside these routes.*

### What to fight over (04, 25)

| Place | Reward | Counterplay |
| --- | --- | --- |
| Ashwick and Bramble | Move part of the next scheduled wave to one safe village. | Contest its exits to redirect those soldiers home. Owning both gives a choice of location. |
| Crown Keep | A captain calls a marked volley over one road. | Bash the caller, dodge, or bypass the keep through the woods. |
| Reed Ferry | Move the existing detachment between the southern piers. | Watch the departure signal and ambush the landing. No extra units appear. |
| Outpost or forward camp | Provide a safe rally point and a specialist training plot. | Seize the flag while the opposing commander is away. |
| Mine, workshop or smithy | Complete one pending construction stage faster, prepare a siege crew or equip one squad for its next engagement. | Interrupt the crew or intercept the delivery. |
| Ancient shrine or beast den | Win a short personal fight for one ward, a weapon effect or a charged special. | Challenge the claimant before the reward is secured. |
| Prison wagon | Rescue a captured cavalry party for a flank. | Attack the guards or the escort. The riders come from a finite allotment. |

Use the four permanent sites with a small rotating selection of side encounters. Mirror starting distances and available rewards. Keep every site bypassable, with paths between the north and south roads. Show ownership with flags, working buildings and troop movement.

**Capture through combat.** Defeat the local guard. Try six friendly ground soldiers raising the flag over six seconds. The commander can leave. The enemy commander or a comparable squad contests it. Recapture suspends the benefit. Scale the threshold down for small or depleted armies. If no ground troops remain, a commander can personally raise a flag at the same speed. Flipping a site never refreshes a spent reward.

## Building while fighting

### From a single ruin to a real choice (08, 22, 24)

The three steps below record the design sequence. Keep physical choices in the next build. [Building feedback](docs/PROGRESSION.md#b34) defines plot comparisons, live costs, effects and completion signals.

1. **First test · One ruin.** Clear a watchtower site. As you pass the foundation, tap **G** once. A nearby worker takes the job. Keep running, blocking and fighting. A scaffold shows progress. No menu opens.
2. **Automatic occupation.** The squad that takes a village raises the flag and restores a basic outpost. Continued control unlocks a new foundation. The commander can leave before construction finishes.
3. **Target design · Physical choices.** Place three distinct foundations around one village square. Run to the barracks, archery range or watchtower and tap **G**. The first project spends the village’s available build slot. A later era can open a second slot. Use the same interaction for repairs and upgrades.

Only one nearby footprint highlights. Show its name, effect, cost and a silhouette before commitment. Let G target the highlighted plot even during an attack. A neutral raid or an enemy can interrupt workers. A surviving infantryman can take up a dropped hammer. A destroyed project leaves visible ruins and a repair delay. Neither team needs to manage workers individually.

| Build | Tactical use | How to break it |
| --- | --- | --- |
| Barracks or training ground | Unlock a finite recruit pool or raise the active army cap. | Raid workers or interrupt the next muster. |
| Archery range or blacksmith | Convert recruits into archers or equip a specialist squad. | Take the site to block future training. Existing soldiers keep their gear. |
| Watchtower, wall or gate | Cover a worksite, redirect a charge or protect a road. | Dodge the marked shot, ram the gate or use a side route. |
| Fort or castle | Upgrade a defended post with a garrison and marked courtyard fire. | Breach the wall with artillery, attack the crew or exploit a service entrance. |

A ram excels against a gate. Siege engines open walls. Fast infantry can cut down exposed operators. Every fort has an alternate route or a breakable weak point a commander can attack. Replan routes when gates and walls change. Neither side can seal a spawn.

### Finite recruitment (23)

Keep **active slots**, **remaining recruits** and **wave size** separate. A larger army cap does not create soldiers. A forward spawn moves a wave. The enemy can interrupt recruitment by attacking the right place.

| Sample ledger for a 100-soldier start | Consequence |
| --- | --- |
| 100 active slots and 50 reserves | The first vacancy starts the 20-second timer. A slot must be empty for at least 18 seconds. The oldest losses have priority. |
| Up to 15 per wave | Up to 10 can muster at the protected camp. The yard enables the last five. If the yard falls, unused reserves stay in the pool. |
| First barracks completed | Unlock 20 additional recruits once per side. Rebuilding, raiding or recapturing cannot pay this bonus twice. |
| First training ground completed | Raise the cap to 120. New slots fill through normal waves. Losing the building suspends further expansion. Surviving troops stay alive. |
| All bonuses spent | At most 170 regular troops can enter play for this side, including the original 100. Rescued cavalry, new classes, trained crews and recruits from raids all use this budget. Civilization points never refill it. |

For a concrete raid, assume 24 eligible vacancies, 35 reserves and a disabled yard. The next wave brings ten, leaving 25. If the yard had survived it would bring fifteen, leaving 20. That five-soldier difference is the opening the attacker earned. The commander timer is always independent.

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

For the first test, pay each side once per site and reward type, once for the first commander defeat and once per boss or outbreak. Flipping a flag back and forth or rebuilding the same target cannot generate more points. Regular troop kills give no civilization points.

**A 25-second opening.** Blue takes a settlement, finishes a watchtower and defeats Red’s commander. At 65 seconds Blue has 65 + 15 + 10 + 10 = 100. Red defended another village for +10 and reaches 100 at 90 seconds. Blue can start training archers first. Red can rush the range, shelter behind cover or trade space for time. Training consumes part of the lead.

Test without a hard limit on the era gap or hidden catch-up bonuses. The steady income keeps both sides moving. Earlier access opens tactical options. Existing troops keep their stats until trained or equipped, and every new threat needs a counter available to an earlier army.

### From a tribe to a civilization (06)

| Era | Shared options once your side gets there | Decision on the battlefield |
| --- | --- | --- |
| Tribal | Sword and axe barbarians, hunters, camp and outer posts | Capture a village and try its three basic construction choices. |
| Settlement | Archers, shield troops, spearmen, builders and wider construction | Choose Industry, Arcane or Savage. Pin support and send the line forward. |
| Strongholds | Cavalry, mounted archers, rams and fortifications | Choose a final branch and prepare the first major with a living crew. |
| Great Powers | Advanced forces and major deployment | Field a prepared major when eligible. Add one optional technique from another family. |

| Primary family and landmark | Choose one final branch | How to fight it |
| --- | --- | --- |
| **Industry · Foundry** trains knights, engineers and riflemen | **Modern** brings tanks and artillery. **Alien** develops energy weapons, beam UFOs and interceptors. | Flank slow armor, ambush the gun crew or hide from a targeting beam and strike during recharge. |
| **Arcane · Sanctuary** trains mages and healers | **Magic** adds wizards, area spells and barriers. **Mythic** raises winged scouts and fire-breathing dragons. | Interrupt a caster, leave the marked area or fire bows at a dragon as it lands. |
| **Savage · War Lodge** recruits orcs, beasts and wolf riders | **Horde** fields orc warbands, trolls and swarms. **Monster** trains giants, armored beasts and titans. | Brace spears, force a crowd through a gap or bait a heavy swing and punish its recovery. |

### One primary path and a limited secondary (28)

Your primary family gives you its early roster and one full final branch. Your secondary comes from a different family. For the first test, allow **one early technique** from that family when you reach Great powers. Only the primary can produce its advanced units. A secondary never opens another final branch or a third family.

| Primary | Secondary technique | Result and limit |
| --- | --- | --- |
| Savage → Horde | Industry armor | Armored orcs hold a gate. The army cannot build tanks. |
| Industry → Modern | Arcane enchantment | Artillery fires an enchanted shell. The crew cannot raise a magical barrier. |
| Arcane → Mythic | Industry riding gear | A knight rides a dragon from your own roost. The gear grants no firearms. |

**Choose while moving.** Keep commander gear and specialization in the lobby. Start without a civilization route. [Decision 35](docs/PROGRESSION.md#b35) defines the full sequence, order handling and edge cases.

1. **Choose on the battlefield.** Tap **G** on a landmark foundation at home or in a controlled settlement. The choice applies to the whole side and leaves the economic slot available. Hold **G** for the same choices remotely while fighting.
2. **Keep choices open.** A player may defer any step even through IV. Shared training and independent era points continue. Only an explicit selection may start a project. A lost construction site can relocate the selected work home. No timer makes a choice.
3. **Specialize in order.** After the Sanctuary, choose Mage Tower or Dragon Roost from III onward. At IV show only compatible outside techniques. A raid can suspend dependent training until repair. Existing troops and earned technology survive.

### Stolen technology (29)

**A medieval army can steal a tank.** Raid an enemy factory, disable a tank and tap **G** beside its marked hull. Keep fighting while workers repair it. The other player sees the recovery in progress and can drive off the workers, reclaim the hull or destroy it. Finish the repair and commit a crew to use that particular tank. When it is gone, so is the opportunity.

Other opportunities include hatching a recovered dragon egg, salvaging a beam weapon from a UFO, spending a wizard’s relic for one spell, recruiting surviving orcs after a raid or recovering a lost device from ancient ruins. Only marked encounters offer a claim. Each source pays out once. A captured item or unit lasts for its charges or its life in this match. It grants no research, blueprint, replacement or change to either chosen path.

**Limits to test.** Allow one captured asset and one major unit per side at a time. A stolen tank or dragon occupies **both** slots. Show a full slot before the player commits workers. Trained or captured units follow the same role orders and counters. Crews, riders and recruited survivors draw on living troops or finite reserves. An asset lost with its crew costs the crew and its limited use. A wreck cannot be harvested twice. The usual camp rules still apply.

### Why pacing needs a test

Aim for at least **two substantial late-game engagements** with the player involved. Keep the current 20-minute cap and earlier victories. The timing windows in [decision 38](docs/PROGRESSION.md#b38) are hypotheses. Inspect [15 reference matches](docs/PROGRESSION-TESTS.md) before tuning.

Test individual withdrawal, fresh front ranks, safer regrouping and earlier preparation before changing thresholds. Keep finite waves, camp health and permanent losses. [X1](docs/PROGRESSION.md#x1) is a conditional comparison using the same manpower budget.

## World events and independent creatures

### Shared world, independent armies (14, 15, 27, 31)

World time and conditions such as season and terrain determine which encounters can occur. The match uses one shared random seed. **Blood Moon is one possible draw.** A late invasion can reach a village still defended by spearmen. Each encounter must offer a response available with basic troops. World stages never grant civilization unlocks, and neither player’s era sets the event schedule.

| World stage | Examples available to both sides |
| --- | --- |
| Early | Wolves hunt stragglers, bandits ambush a road or a traveling merchant appears. |
| Developing | Orc raids, a Blood Moon or an active monster nest. |
| Advanced | Dragon migration, magical storms or roaming giants. |
| Late | Alien invasion, UFO patrols, volcanic eruptions or a world boss. |

For the first test, schedule up to two major draws without replacement as the world develops. Show both players the threatened roads and a countdown 15 seconds ahead. Test 45–75 seconds of activity with at least 90 seconds of quiet between events. Skip an overdue event if the match is ending. A deep freeze requires a river crossing. Only the dedicated playable zombie scenarios sit in the separate backlog.

**A third army has its own goals.** Neutral creatures use a distinct outline and map symbol, even when a player fields the same species. They can attack either player and fight soldiers, workers or structures. They never join a player's army by default. Give each side a comparable threat near a reachable route. An enemy can exploit the distraction. No neutral spawn can claim an objective, destroy the home camp or appear on a respawn point. A neutral raid cannot remove the last outer stronghold on its own.

| Event and neutral force | Special rule and target priority | What players can do |
| --- | --- | --- |
| **Blood Moon · Zombies** | Seek nearby living infantry and cluster around wounded targets. A marked bite can turn soldiers from either team. Newly turned zombies can infect others. | Break up crowds, guard the wounded or hunt the grave caller. Let the other player draw attention while you raid. |
| **Orc raid · Warband** | Orcs are stronger than ordinary human infantry. They hunt reachable workers first, then production sites such as yards, barracks, ranges and smithies, then other targets. A heavy axe can disable production for the next wave. | Pull workers behind a gate, brace spears at a choke point or interrupt the axe. Take down the raiding chief to scatter the party. |
| **Wild hunt · Pack beasts** | Chase isolated riders, lone archers and stragglers. Surround a separated target but hesitate at an intact shield line. | Recall exposed troops, protect a flank or bait the pack toward enemy scouts. |
| **Dragon migration · Brood** | Circle the densest formation, show the landing zone and leave a temporary strip of fire across a road. | Split the formation, draw the dive away from builders or shoot during the landing. The fire fades. |
| **Falling stars · UFO patrol** | Mark an active tower or siege machine and suspend it with a visible beam. Switch to the next reachable machine after one pass. | Hide the machine, attack the exposed emitter or use the temporary siege opening. No permanent technology loss. |
| **Deep freeze · Winter crossing** | A short stretch of river freezes, opening an extra ground route across the map. | Ambush the new crossing or escort a ram over it. A thaw signal precedes closure. Units still on ice move to the nearest bank. |

**Blood Moon in detail.** Try six seconds from bite to conversion. A visible tether points to the source. Bash or kill it before the mark fills, or escort the victim into a ward. A marked victim that dies or times out becomes one neutral zombie and counts as one loss. An infected soldier under player control transfers the player to another living body on conversion. A commander can be wounded but never converted.

Limit simultaneous zombies to one fifth of combined starting strength. At the limit, new bites deal ordinary damage and excess pending marks expire safely. Never reward farming converted allies. At dawn, pending marks clear and surviving zombies retreat. Converted troops stay lost. A surviving barracks can escort part of the next **existing** wave to a safe post. A player who fought the outbreak can earn a single-use ward.

**Keep it fair.** Test equal raid budgets on mirrored roads. When no production target exists, orcs challenge combat units on their own approach. A crew can escape an axe windup. A single raider should never circle an empty site or erase every future wave. Creature targeting follows visible battlefield conditions. Avoid hidden bonuses based on who is winning.

**One warning, two different fights.** At the start of a creature event, send a group of equal strength toward each side. Put an icon over each group's first target. Once they arrive, let local conditions determine whom they chase. Against orcs, Blue can park spearmen at a gate to defend workers. Red can leave a smithy exposed and rush the enemy camp. The event threatens both sides equally at the start. Their decisions determine the damage.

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
| [Kingdom · Destructoid review](https://www.destructoid.com/reviews/review-kingdom/) | The monarch pays for a project on location and workers complete it independently. | Tap G at a foundation. Place alternative projects in different physical positions. Let an enemy interrupt the work. |
| [Thronefall · Developer overview](https://store.steampowered.com/app/2239150/Thronefall/) | Income comes from buildings that survive the night. | A surviving barracks improves the next deployment after Blood Moon. It spends the existing pool. |
| [Age of Empires IV · English landmarks](https://www.ageofempires.com/games/age-of-empires-iv/civilizations/english/) | An age landmark can function as an archery producer or a defensive keep. | Show a civilization’s choice on the battlefield. Raiding the landmark denies its local service. |
| [Heroes of the Storm · Alterac Pass](https://news.blizzard.com/en-us/article/21849060/heroes-of-the-storm-patch-notes-june-12-2018) | Rescuing prisoners brings cavalry. Surviving keeps strengthen the general. | A prison wagon releases a finite flanking party. Two destroyed outer defenses leave one clear camp target. |

## Playtests and delivery

**Target feel.** Spend about nine actions in combat for every one spent issuing orders or building. A player who ignores advanced commands must still be able to contribute. A player who learns them should be able to create a clever opening.

| Test in this order | Introduce into the same match | Question for both players |
| --- | --- | --- |
| 1 · Read the fight | Give each side 80 warriors and 20 archers straight away for this test. Try 4, then 3, then 1. | Could you hold the rear, dodge a volley and recall everyone without looking away? |
| 2 · Choose a route | Add two villages, the keep, ferry and one detachment. | Did a flank change the fight? Did either player feel forced to split every time? |
| 3 · Make a raid pay | Test one G-built ruin, then three foundations. Add the yard, bastion and finite recruits. | Could you tell which five reinforcements the raid delayed? Could the losing side recover? |
| 4 · Survive a third force | Force one Blood Moon and one orc raid in separate test rounds, then restore the random draw. | Did players choose different tactics? Did they see which building or soldier was in danger? |
| 5 · Earn a lead | Recreate the 65 vs. 90 second example. Swap sides and record the first trained archers and surviving troops each era. | Could the leader act on the advantage? Could the defender win a fight before catching up? |
| 6 · Mix two families | Compare a local G choice, a remote order and a delayed choice through IV. Lose a site during construction. Trigger a shared event while eras differ. | Was every decision explicit? Did only the chosen work resume? Could both players keep fighting and read the warning and permitted upgrades? |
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

**Next implementation.** Follow [decisions 32–45](docs/PROGRESSION.md) and the [verification plan](docs/PROGRESSION-TESTS.md). Use the seven playtests above as regression scenarios.
