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

In the [worker probe](../../bench/possession.ts), seed 377, fixed 40, the caller dies in a prepared lane. Each ground role receives the same 360 ticks of J every 15 ticks or Auto, then a separate 30-tick movement run. Both seats. HP and contact include the actual patient or gate. In the intermediate presentation-only copy, all 306 cases kept the same timing, contact, HP, merit and travel while replacing 2,048 legacy lights with 2,048 releases. With role rules active the same inputs produced 1,184 releases including delayed impacts, zero generic light cues. All 204 firing cases changed the intended target. Do not compare repeat counts as equal damage.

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

The [Chrome probe](../../bench/body.mjs) uses two processes and the real input and networking paths. The natural case starts unmodified. In rare cases the fixture sets the lanes, neutral danger and wounded commanders at tick zero only. A closer scout cannot receive control. The crowd test starts with 250 on each side, a real melee and 24 long, harmless traces to fill the ordinary effect pools. Each seat fires 20 bow shots. One is muted with reduced motion. The field pictures are captured in the render call, without HTML. The close miss near the top has a secondary symbol by the shooter. The distant block has a brick mark.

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

Every run reached a result and a fresh rematch. These are individual games, with no victory-rate claim. A ready engine can still land a shot after return and healers can save an ally, but the inherited HP and reload, repeated casualties and loss of commander skills make sacrificing the commander costly. No human preference test. A side stripped of troops can spend too much time waiting for a final siege. Use this as a comparison when testing staging and growth.

三场实战均进入结算并重赛。接管后仍可治疗或炮击，生命与装填限制保留，阵亡仍有代价。此样本无法推断玩家是否愿意故意阵亡。兵力耗尽后攻城可能拖长，留作后续增援与扩军对照。

## Repeat · 复测

Use new labels. Keep the checked-out branch and the local loopback signal server. Set PLAY_CHANNEL to chrome if using installed Chrome. The browser harness starts its own server. Results are written under the ignored .local/ce directory. In PowerShell 7 with Node 22, run

```powershell
node --import tsx bench/possession.ts > .local/ce/roles-repeat.jsonl
node bench/possession-report.mjs .local/ce/roles-repeat.jsonl
node bench/body.mjs repeat all
node bench/body-report.mjs repeat
node bench/viewport.mjs repeat --inputs --menus --strict
```

The [draw comparison](../../bench/body-report.mjs) compares stable identity, outcome, verb, amount, origin, end, direction and draw age against the worker trace. A missing release on a deliberately disconnected or starved guest must be handled by the stated recovery rule. Inspect printed output and check screenshots, including the edges. Keep the shuffled key outside the blind set. For first use set P1_ACTION to the action selected by the reader and run trial-a through trial-c individually.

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
