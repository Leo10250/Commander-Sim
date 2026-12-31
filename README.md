# Commander Sim

**Start with a handful of followers. Grow into a ruler whose armies can fight on several fronts while you personally lead one of them.**

Imagine living inside a world like *WorldBox*. A village you once saved becomes a walled city. A soldier who survived a dragon attack one day leads its defense. The world keeps making stories while you're somewhere else.

The heart of the game is a single-player sandbox RPG. You fight as one person, give your armies objectives, and shape how your civilization grows. Soldiers and towns handle the details. As you gain power, you should see it in your gear, your followers, the landscape and what you can trust others to do.

Leave room for surprises. A sword found in a chest could change how you fight. An alien invasion could turn yesterday's rival into your only ally.

## Current experiment

**Chapter III · The Age of Exploration — Experiment 8.8 · A New Frontier.** Return to liberated Frosthaven and open a trade route to the town where you built the ancient forge.

- **Leo’s feedback** — You should recognize the places and people you fought for, see what changed while you were away and understand the lasting effect of a choice.
- **Try it** — Run `npm run kingdom` and open [A New Frontier](http://127.0.0.1:5319/?world=frontier). Press **F → 1** at Ashwick’s forge, then **F** to meet Liv. In Solo, win the siege and choose a forge town first.
- **Follow the blue pennant** — Invite Runa or Ivar to settle permanently, or send goods alone. Choose **Return home** to see the wagon arrive. Check **B → Residents** in the forge town. Come back through the forge or gate after two round trips to see what the village built.
- **Open question** — When you return to Frosthaven, can you tell what your own kingdom contributed to the village?

The [campaign roadmap](CAMPAIGN.md) tracks all five chapters, the epilogue, playable experiments and open decisions.

## Play locally

Use Node.js 22.12 or newer. Run `npm ci` on first setup, then `npm run dev` and open the local URL Vite prints. Pick **Solo vs AI → Expanding army → Start battle**.

For repeat visits use `npm run kingdom` at `http://127.0.0.1:5319/`. Solo’s expanding army campaign and the town checkpoints share one local save in that browser profile at that address. The game autosaves every minute of play and keeps the preceding save for recovery. Starting another run protects the existing kingdom until you confirm a replacement. Use **Esc → Save & leave** before closing the browser. Clearing site data erases the save. Multiplayer, drills and battle showcases stay separate.

[简体中文](README.zh-CN.md) · [How we prototype](AGENTS.md) · [Historical guides and playtests](archive/README.md)
