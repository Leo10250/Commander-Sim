# Engine and measurement decisions · 技术评估

[Plan](CIVILIZATION-PLAN.md) · [Gameplay](CIVILIZATION.md) · [Test protocol](CIVILIZATION-TESTS.md). Based on production tree 19b96e7, Windows, Node 22.23.3, local Chrome. Same gameplay as published 5a9a71f. No expansion implementation. The numbers below describe this machine and scenario. Targets are gates, never measured capacity guarantees.

**Keep TypeScript, PixiJS 8, HTML/CSS, the host worker and WebRTC.** The hard problem is the relationship between population, output, events and bandwidth. A new runtime buys none of the missing design decisions. Current private 1v1 supports fixed 40, 100, 250 and duel. Try a 250 base ceiling (300 living with training) on the same map. No 400 or 1,000 lobby.

## Fresh baseline · 实测基准

Repeat [bench/match.ts](../bench/match.ts) workload with a local timing probe. Same battle logic, three-second warm-up at 100, one sample per advance, extended list, 60 simulated seconds per legal size, 30 per stress size. Seed 317 + round, blood drill, scripted inputs vs practice, 60 steps/s and seat pair nominally every second step. Record sorted floor(p × n) bounded by last index, ms. Encode is pair on emission steps, total includes non-emission steps. Payload is application bytes per second of **game time** for one stream, excluding transport overhead. Peaks need not coincide. One run, retake before comparison. No synthetic stress decoding.

| Per side | Step p50/95/99/max | Pair encode p95 | Step incl. encode p50/95/99/max | Decode p95 | Peak B | Mbit/s | Peak creatures |
| --- | --- | --- | --- | --- | --- | --- | --- |
| duel | .005/.009/.020/.244 | .019 | .011/.023/.047/.271 | .011 | 1,015 | .181 | 0 |
| 40 | .160/.607/.800/2.019 | .323 | .357/.859/1.075/2.292 | .160 | 14,911 | 2.783 | 67 |
| 100 | .306/1.507/1.860/3.610 | .422 | .573/1.899/2.335/3.793 | .205 | 22,882 | 4.007 | 119 |
| 250 | 1.079/5.468/5.979/12.092 | .814 | 1.493/6.257/6.762/12.996 | .363 | 31,588 | 5.307 | 218 |
| 400 stress | 4.223/7.487/8.333/16.415 | .826 | 4.491/8.278/9.210/17.198 | — | 35,236 | 5.588 | 212 |
| 1,000 stress | 12.093/31.342/33.461/43.491 | 1.195 | 12.606/32.451/34.625/44.531 | — | 49,594 | 8.937 | 204 |

The same build's [fortifications](../bench/fortifications.ts) harness at 250 sampled **even ticks**. Worker + seats p50/95/99 ms open 2.559/3.988/6.260, walls 6.910/8.111/11.046, charging 5.820/6.534/8.312, six parties charging 5.688/6.410/7.835. Peak 28,876 B. Walls are already a meaningful cost. Different positions and surviving counts prevent isolating the cost of a squad by subtraction. The 1,000 probe exceeds a 16.67 ms worker tick even before rendering. Early 400 measurements omit legal decode, later siege, sustained network and several add-on systems.

**Browser.** Production asset build, two real Chrome processes on the same Windows machine with loopback signaling, English host, Simplified Chinese guest, advance and melee. [Harness](../bench/browser-bench.mjs) and [summary](../bench/browser-summary.mjs), include 40 in the summary size list for this comparison. Approx. 2,708 frame intervals per seat, 24/24 Pin transitions observed per seat. Frame interval and next rAF after the UI change are proxies. Script is part of main-thread task cost. DOM response includes processing before presentation. No claim about photon latency, WAN or native Mac performance.

