# A soldier for thirty seconds · 接管士兵的三十秒

M0a on the local implementation branch. Compare [M0](ce-control.md). The stage uses protocol 19. These results concern the build before settlement work and the rank experiment. All play observations are from agents or scripts, on one Windows machine with Chrome and loopback WebRTC.

## Play it · 玩法

Take the nearest living ground soldier when the commander falls. Death while waiting spends another real life and preserves the original clock. Keep issuing army orders even if no soldier is left. Air units are ineligible. The surviving soldier returns to its own slot and squad, with its HP, reload, disable time and merit. The commander returns at camp. You cannot collect another life or a fresh reload by changing bodies.

Use J or click to attack. For a shell, click the ground or use J to aim along your facing at an available target or maximum range. Move the mark before launch. A dotted line and a growing circle show where a launched round will land. Move out of a hostile circle. O picks a valid target, including wounded allies for healers. I shows the current action and recovery. Guard with K, dodge with Space and interrupt or shove with Q. An engine in a committed charge cannot dodge. A bash or a heavy can break a slam or spell. No commander E or R in a soldier.

统帅阵亡时接管最近的地面士兵，保留真实生命、兵龄、队伍和冷却。士兵阵亡仍计入损失，继续换兵不会重置回归计时。无人可接管时仍可下达军令。统帅回营，幸存士兵归队。空军不能接管。

按 J 朝当前方向行动，或点击指定目标。炮击可点击地面，出手前可调整，发射后落点固定。敌方红圈要及时撤离。O 自动索敌，医护会寻找可治疗的友军。I 查看当前技能，K 格挡，空格闪避，Q 打断或推开。坦克冲锋时无法闪避，重击或盾击可打断法术或砸地。士兵不能使用统帅的 E 和 R。

[![Target and enemy danger, Chinese host](ce-combat-warn.png)](ce-combat-warn.png)

The yellow triangle identifies the body. The red disk is dangerous. The outlined gold disk marks the other engine. Both crews fired at tick 137, first seen at 138. At tick 220 the catapult missed a moving target, the other round dealt 48. Launch is independent of the caller. Second pair fired at 1847. Both soldiers went back to their squads at 1872 with 4.383 seconds left to reload and moved under AI control at 1874. The rounds still landed at 1930, with the original identity.

黄色三角标出玩家，红圈是危险区域。两端第 137 帧发射，138 帧可见，220 帧结算。移动避开一发，另一发造成 48 点伤害。再次发射后，士兵在第 1872 帧归队，保留 4.383 秒装填时间，1874 帧恢复自主移动，1930 帧炮弹仍按原身份落地。

[![English medic inspection](ce-combat-care.png)](ce-combat-care.png)

## Isolate presentation, then change the actions · 分两步核对

In the [worker probe](../../../bench/possession.ts), seed 377, fixed 40, the caller dies in a prepared lane. Each ground role receives the same 360 ticks of J every 15 ticks or Auto, then a separate 30-tick movement run. Both seats. HP and contact include the actual patient or gate. In the intermediate presentation-only copy, all 306 cases kept the same timing, contact, HP, merit and travel while replacing 2,048 legacy lights with 2,048 releases. With role rules active the same inputs produced 1,184 releases including delayed impacts, zero generic light cues. All 204 firing cases changed the intended target. Do not compare repeat counts as equal damage.

| Actual role / 动作 | J + Auto cases | First HP change, M0 → M0a tick | Travel in 30 ticks, M0a |
| --- | ---: | ---: | ---: |
| Melee / 近战 | 92 | 7 → 7 | 69.7–113.7 |
| Arrow / 弓箭 | 20 | 7 → 11 | 82.7–109.3 |
| Gun / 枪械 | 28 | 7 → 7 | 71.5–114.5 |
| Breach / 破门 | 12 | 7 → 25 | 63.7–81.8 |
| Shell / 炮击 | 16 | 7 → 102 | 58.5–80.9 |
| Care / 治疗 | 20 | none → 10–11 | 79.2–91.3 |
| Charge / 冲锋 | 4 | 7 → 74 | 67.2 |
| Spell / 法术 | 4 | 7 → 74 | 82.7 |
| Slam / 砸地 | 8 | 7 → 74 | 59.4–74.0 |

