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

## Staying in the fight · 专心作战

In M1b a safe repair pass runs by default. **B → All sites** lists the damaged, blocked, queued and eligible next tiers. Use **Queue first** to restore a skipped job or change priority. Pause keeps the list. Turning assistance off lets the current assignment finish. An optional, round-only switch lets the crew upgrade healthy defensive posts. Confirm it once, knowing a soldier will be away from combat. A raid can still interrupt the upgrade. Technology, demolition, landmarks, family choices and replacing a plot remain yours.

M1b 默认在安全时自动修复。按 **B → 全部据点** 查看损坏、受阻、排队和可升级的建筑。选择「优先排队」可改顺序或恢复已跳过的工作。暂停会保留队列。关闭自动功能时，已经开工的项目仍会继续。本局可单独确认自动升级完好的防御据点。士兵施工时无法作战，敌袭也能打断升级。科技路线、拆除、地标、文明分支和改建都由你决定。

| Safety clocks at home · 修复倒计时 | Opting in for this round · 本局选择 |
| --- | --- |
| ![Yard and occupied plots at 1152 pixels](ce-home-plots-en.png) | ![Chinese consent card for improvements](ce-home-consent-zh.png) |
| ![Reviewing a remote replacement and its cost](ce-home-replace-en.png) | ![Fighting at home with the office closed](ce-home-fight-zh.png) |

In the same three-job setup as M1a, both a manual sweep and an untouched default queue completed at tick 2,402. The first run with three individual assignments in this build finished at tick 1,466. In separate defensive tests on each bank the player fought without opening B. A safe home post finished at 24.40 and 23.23 s respectively. An exposed tower still had 680 HP. The attacking commander still had 324 or 278 HP. The player then confirmed a separate remote replacement at 24.83 and 23.67 s. The new ranges finished at 36.83 and 35.73 s.

按一次修复和完全不打开菜单，两端的三个项目都在第 2,402 帧完工。两次守家时，安全的建筑先恢复。正在受袭的箭塔仍只有 680 点生命。玩家另行确认异地改建后，两座靶场分别于 36.83 和 35.73 秒完工。

### Whole matches · 完整对局

Production Chrome, regular controls after picking the seed, no staged buildings or damage. Both room matches used two clients. Each row includes a successful rematch. Panel time samples the office, choice, overview and squad controls every ~100 ms. These short automated visits are useful for checking required interruptions. People will spend longer reading.

| Seats, seed and opening | End | Losses Blue / Red | Panel seconds Blue / Red | Outcome |
| --- | ---: | ---: | ---: | --- |
| 40, 127, English practice | 554.07 s | 65 / 43 | 0.63 / AI | Red took the village at 243.6 s. Blue repaired its home yard at 261.67 s and bastion at 272.30 s. Red retained 2,990 camp HP. |
| 100, 127, EN/中文, village | 339.73 s | 153 / 120 | 0.52 / 0.31 | Red repaired four structures between 267.57 and 288.83 s, took Ashwick at 312.2 s and destroyed Blue camp. |
| 100, 377, 中文/EN, ferry | 310.73 s | 155 / 136 | 1.35 / 0.73 | Blue held the ferry at 21 s, sacked the yard at 51.3 s and returned at 65 s. Red restored it at 82.83 s and won with 2,141 camp HP. |

三场正式构建的本机浏览器对局均由红方摧毁蓝方营地并成功重赛。练习中，蓝方失去村庄，后来修好的是家里的集结场。渡口一局，蓝方在 51.3 秒破坏红方集结场，红方在 82.83 秒恢复。表中菜单停留时间来自脚本，不能推断真人阅读速度。

### Opting in has consequences · 自动升级的代价和收益

Each tactical script uses equal loadouts and a fixed route. One policy develops and defends the village. The other pushes at IV and withdraws once after serious losses. Both use local interactions and choose technology. Repeat with `PACE_WORKS=manual`, `auto` and `improve`, using `node --import tsx bench/pace.ts 40 127,377 defend-counter equal`, its reversed order, 100/127 defend-counter and 250/127 counter-defend. The manual policy switches both assists off. A local interaction can still request work in any mode.

| Assisted work, six games per setting | Median match | At time | Median worker seconds / side | Completed repairs / tiers across both seats | Interrupted assignments |
| --- | ---: | ---: | ---: | ---: | ---: |
| None | 482.9 | 0 | 0 | 0 / 0 | 0 |
| Repairs | 557.7 | 1 | 110.1 | 141 / 0 | 38 |
| Repairs and safe posts | 515.7 | 0 | 128.6 | 131 / 48 | 72 |

