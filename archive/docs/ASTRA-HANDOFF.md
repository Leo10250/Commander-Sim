# Astra 6.3 Persistent · Commander Sim

> **Superseded. Do not execute this v1 prompt.** See [the new handoff](ASTRA-CIVILIZATION-HANDOFF.md) and [current checkpoints](CIVILIZATION-IMPLEMENTATION.md). 旧版交接仅作历史记录，切勿用它重建分支或覆盖新版。

**Latest v1 requirements** · [51–74, integration order and design decisions](ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

**最新 v1 要求** · [51–74、实施顺序和设计取舍](ARMIES.zh-CN.md)优先于此前的军令、队形、编制、恢复与事件规则。

**Current rules.** [Approved items 46–50](FRONTLINES.md) take precedence for skills, recruitment, siege, T and 1. References below to a finite lifetime budget, one-time barracks, two short wings, or a single detachment describe control A only. Preserve the original measurements. Keep X1 disabled.

**当前规则。** 技能、征兵、攻城、T 与 1 键以[已批准的 46–50 项](FRONTLINES.zh-CN.md)为准。下文中的整局有限兵力、一次性兵营、两段短翼墙及单支分队仅描述对照组 A。原测量结果保留，X1 关闭。

Read both editions of the extension and the updated tests first. Retain the earlier mandate below for 32–45 where compatible. / 先读双语补充规范及更新后的验收标准，其余项目继续按下文执行。

[Design v1](PROGRESSION.md) · [Verification](PROGRESSION-TESTS.md) · [Backlog](../BACKLOG.md) · [简体中文设计规范](PROGRESSION.zh-CN.md) · [验证计划](PROGRESSION-TESTS.zh-CN.md)

Open the Commander Sim repository in Astra 6.3 Persistent. Use either prompt below. The documentation is a working-tree handoff. If starting from a separate checkout, bring the design files along, preserving relative paths and newer local work. The baseline commit alone does not contain this phase.

## Implementation prompt

```text
Implement the full Progression and Discovery v1 update for Commander Sim’s Battle for Alder Basin. Work persistently through implementation, playtesting, independent review and fixes. Keep the commander fighting while players understand and shape their civilization.

Start in Commander-Sim. Inspect git status and existing instructions. The reference build is Leo10250/Commander-Sim, feature/alder-basin at 3161b4b. Preserve all local work, including untracked design files. Use a dedicated implementation branch based on the current Alder Basin work, without resetting to the historical commit. Resume an existing implementation branch if present.

Read docs/PROGRESSION.md and docs/PROGRESSION-TESTS.md first. These govern the new behavior and evidence. Use BACKLOG.md for IDs, MULTIPLAYER.md for unchanged rules, and README.md plus the code for what currently ships. Check the zh-CN counterparts. Treat the archived guide and report as historical. Track each ID, test result, decision and remaining risk in a short persistent work log. On resuming, inspect the diff and log and continue from the first incomplete item.

Complete P0 (32–38), validate it as a playable match, then complete P1 (39–42) and P2 (43–45). Continue through all three priorities. Cover the HUD, optional contextual teaching, live building comparisons, explicit in-battle choices, era cues, evolving structures and real troop equipment, survival and late-game pacing, civilization scenery, order responses, commander identity, readable majors and crowds, Chronicle, veterans and six encounter discoveries. Use the specified examples to guide the experience. Keep speculative hybrid classes and separate modes out of scope. Document and test reversible defaults where the design is open.

Remove route presets end to end, including legacy saved state and automatic fallback. Keep gear and specialization. A player may wait indefinitely. Offer family at II, final branch and major preparation at III, eligible native deployment and optional outside influence at IV. Support tap-G physical choices and cancellable hold-G remote orders without stealing combat or command inputs. Update host validation, guest state, protocol, reconnects, rematches, AI and scripted benchmarks together. Preserve one-off theft and real crews. Keep equal-sized human characters, finite losses, camp victory, fair shared events, room codes, AI practice, Duel and PC/Mac keyboard, trackpad, F auto-attack and mouse controls. Localize every new player-facing state in English and Simplified Chinese.

Measure baseline behavior first. Improve survival and preparation before tuning thresholds. Target two actual late engagements per player. Keep X1 off by default and only trial it if the evidence supports it, within the existing finite budget. Report the decision. Never extend matches with free troops, camp health inflation, passive regeneration or Follow speed boosts.

Follow the verification plan. Extend automated coverage, run typecheck, unit tests, build, Playwright, benchmarks and matched pacing runs at 40/100/250. Play real matches with two browser clients, test both languages, swap roles and inspect screenshots. Arrange independent code and gameplay reviews, fix material findings and retest. Separate physical PC/M1 Max and WAN results from local or simulated coverage. If hardware is unavailable, mark that check unverified and continue the rest.

Update bilingual documentation to reflect the tested build. Finish with a per-ID status, evidence and before/after results, remaining risks, branch and exact local play instructions. Preserve the original demo and published baseline. Leave publishing, pushing and deployment for explicit release authorization.
```

## 简体中文实施提示词

在 Astra 6.3 Persistent 中打开 Commander-Sim 仓库。如果使用另一份工作副本，请一并带上本阶段文档，保留相对路径和本地较新改动。单独检出基线提交不会得到本阶段的设计文件。

```text
请完整实现《军团统帅 · 桤木谷地之战》的“文明发展与探索 v1”更新。持续推进开发、试玩、独立评审、修复和复测。玩家应能在前线战斗的同时看懂并决定自己文明的发展。

从 Commander-Sim 工作区开始，检查 git status 和项目指引。参考版本是 Leo10250/Commander-Sim 的 feature/alder-basin 分支，提交 3161b4b。保留所有本地工作，尤其是尚未跟踪的设计文件。以当前桤木谷地开发进度为基础使用独立实施分支，已有实施分支则继续使用。不要重置到历史提交。

先读 docs/PROGRESSION.md 和 docs/PROGRESSION-TESTS.md 及其简体中文版。新行为和验收依据以此为准。查 BACKLOG.md 中的编号、MULTIPLAYER.md 中沿用的规则，并结合 README.md 和代码核对当前玩法。旧版图解指南和试玩报告只作历史参考。用简短的持久工作日志记录各编号的进度、测试结果、设计选择和遗留风险。恢复任务时核对差异和日志，从第一项未完成工作继续。

先完成 P0（32–38）并整局试玩验证，再依次完成 P1（39–42）和 P2（43–45）。三阶段均需落实。覆盖战斗界面、可选的情境引导、实时建筑对比、战场自主选路、时代提示、建筑演进与真实换装、军队生存与后期节奏、文明环境、军令响应、统帅辨识、大型主力与混战可读性、编年史、老兵及六种遭遇发现。将示例用于指导体验，暂不扩展设想中的混合兵种或独立玩法。设计未定处采用可撤销的默认方案，记录并验证。

彻底移除文明预设，包括旧存档中的路线与自动代选，保留统帅装备和专精。玩家可无限期推迟选择。II 选主系，III 选终极分支并筹备大型主力，IV 满足条件时部署自主训练的主力并可辅修一项外系科技。支持轻按 G 实地选择和长按 G 远程下令，长按可以取消，不干扰战斗或军令。同步更新房主校验、访客状态、协议、重连、再战、AI 和基准脚本。沿用一次性缴获和真实乘员规则。保留等大的人类角色、有限兵力、摧毁主营获胜、公平的共享事件、房间码、人机练习、单挑、PC 和 Mac 上的键盘、触控板、F 自动攻击与鼠标操作。所有面向玩家的新状态都要有英语和简体中文。

先记录基线表现。先改进生存和筹备，再考虑时代门槛。目标是每位玩家亲身参与两场后期交锋。X1 默认关闭，仅在有证据支持时用现有总兵力进行对照测试，说明结论。不要通过免费增兵、提高主营生命值、被动回血或跟随加速拖长比赛。

依照验证计划补充自动化测试，运行类型检查、单元测试、构建、Playwright、性能基准及 40/100/250 人同条件节奏测试。用两个浏览器客户端实际对战，测试两种语言、互换身份并检查截图。安排独立代码评审和实机试玩评审，修复重要问题并复测。分别说明真实 PC、M1 Max 和外网测试与本地模拟测试的覆盖情况。缺少设备时注明未验证，并继续其他工作。

按实测版本更新双语文档。最终逐项报告状态、证据、前后对比、剩余风险、所在分支和本地游玩步骤。保留原始演示和已发布的基线。推送、发布和部署等待明确的发布授权。
```
