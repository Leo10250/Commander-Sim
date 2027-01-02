# M4 · Choosing a front

M opens the shared basin, keeps the live fighter in view and previews one mission. A click selects a place. Only sending the order commits troops. Left and right step between objectives, up and down adjust the share, G moves the marker using the arrows. A new destination with an existing squad selected proposes a redirect. More or 1–3 inspects groups. The default send uses a free group. At three groups the player must choose. Esc closes. An urgent lethal warning can send the player back into combat. Reopening requires a new review. F, T, B, the secondary objective keys and direct fighting remain available.

## Evidence by question

| Player question | Measurement |
| --- | --- |
| Who will go and who stays? | [Selection, validation and moving parties](ce-mission.md) |
| Is a boat faster? | [264 land and water trips](ce-routes.md) |
| Will the target matter? | [Actual paid and first arrivals, raids and recovery](ce-disruption.md) |
| Can a siege end without taking every flag? | [Paired finishes and the 20-minute clock](ce-finish.md) |
| Can I protect a settlement from a world event? | [Counterplay, rescues and attributable cost](ce-world.md) |
| When do threats scale? | [Warning-time public band, calendar and combat](ce-growth.md) |
| Does a second front slow combat or break reconnect? | [Input, worker, display and the interrupted crossing](ce-campaign.md) |

Each side gets the latest completed encounter on M and in Z. It counts locations that **started** sheltering, world-caused interruptions that began, that side’s bites cleared, and actual conversions during the active interval. A commander clearing an enemy victim earns the rescue, and the saved troop counts with its own side. Shelter also responds to ordinary enemy action. It does not establish who caused the alarm. Existing outages and warnings alone do not inflate the report. The next completed event replaces the previous one. The four most recent interruptions have separate records with attribution.

## Keep the village, take the outpost or both?

In 192 controlled 76-second battles, guarding the barracks with one group kept it running in **16 of 16** attacks and let the commander take the outpost in all 16. Taking the entire army to the outpost gave up 26 seconds of local service. Bringing everyone home kept the building open but lost the chance to take the outpost. These are paired tests of one situation. The enemy did not adapt after the opening.

| Response | Took outpost | Own losses | Barracks damage | Seconds unavailable | Own / enemy recruitment |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main army goes | 16 | 0.00 | 1,110 | 26.42 | 3.84 / 5.60 |
| Main army stays | 0 | 0.75 | 0 | 0 | 5.60 / 5.60 |
| Guard, then leave that group in place | 16 | 1.88 | 0.56 | 0 | 5.60 / 5.60 |
| Redirect through the line and reinforce | 16 | 26.06 | 278.63 | 0.49 | 5.57 / 5.60 |
| Same attack, recall at 38 s | 16 | 2.88 | 278.63 | 0.45 | 5.57 / 5.60 |
| Enemy marches north, guard stays | 16 | 0.69 | 7.88 | 0 | 5.60 / 5.60 |
| Enemy marches north, redirect into gap | 16 | 0.69 | 7.88 | 0 | 5.60 / 4.04 |

Means per 16 battles, except the capture count. Recruitment includes fractional progress toward the next soldier. Both sides start with 32 casualties in a fixed 100 game. One barracks per starting village. The enemy sends 15% at 1 s. The guard takes 30%. The redirect is issued at 26 s, the 15% reinforcement at 31 s and the ordinary recall at 61 s. In the final pair the enemy starts moving away at 21 s. The raid cost that opponent 23.36 s of access to the original building, **23.02 s through loss of ownership**. Just 0.023 soldier of progress was missed while the opponent still owned the site. At home the undefended barracks lost 1.76 to interruption alone.

T and M played all five group responses independently. They matched on the actual slots, remaining force, target, retreat and outcomes. Of 448 scheduled inputs, 384 went through as reviewed. The other 64 were late recalls after automatic withdrawal or loss. Each standing guard stayed. Both long raids began returning before manual recall. M identified the army on the route for each redirect and reinforcement into the occupied line and for none through the opening. The warning is a current observation. Enemies can still move after dispatch.

## What happened in the browser?

All four completed replays below ran at ordinary speed with browser input. Sizes and outcomes are from the game. Hosts ran Auto and multiplayer guests used manual attacks. Each losing camp fell to zero while the winner's camp still had 3,000 health. These were scripted local clients.

| Run | Order and response | Result | Deaths, host / opponent |
| --- | --- | --- | ---: |
| ce-front2 · 100 · 简中 / EN | Host sailed 15. Guest sent a 30% guard, then recalled it. All three confirmations closed M. | Guest won in 9:09 | 192 / 127 |
| ce-opening1 · 100 · EN / 简中 | Guest marched north. Host used M at 52 s. The entire crew reached Bramble and interrupted the barracks for 32.5 s. Storage was full, so no recruitment was missed. | Guest won in 6:34 without dispatching a squad | 161 / 52 |
| ce-sortie1 · Growth · EN practice | Six tried to board at 26.83 s. AI contested the ferry before departure and won the flag at 37.9 s. A yard interruption held two paid and two initial slots. | AI won in 4:15, two qualifying advanced fights per side | 141 / 71 |
| ce-screen1 · Growth · EN practice | Main army moved beyond the flag to cover boarding. Six sailed at 32.17 s, engaged at 40.8 s and were overrun by 43.83 s. No production interruption. | AI won in 3:15, one qualifying fight per side | 118 / 36 |

In ce-front1 an accepted crossing left the chart armed. The action receipt for a successful ferry order differed from an overland success. M now consumes either acknowledgement. A second problem stopped the browser driver 25 units before a waypoint it required within 20. Its 20-minute draw is excluded from pace comparisons. The retest ce-front2 reached rematch. Its measured chart usage was 1.15 and 1.78 seconds, a lower bound for automated input. Neither speed nor willingness to replay is established for people.

[English guard review](ce-guard-en.png) · [中文渡口派兵](ce-boarding-zh.png) · [Gate label before](ce-gate-before.png) · [Gate marker after](ce-gate-now.png) · [Maximum zoom](ce-gate-maximum.png)

## Reproduce

Use fresh labels and a new JSONL destination. The paired simulations assert member selection and outcome equivalence. The browser cases depend on timing and will vary.

```
node --import tsx bench/fronts.ts 127,377,17,1,5,233,533,77 > fronts.jsonl
node bench/strategy-report.mjs fronts fronts.jsonl
node bench/play.mjs replay-front 100 377 swap front
node bench/play.mjs replay-opening 100 377 normal opening
node bench/play.mjs replay-sortie growth 127 normal sortie
node bench/play.mjs replay-screen growth 127 normal screen
```
