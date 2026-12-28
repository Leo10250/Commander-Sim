# Civilization & Expansion · Control runs / 对照实测

[Implementation log / 实施记录](../CIVILIZATION-IMPLEMENTATION.md) · [Method / 测试方法](../CIVILIZATION-TESTS.md) · [Timing targets / 性能指标](../CIVILIZATION-TECH.md)

The frozen control uses the production code at `ce-plan-v2`, identical in gameplay to `main` at 19b96e7. Control and foundation builds use the same local PC. Windows 11 Pro 10.0.26300, Ryzen 7 7800X3D, RTX 4070 SUPER, Node 22.23.3, Chrome 159.0.8154.113. Paired runs use distinct headless Chrome processes with local signaling and WebRTC. All times are observations in this setup. Artificial constraints operate on WebRTC. Browser timing ends at a rendered frame callback, before the physical display. No second machine, human play, real trackpad, M1 Max or external network was tested here.

对照版本沿用 `ce-plan-v2` 的原版玩法，与 19b96e7 相同。双端测试在同一台 Windows 电脑上启动两个独立的 Chrome 进程，通过本地信令与 WebRTC 连接。网络受限场景对实际数据通道施加限制。显示延迟截至浏览器帧回调。以下数据不能代表真人体验、实体触控板、M1 Max 或跨网实测。

## Combat / 战斗

The paired fixture starts wounded commanders in a neutral danger zone. Upon their defeat they take the nearest living ground troops. The scouts are closer but airborne. The real inputs that follow do not write game state.

| [Original artillery / 原版火炮](ce-control-siege-en.png) | [Original catapult / 原版投石车](ce-control-siege-zh.png) |
| --- | --- |
| ![At close zoom the artillery and catapult both swing swords](ce-control-siege-en.png) | ![远景下，两台攻城器械同时挥出剑弧并立即造成伤害](ce-control-siege-zh.png) |

The engines deal 27 and 24 damage on release and can act like swords. The same two bodies under AI control launch delayed 1.37 s shells. In a separate 250-per-side crowd with 24 ambient traces, 20 bow clicks per player produced 40 light arcs and **zero** attributable arrow traces. In the unmodified 100 vs 100 opening a real knockout at tick 736 transferred Blue to a 42 HP Hunter. Return occurred at tick 2536. [All roles, conditions and exact commands](../../../bench/body-notes.md).

原版对照中，统帅在危险区阵亡后接管最近的地面兵，略过更近的飞行单位。两台攻城器械挥出剑弧，立刻造成 27、24 点伤害。交还电脑后发射需 1.37 秒落地的炮弹。另一次双方各 250 人的拥挤测试中，40 次弓箭普攻产生 40 道剑弧，未能辨认任何一支玩家发射的箭。自然开局中蓝方在第 736 步接管 42 点生命的猎人，第 2536 步返回。

## Actual play and pacing / 实战与节奏

Use `node bench/play.mjs LABEL 100 127 normal field` and `node bench/play.mjs LABEL 100 377 swap flank` with unique labels. A fixed seed determines the map and encounter choices. Real keyboard, pointer, screen capture and simulation scheduling make the timing of individual inputs variable. Opposite outcomes across runs do not by themselves indicate a balance change.

| 100 per side / 每方 100 人 | Control, protocol 17 / 原版 | Foundations, protocol 18 / 基础改动 |
| --- | --- | --- |
| 127, EN host / 英文主机，正面会战 | Red 317.85 s | Blue 352.97 s |
| 377, 中文主机，渡口奇袭 | Red 308.60 s | Red 288.73 s |

All four finished by destroying the opposing camp, then rematched. The ferry party of 12 disrupted the yard but Blue failed to hold its own line. In the 127 foundation run, both camps were still standing past five minutes. In the last attack Blue lost 459 camp HP and Red lost its camp. The observed B/F/squad panel time was about 0.5–1.3 s per player in these scripted routines. Player deliberation time was not measured.

四局均摧毁敌方主营后顺利再战。渡口的 12 人奇袭干扰了对方集结场，但蓝方未守住本方战线。127 的基础版实战中，五分钟后双方主营仍在，最终蓝方主营剩余 2541 点。脚本操作的面板开启时间不能当作真人决策时间。

In the headless seat comparison at seed 127, the unchanged advanced-exchange observer counts at least five seconds of contested activity and a ten-second quiet gap before a separate fight. Eight active matches per size give these correlated side observations.

