# Commander Sim · Campaign roadmap

**Playable locally · Chapter II · [The first royal work](#the-first-royal-work)**. [Play the magic chapter](http://127.0.0.1:5319/?world=starAge) with Phase 5B-3.1 sieges and local repairs at every gate and wall section in three towns. [Moonwell Street](#moonwell-street) remains playable separately. The [IV.5.6 recruitment follow-up](#kingdom-recruitment) remains available in normal solo and co-op campaigns. The previous Campaign Integration Playtest — From Wanderer to King included 7.3 and 9.1–9.15 through [#10](https://github.com/Leo10250/Commander-Sim/pull/10). Its verified build is `171b4dc17734` at `86dcdc3`. [Current direction and test plan](docs/campaign-recovery.zh-CN.md) · [Playable experiments](#playable-experiments) · [Planned experiments](#planned-experiments)

**Playtest question** — Can both rulers miss a war, then discover that its dead took the next town? On the latest shared map, the rival fell at 49:42. The players rarely met its army, even while exploring separately. Test ordinary solo and shared journeys before treating a two-front war or an enemy recovery as reliable. [World and battle investigation](docs/world-threat-investigation.zh-CN.md) · [Integration notes](docs/campaign-integration-playtest.zh-CN.md)

**Discover → Earn → Command.** You live in the world as one person. A dragon can drive you off on your first journey. Much later, you return with companions you rescued, soldiers trained in your towns and a weapon you earned. Both you and the world have changed.

## Campaign chapters

The long-term aim is a **4–6 hour campaign across multiple sessions**, with the option to keep playing afterward. These ranges describe the intended experience. Players can travel early, linger or rush ahead. Chapters describe new capabilities. The simulation’s days and eras run on their own clock.

**Current scope.** Both playtesters liked the changes in [#4](https://github.com/Leo10250/Commander-Sim/pull/4) and [#5](https://github.com/Leo10250/Commander-Sim/pull/5), especially the ability to run a town while another player explores. The [original review](docs/coop-design-review.zh-CN.md) records that build. The host can now save both captains. Either can cross the mountains, descend into the mine, return home or launch an offensive on their own schedule. Old saves keep their geography.

| Chapter | Elapsed time | Force | What changes for the player | Where we stand |
| --- | ---: | ---: | --- | --- |
| I · The Wanderer | 0–30 min | 1–15 | *Where do I belong?* Find companions, earn a home, defend it and choose a civilization. | Playable through coronation. Keep testing how the first upgrades feel. |
| II · The Young Kingdom | 30–75 min | 15–50 | *Can my kingdom survive without me?* Leave people in charge, ride away and discover what they accomplished. | Delegation, succession, local projects and automatic reinforcements are playable. [starAge](#the-first-royal-work) is playable from coronation to Age II. Phase 5B-3.1 gives the three trading towns independent garrisons and repair crews. Every gate and wall section can fall. [Moonwell Street](#moonwell-street) preserves the standalone prototype. |
| III · The Age of Exploration | 75–150 min | 40–100 | *What else is out there?* Venture beyond familiar territory and bring back a power that changes life at home. | Playable through **8.8**, including the two-player crossing and **7.3** homecoming. Visit independent cities on new maps, learn specialties by sight and choose what to do with the Eternal Crown. |
| IV · The Age of War | 150–240 min | 80–200 | *What happens when two kingdoms want the same land?* Command several fronts, disrupt supplies and confront rivals shaped by their own conquests. | Playable through **9.15**. The rival [raises troops](src/game/rivalEconomy.ts) and escorts [iron wagons](src/game/ironConvoy.ts). [Local captains](src/game/initiative.ts) respond to threats and [learn from ambushes](src/game/rivalry.ts). Lead a diversion while a veteran [besieges a supplier](src/game/captainSiege.ts). [Vaska](src/game/rivalCampaign.ts) can exploit a town her scouts saw empty out. Veterans on both sides can [take command](src/game/fieldSuccession.ts) under fire. Your [companies](src/game/companies.ts) remember who led them. Their [home towns](src/game/memorial.ts) remember the fallen. [Watch](src/view/watchView.ts) a distant battle through the handoff. A victorious company can [rebuild and defend a captured town](src/game/occupation.ts). [Enemy companies](src/game/enemyCompanies.ts) keep their standards through changes of command. Lead [two simultaneous attacks](src/game/offensive.ts) and decide where to commit your support company. The rival can [regroup and counterattack](src/game/tide.ts) after losing both towns. |
| V · The Last War | 240–360 min | 150–300+ | *What kind of world have I created?* Face a crisis shaped by past choices. Fight, lead armies or wield supernatural power grown from your towns. Independent rulers can pursue conflicting endings. | The direction is agreed. [The Convergence](#chapter-v--the-last-war) is the leading proposal for the first crisis. Capturing the rival camp creates King’s Keep. Losing your own camp can still end the campaign. |
| Epilogue | Open-ended | Varies | *What endured?* Revisit the people, borders and institutions that survived the last war. | Continued play after defeating the AI is available in Solo and co-op. A dedicated epilogue remains open. |

## Playable experiments

### Kingdom recruitment

**Local follow-up to IV.5.6.** Previous playable checkpoint `e6da924`. Leo wanted to choose units and headcounts once and see every town's contribution. Open **Tab → Army → Kingdom recruitment** or **B → Recruit → Kingdom recruitment** after gaining a town. The preview uses the [same planner](src/game/recruitmentPlan.ts) as the [town drill](src/game/townDrill.ts). Confirm to change future training. Removing all goals restores local recruitment.

- A target of twelve with seven serving requests five more. Count each soldier once, including those deployed, marching or stationed. Track workshop designs separately even when they share the same underlying unit. Casualties reopen requests. Lowering a target keeps existing soldiers. Direct hires, starting volunteers and independent camp recruits can still take a force above a goal.
- Town cultures, settled communities and the mountain forge determine local options. Seen specialists can be requested from workshops and train after coronation. The workshop's initial equipment, surviving guards, local stock and Sun Gate reservations still apply. A commission leaves the workshop's selected design, lesson history and hire cooldown intact.
- Classes keep their population costs, safety checks, training time and roster limits. Capable towns take over when a supplier cannot train. The next feasible class gets priority over ordinary levies for the last places. No goods move or get spent on confirmation. The forecast changes as stock and control change.
- Co-rulers edit their own lists, see each other's goals and take turns across towns. When only one order can be filled, that captain can receive the recruit. Separate kingdoms have independent goals, discoveries, towns, stock and limits in both peace and war. Existing saves start with local training.

**Try it.** Ask for twelve Stormfangs while your partner requests medics. When raiders interrupt a workshop, can you see who takes over and what supplies would help? [Simulation and save checks](tests/recruitment-plan.test.ts) · [Browser checks](tests/recruitment-plan.spec.ts)

### IV.5.6 · Who carries the banner?

**Local playtest.** Leo rarely encountered a named captain or saw a distant company take action. A [normal campaign](src/game/legion.ts) can now start a military career when two nearby ground troops fight under fire. The first company needs the bearer and five others, including a second proven fighter. Stationed soldiers keep their posts. A victory earned by the newest company opens the way for another group of six under its own leader. Chapter IV’s siege, supply and two-front operations still require real intelligence, troops and orders.

**Try it.** After taking a town, open **P → Legion (L)**. Let the garrison fight a raid. After coronation, check **Tab → Army** for the acting watch leader and the choice to hold, protect or intervene. A temporary leader leaves at least half the watch and respects the garrison floor. Use **Call company** at a quiet post to bring that captain and available company members into the field. The two rulers can issue separate orders even at the same post. Look for a [returning enemy officer](src/game/enemyCompanies.ts) after losing sight of their patrol.

**Field follow-up.** Leo saw Ironwolf Knights and Stormfang riders circling without taking part in combat. The display patrols are gone. Unclaimed regional settlements field specialists from their own workshops. Seeing a living specialist on guard, on the march or in battle unlocks training for that unit. Workshop clues name an explored post when one is available. Wolf cavalry share the wild wolf's appearance and motion, with armor and lightning to distinguish them. When every nearby action is harvesting, **F** collects all the displayed resources together.

**Recruitment feedback at `e6da924`.** Leo could not tell how much control the workshop gave him. In a controlled shared-kingdom drill starting at zero local recruits, a forge town set to Stormfang trained them at positions 9 and 12. With one free training slot remaining and no Thunderstone, the twelfth soldier was a catapult. A raider camp with its initial company already issued trained Ironwolf Knights at positions 3, 6, 9 and 12. These examples isolate town training. A direct hire was a separate order and went to the issuing captain.

**Question for play.** Did someone you remember from a defence lead a mission later? Where did you encounter a new troop type? Was it clear when to intervene and who would stay behind? [Controlled comparison and remaining questions](docs/campaign-recovery.zh-CN.md#iv56--谁来扛旗)

### Moonwell Street

**Chapter II · Local solo rehearsal · [street](http://127.0.0.1:5319/?world=street)**. Lead six guards around the crescent hall with **WASD** or click the ground. **1** holds or calls the guards, **J** swings the sword. **B** orders a seven-second build at the east bridge. An archer defends against four raiders. After the wave, **B** repeats the defense and **R** resets the street. The rehearsal uses a separate local map and clock. Placement, costs, upgrades and saves in the campaign remain unchanged.

**Feedback.** Leo preferred the modular layout and wanted sharper detail on the hall and its golden armillary sphere. The integrated chapter below uses new art. [Art and movement notes](docs/civilization-research/phase-4/modular-town.zh-CN.md)

### The first royal work

**Chapter II · Local solo chapter · [starAge](http://127.0.0.1:5319/?world=starAge)**. Start at the coronation with the healer oath. Seek Esen, win the core, build a raised canal, test it twice and choose when to proclaim the second age. Redwake, its council and its people change. **O** opens the five-step journal with six studies. A field patrol can gather the core. The council can choose the waterway and, with permission, announce the new age. This accelerated chapter has no campaign saves. [Quest guide](docs/civilization-research/phase-4/README.md) · [Current trial](docs/civilization-research/phase-5b/README.md)

**[Phase 5A street](http://127.0.0.1:5319/?world=starAge&art=5a).** Press **V** for a fixed view of the same town as the quest progresses. **B** starts a seven-second tower build. In council-led play, the workers start after the sage's lesson. The finished archer fires on approaching enemies. The council hall, shop, fields, bridge, street and uniforms change in stages. The [painted version](http://127.0.0.1:5319/?world=starAge&art=painted) and [earlier procedural version](http://127.0.0.1:5319/?world=starAge&art=classic) remain available.

**Art direction approved.** Leo approved Redwake’s look and spotted a traveller disappearing in front of a fruit stall. Stalls, houses and towers now use the same depth and cutaway rules for the ruler, patrols, enemies and travellers. The integrated trial keeps crops underfoot and sorts their front fence separately. Check whether you can follow a party around the market before and after the age change.

**Phase 5A · Playtest feedback.** The steps invited completion, but Leo mistook automatic study for quest progress. He missed the reason for the canal, the distinction between delegation and approval and the upgrade to Nova. The patrol felt faster than leading. That chapter offered little chance to weigh building priorities. Different cultures interested him more than replaying the same sequence.

**Phase 5A follow-up.** Leo found ongoing town work and study reports confusing in the quest tracker, and expected spells on the combat bar. The tracker now opens the council. **O** sits next to Command on wide screens. The council holds the town camera, tower order and two independent switches for delegation and automatic advancement. Each switch explains its general rule. The council lists two required runes separately from the four optional studies. A personal visit to Esen teaches Borrow Current and a personal delivery teaches the Stone Seal immediately. A patrol still brings materials back for study. Automatic advancement defaults to off for both starts. After two flows, approve the new age in council or let the council proclaim it. **Y** on the combat bar changes from Starburst to Nova in Age II.

**[Phase 5B-1 · Redwake](docs/civilization-research/phase-5b/5b-1.md) · [Previous checkpoint](http://127.0.0.1:5319/?world=starAge&art=5b1) at `04681a8`.** Plan the first project or leave the crew idle. Press **B** to queue projects or enable automatic building. The town follows your orders first. The farm supplies construction and attracts families. The tower and walls defend the east bridge. A shrine, mage barracks and academy provide healing, troops and stronger spells. Leave town, come back and inspect the report. Construction, quest delegation and automatic advancement are independent. The six sites are fixed in this capital. The first attack comes 42 seconds after control begins.

**Street feedback.** Leo liked the stonework but saw gaps at the gates, carts passing through walls, truncated stones and bridge paving covering people. The gates now show passable wards for allies and block hostile ground traffic. The western road follows the gate, stone approaches share the deck surface and both ages use whole pavers.

**Phase 5B-1 follow-up · Playable locally.** Leo wanted personal control at the start and found changing switch descriptions hard to interpret. A single start opens the construction desk. Automatic building, quest delegation and automatic advancement default to off. Each switch keeps its description when the state changes. Turning automatic building off preserves current work and the ruler’s queue.

**Phase 5B-1 · Queue and east gate follow-up · Playable locally.** Leo wanted to cancel a project on its card and drag work into order. He saw hits across walls and raiders died before he could see whether the gate held. Reselecting a removed project adds it at the end. Drag rows or use the arrows before work starts. Completed walls and wards intercept enemy strikes. When the east ward is up, the bridge raid sends a giant. Five blows open that passage until eight seconds after the raid ends. The other gates and stonework remain intact. The town report records the siege.

**[Phase 5B-2 · The town watch](docs/civilization-research/phase-5b/5b-2.md) · [Previous checkpoint](http://127.0.0.1:5319/?world=starAge&art=5b2) at `544b633`.** **B → Defence** posts real soldiers, names a captain and sets hold or patrol orders. Raids alternate east and west. An intact ward draws a giant. Unprotected approaches draw two raiders. Captain-led guards can stun enemies at a breach. Damaged wards stay open at zero health. The hall and five service buildings can lose their benefits. Repair one at a time with town materials, or grant the repair crew standing permission. The town report records losses while the ruler travels. The capital, its sites and the two approaches are fixed for this experiment.

**[Phase 5B-3 · The three towns](docs/civilization-research/phase-5b/5b-3.md) · [Previous checkpoint](http://127.0.0.1:5319/?world=starAge&art=5b3) · `62fbae8`.** At coronation the ruler holds Redwake, Ashwick and Westforge. Use **B → Towns** to commission an orchard or clinic, a foundry or depot. Send moonfruit, steel or building materials along the two existing roads. Escort a wagon or simply follow it with the camera. A class starts when a teacher arrives. Graduates can pass the skill on. Borrow current boosts local production, grafting supplies spell charges or materials and riveting reduces costs. Local construction and exchange require separate permission. **Report** records the new work alongside raids and repairs. Normal campaigns and co-op keep their existing rules.

**[Phase 5B-3.1 · Defend the three towns](docs/civilization-research/phase-5b/README.md) · Playable locally.** Leo wanted the capital’s breakable gates and all other defences to follow one rule. All 42 sections share targeting, damage, breaches, movement and repair. Build Redwake’s ring from **B → Build**. Ashwick and Westforge start with walls and guards. Select any completed section in **B → Defence** to provoke a real raid in five seconds. Otherwise one wave at a time rotates among allied towns and seeks weak points. A breach in the capital exposes its services. Raiders in the other towns can steal local materials. Assign guards and a captain or authorize repairs independently in each town. **Report** identifies the town and section.

**Next gameplay question.** Can you tell which breach needs your help while you travel? Is it worth sending a captain, supplies or a riveting teacher so that a town can recover on its own? Simultaneous sieges, damage to regional workshops and expansion beyond three towns remain open.

**Previous chapter checkpoint** · [firstAge](http://127.0.0.1:5319/?world=firstAge). Use **WASD** and **O** or delegate. One successful project advances the kingdom once. The checkpoint starts after coronation and has no campaign saves. Leo tried Magic and Clans. Following markers felt repetitive and the town barely changed. He wants one complete transition before expanding the other paths. [Earlier playtest notes](docs/civilization-research/phase-3/README.md)

### IV.5.5 · Who inherits the battlefield?

**Previous playable checkpoint** `a3c018a`.

**Local playtest.** In an ordinary campaign, the [Hollow King’s court](src/game/unliving.ts) sends a summoner with three dedicated guards. Intercept the hearse on the road or follow it to the bell. [Occupied bells](src/game/parish.ts) keep a garrison, send reinforcements and can dispatch a separate column. The rival can retake a cleared square. Orc bands can take bell towns, while independent watches defend their gates and send patrols to clear nearby roads. Neutral patrols leave liberated towns independent. Player diplomacy, the Eternal Crown decision and player army limits are unchanged.

**Field camera.** Leo saw the inset jump between soldiers with each hit. In `?world=fronts`, watch the same patch of ground as the raiders fight, then follow the line into town. Other alarms can still appear during the shot. Pin, dismiss and manual tracking remain local to each viewer.

**Checkpoint.** Start `?world=longNight` for [a Blood Moon on several fronts](src/game/bloodMoon.ts). The local warning lasts eight seconds in this rehearsal. Only the home siege determines the defense reward. Temporary attackers fade on a successful defense. Actual raised casualties can survive and return to a standing bell. The older `?world=bloodMoon` retains its original setup.

**Question for play.** Did a war beyond sight change a trade route, a decision to fortify or the destination of an expedition? Could both players affect the outcome from different places? [Before and after, diagnostics and limitations](docs/campaign-recovery.zh-CN.md)

### IV.5.4 · What is at risk?

Previous playable checkpoint `732dd5c`.

**Local playtest.** Leo could leave most raids to the town, rarely saw the fight and lost track of the current objective. Use `?world=fronts` to try the warning without a captain. Click **Track**, press **M** and look for the town and any visible approach. The [field camera](src/view/fieldReports.ts) can show a witnessed clash or a threatened disaster site. Each player can pin or dismiss it independently. Temporary tracking leaves the journal selection intact. The crown shows the actual five steps in solo and shared play, three for separate kingdoms.

**Ordinary campaigns.** Finish the first building to test a real [orc retaliation](src/game/horde.ts). Later raiders can use recent sightings of defenders. Stockades can join forces at a rendezvous, leaving fewer defenders at home. [Hostile city-states](src/game/cityWatch.ts) size their sorties against fortifications and keep a reserve. An attack can be called off. A late intervention can still surprise the attackers. No automatic diversion to a wagon is implemented. Scripted rehearsals retain their staged starting forces.

**Question for play.** Can one ruler intercept a column while the other finishes a quest? Which investment lets both rulers leave town, and what could they lose if they misjudge the warning? [Test conditions and remaining questions](docs/campaign-recovery.zh-CN.md)

### IV.5.3 · The rival marches

Previous playable checkpoint `a95dbd1`.

**Local playtest.** In the last shared campaign, even a lone traveller rarely saw the rival army. The [king](src/game/practice.ts) now protects supply towns and regroups between expeditions. When the rear is safe, look for the king alongside the marshal. [A failed expedition](src/game/rivalCampaign.ts) can try again after two levy periods if there is a paid army ready. Keep the opening truce, real travel, wounded veterans, home defense and the full pause after a conquest.

**Question for play.** Did an approaching army change either ruler’s plans? Did a defended town, a relief order or an intercepted convoy make a visible difference? [Controlled comparison](bench/rivalPressure.ts) · [Test conditions and limits](docs/campaign-recovery.zh-CN.md)

### IV.5.2 · Hunters on the road

**Local playtest.** Travelling alone felt safe even when the two rulers split up. Existing wolf packs and drakes now [hunt along roads](src/game/roadHunts.ts) between their duties at the den. A pack can cross a traveller's path, lose members and retreat. Approaching the den calls its hunters back. Solo, shared and separate kingdoms use the same routes for a given seed. The smaller legacy map keeps its old rules.

**Question for play.** Did you change course on the way to a second town, a ford or a forge? Did you have time to choose? Compare both seats with **P → Export log** and [the five reference seeds](bench/roadHunts.ts). Geography and time near a hunter cannot tell us whether the encounter mattered.

### IV.5.1 · Reconstruct a campaign

**Local diagnostics, unchanged balance.** Follow an ordinary journey through the first two towns, coronation, rival campaigns and the mountain crossing. Compare solo, co-rulers travelling apart, co-rulers fighting together and separate kingdoms. The host records recruitment, mobilization checks, column stages, individual rosters in a shared kingdom and changes of scene. A guest exports their own view. History follows local saves from the first recorded tick. Run `node scripts/review-journal.mjs game.json` to summarize a download.

**Next experiments under consideration.** Follow the same company from a normal defence into a raid or siege. Check whether the second company can reach a two-front operation before the rival falls. The aftermath of victory remains open. Keep farming, strong rewards and independent play. Compare one change at a time against the preserved baseline. Mobile work is deferred. Chapter V remains a design direction while we test whether ordinary journeys produce decisions worth remembering.

The original **Unknown World** builds established the foundations. Build 1 clarified the first town and early rewards. Build 2 connected teachers, workshops and recruitment. Build 3 gave the council a civilization choice at coronation. Build 4 brought enemy expansion, world threats and conquest into focus.

The numbered experiments below form a separate series. Append the query to the development URL from [Play locally](README.md#play-locally). Each checkpoint stages a mechanic. Test the natural journey in Solo as well.

| Experiment | What the prototype lets us test | Local start |
| --- | --- | --- |
| 1 · Kingsford | Personally lead 120 soldiers against 120 rivals and watch reserves arrive. | `?world=ford` |
| 2 · Call the banners | Leave troops at home, muster them on the road or bring everyone. | `?world=banners` |
| 2.1 · Siege command | Direct troop types, concentrate on one target and use a breach. | `?world=assault` |
| 3 · The rival marches | Intercept a rival army or defend and recover a threatened town. | `?world=invasion` |
| 4 · Feel the growth | Earn deeds, increase health and stamina caps, and discover gear that changes attacks. | `?world=growth` |
| 5 · A kingdom that lives without you | Choose between a traveling companion and a captain who develops a town. | `?world=aldric` |
| 6 · The town remembers | Train a successor, recall Aldric and watch Ashwick continue his work. | `?world=ashwick` or `?world=homecoming` |
| 7.1 · Living settlements | Watch residents initiate projects without a captain. Ask who started them, what happened and who benefits. | `?world=settlements` |
| 7.1b · Who takes over? | Follow an apprentice in a resident-run refuge and another in a captain’s archery yard. Return after the handoffs. | `?world=apprentices` |
| 7.1c · Save and return | Leave while a pupil is learning. Resume the same campaign, see the handoff, save again and return. | Solo or `?world=apprentices` |
| 7.2 · A connected kingdom | Watch real soldiers bring aid from one town. Send a patrol to reopen the way from another. | Solo or `?world=connected` |
| **7.3 · The People Who Made History** | Let a veteran protect the Frosthaven road while you lead elsewhere. | Solo after 8.8 or [The People Who Made History](http://127.0.0.1:5319/?world=history) |
| 8.1 · Beyond the Mountain Pass | Take your soldiers beyond the kingdom, defeat the Last Forgemaster and decide which town inherits the forge. | [Original starting roster](http://127.0.0.1:5319/?world=pass) on the current map |
| 8.2 · The Liberation of Frosthaven | Choose a crossing, rescue the smiths and open a supply road to your new forward base. | Solo after coronation or [Frosthaven](http://127.0.0.1:5319/?world=frosthaven) |
| 8.3 · The Kingdom Behind You | Leave captains in charge, read their letters and find the travelers they protected when you get home. | Solo after coronation or [The Kingdom Behind You](http://127.0.0.1:5319/?world=letters) |
| 8.4 · The Frozen Citadel | Equip an army in Frosthaven, break Skadi’s defenses and awaken Forgeheart in battle. | Solo after liberating Frosthaven or [The Frozen Citadel](http://127.0.0.1:5319/?world=frozen) |
| 8.5 · A Land Worth Exploring | Discover routes, listen to local stories and decide which leads are worth following. | Solo on a new crossing or [A Land Worth Exploring](http://127.0.0.1:5319/?world=explore) |
| 8.6 · Beneath the Mountain | Take companions below Ember Mine and trust a captain with the army above. | Secure the mine before the siege or [Beneath the Mountain](http://127.0.0.1:5319/?world=beneath) |
| 8.7 · A Worthy Adversary | Draw Skadi’s soldiers away from the gate and cut her arrow supply before the siege. | Solo on a new crossing or [A Worthy Adversary](http://127.0.0.1:5319/?world=skadi) |
| 8.8 · A New Frontier | Open a trade route, welcome a new resident and revisit a growing Frosthaven. | Solo after placing the ancient forge or [A New Frontier](http://127.0.0.1:5319/?world=frontier) |
| **9.1 · The Rival Kingdom** | Trace enemy knights to a forge, cut its iron supply and face the army the rival can still afford. | Solo after coronation or [The Rival Kingdom](http://127.0.0.1:5319/?world=westforge) |
| **9.2 · The War on the Roads** | Ambush a guarded iron shipment and see how many knights the rival can field. | Solo after coronation or [The War on the Roads](http://127.0.0.1:5319/?world=convoy) |
| **9.3 · Captains at War** | Entrust a supply route to a veteran while you besiege another settlement. | Solo with a living standard bearer and a known convoy or [Captains at War](http://127.0.0.1:5319/?world=captains) |
| **9.4 · An Enemy With a Name** | Recognize a returning rival and counter what she learned from fighting you. | Solo during a rival invasion or [An Enemy With a Name](http://127.0.0.1:5319/?world=marshal) |
| **9.5 · Captains Take Initiative** | Keep leading your siege while two distant fights unfold and decide when to take over. | Solo after coronation or [Captains Take Initiative](http://127.0.0.1:5319/?world=initiative) |
| **9.6 · Know Your Enemy** | Recognize a rival officer, anticipate his next deployment and choose where to ambush his wagon. | Solo after encounters on a supply route or [Know Your Enemy](http://127.0.0.1:5319/?world=rurik) |
| **9.7 · A War on Many Fronts** | Draw defenders to your battle so a captain can take another settlement. | Solo with a veteran and a known rival town or [A War on Many Fronts](http://127.0.0.1:5319/?world=diversion) |
| **9.8 · The Standard Must Stand** | Recognize the soldier who takes command and watch them decide whether to fight on. | Solo with a veteran lieutenant on a siege or raid, or [The Standard Must Stand](http://127.0.0.1:5319/?world=standard) |
| **9.9 · Brothers in Arms** | Recognize and command a company across generations of captains. | Solo after coronation with a veteran and sworn ranks, or [Brothers in Arms](http://127.0.0.1:5319/?world=brothers) |
| **9.10 · In Their Memory** | Come home to a lowered company banner, read the names of those who fell and leave flowers for one of them. | Solo after a company suffers losses, or [In Their Memory](http://127.0.0.1:5319/?world=remembrance) |
| **9.11 · Through Their Eyes** | Follow a person or a company through a live battle and its aftermath. | Solo overworld via **N → Watch army**, **P → Legion** or [Through Their Eyes](http://127.0.0.1:5319/?world=eyes) |
| **9.12 · The Price of Victory** | Reinforce the survivors, rebuild a strongpoint and face a counterattack. | Solo company siege or [The Price of Victory](http://127.0.0.1:5319/?world=price) |
| **9.13 · Banners of the Enemy** | Recognize an enemy company by its banner, surviving veterans and history under successive captains. | Solo rival forces or [Banners of the Enemy](http://127.0.0.1:5319/?world=stags) |
| **9.14 · The Great Offensive** | Lead the main army, trust a captain with a second siege and send another to intercept relief or reinforce you. | Solo · P → Legion with two companies and two known rival towns or [The Great Offensive](http://127.0.0.1:5319/?world=offensive) |
| **9.15 · The Turning of the Tide** | Pursue a retreating rival, protect both gains or regroup after losing a flag. | Solo after two rapid captures or [The Turning of the Tide](http://127.0.0.1:5319/?world=tide) |

## Current test · Campaign Integration Playtest — From Wanderer to King

Start alone. Rescue someone, take a pledge and see who keeps the home front running as you travel. Try returning to the same world across sessions. In co-op, split the work and compare what each player saw. The host can save the campaign and invite the other captain back. A change of treaty in separate kingdoms does not restart the world.

Record how a company earns a second standard, which rival towns remain worth fighting over and whether each command explains its limits. Compare a natural campaign with the staged experiments below. Track what the rival actually achieves while you are away, including failures to expand. The playtest carries no new experiment number.

## Previous test · 9.15 — The Turning of the Tide

[Play the aftermath](http://127.0.0.1:5319/?world=tide) in Solo. This checkpoint starts with both flags won. It stages the survivors so you can try different responses from the same position. [9.14](http://127.0.0.1:5319/?world=offensive) still begins before the two attacks.

**Your decision** — Noll has 16 Mountain Guard at Westforge. You’re at Sunder with 37 troops and Iris’s 16 Star Hunters. Give Iris **1 · Guard Westforge**, **2 · Guard Sunder** or **3 · Ride with me**. Click a captain’s name to pin the live view while you fight. **P → Legion** shows the current order, both garrisons, the rival’s last observations and where it committed. You can redirect Iris. A direct map order takes precedence.

- **Wait at Sunder** and pin Noll. Watch Bryn’s Iron Hawks fall back to Bramble, recruit and send riders to check the roads. When the march warning appears, decide whether to ride north or send Iris.
- **Leave Sunder empty.** Send Iris to Westforge and ride north with the main army immediately. If scouts find the gap, they can turn the attack south. After a loss, **P → Legion → Regroup** sends your field troops and available reinforcements to the remaining flag. Ride there and use **1 · Follow** to lead them again.
- **Pursue the survivors.** Ride east across the bridge. Threaten Bramble before its draft to deny recruits. Fighting at the rally point delays departure. Taking the flag breaks the rally. A column already on the road has paid for the march.

**What changes in the world** — The [rally](src/game/tide.ts) draws from living troops after setting aside a reserve. Stragglers must reach the flag. Local volunteers use the [existing economy](src/game/rivalEconomy.ts) and cost population and food. The rival needs at least 12 troops at the rally point and one provision per eight soldiers, rounded up. Riders can be intercepted. The commander weighs the last strength seen, the hero’s presence and distance, estimating the defense where scouts failed. The [invasion](src/game/rivalCampaign.ts) must march, breach defenses and take a real flag. Survivors can occupy it. Deaths, lost production, orders and campaign history persist through save and resume. **P → History** collects the counteroffensive reports.

**Ordinary Solo** — After founding, taking two rival towns within three minutes can trigger a rally if the rival has an available field force, a known safe town and a free invasion slot. An active offensive or relief column gets to finish first. One pair of losses can trigger only one response. The checkpoint shortens preparations and starts just before a draft. In ordinary play the commander allows at least 42 seconds and a draft opportunity. There is no free replacement army. This experiment tests one counterattack against one of the lost towns.

**Observed runs** — With the main army at Sunder, 44 returning soldiers and four Bramble recruits spent six provisions to march on Westforge. When the main army and Iris rode north, scouts saw zero defenders at Sunder and the rival took it back. In a third run an early attack at Bramble stopped that town’s draft. These are individual outcomes.

**Playtest** — Does winning both towns still feel valuable when you see how the enemy rebuilds? Can you tell why it chose a target and do something about it? The next planned step is a [full campaign playtest](#planned-experiments) before Chapter V.

## 9.14 — The Great Offensive

[Launch the two attacks](http://127.0.0.1:5319/?world=offensive) in Solo. The opening map pauses the battle until you give Iris her orders. [9.13](http://127.0.0.1:5319/?world=stags) still opens the earlier Black Stags rematch.

1. **You · Sunder.** Ride east with 103 troops. Let your foot soldiers catch up and press **3** near the defenders. Fight for the flag. Follow, Hold and Charge leave your captains in command of their companies.
2. **Noll · Westforge.** Both plans send the 29-strong Mountain Guard, including three rams, against the northern town. The survivors can stay to defend a captured flag. If Noll falls, look for the next standard bearer.
3. **Iris · Star Hunters.** Choose **1 · Cut off relief** to contest a crossing and then join the main attack. Choose **2 · Reinforce me** to bring 16 troops toward Sunder from the north and leave the road open. Reopen **P → Legion** to redirect Iris while the road is still in play, or call off both attacks. A direct map order takes precedence.
4. **Watch the other front.** Click a captain in the field report to pin a live inset while you fight. **Watch** follows the company in fullscreen. **Esc** returns to your character. Check **P → History** for the battle reports and the outcome at each flag.

**Rival response** — Sunder starts with 88 defenders, Westforge with 12. Bramble has one reserve of 30. The rival [weighs visible threats against local defenders](src/game/offensiveRelief.ts), spends provisions and sends that column to one town. Your scouts must see it to report it. Try holding back until Noll reaches the walls. The same reserve can head north instead. Calling off your attack leaves the enemy order intact.

**Ordinary campaign** — After founding a kingdom, open **P → Legion** with two companies and two known rival towns, including one the siege captain can attack. The [plan](src/game/offensive.ts) pairs a nearby siege target with another town for you. It needs two free squads, 12 soldiers for the siege, six for the supporting company and 12 for your main force. The rival draws from available soldiers near a base. It can run short of troops or food. Save and resume keeps both fronts and the reserve in motion.

**Observed comparison** — On the same approach to Sunder, Iris intercepted the reserve and nine of its 30 soldiers were left when it reached the town. Both flags fell to our side. On a second run Iris joined our line, all 30 reserves reached Sunder and both attacks failed. These outcomes depend on the fighting. The rival coordinates a defense here. An independent rival offensive against two of your towns remains open.

**Playtest** — Can I tell which captain needs help in time to intervene while leading my own charge?

## 9.13 — Banners of the Enemy

[Start 9.13](http://127.0.0.1:5319/?world=stags) to meet the Black Stags twice. [9.12](http://127.0.0.1:5319/?world=price) keeps the earlier fight against Rurik.

1. Choose **1 · Send & watch**. Find Rurik’s white antlers across from Noll’s red standard. Watch the top of the screen when a captain falls. The game only blames a company if your side sees one of its soldiers deliver the killing blow.
2. Stay with the Guard after the square changes hands. While Ashwick sends relief, the surviving Stags can retreat to Sunder. Their lieutenant can bring the same standard back with veterans and replacements. Look for the antlers as the enemy forms up outside the town.
3. On a second run, press **Esc** and ride east with Iris during the warning. Decide whether to hit the Stags before they assemble or help Cedric hold the flag. **2 · Send only** lets you play from the start.
4. Compare **P → Legion** with **P → Rival → Scout reports**. The [enemy record](src/view/enemyBook.ts) shows known commanders, confirmed losses and witnessed encounters. The veteran count includes only returning soldiers your side has spotted from the first fight. **P → History** keeps the reports in order.

**In ordinary Solo** the [Black Stags, Iron Hawks and Ash Wolves](src/view/enemyHeraldry.ts) form from actual town guards, invasion troops and iron wagon escorts. Each keeps a home and a [roll of soldiers and captains](src/game/enemyCompanies.ts) across orders and saves. The Stags can regroup before a [counterattack](src/game/counterattack.ts). A soldier has to reach their captain to join the company during that muster. A fresh recruit taking a dead soldier’s place never inherits their service. Scouts have to see a successor before the journal changes the captain’s name.

**Checkpoint setup** — Noll starts with 2 HP. Rurik stays to fight, while his lieutenant holds the east exit with a small reserve. The opening positions favor a handoff on both sides. The killing blow, survivors and outcome depend on combat.

**Observed run** — A Stags archer killed Noll. Cedric took Westforge after Rurik fell. Edda returned with four veterans from the first fight, including herself. Cedric held the flag. Did you recognize the Stags in time to intervene?

## 9.12 — The Price of Victory

Leo wanted to see Cedric rebuild the Mountain Guard and defend the ground Noll died taking. **9.11** still plays the original handoff. [Start 9.12](http://127.0.0.1:5319/?world=price) to carry the same battle into the defense.

1. Choose **1 · Send & watch** and stay with the red standard. Noll starts badly wounded. Rurik has orders to fall back when wounded. The outcomes depend on the fight. If Noll falls and Cedric reaches the standard, watch the new captain take command.
2. After the flag turns, the survivors stay in Westforge. Ashwick can raise a relief column. Select **Watch the recruits** to follow one volunteer on the road. The view returns to the flag when supplies arrive. **Back to the flag** returns early. The first supplies to arrive treat nearby wounded and let residents prepare repairs. Watch the ruined bastion when the approach is safe. Each recruit who reaches the flag joins the Guard under its current captain.
3. **Esc** returns to your hero. Ride east with Iris to help, or pin the company and fight elsewhere. **2 · Send only** lets you compare automatic coverage. A distant defense can open a live window during the approach and stay on screen through the result. Try **P → Legion → Recall the Guard** during the relief march on another run. The enemy keeps its orders.
4. Check **P → History** for the campaign reports and **P → Legion** for both generations, the new soldiers, losses and battle honours. Visit Ashwick’s memorial afterward. The original roll remains separate from casualties in the defense.

**In ordinary Solo** the same response follows a successful independent siege led by your primary company. The [relief column](src/game/occupation.ts) depends on an allied, safe home, spare households, army capacity and a free squad. The town sends up to eight recruits toward a strength of 24 soldiers, leaving at least eight residents at home. Recruits can be intercepted. The relief crew needs supplies, time and safe access to restore one strongpoint. Ordinary repairs can still happen independently. The [counterattack](src/game/counterattack.ts) needs a living, available rival officer, food, a squad and troops beyond the reserve. The rival can lose its rally point. Ownership still follows the physical flag. Survivors resume their duties after the operation.

**Checkpoint differences** — Ashwick starts with extra households. The rival can commit up to 44 troops and gets 55 seconds to muster after capture. Ordinary campaigns allow up to 28 and 90 seconds. Actual force sizes depend on the reserve. The march adds travel time.

**Local playthrough** — With seed 351, Cedric inherited 14 soldiers and three rams. Seven new soldiers arrived from Ashwick. Rurik returned with 37 troops. Westforge held with 20 soldiers left. Recalling the Guard while relief was on the road let the rival retake the flag. The whole checkpoint took about 90 seconds, but the final clash lasted only a few seconds. Can you spot Rurik’s approach early enough to decide whether to intervene?

## 9.11 — Through Their Eyes

Leo wanted to stay with a captain after the little window disappeared. At Westforge, Cedric could take command a tenth of a second before the siege ended. [This checkpoint](http://127.0.0.1:5319/?world=eyes) keeps 9.10’s battlefield, soldiers and stakes.

1. **Send & watch with 1.** Watch the red standard all the way from camp. The battle runs live. If Noll falls, look for the lieutenant moving toward his banner. If Cedric succeeds, the camera follows him through the capture and beyond. Use the wheel to zoom and **← / →** to switch forces.
2. **Follow Noll only.** Try the same battle again and select this button before the breach. If he falls, the camera stays at his last position. Choose **Follow Cedric** once he takes over. Click a friendly soldier to follow them directly. A new recruit in the same roster slot cannot inherit the camera.
3. **Pin view** to return to your hero with a live window above the minimap. **Watch** expands it again. **Command / Tab** pauses the battle for orders. **Esc** exits fullscreen. Your hero stays in the world and taking damage returns the view to them. Ride north from camp to see Ashwick’s memorial after the siege.
4. **Send only with 2** on a fresh start. Watch when the automatic window opens, which moments you catch, and how long the result stays visible. Pin it to keep watching while you act elsewhere. **×** dismisses the report.

In ordinary Solo, open **N → Watch army** or select a company in **P → Legion**. Expand **Roster** and choose a soldier by name. The camera is local to the current session. Existing town and wagon views still work. Enemy sightings respect fog of war. The mountain expedition retains its own surface camera while overworld battles are suspended.

[Automatic coverage](src/view/initiativeFront.ts) waits for distant contact. The first engagement gets up to 18 seconds. A new development such as a breach turning into a capture, a sighted rival or a handoff can keep the view open for another eight seconds from that moment. A result stays for five seconds when available. A higher priority emergency can take over. Only the player opens fullscreen or pins a view.

## 9.10 — In Their Memory

Leo wanted to return to Ashwick and see what losing Noll and his soldiers meant to the town. In the [checkpoint](http://127.0.0.1:5319/?world=remembrance), 23 soldiers and three siege rams have come from Ashwick. The starting roll is in the Mountain Guard’s company record. The siege decides who comes home.

1. **Send the Guard with 1.** Watch the live dispatch. If Noll falls and Cedric takes the standard, look for Cedric’s own words when you get home. Ride east with **D** if you want to intervene.
2. **Return to Ashwick.** From the starting camp, ride north with **W** once the siege ends and the trail appears. Look for the lowered red banner and candles south of the gate. Press **F** to read the roll. Match the names and roles to the soldiers you sent.
3. **Choose whom to remember.** Use the mouse or arrows and press **F** to lay flowers for one person on this roll. **Esc** leaves the choice open. You can revisit the stone, read older rolls with **PgUp / PgDn** and see the flowers you left. Find the resident who keeps the roll under **B → Ashwick → Residents**. Their words change with your choice.
4. **Try 2 · Lead both** on a fresh start. Lead the Guard and the Star Hunters east and press **3** to charge. Compare the company records in **P → Legion**. If everyone survives, the town raises no memorial.

In ordinary Solo, each of your companies sends its losses to its own home town. A siege or road detachment reports when its order ends. Other losses near the same town or on the road are grouped after a lull. **P → Trails** can guide you home. The visit is optional and gives no combat bonus. Siege engines are excluded. A medic saving the same soldier corrects the roll. A new recruit taking their place leaves the original name intact.

The battle, names, witness, succession and dedication survive save and resume. Earlier saves begin recording new losses from this build onward. The old totals cannot identify soldiers who fell before the update. The [9.9 checkpoint](http://127.0.0.1:5319/?world=brothers) keeps its original opening orders.

## 9.9 — Brothers in Arms

Leo wanted a military company to have a life beyond its captain. The [checkpoint](http://127.0.0.1:5319/?world=brothers) starts with 26 Mountain Guard from Ashwick and 16 Star Hunters from Redwake. The Guard held Frosthaven with Noll. Eight Hunters served under Rowan before Iris took command. These are starting memories. The battle at Westforge plays out live.

1. **Send the Guard with 1.** Watch their red mountain banner above the minimap. Wounded Noll has used his Last Stand. If he falls, Cedric needs to reach the standard. Stay with Iris or ride east with **D** to help. **P → Rival** still lets you recall a detachment.
2. **Lead both with 2** on a fresh start. Pick the violet Star Hunters from **All troops** or **Tab** and press **2** to hold them back. Lead the Guard east. Select the Hunters again and call them forward with **1**. **3** charges and **0** selects every available field soldier. An independent detachment stays on mission.
3. **Read the colours.** Look for the same crest on the soldiers, the captain’s standard, the troop picker and live dispatch. White stitches mark changes of command and gold studs mark victories, up to three of each. Open **P → Legion** and expand a battle entry. Compare the returning soldiers, earlier captains and losses with the starting roll. **P → History** keeps the siege dispatches.

In ordinary Solo the founding company forms after coronation when the standard bearer gathers seven free sworn soldiers, including a veteran. A victory gives another proven soldier a chance to lead eight or more unassigned troops nearby. Up to four companies can form. Recruits from home can fill gaps when they reach the ranks and learn the company drill. A replacement in a dead soldier’s slot has to earn a place. No new roster management is required.

The founding standard keeps the existing independent siege, ambush, horn and recovery rules. Other companies follow your field orders and can pass their own colours to a nearby survivor, favouring veterans. A company with no survivors stays in the record. Captures, successful defenses and seized convoys count when at least two of its soldiers are present. If the flag changes hands while the captain’s banner is down, the soldiers earn the honour. The record saves the full succession, lifetime totals, first victory and eleven most recent victories. This first pass gives persistent companies to the player’s army. Rival watches keep their 9.8 succession rules.

## 9.8 — The Standard Must Stand

Leo wanted the loss of a captain to matter to the soldiers who knew him. In 9.7 the Legion could pass down the banner, but the old captain’s siege ended the instant he fell. In 9.8 an eligible survivor can keep the same detachment together and make a decision under fire.

1. **Meet Cedric.** In the [checkpoint](http://127.0.0.1:5319/?world=standard), Noll is wounded and has already used his Last Stand. The healers ride with you. Lieutenant Cedric, a shield guard who fought beside Noll at Frosthaven, is in the second rank behind a ram. The checkpoint supplies this history. Both men can survive or fall.
2. **Draw out Rurik.** Choose **1 · Wait for Rurik**. Ride south with **S** for about a second and a half and press **3** at Sunder to charge. When Rurik arrives, press **1** to regroup and fight him. Look above the minimap for the siege. You can also order an immediate attack with **2** in the briefing or recall the detachment from **P → Rival**.
3. **Watch the standard.** If Noll falls, the soldiers rally where he fell. Cedric must be alive, still assigned to this force and close enough to claim the banner. The live reports follow him through the handoff. A shield officer can rally the ranks before resuming the assault. If most of the square is secured the new captain presses on. Heavy losses, nearby enemies or wounds can make retreat the better choice.
4. **Check who returned.** **P → History** records the fall, handoff, decision and outcome. **P → Legion** records the line of command and inherited drills. A retreat can save the next captain. A victory still requires the usual flag capture. Compare the same diversion with a healthy Noll in [9.7](http://127.0.0.1:5319/?world=diversion).

### Succession in ordinary Solo

- A [sworn soldier](src/game/legion.ts) can qualify through merit, rescues, a last stand or military service beside the captain with some merit. The lieutenant has a name and double chevron before the captain falls. No appointment is required.
- A lieutenant on a [siege](src/game/captainSiege.ts) or [caravan raid](src/game/captainRaid.ts) gets one opportunity to [recover the standard](src/game/fieldSuccession.ts) during the operation. The same troops, casualties and objective carry over. Reassignment, recall and the player's own recovery of the banner take precedence. Without an eligible heir, the independent mission ends and the normal banner recovery rules apply. Save and resume preserves the handoff.
- A [rival watch](src/game/rivalRelief.ts) responding to a crisis can also pass command to a nearby veteran. That officer can press on or bring the survivors home. Scouts must witness both the fall and the succession to report who replaced whom. Personal rivalries stay with their owners.

## 9.7 — A War on Many Fronts

Leo wants to occupy Rurik personally while Noll wins a siege elsewhere. The [checkpoint](http://127.0.0.1:5319/?world=diversion) stages two companies on separate approaches. Rurik starts with a real watch at Westforge. Sunder has its own guards. No relief or capture is ordered in advance.

1. **Set the condition.** Choose **1 · Wait for Rurik** in the paused briefing. Noll holds outside Westforge with 26 troops including three rams. If you stay put, he waits. Use **P → Rival** or **Tab → Army** to change the order or recall him.
2. **Draw the watch south.** Ride toward Sunder with **S** for about a second and a half. Press **3** near the village to charge. Stay near the approach. Rurik can bring up to 16 guards south if he sees enough danger and can spare the troops.
3. **Fight your own battle.** When scouts spot Rurik well away from Westforge, Noll marches automatically. Watch your back. Press **1** in the field to regroup and turn to meet Rurik. Your field orders leave Noll’s company alone. If Rurik stays home or turns back unseen, **P → Rival → Strike now** lets you take the risk yourself.
4. **Watch the flag.** Use Watch to follow the march. The automatic view covers the assault and capture. The attackers must reach the square and hold it under the usual settlement rules. Rurik can receive word of the siege and ride back. If Noll falls at the flag, soldiers still in the square can finish taking it. Check **P → History** for the sequence and losses, then **P → Rival** for the change in supplies.
5. **Compare.** Restart and choose **2 · Strike now**. Leave Sunder alone. The same force now faces the entire watch. If Noll sees a strong defense, he can lead a fighting retreat and report losses once the company regroups. He can still fall under fire. The forge only stops supplying the rival if it actually changes hands.

### Independent sieges in Solo

- After coronation, a living standard bearer can take **12–30** available troops, including the captain, to a known rival settlement with a capture flag. Nearby siege engines and a medic get priority. Guards, companions, workers and troops already committed elsewhere stay on their own orders. One veteran cannot raid a wagon and lead a siege at once.
- Choose a target in **P → Rival** or **Tab → Army**. Strike immediately or wait at the current position for scouts to see the target’s captain away. The conditional order is available for forges and known watch posts. An escort on the road can also create the opening. The [rival watch](src/game/rivalRelief.ts) reacts to threats it can detect. It can refuse an alarm if needed at home.
- Save and resume preserves both columns. A direct map order takes precedence. Survivors resume their earlier duties on recall or withdrawal. In 9.12 a successful Solo company stays to defend the flag before returning. Taking a supplier cuts future shipments and recruitment there. Wagons already on the road still matter.
- **The risk goes both ways.** If rival scouts see a strong garrison and later see it depleted, [Vaska can favor the exposed town](src/game/rivalCampaign.ts) while you handle another crisis. The rival still needs an available army, provisions and a valid war season.

**Playtest question** — Did the sighting change how you fought at Sunder? Was there a point where you considered leaving your battle to help Noll?

## 9.6 — Know Your Enemy

Leo wants another encounter with Rurik to feel different because of what happened between him and Noll. The [checkpoint](http://127.0.0.1:5319/?world=rurik) supplies two past defeats. The third shipment starts at Westforge with eight guards, Noll commands sixteen including himself, and Rurik can draw a patrol from the forge watch. All three groups still have to reach the fight.

1. **Read the road.** The briefing opens paused. Press **D** for past encounters. Compare the gold cross and cyan chevrons on the road to Sunder. Rurik decides where to deploy from his own record, without reading your order.
2. **Give Noll a target.** Press **1** for the old bend or **2** for downstream. Ride west with **A** and charge Bramble with **3** on the field. The live view follows Noll’s fight. You can recall him from **P → Rival** or **Tab → Army**.
3. **Check the result.** Reopen **P → Rival**. A prediction becomes a confirmed tactic only when scouts see the officer. You can take the iron without discovering his position. Compare the next draft and stay for another shipment, or restart the checkpoint and try the other ambush.

### How the rivalry develops in Solo

- An encounter belongs to the officers and the supply route. A surviving rival can ride with later wagons. After losing two loads to the same raider near the same crossing he can post a guard there early. A successful ambush elsewhere can draw him back to close escort. A new commander starts with a clean record.
- A deployment still costs real guards. Danger at home, a short garrison or a committed squad can upset a prediction. The usual standing order remains available in Solo. When a familiar bend lies ahead, use the labeled one-wagon orders in either command panel. A downstream ambush requires enough road beyond the crossing.
- The [encounter record](src/game/rivalry.ts), [officer briefing](src/view/rivalryText.ts) and active orders survive save and resume. Passing a quiet wagon or recalling before contact adds no battle. The [9.5 checkpoint](http://127.0.0.1:5319/?world=initiative) still begins with the first encounter.

**Playtest question** — Did recognizing Rurik change where you sent Noll? Could you explain the next deployment from their history and tell what the scouts actually saw?

## 9.5 — Captains Take Initiative

Leo wants both kingdoms to handle trouble on their own while he leads the main army. The [checkpoint](http://127.0.0.1:5319/?world=initiative) starts east of Bramble with an ambush already ordered. The captains decide how to respond once the world starts moving.

1. **Lead the siege.** Ride west with **A** for about three seconds. Press **3** to charge the east gate. Keep your rams alive. Follow, Hold and Charge affect the main army while the two distant squads keep their assignments.
2. **Watch the road.** Noll and 15 soldiers are after an iron wagon. Rurik can leave Westforge with part of its guard. Only rescuers who reach the wagon can interrupt its capture. A saved shipment still has to reach its depot to pay for knights.
3. **Watch Redwake.** Six sentries face an orc column. Aldric can lead up to 16 from Ashwick, including himself. He must leave a watch, and he can turn back if home comes under attack. Try **Tab → Army → Hold your post** early on a second run and compare who controls Redwake afterward.

### Standing orders in Solo

After coronation, appoint a town captain and use **Tab → Army**. A standing order belongs to the post. The panel shows who stayed home, who marched and why a captain declined a call.

| Order | What changes |
| --- | --- |
| Hold your post | Recall the relief squad, defend home and report nearby threats. |
| Protect the region (default) | Help nearby friendly towns. Keep up to five extra soldiers available when sending automatic reinforcements. A manual call can still take these volunteers. |
| Take initiative | Also clear a blockade on this town’s reinforcement route. Raiding enemy shipments still requires a separate order for a veteran. |

**Try a road patrol.** In [A Connected Kingdom](http://127.0.0.1:5319/?world=connected), Mara starts on **Hold your post** so the original manual patrol remains available. Switch her to **Take initiative** in **Tab → Army** and watch her lead a patrol from Redwake. The road can reopen without a second order.

Both sides [weigh alarms, distance, available squads and visible opposition](src/game/initiative.ts). The [rival watch](src/game/rivalRelief.ts) comes from real soldiers at a supplier. A convoy escort, a rescue and an invasion cannot spend the same troops. Each kingdom can run one local response at a time alongside existing operations. Wounds, losses and travel time matter. Survivors resume their posts unless they received newer orders. Calling everyone takes priority over local duties.

### Following a distant fight

- **Stay in the field.** Side notices announce departures and results. The [live view](src/view/initiativeFront.ts) above the minimap follows one engagement at a time. Town defense takes priority over a routine ambush. Scouts report a rival’s last sighting when contact breaks.
- **Intervene.** A captain in danger can call for help above the battle. Choose **Watch** for fullscreen, **Pin** for a continuing live report, **Command** to pause on the squad, or **×** to dismiss. In **Tab → Army**, select the squad for new orders or recall it without changing the post’s standing order.
- **Look back.** **P → History** keeps [dispatches and results](src/view/roadFeed.ts). **P → Legion** includes recent relief actions. Saves preserve the officers, orders, participants and their duties. Mountain expeditions still suspend overworld battles and wagons.

**Playtest question** — Could you stay at Bramble, explain why each captain acted and recognize the moment a fight needed your help?

## 9.4 — An Enemy With a Name

**Crowded battles.** Troops in the field, in the pass and underground keep their normal size. Leo found that identical reinforcements could look stronger than troops already fighting. The campaign keeps depth ordering, subtle fading around the player, clearer health indicators and quieter spell effects. Combat spacing stays unchanged so soldiers can still mass against one wall or boss.

**Clash of Titans.** [Hold Westforge](http://127.0.0.1:5319/?world=titans), [Break the gate](http://127.0.0.1:5319/?world=titanSiege) and [Reinforcements](http://127.0.0.1:5319/?world=titanRelief) each field more than a hundred troops per side. In the last scenario, watch nine shield soldiers march from the lower left into the fighting. Press `\` to compare the updated campaign visuals with the original layering, labels and effects. Both views preserve the same soldier sizes, orders and combat rules.

Leo wants a rival commander who remembers earlier battles. In the [checkpoint](http://127.0.0.1:5319/?world=marshal), Marshal Vaska approaches Ashwick from the east with 24 soldiers. Repel the first attack and she calls up to 40 survivors and reserves about 12 seconds later. Losing the town ends the exercise early. **P → Rival** pauses the fight and shows her orders, the town, her losses and what she remembers.

| First encounter | Vaska’s response | Try on the return march |
| --- | --- | --- |
| **2 Hold** and defend the road | She masses archers and orders volleys against the line. | Leave the marked ground and close the distance. |
| **3 Charge** and meet her column, then **1 Follow** to regroup | Pikes brace in front of her bowmen. | Hold back, shoot from range or go around the line. |
| **1 Follow** and let archers land most of the opening hits | One wing sweeps around toward the archers’ position. | Move the bows once she commits and screen them with infantry. |

**What she can learn.** Vaska judges the first ten seconds of hits on her column. Soldiers under Hold or Charge demonstrate that order. Otherwise she sees ranged attacks, a sortie on the road or a defense close to town. A battle without contact teaches her nothing. The journal keeps past engagements. Her next plan comes from the most recent one she could read.

**Counterplay.** The raven banner identifies her mounted command post when it comes into view. Reach it yourself or get troops close to make her withdraw. Her soldiers continue toward the flag. The opening maneuver also ends after 12 seconds if it runs its course. You can drive Vaska away, but she can survive to lead another campaign.

**In Solo**, the [regular invasion](src/game/rivalCampaign.ts) still needs a safe season, provisions and available soldiers. Vaska drills troops at muster and commits to her plan before marching. The next attack can hit a different settlement. Saving preserves her memories, the current exchange and any maneuver in progress. Earlier checkpoints retain their original rules.

**Playtest question** — Could you tell what Vaska had learned from your last encounter, and did that change how you led the next fight?

## 9.3 — Captains at War

Leo wants to lead the main army elsewhere and see Noll win an ambush on his own. The [checkpoint](http://127.0.0.1:5319/?world=captains) puts 66 soldiers with you east of Bramble and 16 with Noll near Westforge. The first iron wagon is already moving.

1. **Delegate.** Press **P** to pause on the Rival page. **1** assigns Noll to raid successive shipments on the Westforge–Sunder road. **2** orders just one interception. You can also let the wagon through. The Rival page and **Tab → Army** both show the commitment and let you recall the detachment.
2. **Lead the main army.** Ride west with **A** for about three seconds. Stop outside the east gate and press **3** to charge. Let your rams breach the walls, then push through to take the flag. Follow, Hold and Charge leave the raiders on assignment. Selecting their squad directly lets you intervene.
3. **Watch the other front.** Look for Noll’s battle above the minimap. **M** shows his location and interception point. His troops have to reach the road, fight the escort and hold the wagon under the same rules as a personal raid. The report names the captain and survivors. A raid you help win counts separately from an independent victory.
4. **See what changed.** Check **P → Rival** after the first draft at about 45 seconds. The result accounts for stored iron and the number of soldiers actually raised. Compare the next escort with Noll’s remaining troops. **P → History** records decisions and **P → Legion** shows his record. Press **3** in the Rival journal to recall him.

**In Solo**, the living standard bearer can lead one detachment after coronation. Choose a known wagon in **P → Rival**. The order needs a free squad and 6–16 available field soldiers including the captain. Town guards, companions and soldiers already committed to other tasks stay put. The original Westforge and personal convoy checkpoints keep their own rules.

**Judgment and recovery.** A captain on standing orders can pass up a stronger escort, wait for another load or withdraw under heavy losses. A threat to the nearby home post can draw the detachment back to defend it. A closed route ends the assignment. Surviving soldiers resume prior duties after release. Direct orders and a full mobilization take priority. Saving preserves the detachment and live fight. Mountain expeditions still pause overworld combat and wagons.

**Playtest question** — Were you invested in Noll’s battle while you fought at Bramble? Did you understand why he attacked, waited or withdrew, and when would you recall him?

## 9.2 — The War on the Roads

Leo wants a smaller force to change a coming battle without having to take a settlement. The [checkpoint](http://127.0.0.1:5319/?world=convoy) begins just west of the bridge. The first wagon is already on the road from Westforge to Sunder. The rival owns both towns.

1. **Read the road.** Press **P** for the Rival page. The red line shows the wagon’s route and gold shows your approach. The forecast compares the next draft with and without the shipment. **M** also shows the moving wagon.
2. **Intercept.** Ride east with **D** for about three seconds and stop on the road. Lead your 18 soldiers against the eight escorts. You or your ground troops can stop the wagon. Defeat or draw away the nearby guards and hold the circle for three uninterrupted seconds. Leaving lets the wagon move again.
3. **Check the result.** The nearest friendly town with storage space receives one Sunsteel automatically. Look for Ashwick in the reward banner. At about 45 seconds, check **P → Rival** for the actual draft and **P → History** for the raid. Leave the wagon alone on a second run. Expect three new knights if it arrives and none if intercepted. The rival can still raise other soldiers.
4. **Watch the response.** A raided forge requests up to twelve escorts for its next load, up from eight. Those soldiers come from the rival’s actual roster. They cannot march in an invasion while on escort duty. Survivors return to service when the journey ends.

**In Solo**, after coronation, secure rival forges send iron along the existing roads to another holding or the rival camp. Track a reported wagon in **P → Rival**. A forge can send one load per draft and must account for the previous wagon first. Iron enters storage on arrival. Banked iron can cover a loss, and a late wagon can only help a later draft. Taking the forge stops future loads. Taking the destination denies the cargo already on the road. Food still comes from the regular collection.

**Save and resume** preserves the wagon, escort, capture progress and draft. Overworld combat and wagon movement pause while you explore the mountain pass. Drafts can still use stored iron. The original [9.1 checkpoint](http://127.0.0.1:5319/?world=westforge) keeps its direct supply rule for comparison.

**Playtest question** — Did you understand what changed in the enemy army, and would you rather intercept another wagon or commit your army to taking Westforge?

## 9.1 — The Rival Kingdom

Leo wants an opponent that can grow independently, suffer lasting losses and force a choice about where to fight. The [Westforge checkpoint](http://127.0.0.1:5319/?world=westforge) starts with 68 rival soldiers, an orchard at Bramble, riders at Sunder and iron at Westforge. Compare two openings.

1. **Watch the buildup.** Press **P** to pause on the Rival page. Inspect the forecast and each known town’s contribution. Resume with **P**. Leave the forge alone and check the first draft at 20 seconds. The next one comes 45 seconds later. From then on the rival can muster an invasion. Use **M** to read the map and **Tab** to rally a defense.
2. **Take the forge.** Select Westforge in the report or use **↑ / ↓** and **Enter**. Ride south with **S**, defeat the guards and hold the flag with enough ground troops for six seconds. Fighting can interrupt production even before capture. Compare the knights in the first draft, watch for another forge and check which town the army targets. A counterattack can put the iron back in enemy hands.

**In Solo**, **P → Rival** opens after coronation. Every minute [the rival](src/game/rivalEconomy.ts) collects supplies from secure towns and recruits from their populations and its camp. A captured town needs 20 seconds to settle. Towns keep at least eight residents. Each recruit costs one provision and a knight also costs one iron. Older stock remains usable. The rival’s era, holdings, population and eligible roster slots limit recruitment. Losing territory can halt expansion while veterans keep fighting. Scouts can identify a supplier without revealing its garrison. **P → History** records key supply changes and draft milestones.

**Campaign timing.** The [invasion](src/game/rivalCampaign.ts) still waits for daylight, the rival’s first era advance, day three and at least one day since coronation. It needs at least 24 available attackers after leaving a reserve. One provision pays for up to eight marching soldiers. Losses come out of the standing army. During a mountain expedition the home clock continues to run at half speed. Drafts continue while overworld battles pause. Saving preserves stocks, timing and any committed army. Earlier crowned saves start their first ledger on the next update. The original staged battle drills retain their own pacing.

**Playtest question** — Can you explain why the next force changed, and did that knowledge make you defend a town or attack a supplier you would otherwise have ignored?

## Planned experiments

This is the working sequence after **9.15**. The [playable list](#playable-experiments) records what exists. Each proposal below gets a playthrough before the next one starts. Keep the same people, towns, roads and companies across experiments so a loss in one battle matters in the next.

### Full campaign playtest before Chapter V

Start alone in ordinary Solo and continue the same save across sessions, without checkpoints. Record when the first companion, first town, coronation, mountain crossing and first major war actually happen. Test whether the map and chapter transitions can sustain the intended **4–6 hours**, including the planned finale. Check the following before expanding the endgame.

- Follow the growth from one person to 150+ soldiers. Which equipment, skills and civilization choices still change how you play after Chapter I? Leo supports [six technological ages from coronation](docs/civilization-research/phase-2/eras.zh-CN.md) and wants time to use each age’s inventions. The [first playable comparison](#the-first-royal-work) tests the first transition. Which decisions would a ruler still make personally after delegating construction?
- Trace a veteran’s career and a town’s history. Could you understand their development, losses and recoveries through play without consulting this document?
- Count large battles that occur naturally. Do the roads, supplies and ownership of towns change where armies fight? Can the rival remain dangerous after losing ground?
- Identify quiet stretches, confusing orders, missed warnings and events that pass too fast to remember. Revisit those before adding more systems.

### Chapter V — The Last War

**Agreed direction.** Combine the scale of a multi-kingdom fantasy war, the hard choices of a world under threat and the thrill of wielding extraordinary power. The crisis should reflect how this world developed. A town you built, a weapon you awakened, a veteran you trusted or a former enemy you spared can change what you can attempt and who comes to help.

**Both players can shape the war.** A player who enjoys adventuring can lead a siege or take on a decisive fight while the other makes consequential choices through farming, building, gathering and helping residents. Town-focused play can earn a supernatural power with its own climactic moment. A possible first example is a World Tree cultivated over the campaign. At the height of the invasion, its keeper could send roots across the map to pin a giant on the other player’s front, or spend that power shielding a town while its residents evacuate. Both players should see what changed and who made it happen. Either can lead either effort, and both can ride out together when trusted captains can cover the other fronts. Towns, workers and commanders handle routine execution.

**Independent kingdoms can want different worlds.** Each ruler can choose and pursue a different end state, even when those goals conflict. For example, one could try to destroy the connection to the other world while the other tries to keep a crossing open under a pact. Both can work toward their own outcome. Before committing, each should understand what their choice risks and how it could interfere with the other plan. The outcome follows what each side achieves in the world. The rules for resolving incompatible objectives and deciding a shared crown’s finale are open.

**First crisis proposal · The Convergence.** An otherworldly city descends over the existing map. Omens give players time to decide what to protect and who can help. During the invasion, an assault on the city and decisions made back home affect each other in real time. Start by testing one crisis with a personal battle and a home-front decision that changes what happens there. The World Tree, an awakened moving city and a council that brings allied armies into the war are ideas for playtests. The exact powers, crisis triggers, victory conditions and experiment IDs stay open.

**Playtest.** Can both players name a decision of their own that changed what happened on the other front? In separate kingdoms, can both pursue opposing goals, understand the stakes and tell how the eventual outcome came about? Would a different campaign history produce a different last war?

### Epilogue · proposed

Revisit the people, borders, memorials and institutions left by the war. Decide after the finale playtest whether to continue playing in that world.

## Unscheduled backlog

### Give rival kingdoms a competitive development advantage

Once rival AI uses the civilization development and age progression systems, consider a modest development bonus to offset its weaker planning and keep pressure on the player. Either side can reach the next technological age first. Research priorities, investment and setbacks should determine who leads, and either side can catch up or overtake the other. A rival that pulls ahead can put its new technology to work on the battlefield.

**Playtest question.** Does the bonus make the rival a credible threat? Can the player turn good decisions into an early lead or recover from a gap and overtake the rival?

## Open Chapter IV decisions

Compare following one soldier with following a company through succession and recovery. Test whether pinning a distant battle helps while commanding elsewhere. Deeper town relationships, food convoys and formal alliances remain ideas without a scheduled experiment.

## 7.3 — The People Who Made History

Leo wants to see a veteran he fought alongside win a battle in his absence. In the [checkpoint](http://127.0.0.1:5319/?world=history), Noll is a knight with seven kills at the Frozen Citadel. His survey helped Runa reach Ashwick. The first round trip opened the market. Now 16 rivals are marching to cut off the next shipment.

1. **Hear the proposal.** Press **F** to pause and meet the veteran. **Esc** puts the decision off while the enemy keeps marching. The offer shows the soldier’s past deed, how many troops are available and what is at stake.
2. **Trust Noll.** Choose **1** and keep exploring the overworld. Twenty soldiers including Noll leave your ranks. Watch the crest on **M** or the live camera over the minimap during a distant interception. The captain rallies scattered soldiers, holds the road and moves out to meet nearby enemies. A veteran who knows the pass can intercept farther out. The captain withdraws the watch if only a quarter of it remains.
3. **See the consequences.** Look for the battle result, surviving troops resuming duty, the standard beside the forge town’s stall and the actual Sunsteel delivery. An independent victory earns the living captain **Keeper of the Pass**. Check **P → Legion** for the story. You can save during the march or fight and resume with the same people and orders.
4. **Try the other orders.** Choose **2** to ride to the marked stretch with your current force or **3** to leave it unguarded. You can still intervene. After 12 uncontested seconds on the road, the raiders establish a blockade. The loaded wagon waits at the gate. Drive the occupying soldiers off to release it. The original defeat remains in the record.

**In Solo**, [the raid](src/game/roadVigil.ts) can happen once, during a loading stop after a completed round trip. It needs a living standard bearer and at least six available rivals. If the siege veteran has fallen or missed the expedition, the current bearer brings their own history. The rival sends up to 16 soldiers from its existing roster. Delegation requires a free squad and 6–20 available soldiers including the captain. Companions, guards at home and troops committed to other tasks keep their jobs. Entering the mountain region still suspends overworld combat.

**Playtest question.** Would you trust this soldier with another front? Can you remember what they did and recognize what their victory protected?

## 8.8 — A New Frontier

Leo wants to see what a victory changed long after the fighting ends. The forge town and Frosthaven now share a [trade route](src/game/mountainRoad.ts). The checkpoint starts beside Tova’s forge in Ashwick. In Solo, beat the Last Forgemaster and choose the forge town. An existing kingdom with a forge can visit immediately.

1. **Ride back.** Press **F** at the gate or your ancient forge. Choose nearby troops with **1**, companions with **2** or everyone available with **3**. The garrison is gone. Explore the remaining trails or ride north to the Forgeheart memorial. If a soldier earned a name in the siege, their survey lets wagons travel 25% faster. They keep their army assignment.
2. **Meet Liv.** Press **F** in the square. Invite **Runa** the smith or **Ivar** the grower to settle permanently in the forge town. There is one place. Choose **3** for goods alone and invite someone later while the wagon is loading in Frosthaven. **M** shows the road and **L** shows trade and news from home.
3. **See the delivery.** Choose **Return home** and press **F**. Follow the blue pennant or carry on exploring. When the wagon reaches town, a stall opens. Each delivery brings one Sunsteel or one coin if storage is full. A passenger joins the population on arrival. Check **B → Residents** for their story, apprenticeship and work. Every three peaceful minutes, Runa makes one Sunsteel or Ivar grows one Moonfruit if there is space.
4. **Come back later.** The wagon takes a spare local specialty or builders uphill. The first completed round trip opens a market in Frosthaven, the second adds homes. The wagon loads for two minutes between trips. The route pauses during an attack, occupation or embargo and resumes when safe. Save during a trip with **Esc → Save & leave**. The same wagon continues after loading the save.

**Playtest question.** When you see the new houses, can you trace them back to what happened in your forge town? Do you remember the resident you invited and the veteran who helped open the road?

### 8.7 — A Worthy Adversary

Leo wants to feel Skadi commanding her army throughout the pass. She starts with 120 soldiers. When she sends troops into the valley, their places at the gate empty out. Only survivors can return. The larger combat cursor has a dark outline to keep it visible over snow and crowded ranks.

1. **Choose a crossing.** In Solo, depart after coronation. At the checkpoint, **F → 1** starts at the lit beacon with Aldric and Mara. Press **M** to see Skadi’s orders, troop movements and losses. Her wolf riders head for the bridge. Try the rope ferry or ice crossing instead, then watch what happens when you free the prisoners. Heavy losses can make the riders retreat.
2. **Cut the supply line.** Liberating Frosthaven sends an arrow wagon from Signal Ridge to the citadel. Destroy it on the road to stop Skadi’s siege volleys. If it gets through, taking the ridge still reduces the number of targets.
3. **Draw off the escort.** Threaten the mine or the ridge, ring Frosthaven’s bell to invite a counterattack, or take your companions underground. Watch where Skadi commits the escort. Your captain may have to face them while you explore the foundry.
4. **Sound the horn.** Head to the muster field when ready. The direct assault remains open. If you brought a ram or mortar, watch for a strike on the engine. Look for Skadi to change orders again when you breach the gate.

**Save and return.** Save mid-march with **Esc → Save & leave**. The same troops resume their march with the same wounds. Withdrawing ends the expedition. Skadi can muster a fresh host on the next crossing, while liberated Frosthaven and secured workshops stay yours. A save already inside the pass from 8.6 finishes that expedition under its original rules. The next departure uses 8.7.

**Playtest question.** Which order made you change course? Could you tell who was missing at the gate and why?

### 8.6 — Beneath the Mountain

Leo felt that crossing the pass changed how the hero fought, how soldiers followed, their size and the controls. He also found that Tova kept offering a decision he had already made. The test is whether a change of scenery can feel like one continuous journey, even while the army and companions fight in different places.

1. **Reach the mine.** In Solo, free Frosthaven and clear Ember Mine before sounding the siege horn. At the mine, **F** secures the site. The next **F** offers the optional descent. At the checkpoint, **F → 1** at the pass puts you at the secured mine with Aldric, Mara and the militia. This checkpoint shares the local campaign save slot.
2. **Choose a captain.** Press **F** at the entrance. The first option leaves the militia captain in charge so both friends can join you. Or leave a named companion in command. The panel lists everyone going below, including any local volunteers filling in for absent companions. Everyone comes from the expedition roster.
3. **Fight on two fronts.** The captain intercepts the western garrison. Watch the live view or press **Tab** to pause and issue orders. Underground, **A / D** in Command switch between intercepting and holding the entrance. **1 / 2 / 3** direct only your companions. **M** opens the local map. **L** opens home letters and relief. Home life and the relief column continue while you explore. Medicine stays with the army.
4. **Reunite.** Walk back to the southern stairs, use **Surface** from the HUD, or find the northern lift. Wounds and losses count. Your previous army orders resume and arrivals stay in the ranks. If you fall, you are carried back to the mine. You can retry before the siege. **Esc → Save & leave** preserves both fights, the chosen captain and the mechanisms.

**Shared controls.** The [hero controls](src/game/heroControl.ts), combat strip, gear effects, camera scale and unit artwork carry across the pass and foundry. An earned Crown of Blades and all five shrine relics keep their attacks. Climbing the stairs clears temporary effects such as towers and decoys. Tap **J** to strike or hold it for a heavy attack. **K** guards, **Space** dodges, **Q / E / R** use bash, rush and horn, and **O** toggles auto-attack. **Tab** opens Command, including orders by unit type. **C** cycles types and **0** selects everyone. Tova’s first choice closes the invitation. **M** shows the current plan and alternative routes. The first engine built stays yours.

<details>
<summary>What the two groups can change · spoilers</summary>

Either side chamber opens the northern gate and draws the eastern garrison into battle above. The west pump cools the vents, heals the party and gets wounded named companions back on their feet once. The east chain strips the Crucible Warden’s armor. You can do both in either order. Each garrison defeated above silences its tower for the expedition. Coming back early lets you join the fight yourself.

Defeat the Warden, then return with the living ember to awaken Forgeheart III before facing Skadi. A liberated foothold remembers the ember on later expeditions. Ordinary withdrawal resets unfinished dungeon fights. The original route still awakens Forgeheart when Skadi falls. The gate and Skadi must both fall to reach the Last Forgemaster.

</details>

**Playtest question.** Did you trust the captain enough to keep exploring? When you came back, could you tell what each group had accomplished?

### 8.5 — A Land Worth Exploring

Leo felt that even the three-minute scripted crossing was far too short. This experiment asks whether the landscape itself draws you away from the main road. The target for the full region remains a **15–25 minute first visit**. There is no minimum duration. The direct route and the 8.4 siege remain available.

1. **Leave the gate.** At the new checkpoint press **F → 1** for 46 nearby soldiers. Mara and Aldric keep their posts at home. A regular Solo campaign uses your actual army after coronation.
2. **Choose your way.** The map starts mostly blank. Follow roads, smoke, lights or tracks. **F** opens a conversation or inspects a landmark. **F** accepts the action shown and **Esc** lets you leave. Idle troops make room near friendly stops. Explicit Hold orders still take priority.
3. **Keep a record.** Press **M** for the map. Question marks distinguish rumors from visited sites. **N** opens field notes from the map. Select a lead to follow it, or use **G** on the map to return to the main objective or toggle the guide arrow. Choosing a crossing or siege plan switches guidance on. **L** shows dispatches and letters.
4. **Revisit Frosthaven.** Walk through the square after liberation. Look for people you’ve met, changes at their homes and a reason to go back out. Tova’s siege council is available immediately.

**Save and recovery.** **Esc → Save & leave** keeps the live expedition, map and selected trail. Withdrawing keeps discoveries, completed rescues and a liberated village, even if you bypassed the supply road. Unsecured road defenses remain. Older saves already in the pass keep their existing encounter. Start a fresh crossing or the new checkpoint to see 8.5.

**What to test.** Where did you first choose to leave the road? Which change to the village or siege did you recognize without being told? Which stretch felt empty? Compare time spent exploring voluntarily with time spent trying to work out where to go.

<details>
<summary>Discoveries and consequences · spoilers</summary>

- **Lantern Camp.** Edda’s sketch reveals the prison camp and rope ferry. After meeting her and liberating Frosthaven, find her again near the western houses to learn about the high country and Skadi’s defenses.
- **Rope ferry.** Travel in either direction with nearby mobile troops. Soldiers holding their ground stay behind. The crossing bypasses the ballista and leads to the prison from the south. The supply wagon still needs the bridge, beacon and village. After liberation use **M → 4** to track the missing road objectives without losing your siege plan.
- **Chapel of the Last Bell.** Listen to the clues at the glacier ruins or speak to Edda. Ring the bell to survive one lethal blow per expedition at half health with two seconds of protection.
- **Glasswater Lake.** Follow Sella’s lead or find the hunters independently. Clear the riders and free Orrin. Look for his ribbon back in Frosthaven. His traps halt the flanking wolf riders for five seconds and deal half their maximum health in damage. Skadi is unaffected.

</details>

### What led here · 8.4 — The Frozen Citadel

Leo wants to prepare for a massive siege with his own army and feel Forgeheart awaken. The [siege](src/game/passSiege.ts) continues the existing expedition. A new Solo crossing starts at the beacon road. The checkpoint starts with Frosthaven already free.

1. **Gather the army.** At the checkpoint, press **F → 1** to bring 86 nearby troops. Mara and Aldric stay home. In Frosthaven press **F** to meet Tova. Choose a plan to rally 24 local volunteers and kindle Forgeheart I. The relief column and letters still arrive while you explore. Check **L** for news and **H** for medicine when supplied.
2. **Prepare or march immediately.** Pick **1** for Ember Mine, **2** for Signal Ridge or **3** for a direct attack. Clear the guards, then press **F** at the site. The mine reduces damage from enemy soldiers by 25% and supplies a ram that plows through troops and batters the gate. The ridge silences both towers, reduces Skadi’s volleys from three targets to one and supplies a mortar that bombards the ranks. **4** at the council offers the optional village defense while both towers are active.
3. **Decide when you’re ready.** The first site determines your one siege engine and unlocks Forgeheart II. Secure the other site for its protection too, or head north. **M** changes the route until you commit. At the gold standard press **F** to sound the horn. A direct assault reaches stage II here. In 8.4 all 120 defenders waited for the horn. From 8.7 onward, Skadi can send soldiers out earlier.
4. **Command the field.** **C** cycles troop types, **0** selects everyone and **1 / 2 / 3** order Follow, Hold and Charge. Watch for wolf riders flanking the rear and volleys aimed at your archers. Attack near enemies with **J** to release a charged shockwave. A timed **K** guard recharges it. Your army’s kills also build charge.
5. **Awaken Forgeheart.** Defeating Skadi heals survivors by 35% of maximum health and unlocks stage III. Ordinary strikes now help recharge a firestorm that can smash the gate and expose the Forgemaster’s core. Both the gate and Skadi must fall before **F** can wake the Last Forgemaster inside. Victory lets you keep the shockwave at home, recharge it with perfect guards and choose a town for Tova’s forge.

**Returning and retrying.** **Esc → Save & leave** preserves the live battle. Withdrawing or losing once the supply road is open preserves the village and secured sites. Tova rebuilds the same engine. The militia stays in Frosthaven, the defenders regroup and the stage III awakening must be earned again. The return report separates local survivors from your own soldiers and reinforcements. A save already in the pass before 8.4 keeps its original tower encounter. The new siege starts on a fresh expedition.

**What to test.** Did you change your orders because you had a ram or mortar? Did you notice when Forgeheart grew stronger, and could you use it before the fight ended? An optimized scripted crossing from the 8.2 checkpoint with both sites took about three minutes. The 15–25 minute first visit remains an open pacing goal.

### What led here · 8.3 — The Kingdom Behind You

Leo wants to see his captains solve problems while he keeps exploring. This test follows one group of six travelers from the mountain road to a place to live. Both decisions happen without orders or a reply.

1. **Choose who stays.** At the checkpoint, **F → 1** takes 22 soldiers. Mara commands Redwake’s watch and Aldric runs Ashwick’s lodge. In an ordinary kingdom the [home simulation](src/game/passLetters.ts) selects safe settlements you hold. Garrison strength, captain specialties, trained successors and completed buildings matter. A single town can do both jobs.
2. **Light the beacon.** Clear the first outpost and press **F**. Seven riders pursue the travelers. **L** shows who has taken charge. Only troops present at the post count. The watch can turn the riders back and earn merit. A breach costs up to eight prosperity and sends half the travelers over the ridge. The town stays yours.
3. **Follow the letters.** Expect the first about 16 seconds after lighting the beacon and the second about 48 seconds later. The next writer has to find beds for the people who made it through. Those who stay join the population. The defense and new households can shape local projects and teaching. Your relief wagon still needs the bridge and the liberated village.
4. **Read at your own pace.** A sealed envelope stays visible until you read the letter. **L** pauses and opens the oldest unread letter. Use **1 / 2** to switch letters and **Tab** or **Esc** to resume. A one-time relief request uses **F** when offered. **Esc → Save & leave** during travel keeps the active problem, letters and read status.
5. **Come home.** Finish the expedition or withdraw. Any incident already underway concludes on the ride back. **L** opens the letters on the return screen. Look for envelope signs at the barricade and travelers’ camp, then use **F** to revisit their stories. Both towns keep a local history. Try **F → 3** in a fresh run to see how the same road fares without its watch.

**Scope.** This story happens once per kingdom during the mountain expedition. Retrying the pass keeps its consequences. Town life runs at half speed. Major home battles remain paused, so a local raid cannot end the campaign while you are away. The longer regional adventure remains an open goal.

**What to test.** Can you tell who solved the problem and why? Would you bring the same soldiers on your next expedition? Try the journey from a regular second-hour save with different appointments.

### What led here · 8.2 — The Liberation of Frosthaven

Leo felt that the 87-second scripted clear of 8.1 was too short. He wants room to explore with his army, see a village recover after its liberation and receive real help from home. The target for the complete region is a **15–25 minute first visit**. A skilled player can still rush the fortress.

1. **Leave a watch.** At the checkpoint press **F → 1**. Mara rides with you. Aldric stays in Ashwick with a garrison and archers to spare. Town life runs at half speed during a crossing. Battles in the home region wait for your return.
2. **Choose a crossing.** Light the beacon and open **M**. Storm the bridge while dodging the ballista, or explore the glacier ruins and cross the ice to attack the exposed gears from behind. The ruins grant 30% protection from missiles for the expedition. The map sets your guide, and you can change your mind on the road.
3. **Command the ranks.** Click **All troops** to select a type, or cycle with **C**. Give archers a **2** order to hold behind the line, then send the shield guards in with **3**. **0** selects everyone. The next group order replaces individual orders. **1** regroups everyone on you.
4. **Free Frosthaven.** Clear each position and use **F** on the east bank to claim the bridge, at the cages to release the prisoners and in the square to raise the village flag. Expect riders after the rescue. Watch residents return, bring wounded soldiers to the green tent and look for the newly lit forge.
5. **Look west.** When the beacon, bridge and village are secure, a [relief column](src/game/passRelief.ts) can depart. Follow the moving wagon on **M**. **L** identifies the sender and the units. Up to four real spare soldiers join at the square. A town with healing supplies can pack one use of **H** to restore up to 45% of each survivor’s maximum health. Its packing cooldown is shared with relief on the home roads.
6. **Decide whether to ring the bell.** Talk to Tova in the square with **F** while both towers are active. The optional village defense originally drew two tower garrisons. In 8.7 Skadi sends soldiers from her own army. Victory halves the towers’ rate of fire. Continue to the siege council for the assault on the citadel.

**When help is delayed.** The watch, captains, endangered towns, blocked roads and assigned troops stay protected. If everyone rode out, new recruits first rebuild the watch. If you chose companions only or kept your troops home, **L** offers a one-time request when eligible. A trip can finish without receiving help.

**Recovery.** Save with **Esc → Save & leave**, including on the road. If you retreat or lose after opening the supply road, your next expedition regroups in liberated Frosthaven. The upper fortress resets. Casualties remain, and soldiers still on the road stay on the home roster. The return report includes the relief that arrived and new districts built by Ashwick’s successor.

**What to test.** Does the bridge reward your choice of tactics? Can you recognize who sent help and use it to change the next fight? Does the village feel worth defending? The optimized direct route, including the optional defense, took about 2 minutes 44 seconds in the first check. This measures a scripted run. We still need a first-time player’s pace and an ordinary kingdom’s experience.

### What led here · 8.1 — Beyond the Mountain Pass

Leo wants to lead an expedition and come back to a kingdom that grew in his absence. This combines the first Chapter III adventure with a small part of **7.3 · The people who made history**. A soldier can earn a name in the pass and a rescued smith can make a permanent home in your kingdom.

1. **Decide who goes.** In Solo, open **P** after coronation and track **Beyond the Mountain Pass**. Approach the gate on foot and press **F**. At the checkpoint, **1** takes Mara and nearby troops while Aldric teaches in Ashwick. **2** takes nearby companions. **3** brings available guards and captains too. An absent captain’s lessons pause. Assigned squads keep their orders.
2. **Fight alongside them.** Move with **WASD**, attack with **J**, guard with **K** and dash with **Space**. Use **1 / 2 / 3** for Follow, Hold and Charge. Free Tova’s smiths for stronger attacks and healing when a tower falls. The original climb required both towers to fall. New expeditions use the siege above. Guard just before the Forgemaster’s hammer lands to expose the core for your soldiers.
3. **Check on home.** Press **L** for dispatches. The [expedition](src/game/mountainPass.ts) advances the home calendar and [town life](src/game/frontier.ts) at half speed. Residents work, pupils learn and recruits train. Overworld armies and battles wait. The checkpoint starts close to two milestones so you can see Aldric expand Ashwick’s lodge and Robin open Redwake’s gate watch in one trip. Ordinary campaigns use the progress you left behind.
4. **Return with consequences.** Compare each town with the day you left. Wounds and ordinary soldiers’ deaths carry over. Companions survive defeat. Victory earns **Forgeheart**. The next attack releases a shockwave and a perfect guard recharges it. Pick one town for a permanent ancient forge. Up to two guards get armor immediately and every other regular recruit there trains as armored infantry. If you freed Tova, meet her at the forge with **F**.

**Recovery.** Use **Esc → Save & leave** to resume in the pass. **Withdraw** or defeat returns the survivors to the gate. The defenders regroup for your next attempt. After you place the forge, the journal points to it and the expedition is complete.

**Playtest question** — Can you remember a soldier who made a difference, recognize what changed at home without reading the report twice and feel the forge’s effect in the next fight? The first route is compact. The proposed 15–25 minute journey remains a pacing question.

## Experiment 7 — A world that remembers

**Series playtest question — Can you tell a personal story about how your character and kingdom became powerful?**

| Goal | Evidence so far | What remains to prove |
| --- | --- | --- |
| Extend equipment and civilization interactions | Distinct weapons, workshops and cultural knowledge. **8.1** pairs Forgeheart with a forge in one town. | Do you change your tactics and choose a town deliberately? |
| Develop recognizable enemy champions | In **8.7** Skadi reacts to your route through the pass. In **9.4** Vaska remembers how you fought and returns with a counter. | Does the rivalry stay interesting across a longer campaign? |
| Deepen companion histories and leadership | Appointments, local successors, a returning veteran in **8.1** and independent field command in **7.3** | Does the veteran’s first victory change whom you trust in the next war? |
| Make economic consequences visible | **7.1** links local events to buildings and services. **7.2** sends soldiers and medicine into the field. **8.8** connects the forge town’s exports to growth in Frosthaven. | Can you recognize a town’s contribution and feel its loss elsewhere? |
| Introduce legendary awakening adventures | Overworld encounters and relics | Can a hard-earned transformation change how you approach the next war? |

### What led here · 7.2

Leo wants the kingdom to support exploration without repeated calls. In [Solo](src/game/banners.ts), the first successful town defense activates **Send reinforcements**. Surplus recruits assemble and march to the commander or a rally flag. Threatened towns hold back. Designated captains and the local watch stay at their posts. Select **Keep troops home** to recall the town forces while your companions and personal recruits stay with you. **Bring everyone** includes captains and guards. A town can also receive its own order.

At the checkpoint, follow the first group from Ashwick. Look for the actual healing on arrival. Use **Tab → Army** to find the [blocked route](src/game/armySupport.ts) from Redwake. Delegate it to a patrol, or clear it yourself. Check the journal for the outcome and the composition of each group. Try saving mid-march. An older save with troops already at home keeps that arrangement until you choose to send them.

Leo saw troops idle after completing an objective. As of **8.1**, a dispatched patrol rejoins its column after the road clears. Scouts, temporary defenders, pursuing soldiers and troops sent to recover a town resume their previous duties when the objective is resolved. A newer order takes priority. Explicit orders to hold a position stay in force.

**Pass condition** — Can you keep exploring, see who is helping you and understand why reinforcements were delayed? Can you send people home again without losing your own companions?

### What led here · 7.1b–7.1c

Leo wanted succession to extend beyond Ashwick and reflect the people who actually live in each town. In the checkpoint, Bram came to Ashwick with the refugees. Oona is teaching him to care for the people who arrive after him. In Redwake, Pippa wants to treat the archers who held off a raid. Recall Mara after Pippa qualifies and check what still works.

In ordinary Solo, [residents choose projects](src/game/settlements.ts) and [find pupils](src/game/succession.ts) in friendly, independent and rival towns. Training at a captain’s hall needs time on duty. Local trades can pass on again after two days and a new event if someone is available to learn. Ashwick retains its longer story with Mira and the Healing Lodge.

Leo wants to return to the same kingdom across sessions. [Campaign saves](src/game/campaignSave.ts) keep the people and their histories alongside the armies, routes, projects and orders in flight. Save in the middle of a lesson and close the browser. Return to the same address and choose **Continue kingdom**. The world resumes at the saved moment.

**Pass condition** — Does the title card help Leo remember the story? Can he recognize the same relationships after a break, finish the handoff and find the successor still there on the next visit?

### Decisions after the playtest

The 8.4 playtest moved exploration ahead of permanent trade. **A New Frontier** was proposed as 8.5 and became playable in **8.8**. **7.3** connects the veteran and that road in one battle. **9.1** opens Chapter IV with the rival’s recruitment and supply decisions. **9.2** tests iron convoys, **9.3** adds standing orders to raid a route, **9.4** introduces a returning enemy commander, **9.5** lets local captains answer alarms, **9.6** gives them a history on the road, **9.7** tests a diversion and an independent siege, **9.8** passes command to a surviving veteran, **9.9** keeps the same company together under successive captains, **9.10** brings the names of the fallen home, **9.11** lets you follow a company through those moments live, **9.12** tests whether the survivors can hold what they took, **9.13** brings back the enemy company under a new captain, **9.14** puts two captains in the field while you lead the main army, and **9.15** tests what the losing kingdom can salvage and retake. [Open decisions](#open-chapter-iv-decisions) depend on the playtest.

## Keeping the plan coherent

- **Connect progression.** Character, equipment, companions, civilization and military power should grow at different rates. Each major gain should strengthen another part of play. Let an exceptional teacher create a rare cultural combination while the town retains its roots.
- **Let old challenges become easy.** Preserve a reason to revisit a camp that once drove you off. New regions can offer stronger enemies and new ways to travel. Test equipment that lets you change specialties mid-campaign.
- **Make change legible.** Give people time to remember a place. Let them see the work, hear the reason and feel the result in battle or on the road. Delegation should buy freedom to explore. Keep the choice to summon everyone.
- **Preserve the original proposals.** The early outline called *The first expedition* “6” and *A world that grows alongside you* “7”. Their outstanding work belongs to Chapters III and IV. *The great war* and *The end of an age* were proposed as 8 and 9 for Chapters IV and V. Those labels are historical. The playable experiment table records the numbers actually used.
- **Update after each playtest.** Record Leo’s feedback, the current chapter and experiment, and the next open decision here. Refresh the [README summary](README.md#current-experiment) for immediate play. Keep existing IDs and names stable. Record a changed plan explicitly and give each new playable experiment a distinct ID.
- **Keep one roadmap.** Record proposed experiments under [Planned experiments](#planned-experiments) with the intended change and a playtest question. When one becomes playable, move it to the playable table, preserve its ID and add the checkpoint and ordinary campaign behavior. Keep unscheduled ideas separate.
