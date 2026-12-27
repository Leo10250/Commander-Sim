# The wagon and the village · 囚车与村庄

Fixed armies, M2. See [settlements](ce-home.md) for construction and [the control](ce-control.md) for the measurement setup. All observations here come from scripted local games or specified fixtures on one Windows PC. These screens predate the individual promotion and growth changes.

## Take the road · 出征

Follow the smoke, wheel marks and pennants, or open **B → All sites** to compare the public leads. Read the alternate benefit before committing. A village can bring the next wave closer. A prison wagon can give surviving troops a mount and a family a home. Either army can take either one. Anyone can see a wagon on the map. A lead helps you find it. The Chronicle records what you actually observe.

You can lead the fight or send a party. Clear the sentries and keep enough troops on the flag for six seconds. A sentry singles someone out for just over half a second. Move, guard or interrupt. If both armies are there, the capture can slip away.

| Choosing a route | Contest after the guards fall |
| --- | --- |
| ![Chinese guest previews the eastern wagon, required soldiers, eligible riders elsewhere and alternative village](ce-road-lead-zh.png) | ![Both commanders on the western wagon as troops arrive from the bridge](ce-road-fight-en.png) |

**One family per wagon.** Nearby eligible soldiers get first consideration, then eligible survivors farther away. A volunteer keeps their service number, wounds and experience. If nobody qualifies the family still moves in. Recapture changes the flag. It cannot award the wagon twice, revoke a home or turn a newly recruited soldier into a previously named rider. In a game without wagons, capture a village to open the market instead.

| Away from the commander | Back at home |
| --- | --- |
| ![Squad holds with 15, five riders away from the flag including veteran number 47, guest reconnect in progress](ce-road-receipt-en.png) | ![Chinese keyboard practice after rescue, lit home and the two mounted soldiers named as a group](ce-road-home-zh.png) |

Look for **Defend** beside a threatened village in B. Tap T to pin a clickable card. Holding T leaves the ground targetable under its key hints. Release after aiming to send, Esc to cancel. Check the target, troops left behind and whether the group will hold. Use Recall to bring it back. A change of owner or a rebuilt target invalidates the old confirmation.

沿着车辙、烟迹和小旗找囚车，也可在 B 的全部据点查看线索。双方都看得见囚车，可以抢同一辆。出发前先比较收益，村庄能缩短增援路程，营救成功则能让一家人在主营安顿下来，并让符合条件的现役士兵转为骑兵。可以亲征也可以派小队。避开或打断守卫的蓄力攻击，再让足够的地面兵守旗六秒。没有合适的士兵也能救人。转训优先考虑附近士兵，保留编号、伤势和战功。易主后不会重复获奖，救回的家人仍留在主营。没有囚车时，首次占领村庄会让主营开市。

据点受袭可在 B 选择防守。轻按 T 固定可点击的面板，按住 T 则可透过提示瞄准，松开发令，Esc 取消。下令前查看目标、主力剩余人数和驻守规则。召回可让小队归队。目标易主或重建后须重新选择。

## Which layout · 路线对照

[96 headless games](../../bench/rescue.ts) at 100 per side. Cross the original mirrored paths and a symmetric bridge pair with immediate and warned sentry attacks, four conditions. Each has eight equal-start trials, four delayed responses, four direct competitions, four village diversions, two deliberate interruption and two paired remote trials. Keep the ten sites, fixed army and guard types. Only [the test fixture](../../bench/wagon-layout.ts) moves the carts before play.

| With 0.63 s warning | Ordinary | At crossing |
| --- | ---: | ---: |
| Equal steering, separate uncontested rescues | 8/8 | 8/8 |
| Lower road arrival / clear / claim (s) | 2.65 / 3.48 / 11.30 | 4.28 / 5.25 / 15.50 |
| Upper road arrival / clear / claim (s) | 4.15 / 5.30 / 13.80 | 4.28 / 5.27 / 15.20 |
| 1.5 s offset, both armies on cleared flag | 0/4 | 4/4 |
| Far side takes contested target | 0/4 | 1/4 |
| Time to win direct race (s) | 18–19.1 | 31.7–37.4 |
| Working rival-bank village instead | 4/4 at 33.27 s | 4/4 at 33.27–35.70 s |
| Sentry interrupted while alive | 4/4 | 4/4 |
| Squad holds, then back home (s) | 11.1–14.5, 23.9–28.83 | 16.9–17.5, 29.77–30.87 |

Keep the natural roads and guarantee a pair in the introductory scenario. The bridge pair can make a late start more interesting but adds a long opening without breaking the equal-start pattern. The southern cart would also bring its sentry up against an occupied gate. Keep the warning. It offers a response and still allows a party to finish the job. Neither clock alone proves that a new player would choose the detour.

Across the four conditions, 164 receipts matched 376 actual conversions with no body or reserve change. 154 paid the existing three renown, ten occurred while the commander was down. 126 marked personal contact with the guards, one named a veteran. All 240 assigned soldiers returned alive with their original service numbers in the recall controls. [Paired ruins](../../tests/rescue-audit.test.ts), seed 4, swapped the field and V decision. Both paths recovered the device in 362 ticks. Only V converted a repair drone. Neither retry paid twice. First village t1794 lit the market.