All old movement runs covered 86.1 units. Contact time includes preparation from a ready body, travel for a shell and the 30 Hz warning step. A Hunter fights up close. An Orc Hunter and an Outrider can shoot even with short ranges. Ram pressure goes to the gate first. Treatment requires a wounded, eligible patient and has no cost on a failed attempt. Bodies cannot parry a projectile into a remote melee stun.

原版所有士兵半秒移动 86.1。新结果来自 51 种地面单位、双方、手动与自动、独立移动三类测试。先只替换表现，306 例时序与结算相同。再切换角色规则，204 例行动均命中预定对象或完成治疗，不再播放通用挥砍。近战猎手和远程兽人猎手按实际攻击类型判断，不能仅看射程。落点计时包含准备和预警结算。

## Reading a packed battle · 密集战场

[![Near edge, marked miss](ce-combat-near.png)](ce-combat-near.png)
[![Wide view, block at a building](ce-combat-far.png)](ce-combat-far.png)

The [Chrome probe](../../../bench/body.mjs) uses two processes and the real input and networking paths. The natural case starts unmodified. In rare cases the fixture sets the lanes, neutral danger and wounded commanders at tick zero only. A closer scout cannot receive control. The crowd test starts with 250 on each side, a real melee and 24 long, harmless traces to fill the ordinary effect pools. Each seat fires 20 bow shots. One is muted with reduced motion. The field pictures are captured in the render call, without HTML. The close miss near the top has a secondary symbol by the shooter. The distant block has a brick mark.

Two independent agent readers made their predictions before seeing the keys. Clockwise from screen right in degrees, wrap at 180. H is hit, B is blocked and M is miss. Each set is drawn from one 40-card shuffle. The second set used the revised edge symbol, split sparks and fewer competing arrows.

| Set | Cards | Predicted | Actual | Prediction and result |
| --- | --- | --- | --- | --- |
| wide | 6 17 9 16 39 14 24 19 23 10 | 154 58 −59 177 −123 −33 0 −155 −59 −125 | 146 58 −58 −180 −122 −35 0 −146 −58 −122 | H B M H M H H H M H |
| dense | 13 35 6 27 20 14 36 2 22 40 | −53 −122 154 57 −6 180 −58 27 160 −122 | −60 −122 146 56 0 −180 −58 34 145 −122 | H M H B H H M H H M |

Each read got 10/10 within 15° and 10/10 outcomes. Two impacts can still coincide and endpoints can lie above the top edge. In a separate first-use session another agent selected one click per unlabelled scene and inferred a +9 healer, delayed −48 bombardment and straight −17 arrow. Checked all three against the post-action view. The return wording was ambiguous so the revised timer explicitly names the hero. No population estimate from these readings.

两次独立盲读分别判断十张无界面战场图，射击方向均在 15 度内，命中、阻挡、落空均判对。另一次独立试用每个场景只点击一次，辨认出医护、火炮与弓手。均为代理观察，不能代表真人群体。相近的冲击和画面上沿仍有辨识难度。

## Ordinary matches · 实战

| Game | First result | What to look for |
| --- | --- | --- |
| 100, seed 127, EN host, field | Red, 316.45 s, 0–3000 | [Blue takes a ram during Blood Moon](ce-combat-ram.png) and [the Red guest attacks Blue camp](ce-combat-siege.png). Early timer copy shown |
| 100, seed 377, 中文主机, flank | Red, 285.82 s, 0–1639 | Red camp first hurt at 101 s. Blue deployed a major at 149 s, Red at 168 s. Blue changed bodies rapidly at 192–196 s |
| 40, seed 127, solo practice | Red, 453.07 s, 0–3000 | AI barracks at 10 s, bow at 45 s, major at 143 s. Blue repeatedly at zero or one alive after 210 s. 64 losses |
| 40, seed 127, Auto host vs keyboard guest | Blue, 396.10 s, 3000–0 | At 194 s the [English side took a 1 HP soldier](ce-combat-bridge-en.png) and the [Chinese guest parried](ce-combat-bridge-zh.png). Red camp damage at 286 s. 2,198 input changes |