| Size / 规模 | Sides with ≥2 fights / 至少两战 | Games with both sides / 双方达标 | Median duration / 时长中位数 | Personal IV before halfway / 半场前达个人四级 |
| --- | --- | --- | --- | --- |
| 40 | 12/16 | 5/8 | 394.55 s | 11/16 |
| 100 | 12/16 | 5/8 | 413.40 s | 14/16 |
| 250 | 11/16 | 5/8 | 458.80 s | 14/16 |

A distinct passive charge control over 32 maps at 100 produced 19 Blue wins, 13 Red wins and 14 timeouts. It had 21/64 sides with repeated advanced encounters, a median of just two troops in the field among 58 sides reaching civilization IV at that moment, and a median duration of 1084.85 s. These passive timeouts do not establish persistent siege pressure or demand for a longer timer. Keep this sample separate from the active-play gates.

上述主动策略均采用种子 127，双方结果相关，不能据此证明平衡。另测 32 张地图的被动冲锋对照，蓝方 19 胜，红方 13 胜，14 场超时。仅 21/64 方至少有两次高级兵会战，58 方达到文明四级时的在场兵力中位数只有 2，时长中位数 1084.85 秒。被动冲锋超时不足以支持加长单局时间。

## Transport under pressure / 受限网络

[Probe and limitations / 探测方法](../../../bench/link-notes.md). Two 1280 × 800 clients, 250 each, seed 127. Per row report the age in ms of the latest game state on guest display callbacks from worker publication. RTT includes data-channel delays. Traffic is the guest application stream in Mbit/s. Short windows can receive frames from an adjacent phase. Source labels under `.local/ce/` are `link-before` and `link-m0-final`.

| Requested RTT ms / Mbit/s | v17 p95 | v18 p50 / p95 / p99 / max | v18 RTT p50 | Mbit/s | Skips / generated | Peak queue B |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Loopback / 本机 | 32.7 | 17.6 / 32.2 / 38.9 / 44.1 | 0.4 | 3.01 | 0/234 | 0 |
| 50 / 8 | 91.6 | 69.7 / 91.6 / 99.8 / 114.3 | 65.4 | 3.09 | 0/232 | 12905 |
| 100 / 8 | 115.8 | 100.6 / 136.8 / 151.4 / 174.9 | 118.8 | 2.54 | 42/229 | 25864 |
| 100 / 4 | 125.4 | 113 / 148 / 160.9 / 183.2 | 127.2 | 2.44 | 49/232 | 25816 |
| 200 / 2 | 2641.6 | 204.7 / 255.5 / 274.9 / 293.4 | 237.4 | 1.40 | 125/229 | 13031 |
| 100 / 8 + 1% loss | 650.1 | 200.3 / 446.7 / 574.1 / 629.5 | 180.7 | 1.28 | 135/229 | 39378 |
| 100 / 8 + 3% loss | 1018.4 | 534.8 / 882.6 / 954.4 / 993.8 | 321.5 | 0.54 | 191/230 | 44927 |
| Omit one in five / 每五帧漏一帧 | 59.9 | 22.4 / 60 / 67.1 / 73.9 | 0.5 | 2.85 | 0/232 + 47 omitted | 0 |

Version 18 uses a window of four unacknowledged full snapshots. This costs some freshness at 100 ms / 8 Mbit/s but avoids seconds of backlog at 200 / 2. Repeated loss still degrades a single reliable stream. No shared-state mismatch in 3018 control or 3039 foundation pairs. A separate full-loss pulse recovered in 239 ms in the latter. Active and result reloads took 960 and 799 ms. Full game-state recovery needs the original host.

表中延迟为主机工作线程发出状态到客端显示该状态的年龄，单位毫秒。协议 18 限制最多四个未确认全量快照。在目标网络下画面稍旧，但在 200 毫秒、2 Mbit/s 下避免了数秒的积压。持续丢包仍会明显影响操作。原版 3018 对及基础版 3039 对共享状态比对均无偏差。基础版断流后 239 毫秒恢复，实战与结算页重载分别为 960 和 799 毫秒。主机离开后无法从客端还原该局。

## Worker under siege / 高负载攻城

