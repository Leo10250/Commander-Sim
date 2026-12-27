# Progression and Discovery v1 · Implementation log / 实施记录

**Branch** `feature/progression-discovery-v1` · **baseline** `feature/alder-basin` at `3161b4b` · **Release** local only / 仅在本地开发

[Design](PROGRESSION.md) · [设计规范](PROGRESSION.zh-CN.md) · [Verification](PROGRESSION-TESTS.md) · [验证计划](PROGRESSION-TESTS.zh-CN.md)

Follow the dated checkpoints below. Preserve existing working files, validate each priority through play before the next, and keep the published demo unchanged. / 保留工作区资料，每阶段先完成试玩验证再推进下一阶段，不变更已发布版本。

| Stage | Scope / 范围 |
| --- | --- |
| P0 | 32 HUD / 战斗界面 · 33 contextual teaching / 引导 · 34 building feedback / 建筑反馈 · 35 choices / 文明选择 · 36 milestones / 晋升 · 37 visual evolution / 视觉演进 · 38 survival / 生存节奏 |
| P1 | 39 territory / 领地 · 40 orders / 军令 · 41 commander / 统帅 · 42 crowds and majors / 混战与主力 |
| P2 | 43 Chronicle / 编年史 · 44 veterans / 老兵 · 45 opportunities / 遭遇科技 |
| X1 | No reserve split without depletion evidence / 仅在有兵力耗尽证据时对照测试 |

## Baseline · 2026-12-27 UTC

- Read the handoff and six design references. Switched from the exact baseline with both existing README changes and all untracked planning files preserved. Archived an isolated comparison under `.local/v1/baseline`. / 已核对设计及基线，保留原有资料，建立独立对照副本。
- Node 22.23.3. Baseline unit tests 93/93. Initial step + encode p95 at 40/100/250 per side was 0.777/1.075/2.441 ms. Peak packets were 9,404/11,360/17,631 bytes. Re-run in the same environment for comparison. / 基线单测全部通过，保留同环境复测数据。
- Start with 38. Instrument actual exchanges against the historical build, then isolate rotation and local withdrawal before changing progression. No change to manpower, wave cadence, thresholds or camp HP. / 从第 38 项开始，先测实际交锋，再单独测试伤兵轮换和局部撤退。保留总兵力、增援频率、时代门槛和主营生命值。

## P0 · Isolate 38 and 35 / 分项实验

- Updated the local origin and project references to Leo10250/Commander-Sim after the rename. No push or publish. / 已更新仓库地址，未推送或发布。
- Added a benchmark-only exchange observer. Ran 40, 100 and 250 per side, five matched policies each, seed 127. Initial 0/1/2+ opportunities per side were 7/22/1 on the archived baseline, 6/21/3 with rotation alone and 5/23/2 with the new preparation rules. Sides with 90+ seconds left on first deployment rose from 16 to 22 of 30. Major loss or one continuous battle still dominates. Keep the original thresholds and finite budget while testing genuine disengagement and counterattacks. / 同种子分组比较，主力有 90 秒以上可用时间的阵营由 16 增至 22，但仍多为一次连续交锋或主力战损，继续检验脱战和反击。暂不引入 X1。
- Independent baseline two-client play measured 144 Hz presentation at 250 per side and spotted a clipped F key. See .local/v1/browser-findings.md. / 独立双端基线试玩发现 F 键提示重叠。
- 35 under way. Protocol 6, gear-only loadouts, host-validated sequential choices and a 1.5 s replacement window before actual work. No automatic human path. / 第 35 项开发中，协议版本 6，开工前 1.5 秒可改选。

## P0 · HUD, order input and first browser check / 界面、选路和初步试玩

- 32–36 integrated with an initial responsive layout. The first Chromium practice round captured Ashwick, built on G, pinned and charged during a Blood Moon. Screenshot inspected at 1280 × 760. F now sits with auto-attack under the map. Corrected a hidden pixel icon and restored order acknowledgements. / 英文练习局实际占领村庄、施工、留守、冲锋并触发血月，已检查截图并修正图标和提示。
- 35 removed route defaults and migrated old gear. The 12 legal final/secondary combinations now send explicit orders in tests. The capture-loss test originally had a live guard at its synthetic friendly site. Removed guards only in that fixture and confirmed a hostile occupation relocates the work. / 全部 12 种组合使用真实指令，修正了测试据点守卫条件。
- 37 first silhouettes, army roles and capture visuals in progress. 38 four-seed 100-side preparation audit gave 7/30/3 opportunities, swap gave 8/26/6. A 1,200 s escort timeout had a scripted player wedged against its own castle wing. Improving AI navigation and local withdrawal, retaining unassisted player input and legacy controls as a comparison. / 时代外观制作中。100 人四种子对局与互换路线仍以单次交战居多。发现直线脚本在己方城墙卡住，调整自主寻路。

