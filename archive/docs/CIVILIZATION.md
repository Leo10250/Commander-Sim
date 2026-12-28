# Civilization & Expansion · The expedition home

**Decision record and next playable specification** · [简体中文](CIVILIZATION.zh-CN.md) · [Plan and order of authority](CIVILIZATION-PLAN.md) · [UI](CIVILIZATION-UI.md) · [Evidence](CIVILIZATION-REFERENCES.md) · [Tests](CIVILIZATION-TESTS.md). Proposed for the next development session. No CE feature has shipped. “Trial” means measure before adoption. [Current rules](../MULTIPLAYER.md) continue unless changed explicitly.

## The bet

Give the player a reason to **turn around**. Lead forty fighters out past the river, parry a camp guard, rescue a household, and find their lit windows beside the home road on the way back. Now smoke rises over that road. Do you bring the army back, divert fifteen fighters or finish a raid on the yard that supplies the attackers? Your answer should depend on how well you can fight, what is at risk and how quickly you can get there.

Today a commander can destroy production *after* it has ceased to matter, arrive at IV with almost nobody alive and win without ever seeing a dragon. Another building, a longer clock or another currency alone would do little for this. Make the effects of an expedition tangible, show the concrete cost of ignoring danger and give both armies time to grow **before** pricing construction. Reward fighting well with opportunities, never recurring chores.

**Minimum compelling slice.** Retain the current map, rules and army settings. One safe repair order for the whole side, one unmistakable home transformation tied to a contested rescue, one reversible order to defend it. Prove this by M2. Then evaluate a separate growth preset and strategic raids. A mandatory wallet, second victory condition and secret map would each obscure why the slice succeeds or fails.

### Three coherent directions

All assume same combat, EN/中文 keyboard and trackpad, private 1v1, mirrored starts and equal-size humans. Judgments, not survey results.

| Criterion | A · existing armies + living village | B · expedition, territory and growing army | C · economic simulation and multiple fronts |
| --- | --- | --- | --- |
| Primary fun | immediate fighting | a personal story ending in a large fight | optimizing an empire |
| Accessibility | excellent | good if assistance works | split attention throughout |
| Combat | strongest uninterrupted | more reasons to duel, risk of interruptions | attention lost to logistics |
| Civilization satisfaction | visual but shallow | recognizable home and real gains/losses | deep control |
| Replay | same destinations | rival openings and rescues | many builds, solved economy risk |
| Learning | one new verb | introduce one choice at a time | multiple prerequisite chains |
| Interface | existing B | global B + optional map | managers, routes, ledgers |
| Cost | small | moderate to high, separable tests | very high, cross-system |
| Performance | local art | bounded jobs and current top pool | agents and congestion |
| Room reliability | near baseline | more state, manageable with budgets | higher transport/authority risk |
| Scope risk | novelty wears off | rapid refill disguises casualties | changes game genre |
| Future | visual foundation | space for branches, stories, optional economics | full strategy product |
| Fit for the pair | combat player wins | both can choose what to care about | favors economy specialist |

Choose **B in stages**, with A as a playable fallback at every gate. The critical addition beyond the proposals is emotional continuity. A rescued family, a recognizable veteran and a repaired gate tell the player what their last fight accomplished. An extra decimal on a progress bar does not.

## Boundaries

- Preserve [hero combat and onboarding](../README.md), including independent aim, telegraphed danger, free basic/manual heavy, knockback, guard/parry, dash through troops, interrupts, loadouts, skills, ranks, specialty, horn and personal device. No aim, input or damage penalty for using auto. Same body size as troops, marker above. Keep formation, separation, archers, flanks, retreat, recovery, finite reserves and real siege. No Follow speed bonus. Victory still requires the camp or existing timeout result. Death still gives nearby soldier control and orders through the 30 s timer, including waiting when no soldier survives. No extra defeat rule.
- The match resets everything except existing preferences/Chronicle knowledge. Playable from the battlefield, no offline advantage, real-time wait, forced trip home, city-only scene, auto-paid spending or free conjured troops. Existing drills, AI practice, duels and private rooms remain available. All new match rules are shared and versioned. Each player chooses assist and language locally.
- Preserve **three independent clocks**. Hero mastery and veteran merit, civilization points and shared world time have different causes. Materials, if trialed, never buy XP, lives, victory or technology. Match expansion triggers no secret difficulty correction.

## Home and work · CE-01–06, 22

### Things the player can see