[Fixture / 方法](../../../bench/pressure-notes.md). Three independent processes per row group, same seed, from an installed city and a real paid wave. Labels `cebefore` and `cem0`. Columns give the median run p50, p95, p99 and maximum of all runs (ms) over **all** 60 Hz steps, including seat-pair encode on the 30 Hz publications. Overruns count steps >16.67 ms in three runs of 720 steps each. Extreme synthetic rows are guards against regression. They cannot establish attainable match populations.

| Opening / 起始布置 | Control / 原版 | M0 | Overruns / 超时步数 | M0 peak B |
| --- | --- | --- | --- | ---: |
| 12 repairs / 12 个维修点 | 8.49 / 26.81 / 32.01 / 91.53 | 2.76 / 9.18 / 13.17 / 41.58 | 494 → 11 | 33629 |
| Same, warm / 重复 | 8.50 / 18.34 / 23.98 / 43.40 | 2.60 / 5.95 / 7.81 / 14.87 | 292 → 0 | 33629 |
| 123 repairs / 123 个维修点 | 10.00 / 55.65 / 75.84 / 107.85 | 3.04 / 8.93 / 12.74 / 45.49 | 872 → 12 | 35967 |
| Same, warm / 重复 | 10.02 / 52.07 / 64.26 / 84.40 | 2.97 / 5.75 / 7.09 / 18.37 | 816 → 3 | 35967 |
| 100 creatures / 100 只生物 | 7.14 / 24.52 / 28.38 / 89.30 | 2.29 / 7.98 / 12.52 / 36.13 | 376 → 5 | 27501 |
| 200 creatures / 200 只生物 | 8.13 / 18.57 / 23.83 / 43.91 | 2.58 / 5.87 / 7.30 / 10.48 | 291 → 0 | 33475 |
| 300 creatures / 300 只生物 | 8.34 / 25.74 / 30.34 / 61.29 | 2.70 / 5.83 / 7.42 / 10.38 | 418 → 0 | 36665 |
| 300 + 160 plots / 300 只及 160 条建筑记录 | 9.74 / 44.65 / 64.55 / 94.82 | 3.38 / 7.61 / 9.89 / 28.43 | 685 → 3 | 41330 |

The second first-use 12-repair run had a p99 of **14.092 ms**, above 14. The other two were 13.165 and 12.547. The deliberately simultaneous siege starts above 7.7 Mbit/s of nominal application data and the synthetic maximum reaches 9.61. This is a peak-density check, separate from the normal 250 average or actual congestion-controlled transfer. In the 123-repair warm test, M0 paired encode and guest decode p95 were 1.15 ms and 0.59 ms. All six settings matched start, ending and number of soldier actions. The traces for the two authored legal settings also matched.

每行比较三个进程的中位数、p95、p99 和三次实测的最大值，单位毫秒。统计含双端编码的所有步。第二次首次接触 12 个维修点时 p99 达 14.092 毫秒，超出 14 的目标。123 个维修点重复测试中，双端编码与客端解码 p95 分别为 1.15 与 0.59 毫秒。同步攻城场景的理论应用流量超过 7.7 Mbit/s，合成极限达到 9.61 Mbit/s。普通 250 人对局平均值及实际网络拥塞控制另测。合成压力数据仅供回归检验。

## Ordinary games and walls / 常规对战与城防

Three matched runs each via `npm run bench -- --stress`, `node --import tsx bench/fortifications.ts`, `node bench/ce-performance.mjs ce-before ce-m0`. Summary as above. The first six rows measure all steps. The last four sample the heavier **publication steps** at 250 only. Columns at right give M0 paired encode p95 ms, single-seat decode p95 ms, guest application kbit/s, peak B. A dash means this probe does not supply that counter. The first fixture includes a duel (0), fixed supported size, or isolated unsupported stress. Neither 400 nor 1,000 is a legal room.

