# Commander Sim

**Start with a handful of followers. Grow into a ruler whose armies can fight on several fronts while you personally lead one of them.**

Imagine living inside a world like *WorldBox*. A village you once saved becomes a walled city. A soldier who survived a dragon attack one day leads its defense. The world keeps making stories while you're somewhere else.

The heart of the game is a single-player sandbox RPG. You fight as one person, give your armies objectives, and shape how your civilization grows. Soldiers and towns handle the details. As you gain power, you should see it in your gear, your followers, the landscape and what you can trust others to do.

Leave room for surprises. A sword found in a chest could change how you fight. An alien invasion could turn yesterday's rival into your only ally.

## Current experiment

**Local Solo · 9.15 — The Turning of the Tide.** [Hold Westforge and Sunder](http://127.0.0.1:5319/?world=tide). Leo liked leading one front while his captains handled the other. Now Bryn’s survivors are regrouping at Bramble. Try **3 · Ride with me** and pin Noll’s view. On a second run, send Iris north and ride there yourself. Can you see why the rival changes targets and still get back in time?

**Separate co-op playtest · 8.8 with [#4](https://github.com/Leo10250/Commander-Sim/pull/4) and [#5](https://github.com/Leo10250/Commander-Sim/pull/5).** Both players felt a big improvement. Managing territory, taking requests, gathering materials, farming and upgrading buildings gave one player a reason to stay in town.

**Open question** — Can the other player feel those choices on the battlefield? What keeps working when both ride out together? [Design review in Chinese](docs/coop-design-review.zh-CN.md)

The [campaign roadmap](CAMPAIGN.md) tracks all five chapters and the epilogue. See [playable experiments](CAMPAIGN.md#playable-experiments) for checkpoints and [planned experiments](CAMPAIGN.md#planned-experiments) for upcoming features and playtest questions.

## Play locally

Use Node.js 22.12 or newer. Run `npm ci` on first setup, then `npm run dev` and open the local URL Vite prints. Pick **Solo vs AI → Expanding army → Start battle**.

For repeat visits use `npm run kingdom` at `http://127.0.0.1:5319/`. Solo’s expanding army campaign and the town checkpoints share one local save in that browser profile at that address. The game autosaves every minute of play and keeps the preceding save for recovery. Starting another run protects the existing kingdom until you confirm a replacement. Use **Esc → Save & leave** before closing the browser. Clearing site data erases the save. Multiplayer, drills and battle showcases stay separate.

[简体中文](README.zh-CN.md) · [How we prototype](AGENTS.md) · [Historical guides and playtests](archive/README.md)
