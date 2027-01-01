# Commander Sim

**Start with a handful of followers. Grow into a ruler whose armies can fight on several fronts while you personally lead one of them.**

Imagine living inside a world like *WorldBox*. A village you once saved becomes a walled city. A soldier who survived a dragon attack one day leads its defense. The world keeps making stories while you're somewhere else.

The heart of the game is a single-player sandbox RPG. You fight as one person, give your armies objectives, and shape how your civilization grows. Soldiers and towns handle the details. As you gain power, you should see it in your gear, your followers, the landscape and what you can trust others to do.

Leave room for surprises. A sword found in a chest could change how you fight. An alien invasion could turn yesterday's rival into your only ally.

## Current experiment

**Playable now · 9.5 — Captains Take Initiative.** [Lead the siege of Bramble](http://127.0.0.1:5319/?world=initiative). Ride west with **A**, then press **3** near the gate to charge. Aldric can leave Ashwick to defend Redwake. Noll has orders to raid an iron wagon, and Rurik can lead the forge guard to its rescue.

Leo wants to trust his captains without missing the moments when they need him. Watch the short live views above the minimap or click one to pause on that squad. Check **P → History** afterward. For a second run, set Aldric to **Tab → Army → Hold your post** before he reaches Redwake.

**Open question** — Could you keep leading the siege and still tell which captain needed help, what each risked and how the other battles ended?

The [campaign roadmap](CAMPAIGN.md) tracks all five chapters, the epilogue, playable experiments and open decisions.

## Play locally

Use Node.js 22.12 or newer. Run `npm ci` on first setup, then `npm run dev` and open the local URL Vite prints. Pick **Solo vs AI → Expanding army → Start battle**.

For repeat visits use `npm run kingdom` at `http://127.0.0.1:5319/`. Solo’s expanding army campaign and the town checkpoints share one local save in that browser profile at that address. The game autosaves every minute of play and keeps the preceding save for recovery. Starting another run protects the existing kingdom until you confirm a replacement. Use **Esc → Save & leave** before closing the browser. Clearing site data erases the save. Multiplayer, drills and battle showcases stay separate.

[简体中文](README.zh-CN.md) · [How we prototype](AGENTS.md) · [Historical guides and playtests](archive/README.md)
