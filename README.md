# Commander Sim · Battle for Alder Basin

**Latest v1 requirements** · [51–74, integration order and design decisions](docs/ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

**[Open the Alder Basin playtest](https://leo10250.github.io/Commander-Sim/alder-basin/)** · [Original demo](https://leo10250.github.io/Commander-Sim/) · [简体中文](README.zh-CN.md)

**Build guide** · This page describes playtest 3161b4b, including its lobby presets. The [next-phase design](docs/PROGRESSION.md) and [verification plan](docs/PROGRESSION-TESTS.md) move civilization choices into battle.

Use the **playtest link on both computers**. Look for “Alder Basin · Playtest” on the title screen. A room from the original demo uses a different protocol.

**First five minutes.** Start with 100 troops and keep the suggested route. Walk toward the nearest village north of the road, fight its guards and stay until your flag rises. Tap **G** by one of the three plots. Try leading a raid while **T** sends a small party toward another flag. Once you have archers, press **4** then **3** to keep your bows back while the front line charges. Press **1** to bring everyone home to you.

![The two armies face each other in Alder Basin](public/alder.png)

## Play together

1. Open the game in a recent desktop browser on each computer. Try Chrome on both for the first match. Use the language button in the upper right to switch between English and Simplified Chinese.
2. The host chooses **Create room**. Choose **Duel** or **40**, **100** or **250** soldiers per side. Copy the six-character room code or the invite link.
3. The other player chooses **Join room**, enters the code and selects **Ready up**. An invite link fills in the code. Each player chooses auto-attack separately.
4. The host selects **Start battle** and keeps the tab open. Both players can request a rematch. The host can choose **Back to room** to change the army size with the same code.

In practice you can choose the opening event, including a Blood Moon or an orc raid. Online the first event is random. Duel is a separate timing exercise with the original fixed equipment. A gold arrow marks your fighter. A red fan warns of a heavy swing. Press Q to interrupt it, dodge, or guard at the moment of impact. An exclamation mark identifies an axe soldier about to swing. A red lane signals an armored rush. Dodge sideways or parry it. A bash cannot stop a rush.

## Camp assault

Destroy the enemy home camp to win. An attacking ground soldier inside its dashed ring opens the camp to damage. You can also attack once the defenders have no ground troops or both outer strongholds are destroyed. Ruined strongholds can be repaired. Damage already done to the camp sticks. An army running out of soldiers never ends a match. At **20 minutes** the healthier camp wins. Duels compare commander health after 10 minutes. Ties are draws.

| Starting soldiers per side | Starting reserves | Full wave | Without yard |
| ---: | ---: | ---: | ---: |
| 40 | 20 | 6 | 4 |
| 100 | 50 | 15 | 10 |
| 250 | 125 | 38 | 25 |

The first loss starts a 20-second wave timer. Each wave spends finite reserves on the oldest vacancies. A safe village can receive part of the wave. A damaged or captured route redirects reinforcements home. Each gap must be at least 18 seconds old. The timer stops when the ranks are full or reserves run out. The scoreboard shows living soldiers, reserves and the next wave for both sides. A higher active cap appears beside the count as `/120` for a 100-soldier army. If the muster yard goes offline, `≤10` beside the timer warns of the reduced wave.

Your commander returns 30 seconds after falling. Until then you can take over a surviving soldier, dodge, guard, bash, attack and issue orders. Each new loss leaves the original timer running. If nobody is left, the camera follows your camp until a wave gives you another soldier or your commander returns.

## What to fight over

| Target | Payoff |
| --- | --- |
| Ashwick or Bramble | Secure a rally point. Barracks add reserves once per side. A training ground opens active slots. Each bonus is 20% of starting strength. With 100 starters the lifetime budget is 170 and the active cap can reach 120. |
| Crown Keep or Reed Ferry | Hold the keep to call volleys. With the ferry secured, send a squad to a pier, approach it and tap G. Cover the 14-second crossing. |
| Outposts and guarded side sites | Get a safe return point or a one-time prize such as rescued cavalry, a ward or a relic. Side sites rotate each match. |
| Yard and bastion | Raid the yard before a wave. Raise a fort or castle at your bastion or at a captured outpost. Rams and artillery can break the walls. |
| Landmark or wreck | Interrupt training by destroying a landmark. Press G by a marked prize to assign a living crew. Defend the recovery or use G to challenge an opponent's claim. A commander can use a heavy attack to destroy a hull the enemy is recovering. |

**Three separate tracks.** Combat and parries improve the commander's weapon, armor and skills. A civilization earns one point per second plus objectives, even while its commander is down. Each side advances at **100, 162 and 228**. The shared world clock schedules up to two different events with a 15-second warning. A Blood Moon threatens both sides. Bash or kill the tethered zombie, or bring the victim into a ward before the six-second bite expires. Orc raiders hunt builders and production.

**Choose a route while moving.** Pick a preset in the lobby or tap G at a landmark plot before work starts. Your normal building plot stays available. Industry leads to Modern or Alien, Arcane to Magic or Mythic, and Savage to Horde or Monster. You get one full branch and one technique from another family. If you lose a village, check your home plots. Training is suspended while a required building is offline.

**Major units and stolen equipment.** Recovering a tank or dragon uses both your single captured-asset slot and your single major-unit slot. A recovered machine or creature uses a living soldier. Once lost, it cannot be salvaged again. A recovered spell or device goes off with your next E. Claims never grant research. Equipment and advances reset each round.

## Controls

### Army orders

- **1 · Follow** calls soldiers to protect you at their normal speed. Hold **Shift** while moving to march with them. Sprinting ahead or dashing opens a gap. Soldiers fight through enemies in their path, disengage when you retreat and help attack the camp when you enter its perimeter.
- **2 · Hold here** plants a flag at your feet. Soldiers intercept intruders and return to guard the flag. Inside the ring they take 20% less damage from enemy soldiers. Commander strikes still deal full damage. Move and press 2 again to reposition the flag.
- **3 · Charge** sends the army toward the enemy camp, attacking along the way. After heavy losses a charge can briefly regroup. Press 3 again to press the attack.
- **4 · Pin** keeps fire support at the current firing line through Hold and Charge. Press 4 again to release support.
- **T · Send squad** dispatches up to one fifth of your starting troops, capped at 20. Aim at a site, face a marker with the keyboard, or click the minimap. Send again to redirect survivors. Hold T and press 1, 2 or 3 for squad-only orders. Press 1 alone to recall everyone and clear the pin.
- **G · Interact** uses the highlighted footprint for construction, upgrades, repairs, travel and salvage. A worker starts the job. You can leave immediately.

### Keys and mouse

| Action | Keyboard | Mouse option |
| --- | --- | --- |
| Move and face | W A S D or arrow keys | Move the pointer to aim independently |
| March with your troops | Hold Shift while moving | |
| Slash / heavy swing | Tap / hold J | Left click / hold |
| Guard / parry | Hold K / tap just before impact | Right click |
| Dodge through units | Space | |
| Shield bash / armored rush / battle horn | Q / E / R | |
| Follow / hold here / charge | 1 / 2 / 3 | Select the order |
| Toggle auto-attack | F | Select the auto-attack button |
| Zoom | + / − | Scroll |
| Menu and help | Esc | Top-right menu |

**On a trackpad** turn on auto-attack and move to face nearby targets. Tap J or K to return to keyboard aim. Auto-attack only performs free basic swings in front of you. Your movement, defense and abilities stay manual. A heavy swing costs 20 stamina and a dodge costs 25. A timed parry restores 15. Fight, parry or rescue allies to charge the battle horn. It speeds up attacks for six seconds. Their movement speed stays the same.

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
| `npm run build` | Type-check and build the static site into `dist/client` |
| `npm start` | Preview the production build locally |
| `npm run deploy` | Build and publish this preview under `alder-basin/` on `gh-pages` |

This branch publishes into `alder-basin/` under the Pages root. Keep the trailing slash in links. Vite uses relative URLs so deployment works in a repository subdirectory. To use an installed Chrome for Playwright, set `PLAY_CHANNEL=chrome`. Set `PLAY_URL` to the published URL including the trailing slash to test the live service. Local tests use a loopback-only PeerServer. For a custom PeerServer, set `VITE_SIGNAL_URL` to its public base URL when building. Keep secrets out of all Vite client variables.

A host web worker advances combat at 60 Hz and infantry at 30 Hz. It sends up to 30 snapshots per second. Each Basin soldier uses nine bytes plus shared match metadata. The renderer batches sprites from an original pixel atlas and draws attack indicators in a separate layer. The title illustration was made for this game with OpenAI image generation. Sprites, terrain and sound cues are generated in the client. Font and library licenses ship in `THIRD-PARTY-NOTICES.txt`.