Every run reached a result and a fresh rematch. These are individual games, with no victory-rate claim. A ready engine can still land a shot after return and healers can save an ally, but the inherited HP and reload, repeated casualties and loss of commander skills make sacrificing the commander costly. No human preference test. A side stripped of troops can spend too much time waiting for a final siege. Use this as a comparison when testing staging and growth.

四场实战均进入结算并重赛。最后一场第 194 秒，蓝方接管仅剩 1 点生命的重甲兵，红方同时完成精准格挡。接管后仍可治疗或炮击，生命与装填限制保留，阵亡仍有代价。此样本无法推断玩家是否愿意故意阵亡。兵力耗尽后攻城可能拖长，留作后续增援与扩军对照。

## Repeat · 复测

Use new labels. Keep the checked-out branch and the local loopback signal server. Set PLAY_CHANNEL to chrome if using installed Chrome. The browser harness starts its own server. Results are written under the ignored .local/ce directory. In PowerShell 7 with Node 22, run

```powershell
node --import tsx bench/possession.ts > .local/ce/roles-repeat.jsonl
node bench/possession-report.mjs .local/ce/roles-repeat.jsonl
node bench/body.mjs repeat all
node bench/body-report.mjs repeat
node bench/viewport.mjs repeat --inputs --menus --strict
```

The [draw comparison](../../../bench/body-report.mjs) compares stable identity, outcome, verb, amount, origin, end, direction and draw age against the worker trace. A missing release on a deliberately disconnected or starved guest must be handled by the stated recovery rule. Inspect printed output and check screenshots, including the edges. Keep the shuffled key outside the blind set. For first use set P1_ACTION to the action selected by the reader and run trial-a through trial-c individually.

## Delivery and layout · 网络与界面

The exhaustive paired pass (body-p1-check) reached all 51 ground roles in 39 scenarios, including close combat at 40, 100 and 250. There were 129 authoritative releases, 256 expected and 256 observed first paints across two seats, maximum observed delay four simulation ticks. In the packed scene both seats saw every one of 40 shots within one tick of the event on the frame clock. This measures snapshot-to-trace age, not wall-clock input latency. With three snapshots omitted the arrows were still current on recovery. A longer forced omission made two shots expire for the guest. Neither replayed. A break before launch disarmed the attack and kept both reloads free. A break in flight retained both warnings, both impacts and both reloads.

Swapped 250 vs 250 connection probe (link-p1-net). Times in ms, p95 over the local test window. Values in the first column are the injected conditions. Per-phase movement and game state affect the load. Do not generalize these figures to remote devices.

| Link | Measured RTT | Displayed state age | Pin to HUD frame | Skipped before send |
| --- | ---: | ---: | ---: | ---: |
| Direct | 0.5 | 33.0 | 34.7 | 0 |
| 50 ms, 8 Mbit/s | 78.1 | 93.1 | 122.4 | 0 |
| 100 ms, 8 Mbit/s | 140.0 | 142.7 | 192.5 | 44 |
| 100 ms, 4 Mbit/s | 151.5 | 148.8 | 221.6 | 48 |
| 200 ms, 2 Mbit/s | 278.6 | 253.5 | 357.9 | 126 |
| 100 ms, 8 Mbit/s, 1% loss | 368.8 | 536.8 | 568.9 | 132 |
| 100 ms, 8 Mbit/s, 3% loss | 456.9 | 911.4 | 850.9 | 194 |
| Direct with one application drop in five | 0.9 | 59.3 | 73.0 | 0 |