| Cause | Home / occupied site | Actual effect |
| --- | --- | --- |
| Start | tents, well, dirt track, smoke, two workers carrying logs | decorative residents. Real crew appears only for a job |
| First completed project | worn path from existing road to its door, first workshop detail | the actual structure comes online |
| Capture and hold | owner pennant switches, trail links existing road, fenced farm and local workers when secure | current capture rights plus clearly marked active benefit |
| First rescue | distinct lit blue-glass or amber-glass window, family's cart and banner at home, linked Chronicle entry | permanent until round ends, no extra production multiplier |
| II / III / IV | house cluster → paved market and lamps → skyline beacon, flourishes on **completed** facilities | era access only. Towers, gates, castle silhouette and collision require real construction |
| Family and branch completed | industrial rivets → tracks/antennae, arcane mosaics → crystal/roost, savage hides → standards/bone spires | actual units change on training. Keep team trim, current unit equipment and silhouettes readable |
| Attack / recapture | shutter windows, evacuate, charred post and old foundation, new flag now, new awnings only after repair | retain damaged shell, halt its output, remove enemy authority immediately. Home retains its earned skyline and scars |

Use authored offsets outside paths and any possible wall opening, stable by site and seed. Grow outwards over two or three rings. Paths are decorative. Bare terrain, crop lines, wells, roofs, market stalls and residents never absorb hits, block sight or resemble target outlines. Active production needs a distinct sign, interaction outline, health and a visible stop state. No phantom castle on advancing era. On return, a two-second highlight of one changed object replaces a list of notices, also available via Locate. Respect reduced motion. Home must still look different at the same era if a rescue never happened.

### Decisions and land

Keep three ordinary plots at home. A buildable settlement has one, then two at III. Keep takes tower/gate only, ferry takes none. Preserve current local eligibility, unique kinds, era and one-time income rules. Ruins, foundations and primary gate consume a slot, linked wall spans do not. Landmarks have independent rights. Make these actual labeled ground footprints, precomputed away from doors. Keep physical F and remote B targeting the same legal choices. Do not add free placement or convert land area into currency. The proposed 3/5/7/9 and 1/2/3/4 progression exceeds distinct useful options in several places and multiplies maintenance. Compare **one** extra useful legal site only after observed, understood scarcity.

| Decision | Role and comparison to show | Upgrade policy |
| --- | --- | --- |
| Barracks / training ground | replenish losses per minute vs raise active ceiling. Preview projected gain at current count and whether store is full | no duplicate generic tiers |
| Range / smith | change future composition vs improve troop attack cadence, show current actual effect | no universal +5% menu |
| Tower / gate | marked area fire vs physical obstruction with breach and detour | keep vulnerable, preview route |
| Bastion | garrison and fire, indicate new defended area and entrance | only real ordinary tier chain, Fort at II, Castle at III |
| Landmarks / yard / camp | choose path, protect deployment rate, defend victory objective | deliberate technology, existing repair eligibility, never auto-heal camp |

A wall and an empty foundation must never seal entry. Retain safe navigation and fallback placement. Reject a conflicting order with a specific reason before charging. No automatic replacement or duplication of a rare reward.

### One maintenance policy, zero mandatory clicks

Default **automatic safe repairs**. Offer one global “Upgrade safe posts” opt-in, remembered for the round, showing the soldier and new wings it will commit. Top of B has a persistent match-wide toggle, counters and a single **Repair all** order for one pass even when automation is off. It queues eligible existing assets across owned sites, shows delayed ones automatically and does not stack. Turning off stops new automatic work, lets valid active work finish. Explicit pause/cancel for pending work. Selecting a row can move it first. Manual construction and valid explicit work take priority. Give paid upgrades and irreversible choices separate deliberate confirmation.

1. Derive one job per owner, site, structure generation. Lock it across all purposes including upgrades. Never queue a demolished/replaced building, unfinished original build, enemy asset, intentional empty plot or victory camp. Continue current interrupted original order rules separately. Capture invalidates stale authority, including after recapture. A captured ruin can enter the new owner's queue only if currently legal. Do not re-award first-build, discovery, reserve or XP benefits.
2. No work under fire. For automatic jobs require 12 continuous safe seconds since last damage, conflict, hostile targeted siege or hostile combatant (including creatures) within 180 world units of either site center or structure, including every affected wall segment. Keep the pre-job health, camp exposure and breach state until real completion. Repeated starts cannot restore the current 22% scaffold, wall tier or wings. A destroyed producer stays offline at least 20 s **before** automatic start, respecting longer existing locks. Active pressure resets safety and releases crew. No healing, new cover or restored output while unsafe. Manual repairs and all Fort/Castle work also obey 12 s safety, manual repair keeps current downtime locks without the extra automatic 20 s. No maintenance merit farming. A worker walking towards a ruin cannot make a new blocker.
3. Borrow at most one ordinary eligible living soldier per side for all automatic work. Never take a final defender, player host body, pinned support, party, recovering unit, operator, major, committed builder or garrison. No eligible crew means visible wait. Keep physical travel, interruption, existing timers and builder skill. Suspended work retains only valid progress under the existing construction rules. Revalidate before each transition. On reassignment repeat exclusions. Track repair progress apart from structural HP (current normal loop skips zero HP), check safety again on completion. Do not consume the mine bonus reserved for the next original build. A destroyed unfinished plot offers explicit restart or demolition. Never pay twice. Never teleport labor.
4. Use oldest valid first within each class, stable site and entity tie break. Player priorities, disabled production, other ruins, damage, then healthy bastion upgrades. Damage always offers Repair independently from Fort/Castle. Show current → next tier, time with travel separated, lost production, and why delayed. Cosmetic change is free immediately on its trigger. No automatic landmark selection, spending or branch choice. Retain existing auto-training of a native major after a deliberate final branch, eligible crew and IV. If automatic improvements crowd out defense, fall back to explicit one-pass upgrade orders. No policy editor.

