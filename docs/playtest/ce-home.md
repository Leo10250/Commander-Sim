# Coming home · 回到家乡

Construction and settlement evidence, local development branch. [Combat observations](ce-combat.md) precede this stage. Chrome on one Windows PC, loopback rooms, scripted interactions. Read the play instructions below or jump to [the repair comparison](#one-pass--一次修复).

## See what changed · 看见变化

| The same home | The same era with different paths |
| --- | --- |
| ![A tent and a dirt track](ce-home-beginning.png) | ![Industrial city, factories and paved square](ce-home-modern.png) |
| ![Crystal hall and violet tiled roofs](ce-home-magic.png) | ![Red hide roofs of a horde camp](ce-home-horde.png) |

Open B anywhere. Start at **All sites** to find damaged assets. Select a place for construction, upkeep or a technology choice. Locate briefly gives you a view of the footprint. Return to the commander before fighting. You can also walk to a diamond and press F. Hold F to inspect the available choices. A technology selection has a short revision window. Confirm demolition separately. Empty slots, repairs, a replacement and an independent landmark are different decisions.

Tents give way to homes and stalls, cobbles spread along the roads and the skyline changes with the chosen path. The flags and working signs identify military structures. Neighbors and market stalls can never block an arrow or hold a flag. A breach stays open until a soldier completes the job. Look for the timber splice on a [repaired gate](ce-home-healedgate.png).

在战场任何地方按 B，都能通过全部据点查看受损建筑。选中据点后，可以查看地块、维护或选择科技。点定位查看现场，战斗前记得回到指挥官视角。也可以走到菱形标记旁按 F 操作，按住 F 查看其他方案。科技选择有短暂的修改时间，拆除则需要单独确认。普通地块、维修、改建和独立地标各有用途。

帐篷渐渐变成房屋和摊位，石板路连接各个街区。发展方向会改变屋顶和大本营的外形。军事建筑有旗帜和工作标志。居民与装饰不会挡箭，也不能占旗。要有士兵真正修好城门，缺口才会合上。修过的门柱上能看到木板补丁。

These four pictures and the gate detail use the game renderer with the HUD hidden and a staged history. Recreate with `node bench/settlements.mjs my-label both webgl` and a different label for `art canvas`. The M1a run compared 26 scenes per renderer, including both owners, six final paths, occupation, retreat, repair, a household preview and reduced motion. The household preview used a fixture before exploration connected it. The paired images below use actual play controls.

## One pass · 一次修复

The yard and an outpost barracks are destroyed and a village tower has lost 190 HP on each bank. Two armies of 100 soldiers, identical setup at the opening tick, no nearby monsters. Both commanders start within reach of their own yard and hold position. Assistance is off. Only the opening state is set by the fixture. All later interactions and construction use the running game. See `tests/maintenance.spec.ts`.

| First linked run | Last job finished | Simultaneous workers | Site changes |
| --- | ---: | ---: | ---: |
| English host, local F then two individual orders in B | 24.53 s | 3 | 0 |
| Chinese guest, one **Repair all** command in B | 40.03 s | 1 | 0 |

| Individual orders in progress · 分别下令 | One worker queued across the map · 全图一键修复 |
| --- | --- |
| ![Three separate repair orders](ce-home-manual-en.png) | ![A repair pass with individual safety clocks](ce-home-one-zh.png) |

This measures the trade between committing more soldiers and keeping them in the fight. Neither commander walked to any other site. A pass takes the oldest eligible job of the highest class, skips danger and returns to the delayed work. It waits at least 20 seconds from the destruction of a producer before sending a worker. Manual service can start after existing locks and 12 safe seconds. No immediate HP, output, wall or camp protection. A worker still has to get there. Camp HP cannot be repaired. The order limit affects batch jobs only.

两岸各有 100 名士兵。开局集结场和前哨兵营被毁，村庄箭塔损失 190 点生命。双方关闭自动协助。房主在集结场旁按 F，再远程下达两条命令，同时投入三人，24.53 秒完工。客人在 B 中点一次「一键修复」，分批借用一名士兵，40.03 秒完工。两人均未前往其他据点。

批量维修先处理优先级高且可以安全开工的项目。设施周围连续 12 秒安全才可维修，批量修复被毁的生产设施还要等停产至少 20 秒。士兵需要赶路和施工。出发时不会恢复生命、产出、营地保护或城墙碰撞。营地自身不能维修。

## Rendering cost · 绘制开销

The isolated civilian draw test puts the 250-slot army offscreen. It samples 360 frames after 60 warm frames at each count. The extra residents are synthetic. The normal game draws fewer. World paint p95 was 0.7, 0.7, 0.6 and 0.6 ms for 0, 100, 200 and 300 visible extra residents. Frame interval p95 stayed at 7.0 ms. Three draws, no warm uploads, identical decoded state. The five cached parcels including their shared atlas occupied about 4.23 MB in RGBA pixels. Across 36 alternating danger and clear redraws the WebGL texture count held at 163 and paint p95 was 3.8 ms.

First paint including renderer startup took 54.8 ms with settlements and 54.9 ms with the settlement layer disabled. Canvas took 24.0 ms in a separate process. These are individual cold samples. Later staged transitions took at most 8.9 ms in WebGL and 9.6 ms in Canvas. For end-to-end timing use the integrated combat and network measurements, where both armies are active.

隔离绘制测试将军队移出画面，每档预热 60 帧再测量 360 帧。额外放入 0、100、200、300 名装饰居民，世界绘制的第 95 百分位依次为 0.7、0.7、0.6、0.6 毫秒。解码后的对战状态完全一致。这项测试只反映居民层的开销，完整对战还要看军队、特效和传输。