| Test / 测试 | Control ms / 原版 | M0 ms | Overruns / 超时步数 | Encode / decode / kbit/s / B |
| --- | --- | --- | --- | --- |
| worker/0 | 0.016 / 0.036 / 0.057 / 0.562 | 0.016 / 0.044 / 0.078 / 1.91 | 0 → 0 | 0.038 / 0.021 / 199 / 1087 |
| worker/40 | 0.382 / 1.31 / 1.61 / 3.77 | 0.293 / 1.04 / 1.30 / 4.24 | 0 → 0 | 0.332 / 0.243 / 2800 / 14983 |
| worker/100 | 0.596 / 2.39 / 3.25 / 4.87 | 0.401 / 1.63 / 2.07 / 3.79 | 0 → 0 | 0.383 / 0.332 / 4024 / 22954 |
| worker/250 | 1.52 / 6.86 / 9.62 / 14.06 | 0.875 / 3.72 / 4.95 / 10.59 | 0 → 0 | 0.655 / 0.611 / 5325 / 31661 |
| worker/400 | 4.77 / 8.77 / 11.24 / 18.77 | 2.48 / 5.05 / 6.67 / 18.94 | 3 → 1 | 0.527 / – / 5605 / 35309 |
| worker/1000 | 12.90 / 34.55 / 43.60 / 69.46 | 6.53 / 16.92 / 22.63 / 32.22 | 1936 → 274 | 0.772 / – / 8954 / 49667 |
| defense/open | 2.82 / 6.02 / 7.58 / 32.18 | 1.57 / 3.46 / 5.66 / 24.82 | 3 → 3 | – / – / – / 11374 |
| defense/follow | 7.37 / 11.83 / 17.00 / 41.42 | 2.44 / 4.24 / 7.51 / 26.83 | 12 → 3 | – / – / – / 27557 |
| defense/charge | 6.28 / 10.04 / 11.66 / 29.92 | 2.66 / 4.86 / 7.24 / 17.28 | 3 → 1 | – / – / – / 27864 |
| defense/six | 6.47 / 10.50 / 12.55 / 27.19 | 2.45 / 4.32 / 7.65 / 17.55 | 6 → 3 | – / – / – / 28948 |

The 250 worker p95 across individual runs was 6.796, 6.864, 7.670 ms in the control and 4.028, 3.718, 3.569 ms in M0. The two seat buffers allocated over that minute totaled 75.92 → 76.17 MiB. Median of sampled heap p95s was 41.05 → 42.71 MiB. Live samples include data awaiting GC. For a duel, total p95 increased 22.2% (+0.008 ms). Paired encode p95 increased by 0.009 ms, step alone by 0.001 ms. Protocol 17 copied one identical buffer, now private input acknowledgments can differ every frame. Retain per-seat serialization and validate matching outputs against the single-seat encoder. 1,000 still misses the supported limits before rendering.

前三次对照与三次 M0 均使用相同负载，前六行计入所有步，后四行仅计较重的双端状态发送步。最右列依次为双端编码 p95 毫秒、单端解码 p95 毫秒、客端应用层千比特每秒及峰值字节数。400 与 1,000 仅作压力探索，不提供联机选项。250 人场景的一分钟双端缓冲区总分配量从 75.92 增至 76.17 MiB。单挑 p95 增加 0.008 毫秒，主要来自两端各自的输入回执编码。保留回执以免误发或重复执行。

## Local two-player responsiveness / 双端响应

Three clean runs via `node bench/browser-bench.mjs LABEL 40 100 250` per build. English host, 简体中文 guest. Measured clicks of Pin using the 4 key as both players advance and fight. The first two columns give time from key-down to the first frame callback following the changed HUD. Four numbers are the median p50, p95, p99 and worst maximum in ms across three sessions. The pair gives M0 p95 for key-down to worker receipt, then key-up to the frame after the HUD change. These timings are separate. Exclude long-running and gameplay sessions from this comparison.

| Size / Seat | Control ms | M0 ms | M0 rAF ms | Worker / release ms | Missed / trials |
| --- | --- | --- | --- | --- | --- |
| 40/host | 16.8 / 37.5 / 42.6 / 45.6 | 20.4 / 36.3 / 39.5 / 42.2 | 6.9 / 7 / 7.1 / 7.2 | 0.7 / 35.6 | 0 / 72 |
| 40/guest | 26.6 / 42.2 / 42.9 / 49.5 | 26 / 41.5 / 46.1 / 49.4 | 6.9 / 7 / 7.1 / 7.2 | 7.5 / 40.6 | 0 / 72 |
| 100/host | 23.8 / 41.4 / 41.8 / 43.8 | 22.7 / 38.2 / 43.4 / 46.5 | 6.9 / 7 / 7.1 / 7.2 | 0.4 / 37.5 | 0 / 72 |
| 100/guest | 29.7 / 44.3 / 46.1 / 48.9 | 26.9 / 41 / 43.7 / 46.7 | 6.9 / 7 / 7.1 / 7.2 | 7.6 / 40.5 | 0 / 72 |
| 250/host | 24.8 / 42.5 / 45.3 / 47 | 22.5 / 40.8 / 42.7 / 48.5 | 6.9 / 7 / 7.1 / 14 | 0.6 / 40.4 | 0 / 72 |
| 250/guest | 31.7 / 43.4 / 50.2 / 50.8 | 26.7 / 47.9 / 49.4 / 54.4 | 6.9 / 7 / 7.1 / 7.2 | 8 / 47.4 | 0 / 72 |

