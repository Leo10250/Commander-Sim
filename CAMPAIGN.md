# Commander Sim · Campaign roadmap

**Current playtest · Chapter III — The Age of Exploration · Experiment 8.8 — A New Frontier.** After victory, revisit Frosthaven and connect it to the town you chose for the forge. Follow the first shipment and look for changes at both ends of the road. The [README](README.md#current-experiment) has the latest local starting point and controls. This file keeps the campaign direction, experiment history and open decisions together.

**Discover → Earn → Command.** You live in the world as one person. A dragon can drive you off on your first journey. Much later, you return with companions you rescued, soldiers trained in your towns and a weapon you earned. Both you and the world have changed.

## Campaign chapters

The long-term aim is a **4–6 hour campaign across multiple sessions**, with the option to keep playing afterward. These ranges describe the intended experience. Players can travel early, linger or rush ahead. Chapters describe new capabilities. The simulation’s days and eras run on their own clock.

| Chapter | Elapsed time | Force | What changes for the player | Where we stand |
| --- | ---: | ---: | --- | --- |
| I · The Wanderer | 0–30 min | 1–15 | *Where do I belong?* Find companions, earn a home, defend it and choose a civilization. | Playable through coronation. Keep testing how the first upgrades feel. |
| II · The Young Kingdom | 30–75 min | 15–50 | *Can my kingdom survive without me?* Leave people in charge, ride away and discover what they accomplished. | Delegation, succession, local projects and automatic reinforcements are playable. Test how much of this you recognize on your return. |
| III · The Age of Exploration | 75–150 min | 40–100 | *What else is out there?* Venture beyond familiar territory and bring back a power that changes life at home. | **Active.** Defeat Skadi, awaken Forgeheart and turn the mountain pass into a lasting connection between two communities. |
| IV · The Age of War | 150–240 min | 80–200 | *What happens when two kingdoms want the same land?* Command several fronts, disrupt supplies and confront rivals shaped by their own conquests. | Large battles, garrisons and invasions work. Rival recruitment [still tracks player strength](src/game/rivalLevy.ts). Independent economies and alliances remain open. |
| V · The Last War | 240–360 min | 150–300+ | *What kind of world have I created?* Face a crisis shaped by past choices. Fight personally while commanders and allies pursue other objectives. | Proposed. [Solo still ends when a camp falls](src/game/battle.ts). |
| Epilogue | Open-ended | Varies | *What endured?* Revisit the people, borders and institutions that survived the last war. | Proposed. Continuing in the resulting world remains open. |

## Playable experiments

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
| 8.1 · Beyond the Mountain Pass | Take your soldiers beyond the kingdom, defeat the Last Forgemaster and decide which town inherits the forge. | [Original starting roster](http://127.0.0.1:5319/?world=pass) on the current map |
| 8.2 · The Liberation of Frosthaven | Choose a crossing, rescue the smiths and open a supply road to your new forward base. | Solo after coronation or [Frosthaven](http://127.0.0.1:5319/?world=frosthaven) |
| 8.3 · The Kingdom Behind You | Leave captains in charge, read their letters and find the travelers they protected when you get home. | Solo after coronation or [The Kingdom Behind You](http://127.0.0.1:5319/?world=letters) |
| 8.4 · The Frozen Citadel | Equip an army in Frosthaven, break Skadi’s defenses and awaken Forgeheart in battle. | Solo after liberating Frosthaven or [The Frozen Citadel](http://127.0.0.1:5319/?world=frozen) |
| 8.5 · A Land Worth Exploring | Discover routes, listen to local stories and decide which leads are worth following. | Solo on a new crossing or [A Land Worth Exploring](http://127.0.0.1:5319/?world=explore) |
| 8.6 · Beneath the Mountain | Take companions below Ember Mine and trust a captain with the army above. | Secure the mine before the siege or [Beneath the Mountain](http://127.0.0.1:5319/?world=beneath) |
| 8.7 · A Worthy Adversary | Draw Skadi’s soldiers away from the gate and cut her arrow supply before the siege. | Solo on a new crossing or [A Worthy Adversary](http://127.0.0.1:5319/?world=skadi) |
| **8.8 · A New Frontier** | Open a trade route, welcome a new resident and revisit a growing Frosthaven. | Solo after placing the ancient forge or [A New Frontier](http://127.0.0.1:5319/?world=frontier) |

## Current test · 8.8 — A New Frontier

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
| Develop recognizable enemy champions | Rival armies threaten your territory. In **8.7** Skadi reacts to your route and tactics across the pass. | Can you recognize a returning opponent and explain what defeating them changed? |
| Deepen companion histories and leadership | Appointments, local successors and a returning veteran in **8.1** | Can a veteran earn command through a deed you remember and win a battle in your absence? |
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

The 8.4 playtest moved exploration ahead of permanent trade. **A New Frontier** was proposed as 8.5 and became playable in **8.8**. The pass now remembers one veteran and one household can move south. After the playtest, decide whether to deepen those relationships in **7.3 · The people who made history** or explore how rival kingdoms compete for trade routes in **Chapter IV**.

## Keeping the plan coherent

- **Connect progression.** Character, equipment, companions, civilization and military power should grow at different rates. Each major gain should strengthen another part of play. Let an exceptional teacher create a rare cultural combination while the town retains its roots.
- **Let old challenges become easy.** Preserve a reason to revisit a camp that once drove you off. New regions can offer stronger enemies and new ways to travel. Test equipment that lets you change specialties mid-campaign.
- **Make change legible.** Give people time to remember a place. Let them see the work, hear the reason and feel the result in battle or on the road. Delegation should buy freedom to explore. Keep the choice to summon everyone.
- **Preserve the original proposals.** The early outline called *The first expedition* “6” and *A world that grows alongside you* “7”. Their outstanding work belongs to Chapters III and IV. *The great war* and *The end of an age* were proposed as 8 and 9 for Chapters IV and V. Those labels are historical. The playable experiment table records the numbers actually used.
- **Update after each playtest.** Record Leo’s feedback, the current chapter and experiment, and the next open decision here. Refresh the [README summary](README.md#current-experiment) for immediate play. Keep existing IDs and names stable. Record a changed plan explicitly and give each new playable experiment a distinct ID.