同速开局无论路线如何都各救一车。晚出发 1.5 秒，桥边方案四次都引发了争夺，但争车时间变长，南侧守卫也太靠近建成后的大门。保留原来的道路和可打断的攻击前摇，教学局保证有囚车。96 场脚本测试中共营救 164 次，实际转训 376 人，兵力和预备兵都没有因此增加。召回测试中，240 名出征士兵全部保留原编号归队。

## How much is a village worth? · 守村的价值

[Replayed four eligible vacancies](../../bench/evacuation.ts) on each bank from the same seed 127. Same service numbers, healthy barracks, Hold centered on its flag, raid at start, wave at 4 s. Both policies charge four reserves at arrival. The old policy admits the forward share immediately at the village. The new policy redirects it through the available rear lanes until 12 quiet seconds and a 3 s return. Measure a soldier reaching the actual defensive ring. An outer rank can guard without touching the 116-unit capture circle.

| Per side | Actually rerouted | Mean extra to Hold (s) | Display (s) | Entered capture circle within 30 s |
| --- | ---: | ---: | ---: | ---: |
| 40 | 3 | 7.93 | ~8 | 3/3 |
| 100 | 4 | 7.33 | ~7 | 3/4 |
| 250 | 4 | 6.24 | ~6 | 2/4 |

The fourth 40-side soldier already walked from home in both cases and arrived in 7.23 s. Both banks matched. The original center estimate was ~9 s for all three sizes. Use the existing Hold reach and a 74 unit/s reference walk. Travel, crowds, speed, combat and subsequent orders still matter. The estimate refers to the same defended location even if the player later gives a different order.

![Six arrived at camp, three redirected, eight more seconds of travel, nine seconds before the residents return, and one active barracks](ce-road-front-en.png)

- Movement, damage, control transfer or a fresh threat during return can alter recovery. The barracks still uses its own production rule. Outposts retain their ordinary staging checks. A creature at 158 on the due tick can start the alarm before the next spatial rebuild.
- A clear flag can still have unsafe deployment spots. Compare the same viable placements. With a hostile at the tested offsets of 218, 255 and 310 the count diverted is 0, 2 and 3. Each costs four. When all lanes close there is no debit. Reopen and four arrive on the next wave. No free delay refund.
- [Linked Chrome](../../tests/evacuation.spec.ts), staged old vacancies. Six arrived from home on each side, only three legitimately redirected. Z agreed after guest reload. Two more arrived forward on the next wave. Separate runs began with an enemy squad at the last village, then used controls. Lost all flags by 6.43 s, recaptured at 14.9–15 s with Follow and movement, same ruined barracks working by 41.4 s after real travel and repair. No purchase, extra squad or instant restoration.
- [Linked squad tests](../../tests/expedition-ui.spec.ts) verified actual Defend, recall, paired remote rescue, changed targets and veteran numbers after reload. The two seats have different private previews. Watching locally with decorative activity on or off produced the same packed simulation. Ordering at a changed flag failed safely.

居民疏散后，村庄要安全十二秒，再等居民走回三秒，才恢复前线集结。兵营按原规则征兵，哨所也沿用原规则。Z 显示实际改道人数和到达原防区所多走的时间。测试中每方 40、100、250 人时分别多走约 8、7、6 秒，队伍越大，防区外围越靠近主营。无路可走就不扣预备兵。双人测试中，双方都能在失去全部外部据点后徒步夺回村子，并由工兵修复兵营。

## Played through to rematch · 实际结算和重赛

[Production bundle](../../bench/play.mjs), local Chrome. Keyboard and actual menu input. Only the seed is selected and worker frames observed. Local scripts can repeat the same plan but results are sensitive to input timing. Letter order is host and guest language. These games preceded the corrected arrival estimate. Scores here count irreversible losses in the old fixed-slot game.

| Run | Side size / seed | Start | Decision | Winner, s | Losses B / R |
| --- | --- | --- | --- | --- | --- |
| ce-road-pair | 100 / 351 | EN, ZH | Personally clear each lower wagon, return home, build | Red 339.40 | 160 / 109 |
| ce-road-market | 40 / 120 | ZH, EN | Village markets at 9.6 and 9.5 s | Red 344.27 | 63 / 30 |
| ce-road-solo-c | 40 / 127 | ZH, practice | Manual bow vs AI, 2 nearby riders each at 20.8 and 33.2 s | Red 250.87 | 59 / 23 |
| ce-road-clash | 100 / 127 | EN, ZH | Both march west. Too late to challenge. | Red 395.73 | 165 / 139 |
| ce-road-race | 100 / 127 | ZH, EN | East rushed while Red built. Both left it unclaimed. | Red 300.57 | 157 / 115 |
| ce-road-race-b | 100 / 127 | EN, ZH | West rushed while Blue built. Blue held on, took the wagon at 52.9 s, returned home. | Blue 323.13 | 152 / 170 |

