# M4 · Reviewed expeditions

Read this alongside the [strategy trials](ce-strategy.md). This note covers the order that reaches the host, the people it can assign, and the cost of keeping that choice stable in motion. The follow-up tests here use a local simulation. Browser interactions and travel-time calibration are separate checks.

## One destination and one party

[Mission selection](../../../src/game/mission.ts) exposes `previewMission(frame, side, point, slot?, share?, operation?, route?)` for M and `planMission(basin, side, ...)` for the practice commander. Leave the slot blank for the first free one. With three occupied, selection requires an explicit slot. The default share is 15%. Existing assignments may be redirected in place, reinforced from the unassigned roster or recalled. Returning parties cannot be reinforced. The preview counts a possessed member once. Its remaining count is everyone alive outside the expedition groups, including crews and pinned support.

| Route   | Selection and commitment                                                                                                                                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `land`  | Ordinary mission with the [role selector](../../../src/game/selection.ts). Respect duties, pin, injuries, major assets and locks. A ground shortfall is a warning. A flag can still be taken with help from the main force. |
| `walk`  | Matched comparison. March the actual ferry party to the reviewed producer.                                                                                                                                               |
| `ferry` | Same producer, same eligible people and same expedition slot. Start at the selected pier using the existing [boarding rules](../../../src/game/ferry.ts).                                                                   |

With the route omitted, the paired walk is selected only when [passage](../../../src/game/routes.ts) matches the current plan. Otherwise the ordinary overland option remains available. A ferry alternative needs the same producer index and serial, a legal pier, a 15% group and a matching slot. An existing guard can be reused only at the departure pier with every living member eligible and the entire group within 20 seats. A different garrison never becomes the boarding party. A targeted crossing invalidated before commitment requires another choice. Once committed, a lost destination means guard the landing. Losing the pier interrupts the mission. At least 55% of eligible seats must be present to begin the four-second boarding. At departure only live eligible boarders in range cross. Stragglers walk. Neither the commander nor a possessed member can be carried.

[Dispatch](../../../src/game/squads.ts) switches a secured flag to Guard. An ordinary raid returns on target loss or at 28% strength or less after three seconds. Guard has no casualty retreat. The bilingual [squad panel](../../../src/view/squadHud.ts) shows the threshold before dispatch and warns on approach. A single burst can jump the warning band. On an immediate rejoin, preserve the reason for an automatic return long enough to read it.

## Receipt and migration

Use protocol **25** on both seats. Rebuild both clients when migrating from 24. Existing mixed-version rejection, room-owned seats, eight-command receipt window, retry IDs and per-life input checks remain. The new fields travel on the existing input command. No preview or position archive is added to frame payloads.

1. The [overview](../../../src/view/overview.ts) recomputes a preview at confirmation. Preserve the original click so a second snap cannot change its target. The reviewed objective includes mission, flag, building, flag date, building serial and the prior assignment's order tick. A changed goal, resolved endpoint, service state, route revision or landing date invalidates the comparison. Roster counts refresh while the map stays open.
2. [Input validation](../../../src/game/wire.ts) reconstructs the allowed shape. [Delivery](../../../src/game/delivery.ts) rejects unknown nested fields, mixed actions, a missing stamp on an existing party and incomplete paired choices. One receipt represents one decision. A duplicate retry does not send another party. A reviewed M order must refer to a tick no later than its input sample, at most 120 ticks old. Recheck the age on execution. Recall carries its existing slot and order tick, without a proposed membership.
3. The host computes its own legal group and compares the exact membership code. Each living member contributes three ASCII characters encoding a stable slot, role, current assignment and possession status. The code is compared in slot order. It never selects units. This relies on the 18-second minimum death-to-replacement delay exceeding the two-second review lifetime. Revisit the representation before increasing that lifetime, reducing the delay, supporting more than 300 positions or exceeding 128 kinds.
4. The host independently checks the target, route conditions, job status and current membership. The terrain revision is an invalidation hint for ice, fortifications, breaches and path-cost changes. A stale command produces a receipt and no alternative dispatch. On the field, T retains tap, hold, explicit shares and three slots. B binds a remote crossing to the departure flag and its chosen producer slot and serial. F also pins the departure bank. A landing without a target is explicitly reviewed as guard. A producer opening before the click arrives cannot turn that choice into a raid.
5. The room caps a message at 1,536 bytes. The [synthetic 300-member retarget](../../../tests/mission.test.ts) uses a 900-character party code and measured 1,401 bytes including the retry flag, movement and aim. The result describes this packet. The byte count can vary with JSON number formatting. Check the byte limit whenever expanding the shape.

