# Commander Sim · Enemy Empire

> **Historical playtest.** The roadmap and proposed victory rules below were superseded. See the [current direction](../../README.md).

## The game I would make

**You start with a handful of followers. By the end, your kingdom can fight in two places while you personally lead the decisive battle.** That is a stronger measure of becoming a ruler than army size. If a commander with 130 followers still has to turn everyone around for every incident, the game has delivered a bigger crowd.

Build around a real-time, single-player expedition with optional pauses for decisions. Keep one controlled character. Let nearby soldiers execute orders, settlements handle routine work, and the player decide **which place is worth risking the army for**.

The first village is the test. You need reinforcements, so you build a Training Camp in Ashwick. Now you can afford a push toward the enemy capital. Ten raiders leave Bramble heading for Ashwick. Do you peel off four troops, turn back personally, or take Bramble before the party gets there? If the answer depends on your location, the strength of the garrison, and what Ashwick provides, city building has earned its place.

## Lessons worth borrowing

| Reference | What the design does | Decision for Commander Sim |
| --- | --- | --- |
| [Tooth and Tail, designer interview](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-pocketwatch-games-i-tooth-and-tail-i-) | The team removed return trips for production and tied commands to one character. | Keep movement and combat central. Issue construction remotely and let recruiting repeat on its own. |
| [Thronefall, developer interview](https://www.gamedeveloper.com/design/mastering-minimalism-and-layering-complexity-with-strategy-game-thronefall) | Fixed sites preserve tough investment choices. Buildings return for free each morning, but a restored producer misses its payout. | Automate maintenance. Show the service you lose while a town recovers. Avoid adding a repair currency. |
| [Bad North, PC and mobile](https://www.badnorth.com/press-kit) | The player chooses positions while soldiers resolve individual fights. | One order to defend a place. Show the number leaving the main army before confirmation. |
| [Rise of Kingdoms, mobile](https://play.google.com/store/apps/details?id=com.lilithgame.roc.gp) | Scouts uncover landmarks. Players can redirect a march to contest a pass or intervene in a battle. | Put the origin and target of a raid on the same map. Leave the road between them dangerous and uncertain. |
| [Mount & Blade II: Bannerlord, supply design](https://www.taleworlds.com/en/Games/Bannerlord/Blog/109) | Armies rely on supplies that an opponent can deny. | Make the raiders depend on a working town. A player can end the threat by taking that town. Keep food inventories out. |
| [Minecraft Legends, campaign guide](https://www.minecraft.net/en-us/article/minecraft-legends-campaign-tips) | Charge permits distractions. Focus Target directs troops onto one structure. | Near a wall, use the existing Charge key to focus a marked section. Show its remaining health, then show the opening. |
| [Company of Heroes 3, tactical pause](https://help.relic.com/hc/en-us/articles/36158533228563-CoH3-Launch-Content-Beyond) | Solo players can pause and queue several orders. | Start smaller. Pause while comparing a decision and resume on confirmation. Keep the scouting map live. |
| [Kingdom Two Crowns](https://kingdomthegame.com/kingdom-two-crowns/) | A second monarch can join the same adventure. | Prototype a second field commander with a shared kingdom once solo works. Both players should have a battle to lead. |

## How much UI is enough?

The important distinction is **how often the player makes a choice and what it costs to get wrong**.

- **Repeated field action.** Show the target and one contextual order. A gate needs an aim marker, damage feedback and a way to disengage.
- **Occasional town decision.** Lead with what the town can do for you. Show the existing four buildings on one screen with a single confirmation. Put maintenance behind a secondary control. Keep a quiet, persistent shortcut for empty sites.
- **Irreversible identity decision.** Give civilization choices and a future commander specialization room for side-by-side art and short previews. Reserve the full screen for decisions that change how the rest of the run plays.
- **Urgent danger.** Name the target, what is at stake and the response. A warning should take one click to investigate. It should never automatically commit troops.

Supercell’s [builder menu redesign](https://supercell.com/en/games/clashofclans/blog/news/weve-revamped-the-clash-of-clans-user-interface/) connected an upgrade card directly to its building and confirmation. Its [follow-up](https://supercell.com/en/games/clashofclans/blog/news/a-word-on-the-new-home-village-screen/) also acknowledged frustration from adding taps to common actions. This is why both F at a plot and B from the field reach the same decision.

A [CHI study by Gluck, Bunt and McGrenere](https://hci.cs.umanitoba.ca/assets/publication_files/2007-CHI-Gluck-Interruptions.pdf) found that matching a signal’s prominence to the value of an interruption reduced annoyance and increased perceived benefit. It found no significant performance or workload improvement. That was a controlled task. In this game, the cue hierarchy above remains a playtest hypothesis.

## What the local build tests

The previous AI already claimed territory, chose a civilization and built structures. Its raiding logic depended on discovering the enemy capital and seeing an economic target. The new rival can mount an expedition against a known settlement independently. Raiders come from the field army, gather for 12 seconds once enough arrive, travel through the wilderness, and can lose their base or withdraw. Both sides learn the location of fortified town flags. The troops inside and each capital still require scouting.

Solo Expanding Army pauses on B, C and pending relic choices with H. F previews an empty plot. Era II can convert a soldier into a ram, and a secure developed town can support a second. Approach the gate and press 3. Use 1 to regroup. The siege change also applies to Expanding Army rooms, which remain live.

## What I would cut or postpone

The deepest conflict is the victory condition. Today a 20-minute round can come down to who scratched the other camp harder. A kingdom of five towns can lose to one lucky raid. Keep that rule for this comparison. If rushing still dominates, test **replacing the timeout tiebreaker with control of working towns**, keeping destruction of the capital as an immediate win. Watch for camping and last-second flag grabs.

| Next step | Test before adding anything else |
| --- | --- |
| Enemy Empire | Can the player name a town that changed their route, identify a raid’s source, and lead a breach without instructions? |
| If every town gets the same building | Replace the first generic build prompt with a choice of recruiting, fortifying, or equipping. Show the first squad it trained, the raid it stopped, or the soldiers it armed. Use existing buildings. |
| Legendary Commander | Try one earned decision between leading a breakthrough and sending an independent guard. Keep it if it changes how players split the army. |
| United Kingdom | Give two commanders one map, shared victory and separate field forces. Agree on shared pause behavior before adding any economy role. |
| World of Civilization | Let one campaign carry a hard-won town or an injured army into a second battle. Expand only if that consequence changes the next opening. |

Defer competitive tuning, additional resource types, separate city screens, more catastrophic events and large skill trees. If a city can be replaced by a passive bonus without changing the player's next move, redesign that city before adding another one.