## P0 · 37–38 and 34 follow-up / 视觉、生存及建筑补充

- Captured a seeded 100 v 100 local room in two production Chromium processes at 1440 × 900 and 1280 × 800. English host and Simplified Chinese guest both built barracks. Verified the 50 → 70 reserve change and different explicit routes. Compared common era art and the HUD through Strongholds. / 生产构建双端试玩，实际建造兵营并验证双方预备兵从 50 到 70，检查了时代区分及自主选路。
- Hardened AI and autonomous steering around friendly fortifications. With a counterattack after retreat, the original 15 scenarios showed 5/19/6 sides with 0/1/2+ opportunities, and two tiebreaks. Only one side reached IV empty. The reserve split stays off. / 调整友军工事绕行及电脑撤退反击后，原 15 局中分别有 5/19/6 方经历 0/1/2 次以上交锋，仅一方到达 IV 时无兵。保留原预备兵制度。
- Additional user request for 34. Explain ordinary building capacity, future slots and independent landmark lock on the field. Walk next to an owned ordinary structure, press X to review, G to remove on that plot or replace at another, X/Esc to cancel. Host validates site, occupancy, workers and exact intent. Reuse vacant records, retire attached wings and preserve spent barracks bonus. Six focused rule tests passed. Browser checks pending. / 用户补充第 34 项。显示建筑名额、时代 III 增额和地标独立锁定。X 进入改建，在原址按 G 拆除或到新地块按 G 改建，X 或 Esc 取消。房主核对意图、据点与工人，回收空位及附属墙体，不重复发兵。已通过六项规则测试，待双端复测。

## P0 verified · 2026-12-27 05:15 UTC / P0 验证与新需求

- Controls-only production game in two Chrome processes, seed 127, 100 per side. Entered by room code. English Blue chose Modern and enchantment, Chinese Red chose Mythic and plating. Both deployed majors at 168 s, engaged, withdrew, attacked again and used up reserves. Blue took the camp at 538.6 s. Both averaged 144 FPS with 7 ms p95 rAF. This is automated play on a single Windows machine. / 双端正式构建用房间码连接，现代与神话均自主出战。双方交锋、撤回并再次进攻，预备兵耗尽后蓝方于 538.6 秒摧毁主营。单台 Windows 电脑实际运行两个浏览器，由脚本操作。
- 118 tests and typecheck passed. Six pre-existing and four new Playwright checks passed, including the guest cancelling, changing and demolishing a plot, storage denial, keyboard shortcuts and reconnect during construction. Independent code review reproduced errors in cap timing, displaced plots, sole workers, training, career transfer, takeover HP, previews, tip memory, protocol bounds and exchange measurement. Corrected the failing cases. Replayed all 216 builder routes with zero stalls after initially observing 29. 2,850 mirrored steering checks passed in independent review. / 118 项单测、类型检查、10 项浏览器测试通过。独立代码审查发现并复测名额、换主、工人、兵种、接管、提示、协议与统计问题。修正友军导航后，216 条工人路径由 29 条卡死降至 0。
- Measurement revision. Restrict exchanges to nearby contacts before splitting at ten seconds. Attribute the last hit on a stolen major to the actual deployment. Count contested siege damage and reject unopposed camp hits. Rerun the original archive with the same observer. / 交锋先按位置筛选再分段，正确识别缴获单位阵亡和有守军还击的攻城，按同一口径复跑旧版。
- At 05:14 UTC the user approved a scope extension. Keep the finite P0 checkpoint as control A. Add 46 skills, 47 continuous recruitment, 48 fortifications, 49 tactical squads and 50 balanced integration. The new economy replaces the one-off award and strict finite supply. X1 remains off. Keep P1 and P2 in scope. Source request preserved privately under .local/v1/approved-extension.txt. / 05:14 收到扩展需求，保留有限预备兵对照组，增加 46 技能、47 持续征募、48 城防、49 分兵、50 综合验证。持续征募取代一次性兵营和有限预备兵，X1 关闭，保留原 P1 和 P2。

## 46 verified · 05:24 UTC / 技能界面验证