The first alleged contest counted a guard alone. Require a neutral, unguarded, disputed flag. Both actual races met that condition. The first real race failed the probe's expected receipt **after** rematch. It correctly gave nobody a family. The return race changed who defended, language, weapons relative to the opening and how long the defender stayed, so it cannot isolate a balance effect. In the last case Red fought the sentries, Blue fought Red. Only the first captor got five conversions. Keep an eye on the 41 and 101 renown by 40 s in this fight. Two earlier practice probes stopped on the F hold during a takeover. A canceled decision is now logged and allowed only if the published commander died, changed life or the match ended.

六场本机浏览器对局都打到结算和重赛。东岸双方提前离开，没人获救。西岸蓝方在追兵撤走后继续守旗，52.9 秒成功，之后回家。交换了防守方和打法，无法据此判断阵营强弱。激战中声望上升太快，需要在下一阶段单独比较。

## Interface and transport · 界面和联机

- Chrome viewport replay at 90, 100, 125 and 150%, both languages, five widths. First pass misrepresented held key hints as buttons. The rerun tested held and pinned separately with actual Cancel clicks, 440 views, no reported overlap, clipping, blocked controls or low contrast. Separate Works and party sweeps covered 288 measurements, including 768 CSS px, muted reduced motion and grayscale. Independent blind use, native browser zoom and a physical trackpad remain separate checks.
- The settlement test rendered both WebGL and Canvas. 55 starting scenes and 36 live opening samples each, plus five cross-map WebGL checks. Closer inspection caught an overlap at minimum zoom. Shortened the doorstep label. Over 36 open/closed transitions the WebGL count stayed at 191 textures. With 0/100/200/300 visible resident extras, field paint p95 0.7/0.7/0.7/0.6 ms, three draws, zero uploads after warm-up. This is a renderer test, without the full HUD or simulation. The home trail bends around the opposing cart.
- Version 22 packet stress originally reached 55,802 bytes including two complete family receipts and simultaneous alarms. Encode the ten flag rows compactly, retain all columns and validate them after expansion. Identical rerun 54,982. [Persistent upper bound case](../../tests/overflow.test.ts) 54,969 and 54,075 bytes, terminal frame with 160 structures, 300 creatures, 120 pending infections, 64 zones, 50 loot, 60 effects, eight piercing releases and oversized private queues. A simultaneous legal battlefield cannot generate this combination.

[Impaired data channel](../../bench/link.mjs), 250 each, Chinese host, English guest, seed and material in local link-road/summary.json. Additional rematches include a short duel to exercise terminal delivery. No shared mismatches in 3,040 publications and no displayed count skew in the matched samples. Active and terminal frames returned within 997 and 829 ms of the respective connections. Both tab freezes cleared movement. Rejected a stale Pin from the previous round. Guest absence ended the room after 45.4 s. Test coexisted with other correctness runs. Treat as a delivery check. The isolated performance repeats below measure throughput.

| Imposed conditions | Measured RTT p95 ms | Display age p95 ms | Command to HUD p95 ms | Max queue bytes | Skips | Recovery ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Direct | 1.4 | 32.9 | 37.4 | 28 | 0 | 17 |
| 50 ms / 8 Mbit | 83.4 | 91.6 | 126.8 | 12,393 | 0 | 30 |
| 100 ms / 8 Mbit | 133 | 140.2 | 203.8 | 24,889 | 44 | 24 |
| 100 ms / 4 Mbit | 132.1 | 145.1 | 205.8 | 12,445 | 47 | 26 |
| 200 ms / 2 Mbit | 260.4 | 250.5 | 344.5 | 12,529 | 127 | 74 |
| 100 ms / 8 Mbit, 1% loss | 274.3 | 639.9 | 626.1 | 37,734 | 152 | 44 |
| Same, 3% loss | 945 | 974.4 | 1152.2 | 42,998 | 194 | 65 |
| Application drops | 2 | 59.6 | 54.3 | 0 | 0 | 11 |

Loss made interactive combat significantly worse. The game skipped old samples under backpressure. A separate full loss pulse recovered in 260 ms. No public traffic or physical household test. [Control methods and limits](ce-control.md) apply.

协议 22，两端各 250 人。本机浏览器模拟网络受限，检查 3,040 次发布未发现双方共享数据不一致。1% 到 3% 丢包会明显拖慢操作。恢复后未出现重复消费或旧命令重放。实测没有覆盖异地网络、实体触控板和盲测。

### Reproduce on the M2 checkpoint

Use unused output names and free local ports for each run. The comparison drivers use only local signaling with the installed Chrome channel.

```powershell
$env:PLAY_CHANNEL = 'chrome'
npm run build
npm test
npm run test:e2e -- tests/evacuation.spec.ts tests/expedition-ui.spec.ts tests/squads.spec.ts
node --import tsx bench/rescue.ts
node --import tsx bench/evacuation.ts
node bench/play.mjs trial-home 100 351 normal journey
node bench/play.mjs trial-stall 40 120 swap market
node bench/play.mjs trial-bow 40 127 swap rescue
node bench/play.mjs trial-race 100 127 normal contest
node bench/viewport.mjs trial-road --inputs --menus --strict
node bench/link.mjs trial-road 250 --swap
```