3,045 publications. All 2,186 received guest states in three sessions had matching shared state and HUD. A complete loss pulse recovered in 256 ms. Rejoin in play and results took 1,082 and 839 ms. Both browser suspension trials cleared held input. The 3% case is too slow for reliable manual defense even though the state converges. Keep the degraded-link warning. Saturated ordinary snapshot 49,400 bytes. Terminal fixture with eight simultaneous nine-contact arrows, a denser combination than normal play, 52,542 bytes on both seats. Hard cap 61,440.

The layout check covered both languages at five widths and four browser scales, with 400 views and 7,960 target observations. Zero reported overlaps, zero control observations below 40 px, no primary below 44 px, no sub-14 px text samples. Repeated targets are included. 9,443 text colors checked on solid backgrounds. 15,502 samples could not be assessed automatically. A further 24 grayscale views at 1152 × 720 CSS and 125% passed. At 720 height the lower construction choices still required scrolling for all their labels.

双端 39 组场景覆盖 51 个地面兵种，129 次权威事件，应显示的 256 次均已绘制。长时间丢帧后，访客端已过期的两次射击未补播。模拟 100 毫秒、8 Mbit/s 下显示状态年龄第 95 百分位为 142.7 毫秒。加入 3% 丢包后升至 911.4 毫秒，难以手动防御。网络恢复后双方状态一致。两种语言、五种宽度和四个缩放档共 400 个界面。浅色背景和半透明区域仍需人工检查。

### Follow-up checks · 复测

The final crowded-scene replay (body-p1-edge-checkpoint) found a problem in the test. Knockback moved a scripted cursor over a control. The guest fired 18 times. All 38 shots appeared on both seats. The corrected driver keeps the direction, bounds the cursor on the field, verifies the hit target and still uses exact ground marks. In body-p1-edge-repeat both sides fired 20 times. Across crowd, disarm, loss and reconnect there were 92/92 expected first paints with a maximum four ticks of frame age.

The first timing pass overlapped separate browser tests. The late fight with 123 jobs rose from 5.75 to 7.50 ms at p95. Alternating three more trials of both frozen builds gave −3.3% after warm-up for that load and +6.6% for 12 jobs. After the other tests ended, three full repeats at 8066e87 gave the following comparison with M0. Each row shows the median of three percentiles in milliseconds for a full 250 vs 250 worker step including the due pair of encodes. Different actions during the same opening can change the final population. Synthetic cases test pressure beyond legal play.

| Load | p50 | p95 | p99 | Worst | p95 vs M0 | Max bytes per seat |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Late, 12 jobs, warm | 2.56 | 6.49 | 8.02 | 18.30 | +9.1% | 33,752 |
| Late, 123 jobs, warm | 2.88 | 5.86 | 7.49 | 19.50 | +2.0% | 36,008 |
| 100 synthetic | 2.36 | 8.06 | 12.36 | 36.55 | +0.9% | 27,575 |
| 200 synthetic | 2.66 | 5.65 | 7.26 | 9.36 | −3.7% | 33,482 |
| 300 synthetic | 2.73 | 5.90 | 7.45 | 10.44 | +1.2% | 36,679 |
| Maximum synthetic | 3.40 | 7.40 | 9.93 | 26.92 | −2.8% | 41,404 |

拥挤场景首次复测时，击退导致测试脚本的鼠标落到了界面上，访客只射出 18 箭。修正指针后，双方各射 20 箭，丢包与重连在内的 92 次预期绘制均出现。排除后台负载后，123 项施工同时进行的第 95 百分位耗时比 M0 增加 2%。合成压力场景超出正常对局规模。

### Isolated rerun · 独立复测

Use the ce-p1-still, ce-p1-still-2 and ce-p1-still-3 logs. Percentiles are medians across three trials. Worst is the highest sample. Times in ms. For 400 and 1,000 the worker stress harness omits guest decode. Neither size is selectable.

