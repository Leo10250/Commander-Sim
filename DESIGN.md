# Commander Sim

**Latest v1 requirements** · [51–74, integration order and design decisions](docs/ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

**最新 v1 要求** · [51–74、实施顺序和设计取舍](docs/ARMIES.zh-CN.md)优先于此前的军令、队形、编制、恢复与事件规则。

**Next implementation** · [Progression and discovery v1](docs/PROGRESSION.md) · [文明发展与探索](docs/PROGRESSION.zh-CN.md) · [Acceptance tests](docs/PROGRESSION-TESTS.md) · [Astra handoff](docs/ASTRA-HANDOFF.md)
Use v1 for decisions 32–50. The [approved extension](docs/FRONTLINES.md) and [补充规范](docs/FRONTLINES.zh-CN.md) govern continuous recruitment, fortifications, tactical squads and skill cards. [Battle for Alder Basin](MULTIPLAYER.md) and [桤木谷地争夺战](MULTIPLAYER.zh-CN.md) cover the rest of the main match. The [bilingual field guide](docs/Commander-Sim-Guide.html) and the experiments below record earlier ideas. Shared world events belong to the standard match. Two-flag victory stays in Conquest.

The [playable build](README.md) at 3161b4b is a browser-hosted room-code game. The sections from “First playtest” onward record earlier experiments and longer-term alternatives, including the original mirrored melee demo.

## Progression in standard multiplayer

Keep these three progress tracks distinct in play and on screen. See [eras and technology](MULTIPLAYER.md#eras-and-technology) and the [implementation backlog](BACKLOG.md).

- **Commander.** Earn personal equipment and skills through combat. Keep them through a commander death. A soldier under direct control keeps their own gear. Everyone starts fresh on rematch.
- **Civilization.** Both sides start equal and advance independently. Steady progress rewards survival. Captures, defense, construction, raids and major battles can open an early training window. Technology unlocks options while manpower stays finite.
- **World.** A shared timeline and local conditions determine possible encounters. A Blood Moon can strike two armies in different eras. Each gets the same warning and a chance to respond.

In the next version, enter battle with commander gear and specialization. Choose a family at Settlement, a compatible final branch at Strongholds and one outside technique at Great Powers. Tap **G** at a landmark or hold it for a remote order. Unmade choices remain open. The published build’s automatic lobby route is superseded.

**Stolen technology** rewards a raid with a specific asset. Workers might restore one captured tank while the commander holds off the enemy. The tank needs a crew, can be lost and grants no production rights. The raid leaves both chosen paths intact.

**Visible progress.** Let the territory evolve while living soldiers change gear through real training. Keep the commander the same size as human troops. Teach actions through previews and results. Measure whether players fight twice with their late army before changing reserves. See the [verification plan](docs/PROGRESSION-TESTS.md).

## First playtest

Two friends on separate internet connections should be able to open a private invite link on a Windows PC and an M1 Max MacBook, play a 1v1 in their browsers and immediately rematch. The first test is whether they want another round with the same map, weapons and soldiers. All tuning numbers below are starting points for testing.

Give each player a sword, a shield bash, a dodge and the same heavy attacks. Start with one field, two camps and identical barbarians. Scale up to 250 soldiers per side. Soldiers pick targets and fight on their own. One order applies to the whole army. Start with follow, hold and charge. A camp is vulnerable while enemy soldiers are inside its perimeter. Destroy it to win.

## Territorial conquest

The larger map has multiple settlements and strongholds that either side can conquer in any order. Control can change hands. Each place should alter a local fight, a route or where soldiers arrive. Players can bypass any single castle and still threaten the enemy camp.

The [Alder Basin research and playtest plan](docs/territory-research.md) proposes two villages, a keep and a ferry. Test one optional detachment and a rule that any two holdings allow an army to damage the enemy camp. Keep the original camp fight as a comparison. The number of sites, rewards and victory rule are open for testing.

## Controls and combat feel

| Action | Mouse and keyboard | Keyboard and trackpad |
| --- | --- | --- |
| Move | WASD | WASD |
| Aim | Pointer, independent of movement | Movement direction by default, trackpad to override |
| Light / heavy attack | Tap / hold left click | Tap / hold J |
| Block / parry | Hold / time right click | Hold / time K |
| Dash | Space, in the movement direction | Space, in the movement direction |
| Bash / special / horn | Q / E / R | Q / E / R |
| Follow / hold / charge | 1 / 2 / 3 | 1 / 2 / 3 |
| Zoom | Wheel | Two-finger scroll or minus / plus |
| Toggle auto-attack | F | F |

Each player can enable auto-attack independently. Show its status and save the preference locally. In keyboard mode, aim toward the closest enemy within reach in the forward arc. Keep the current target while it remains valid to avoid jitter. A deliberate pointer movement takes over aim. Ignore small trackpad drift. Never chase, swing behind the player or automatically spend stamina.

Auto-attack requests one basic swing at a time. Manual actions take priority over any new swing. In both modes, allow a dodge or block to cancel a light windup before contact. Once a heavy swing commits, its recovery matters. Briefly buffer a deliberate defense during recovery and execute it at the first legal moment. Never queue a chain of automatic swings. Apply the same reach, damage, timing and recovery rules to both players.

### Stamina and movement

- Start at 100 stamina. Movement and basic attacks are free. Spend 20 on a heavy swing and 25 on a dash. Keep special abilities on cooldowns.
- Try regenerating 25 per second after 0.5 seconds without spending. Try 10 per blocked hit with a combined cap of 20 per 0.25 seconds for ordinary soldier hits. A perfect parry restores 15. Let players move and attack at zero stamina.
- Allies yield. Enemies can surround the player. Dash through infantry. Walls and large obstacles stop dashes. Heavy hits knock enemies back.

## What the player reads

Regular swings wear you down in a crowd. A handful of dangerous attacks make you choose when to commit. The same cues mean the same thing for both teams, including when a human uses the move. Teach the cues one at a time.

| Attack | Tell | Response | What the army gains or loses |
| --- | --- | --- | --- |
| Axe sweep | Weapon lifts over one shoulder. A broken arc fills over about 1 second. | Bash during the windup to cancel. A dodge also saves you. | The sweep continues through a dodge and can kill your guards. An interrupt protects the whole line. |
| Armored rush | Shoulder drops. A solid lane narrows and locks direction half a second before impact. | A bash glances off. Step aside once the lane locks or dodge through the hit. | Bait the rush away from your troops. A miss leaves the attacker exposed. |
| Volley, later | An archer squad raises bows together. One shared landing area appears. | Leave the area or disrupt the squad before release. | Holding a narrow gap becomes risky. Pull back or commit to a breakthrough. |

A light swing clears a few soldiers. Committing to another swing costs enough time to miss a defensive opportunity. A missed heavy attack leaves about a second for retaliation. Give impacts a short local hit reaction, a clear sound and knockback. Keep the other player's clock running.

### Keeping a battle readable

- Use original pixel-art soldiers and a slightly angled top-down camera that follows the player smoothly. Keep the same maximum viewing area for both players. Fade tall structures that would hide the controlled unit or an incoming hit. Check that a ground warning matches the actual hit area at every zoom.
- Keep commanders and infantry the same body size at every zoom level. Give each commander a distinctive cape and a ring at their feet.
- Place a small overhead marker above the character you control. When your commander falls, move the marker to the soldier you take over. Check that both players can spot their new soldier immediately in a crowd at the widest zoom.
- Show small attacks through poses alone. Reserve ground markings for heavy attacks that threaten you or nearby allies. Distinguish them with shapes, timing and sound as well as color.
- Stagger AI special attacks near each player. Start with at most two overlapping threats and leave a way out. Never suppress a human attack to meet this limit.
- Limit how many infantry can physically reach a commander. Ordinary hits deal damage without repeatedly stunning the player. Preserve room to dodge through a crowd.
- Commit the direction of a heavy attack before impact. Both players should see the same final path. Test on two machines with real network delay early.

## After a commander falls

Start with a 30-second return timer. Immediately take over a nearby friendly soldier. Keep orders, a dodge and a weapon-specific way to disrupt an enemy. Use the soldier's normal health and damage. Transfer again on death without extending the timer. If no one is available, keep orders active and take over the next reinforcement.

Respawn at a safe rally point behind the line, with the camp as fallback. Ability cooldowns keep ticking. Try 45 and 60 seconds in separate rounds only if soldier play stays interesting. Compare time away from the front, including travel, and how often the first death decides the match.

## Questions for the first rematch

1. Could both players explain the last big hit they took and how to avoid it?
2. Did either spend a bash to save soldiers, bait a rush or punish a missed attack?
3. Did the player who died keep taking risks after returning? What did they accomplish as a soldier?
4. Was another round worth playing without unlocks or upgrades?
5. Swap control modes. Could the keyboard player dodge and parry on purpose in a crowd without touching the trackpad? Did either player feel forced into an unwanted attack?

## Online play

The GitHub Pages build uses PeerJS for signaling and a WebRTC data channel between two browsers. A worker on the host runs combat at 60 Hz and infantry at 30 Hz. Position updates are sent up to 30 times per second. For public matchmaking, the following earlier proposal for a dedicated server remains an option.

- Use TypeScript and Vite for the browser client. Draw pixel-art sprites in batches with [PixiJS and WebGL](https://pixijs.com/8.x/guides/components/renderers). Aim for 60 FPS on both screens at the widest zoom. Keep rendering separate from the combat simulation.
- Host the game and a persistent Node.js match server near the players. Use HTTPS for invites and secure WebSockets for the match. One invite reserves the second seat. Support reconnect and rematch. The server owns armies, hits, stamina, cooldowns and objectives. Let the browser show movement and dodge immediately, then correct against the server.
- Start at 30 simulation updates per second. Timestamp attack cues. Prioritize immediate combat events and nearby units. Send static map data once, building and objective changes as events, and less frequent updates for distant soldiers. Limit queued state updates on slow connections and send a fresh baseline when needed. See [MDN on WebSocket buffering](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket).
- Define troop statistics, attack patterns and target preferences as data. Use a spatial grid for nearby targets. Share a [route field](https://www.redblobgames.com/pathfinding/tower-defense/) among units heading to the same destination. Refresh affected routes when a gate opens, an obstacle changes or the army gets a new objective.
- Store independent capture sites and traversable routes separately. Each site defines its capture area, owner, defenders, contest rules and local effects. Each route defines movement cost, width and any temporary restrictions. Taking a site can change an approach without requiring a fixed sequence of conquests.

### Performance checks

Run `node bench/siege.mjs` with Node.js 22 or newer. It measures a simplified server workload with two melee profiles, towers, a narrow opening and a scripted breach that changes the destinations. Each army size gets a warm-up and three 30-second simulated runs. The full-state estimate assumes 12 bytes per soldier at 15 updates per second per client. The test excludes network transport, rendering, commander skills and real capture logic.

For the first hosted test, compare a duel, 250 vs. 250 and a 1,000 vs. 1,000 stress run. Record frame time on both machines, server update time, bytes per player and whether each player can still dodge a committed strike. Repeat with 100 ms round-trip delay. Aim for 95% of server updates under 16 ms to leave headroom in the 33 ms budget. Investigate slow frames, slow server steps and network delays separately.

## Backlog

The [feature backlog](BACKLOG.md) and [简体中文待办清单](BACKLOG.zh-CN.md) track current ideas and suggested playtests. The four original themes below are preserved for context.

- **Split commands.** Keep everyone selected by default. Try left wing, center and right wing first so even identical barbarians can flank. Add unit-type selection for archers, cavalry and builders. Reuse the same orders, including move and retreat.
- **Loadouts.** Mix weapons, armor and skills. Explore greatswords, twin axes, hammers, spears, shields and bows. Preserve equal access in competitive play. Try a rally horn charged by fighting on the front line.
- **Campaign.** Conquer nations with distinct armies and unlock new tools. Add defense, rescue and siege missions, fortifications, builders and siege units.
- **Civilization branches.** Follow a common tribal opening with archers and specialized infantry. Industry leads to Modern or Alien, Arcane to Magic or Mythic, and Savage to Horde or Monster. Preserve readable counters across branches.