### Workers

Full peasant pathfinding makes every raid a traffic problem. Pure animation lacks stakes. A few killable harvesters tempt commander farming and add ownership, targeting and body-block rules. Use **authoritative site activity with local residents plus existing real military crews**. One state per working site (productive, evacuating, disrupted, returning). On a qualifying threat immediately suspend its optional local civilian bonus, retreat along short paths, after 12 s clear animate return for 3 s, resume only if still owned, safe and functional. Do not suspend every barracks for a passing wolf. Military buildings keep existing functional checks and damage rules. Carts are decoration. Put the target sign on the useful building or worksite. No units, money, infection, XP, path requests or loot from residents. Keep work running regardless of camera.

## Into the basin · CE-07–13, 17, 20

### Territory, exploration and intelligence

Keep the authored 3,320 × 1,860 battlefield and ten strategic sites, including two seeded mirror pairs. An influence circle reads well up close but crosses rivers. Supply chains deepen blockades at high explanation and snowball cost. Use authored sectors following banks, roads and passes with **one controlling flag per sector**. On the field show boundary posts at roads and a small flag. On M hatch contested borders and show direction, benefit, threat and alternate crossing. Never tint the whole field. Ground, river, walls and existing ownership rules determine movement. No toll, invisible boundary, linked capital requirement, free defenders or movement buff.

Current 6 s capture and ground threshold stay. Contest freezes optional work and excludes unsafe forward deployment. Prior ownership lasts until actual transfer. Capture stops hostile service, invalidates orders, preserves only legal ruins up to the new cap, returns displaced landmark rights home under existing rules. A safe owned village keeps its existing option to stage a paid wave when selected for rally or escort. Compare current safety alone with a **visible evacuation** that also disables that site for the 12 + 3 s recovery period. Route the same paid soldiers through existing safe rear rules, never subtract recruits for disruption. Show how many actually rerouted and estimate added walk to the same front. Never delay them twice. Outposts keep existing rules. A 15% construction perk saves only 0.78 s on six seconds, zero with a faster builder. Drop it. If disruption adds no real consequence, keep the visible existing routing explanation alone. No global output loss or ability to starve a camp by holding a bridge. Losing all land still leaves baseline recruitment, era access and first training.

**First expedition.** Use the existing guarded wagon pair. On a non-wagon seed the first real village capture instead adds a market pennant and stall at home, no extra payout. Guarantee a pair on onboarding and comparison seeds, keep other seeds varied. Smoke, pennant and cart tracks give a lead visible from the nearest fork. Both players can race for either wagon. Fight, clear defenders, complete existing capture. On the first unspent capture convert the existing eligible survivors to cavalry, retain the existing hero reward and show one family's journey home as a visual trace. If none qualify, say “Family safe · no eligible riders” and light the windows anyway. No second combat payout, additional soldier, mandatory escort, crew theft or equipment slot. Use a spent-wagon recipient record distinct from team rescue counts (also used for infection saves). One rescue per wagon worldwide, atomic at capture, immediate persistent home mark for the winner even on loss of that flag. If a commander fought, show their contribution and veteran names where known. Reward skilled participation by making an interrupted rescue winnable directly, not by requiring a hero to stand idly inside a marker. Preview cause and actual beneficiaries (eligible unassigned survivors can be elsewhere) in B. Show the outcome at home and record it only under existing observation rules in Chronicle. If both sides just run parallel errands, compare a symmetric pair nearer the crossing on authored trial seeds, with a readable interruptible guard attack. Preserve site count, walk parity, and no extra XP. Preserve the opposing player's alternative. A defended route home should be worth saving through real infrastructure, never fear of losing a cosmetic family.

Reuse existing decisions before adding content. Towns give safe deployment and plots. Mine cuts work on a following build, workshop retrains shields, shrine provides a timed ward, ruins offer a device or lost art, den an egg and dangerous wildlife. Keep wolves, bandits, wandering merchant, bosses, marked hulls, stolen major, boss participation, veteran merit, commander XP, V/Enter alternate rewards, personal E and horn opportunities. Show odds-free clues and one comparison on approach. Same source, one claim. No second bag, stacking random permanent strength or resource grind. Test a hand-authored ruin clue changing by family only as flavor. Defer additional barbarian camps, hidden civilizations, merchant economy, special gear catalogue, secret bosses, procedural worlds and biomes until matched openings repeatedly converge.