- Read and reconciled the approved extension. Added bilingual FRONTLINES.md, acceptance rows 46–50 and backlog entries. Preserved the audited finite control d5edcd4 in a local archive. The corrected late-contact proxy gives 7/20/3 sides on 3161b4b and 4/21/5 on d5edcd4. 90-second windows occurred on 16 and 20 sides. Simulated defense/counter policies are separate. / 补齐双语设计、验收和待办。旧版与对照 A 使用同一修订口径，重复后期交锋从 3 方增至 5 方。单列防守反击场景。
- 46 shared attack shape, damage, cooldown, mastery and specialty calculations. Live skill names, pointer, focus, I + arrows and one-use markers. Two Playwright sessions passed, with a practice archer at 1152 × 720, an English host at 1920 × 1080 and Chinese guest at 1280 × 800. Simulated the lethal hit in the dev test only, observed takeover, 30 s return and retained stolen E. Corrected text near the controlled character and guarded zero HP against out-of-combat healing. Typecheck and 118 unit tests passed. / 双语技能栏支持鼠标、键盘与 I 键切换。实际浏览器完成练习与联机，测试专精、等级、一次性 E、接管和回归。致命伤由测试夹具触发，修正文字与零生命值边界。

## 47 verified · 05:31 UTC / 持续征募验证

- Host-only 30 Hz fixed point recruitment, storage cap, no instant grants, active-site mask, rates [2,6,8,9,10,11] scaled by army size. Continue vacancy timers while empty. Check each rally and rear arrival before spending and record the actual number sent. Protocol 8, Z opens live bilingual details. / 权威端 30 Hz 整数累积，不再即时发兵。空池仍计算等待时间，实际扣兵前检查集结和后方安全，协议 8，按 Z 查看双语详情。
- Typecheck and 131 tests passed, including 13 new production tests. Three real paired Chrome games from controlled starts (zero reserves, five losses per side, two barracks, training yard and visitor inside host camp) sent 1, 2, 6 recruits respectively at 20 s from the safe rear lane. Rechecked guest plot replacement and removal, and moved Z below the scoreboard after inspecting English and Chinese screenshots. Reran 250 with geometry assertions. Control B uses the same matched scripts as A, X1 off. / 131 项单测与类型检查通过。双端浏览器实测 40、100、250 人，空池、两座兵营、训练场、主营遭袭时，20 秒后分别从后方增援 1、2、6 人。复测改建、拆除与中英文面板遮挡。

### Independent 46–47 review · 05:37 UTC / 复核
- 4320 descriptions and three additional matches against AI. Corrected skill values by target, hover controls, charge and parry transitions. Fixed recruitment on the exact wave tick, overlapping rear positions, partial forward departures, a vacancy bypass after capacity loss, and packet bounds. The 3 paired browser checks and skill takeover tests passed after the wave and damage changes. Updated one synthetic escort test to wait 20 s and reran the impacted 39 tests. / 4320 组描述和三场练习复核。修正不同目标伤害、蓄力、招架、波次边界、后方重叠、部分出兵、失去训练场的等待时间及协议边界。更换护送测试为真实等待，39 项相关测试通过。
- B2 after timing fixes, same five policy pairs. 3/16/11 sides with 0/1/2+ exchanges. 21/30 with ≥90 s left. The 250 escort draw in behavior reached time on camp HP. At 240–1200 s both scripted players walked at the exact same spot into the friendly outpost. Keep this benchmark unchanged and measure adaptive play separately. / 同步脚本 B2 为 3/16/11。250 规模双方护卫脚本在 240–1200 秒持续顶住自家哨所，无交锋。保留该记录，另测可转向策略。

## C in progress, approved scope 51–74 · 05:49 UTC / C 阶段与新增要求

- Reviewed the new request, existing code, prior telemetry, 32–50 requirements and protocol bounds. Added bilingual ARMIES design, phase order, backlog, cross-links and acceptance matrix before implementing the additions. Newest rules override the two-event cap and automatic long regroup. Preserve finite control A and recruitment B2. / 先核对新要求、代码、数据、32–50 与通信边界，再更新双语设计、阶段、待办和验收。新版取消整局两次事件和长距离自动撤退，保留 A 与 B2。
- Recomputed A from individual contacts. 16/21 one-fight sides lost their native major by the end of that fight. Six of 25 natives died within five seconds. At had 24/24 sides with repeats, nine majors dead within ten seconds. In B2, 10/16 lost the native in their only fight. B2t had 23/24 repeats. The isolated six-path, three-size B2 test at 100 measured 23, 23, 16, 21, 25, 25 civilization units including the major. Exclude universal axes and hunters. / 按接敌明细复算 A，单次交锋的 21 方中 16 方失去本土主力，25 个主力有 6 个在五秒内阵亡。At 的 24 方均重复交锋，B2 仅交锋一次的 16 方中 10 方损失主力，B2t 为 23/24 重复交锋。六路线百人静态测试排除通用斧兵和猎手，含主力特色兵数依次为 23、23、16、21、25、25。
- C already has gate circuits, parallel route and collision tests, repair and preview work in progress. Next verify in browsers, then D T commands, E, F, G, H, P1/P2, 50, final 74, independent retests and reports. 60 and X1 disabled. 62–64 and 73 deferred. User authorized final push and new demo after validation. / C 已有城门、寻路碰撞测试、维修与预览，接下来双端实测，再继续各阶段及独立复核。60、X1 关闭，62–64、73 延后。用户授权最终验证后推送并发布新试玩版。

