# Commander Sim

**Start with a handful of followers. Grow into a ruler whose armies can fight on several fronts while you personally lead one of them.**

Imagine living inside a world like *WorldBox*. A village you once saved becomes a walled city. A soldier who survived a dragon attack one day leads its defense. The world keeps making stories while you're somewhere else.

The heart of the game is a single-player sandbox RPG. You fight as one person, give your armies objectives, and shape how your civilization grows. Soldiers and towns handle the details. As you gain power, you should see it in your gear, your followers, the landscape and what you can trust others to do.

Leave room for surprises. A sword found in a chest could change how you fight. An alien invasion could turn yesterday's rival into your only ally.

## Current experiment

**Chapter III · The Age of Exploration — Experiment 8.5 · A Land Worth Exploring.** Ride into the mountains with a mostly blank map. Follow the road to Frosthaven or see what lies beyond it. People you meet can change the siege.

- **Leo’s feedback** — A three-minute crossing feels too short. Give me reasons to explore without slowing down the army.
- **Try it** — Run `npm run kingdom` and start [A Land Worth Exploring](http://127.0.0.1:5319/?world=explore). Press **F → 1** at the gate. Look for signs, tracks and lights. Use **F** to talk or investigate, then **F** to act or **Esc** to leave. In Solo, track **Beyond the Mountain Pass** after coronation and start a new crossing.
- **Find your way** — Press **M** to open the map. From there **N** opens field notes and **G** toggles the main guide arrow. You can follow a rumor or leave it for later. **Tab** still opens news from home.
- **Open question** — What caught your eye first? Did something you found change how you approached the citadel?

The [campaign roadmap](CAMPAIGN.md) tracks all five chapters, the epilogue, playable experiments and open decisions.

## Play locally

Use Node.js 22.12 or newer. Run `npm ci` on first setup, then `npm run dev` and open the local URL Vite prints. Pick **Solo vs AI → Expanding army → Start battle**.

For repeat visits use `npm run kingdom` at `http://127.0.0.1:5319/`. Solo’s expanding army campaign and the town checkpoints share one local save in that browser profile at that address. The game autosaves every minute of play and keeps the preceding save for recovery. Starting another run protects the existing kingdom until you confirm a replacement. Use **Esc → Save & leave** before closing the browser. Clearing site data erases the save. Multiplayer, drills and battle showcases stay separate.

[简体中文](README.zh-CN.md) · [How we prototype](AGENTS.md) · [Historical guides and playtests](archive/README.md)