Retain open intelligence. Give undiscovered places **public clues** and let knowledge persist in Chronicle while ownership updates. A “?” is a suggested visit with details on inspection, never a promise of secrecy. True unknown rewards require filtered seeds and packets. Explored terrain with last-known sightings needs expiry, stale UI and AI parity. Full per-unit fog adds expensive queries and makes offscreen raids hard to read. Try tower reports on the existing public data first if surprises still matter. Defer concealment, including scout-only information, until both seats can be protected by an independent authority. Public world warnings always penetrate fog.

### Free march without extra armies

- Preserve 1 Follow, 2 Hold, 3 Charge, 4 pin support, Shift march, existing regroup/recall and three T slots. Show one suggested expedition first, expose all three via More and keyboard. Keep skilled T aiming and existing direct map interactions. Never select tiny troops. Automatic local defense uses actual nearby eligible defenders within current leashes. No silent split, no automatic pursuit across sectors.
- M opens a live overview. Pick a destination then see **one** action. Friendly post → guard until recalled. Neutral or hostile flag → capture then guard. Enemy producer → raid, then return once down. Open ground → march and hold. Own commander → return. Show actual route, troops left, ground shortfall and intended end behavior before confirmation. Default to current 15% selection, respect eligibility and role composition. Do not silently take a garrison. A changed or invalidated target needs a refreshed preview, never substitute an irreversible order. Retarget existing assignment in place, reinforce with real units or recall. If a route fails, show reason, wait safely and offer Return. Keep actual automatic return on a completed ordinary raid or at ≤28% raid strength after three seconds. Warn before the retreat. Never auto-abandon a chosen guard. Leave escort, explicit convoys, extra generals, custom formations and automatic retreat policies for later.
- Keep bridges, gates, frozen shortcuts and **Reed Ferry**. Show F at either usable pier/flag and remote B. M previews it only for a legal crossing. Existing ferry is a dedicated flank mission to a producer, not arbitrary water pathfinding. Offer only for the actual crossing plan’s producer ID, serial and eligible party. Otherwise show why there is no matching ferry option. Compare walk vs gather + four-second board + final walk to the **same target**. Show seats (20), gathering (55% threshold), interruption, ownership, landing guard if producer invalid and alternative route. Preserve current squad accounting. Recommend it only if legal and likely useful. A broken yard at fixed 100 lowers a full wave from 15 to 10. With four due the immediate difference is zero. Display the real difference. Do not route every army via water.

### Raids worth answering

Let a player choose between a visible, timely economic strike and a camp push. Existing producer destruction interrupts training or barracks income, an offline landmark interrupts its service, the yard limits deployments, and a threatened village loses optional work. Add the **actual missed output** to the raid report, with next wave and safe return time. Distinguish delayed from permanently destroyed. No cargo simulation, free loot on repeat, invisible map-wide debuff, bank theft or arbitrary loss of existing equipment. Prefer this to expendable convoys. Test repeated denial, recovery and lost fronts before adding sabotage beyond normal combat. Maintain a path to win directly.

## A larger battle without erasing casualties · CE-14–16

Keep duel and fixed 40, 100 and 250 setups. Add **one opt-in matched growth trial**, identical rules in practice and rooms, visible settings and rematch. Consider default only after the [gates](CIVILIZATION-TESTS.md). Forty gives early duels, 50 is a fallback if flanks are empty. Territory-only and resource-only growth make the first win compound. Fixed armies are instant spectacle and the control. Choose era-gated capacity with a physical, finite home muster. Avoid tying all numbers to starting size.

**Why changing the cap fails.** With 40 active and 20 stored, base production is 0.8/min and one barracks produces 2.4/min total. Even allowing perfect instant conversion over 20 minutes gives 108 bodies lifetime with one, 148 with five at 4.4/min, ignoring losses and the existing 48-slot pool. Reaching 250 needs 9.5/min over 20 min including the store, 21/min over ten preserving it. Conversely passing 250 to the current constructor supplies 125 reserves, 38/25 wave limits and late-sized threats on day one. Neither approach tests growth.

### Trial G · explicit, bounded and reversible

