# Commander Sim

**Start with a handful of followers. Grow into a ruler whose armies can fight on several fronts while you personally lead one of them.**

Imagine living inside a world like *WorldBox*. A village you once saved becomes a walled city. A soldier who survived a dragon attack one day leads its defense. The world keeps making stories while you're somewhere else.

The heart of the game is a single-player sandbox RPG. You fight as one person, give your armies objectives, and shape how your civilization grows. Soldiers and towns handle the details. As you gain power, you should see it in your gear, your followers, the landscape and what you can trust others to do.

Leave room for surprises. A sword found in a chest could change how you fight. An alien invasion could turn yesterday's rival into your only ally.

## Current experiment

**Chapter III · The Age of Exploration — Experiment 8.6 · Beneath the Mountain.** Descend into Ember Mine with companions. Leave a captain in command above and watch both fights change the siege.

- **Leo’s feedback** — Crossing the pass felt like switching games. The hero, followers, combat strip and army controls should feel familiar. A chosen siege plan should stay visible.
- **Try it** — Run `npm run kingdom` and open [Beneath the Mountain](http://127.0.0.1:5319/?world=beneath). Press **F → 1** at the gate, then **F** at the mine. Choose **1** to bring Aldric and Mara, or leave one in command. In Solo, liberate Frosthaven and secure Ember Mine before sounding the siege horn.
- **Lead both groups** — **Tab** opens Command. Underground, **1 / 2 / 3** direct your companions. The captain handles the surface until you return. **M** shows the local map or lets you review the current siege plan above. **L** opens letters and relief. **Esc → Save & leave** keeps both fronts.
- **Open question** — When you come back up, can you tell what your captain accomplished and what your companions made possible?

The [campaign roadmap](CAMPAIGN.md) tracks all five chapters, the epilogue, playable experiments and open decisions.

## Play locally

Use Node.js 22.12 or newer. Run `npm ci` on first setup, then `npm run dev` and open the local URL Vite prints. Pick **Solo vs AI → Expanding army → Start battle**.

For repeat visits use `npm run kingdom` at `http://127.0.0.1:5319/`. Solo’s expanding army campaign and the town checkpoints share one local save in that browser profile at that address. The game autosaves every minute of play and keeps the preceding save for recovery. Starting another run protects the existing kingdom until you confirm a replacement. Use **Esc → Save & leave** before closing the browser. Clearing site data erases the save. Multiplayer, drills and battle showcases stay separate.

[简体中文](README.zh-CN.md) · [How we prototype](AGENTS.md) · [Historical guides and playtests](archive/README.md)
