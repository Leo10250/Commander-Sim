# Commander Sim

**[Play in your browser](https://leo10250.github.io/Commender-Sim/)** · [简体中文](README.zh-CN.md)

Lead a pixel-art army or challenge another commander to a duel. Two players can join the same room from separate computers. You can also practice against the AI.

![The two armies face each other in Alder Basin](public/alder.png)

## Play together

1. Open the game in a recent desktop browser on each computer. Try Chrome on both for the first match. Use the language button in the upper right to switch between English and Simplified Chinese.
2. The host chooses **Create room**. Choose **Duel** or **40**, **100** or **250** soldiers per side. Copy the six-character room code or the invite link.
3. The other player chooses **Join room**, enters the code and selects **Ready up**. An invite link fills in the code. Each player chooses auto-attack separately.
4. The host selects **Start battle** and keeps the tab open. Both players can request a rematch. The host can choose **Back to room** to change the army size with the same code.

Start with a duel to learn the timing. A gold arrow marks your fighter. A red fan warns of a heavy swing. Press Q to interrupt it, dodge, or guard at the moment of impact. An exclamation mark identifies an axe soldier about to swing. A red lane signals an armored rush. Dodge sideways or parry it. A bash cannot stop a rush.

## Camp assault

Destroy the enemy camp to win. You can damage it while a friendly soldier is inside its dashed circle or while the enemy has no soldiers on the field. The camp can regain protection when reinforcements arrive. Losing every soldier leaves the battle in progress. After 10 minutes the side with more camp health wins. Duels compare commander health. Equal scores give a draw.

| Starting soldiers per side | Total reserves per side | Maximum per wave |
| ---: | ---: | ---: |
| 40 | 20 | 6 |
| 100 | 50 | 15 |
| 250 | 125 | 38 |

The first loss starts a 20-second wave timer. Every 20 seconds, reserves fill the oldest gaps at the home camp. Each gap must be at least 18 seconds old. The timer stops when the ranks are full or reserves run out. The scoreboard shows living soldiers, reserves and the next wave for both sides.

Your commander returns 30 seconds after falling. Until then you can take over a surviving soldier, dodge, guard, bash, attack and issue orders. Each new loss leaves the original timer running. If nobody is left, the camera follows your camp until a wave gives you another soldier or your commander returns.

## Controls

### Army orders

- **1 · Follow** calls soldiers to protect you at their normal speed. Hold **Shift** while moving to march with them. Sprinting ahead or dashing opens a gap. Soldiers fight through enemies in their path, disengage when you retreat and help attack the camp when you enter its perimeter.
- **2 · Hold here** plants a flag at your feet. Soldiers intercept intruders and return to guard the flag. Inside the ring they take 20% less damage from enemy soldiers. Commander strikes still deal full damage. Move and press 2 again to reposition the flag.
- **3 · Charge** sends the army toward the enemy camp, attacking along the way. You can go elsewhere while it advances.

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

**On a trackpad** turn on auto-attack and move to face nearby targets. Tap J or K to return to keyboard aim. Auto-attack only performs free basic swings in front of you. Your movement, defense and abilities stay manual. A heavy swing costs 20 stamina and a dodge costs 25. A timed parry restores 15. The battle horn makes your soldiers attack faster for six seconds. Their movement speed stays the same.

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
| `npm run build` | Type-check and build the static site into `dist/client` |
| `npm start` | Preview the production build locally |
| `npm run deploy` | Build and publish the static files to the configured Git remote’s `gh-pages` branch |

The Pages source is the root of `gh-pages`. Vite uses relative URLs so deployment works in a repository subdirectory. To use an installed Chrome for Playwright, set `PLAY_CHANNEL=chrome`. Set `PLAY_URL` to the published URL including the trailing slash to test the live service. Local tests use a loopback-only PeerServer. For a custom PeerServer, set `VITE_SIGNAL_URL` to its public base URL when building. Keep secrets out of all Vite client variables.

A host web worker advances combat at 60 Hz and infantry at 30 Hz. It sends up to 30 snapshots per second. Each infantry slot uses eight bytes. The renderer batches sprites from an original pixel atlas and draws attack indicators in a separate layer. The title illustration was made for this game with OpenAI image generation. Sprites, terrain and sound cues are generated in the client. Font and library licenses ship in `THIRD-PARTY-NOTICES.txt`.
