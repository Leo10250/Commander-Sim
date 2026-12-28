# Alder Basin · Progression and discovery

> **Archived v1 specification.** Priorities, controls and comparison arms below reflect their original milestone. [Current guide](../README.md) uses O for Auto, F to interact, B for construction and T for up to three squads. Barracks train over time. X1 and 60 stay off. See [next scope](CIVILIZATION-PLAN.md).

**Historical v1 precedence** · [51–74, integration order and design decisions](ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

**At this milestone.** [Approved items 46–50](FRONTLINES.md) take precedence for skills, recruitment, siege, T and 1. References below to a finite lifetime budget, one-time barracks, two short wings, or a single detachment describe control A only. Preserve the original measurements. Keep X1 disabled.

**Design v1 · Next implementation phase · 1v1 and AI practice**

[简体中文](PROGRESSION.zh-CN.md) · [Verification plan](PROGRESSION-TESTS.md) · [Astra handoff](ASTRA-HANDOFF.md) · [Backlog](../BACKLOG.md)

**Lead the rise of a civilization from the front line.** A first-time player should be able to spot a village, see why taking it matters, make a useful investment and return to swinging a sword without opening a technology tree. Looking back across that same river later, both players should recognize what each side built, what it can do and what is coming next.

## How to use this document

- **Scope.** This is the decision record for the two design discussions on pacing, discovery, visual evolution and teaching through play. The numbered sections extend backlog 01–31. They describe intended behavior. [README](../README.md) describes playable baseline [3161b4b](https://github.com/Leo10250/Commander-Sim/commit/3161b4b705d754e0ad5f81ceda69bb68265e7c42) on `feature/alder-basin`.
- **Precedence.** For this phase use this English specification, its paired verification plan and the equivalent Chinese editions. Then use [multiplayer rules](../MULTIPLAYER.md) for unchanged systems. The [early experiments](../DESIGN.md), local illustrated guide, route study and playtest report are historical context. In a translation conflict, reconcile against this edition and update both in the same change.
- **Priorities.** P0 is the first complete playable pass. Validate it before P1 polish and P2 progression. All three are in the full handoff. X1 is conditional. Examples illustrate possibilities. Suggested defaults and measurement thresholds are adjustable after tests. Log decisions against the same IDs in both languages. Keep launch instructions accurate for the actual build.
- **Boundaries.** Preserve private online rooms, fair starts, AI practice, Duel as a separate exercise, English and Simplified Chinese, the angled pixel battlefield, keyboard and trackpad play, mouse aim and independent F auto-attack. Use original art. Keep all seven separate modes in the [backlog](../BACKLOG.md). Blood Moon and hostile third parties stay in the shared match. Prioritize the existing roster, buildings and six branches before adding content.

| The old assumption | Decision for this phase |
| --- | --- |
| A lobby preset completes skipped choices. | Only commander gear and specialization are chosen there. All civilization decisions wait for explicit orders in battle. |
| Family at III, branch at IV, or an early major as soon as technology permits. | Family at II, branch and preparation at III, native major and outside influence at IV. |
| A long match or time left after spawning a major proves the pacing works. | Measure actual participation in two distinct late battles. Preserve finite losses first. |
| A new era can reskin the entire army. | Territory celebrates immediately. Each soldier changes when actually equipped. Civilizations advance independently. |
| Each new system needs its own permanent prompt. | Leave room to fight. Display one useful next step, a consequence before commitment and the actual outcome afterward. |

## P0 · First playable pass

<a id="b32"></a>
### 32 · A HUD that answers five questions

The player should know the objective, how the two sides are doing, their fighter’s capabilities, their civilization’s progress and their most useful immediate action. Keep six stable regions at all zoom levels.

| Position | Always recognizable | Context only |
| --- | --- | --- |
| Top left | Era numeral **and name**, points/bar, next era and unlock, chosen family/branch on its own line | One optional objective, cause of points, pending choice, project name and progress or reason it stopped |
| Top center | Blue and Red, living/active cap, reserves, camp health and smaller enemy era | Wave time/limit, threatened stronghold, why a camp is exposed |
| Top right | Match time and shared world stage | Next event, affected route and warning countdown. Use actual conditions. Day/night copy is illustrative. |
| Bottom left | Controlled fighter, health, stamina, personal level/gear, orders 1–4 and their current states | T squad, pinned support, regroup, takeover, original commander return time |
| Bottom center | J, K, Space, Q, E, R, availability and cooldowns | Nearby G action above the strip, cost, result or blocking reason |
| Bottom right | Minimap, direction and F auto-attack state | Local danger and objective markers |

Suggested placement during the first family project. The numbers are illustrative.

```text
II · Settlement    124/162       BLUE 86/100   RED 72/100 · II       World stage 2
Next · Strongholds               Reserves 34   Reserves 21          18:21 left
Arcane · Sanctuary 62%           Camp 92%      Camp 80%             Raid · north
◆ Protect the builder


                                  [open combat area]


1 Follow   2 Hold                  G · Repair tower                  [minimap]
3 Charge   4 Pin                   Restore road defense
HP / stamina / gear                J   K   Space   Q   E   R         F Auto ON
```

For example, keep **II · Settlement · 124/162 → Strongholds** visible while **Arcane · Sanctuary 62%** appears below. At IV show the final state and next useful action without a fictitious fifth bar. Never replace the era with a branch or personal level. Keep text off the fighter and attack lanes. Use original illustrated pixel icons, restrained borders, legible type including Chinese, high contrast and short animations for change. Provide details on demand without requiring hover. Keep danger, fighter, allegiance and input timing legible with every optional aid disabled.

<a id="b33"></a>
### 33 · Teach through optional objectives

Show the win condition early and return to it between suggestions. Use the next relevant **unfinished** step. During imminent danger defer teaching. A player can ignore, skip, disable or reset tips, complete them out of order and keep fighting. Remember discovered mechanics locally across matches and languages. A rematch resets gameplay progress only. Missing local storage must leave the game playable.

| Moment | What the player sees or learns | Completion and exceptions |
| --- | --- | --- |
| First ~15 seconds | Primitive camp, army, one arrow to a nearby village. “Lead your army · Capture a village · WASD to move · F for auto-attack.” | Allow a flank or different capture. Redirect if ownership changes. |
| At the flag | “Defeat the guards. Keep troops inside.” Show filling circle, contested reason and live ground count, e.g. 4/6. | Use the actual requirement, scaled from 1–6. Exclude flyers. Respect takeover and the zero-ground commander exception. |
| First capture | Flag rises, village changes. Compare three basic foundations and tap G. | These plots already work in Tribal. Teach broader construction in II. A player who already built skips the prompt. |
| First completion | “Barracks complete · +20 reserves.” Animate 50 → 70 if those are the real values. | Show the actual chosen building, benefit and new counter. Handle interrupted work. |
| Settlement and first bows | Show newly available roles, then highlight a real bow handoff. “4 pins support · 3 sends your front line forward.” | Wait for actual support before prompting Pin. Acknowledge prior orders. 1 recalls and clears Pin. |
| Family choice | “Shape your civilization · Three landmarks available.” Show nearest eligible site and hold-G alternative. | Keep unselected options available. After choosing, preview the next branch. |
| Later | Show specialization, siege and theft at relevant sites in III, a major, secondary influence, advanced threats and camp breach in IV. | Show a real early opportunity when it occurs. Never hide an urgent warning behind a lesson. |

These are teaching stages. Keep legal advanced controls available. Favor simple early encounters in introductory practice, preserving deliberate drills. In a room both peers share one seeded event schedule and warnings. Never let a guest’s tutorial setting change competitive rules or give one player a different event.

<a id="b34"></a>
### 34 · Make each investment understandable

At settlement range show **all available choices together** with distinct silhouettes, short names and one direct consequence each. Fade labels away from the site. At interaction range highlight one exact footprint and show the G action, cost or commitment, worker, time, prerequisites, live before → after and what would prevent completion. While working show scaffold, crew, progress, interruption and repair. Animate the true result. Use the same authoritative data for previews, execution and guest feedback. No build menu or pause.

| Site or action | Before | After or loss |
| --- | --- | --- |
| Barracks · tents and gathering recruits | Extra finite replacements **once per side**, +floor(start/5). At 100, 50 → 70 reserves if unused. Example 1 worker, 6 s base. | Recruits gather, counter changes once. Show “already granted” on repeats. Demolition never claws them back. |
| Training ground · dummies | Simultaneous field limit 100 → 120 while active. | Empty slots fill through normal waves. Losing the bonus preserves living troops. |
| Archery range · target and arrows | Target share of the living army trained as archers 20% → 27%. Preview an archer in motion. | Bows appear through training over time. Never promise instant troops. |
| Blacksmith · furnace and sparks | Show affected troops and shorter attack interval from the actual rule. | Animate working forge, update affected attacks and show offline state. |
| Watchtower · archer over road | Ground overlay of true firing radius. | Tower rises and fires at eligible targets. Show range lost when disabled. |
| Wall, gate, fort, castle | Ghost footprint including the attached wall wings of a gate or fort, blocked paths, friendly gate access, firing area and upgrade time where applicable. | Preview construction and repairs at the real positions. Wings need no separate plot. Retain an alternative route. A defended courtyard and a ram breaking a gate must match collision and damage. |
| Landmark or production site | Animated unit preview, immediate training and future possibilities, crew and dependencies. Sanctuary leads to mages and healers. | Visible identity from across the river. Show specific services suspended, repaired or restored. Keep trained survivors. |
| Rally, muster yard or threatened production | Mark risk on map and preview destination or next wave. | Show actual delta, e.g. 15 → 10 maximum next wave without the yard, or a redirect home. Separate reserves from slots, throughput and location. |
| Capture, repair, salvage and ferry | Show required troops, contest, crew, time, destination, reward or occupied slot as applicable. | Show ownership, restored function, protected recovery, deployment, crossing or precise failure. No duplicate reward. |

The common 6 s is base work time. Walls, landmarks and castles differ. Account for worker travel, builder speed and interruptions. Label estimates. At 40/100/250 the one-time barracks and potential cap increment are 8/20/50. Show no gain for redundant or blocked work. One optional recommendation can point to unused barracks when reserves are low, or a tower on a threatened approach. Give the reason. Never place it automatically.

<a id="b35"></a>
### 35 · Choose a civilization during combat

Keep weapons, armor and commander specialization in the lobby. Start both sides Tribal with no family, final branch or secondary assigned. Earn era progress independently even during commander downtime. Each opened step stays available indefinitely. A player reaching IV without choosing can still complete II → III → IV in order. Universal training and world events keep running. No timer, saved preference, default plan, bot assistance for a human or lost settlement may silently commit an irreversible choice.

| Era | Player decision | What follows |
| --- | --- | --- |
| I · Tribal | Explore, fight, capture, use basic plots. | Preview archers and the next decision. No actionable civilization plot yet. |
| II · Settlement | Tap G on one of three family foundations. | Build one family landmark. Unlock its early roster when operational. |
| III · Strongholds | Choose one of the two compatible final landmarks. | Proposed default — allow its non-major troops when operational. Prepare the first native major with a living eligible crew for IV. Show what is prepared and what is missing. |
| IV · Great Powers | Deploy the prepared native major when eligible. Optionally build one early technique from either **other** family. | No second final branch or third family. Waiting on the secondary cannot block a ready major. |

| Family and immediate benefit | First final landmark | Second final landmark |
| --- | --- | --- |
| Industry · Foundry · knights and riflemen | Factory → Modern · tank and artillery | Observatory → Alien · UFO and interceptors |
| Arcane · Sanctuary · mages and healers | Mage Tower → Magic · wizard, spells, barriers and area control | Dragon Roost → Mythic · dragon fire, flight and scouts |
| Savage · War Lodge · orcs, riders and beasts | War camp → Horde · troll and swarms | Titan lair → Monster · titan and giants |

Show what each counters. A dragon can punish packed melee while barriers can answer ranged fire. Preserve the existing limited plating, enchantment and ferocity effects. **Future hybrid illustrations** include Mythic + Industry armored dragons, Modern + Arcane enchanted artillery, Horde + Industry armored orcs, Alien + Savage aggressive alien beasts and Magic + Savage blood magic. Use their names only for effects implemented and tested.

**Two ways to issue the same order**

1. Prefer physical landmarks at home and every friendly, uncontested settlement with landmark space. Keep the economic plot independent. Do not turn defensive, ferry or resource sites into settlements. Mark which exact site will be used.
2. Offer optional hold **G** on the front line. Show up to three compact legal choices and the destination near the player without covering incoming attacks. Suggested input is 1–3 while held. Release without a choice or cancel to dismiss. A tap still performs exactly one local interaction. A hold never sends a tap on release. Consume only the choice keys while open. Preserve T+1–3, ordinary orders, movement, attacks and dodge. Handle blur and key repeat.
3. **Proposed defaults for unspecified details.** For remote orders prefer the nearest eligible friendly settlement, then home. Show that destination before committing. Revalidate on the host. If invalid, explain and refresh without substituting a different choice. A queued selection can change until work starts. Lock the step at construction start and show this before commitment. If the site falls afterward, resume the same chosen project at home using a real worker. A destroyed completed landmark suspends dependent training until restored. No free duplicate, erased research or forced trip home.
4. Preparing a major during III does not spawn it. At IV check the full working landmark chain, living eligible crew, one native deployment budget, pending recovery and shared major slot. Deploy immediately if ready, otherwise explain the missing condition and retry legally. Never spawn a soldier to fill it. Preserve one stolen asset at a time. A stolen tank or dragon consumes both slots and may precede IV. Recovery grants no production or research. Preserve normal training, interruption and counterplay for earlier armies.

<a id="b36"></a>
### 36 · Make advancement unmistakable

Give the player something concrete to anticipate, from the first bows to picking a family, fielding a dragon and breaching a castle during a Blood Moon. Beforehand show points, next threshold, upcoming unlocks and why progress increased. On crossing a threshold give the local advancement a dedicated, non-blocking upper-center banner with era number/name, actual newly available options and one optional action. For example, **II · Settlement — Archers, builders and shields available · Choose your family**. Distinguish “available”, “training”, “ready” and “deployed”.

Use a distinctive sound, brief commander and allied flag cue, visible construction changes, new foundations and a highlight on the first actual trainees. Respect muted audio. No pause or acknowledgement. Keep era events separate from transient notices. Queue or coalesce simultaneous rewards, deduplicate repeated snapshots and leave critical attack and shared event warnings visible. On return to play, reconstruct the persistent state without replaying the entire celebration. Briefly announce the opponent’s public era, major deployment and significant discoveries such as Dragon Taming if earned. Never reveal an uncommitted plan.

<a id="b37"></a>
### 37 · Show the transformation on the battlefield

The same location should tell the story even if the banner was missed. Change owned sites gradually with dust, scaffolding, rising flags and visible construction. P0 delivers a recognizable era silhouette, common materials and real equipment transitions. P1 adds detailed local scenery, animated branch identity and expressive leaders. These are art targets. A skin cannot create a working defense, unlock a unit or change a hitbox.

| Layer | I · Tribal | II · Settlement | III · Strongholds | IV · Great Powers |
| --- | --- | --- | --- | --- |
| Headquarters | Hide tents | Wooden longhouse | Stone fortress | Distinctive capital |
| Villages | Campsites | Wooden houses | Fortified towns | Advanced settlements |
| Roads | Dirt trails | Established paths | Cobblestone | Family-specific roads |
| Built defenses | Stakes | Palisades | Stone walls | Advanced fortifications |
| Soldiers | Skins | Leather and cloth | Metal armor | Specialized equipment |
| Commander | Tribal kit | Decorated armor | Elite gear | Legendary branch kit |
| Flags | Plain cloth | Painted | Heraldic | Animated civilization banners |
| Surroundings | Wilderness | Farms | Developed territory | Civilization-specific scenery |

Keep geography, routes, ownership and danger consistent at every zoom. On capture, damage, loss, repair or recapture show actual owner and functioning structures. A neutral or undecided site uses the appropriate uncommitted look. Ruins, smoke from burning villages and traces of past fighting can signal consequences without hiding attacks.

**Read a soldier in a few pixels.** Keep Blue/Red cloth, shield or banner and a redundant shape cue. Use weapon, silhouette and motion for role, equipment for advancement, small ornaments for veterans and distinct attacks for special units. The controlled character always gets the gold marker and subtle outline, including on takeover. Keep human commanders and infantry physically equal in size. Let large creatures and machines read at their own scale.

Transform the same **living individual** on real training. Preserve wounds proportionally, identity and earned history. Mixed generations can fight together. For art studies, try bare head/wood axe/skins/no shield → leather cap/iron sword/leather/wood shield → steel helm/longsword/mail/kite shield → plume/decorated blade/plate/heraldry. Possible stories include Barbarian → Shield Warrior → Knight → Armored Infantry and Hunter → Archer → Mage → Battle Mage. These illustrate continuity and are not mandatory new classes or universal training chains.

<a id="b38"></a>
### 38 · Spend fewer lives before the late game

**Goal.** A typical player participates in at least two substantial fights with their late army. An exciting twelve minutes is a success. A twenty-minute wait for replacements is a failure. See the [baseline, definitions and comparison plan](PROGRESSION-TESTS.md).

1. Improve existing withdrawal and regroup behavior first. Wounded soldiers try to move behind healthy allies, healthy soldiers rotate into gaps, badly outnumbered groups break contact locally and archers reposition when their screen collapses. Favor safer regroup points in friendly territory. Keep routes, defensive orders, squad ownership and Pin meaningful. Avoid endless retreat loops. A renewed Charge overrides regrouping. Preserve ordinary movement speeds.
2. Start without new regeneration, passive healing, revivals, increased camp health or extra waves. Retain deliberate healer effects. Wounded survivors remain wounded through upgrades. Dead soldiers stay dead. Test escort, reckless rush, deliberate defense and counterattacks separately.
3. Prepare during III and field ready majors at IV under 35. Measure actual combat time, survivors and repeat engagements. First retain the current independent +1/s plus objective rewards and thresholds **0 / 100 / 162 / 228**. Tune only after isolating survival and deployment effects. Never wait for the other side or force a late stalemate.

| Aspirational window | Experience |
| --- | --- |
| 0–1½ min · Tribal | Explore, learn melee and capture |
| 1½–3 min · Settlement | Construction, archers and family choice |
| 3–5 min · Strongholds | Specialized armies, cavalry, fortifications and major preparation |
| 5–7 min · Great Powers | Tanks, dragons, wizards, UFOs and other majors enter play |
| 7–15+ min · Late warfare within IV | Sieges, shared disasters, multiple battles and decisive pushes |

These are pacing hypotheses, never synchronized gates. Keep the 20-minute camp tiebreak, earlier victories, normal reinforcement cadence, takeover and original 30-second commander timer. With no soldier available, wait for a legal reinforcement or the commander. A wipe alone never wins.

<a id="x1"></a>
**X1 · Conditional reserve experiment.** Only if the preceding changes still leave too few troops for two fights, compare a visible split against the unsplit control. At 100, allocate **100 starters + 30 regular reserves + 20 late reserves = 150**, before the separate one-time barracks grant. Scale within the existing pool at 40 and 250. Show locked headcount and release condition from the start. A possible IV reveal is “Armored Division ready · 1 tank, 4 riflemen, 15 armored infantry”. This is illustrative. Respect crew, active cap, wave, slot and permanent-loss rules. No second tank or free division. Track time stranded with no one to control and locked reserves. Reject or revise if waiting worsens. Keep off by default without evidence.

## P1 · Read the battle at scale

<a id="b39"></a>
### 39 · Civilization-specific territory

- **Industry** uses stone and metal, reinforced walls, smoking chimneys, moving factory machinery, workshops, firearms and occasional sparks.
- **Arcane** uses crystals, road runes, subtle floating motes, enchanted towers, actual barriers, robes and staffs.
- **Savage** uses bone and skull decorations, spiked timber, bonfires, beast pens, tribal marks and broad orc silhouettes.
- Add branch accents such as hovering Alien structures and energy fields or Mythic nests and enormous eggs. Opposing banks should reveal two different histories. Avoid fake hazards. Preserve the exact crossings, collision shapes, real cover, sight of roads and allegiance.

<a id="b40"></a>
### 40 · Commands give a visible response

| Input | Before | After |
| --- | --- | --- |
| Follow · 1 | Show protection/recall intent. | Release Pin, recall squad, form an escort that fights at normal speed. |
| Hold · 2 | Show the defense area at the intended anchor. | Commander plants a flag. Troops form, intercept and return. Show the actual soldier-hit protection. |
| Charge · 3 | Show advance direction and whether it overrides regroup. | Raise weapon, allies respond and advance. Preserve pinned support. |
| Pin · 4 and detachment · T | Indicate affected group and target. | Mark the held firing line or moving party and visibly release on recall. |
| Horn · R | Indicate ready state and affected allies. | Battle cry, visible response and attack-speed feedback. No movement bonus. |
| Steal technology · G | Show prospective asset, slot use, crew and interruption risk. | Workers visibly recover the prize. Mark its deployment or next-E use, failed claim or loss. |

Short responses must never delay movement, attacks, guard, dodge or interrupts. The core before/after information belongs in P0. P1 adds expression.

<a id="b41"></a>
### 41 · Recognizable commander

Reflect era, family and actual weapon/armor in the commander’s equipment, stance and animations while preserving the standard human footprint. Keep personal advancement separate from civilization cosmetics. A possessed soldier keeps its own appearance, health and type-specific attack profile with the existing takeover controls. Return the marker to the commander on respawn.

<a id="b42"></a>
### 42 · Major units and crowded fights

Make tank rush, UFO beam, wizard spell, dragon dive, troll and titan slams recognizable by silhouette, anticipation, impact and recovery. Show danger, direction, safe response and punish window. The first appearance should be memorable on both screens. In crowds prioritize hostile warnings, controlled fighter and teams over labels, trails, smoke, glows and particles. Cull decorative effects first. Check a siege with mixed generations, two civilizations and an overlapping event at 250 per side. Preserve input responsiveness.

## P2 · Reward discovery

<a id="b43"></a>
### 43 · Chronicle

Record first encounters with units, buildings, civilizations and creatures locally. Offer silhouettes for the unknown and entries from the menu, post-match and an optional non-pausing reference in battle. Include name, era, family, behavior, strengths, counters and real acquisition conditions. Persist knowledge only. No permanent power, match unlocks or leak of unseen plans.

Example entry, **Fire Dragon · Mythic · Great Powers**. It flies over ground obstacles and attacks packed formations with fire. Use ranged fire and punish the exposed recovery after a dive. Explain native deployment through the Dragon Roost and the separate one-off recovered egg. Verify each sentence against the final mechanics before shipping.

<a id="b44"></a>
### 44 · Veteran soldiers

Track experience and individual accomplishments through training, rescues, last stands and commander kills. Distinguish a veteran through small equipment details. Surface a standout survivor in the recap. Explore elite promotions with clear requirements and counterplay. Tune mechanical rewards separately. Preserve wounds, reset on real death or rematch and never pass history to a replacement reusing a slot. Campaign captains stay separate.

<a id="b45"></a>
### 45 · Encounter-driven technology

Try six opportunities as optional match-local variations. Implement the discovery and offer flow using real eligible encounters. Treat exact rewards as prototypes to balance. Surface the trigger, consequence, duration or uses and counterplay. Use deterministic, shared eligibility rules and guard against duplicate claims. Both players must always have access to normal paths without drawing a particular event.

| Encounter | Potential opportunity |
| --- | --- |
| Defeat a dragon | Dragon taming |
| Survive a Blood Moon | Blood magic |
| Destroy a UFO | Alien weaponry |
| Defeat an orc chief | Orc recruitment |
| Capture ancient ruins | Forgotten technology |
| Defeat a world boss | Unique commander ability |

A discovery may offer a bounded variation, shortcut or piece of equipment. Keep power within the match, retain counterplay with early units and test both sides’ access. Do not silently stack a second reward on the same salvage. Distinguish the Chronicle’s lasting knowledge, a temporary discovery opportunity and stealing one specific asset. A stolen unit gives no research, repeat production or change of path. No event may decide the match by making a core technology exclusive.

## Definition of success

A new player can explain their next action, its consequence, their current era and their opponent’s threat while still fighting. A returning player can ignore every hint, choose a different civilization mid-fight and see a different battlefield emerge. The [verification plan](PROGRESSION-TESTS.md) defines the evidence to collect for 32–45 and the X1 decision.