- Independent era capacity 40 → 80 → 150 → 250 base. Forty arrived at start. Allocate distinct unused IDs 40–249. Each may join for the **first time** once per round. Unlocking a cap never restores a casualty. After II train one new arrival per two seconds, queue at most five, no banking past unlocked space, no buildup before II. Every 10 s from II release at most five at a safe home exit, three with yard down. No forward first arrival, catch-up burst or deployment into danger. Keep a blocked batch staged, then retry on a later beat. Existing unit training rules apply after entry. Once these 210 join there is no further free growth.
- Death spends the original life forever. Preserve a separate **existing replacement** process at fixed-40 rates. Twenty stored maximum, base and barracks rates unchanged, vacancy age ≥18 s, waves every 20 s when due, max six or four with yard down. Forward only under current safety and share rules. Pay once on successful entry. Do not split reserve pools, enable X1 or grant another major. Distinguish “5 first arrivals” from “2 replacements” at home, on Z and recap. Separate coincident spawn points and show both emissions. Record combined net returns over 10/20/60 s. Test stagger if coincident batches read as an instant refill.
- Label the setting “250 base, up to 300 with training” wherever space is promised. A functional training ground unlocks bonus **separate** slots 250–299, limited to +20% of current base ceiling (8/16/30/50), always funded by ordinary reserve waves. Avoid filling a future base slot with a paid replacement. When bonus capacity falls, preserve living soldiers, suppress new bonus fills and respect total effective cap for all entries. Death, takeover, capture, retraining, returning veteran, recovery, queued crews, replacement and bonus churn cannot mint a first arrival. Preserve identity through possession and reconnect. At same tick apply losses/ownership, recompute capacity, place eligible first arrivals then paid vacancies stably. Unused base IDs never enter the replacement queue.
- A single stream makes losses hard to trace. Two streams are **still a risk**. At full speed 30 fresh fighters/min can mask a small tactical victory. Compare with slower batches only if players cannot recognize losses. If progressive trials miss casualty or late-battle gates, retain fixed starts and document the failure. Never tune growth, death rate and match length together.

**Calculated examples, not game results.** One-second stock model. One live barracks, full store at zero, 2.4/min with fractions preserved under cap, no bonus slots, instant travel, no attrition except listed pulses. Passive II/III/IV at 100/162/228. Kill before deployment at seconds 130/250/430 for 30/50/80, replace oldest first with first wave 20 s after first vacancy, keep cadence while pending. Outage = yard down [150,210), no safe arrivals [300,360). Count staged stock separately. Final column means first arrival #250, not 250 alive.

| Case | Alive at 180 / 300 / 480 / 600 s | Last first arrival |
| --- | --- | --- |
| No combat | 80 / 140 / 230 / 250 | 520 s |
| Three battles | 62 / 85 / 102 / 127 | 520 s |
| Same + outage | 50 / 68 / 60 / 125 | 610 s |
| Earlier eras 65/115/175 + battles | 77 / 100 / 117 / 127 | 485 s |

At 600 s in the ordinary three-battle case, 250 first lives + 37 paid − 160 dead = 127. This is the real question for a spectacular finale. Measure **living participants**, visibility and impact. Merely unlocking 250 is a weak success.

### Civilization

Keep passive +1/s and independent 100/162/228 thresholds. Capture +15, first defense, qualifying original build or commander defeat +10, production strike +15, boss +20, Blood Moon +10 under existing attribution and unique keys. No duplicate repair, civilian, unit-farm or wallet XP. Passive IV by 3:48 already makes waiting powerful. Improve reasons to explore through real equipment, training time and home consequences before adding another progression track.

Select in play at II (Industry / Arcane / Savage), specialize III (Modern / Alien, Magic / Mythic, Horde / Monster), optional single outside technique at IV. Keep explicit lock, actual completion, raid interruption, UFO emitter, recovered tank hull/dragon egg, constrained training and single shared major slot. An early unlock gives time to train. Choosing nothing is legal. Visualize inactive versus ready, existing equipment versus new recruits. Do not auto-pick a family for a distracted player.

## Do we need money? · CE-04 / 05

**Default D.** Scarce choices already exist in occupied land, limited project types, actual labor time and troops away from battle. Keep construction free of currency while testing them. Keep a base crew option as long as real eligible troops exist. Never require a villager count to recruit. Visible automated work is useful for its own sake.

| Model | Decision and cost | Disposition |
| --- | --- | --- |
| A · one stock and paid lumber | early income vs first defense, sole compounding opening risk | arithmetic comparison only |
| B · wood, food, ore | specialization and trade, three separate failure modes, many locked buttons | defer indefinitely |
| C · automatic collection, one stock | spend on offense vs protection, rival can temporarily interrupt output | instrumented challenger only |
| D · territory and opportunity | spend time, safe space and labor, full focus on combat | first implementation |

**Price the hypothesis.** Start 100, +40/min, storage 240. With no purchases full at 210 s. A 40-cost mill returning +20, next +10, then +5/min pays back after 120/240/480 productive seconds *plus travel and build*. First online at 12 s after paying 40 leaves 68 and caps at 184 s if nothing else bought. Two minutes offline costs 40 in missed opportunity. A guaranteed early mill crowds out alternatives, while a third may never pay back. The submitted two-tower opening also conflicts with one per kind at home, and forts require II.