The queue never fielded two workers simultaneously. Counts come from observing assigned crews at 30 Hz. A job disrupted on the completion sample can count as an interruption. The 250/127 repair case reached 1,200 seconds with 454 and 451 losses and nine and eight later exchanges. Keep this as a pacing risk, especially in development-heavy games.

In 32 further 40-a-side games the crew with permission to improve posts won **25**. Swap both play order and `PACE_WORKS=auto/improve` vs `improve/auto` on 127, 377, 1, 17, 63, 101, 811 and 2027. Wins split 11/16 on Blue, 14/16 on Red and 11/16 pushing vs 14/16 defending. Median time upgrading was 73 s per opted-in seat. Median time with camp exposed was 7.1 s with upgrades vs 97.5 s without. This compares permission with scripts that seldom visit their bastions. It does not measure the advantage against a player ordering the same upgrades manually. Keep the decision visible every round. No evidence here that upgrades crowd out defense. No new price or change to tower power based on two scripts.

每种设置各测六场。默认修复的一场 250 人对局打满 20 分钟。另以八个种子，双方互换战术和升级权限共 32 场。允许自动升级的一方赢了 25 场，每方用于升级的时间中位数为 73 秒。两种脚本很少回到防御据点，不能由此推算相对手动升级的优势。保留每局主动选择，持续观察强度。

### Rejoin · 重新加入

With 250 per side, Chinese host and English guest, 3,049 publications had no shared-state mismatch or HUD skew. Age p95 in ms was 33.3 direct, 92.4 at 50/8, 145.1 at 100/8, 149.3 at 100/4, 257.9 at 200/2 and 418.3 / 889.7 with injected 1% / 3% loss. These are local impairments, in ms RTT / Mbit/s. Loss is visibly late. Peak observed queue 44,893 B. The live reload took 1,111 ms, final-state reload 841 ms. Both seats retained the same result.

同机双浏览器各 250 人，中文房主、英文客人。3,049 次发布未发现共享状态或界面帧错位。100 毫秒往返、8 Mbit/s 下，显示状态年龄的第 95 百分位为 145.1 毫秒。丢包会明显变慢。对战中和结算时重连分别耗时 1,111 和 841 毫秒。

## Integrated cost · 综合开销

Three repeats per case on the same Windows system as [M0a](ce-combat.md). Medians of the three reported percentiles in ms, worst individual sample, overrun counts for each repetition. Includes both seat encodes when due. Normal fixed sizes, defense formations and two out-of-lobby scale probes. For 250, simulation p95 was 3.181 ms, paired encode 0.630 ms and guest decode 0.636 ms. The peak 32,088 B frame and mean 5,434 kbit/s refer to that 250 fixture.

| Match | M0a p95 | p50 | p95 | p99 | Worst | Δ p95 % | Peak B | Steps over 16.67 ms | kbit/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| worker/0 | 0.048 | 0.019 | 0.049 | 0.092 | 0.399 | 2.08 | 1101 | 0/0/0 | 202 |
| worker/40 | 1.051 | 0.362 | 1.146 | 1.4 | 3.539 | 9.04 | 15392 | 0/0/0 | 2881 |
| worker/100 | 1.688 | 0.543 | 1.835 | 2.178 | 4.354 | 8.71 | 22967 | 0/0/0 | 4092 |
| worker/250 | 3.418 | 1.13 | 3.59 | 5.117 | 10.613 | 5.03 | 32088 | 0/0/0 | 5434 |
| worker/400 | 5.784 | 2.617 | 6.955 | 9.159 | 18.519 | 20.25 | 27808 | 0/0/1 | 5297 |
| worker/1000 | 12.195 | 6.775 | 16.42 | 19.8 | 47.629 | 34.65 | 49966 | 82/87/63 | 8954 |
| defense/open | 3.594 | 1.942 | 4.113 | 6.102 | 22.559 | 14.44 | 11564 | 1/1/1 | — |
| defense/follow | 4.168 | 2.858 | 4.888 | 7.555 | 29.071 | 17.27 | 17235 | 1/1/1 | — |
| defense/charge | 4.863 | 2.799 | 5.464 | 7.768 | 15.917 | 12.36 | 17404 | 0/0/0 | — |
| defense/six | 4.348 | 2.921 | 5.043 | 8.002 | 16.85 | 15.98 | 18462 | 0/1/0 | — |

### Late battles · 后期战场

Reran the previous source and M1b against the same revised `bench/pressure.ts` fixture. The first two layouts are possible combinations, at 250 base with both armies at 300 including training, six detachments, 10 sites, 94 wall segments, and 12 or 123 jobs. Assistance is off in this comparison to isolate the system's behavior from queue choices. The remaining rows add synthetic creature and structure pressure. Expect distinct outcomes as workers, survivors and orders change.

