# Commander Sim archive

These are historical guides, plans and playtests. For the current direction, see the [project README](../README.md). The [Enemy Empire brief](docs/ENEMY-EMPIRE.md) records the last experiment before the sandbox direction.

## Battle for Alder Basin

**[Play Progression & Discovery v1](https://leo10250.github.io/Commander-Sim/progression-v1/)** · [简体中文](README.zh-CN.md) · [Playtest results](docs/RESULTS.md) · [Previous build](https://leo10250.github.io/Commander-Sim/alder-basin/) · [Original demo](https://leo10250.github.io/Commander-Sim/)

> **Playable now** is Progression & Discovery v1. This guide covers the existing game. [Civilization & Expansion](docs/CIVILIZATION.md) is [planned](docs/CIVILIZATION-PLAN.md), unpublished work. Repairs are still individual in B. O toggles Auto and F interacts.

A browser game for two commanders or one player against AI. Fight as the soldier under the gold marker. Grow your civilization in battle, defend your recruits and lead ground troops into the enemy's camp.

**Try 100 per side first.** Turn on auto-attack with the button or **O**. Follow the gold pointer, clear the village guards and keep enough ground troops in the ring for six seconds. Press **B**, pick the village and order a barracks. Leave while a soldier builds. In Era II, **hold F** to inspect three families. Check the destination, use **Tab** to switch to home if offered, then choose **1–3** or release F to cancel.

![The two armies face each other in Alder Basin](../public/alder.png)

## Play together

1. On a PC and a Mac, open the **same** v1 link in current desktop browsers. Use the language switch at the top right. Both players need the same room protocol (17). The two older demos remain separate.
2. The host selects **Create room**, then Duel or **40**, **100** or **250** soldiers per side. Share the six-character code or the invitation link privately.
3. On the other computer, use **Join room**, enter the code, choose your gear and select **Ready up**. The link fills the code in for you. Each player controls auto-attack independently.
4. The host starts the battle and keeps the tab open. Request a rematch on both sides, or return to the room to change size. Both armies start equal. Technology, captures, research and veterans reset between battles. Seen Chronicle entries stay on this browser.

In practice you can pick the first event, including a Blood Moon. Online the first event is random. Duel is a separate timing exercise with fixed equipment.

## Camp assault

Destroy the enemy home camp to win. An attacking ground soldier inside its dashed ring opens the camp to damage. You can also attack once the defenders have no ground troops or both outer strongholds are destroyed. Ruined strongholds can be repaired. Damage already done to the camp sticks. An army running out of soldiers never ends a match. At **20 minutes** the healthier camp wins. Duels compare commander health after 10 minutes. Ties are draws.

| Starting soldiers per side | Starting reserves | Full wave | Without yard |
| ---: | ---: | ---: | ---: |
| 40 | 20 | 6 | 4 |
| 100 | 50 | 15 | 10 |
| 250 | 125 | 38 | 25 |

Every 20 seconds when ranks have openings, a wave can spend the available reserves. A vacancy must have existed for at least 18 seconds. The store has a hard ceiling equal to the starting reserve. At 100 per side, **0 / 1 / 2** working barracks train **2 / 6 / 8** soldiers per minute. Closing a barracks removes its income. Expanding the field cap creates open positions. Neither action instantly adds soldiers. **Z** shows the next recruit, departure, safe route, previous arrivals, current roster and veterans.

A safe friendly village or outpost can stage up to half the wave. If an approach becomes unsafe, inspect the fallback with Z and pick another rally point in B. If every route is blocked the wave waits. A commander returns after 30 seconds. Play on as a surviving soldier, including army orders, without restarting the timer on further deaths. If nobody is alive, wait for a wave or the commander.

## What to fight over

| Objective | How to use it |
| --- | --- |
| Village or outpost | Recruit faster with barracks, change training with a range, or protect the site with a tower. All three decisions have visible tradeoffs. |
| Home bastion and muster yard | Each reduces camp damage. Upgrade the bastion to Fort (II) then Castle (III). Repair a broken yard to restore the wave ceiling. |
| Crown Keep | Take the central stronghold for volleys. Bring siege units or break a gate to enter fortifications. |
| **Reed Ferry** | For a flank, open **B → Ferry → Capture**. After taking the flag, **B → Ferry → Ferry raid** or tap **F** at the flag or a pier. Check the destination and protect the flag through boarding. |
| Discoveries | Tap **F** for the local reward, or inspect an eligible alternative with **V** and confirm with Enter. Some rewards improve the next E. A stolen major and a native major share one slot. |

**Why use the ferry?** It sends a separate party around a defended crossing. It leaves the commander on foot. A compatible guard group at the departure pier can be used. Otherwise about 15% of eligible ground troops on that bank gather, up to 20. Allow time to reach the dock, then four seconds to board. Contesting the ferry interrupts boarding. The party raids the marked active enemy producer on the opposite bank. If the chosen building disappears before landing, it guards the landing instead. Watch the squad strip and minimap. In a two-client 100-a-side playtest, 12 raiders destroyed the undefended yard and reduced enemy wave capacity **15 → 10**. The enemy still had a functioning barracks.

**B is the construction desk.** Open it anywhere. Arrows left/right change site, Tab moves between groups and available actions, up/down selects a card, Enter places the order. The minimap also locates sites. Keep fighting while a worker travels and builds. Home has three ordinary slots. Other buildable sites start with one and gain a second in III. Open upgrades for the next tier, repair or downtime. To change a full site, select an existing building, choose replacement or removal, review the loss and confirm again. Esc backs out. Technology landmarks have separate space.

**Three kinds of progress.** The world changes for everyone at 1, 4 and 8 minutes. Your army earns its own eras at 100, 162 and 228 points. The commander earns personal ranks in combat. Choose Industry, Arcane or Savage in II. In III take Modern or Alien, Magic or Mythic, Horde or Monster respectively. In IV a prepared major needs its landmarks, an eligible crew and an open slot. Optionally choose a technique from a different family. Loss of technology can suspend training. A Blood Moon threatens both fronts and rear production. Hunt the four marked callers to scatter their packs.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrows, mouse aim | Move and face. Hold Shift to march with troops. Arrows navigate a focused panel. |
| J or left mouse | Tap to attack, hold for a heavy attack (20 stamina). |
| K or right mouse | Guard, or time a parry to recover 15 stamina. |
| Space, Q, E, R | Dodge (25), interrupt, rush, horn. Sidestep or parry an armored rush. The horn speeds attacks for six seconds. |
| **O** or Auto | Toggle free frontal basic attacks. Aim with movement on a trackpad. J or K restores keyboard aim. |
| I, left/right | Inspect ability, cooldown, range, current equipment and any one-use effect. |
| 1 / 2 / 3 | Follow, defend this flag, charge. The main body obeys even with separate squads deployed. **Hold 1** recalls all. |
| 4 | Pin or release ranged support. Tap 1 to release and follow. |
| T | Hold to aim and release to commit, or tap twice. Use arrows or pointer for target, 1–3 for group, ± or wheel for 10/15/30/50%. In aim, B reinforces and C recalls one group. Esc cancels. |
| **B**, tap **F**, X | Manage any site, act nearby, begin or cancel a local replacement. With X active, F at the original plot demolishes it. |
| Hold **F**, Tab, 1–3 | Inspect eligible landmarks, switch sites if offered, choose. Change the plan during the 1.5-second commitment window before construction starts. |
| Z, V, L | Supply and roster, discoveries, Chronicle. |
| ± or wheel, Esc | Zoom outside squad aim. Esc closes the active panel or opens the menu. |

## Connections

GitHub Pages serves the static files. The host’s browser runs the simulation. PeerJS Cloud introduces the two players, then WebRTC carries inputs and match snapshots directly. Share a code only with a trusted opponent. Someone who knows it can claim an open seat, and a direct connection can reveal network addresses to the other player. The game needs no camera, microphone, account or download.

- A guest can reload the same tab to reclaim their seat within 45 seconds. Closing or reloading the **host** ends the room. If the room is gone, create a new one.
- Each player can choose their own language, sound, auto-attack and reduced motion settings. Practice pauses when the menu opens. Online battles continue while a player reads the menu.
- If connection fails, double-check the code and try another network, such as a phone hotspot. Some routers and managed networks prevent direct WebRTC. This build uses [Cloudflare STUN](https://developers.cloudflare.com/realtime/turn/) and Google STUN for address discovery. It has no dedicated TURN relay. [PeerJS retired its public relay](https://github.com/orgs/peers/discussions/1172).
- This is a first playtest for friends. The host's browser determines hits and outcomes. Hardware and network conditions affect how the battle feels.

## Development

Use Node.js 22.12 or newer. The app uses TypeScript, Vite, PixiJS and PeerJS.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Combat, AI, input buffering, respawn and snapshot tests |
| `npx playwright install chromium` | Install the browser for automated playtests |
| `npm run test:e2e` | Launch a local signaling server and play through two-client matches |
| `npm run bench` | Measure the shipped simulation and snapshot costs without rendering |
| `npm run bench -- --stress` | Add a synthetic 1,000-per-side workload outside the lobby limits |
| `npm run pace -- 100 127` | Compare scripted matches by army size and world seed |
| `npm run pace -- 100 audit charge-charge equal` | Repeat the same orders and loadouts on 32 maps to check side bias |
| `node --import tsx bench/fortifications.ts` | Compare walls, melee and six squads |
| `node bench/play.mjs local 100 377 swap flank` | Two Chrome processes play a full ferry raid on loopback |
| `npm run build` | Type-check and build the static site into `dist/client` |
| `npm start` | Preview the production build locally |
| `npm run deploy` | Build and publish this preview under `progression-v1/` on `gh-pages` |

This branch publishes into `progression-v1/` under the Pages root. Keep the trailing slash in links. Vite uses relative URLs so deployment works in a repository subdirectory. To use an installed Chrome for Playwright, set `PLAY_CHANNEL=chrome`. Set `PLAY_URL` to the published URL including the trailing slash to test the live service. Local tests use a loopback-only PeerServer. For a custom PeerServer, set `VITE_SIGNAL_URL` to its public base URL when building. Keep secrets out of all Vite client variables.

A host web worker advances combat at 60 Hz and infantry at 30 Hz. It sends up to 30 snapshots per second. Each Basin soldier slot uses ten bytes plus shared match metadata. The renderer batches sprites from an original pixel atlas and draws attack indicators in a separate layer. The title illustration was made for this game with OpenAI image generation. Sprites, terrain and sound cues are generated in the client. Font and library licenses ship in `THIRD-PARTY-NOTICES.txt`.

[Match design](MULTIPLAYER.md) · [Balance and verification](docs/RESULTS.md) · [Implementation log](docs/IMPLEMENTATION.md) · [Backlog](BACKLOG.md)
