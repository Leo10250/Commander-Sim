# Commander Sim

**Start with a handful of followers. Grow into a ruler whose armies can fight on several fronts while you personally lead one of them.**

Imagine living inside a world like *WorldBox*. A village you once saved becomes a walled city. A soldier who survived a dragon attack one day leads its defense. The world keeps making stories while you're somewhere else.

The heart of the game is a single-player sandbox RPG. You fight as one person, give your armies objectives, and shape how your civilization grows. Soldiers and towns handle the details. As you gain power, you should see it in your gear, your followers, the landscape and what you can trust others to do.

Leave room for surprises. A sword found in a chest could change how you fight. An alien invasion could turn yesterday's rival into your only ally.

## Current experiment

**Chapter III · The Age of Exploration — Experiment 8.7 · A Worthy Adversary.** Skadi commands 120 soldiers from the moment you enter the pass. Ambush the riders she sends down from the citadel and you’ll face fewer defenders at the gate.

- **Leo’s feedback** — Skadi should react to your decisions throughout the pass. A larger, outlined combat cursor also makes it easier to aim in a crowd.
- **Try it** — Run `npm run kingdom` and open [A Worthy Adversary](http://127.0.0.1:5319/?world=skadi). Press **F → 1** at the gate to join Aldric and Mara at the lit beacon. In Solo, start a fresh crossing after coronation.
- **Watch her move** — Press **M** to track Skadi’s riders and losses. Meet them at the bridge or take the ferry and watch where they turn. After freeing Frosthaven, intercept the arrow wagon to stop her siege volleys.
- **Open question** — Which of Skadi’s orders made you change your plan? Could you see the difference at the gate?

The [campaign roadmap](CAMPAIGN.md) tracks all five chapters, the epilogue, playable experiments and open decisions.

## Play locally

Use Node.js 22.12 or newer. Run `npm ci` on first setup, then `npm run dev` and open the local URL Vite prints. Pick **Solo vs AI → Expanding army → Start battle**.

For repeat visits use `npm run kingdom` at `http://127.0.0.1:5319/`. Solo’s expanding army campaign and the town checkpoints share one local save in that browser profile at that address. The game autosaves every minute of play and keeps the preceding save for recovery. Starting another run protects the existing kingdom until you confirm a replacement. Use **Esc → Save & leave** before closing the browser. Clearing site data erases the save. Multiplayer, drills and battle showcases stay separate.

[简体中文](README.zh-CN.md) · [How we prototype](AGENTS.md) · [Historical guides and playtests](archive/README.md)