## Moving formation experiment

During a march, two equally qualified soldiers can exchange places near a cutoff between presentation and receipt. Ranking by current proximity caused valid commands to be refused. [Review positions](../../../src/game/reviewPositions.ts) now retains the quarter-unit positions already computed during actual seat encoding. Only proximity ranking uses that instant. No position is rewound. A changed crew, role, bank eligibility, occupied slot, unavailable producer or unsafe pier is checked against the current host world. Both matched routes reapply the same ranking, including inside `startCrossing`. Without a matching history row, the current ranking must still match the reviewed group.

Rows belong to one battle and are shared between both seats. A rematch constructs a fresh battle. A ring of 121 rows, two coordinates per position, two bytes per coordinate and 600 positions bounds the typed storage at 290,400 bytes. This excludes object overhead. No old frame buffers or commands are retained by the ring. The test also verifies row reuse, expiry, reset and identical bytes when encoding the same state twice. Duels skip the archive.

Run from the repository root with installed dependencies and Node 22.23.3.

```sh
node --import tsx --test tests/mission.test.ts tests/squads.test.ts tests/projection.test.ts tests/works.test.ts tests/control.test.ts tests/expedition.test.ts tests/automatic.test.ts
node --import tsx bench/mission-review.ts
```

The first command passed 191/191, including 43 mission checks. The [second command](../../../bench/mission-review.ts) uses seed 351, the fixed sizes, Follow and a moving commander reversing every 180 ticks. The ferry is held for the test and creatures are removed. Every sixth tick for twelve seconds, project a capture, ground guard, ordinary raid and ferry raid. Evaluate each at 0, 2, 4, 6, 9, 12 and 18 ticks of delay. Each control uses arrival-time proximity with every other validation left enabled. These are correlated decisions in an unopposed simulation. It verifies possible admissions without issuing the orders. Actual delayed dispatches on both banks and deliberate invalidations have separate tests.

| Fixed size | Control rejects at 6 ticks, capture / guard / raid / ferry, each of 120 | Control rejects at all delays / 3,360 | Reviewed rejects / 3,360 |
| ---------- | ----------------------------------------------------------------------- | ------------------------------------- | ------------------------ |
| 40         | 7 / 10 / 9 / 11                                                         | 299                                   | 0                        |
| 100        | 9 / 19 / 13 / 12                                                        | 422                                   | 0                        |
| 250        | 24 / 54 / 19 / 30                                                       | 908                                   | 0                        |
| Total      | 217 of 1,440 across actions                                             | 1,629 of 10,080                       | 0 of 10,080              |

Movement alone stopped causing false rejections in this panel. Combat, construction and other real changes can still invalidate the order. This measures neither WAN reliability nor human decision speed.

## Local timing diagnostic

Windows 11, Ryzen 7 7800X3D, three separate Node runs. A static fixed-250 field has 300 allocated positions per side. Advance the frame number by two each sample. Warm 300 times, measure 1,200 times. The archive diagnostic repeats coordinate quantization solely for measurement. Production shares that work with the encoder. The second timer measures the full two-seat encoding, including the archive. Do not subtract the distributions or use this static cost as a substitute for the integrated performance gate.

| Work, milliseconds        | Run | Median | p95    | p99    | Maximum |
| ------------------------- | --- | ------ | ------ | ------ | ------- |
| Archive plus quantization | 1   | 0.0025 | 0.0484 | 0.0983 | 0.1061  |
| Archive plus quantization | 2   | 0.0023 | 0.0461 | 0.0495 | 0.0705  |
| Archive plus quantization | 3   | 0.0029 | 0.0930 | 0.0958 | 0.1073  |
| Two-seat encode           | 1   | 0.1192 | 0.2151 | 0.2449 | 0.3021  |
| Two-seat encode           | 2   | 0.1159 | 0.1416 | 0.1720 | 0.3382  |
| Two-seat encode           | 3   | 0.1398 | 0.2250 | 0.2676 | 0.4375  |