| Dense opening | p50 | p95 | p99 | Worst | Δ p95 % | Encode pair p95 | Decode p95 | Peak B | Overruns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| legal/first | 3.216 | 9.718 | 12.977 | 43.658 | 7.1 | 1.536 | 0.867 | 34364 | 4/4/4 |
| legal/warm | 2.824 | 7.04 | 8.21 | 15.789 | 9.2 | 1.107 | 0.693 | 34364 | 0/0/0 |
| jobs/first | 3.227 | 9.553 | 13.096 | 47.382 | 4.3 | 1.505 | 0.859 | 35181 | 2/3/3 |
| jobs/warm | 3.065 | 5.894 | 7.794 | 20.73 | -1.4 | 1.138 | 0.713 | 35181 | 1/1/1 |
| 100/first | 2.438 | 8.51 | 11.834 | 43.124 | 5 | 1.299 | 0.836 | 28246 | 2/1/2 |
| 200/first | 3.104 | 7.439 | 8.495 | 17.517 | 23.4 | 1.152 | 0.72 | 34089 | 0/0/1 |
| 300/first | 3.024 | 6.212 | 7.689 | 11.101 | 4.4 | 1.193 | 0.684 | 37365 | 0/0/0 |
| max/first | 3.43 | 7.521 | 10.753 | 27.273 | -11 | 1.314 | 0.838 | 40330 | 1/1/1 |

For 200 creatures the initial +23.4% p95 compares 2,531 vs 2,576 actions and five vs six remaining detachments. Repeated in alternating order with the same 100-creature warm-up. The median p95 was then 6.154 vs 7.144 ms (+16.1%) with no overruns in any of those six runs. Isolated cold steps can exceed the budget even though all M1b pressure p95 and p99 medians passed. Test additional warm-up in the integrated build.

At unsupported 400 and 1,000 the larger relative increases warrant investigation. Reran those cases with `BENCH_PHASES=1` and `BENCH_SIZE` in `bench/match.ts --stress` to attribute work. The observer changes timings. At 1,000, 900 measured army updates made 2.53 million spatial queries with 92.62 million candidate visits. Maneuver took 9,354 ms cumulative vs 9,285 ms on the comparison build. Site safety accounted for 80 of 170 ms in construction. At 400 those numbers were 4,156 vs 4,124 ms, 64 of 116 ms. These samples do not attribute the tail difference to a specific cause. Keep 250 as the largest base. Do not offer the CPU probes as modes.

### Chrome · 浏览器

Four numbers are p50 / p95 / p99 / worst in ms. Pin measures key input to the next frame showing the changed state. Worker measures input arrival. Release starts the same frame measurement from keyup. No Pin misses out of 432 attempts. No frame interval over 50 ms in these runs.

| Client | M0a Pin | Pin | rAF | Worker / release p95 | Missed / attempts |
| --- | --- | --- | --- | --- | --- |
| 40/host | 21.9 / 37 / 39.1 / 42.2 | 19.4 / 36.2 / 37.4 / 43.4 | 6.9 / 7 / 7.1 / 13.9 | 0.4 / 35.6 | 0 / 72 |
| 40/guest | 29.3 / 41 / 42.6 / 48.4 | 26.4 / 42.2 / 42.3 / 43.8 | 6.9 / 7 / 7.1 / 14 | 7.1 / 41.3 | 0 / 72 |
| 100/host | 20.7 / 35.7 / 39.4 / 43.7 | 27 / 37.2 / 41.2 / 42.3 | 6.9 / 7 / 7.1 / 20.9 | 0.8 / 36.2 | 0 / 72 |
| 100/guest | 29.3 / 41.4 / 48.7 / 50.5 | 29.8 / 42.1 / 44.2 / 49.4 | 6.9 / 7 / 7.1 / 20.7 | 7.9 / 41.6 | 0 / 72 |
| 250/host | 22.9 / 36.5 / 42.4 / 46.1 | 20 / 37.6 / 41.1 / 42.4 | 6.9 / 7 / 7.1 / 7.6 | 1 / 37.1 | 0 / 72 |
| 250/guest | 29.9 / 45.8 / 48.5 / 49.1 | 28 / 46 / 48.2 / 50.7 | 6.9 / 7 / 7.1 / 13.9 | 8.1 / 45.5 | 0 / 72 |

同一台 Windows 电脑，每档测三遍。250 人常规对局含双方编码的每步第 95 百分位为 3.59 毫秒，客人流量均值 5.434 Mbit/s。集结 300 人和大量城墙、工地、怪物的后期测试中，第 95 和第 99 百分位通过，首次运行偶有较慢单帧。200 个生物一档交替复测后开销比前一版高约 16%。400 和 1,000 仅测处理器极限，不能在大厅选择。