| Match | M0 p95 | p50 | p95 | p99 | Worst | Δ p95 % | Peak B | Steps over 16.67 ms | kbit/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| worker/0 | 0.044 | 0.019 | 0.048 | 0.09 | 0.557 | 9.09 | 1101 | 0/0/0 | 202 |
| worker/40 | 1.042 | 0.33 | 1.051 | 1.302 | 4.138 | 0.86 | 15147 | 0/0/0 | 2814 |
| worker/100 | 1.627 | 0.487 | 1.688 | 2.118 | 3.328 | 3.75 | 22747 | 0/0/0 | 4028 |
| worker/250 | 3.718 | 1.04 | 3.418 | 4.86 | 13.302 | -8.07 | 31786 | 0/0/0 | 5370 |
| worker/400 | 5.053 | 2.544 | 5.784 | 7.422 | 14.797 | 14.47 | 27574 | 0/0/0 | 5244 |
| worker/1000 | 16.922 | 6.528 | 12.195 | 14.985 | 31.692 | -27.93 | 49677 | 11/10/9 | 8897 |
| defense/open | 3.46 | 1.566 | 3.594 | 5.297 | 20.213 | 3.87 | 11388 | 1/1/1 | — |
| defense/follow | 4.238 | 2.422 | 4.168 | 7.009 | 27.04 | -1.65 | 27571 | 1/1/1 | — |
| defense/charge | 4.857 | 2.432 | 4.863 | 6.936 | 14.729 | 0.12 | 27878 | 0/0/0 | — |
| defense/six | 4.322 | 2.353 | 4.348 | 7.742 | 18.559 | 0.6 | 28962 | 0/1/0 | — |

At 250, simulation alone was 0.788 / 3.000 / 4.267 / 12.415. Paired encode 0.337 / 0.595 / 0.733 / 1.285. Guest decode 0.334 / 0.618 / 0.693 / 1.430. Sampled worker heap peaked at 46.08 MiB. Transient outgoing buffers totaled 76.82 MiB over a 30 s trial. The experimental 1,000 per side exceeded the CPU and link targets in all three runs.

Pin and rAF show median / p95 / p99 / worst in ms. Worker receipt starts at input. Release ends at the next measured frame. All six client groups used two live Chrome processes and a local link.

| Client | M0 Pin | Pin | rAF | Worker / release p95 | Missed / attempts |
| --- | --- | --- | --- | --- | --- |
| 40/host | 20.4 / 36.3 / 39.5 / 42.2 | 21.9 / 37 / 39.1 / 42.2 | 6.9 / 7 / 7.1 / 20.9 | 0.5 / 36.2 | 0 / 72 |
| 40/guest | 26 / 41.5 / 46.1 / 49.4 | 29.3 / 41 / 42.6 / 48.4 | 6.9 / 7 / 7.1 / 20.9 | 8.2 / 40.4 | 0 / 72 |
| 100/host | 22.7 / 38.2 / 43.4 / 46.5 | 20.7 / 35.7 / 39.4 / 43.7 | 6.9 / 7 / 7.1 / 20.8 | 0.9 / 34.3 | 0 / 72 |
| 100/guest | 26.9 / 41 / 43.7 / 46.7 | 29.3 / 41.4 / 48.7 / 50.5 | 6.9 / 7 / 7.1 / 20.8 | 7.9 / 40.9 | 0 / 72 |
| 250/host | 22.5 / 40.8 / 42.7 / 48.5 | 22.9 / 36.5 / 42.4 / 46.1 | 6.9 / 7 / 7.1 / 8.3 | 0.8 / 35.9 | 0 / 72 |
| 250/guest | 26.7 / 47.9 / 49.4 / 54.4 | 29.9 / 45.8 / 48.5 / 49.1 | 6.9 / 7 / 7.1 / 8.3 | 8.4 / 45.3 | 0 / 72 |

250 对 250 时，含双端编码的第 95 百分位为 3.418 毫秒，访客端解码为 0.618 毫秒。三轮双浏览器复测全部 432 次定点指令均生效，250 人访客端输入至显示第 95 百分位为 45.8 毫秒。每方 1,000 人的压力实验仍超出限制，不开放此规模。