**Funds-only calculation.** Deduct 100 at zero, attempt 80/60/100 at 100/160/240 seconds, skip if short. Last is a purchasing-power probe. Credit productive seconds before purchases, clamp, carry fractions. No travel, battles or job prerequisites simulated. These results are hypotheses about choices.

| Opening | Balance at 60 / 120 / 180 / 240 s | Order skipped at |
| --- | --- | --- |
| Tower + barracks | 40 / 80 / 60 / 0 | 100 |
| Mill + barracks, operating from 12 s | 56 / 36 / 36 / 96 | 240 |
| Same, offline at 42–102 and 142–202 | 50 / 96 / 83.3 / 36 | 100 |
| Tower + barracks, automatic villages at 45/120 | 42.5 / 92.5 / 87.5 / 42.5 | 100 |

**C gate.** Only open after M4 if equally understood building choices still converge across seeds and testers report no tradeoff. First test a changed site benefit. If that fails, compare D to C in isolated practice and mirrored rooms. Use the above start/base/cap. First and second productive village +10/+5 per minute in stable site order, with original military rally safety only, to avoid double punishment. No further stacking. Tower 40, barracks/range 60, primary gate including wings, training ground or smith 80. Free repairs, existing automatic improvements, paths, technology, recruitment and camp recovery rules. No automatic money spent. Optional cache trial only after independent evidence of dead time waiting for <10. One marked F salvage for 10 at a mirrored spent worksite, once globally per cache with overflow shown before claiming. No repeated chopping, deposits, passive clicker or picking a wallet in the lobby.

Use integer ticks and a capped side balance including escrow. Accrue before orders, track spill and exact fractions. Validate ownership, site revision, eligibility, worker, route, cost and available balance at host acceptance. Reserve funds only for an accepted order. Until physical work begins, cancel, crew loss, failed placement or capture releases escrow exactly once. First work tick debits it. Interrupted original work resumes without a second debit. Destruction before completion, voluntary demolition and capture after debit yield no refund or free finished building. On capture clear unfinished paid work and require a fresh purchase for that project. A paid replacement leaves the old structure intact until the new order commits atomically. Disallow free rebinding, refund loops, reward resets and duplicate claims. No transfer of bank, no negative balance and no coupling to military stock. Host sends receipt and reason. If C fails the gates remove the experiment from normal play.

## The world fights back · CE-18 / 19 / 23

Keep shared stages at 60/240/480 s independent of either era. Preserve seeded cadence, rare eligibility at 450 s, one major at a time, local warnings 7–10 s and duration 16–18 s, major warnings 12–16 s and duration 42–50 s. Existing actors and hazards keep their own expiry. At warning show where, when, likely cost and a response. Use sky, ground, icon, map front, cue, countdown, reduced-motion and silent variants. At recovery show what was saved or interrupted. Do not add a second disaster scheduler.

| Existing draw | Link to the expanding world and a response |
| --- | --- |
| Blood Moon | crimson sky and multiple threatened roads, four callers, interrupt later waves by hunting them or pull wounded behind walls. Infection only on eligible soldiers, no civilian chain |
| Orcs / bandits | warn at actual at-risk producers or approaches. Block workers' pursuers, intercept the chief, or exploit the opponent's distraction |
| Wolves / nest | show endangered outlying activity and routes. Close ranks or clear the source |
| Dragon migration / giants | mark flyover or heavy path near a settlement. Move clear of impact rings and counterattack |
| Invasion / boss | paired pressure, warn of routes toward work, split defense or contest the shared reward. One existing payout |
| Frozen river / storm / eruption | mark changed crossings or hazard footprints. Recompute paths, ferry comparison and threat. Redirect crews. Only real danger stops work |
| Merchant | public opportunity during a lull. Keep present deal, no new mandatory currency |

No neutral camp finish, spawn trapping, free flag capture or last-post removal. Keep infection budget, cap, practical counters, symmetry and quiet interval. Fixed-size Blood Moon retains 48/100/200 scheduled horde scale by preset. For growth try public bands equivalent to 40 before 240 s, 100 before 480 s and 250 thereafter, locked at warning for both sides. Compare reachable losses against **living** strength. If a depleted force has no viable counterplay, lower later band or stage its arrivals in a separate test. Never let one player summon higher danger for the other through era rushing.

**Victory and pacing.** Keep camp exposure via attacker presence, loss of defending ground force or both outer defenses, current timeout HP/tie logic, no camp regeneration. Crown Keep already offers a defensible route. No second capital. Only if timed-out fortified matches persist despite working counters, test one public Keep reward after IV world stage. First qualifying valid capture or hold for 20 uncontested seconds converts one eligible living infantry into an existing ram once globally, visible to both, no reserve refund. Losing control resets channel. Do not gate the camp on flags. Reject if it decides otherwise close games without counterplay.

