# Porting multiplayer to a newer campaign

Start from the newer branch and read its README and agent instructions. That branch defines the game, including progression, combat, controls, world rules and saves. Use `feature/two-player-coop` as a playable reference for how two people experience it together.

## Decide what crosses over

Review the co-op changes since the two branches diverged. Several commits mix networking, gameplay and fixes, so merging the branch wholesale risks undoing newer mechanics.

- **Multiplayer and the fixes below** belong in the port, including improvements that also benefit solo play. Preserve the outcomes using the newer mechanics. If the destination already handles a case, verify it. If a feature was retired, record that and leave it retired.
- **Other game-breaking fixes** can cross over when the failure still applies. A blocked campaign or lost progress can qualify. Carry over the smallest fix that fits the current design and a test that demonstrates why it matters.
- **Leave behind** unrelated experiments, balance changes, old campaign rules and incidental interface changes. If a mixed change is hard to separate, describe the player-visible failure and solve it in the newer game.

## Preserve the multiplayer experience

**One world, two players.** Keep room-code play across networks, lobby agreement on the rules and guest reconnection. The host runs one authoritative simulation, validates both players’ commands and sends each player their own view of the world.

**Two ways to rule.** Each player controls their own hero, army, inventory and rewards. Keep the rival AI active. A shared kingdom pools national progress. In **Separate kingdoms**, each ruler has independent territory and progression on the same map. The rulers are allies unless they enable **Friendly fire** in the lobby for full PvP, including attacking each other’s armies and capturing towns.

**Ownership follows the action.** For each new mechanic, decide what belongs to the world, a kingdom or a player. Track who acted through detached troops, delayed effects, deaths and reconnects. Check permissions in the simulation and show each player only the actions they can take.

**Both players keep playing.** Adapt solo pauses, menus and story transitions so one player’s choices cannot strand the other. Keep multiplayer sessions isolated from solo saves.

## Known fixes to carry forward

Try these with the guest doing the work and the host idle nearby. Then swap roles. The names identify examples from the co-op branch.

| Situation | Expected behavior |
| --- | --- |
| Territory | In separate kingdoms, only the owning ruler can hire from a workshop, even with both rulers standing in town. |
| Eternal Crown and Black Bell | Crown progression and rites are personal. Either captain can resolve a cleared bell independently, once per bell. Only a captain who earned raising power can use it. Their undead follow them. |
| Loot and world events | Weapons and armor go to the finder, shrine powers and event recruits to the activator, boss credit to contributors and trading-port income to the port owner. A unique find can be claimed only once. |
| Walking Citadel (行走巨城) | The liberator gets command and keeps it after reconnecting. A stray final hit from the host cannot steal it. Other liberated troops also follow their rescuer. |
| War drum (战鼓) and Crown of Blades (万剑王冠) | The guest can take and use the orc drum, defeat the crown bearer and claim the crown. Each power and its effects belong to the player who acquired it. |
| Standards and ferries | Either captain can recover their own fallen soldiers’ standards. Sending a ferry takes only the ordering player’s troops. |
| Army commands under lag | Send Charge, then Hold before the first reply arrives. The guest’s troops finish on Hold and the host’s orders stay unchanged. |
| Wolf attacks | Followers prioritize wolves threatening their commander even with a closer distraction. Explicit Hold and Return orders still stand. |
| Auto-attack | After clicking Auto, pressing Enter or giving live orders must preserve each player’s chosen setting. |
| Orchard evacuation and Miko | The escorting captain earns the horn reward, even through detached troops. Miko waits for the guest to accept the contract after the rescue. |
| Healing and enemy targeting | Garrick, Bell House aid and orchard healing reach eligible guests. An enemy forge targets a guest in range even when the host is far away. |
| Late-game performance | With two large armies, guest movement and orders stay responsive both while the host plays and after the host switches tabs. Check guest rendering, network updates and simulation timing separately. |

## Prove the port in the newer game

Bring up a room, then play through a new campaign feature end to end. Use the co-op branch’s `expedition` and `kingdom` tests as examples. Try a shared kingdom, allied kingdoms and PvP. Race for one reward, separate the armies and reconnect. Verify solo play and save recovery still work.

At handoff, summarize what carried over, where the newer rules changed the experience and which checks failed, no longer apply or remain untested.