| Size/seat | rAF ms p50/95/max | Mean task/script per frame | Key → DOM p50/95 | Key → following rAF p50/95/max |
| --- | --- | --- | --- | --- |
| 40 H | 6.9/7.1/13.9 | .58/.34 | 16.9/27.2 | 20.2/30.0/31.4 |
| 40 G | 6.9/7.1/7.2 | .66/.33 | 21.3/37.3 | 25.3/42.1/44.3 |
| 100 H | 6.9/7.1/7.3 | .63/.38 | 19.0/32.5 | 22.4/39.3/47.3 |
| 100 G | 6.9/7.1/7.2 | .72/.37 | 22.3/40.9 | 29.3/47.5/55.2 |
| 250 H | 6.9/7.1/7.2 | .79/.53 | 15.3/37.6 | 19.3/40.7/46.1 |
| 250 G | 6.9/7.1/7.2 | .86/.52 | 27.7/45.3 | 32.9/48.5/48.6 |

Inspected the bridge collision, both densities, order overlay and Chinese melee. The hero marker survives in the mass but the screen edges already carry several competing labels. 144 Hz rAF is a scheduling observation. GPU utilization, draw calls, heap plateau, individual system shares, real WAN conditions, MacBook M1 Max and all proposed combinations remain unmeasured here.

## Where the work goes