A straight 2,900 units between camps at 205/s is about 14 s before obstacles, potentially 7 s to meet halfway. Passive IV at 228 s. A 15-minute minimum would force extended cleanup. Keep the 20-minute limit. Trial target 8–14 min typical, allow early deserved wins. Protect two substantial advanced battles and a reason to replay. Consider 25 min solely if competitive, interactive sieges repeatedly hit timeout, never padding HP, freezing damage or adding endless lives.

**Practice parity.** Keep current combat reactions and drills. At existing decision cadence consider immediate danger, defense, opportunities and travel time. Use the same commands, budgets, public state, claim rules and interruptions. First rescue if safe, defend a threatened producer if output matters, otherwise pressure an opening. Re-evaluate on failure, hysteresis until critical danger or current task changes, no order every tick. Test deterministic fighter and builder policies by side swap. Do not script a mandatory build order, free reserves, hidden future events or instant travel. Defer selectable personalities.

## Fighting in another soldier's place · CE-24 / 98 and CE-25 / 99

**Required after M0, before construction work.** Someone who loses their commander should immediately have a new, useful job. An archer can save a builder from across the road. A catapult can break a defended gate. A medic can keep the defenders alive. The regular soldier remains expendable and weaker individually. Do not make dying the best way to get a superweapon.

### Why the current game feels wrong

Today the nearest living ground unit supplies its HP, position and kind. Direct control then uses the hero action loop. Most bodies inherit the same light attack timing, a uniform run multiplier and a shared bash. The soldier shape changes reach and power, but the ranged shortcut sends even a controlled catapult down a single-target lane. The generic swing and sound also fire, while the separate 0.2 s arrow may never be drawn. A brighter arrow alone cannot fix a missing siege attack.

### One set of inputs, different decisions

Keep the nearest eligible living ground takeover, the original 30 s return timer, squad identity, merit, orders, real HP and no-body wait. No class picker, new life, free ammunition reset, commander gear, mastery or E/R while possessed. Keep J / primary click for the body's primary action, O Auto using the same legal targets and timing, K guard/parry, Space evade and Q close interrupt. Give Q a fitting motion such as bow shove, clearly separate from J. Preserve available defensive inputs and their costs. Never show a sword swipe for firing J. Builder remains a fighting soldier with existing work rights, no personal construction minigame.

| Body / action | Player decision and visible result |
| --- | --- |
| Infantry, Hunter, pikes, riders, builders · melee | Preserve responsive light combat. Slash, thrust or tool contact follows actual reach and direction. Keep quick and heavy footwork distinct. A pike shows its long narrow reach, a rider can disengage. |
| Archer, horse archer, flame archer, orc hunter and javelin thrower · arrow | Face a gap, loose an arrow or thrown weapon, reposition. Show draw, shaft/head, path and first contact or miss. Stop at the first valid obstruction. Keep immediate authoritative resolution for direct shots initially. A controlled soldier has no charged hero shot. |
| Firearms, caster bolts and short-range shots · shot | Distinct muzzle flash or cast and brief line to actual contact, no arrow or sword. Match cadence and audio to weapon. Use attack kind even for a short-range outrider. |
| Catapult, artillery, plasma, siege mage · shell | Choose **where** the impact lands. Show a landing footprint, lob, warned delay, one area impact, rubble and reload. Start with the existing troop shell rules (1.37 s, radius 55 or 84 with the applicable technique) and structure coefficients. A moving enemy can escape. Arc over cover only where the AI shell can. |
| Ram, demolisher, behemoth · ram | Line up at close range, wind up and strike the contacted gate or wall with actual breach power. Weak contact against infantry. No fictitious explosion or dash through a closed gate. |
| Healer, medic, priest, shaman, regenerator · heal | J tends a legal allied casualty in the facing sector, Auto triages by existing eligibility, cooldown and role effects. Show an ally link and actual health restored. No target means no cost and a short reason. Keep Q as personal defense. No self-heal, major repair, resurrection or camp healing. |
| Ground majors · charge, spell, slam | Tank turns and commits to a warned lane that stops at barriers. Wizard targets an area. Troll and titan telegraph a close impact. Preserve native recovery, vulnerabilities and interruption rules. No airborne takeover, second major, new major kit or generic arrow fallback. |

**Aim and rhythm.** Mouse aim remains deliberate. Direct attacks use the existing heading. For ground fire add a bounded world point from the pointer. With keyboard use movement/last facing, suggest a valid target in that direction and show its locked ground point. With no target use a visible maximum-range point for manual fire only. Auto never fires at empty ground. No compulsory hover, dragging or extra confirm. Ground reticle tracks before release, then stays fixed. No homing. Auto respects facing, range, intended target class, cooldown and cover. Keep normal commander bow light and piercing heavy, melee weapons, parries, dash cancels, specialty, devices and duel timing intact.

