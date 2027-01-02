# Commander Sim

[Simplified Chinese](README.zh-CN.md) · [Play locally](#play-locally) · [Install and update](#install-and-update) · [Two players](#two-players) · [Controls](#controls) · [Campaign roadmap](CAMPAIGN.md)

## Summary

Commander Sim is a browser sandbox RPG. Rescue a handful of followers, earn a town’s allegiance and grow into a ruler who can command several fronts while fighting on one of them. **Solo vs AI → Expanding army** starts the campaign. **Unknown World Co-op** lets two players share a kingdom, rule as allies or fight for the same towns.

This branch brings the 7.3 and 9.1–9.15 campaign experiments into the co-op world. A new campaign starts with no followers. Find your first companions on the road. Solo and hosted co-op campaigns have separate local saves.

[First town and crown](#first-town-and-crown) · [Armies](#armies) · [Towns and supplies](#towns-and-supplies) · [Residents and family](#residents-and-family) · [Trade and raids](#trade-and-raids) · [Saving](#saving) · [Testing](#testing)

## Creative direction

Imagine living inside a world like *WorldBox*. A village you once saved becomes a walled city. A soldier who survived a dragon attack one day leads its defense. The world keeps making stories while you’re somewhere else.

The heart of the game is a single-player sandbox RPG. You fight as one person, give your armies objectives and shape how your civilization grows. Soldiers and towns handle the details. As you gain power, you should see it in your gear, your followers, the landscape and what you can trust others to do.

Leave room for surprises. A sword found in a chest could change how you fight. An alien invasion could turn yesterday’s rival into your only ally.

## Current experiment

**Local solo · Chapter II · [Phase 5B-3.1](CAMPAIGN.md#the-first-royal-work)**. Run `npm run kingdom` and [defend the three towns](http://127.0.0.1:5319/?world=starAge). Select Ashwick’s south wall in **B → Defence** and choose **Provoke raid here**. Watch the giant strike, then spend local materials to close the breach. Each town can authorize repairs independently. Campaign saves stay untouched.

Leo wanted every stretch of wall to obey the same rules as the capital’s gates. All 8 gates and 34 wall sections now take damage individually. When you ride away, can you tell where the enemy got through and trust the local watch to hold the next wave? [Playtest guide](docs/civilization-research/phase-5b/README.md) · [Phase 5B-3](http://127.0.0.1:5319/?world=starAge&art=5b3) · [Phase 5B-2](http://127.0.0.1:5319/?world=starAge&art=5b2) · [Phase 5B-1](http://127.0.0.1:5319/?world=starAge&art=5b1) · [Phase 5A](http://127.0.0.1:5319/?world=starAge&art=5a) · [Street rehearsal](http://127.0.0.1:5319/?world=street) · [Earlier rehearsal](http://127.0.0.1:5319/?world=firstAge)

**Chapter V direction** — The finale combines a war among kingdoms, hard choices about what to save and extraordinary powers earned through the campaign. Players who build and sustain towns can wield supernatural powers of their own. In separate kingdoms, both rulers can pursue different and even incompatible endings. [The Last War](CAMPAIGN.md#chapter-v--the-last-war)

The [campaign roadmap](CAMPAIGN.md) tracks all five chapters and the epilogue. See [playable experiments](CAMPAIGN.md#playable-experiments) for checkpoints and [planned experiments](CAMPAIGN.md#planned-experiments) for upcoming features and playtest questions.

## Play locally

Play with a keyboard and mouse on desktop or the on-screen controls on a phone or tablet. For a source checkout, install Node.js 22.12 or newer. [The project version](.nvmrc) is 22.23.3. From the folder containing [package.json](package.json), run the following commands on first setup.

```sh
npm ci
npm run kingdom
```

Open [the local game](http://127.0.0.1:5319/). Use the globe to switch languages. Keep the terminal open while you play. On later visits, run `npm run kingdom` again and use the same browser profile and address.

- **Campaign** — Choose **Solo vs AI → Expanding army**, leave **First event** on **Random**, then choose **Start battle**. A specific opening event starts a practice encounter with troops.
- **Two captains** — Follow [Two players](#two-players) to explore the campaign together.
- **Short battles** — Solo and **Host PvP room** offer a one-life duel or a camp assault with 40, 100 or 250 soldiers per side. The PvP room also offers **Expanding army** as a competitive battle. Duels compare commander health at 10 minutes. Army battles compare camp health at 20 minutes. Destroying the target earlier wins.
- **Development** — `npm run dev` prints a Vite URL. Append a [checkpoint query](CAMPAIGN.md#playable-experiments) there or use the fixed address above. Saving a town checkpoint can replace your campaign.

## Install and update

A production build can run in a browser tab or as an installed web app. Open the same HTTPS address each time. The installation stays on that address, including a path such as `/campaign/`. Use a stable address for regular play.

| Device | Install | Controls |
| --- | --- | --- |
| iPhone or iPad | In Safari, open **Share → Add to Home Screen**. Enable **Open as Web App** if offered, then tap **Add**. | Use the left stick to move. Tap a nearby action, a skill or the map. You can rotate the display while playing. |
| Android | In a browser that supports installation, open the browser menu and choose **Install app** or **Add to Home screen**. | Keep one thumb on the stick and use the other for actions. While riding a dragon, hold the fire control to breathe fire. |
| Desktop | Use the browser's install action when available. A normal tab also works. | See [Controls](#controls) for movement, combat, orders and menus. |

### Offline play

1. Load the production build online once. Leave the page open while the browser downloads the game files.
2. Start a solo game. After the files are cached, you can reopen the game offline and continue a [saved kingdom](#saving).
3. Reconnect to play online, refresh the game files or check for updates. A LAN match needs the local host and a working local network.

Browsers allow service workers over HTTPS or a trusted local origin such as `http://127.0.0.1`. A plain HTTP address on another computer is useful for LAN play but generally cannot install the offline worker. The development server does not install one. Browser policies and available storage can also limit installation. Export important saves before clearing site data.

### Versions

The title screen shows a release number and a short build ID. Compare both players' IDs when troubleshooting a room. A fresh online launch asks the host for the latest game. Resuming the app or reconnecting at the idle title screen checks for a new build. Use **Check for updates** to check manually. A pending check cannot restart a battle, close a lobby or interrupt an open save dialog.

Updates leave campaign data in the browser. If a download fails, the previous completed offline cache remains available. The worker covers only this game's app shell and static assets. It leaves signaling, invitations, authentication, analytics and external links outside the cache.

## Two players

Use one browser on each computer. **Only the host needs the game files for LAN play.** Both players need the same build and room service. Agree on the kingdom rules before starting. The world keeps moving while either player reads menus, including **Esc**.

### Same Wi-Fi or Ethernet

1. Connect both computers to the same trusted private network. On the host, complete `npm ci` once. Run `npm run lan`, double-click **Play Co-op.cmd** on Windows or open **Play Co-op.command** on macOS and select **2**.
2. Wait for the build. Open the **exact HTTP address printed by the host** on both computers, including its port, normally 4212. The Mac launcher can choose another free port. Keep the host’s terminal and browser tab open.
3. [Create and join the room](#create-and-join-the-room). This launcher serves the game and room service on the same private address. The guest needs only a browser. Stop serving with **Ctrl+C** after the session.

If the address fails on the second computer, check that both devices can reach each other. Guest Wi-Fi may isolate clients. For a machine with several adapters, choose the private interface listed by the launcher with `npm run lan -- --host <private-ip>`. For a busy port, try `npm run lan -- --port 4312`. Use the newly printed address.

### Over the internet

Open the same hosted HTTPS build on both computers. Alternatively, each player can run **the same revision** locally with `npm ci` and `npm run kingdom`, then open their own [local game](http://127.0.0.1:5319/). Use the six-character code when the addresses differ. A link to the host’s loopback address only works if the guest is serving the game there too.

The standard build uses PeerJS for introductions and STUN to find a direct WebRTC path. Game traffic runs between browsers. The LAN launcher and `npm run local` use isolated room services. Their codes stay on those services. The standard build has no TURN relay, so some network pairs cannot connect even with a valid code. Try another network if the connection times out.

### Create and join the room

1. **Host** — Choose **Unknown World Co-op**. Share **Copy invite link** or the **Room code** privately. Use **Host PvP room** for a standalone duel or camp battle.
2. **Guest** — Open the invite and submit the prefilled form, or choose **Join room** and enter the six characters. Codes ignore case, spaces and hyphens. They exclude I, O, 0 and 1.
3. **Both** — Pick **Your look** to change the portrait, hair and clothing. The changes are cosmetic. Each player can set **Auto-attack** independently.
4. **Host** — Set the rules below. **Guest** — Verify the settings and choose **Ready up**. A rule change clears readiness. Use **Cancel ready** to edit your appearance again.
5. **Host** — Choose **Start exploring**. Each captain starts on foot with no escorts. Rescue travelers or earn a settlement’s support to recruit your own soldiers.

| Separate kingdoms | Friendly fire | How you play |
| --- | --- | --- |
| Off | Unavailable | Found one nation together. Share towns, stores, treasury, construction queues, civilization and a common roster limit. |
| On | Off | Build independent allied kingdoms. Each ruler controls their territory, workshops, treasury, council and progression. Allies cannot harm each other or take each other’s towns. |
| On | On | Build rival kingdoms. Attack the other hero, troops and defenses. Clear the captain, soldiers and wardens from a town, then press **F** at its flag to capture it. The buildings, farms and stores change hands. |

The rival AI remains active in all three modes. **1P is blue, 2P is yellow and the AI is red** on both screens. On the map, a white rim marks you and a diamond marks the other captain. A hostile captain can disappear into fog.

Each captain keeps their own orders, gear, pack, talents and family. A unique chest rewards its finder once. The captain who frees the Walking Citadel pilots it. Co-rulers both confirm the founding oath and a conversion to the Undying Court. Independent kingdoms make those decisions separately.

In separate kingdoms the host can change **Esc → Friendly fire** during play. Read the consequences and confirm to declare war. Switch it off to make peace immediately. This changes the treaty, including town takeovers, allied visits and combat underground. Existing armies, training limits and territorial ownership carry over. A guest can see the rule. Co-rulers always remain on the same side.

### Frosthaven with two players

After founding, follow the pass in your journal and press **F** at the gate. Choose who crosses and who stays. The players can enter separately, take the bridge or ferry, free the smiths, explore the mine and besiege the citadel. **Tab** directs the troops on your current floor. While underground, assign a captain to guard the entrance or intercept attackers above. Press **M** for the local map. The main world keeps running in co-op.

Co-rulers share a victory and a forge. In separate kingdoms, the finishing blow against the Forgemaster determines who holds the forge and Forgeheart. Both kingdoms can open trade. A passenger can settle only once. Allied captains cannot hurt each other. Enemies can fight on the road and in the mine.

### Disconnects and room changes

- **No room found** — Check the code, make sure the host is still online and verify that both players are using the same room service. A full room has no spare seat. Ask the host to start another room.
- **Connection drops** — On LAN or over the internet, the host pauses the battle and holds the room for 10 minutes after detecting the break. Keep both tabs open while they reconnect. Each tab shows the time remaining since it detected the break. Reloading the original guest tab can recover the seat using that tab’s session storage. A duplicate can take over the seat. Continue in the active tab.
- **Host leaves or reloads** — The host browser runs the world. There is no host migration. Save both heroes from **Esc**, including during the reconnect countdown. To resume, the host opens the saved co-op campaign and invites the other captain to a new room.
- **Wrong version or disabled rules** — Install the same build on both devices. This branch uses [protocol 41](src/game/delivery.ts). A lobby change clears the guest’s readiness.
- **Change the number of kingdoms** — Return to the lobby with **Esc → Back to room**. Starting again creates a new world. Changing the treaty alone does not require a restart.

## Controls

These are the campaign controls on the main map. A panel uses its own shortcuts while open. Check **How to play** on the title screen for camp battles and duels.

| Keys or mouse | Action |
| --- | --- |
| **WASD** or arrows · **Shift** | Move and face. Hold Shift to march at infantry pace. |
| Mouse · left click or **J** | Aim independently and attack. Hold for a heavy attack as commander. J and K return to keyboard aim. |
| Right click or **K** · **Space** | Guard forward or parry just before impact. Space dodges through units. |
| **Q** · **E** · **R** | Shield bash, armored rush, battle horn. Bash interrupts a heavy swing. Dodge sideways out of a rush lane. Fight to charge the horn. |
| **F** · **Esc** | Interact with the highlighted target, review choices and confirm. Esc backs out or opens the game menu. |
| **0** · **1** · **2** · **3** | Select your field army, follow, hold here, charge. Orders apply to the selected troops. |
| **Tab** · **T** | Open Command or issue a quick squad order. |
| **M** · **N** · **P** | Exploration map, live Frontier view, journal. In the journal use **T** for active trails, **G** on that page for archived clues, **Y** for History, **W** for Trade and **L** for Legion. |
| **B** · **U** · **I** | Manage towns, equip gear and spend skill points, inspect the skills of your current character. |
| **C** · **G** · **Z** | Choose an available civilization advance, cycle the home guard policy, inspect recruitment and reserves. |
| **H** · **V** · **L** · **Y** | Choose or use a relic, review a discovery, open the Chronicle, mount or land your grown dragon. |
| Wheel or **− / =** | Zoom. During a squad preview these adjust squad size. |

**Auto-attack** targets nearby enemies ahead. You still steer and guard. In **Esc**, **Reduce motion** cuts particles and camera shake. **Compact HUD** keeps skill names visible while you aim. A count on **E** shows how many enhanced rushes remain. The name tells you what the next one does. Hover for details or use **I** and the arrow keys. On touchscreens, tap the book beside your skills. In Solo, **Esc** and **Tab** pause play on the main map. The Frontier view stays live.

**Level up** to earn a skill point. Pick a skill, press **U** to see all four paths or choose **Later**. Your portrait shows unspent points. Solo pauses for the choice. Co-op waits for a break in combat before offering the panel. A hit dismisses the automatic offer and you can spend the point in **U**.

**B → Build** shows the selected town’s facilities and any military construction available there. Civilian projects draw on local supplies. Military sites use their own construction and repair rules. **Kingdom** keeps the full list for other locations, including camps without town stores. Check durability, choose a repair or use automatic repairs. Scroll the panel with the mouse, **Page Up / Page Down** or a swipe.

## First town and crown

### A route through the opening

In Solo or a shared kingdom, follow the opening trail to the council.

1. **Help the families on the road.** Fight the orcs before they overwhelm the guards. Approach the survivors and press **F → Form a party**. Aldric heals wounds and Mara fires volleys. If you miss the rescue, you can still clear Redwake and earn a home.
2. **Clear the square.** Follow the trail in **P**, defeat the defenders and approach the flag on foot. Accept the town’s pledge and choose **Raise your flag**. Some towns need a rescue or a defense before they’ll pledge.
3. **Build and defend.** Open **B → Build**. The capital funds one defense in six seconds. A Watchtower covers the square, Barracks post two wardens and an Infirmary heals nearby allies every three seconds. Intercept the raiders or fight at the flag. If the town falls, retake it to resume work.
4. **Hold two towns.** Win the opening defense and keep both towns safe until the envoy reaches the capital. Check **P → Road to the crown** for missing steps. If the envoy stalls, check both flags and the crossing.

**In separate kingdoms**, each ruler claims safe squares with **F**. Your own second town calls the council immediately. Return to your capital on foot. Its square must be safe.

### Swear an oath and design a flag

Press **F** in the capital square. Compare two traditions at a time. The council shows the deed behind each, its district, favored recruit and **R** command. You can track a locked deed and come back. A co-ruler must agree to the same choice. An oath keeps your existing soldiers, training and workshops. Accepting the Eternal Crown later replaces the original culture.

| Tradition | What earns it | What changes |
| --- | --- | --- |
| Free Towns | Reach the council with no special tradition unlocked | Town Watch uses Sunsteel. The horn speeds up attacks for six seconds. |
| Iron Clans | Liberate an orc-held town, or claim an orc clan town in separate kingdoms | Hunter Hall defends the gate. Pursuit marks a wounded target for hunters. |
| Orchard Crown | Escort orchard families to safety, or claim an orchard town in separate kingdoms | Medicine Garden uses Moonfruit. Recovery shields you and calls nearby healers to help allies. |
| Wolf Kingdom | Clear and claim a wolf den | Wolf Lodge packs guard wagons. Hunt calls nearby packs off the roads. |
| Ember Throne | Raise a dragon to adulthood | Dragon Roost helps wagons cross broken bridges. Skycall orders three diving strikes. |

Choose **Review oath** to design the flag. Use **↑ / ↓** to move between rows, **← / →** to preview options, or **S** to shuffle. There are **3 shapes × 4 patterns × 6 emblems = 72 designs**.

- **Shape** offers Square, Pointed and Swallowtail.
- **Pattern** offers Solid, Diagonal, Stripe and Border.
- **Emblem** offers Crown, Sword, Star, Wings, Shield and Flame.

**Swear the oath** confirms the tradition and design. Colors follow ownership. In a shared kingdom the first captain to swear sets the blue-and-yellow flag for both players. Separate rulers design their own. Look for your flag in town and on your wagons.

**Practice the horn.** At the council checkpoint (`?heart=council`), an enemy giant arrives from the east three seconds after the oath. Press **R** to use the order you just chose. Iron Clans hunters focus on the wounded giant. Orchard Crown gives you a shield and calls nearby healers to restore allies. This timed attack is part of the practice scenario.

### Personal growth and civilization

Rescues, defenses, strongholds and other deeds raise your rank. Every four qualifying enemy defeats also earn a deed. Each rank grants a permanent skill point. Choose from Blade, Guard, Wind and Banner when the panel opens. Use **U → 4** to inspect the whole tree later. Use **U → 1 / 2 / 3** for weapons, armor and familiars. Compare a find’s damage, reach and speed before equipping it. A weapon you set aside is available for review in **U**.

At Rank 4, wait five seconds out of combat and open **I → Q style**. Compare Shield bash styles with **↑ / ↓** and apply one with **Enter**.

Your kingdom advances on its own clock. One day lasts eight simulation minutes. After founding, open **C** when you meet both requirements. Your founding oath stays in effect.

| Next era | Total civilization points | Time in current era | Choice |
| --- | --- | --- | --- |
| II | 85 | 8 minutes | Industry, Arcane or Savage |
| III | 195 | 12 minutes | A branch of your civilization |
| IV | 335 | 20 minutes | A technique from another civilization |

## Armies

### Give orders on several fronts

Open **Tab** and drag a box around soldiers, then click a destination or target. Pan with movement keys. Press **R** in Command to rejoin selected troops. Choose a role to include incoming reinforcements of that type, or keep a box selection for a specific group.

- **Infantry** can hold a gate while **Ranged** troops fire behind them. Use **Cavalry** to reach exposed targets, **Siege** to break defenses and **Support** to keep the line alive. **Undead** selects your mobile summons.
- **0 → 1** regroups the field army and leaves posted troops on duty. Use **2** to hold a choke point and **3** to charge. In Solo, **4** pins or releases fire support.
- **T** previews a detachment. Hold, aim and release for a quick order, or tap, choose a target and confirm with **Enter**. Use **1–3** to select one of your three squad slots. Each co-ruler commands three squads and draws on the shared national roster. Sending troops into unknown ground sends scouts.
- **Tab → Army** offers **Call the banners** to bring available troops while leaving guards, **Rally on map** to gather on dry land and **Send army home** to restore postings. **Bring everyone** recalls guards and captains too, exposing posts and pausing captain duties. Units travel at their own speed. Use **Shift** to march with the column.
- **P → Legion** shows each company’s home, leadership and record. Recover a fallen standard to rebuild. When the original home is lost, nearby soldiers from the new bearer’s home can join until the original home is free. Only the founding captain orders the company. Co-rulers can watch and send help.
- A two-front attack needs two known rival objectives, two companies, two free squad slots, twelve mobile soldiers on each front and six for support. The siege reserves soldiers for your column. Choose whether the other captain intercepts relief or reinforces you.
- At a hostile flag, check **F** for the next obstacle. Marked buildings retain their own health bars. Clear the defending force, break the required structures, then follow the occupation prompt.

### Set a garrison target

Open **Tab → Army** and find the town. Tap **+** or **−** to change the number of regulars you want to keep there. You can plan ahead even with nobody available today. The target is bounded by the game's 300 roster slots. Setting it does not raise your army limit or create troops.

- **On duty** counts defenders who have reached the town. **Returning** counts guards still on the road. **At flag** is the part of the watch close enough to contest the flag. A captain and barracks wardens are extra.
- **Short** shows how many more regulars need an assignment. A target of 30 with 8 on duty and 2 on the road leaves 20 openings. New local classes stay on watch first. While your army is following you, free field recruits head to the nearest short post. Other towns keep their guards.
- **Bring everyone** suspends the watch. **Send army home** restores it. **Auto** cancels the target, releases borrowed field soldiers and returns to the usual local watch.
- In a shared town each captain sets a separate target. A guest can tap **+** repeatedly while the host is still sending a roster update. A reconnect restores the host's count for that captain. A single-player save keeps the target too.

### Recruit and train

Open **Tab → Army → Kingdom recruitment** or **B → Recruit → Kingdom recruitment**. Add one or more units, enter the total to maintain and confirm the preview. Seven Stormfangs serving toward a target of twelve leave five to train. Soldiers on watch and on the march already count. The next class uses the town's normal training clock. Lowering a goal keeps everyone. Remove all goals and confirm to return to local training.

Shared rulers see one another's requests and take turns drawing on the same army limit. Separate kingdoms plan independently. If a town is attacked, another eligible town can fill the order. Check the town list for delays and the target row for missing supplies. Use **B → Supplies** to bring stock to a workshop.

Safe towns draw volunteers from their population. Barracks and recent deliveries speed training. Check for low population, danger or a full roster when classes stall. Orchard towns favor archers and healers, forges train armored troops, raider towns field cavalry and orc towns can supply giants.

Use **B → Recruit** from the field or **F** by a workshop. Learn specialties by seeing those troops in the world. The workshop hints where to look. Owning a town alone does not teach all twelve. Once discovered, **Switch to** changes future training for free and preserves lesson progress and the 13-second hiring cooldown. Confirm **Recruit** separately on foot. Each workshop has two initial free training slots. A previous owner’s guards and automatic recruits can use them. Later hires normally use one listed material from the town store.

| Nearby pair | Materials in the same order | Combined effect |
| --- | --- | --- |
| Orc Dragonrider + Forgewing | Drake scales + Star metal | A railgun fires through the axe target. |
| Ironwolf Knight + Stormfang | Sunsteel + Thunderstone | Lightning erupts from a charge. |
| Bell Knight + Grave Medic | Heartwood + Moonfruit | The bell heals nearby allies. The Eternal Crown unlocks revival. |
| Siege Giant + Sun Gunner | Sunsteel + Star metal | Sunfire hits the giant’s landing point. |
| Grove Titan + Rampart Guard | Glowspores + Heartwood | A shield protects allies among the roots. |
| Rift Outrider + Mirrorblade | Star metal + Frostglass | A twin strikes where the rider began the blink. |

Three workshop lessons in a specialty give its future recruits veteran training. Individual service also earns merit. Regular soldiers reach **Veteran** at 4 merit and **Elite** at 10. At a full roster, some field offers let you permanently replace a listed healthy regular. Check the name and use **Esc** to keep them.

New Solo and shared campaigns have base roster limits of **40 → 80 → 150 → 270** by era, with room for up to 300 through training. Co-rulers share this capacity. Separate kingdoms that start allied reach 135 each at Era IV and those that start at war reach 125 each. Changing the treaty preserves the original limits. Older Solo saves can retain a 250-slot base.

**Check the roster with Z after founding.** In a shared kingdom, the camp sends reinforcements. The panel shows the next arrivals, reserve stock and the effect of a damaged training camp. When you review a demolition, the preview shows the change in capacity if the last working training camp would be lost.

In separate kingdoms, recruit in your own towns. Each ruler has a personal roster, training targets, honors and casualty warnings. A training camp favors ranged troops from Era II. It does not expand an independent kingdom's roster. The panel tells you whether you have an eligible slot after a loss. Your field army can still rally to a flag through **Tab → Army**.

### The Eternal Crown

Examine the Crown before accepting its power. You can let the dead rest. Embracing the Undying Court replaces the kingdom’s culture and converts its army. Co-rulers must both agree. Raised allies use the same roster limit as other troops. At a grave, **F** explains which rites are available and the cost of each. A soul can only be used once. Summoned troops stay in the main world during a mountain expedition.

### Fall, regroup and win

Before coronation in Solo and throughout two-player adventures, a fallen captain usually recovers after 2.5 seconds. The game searches for a safe landing near the fall and retries if needed. In a shared kingdom, a nearby partner can be a safe return point. After Solo coronation, you can control a nearby ground soldier for up to 30 seconds while recovering. **I** shows that soldier’s skills. Eternal Crown rebirth can override normal recovery.

Scout the rival camp and bring ground troops into its ring to expose it. When you destroy the AI camp and survive, both players see a victory banner. The site becomes **King’s Keep**, a working town in your kingdom. With separate kingdoms, the captain whose forces land the finishing blow claims it. The rival army disbands and its other settlements become independent. You can [keep playing](tests/peace.test.ts), including hunting monsters, trading and contesting territory with a rival player. Losing your own camp can still end the campaign.

## Towns and supplies

Open **B**. Use **← / →** to switch towns, **↑ / ↓** to choose an entry and **F** or **Enter** to confirm. The shortcuts inside this panel are **B** Build, **G** Farm, **S** Supplies, **A** Recruit, **C** Captain, **V** Residents and **H** Family.

### Build a town that can defend itself

Each town has one construction crew. In Build or Farm, press **Q** to queue work and **T** to review, reorder or cancel pending jobs. Each plot can have one pending order. The crew takes supplies from the town store when work starts. A shortage at the front blocks later jobs. Move an affordable job up or arrange a delivery.

| Project | Usual first cost | Permanent choice after Tier II |
| --- | --- | --- |
| Watchtower | 1 Heartwood | Eagle eye for powerful long shots or Volley tower for up to three targets |
| Barracks | 1 Sunsteel | Iron guard for tougher wardens or Vanguard for more frequent reinforcements |
| Infirmary | 1 Moonfruit | Sanctuary for wider coverage or Trauma ward for badly wounded troops |
| Farm | 1 Heartwood | Orchard for double harvests or Henhouse for faster egg production |

Use **Z / X** to compare branches. Residents sow and harvest greens or Moonfruit automatically. Add a coop and they’ll also feed hens and collect eggs. Sell eggs for two coins each or eat an omelet in town using one egg and one green to recover health.

### Read growth and territory

Use **N** to inspect a town. Send a scout to refresh a last-seen report. Work, trade, requests and governors build prosperity. Danger pauses the safety clock. Each promotion starts a fresh wait.

| Promotion | Total prosperity | Safe time at current rank |
| --- | --- | --- |
| Hamlet or wild Camp → Village | 50 | 6 minutes |
| Village → Town | 135 | 8 minutes |
| Town → City | 270 | 12 minutes |
| City → Citadel | 460 | 20 minutes |

Outside towns, clear guards and bring ground troops to a flag. Read the local defender count and capture progress before leaving. A first capture may grant a reward or retrain troops. Holding a productive site also creates recurring supplies.

- Every **45 seconds**, a Field smithy produces Sunsteel, a Mine produces Frostglass, an Ancient shrine produces Thunderstone and a Prison wagon earns one coin.
- Every **90 seconds**, Ruins produce Star metal and a Beast den produces Drake scales.
- A contested site pauses production. Changing hands resets it. One load can wait for coronation or a safe town with space. Materials go to the nearest eligible store and coins enter the treasury.

### Fix a shortage

**B → Supplies** compares your pack with that town’s store, needs, prices and sources. Stores hold nine units of each good. The pack stacks eight material types. **Guide** can mark a known source, supplier or return route.

1. **Gather or buy.** Press **F** on foot near trees for Heartwood, rocks for Sunsteel or a resource field for local goods. Check a market for the quoted price.
2. **Deposit locally.** **Deposit supplies** transfers what fits. Direct building orders can draw on your pack near the square or farm. Queued work and workshop recruitment need goods in the correct town. Keep a resident’s delivery item in your pack until handoff.
3. **Send a crew.** The quote covers the missing quantity and shows what the crew can fetch, the total price and any remaining gap. The buyer pays at pickup. Only one such trip can run per town. Danger, a lost flag or a broken crossing can interrupt it. A full store leaves the load waiting.
4. **Request a wagon.** For an eligible building or workshop shortage, check the available quantity from a linked supplier and choose protection for the journey.

## Residents and family

**B → Captain** lets you post an eligible companion to develop a town. A captain on duty can train a successor. Residents also start projects of their own after events such as an attack or the arrival of refugees. Check **B → Residents** for who began a project, who learned the trade and what still works when you recall a captain.

- **Requests** — Meet residents on foot in a safe town. Independent towns, your own towns and allied towns all welcome visitors. Accept up to three jobs and track them with **P**. A supply run uses an item from your pack. Mark a missing signpost site with **F**. For road clearance, earn three personal kills after accepting. Return to the requester for coins, civilization points and affection.
- **Specialists** — Bring a stranded specialist the indicated local material and escort them to a safe town you hold. Welcome them there to add a resident and their craft.
- **Relationships** — Talk to an eligible adult for up to 20 affection, offer a favorite gift for up to 35 or complete a request. Dating opens at 40 affection and a proposal at 75. Marriage is exclusive and permanent. A local spouse contributes a craft, a guild spouse brings regular income and royal households can send defenders and recruits.
- **Family** — Return to a safe town you hold and open **B → Family**. A married captain can have or adopt up to two children, one arrival at a time. A child arrives in 20 simulation seconds and comes of age 90 seconds later. Use the same panel to appoint an adult child as governor or recall them. Each town has one governor. Governors use inherited skills and contribute prosperity and civilization while the town is safe.

### Meet a farmer or another resident

Open **B → Family → Townsfolk**. Press **X** to switch between townspeople and **Royals & guilds**. Use the arrows to browse settlements without moving your construction orders. A profile shows the person's age, trade, affection, favorite gift and what they would contribute after marriage. Settled specialists appear alongside residents.

Choose **Visit** to mark a route. In the town, dismount and use **F** to talk, give a gift or finish a request. When affection reaches 40, start dating. At 75 you can propose, or give your partner time to ask. You can also start from a conversation in the square. Only eligible adults can marry.

| Spouse's trade | Contribution | Where it goes |
| --- | --- | --- |
| Farmer | 1 Moonfruit every 30 seconds | Local store |
| Smith | 1 Sunsteel every 30 seconds | Local store |
| Trader | 2 coins every 30 seconds | Treasury |
| Scout | 3 civilization points every 30 seconds | Your kingdom |
| Healer | Up to 32 HP per ruler and 14 HP per soldier every 6 seconds | Injured allies within 330 units of the work town, excluding machines |

Your spouse works in your capital or, if it falls, another town you hold. The clock pauses when you hold no town. A full store skips that delivery. Danger suspends production and income, while healers keep working. The **Family** panel shows the work town and actual lifetime contribution. A child can inherit the same trade.

### Visit someone in an allied town

In **Allied kingdoms**, either player can use **B → Family** to find an adult visitor. The profile shows their town, current affection and favorite gift. Choose **Visit**, follow the marker to the square, dismount and press **F** to talk. If you are already there, **Talk to** opens that person directly. The guild masters are Neri in Ashwick and Omar in Redwake. Both like Moonfruit.

- Requests, gifts, affection and proposals belong to the visiting captain. A supply delivery takes the item from the visitor's pack and adds it to the receiving town. The visitor earns the quest reward.
- The town's owner keeps control of construction, supplies, specialist assignments and appointments. Visiting a town grants no right to withdraw goods. A contested, occupied or besieged town must be safe again before a visit. Opposing rulers in **Rival kingdoms · PvP** cannot visit each other's towns.
- Two players may get to know the same person. A marriage ends the competing courtship.

### Compare marriage benefits

Guild masters pay 5 coins every 30 seconds while you hold a town. A payment is skipped if the receiving town is under attack. Royals keep their house guards and reinforcements. Each court also offers one of four gifts. Each world deals out all four offers once. Both players see the same terms before proposing and the offers survive reloading.

| Royal gift | Amount per delivery | Destination |
| --- | --- | --- |
| Gold | 8 coins | Treasury |
| Building materials | 2 Heartwood and 2 Sunsteel | Pack |
| Rare materials | 1 Drake scale and 1 Star metal | Pack |
| Learning | 6 civilization points | Kingdom |

The first gift arrives at the wedding. Later gifts arrive every 60 seconds of play. If your capital is under attack, the next gift waits. If you lose the capital, a remaining town can receive it. Only one gift can be waiting. **Family → Alliance details** shows your total. Existing royal marriages receive future gifts without a second wedding payout.

## Trade and raids

### Independent cities and road storms

New campaigns have a larger map with Whitesail and Coppergate. Find a city and open **P → Trade** or approach it on foot and use **F**. Raiding its caravan can provoke a demand for compensation, followed by war if you refuse, miss the deadline or attack again. Either co-ruler can declare war and both share the consequences. Separate realms have their own relations. Defeat the city watch and hold the square to annex a city, or negotiate a truce before it falls.

The lightning marker on **M** points to an active trade route at risk. A warning precedes the transport hold. You or your ground troops can hold a seal for four seconds to reopen that route early and earn Thunderstone. A neglected storm eventually clears on its own.

### Set a trade policy

Use **P → Trade** or **W** inside Supplies. Founding adds six coins. A qualifying incoming shipment earns one coin, or three in your chartered town. Local specialties are Moonfruit from orchard towns, Sunsteel from forges, Thunderstone from raiders and Heartwood from orc towns.

- **Charter** boosts one town’s local output from one unit every 15 seconds to two every five seconds, subject to storage, danger and occupation.
- **Patrol** assigns a rider to a town’s traffic. **Embargo** closes trade with a town and **Reopen** restores it.
- **Expedition · 3** spends three coins up front to fetch a needed good. Another buyer can take the stock first.
- **Build Sun Gate** reserves Sunsteel, Heartwood and Thunderstone until the town has one of each. Check these reservations if a project or workshop seems unable to use available stock.

### Protect your own shipments

For a requested wagon or a Frosthaven shipment, choose **Send unguarded**, **Ride with the wagon** or an available officer with a detachment. A personal escort pays **two coins** if you meet the wagon within 30 seconds, stay beside it for at least 75% of the distance on the home map and arrive together. Meet a Frosthaven wagon at the pass.

AI raiders need three uninterrupted seconds at an unprotected cart. Hold them off for ten seconds of contact to force a retreat. Your soldiers or a co-ruler can save the cargo. Only the assigned rider earns the fee.

### Meet a passing caravan

Approach on foot and press **F**. Available actions depend on the load and its current commitments.

- **Trade** — Buy a spare unit at the supplier’s price plus one coin, or sell the offered basic material for one coin. Each consignment allows one purchase and one sale across both captains. Either deal protects that load from raids.
- **Accept escort** — Stay close with your hero or your troops, fight ambushes and recover stolen goods before departure. This merchant contract can award civilization points, a deed or a companion.
- **Raid → Attack caravan** — Confirm the attack on an eligible foreign wagon. Defeat its guards and stay on foot near the cart to collect the cargo within 30 seconds. The preview shows the material, coins and possible treasure. Domestic and protected loads are ineligible.

A patrol, surviving guard or fleeing witness can report even a failed raid. Open **F → Compensation** and pay within 60 seconds or choose **Refuse and fight**. Refusal, expiry or another reported raid against the same town within two minutes of settlement can bring a personal embargo and pursuers. Defeat them or wait 90 seconds for a truce.

## Saving

**Solo → Expanding army** with a random opening and the town checkpoints share one local campaign slot. The world resumes at the saved moment. Browser profile, scheme, host and port all matter. `localhost`, `127.0.0.1` and a LAN address have separate storage. On the official GitHub Pages site, each [branch preview](#github-pages-releases) has its own slot. The homepage and older links keep the original slot. Export a backup to move a campaign between versions.

- Use **Esc → Save now** or **Save & leave**. Wait for confirmation. Choose **Continue kingdom** on the next visit.
- The game autosaves every minute of play and keeps the previous save for recovery. Starting a different kingdom suspends autosaving until you confirm replacement. To try a checkpoint without replacing your campaign, leave without saving.
- If another tab saved more recently, reopen the kingdom. If saving fails, stay in the game and check site storage and free space. Clearing site data erases the local save.
- The host has a separate co-op save containing both captains, their treaty and the world. After saving, use **Continue co-op** and invite your partner again. Drills and standalone battles do not use a campaign slot.

Old campaigns retain their original dimensions. This build reads formats v1–v3, saves classic maps as v3 and uses v4 for the larger map. Loading a previous victory restores King’s Keep without replaying the celebration. Keep an exported Solo backup before returning to an older version.

### Back up or transfer a campaign

1. On the original device, finish saving and return to the title screen. Open **Local save → Export backup**. Keep the downloaded `commander-sim-YYYY-MM-DDTHH-MM-SS.gz` file intact.
2. On the destination device or in the installed app, choose **Local save → Import backup**. Pick the file and review the campaign summary.
3. Choose **Import save** for an empty slot or **Replace save** for an occupied slot. You can cancel before writing. Export the destination's old campaign first if you want to keep it indefinitely.
4. Choose **Continue kingdom**. Check the town and last saved progress before discarding the backup.

Backups stay on the device. There is no account or automatic synchronization. Different browsers, home-screen installations, devices and hostnames may use separate storage. The importer checks the format and campaign before committing a replacement. It accepts compatible solo campaign files up to 8 MiB compressed and 24 MiB expanded. It refuses a damaged file, an unsupported save or an overwrite based on stale information from another tab.

When a save exists, the game can ask the browser to keep its storage persistent. The browser may decline. For storage errors, keep the original file, free some space and retry. Never clear site data as the first troubleshooting step.

### Share a diagnostic log

Open **P → Export log** soon after a problem. The browser downloads `commander-sim-journal-<tick>.json` on your device. On a phone, use the browser’s download or save dialog. You can continue playing after exporting.

| Included | How it helps |
| --- | --- |
| Build, mode, world seed, seat and game tick | Identify the version and point in the campaign |
| Hero, equipment, army and town information | Check the active skills, order and ownership state |
| Up to 100 structured journal entries | Review recent events in play order |
| Up to 48 nearby effects from the past 90 seconds of game time | Identify casts from equipment, the undead and nearby attackers |
| Ping and available performance samples in a room | Compare a connection issue with a rendering slowdown |

The export stays local until you share it. It excludes the room code, reconnect credentials, IP addresses, player names and saved world data. Review the file before attaching it to a report. A log can reveal campaign progress and the map seed. Use **Export backup** if you want to resume play on another device.

For a co-op issue, export on both computers and include what each captain saw. Mention which player hosted, whether you used the LAN launcher or the online site, and what you were doing just before the problem.

## Performance and limits

In a two-player campaign, open **Esc** after playing for a few seconds. **Render** measures browser frames per second. **Local updates** on the host and **Network updates** on the guest measure incoming world snapshots. **Ping** shows round-trip latency.

The [simulation](src/game/runner.ts) targets 60 ticks per second. The [guest update rate](src/game/frame-window.ts) adapts between targets of 15 and 30 snapshots per second. The host compresses changes and drops stale pending updates. A hidden host tab can still serve the guest, but browser throttling, sleep, large battles and network congestion can slow play. Keep the host awake and in the foreground for the most consistent results.

If rendering slows, try **Reduce motion** and close other demanding tabs. If rendering is steady but guest updates fall, check the host’s local updates and ping. For a repeatable report, include the mode, army sizes, browser versions, both update rates and whether the host was in the background. Leave out room codes and private addresses.

## Testing

From a checkout with dependencies installed, run the simulation tests and production build, then install Chromium for the browser suite.

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts a [local game and signaling service](tests/serve.mjs) on ports 4252 and 4253. For a focused browser run, use `npm run test:e2e -- tests/expedition.spec.ts tests/kingdom-room.spec.ts tests/campaign-save.spec.ts`. For manual checks on one computer, run `npm run local` and open [the local room service](http://127.0.0.1:4210/) in two tabs. On macOS, **Play Co-op.command → 1** opens two local tabs.

### Automated regression checks

[Campaign regression](.github/workflows/regression.yml) checks pull requests and branch pushes, excluding the generated `gh-pages` branch. A new commit to a pull request cancels the previous review run. Each test job uses the lockfile and the Node version in [`.nvmrc`](.nvmrc) with read-only repository access. [Publish game](.github/workflows/publish.yml) runs independently on upstream pushes. Check results stay visible even when a new build is already [live](#github-pages-releases).

- **Build and simulation** runs the TypeScript check, bundles the production client, writes the third-party notices, stages the real client at two local paths and runs every `*.test.ts` file with two workers. These tests include the [first town and old fort](tests/kingdom-progression.test.ts) and separate rewards for the two rulers.
- **Chromium 1–4** divide the browser suite across four runners. Each runner uses one worker, local signaling, a fresh browser profile and the game's Canvas renderer. This keeps software WebGL from delaying both players' inputs on a shared virtual CPU. A failure in one group leaves the others running. Focused tests marked with `test.only` fail the check.
- **Chromium launcher** first runs the [renderer check](tests/renderer.spec.ts) with WebGL. The check samples the game image, moves the hero and verifies that the world still renders after a resize. The job then starts the packaged game on loopback and runs the two launcher scenarios separately. They check room traffic, private files and reconnection after a socket drops. Test the Finder shortcut, real Wi-Fi and a second computer separately.

For a browser failure, open the failed job under **Actions** and find the test file and line. The run keeps available failure screenshots and page context for five days. To reproduce a regular browser group, install Chromium and run the command below with the group number from the job.

```sh
PLAY_RENDERER=canvas npm run test:e2e -- --forbid-only --workers=1 --grep-invert 'mac-launcher\.spec\.ts' --shard=1/4
```

The renderer check also runs in the regular Canvas suite. To repeat the WebGL check, run `PLAY_RENDERER=webgl npm run test:e2e -- tests/renderer.spec.ts`. Leave `PLAY_RENDERER` unset for normal browser selection. This switch only affects Playwright.

To check the launcher locally, start `node scripts/lan.mjs --mac local --no-open --port 4312`. In another terminal run `PLAY_RENDERER=canvas PLAY_MAC=1 PLAY_URL=http://127.0.0.1:4312/ npm run test:e2e -- tests/mac-launcher.spec.ts`. Stop the server with **Ctrl+C** after the run.

### Where to find regression coverage

| Area | Simulation checks | Browser checks |
| --- | --- | --- |
| Pages and local saves | [Branch names, file replacement and site preservation](tests/pages.test.ts), [save isolation and recovery](tests/campaign-recovery.test.ts) | [Homepage and two previews, invitations, independent updates and offline restarts](tests/pages-scope.spec.ts) |
| Shared and separate kingdoms | [Training and refits](tests/kingdom-doctrine.test.ts), [last stands and honors](tests/kingdom-honors.test.ts), [regroup thresholds](tests/kingdom-cohesion.test.ts), [raid receipts and horn rewards](tests/kingdom-disruption.test.ts) | [Consent, both councils, personal rosters and rejoining](tests/kingdom-room.spec.ts) |
| Mounted movement and orders | [Guest movement](tests/guest-walk.test.ts), [mounted orders](tests/mounted-orders.test.ts), [summons](tests/summon-orders.test.ts) | [Host and guest movement, commands and reconnects](tests/expedition.spec.ts), [500 troops and six squads](tests/festival.spec.ts) |
| Construction and recruitment | [Safety and automatic repairs](tests/maintenance.test.ts), [capture and demolition](tests/capture-regression.test.ts), [limits and reserve forecasts](tests/growth-ui.test.ts) | [Keep and replacement confirmation](tests/decisions.spec.ts), [town projects](tests/construction.spec.ts), [both recruitment streams](tests/growth-ui.spec.ts) |
| Materials and trade | [Collection crews](tests/supply-crews.test.ts), [outpost income](tests/site-yield.test.ts), [rewards and losses](tests/reward-changes.test.ts) | [Stock and navigation](tests/material-ledger.spec.ts), [caravan protection](tests/convoy.spec.ts), [foreign caravans](tests/highway.spec.ts), [notifications](tests/reward-ticker.spec.ts) |
| Player progression | [Personal loot](tests/personal-loot.test.ts), [skills](tests/talents.test.ts), [replacement eligibility](tests/recruit-exchange.test.ts) | [Skill choices](tests/hero-talents.spec.ts), [choices after leveling](tests/lineage-picker.spec.ts), [full-army replacement](tests/recruit-exchange.spec.ts) |

The two-player tests run a real host and guest in separate browser contexts. Some scenarios use a seeded local worker to reach a specific battle or town. For events such as boarding a ferry, the test can hold a simulation frame while the guest reconnects, then resume the same game to verify the landing. Run those tests with the local Playwright server. A hosted build has no test setup hooks. To reproduce a simulation result on a laptop with a smaller worker pool, run `node --import tsx --test --test-concurrency=2 tests/*.test.ts`.

### Install, backup and touch checks

Run the focused Playwright suite in a disposable browser profile. It builds an isolated production client for the offline and update cases and uses simulated campaign data. It does not need a live deployment.

```sh
npm run test:e2e -- tests/installed.spec.ts tests/pages-scope.spec.ts tests/campaign-backup.spec.ts tests/device-layout.spec.ts tests/touch-controls.spec.ts
```

See Apple's instructions for [iPhone](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27) and [iPad](https://support.apple.com/en-ca/guide/ipad/ipad8f1f7a29/ipados) and WebKit's [safe-area guide](https://webkit.org/blog/7929/designing-websites-for-iphone-x/).

For a device check, rotate between portrait and landscape in Safari and in the installed app. Check the top controls, the bottom row in the council, the keyboard in **Join**, two-finger dragon movement and the last action in **Local save**. Test a cold offline launch and a return to the title screen after an update.

### A short playtest for this branch

1. Start a shared kingdom. Send the guest to open a chest, order **Hold** and reload the guest tab. Check that the same hero, equipment and orders return. Have the host keep moving while the guest opens **B**.
2. Enable separate kingdoms in the lobby, ready up and change **Friendly fire**. The guest must accept updated lobby settings. After launch, declare war in **Esc**, try capturing a defended flag, then make peace. Check both screens, save and rejoin.
3. Queue a project with a missing material. Fetch it, watch the crew start and follow the next shipment. Compare the store after a successful defense with one after a raid.
4. In a separate Solo profile, save during a delivery or apprenticeship. Continue at the same address. Check the wagon, people, queue and flag. Return to Frosthaven and revisit the playtest question.

A local two-tab test covers lobby and game behavior. Check two computers on the intended network separately to verify connectivity and responsiveness.

[How we prototype](AGENTS.md) · [Multiplayer port notes](MULTIPLAYER-PORT.md) · [Historical guides and playtests](archive/README.md)

## Hosting and privacy

Run `npm run build` and serve `dist/client/` over HTTPS. Keep `index.html`, `release.json` and `sw.js` revalidatable. The bundle uses relative paths. Do not redirect missing assets, service-worker scripts or update metadata to a login document with an HTTP 200 response.

### Who sees page views

The public defaults live in [`src/hosting.ts`](src/hosting.ts). A normal launch can send an aggregate page view on two sites.

| Site | What the game sends |
| --- | --- |
| [The author's GitHub Pages site](https://leo10250.github.io/Commander-Sim/) and its subdirectories | One fixed launch message to a separate [measurement page](https://tongze-analytics.vercel.app/commander-sim.html) operated by T-Mao. Vercel Web Analytics counts visits to that single path. The game supplies no referrer, room code, page URL, query string, player name or campaign data to the measurement page. |
| `https://commander-sim-beta.vercel.app` | A page view through that deployment's own Vercel Web Analytics endpoint. The game removes the query string and fragment from the reported page URL. |

GitHub Pages serves static files. It does not run the Vercel endpoint. The game loads the small measurement page in an isolated frame and sends it a fixed message. The receiver checks the parent origin and accepts the message once. The dashboard reports the two sites separately. The Pages report starts when the maintainer publishes the updated bundle. Previous traffic cannot be recovered. These are visits, not counts of games, players in a room or completed campaigns.

Both integrations skip offline launches, local room servers and browsers that signal Do Not Track or Global Privacy Control. Content blockers may also prevent a view from being recorded. The game does not submit gameplay events to analytics. See [Vercel's Web Analytics privacy information](https://vercel.com/docs/analytics/privacy-policy) for how requests are processed.

### Support and deployment settings

On hosted HTTPS builds, **Support T-Mao** opens [T-Mao's Stripe Payment Link](https://buy.stripe.com/4gM3cwekGgA8cdj72K8IU00) in a new tab. Support is voluntary. It grants no items, advantages or access. The game does not embed checkout or handle payment details.

| Build-time setting | Effect |
| --- | --- |
| `VITE_WEB_ANALYTICS=0` | Disable analytics, including on both configured sites. Other hosts have no analytics by default. |
| `VITE_WEB_ANALYTICS=1` | On your own Vercel HTTPS deployment, use its own Web Analytics endpoint. Enable Web Analytics on that project first. The registered Pages site keeps its separate receiver. |
| `VITE_SUPPORT_URL=off` | Hide the support link. |
| `VITE_SUPPORT_URL=https://buy.stripe.com/…` | Substitute a public Stripe Payment Link. Other origins are rejected. |

To publish a build without either integration, set both switches before running Vite. For example, in a POSIX shell run `VITE_WEB_ANALYTICS=0 VITE_SUPPORT_URL=off npm run build`. These settings are visible in the client bundle. Keep secrets, dashboard credentials and Stripe keys out of `VITE_` variables.

### GitHub Pages releases

**Play as soon as the build is ready.** A push to a branch of `Leo10250/Commander-Sim` containing [Publish game](.github/workflows/publish.yml) starts a release immediately. A merge counts as a push to the destination branch. Open **Actions → Publish game → Summary → Play this build**. The link appears after GitHub Pages serves that commit. Both the homepage and branch previews follow this rule.

**Campaign regression** runs in parallel. Type errors, failing tests and cancelled checks do not block or undo a release. A live build can have gameplay bugs. If installation or bundling fails, the previous site remains in place. If publication fails after the site commit, check the live version before retrying.

| Source | Destination under `https://leo10250.github.io/Commander-Sim/` |
| --- | --- |
| `main` | The project homepage at `/Commander-Sim/` |
| `feature/unknown-world-integration` | `branches/feature--unknown-world-integration/` |
| `balance` | `branches/balance/` |
| Pull request, fork, manual check or deleted branch | Checks only. The published site stays as it was. |

Share the link for the same build with both players. New pushes reuse the branch URL. Slashes become `--` for ordinary lowercase names. [The path generator](scripts/pages.mjs) adds a short hash for ambiguous, mixed-case, non-ASCII or unusually long names. Deleting a source branch leaves its last published preview in place.

**How publishing works**

1. Keep **Settings → Pages → Deploy from a branch** set to `gh-pages` and `/ (root)`. The [publisher](scripts/publish-pages.mjs) checks this setting before writing. It uses GitHub's built-in token, with write access to repository contents and Pages limited to this job.
2. A read-only job runs `npm ci` and `npm run build:client` to bundle the game and include its third-party notices. The publishing job downloads the artifact from the same run. All releases share a queue. Each job fetches the latest site, checks the source branch tip and skips an outdated release. It replaces only that game's client files and assets. Other previews, the older game directories and a custom domain file stay intact.
3. The job pushes a regular commit to `gh-pages`. It reuses a Pages build for that exact site commit if GitHub already started one, or requests a build if needed. It then checks the live `release.json` and `index.html`. The summary records both the source commit and the publishing commit. If verification times out, check the Pages build log and the live release before retrying.

**Check or retry a release**

- Run `npm run build:client` followed by `node scripts/publish-pages.mjs check` to stage the client in a temporary directory without contacting GitHub. Use `npm run build` to include the TypeScript check.
- To retry a push, use **Re-run all jobs** on that push's **Publish game** run. From a clean upstream checkout at the pushed tip, `npm run deploy` uses the authenticated GitHub CLI to find the same run and retry it if it has finished. Local files stay on your computer.
- To roll back, revert the source change on the affected branch and push the revert to publish it. A preview can be updated without changing the homepage.

Campaign backups remain local. Multiplayer shares the data needed to play the current match with the other participant. Share invitations only with people you intend to invite.

## Credits and rights

[Commander Sim](https://github.com/Leo10250/Commander-Sim) was created by Leo10250. This contribution builds on the Unknown World campaign and the two-player co-op branch. The original project, new contributions and third-party assets remain the property of their respective rights holders.

**All rights reserved by the respective rights holders, except where separate licenses or applicable terms grant permission.** This contribution does not change the upstream licensing terms. The production build includes dependency and font licenses in `THIRD-PARTY-NOTICES.txt`, assembled by [the notices script](scripts/notices.mjs).