## C · 48 verified · 05:57 UTC / 城防实测

- Bilingual integration checkpoint `f34fcc5`. Physical G orders plan sites with two or three passable gates, linked destructible sections, rubble and repair. Use true section tier, actual enemy collisions, friendly gates and shared route costs. Direct attacks need sight. Shells, towers and keep volleys have warned arcs. / 双语设计已保存。G 按地形规划二至三道门及可破坏、维修的城墙，显示实际墙段等级。直射需视线，炮弹、塔和要塞齐射可越墙并有预警。
- 153 unit tests and typecheck passed. Two Chrome clients in a controlled real room built both village works, crossed, stopped a dash, opened and repaired a breach with weapons and G, and pushed 100-person assault columns through two stone gaps to damage the camps. Inspected both languages at 1152 and 1280. First attempt had auto-attack destroy the 30 HP fixture gate before dashing. Start farther away and verify its HP immediately before dashing. / 153 项规则及类型检查通过。双端真实浏览器验证预览、建造、穿门、阻挡闪避、破门、通行、维修、双方百人攻城。首次测试 30 生命城门被自动攻击先行摧毁，调整初始距离并核对闪避前生命。
- Independent review exposed a per-soldier flow cache cliff, X index and leash failures, through-wall capture, axe, push, oblique arrows, repairing against a tank, outside foundations, a missed breach, island exits and invalid frames. Fixed and retested. 216/216 project routes, 216 enclosed choices, 144/144 site legs, 584/584 repair routes, 20/20 swaps and 12/12 flanks. Crowded Follow field builds 33,658 → 2, simulation p95 76.63 → 4.93 ms in review. Independent stress snapshot 49,396 B. Own benchmark at 250 with seven rings p95 including encoding 6.95 ms. Long detour +12.4 s, short +2.6 s at 70 units/s. Below exploratory 15–30 s. Preserve quick access on one flank. / 独立审查发现并复核寻路缓存、改建、隔墙判定、挤压、斜射、维修、地基、缺口和验证问题。拥挤跟随计算由 33,658 降至 2 次，复核模拟 p95 由 76.63 降至 4.93 毫秒。长绕行多 12.4 秒，短路多 2.6 秒，低于假设，保留一侧快速侧袭。

## D · 49 / 三支独立小队 · 06:11 UTC

- T hold and release or tap twice, mouse, map or keyboard, arrows to cycle, 1–3 slot, B reinforce, C recall, Esc cancel, ±/wheel to change share. Use eligible ranks only. Tap 1 follows with the main force and frees Pin, hold 480 ms to recall all. Snapshot carries three missions, sailing group and per-slot eligibility. Protocol 10. / T 按住松开或点两次，鼠标、地图或方向键选目标，1–3 选队，B 增援，C 召回，Esc 取消，± 或滚轮调人数。只选合格士兵。短按 1 主力跟随并解除定点，长按 480 毫秒全军归队。第 10 版协议同步任务、渡船和资格。
- Independent probes exposed dropped bursts, duplicate targeting, stale recalls, G conflicts, missed pre-ack holds and a raid following a relocated gate. Fixed queue and input isolation, target the original pointer on the host, check assignment timestamp, skip stale slots, prioritize mounted raiders, include possessed bodies and warn before an undersized capture. Independent two-seat missions at 40/100/250 and control retests passed. Earlier 250 stress, 1,800 round trips, 30,645 B peak. / 独立测试发现指令合并、重复吸附、过期召回、G 冲突、确认前长按失效与错误追踪。增加命令队列、目标与时间检查、骑兵优先、附身计数和兵力不足预警。双方三种规模任务和控制复核通过。早期 250 人压力测试 1,800 帧，峰值 30,645 字节。
- TypeScript and 171 tests passed. Four Chrome pairs covered G, 250 per side, T during combat, three assignments, reconnect, cancel, short-handed capture and long 1 blur. Reviewed EN/中文 screens. Spaced the aim flag away from village text and held combat feedback between blows. C seed 127 original and tactical sets yielded 12/30 and 19/24 repeat sides. D replay follows on archived code. / 类型检查和 171 项测试通过，四场双浏览器实测含大军团、战斗中瞄准、断线恢复和取消。检查中英画面，错开目标旗与地名，平滑交战状态。C 固定种子原策略与战术策略重复交战 12/30、19/24。D 用存档复测。