两方同时向桥头推进并战斗，用 4 键切换留守。前两列为按下到界面变化后下一个帧回调的延迟，单位毫秒。每行依次给出三次测试中位的 p50、p95、p99 与最差最大值。倒数第二列分别为按下到工作线程收到指令、松开到界面更新后帧回调的 p95。两端共 432 次切换无遗漏，所有测量均在本机完成。

## Last stand in Practice / 练习战最后的防守

Fixed 40, seed 127, Blue bow, English, keyboard, first-game hints. One scripted local Chrome session. Blue got Ashwick at 9 s, finished its barracks at 16 s and reached eras II/III/IV at 60/112/164. The practice opponent got there at 43/87/143. Blue earned ranks II and III at 162 and 193. Red earned II/III/IV at 3/36/55. Red had a titan in play at 143. Blue deployed a tank at 164. The barracks went offline at 202 during Blood Moon, the camp took damage at 206 and fell at 233. Blue lost 35 soldiers to Red's 23. The six rescue credits on the result screen include infection saves. They cannot serve as proof of six civilian groups rescued.

[First transfer at 209 s](ce-control-possession-en.png) · 14/68 HP armored infantry, then another armored soldier, shield, rifle, three gunners and armored infantry in the next eight seconds. Tiny text and generic sword imagery are particularly costly during that sequence. A rematch started successfully. These are sampled frames, with no claim about a human's reaction time or preference.

In a separate [stationary target comparison](../../../bench/body-notes.md), 51 kinds × 2 seats × J, Auto and movement gave **306 identical cases** between control and M0. Each role moved 86.1 units in 30 steering ticks. No allied HP was restored by any of the five healer types, with manual or Auto controls.

固定每方 40 人，种子 127，英文本机练习，蓝方持弓。9 秒占领灰木村，16 秒建成兵营。蓝方在 60、112、164 秒进入后三个时代，红方为 43、87、143 秒。红方第 55 秒统帅已满级。血月期间，蓝方兵营在第 202 秒停产，209 秒统帅阵亡，接管一名只剩 14 点生命的重装步兵。八秒内先后接管八名士兵，第 233 秒失守。结算显示的六次营救包括解除感染。另测 51 种地面兵，两方各三种操作，基线和 M0 的 306 组记录完全一致，五类治疗兵均无法给友军回血。均为自动化实测，未做人类玩家评测。

## One-hour rematch check · 连续重赛

Each build played three 20-minute, seed 127 matches in the same pair of local Chrome processes. Each army started and finished with 250. Both clients reached tick 72,000 in every round and agreed on three draws. Idle control, concurrent local work, no claim about active battles or other devices. Use `SOAK_SECONDS=3600` and `node bench/link.mjs label 250 --soak` with a fresh label per build.

| After each round, decimal MB after GC | Host | Guest | Listeners, host / guest | Live textures |
| --- | --- | --- | --- | --- |
| Control, v17 | 8.397 → 8.545 → 8.535 | 8.248 → 8.393 → 8.368 | 118 / 116 | 57 / 56 |
| M0, v18 | 8.409 → 8.538 → 8.614 | 8.287 → 8.418 → 8.486 | 118 / 116 | 57 / 56 |

Each retained one document per page. M0 ended about 0.20 MB above its first-round heap. No guest frame above 50 ms. Over 216,000 ticks each, mean worker advance was 1.954 vs 1.049 ms. Typical minute p95 was 4.5 vs 2.4 ms. The 71 vs 16 steps over 16 ms include isolated peaks of 48.9 vs 50.0 ms. Use the short isolated tests above for comparative timings.

每版在本机各连打三场，每场 20 分钟，双方各 250 人，均在第 72,000 帧平局。两端都只保留一份页面，监听器、纹理数量稳定。M0 第三场回收后的内存比第一场多约 0.20 MB。此项主要检查重赛和内存，未模拟持续激战。