Use each unit's actual attack family, relative speed and readiness. First compare native periods on ranged, care, ram and major actions, including siege reload. Preserve the current snappy melee control as the comparator. If an archer spends too long waiting, test shorter intervals with proportionally reduced per-shot power under the same sustained output budget. Never speed up an engine to blade cadence. Apply differences to movement with care. Preserve steering, role-relative speed, no artificial Follow boost, and measured escape chances. No fully simulated projectile rewrite for every NPC.

**Read the shot in a crowd.** A controlled release is mandatory visual feedback on both clients. The shooter's view gets a high-contrast outlined projectile, short fading trail and a distinct contact, deflection, block or miss marker. Shots toward the other player remain legible without turning every allied arrow into a neon streak. Show a brief directional trace at point-blank range. For instant shots place trace and contact on the resolved tick, then fade. No misleading extra dodge window. Keep a real enemy warning over decorative effects. Preserve meaningful attack tells when muted, zoomed out or using reduced motion. A visible weapon identity matters more than particles.

## Make the commander grow · CE-26 / 100

**Required before the army-growth comparison.** A player should be able to demonstrate something they earned with their own hands, even if their civilization never advanced. Preserve the starting loadout, armor, five specialties, all core actions on spawn, ordinary bow heavy, equipment discoveries and limited E effects. No inventory screen or persistent competitive stats.

**Current control.** Personal renown already promotes at 6 / 16 / 32. Rank II gives roughly 10% more strike power, III multiplies incoming damage by 0.91 and IV shortens Q/E cooldowns and improves Guardian bash. The starter kit is fun but these promotions rarely change the next input. The shared notice can also be overwritten. Show gains independently of era, world, veteran merit and horn charge. First measure the current numbers with clear cues. Then compare **playable techniques** at the same thresholds, replacing the corresponding passive rank bonuses in the candidate. Keep pre-match specialty traits, baseline cooldowns and normal damage. Do not stack two power curves.

| Personal rank | First candidate | Player can demonstrate |
| --- | --- | --- |
| I | Keep the complete starting kit | Fight immediately with the chosen weapon |
| II · Riposte | A perfect K or a well-timed Space that actually evades an incoming strike primes the next basic J for 1.5 s. On the first ordinary enemy soldier hit, push them back an extra 24 units along the attack direction, respecting walls. One use, no bonus damage or extra stun. | Parry or evade, then open space for a wounded ally. Bow users can knock back the first pursuer. |
| III · Bash style | Keep the familiar Q by default. In I choose **Sweep** (80% reach, 130% arc) or **Thrust** (140% reach, 55% arc), relative to normal Q. Use the same damage, cooldown, interrupt rules and hit cap. Show the actual footprint to both sides. | Sweep attackers away from a medic, or reach a second-row volley caller through a narrow opening. |
| IV · Rally strike | Sound the normal earned R. For its existing 6 s the first basic J can catch one extra ordinary ground soldier. Sword, greatsword, axes and hammer widen their arc by 25% for that extra contact, spear extends its line by 25%, bow continues to the next soldier in line within ordinary range. | Lead one marked opening attack at the decisive moment. A sword cuts wider. A normal light arrow can pass through one soldier. |

**Bound the effects.** Consume at release even on a miss, never on a canceled windup, guard, heavy, E or Q. Auto uses the same J. One extra contact at most, never repeat on a target. Test extra contact at half basic damage with no new stagger, renown, horn charge or chained effects. Only extend from a valid ordinary troop hit. Do not pass through walls, a blocking shield, camp, major or commander. Riposte affects the first ordinary contact only. A simultaneous rally and riposte cannot affect the same target twice. Keep Q's original footprint against structures. No extra camp damage, air targeting, heavy stacking, resets or free parry. Preserve all specialty interactions, including Guardian effects, and protect the R boost and E device slot.

**One optional decision.** The player can ignore I and retain the familiar Q. Preview both styles and return to standard while out of contact (start with 5 s since last hostile action or damage, alive as commander, no pending attack). Apply explicitly. Never reset cooldowns by changing style. Retain the selected style and earned rank through death, cancel temporary charges on death and keep them off soldiers. Restore on return and reconnect. Reset upgrades and selection for each rematch. No per-kill popup, timed choice or compulsory new key.

**Timing is a separate experiment.** Compare 12 / 24 / 64 renown only after the mechanics test. Do not change renown sources, R charge rate or civilization thresholds. Keep the existing 6 / 16 / 32 thresholds if a slower curve harms trailing players. The [baseline observation and promotion gates](CIVILIZATION-TESTS.md) explain why. These techniques are reversible starting proposals. If one is dull or unfair, revise and retest it before adding more ranks or a talent tree.