- Host [runner](../src/game/runner.ts) ticks Battle at 60 Hz, infantry at 30 Hz with staggered targeting around 10 Hz, capture around 10, fort fire checks around 5 and practice decisions every 24 ticks. Loop clamps elapsed time at 100 ms, releases stale inputs after 600 ms and can coalesce snapshots. Preserve fast hero, impact, interruption and hazard checks. Never let the camera change authoritative simulation. Index jobs by site, wake on damage, ownership, crew death and completion, accrue integers on fixed boundaries. Limit planning scans to existing decision ticks. Never create a second AI per house.
- Existing grid and shared route fields already reduce searches. Instrument candidate counts, separation crowd tails, target changes, rebuilds, cache misses and gate invalidations. Keep exact local collision, pooled sprites, visible poses and lower offscreen **art** frequency. No skipped offscreen fights. Navigation at 24-unit cells is approximately 139 × 78. Doubling dimensions would need 277 × 155 indices. Audit signed 16-bit references (>32,767), invalidation and per-destination caches before enlarging. Do not prebuild a hierarchy for ten sites.
- Pixi WebGL path with existing fallback and DOM overlay. Keep interpolation, culling and compatible sprite batches. Avoid per-resident filters/text, layer churn, per-frame DOM layout or allocation. Atlas signs, roofs and tiny anim loops. Prioritize attack arcs, body outlines and interactive structures over decorative particles. Use reduced-detail symbols in M. A single roughly 3075×1632 RGBA layer is ~19 MiB before copies, four times the area ~77 MiB. This is arithmetic, not a profiler reading. Measure texture uploads, JS and GPU memory separately. [Pixi guidance](https://pixijs.com/8.x/guides/concepts/performance-tips).
- Keep one simulation worker. Track GC pauses and allocations in encode/decode, array scans, packed views, target lists and view updates before adopting typed arrays or worker pools. Extra workers add transfer barriers and ordering hazards. Sample p95 by subsystem alongside end-to-end control response on *both* seats.

## Authority and wire

Current protocol 17, PeerJS broker for signaling, host worker decides, guest sends input. One reliable channel. Nominal 30 full snapshots/s, metadata plus compact slots, seat-specific fields. Guest snapshots can be skipped under backpressure (nonfinal queued above max of 4,096 and twice current bytes). Check fresh state age in addition to ping. Preserve stale-release, final delivery and 45 s guest resume. A missing host cannot be recreated from a client view. Private rooms trust the host.

10 bytes × two sides × 300 allocated slots = 6,000 B even with few alive. At 30 Hz those slots alone cost ~1.44 Mbit/s. A constant 31,588 B frame would be 7.58 Mbit/s and 61,440 B would be 14.75. Current dense fixture 49,314/61,440 leaves 12,126 B. At unchanged metadata and +20% training, 400 adds 3,600 B, 1,000 adds 18,000 and exceeds cap. Lower observed stress values reflect different state. Even 100–300 synced residents at 10 B would add .24–.72 Mbit/s before jobs. Send **zero** decorative transforms. Current command string check counts 1,536 JS code units. Also enforce a versioned UTF-8 byte budget (initial ceiling 1,536 B). Preserve ten sites, 160 structure records, 300 creatures, 50 loot, 64 zones and 120 pending bites. At 400 a 200 horde plus 96 infection allowance and four callers leaves no room for existing guards. Never rely on silent truncation. [Message limits and head-of-line blocking](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels).

### Contract for implementation

1. Version incompatible frames and room settings on both seats. Preserve fixed sizes independently of the growth config. Use one shared public layout ID/seed and immutable decoration offsets. Broadcast bounded site revision, functional state, scars, rescue recipient, activity deadline and active job summary. Derive art and map locally. Include exact receipts, reasons and authoritative clock. No frame arrays for roof tiles. Stage target ≤2 KiB added per dense frame initially. Measure worst legal UTF-8 and simultaneous transitions before accepting.
2. Extend validated command envelopes with round, authenticated seat binding, monotone sequence, action, bounded target ID + generation, expected owner/revision, integer terms derived on host. Never accept client currency, cost, coordinates outside limits or fabricated unit lists. Deterministic order by host tick and existing contest resolution, test side symmetry. Reject stale/gapped mutations and send authoritative refresh. Keep last acknowledged ID and bounded recent receipts per seat across resume. Duplicate means return same receipt or stale with no action. Hold client retry of identical command until ack, never replay on a new round. Keep held input and eight-edge combat queue independent of transactions. On overflow reject explicitly with refresh. Deterministic rejection consumes its sequence, gap requests missing ID. On resume retry missing identical mutations only after reconciliation. Atomic claims and spend, reserve placement, refund and damage resolve once. No invalid command should cancel valid opposing work.
3. Keep full baseline first. Reconnect and late resume discard stale interpolants, armed input and panel state, resend full confirmed round, ledger, jobs, IDs, routes, event clocks, tech and outcomes. Compare shared digest excluding legitimate seat fields. Deliberately fail mixed versions. Never hide information solely in a renderer. A host can inspect all simulation and a public seed leaks map secrets.
4. If measured budget fails, first compact repeated header and site summaries, avoid resending unchanged metadata and lower replaceable snapshot cadence with interpolation. If still blocked, test acknowledged versioned deltas against a known full keyframe, periodic full ≤2 s, explicit reset on gap/new seat, discard obsolete state, recover on demand. Preserve reliable commands, critical notices and results. Separate transient sequenced state channel only if measured reliable HOL persists. With ten public sites, region filtering adds more failure paths than savings. Never withhold global threats or change distant battle outcomes. Do not raise packet limits.

## Engineering gates · 工程决策表

TECH numbers are engineering keys, never player backlog numbers. M = required at milestone, C = only on measured trigger, D = deferred.

| ID | Priority, blocker and cheapest change | Proof / stop rule · 验证和边界 |
| --- | --- | --- |
| TECH-01 | M0 required. Extend existing probes with percentiles, traffic, age and allocations | Repeat before/after identical settings. 分开统计模拟、编解码、显示与输入 |
| TECH-02 | M1 extend current split rates. Dirty jobs and deadline ticks only | Verify simultaneous interruption and no drift over 20 min. 保留战斗频率 |
| TECH-03 | M0 bounds, C after load failure. Small full summaries before deltas | Queue/bytes and reconnect digest under loss. 超预算先压缩，缺基线重发全量 |
| TECH-04 | M3 blocker. Separate alive, initial, pool, base cap, first life, bonus, reserve, cadence, threat and AI scales | Every life reconciles through capture and possession. 不把新编当复活 |
| TECH-05 | D before site 11. Fixed ten for now. Audit layout, wire/validators, target indices, masks and mission limits | Round-trip 10/11/max and reject overflow before changing maps. 不扩图 |
| TECH-06 | M2 instrument shared routing, M4 ETAs. Cache per revision. Hierarchy C | Replan gates/ice and dense crossings. 先量拥堵再分层 |
| TECH-07 | M1 cull art, M4 symbols. Chunk terrain C only on memory/zoom failure | Both zoom extremes, same outcomes and bounded uploads. 暂不分块 |
| TECH-08 | M1–2 blocker. Real crews and work state, client residents | Same digest with visuals off. 居民装饰不受击、不联网 |
| TECH-09 | C during stress. Pool measured allocation hotspots, no wholesale layout change | Compare GC tails and deterministic replay. 不预设重写数据层 |
| TECH-10 | M0–1 blocker. Preserve Battle boundary, validate and acknowledge mutations apart from transport | Duplicate/reorder/rejoin and headless parity. 主机结算，命令去重 |
| TECH-11 | C after repeat genuine WAN direct joins fail across networks | Force relay, compare success/RTT and cost, short-lived credentials only. 按需中继 |
| TECH-12 | D until optimized CPU exceeds gates | Isolate one hotspot, total bridge-inclusive A/B. 仅热点评估 Wasm |
| TECH-13 | D until untrusted matches, hidden state, larger rooms or persistence | Same replay in headless Node, fairness, reconnect, cost test. 独立权威服另立项 |

**Working gates at supported max.** Three comparable runs. Worker incl. both seats p95 ≤10 ms and p99 ≤14 ms in worst required fixture, report overruns above 16.67 ms. Investigate any repeated >20% p95 regression at equal size. Aim for 60 displayed frames/s, rAF p95 ≤20 ms at ≥60 Hz, <1% intervals >50 ms, local Pin → next frame p95 ≤80 ms, paired encode p95 ≤2 ms and guest decode ≤1.5 ms. Normal guest average ≤6 Mbit/s at 250, dense peak target ≤54 KiB and strict <60 KiB. Report lower-size waste. Local state age p95 ≤120 ms, no upward backlog, bounded full recovery within 2 s after transport is ready. At 100 ms RTT / 8 Mbit/s test aim p95 age ≤250 ms, at worse links require safe recovery and degrade visibly. Post-warm retained heap within 15% across three equal rematches after comparable GC, no monotonic entity/listener growth. If a gate fails isolate and retest. A threshold does not excuse visible hitches.

## Hosting and platform choice · 平台取舍

| Approach | Two players on PC/Mac | Tradeoff and trigger |
| --- | --- | --- |
| PeerJS/WebRTC now | browser link, private code, static Pages, low direct RTT when routes work | host advantage, NAT failures, host departure and broker dependency. Keep for friends |
| Direct + optional TURN | same UI, relay improves difficult routes | bandwidth bills, extra hop and credential service, same trust. Never embed permanent credentials in Pages. [TURN](https://webrtc.org/getting-started/turn-server) |
| Authoritative Node service | clients connect to a region, can resume, enforce visibility | server RTT, operations, state retention and cost. Best future test for 4–8 players, persistence or adversarial fairness |
| Deterministic peer lockstep | potentially low traffic | stalls on slowest peer, cross-runtime replay and hidden-state risks. Do not adopt |

| Client | Performance, platforms and toolchain | Reuse, quality and future |
| --- | --- | --- |
| TypeScript + PixiJS | browser Windows/Mac, DOM/CSS text, quick build, existing Playwright and Pages | strongest parity, small team can maintain. Existing commercial web path. Need custom profiling and room reliability work |
| Selective Rust/[Wasm](https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts) | browser kernel, boundary copies, additional compiler and cross-language debugging | keeps UI, room, deployment and tests. Probe only if one hotspot >35% of worker time and sustained gate failure after algorithmic tuning. Require ≥25% end-to-end worker gain including copies with parity |
| [Godot web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) | editor, native desktop path, web export and threading constraints, test WebGL2 and Safari | port mechanics, input, text, room integration, assets and browser harness. Attractive for a native-first product, substantial parity/QA risk |
| [Unity web](https://docs.unity3d.com/6000.0/Documentation/Manual/webgl-browsercompatibility.html) | mature desktop tooling, separate toolchain, browser startup/memory and compatibility need trials | full port, transport bridge, UI, CI and deployment changes. Native ecosystem value only if platform goals change |

Reopen engine choice only if a required physical target repeatedly misses 60 Hz and responsiveness after profiling, culling and targeted experiments, or distribution becomes native-first. Compare an isolated same-content scene on both machines before any port. No new infrastructure in this assignment.

**中文结论。** 保留浏览器、TypeScript、PixiJS、DOM、主机 Worker 和私人房间。实测表中每方 250 人的常规模拟含两端编码 P95 为 6.257 毫秒，城墙场景偶数帧为 8.111 毫秒。每方千人压力样本达到 32.451 毫秒，已超时。400、1000 均未验证合法双端玩法。250 档平均单向载荷约 5.307 兆比特/秒。协议 17 密集样本离硬上限只剩 12,126 字节。先限制元数据、做重连校验，再考虑差量。保持 60 Hz 战斗，装饰本地生成，命令按局、座位、编号和目标版本校验，收支原子结算。别把本机 Chrome 的 144 Hz 回调等同于真实显示或跨网实测。M1 Max、真实广域网、显卡与长期内存仍需分别验证。个人试玩不要求付费服务，真正的保密视野、多人持久世界与竞技公平才考虑独立权威主机。

### Growth schema audit before M3 · 扩军前必查

Do not use one `size` for the growth preset. Negotiate rules at lobby, ready, start, rematch, reconnect and frame decode. All fixed presets retain their current validators. Model 300 indexed slots with explicit base [0,250) and bonus [250,300), first-use high-water, residency (locked, staged, alive, possessed, dead with eligibility tick) and current serial. Keep cap as a count, never an index filter. In `army.ts` replace the growth equivalent of `slot < cap` with separate paid and first-entry predicates. Preserve possessed bodies and surviving high IDs. Suppress entries while at or over effective cap. Allow paid vacancies only in previously fielded base slots or currently unlocked bonus slots. Validate claims, crew, targets, HP, capture, squads, infection, zones and recap against correct dimensions in `wire.ts` and `validate.ts`. A fixed-size loss bound of 4×40 = 160 rejects legitimate growth games. Derive a conservative round bound from first lives + opening stock + maximum production (250 + 20 + 88 = 358 at 4.4/min over 20 min, rederive if any additional source exists). Validate produced against actual elapsed time. No arbitrary relaxation.

Fixed army update precedes other basin phases. Run growth-only admissions after resolving current losses and ownership, before snapshot, skip on outcome. Use currently living count for formation widths and defensive leashes, cumulative base arrivals for AI strength thresholds and retraining budgets, explicit base 40 for paid rates, independent public event band. For wagon/workshop conversions use cumulative base arrivals with the existing six-unit upper bound. Audit practice, cohesion, rotation, formation, doctrine, stats and observer screens for implicit scale. Use a bounded home-only placement plan with no duplicate or unsafe spawn points. Bind raids and infection limits to the public band frozen on warning, including summon and health scaling. Audit all 72,000-tick and lifetime bounds before a longer-clock trial. Replay simultaneous death, possession, staging, bonus churn and reconnect. 中文要点：开局 40、已编入、存活、可用上限、实际数组长度和天灾档位必须分开。增援别用槽号小于上限判断。跨版本拒绝，固定模式不动，按真实来源核算战损与预备兵。
