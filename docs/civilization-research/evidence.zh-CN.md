# 实机与验证记录 · 从“缺雷石”到两名狼骑入伍

[研究索引](README.md) · [管理体验](ux.zh-CN.md) · [美术审查](art.zh-CN.md) · [渲染审查](rendering.zh-CN.md)

**基线**　2027-01-02 UTC，Windows，仓库 [Leo10250/Commander-Sim](https://github.com/Leo10250/Commander-Sim/commit/980f4ef5ab7683869a7f3949efbc258e6daa524d)。初查和归档复核时，`git ls-remote origin refs/heads/main`、本地 `origin/main`、当前分支 `main` 的 HEAD 均为 `980f4ef5ab7683869a7f3949efbc258e6daa524d`，工作区初始干净。只读审查生产文件。运行已有客户端、测试和临时研究脚本，浏览器使用隔离的会话，不使用玩家存档。

**证据边界**　下面的游戏操作来自 Playwright 自动操作与逐图目检。中文图主要为 1360×800、Canvas 回退、默认缩放。测量章节另列 WebGL。普通局、内置检查点、受控初始存货以及独立资产图板分别标注。没有真人可用性实验，没有整局平衡结论。图可点开看原尺寸。

## 1　普通开局和立国时刻

| 新单人局，未用检查点 | 议会演练，按 F 比较两种传统 |
| --- | --- |
| [![流浪者和兽人斥候，左上显示加冕之路 0/5](images/open.png)](images/open.png) | [![铁血部落与繁花王庭的事迹、建筑与号令](images/council.png)](images/council.png) |

普通开局选择单人扩军，首个事件保留随机。画面只承诺下一步“击败兽人斥候”。另外启动 `?heart=council`，在[广场](images/square.png)按 F，比较铁血部落和繁花王庭，选后者并确认，敌人接近时按 R。[实景](images/alarm.png)能看到左下的医圃、巨人和复苏效果。议会卡把已救的人、将出现的建筑、加入者和主动能力放在一次选择里。这解释了它为何值得借鉴。**两个场景独立**，没有从开局一路打到议会。巨人的倒计时是[专用演练](../../tests/council.spec.ts#L27-L61)，不能推断普通局保证有一场立即兑现能力的战斗。

## 2　同一个 B 页已经能造两种塔

| 灰木村，选城镇箭塔 | 同镇，改选军用瞭望塔 |
| --- | --- |
| [![心木、选址图和排队入口](images/town-tower.png)](images/town-tower.png) | [![军用地块、借调士兵和射程](images/army-tower.png)](images/army-tower.png) |

`?world=aldric` → [灰木村街景](images/aldric.png) → B → 灰木村。上排要心木、可排队、预告旗帜东北侧。下排占用军用地块，借一名士兵，不耗物资。两类工程已经同框，跨区军务也有入口。由此可以排除“两个入口从未汇合”的判断。**尚待验证**的是玩家能否预判升代、补员或敌袭时谁受益。现有测试还检查了[借兵建造不动城镇仓库和队列](../../tests/construction.spec.ts#L94-L134)。

## 3　一次补员命令，三个不同的答案

**受控起点**　另开 `?world=aldric`，种子 351。借用[现有测试准备状态的方法](../../tests/estates.spec.ts#L4-L29)，只在测试浏览器内、演练布置完成后设定起始条件。把雷牙狼骑与引魂医师标为已见，让两座己方镇都开工坊，设为引魂医师、非闲置、首批免费装备视为已用尽（`made=2`），两仓起始都仅有三份月果，刷新驻军快照。未改训练、库存、战斗和显示规则。场景用来隔离“本地选择与全国目标不同”的情况，不能估计普通局发生率。

| 步骤与当时的画面 | 可以从中判断什么 |
| --- | --- |
| [![全国要六名狼骑](images/ask.png)](images/ask.png) | **下令。** Tab → 军队 → 王国募兵，目标 6 名雷牙狼骑，确认后现役 0，缺雷石 6。两镇下一批都显示本地募兵。全境还差六份装备，并未给某镇下六笔采购单。 |
| [![灰木村没有雷石欠货](images/supply.png)](images/supply.png) | **找料。** 退出军队页，B → 灰木村 → 物资 → 雷石。本镇库存 0，缺口为横线。下方列出赤帆营自动生产，左侧灰木村缺心木。玩家已有线索，但得自己判断这一行和刚才的命令有什么关系。 |
| [![赤帆营改为预计一名狼骑](images/next.png)](images/next.png) | **等待而不采购。** 赤帆营雷石出现后重开同一目标，仍是现役 0，缺口降为 5。赤帆营下一批显示雷牙狼骑和本地募兵。两镇工坊的本地选择没有改。 |
| [![灰木村已围墙，左侧提示另一城训练出两名狼骑](images/late-field.png)](images/late-field.png) | **实际出兵。** 暂缓文明选择后继续。左侧回报来自赤帆营的两名雷牙狼骑进入驻军。镜头所在的灰木村已有城墙。没有把当前看到的墙归因为狼骑订单。 |
| [![现役两人，目标六人，待补四人](images/served.png)](images/served.png) | **回查。** 现役 2，待补 4，缺雷石 4。下一批又显示本地募兵。目标、当下预排和结算三个数都能成立。没有全程追踪每一份材料的来源，不把多出的一个名额归给某一辆车。 |

**复查限制。** 最初只等待出兵，模拟在 1441 刻附近停住。复跑发现[时代选择暂停了单人局](images/era.png)，该张图取自相同设置的诊断轮。最后一轮选稍后、关闭中途打开的暂停页后继续，观察到 2004 刻的在役快照已有两名。上表五图来自这段完成的操作。计时与点数不可外推，[该演练移除了部分城镇记忆服务](../../src/game/bannerTrial.ts#L285-L294)，[普通战役另有晋升时长](../../src/game/basin.ts#L571-L588)。

**解释。** [募兵页](../../src/view/recruitmentDesk.ts#L176-L223)算的是全境目标的装备覆盖和当前可行班次。[物资页](../../src/view/marketLedger.ts#L38-L98)另查本地工坊、建设、预留等条件。[开班时](../../src/game/townDrill.ts#L164-L199)才重排和实际出兵。仅把供货页的横线改为红色“缺 6”会让两镇都有重复采购的理由。值得先验证的是让玩家知道**哪座城有机会自动解决、现在要不要插手**。

## 4　在同一条路上认领一栋新建筑

沿用[升级测试](../../tests/estates.spec.ts#L60-L103)的 `?world=frontier`，将主角放在项目所在镇，起始仓库心木、日钢、月果各 7，金币 10。按 B 确认升级，退出菜单等实际工期完成，再选连弩塔，最后在农庄页下令建设。此处未修改建筑位置或强制完工。

| ① 旗帜东北方的木架塔 | ② 施工时旧屋顶和脚手架 |
| --- | --- |
| [![第一阶箭塔](images/tower-base.png)](images/tower-base.png) | [![塔身扩建](images/tower-site.png)](images/tower-site.png) |
| **③ 守望塔** | **④ 连弩塔新增侧台** |
| [![守望塔](images/tower-middle.png)](images/tower-middle.png) | [![连弩塔](images/tower-late.png)](images/tower-late.png) |
| **⑤ 农庄建成，塔在左、农庄在右** | **⑥ 按 Tab，右上同一块地空出来了** |
| [![新建的农庄和塔](images/tower-farm.png)](images/tower-farm.png) | [![指挥视图的同一处街角](images/tower-tab.png)](images/tower-tab.png) |

退出 Tab 再按三次减号，[两栋仍在](images/tower-wide.png)。指挥视图会改变镜头，不能用两帧做逐像素差分。代码能进一步排除单纯缩远的解释。[指挥页的绘制条件](../../src/view/command.ts#L1168-L1197)跳过 [roadSigns](../../src/view/roadJournal.ts#L273-L275)，导致[城镇项目和农庄](../../src/view/firstTown.ts#L41-L62)没有走这条画布路径。是可见性差异，未见建筑被拆或停用的证据。精简视图有价值，守备能力在指挥时仍须有可辨的依据。

[英文预览](images/branches-1280.png)与[英文落成](images/volley-in-town.png)来自另一轮现有测试，详见[美术核对](art.zh-CN.md)。同轮还检查了[390 × 844](images/branches-390.png)与[320 × 568](images/branches-320.png)等窄视窗，见[管理体验](ux.zh-CN.md)。[单位与建筑图板](images/actors.png)是隔离页面调用当前绘图函数的检视样本，统一放大三倍。它没有经过世界相机、战争迷雾或 HUD，不能当成实机战斗图。

## 5　测试与基准

环境使用已有依赖与 Node 24.22.3，符合包的版本下限，未使用缺失的项目固定版 22.23.3。默认测试端口冲突，临时配置只重定向本地服务器、输出目录等测试路径。首次沙箱内双端连接失败，两项超时，测试服务退出挂起。改用空闲端口、在沙箱外本机回环复跑双人场景，清理本轮停滞的服务。以下是逐项核对后的结果，无全量回归。

| 实际执行 | 结果和范围 |
| --- | --- |
| `node --import tsx --test --test-reporter=spec --test-concurrency=2`，第一批 `tests/*.test.ts` 中指定 build-queue、estates、maintenance、muster、town-works、recruitment-plan、rival-pressure、city-watch、siege-targets、town-lots | 114 通过。覆盖排队、材料、驻守、修缮、真实出兵、城邦和分国。 |
| 同命令，第二批 campaignTime、kingdom-doctrine、lanternWolves、field-reports、heart | 50 通过。覆盖时代时钟、国别路线、伤员救援、预警与传授。 |
| Playwright，Canvas，分别运行 [construction](../../tests/construction.spec.ts) 前三项、客人下令和分国地块，[recruitment-plan](../../tests/recruitment-plan.spec.ts) 前三项，[estates](../../tests/estates.spec.ts) 分支和 80 张图，[alien-art](../../tests/alien-art.spec.ts)、[npc-art](../../tests/npc-art.spec.ts) 狼群、[renderer](../../tests/renderer.spec.ts) | 13 项最终通过，其中 4 项为本机双端。首轮的两次房间超时不重复计数。像素不重复、未裁切不能证明玩家看得懂。 |
| Playwright，WebGL，[council](../../tests/council.spec.ts) 和 [renderer](../../tests/renderer.spec.ts) | 5 项通过，含两条誓言、旗帜草案、模拟触屏和移动后调整窗口。与 Canvas 重复跑了一条渲染用例。 |

### 现有模拟基准

`node --import tsx bench/fortifications.ts`。每边 250 兵，种子 127，人工压力状态，各 720 刻，偶数刻各取 360 样本。下表毫秒均为第 95 百分位。第二列计时只到推进完成，第三列从同一开始点计到打包完成，不是额外耗时。见[采样代码](../../bench/fortifications.ts#L48-L97)。

| 条件 | 模拟 ms | 含编码 ms | 含编码超过 16.67 ms 的样本 | 最大帧字节 |
| --- | ---: | ---: | ---: | ---: |
| 无墙，未冲锋 | 4.520 | 4.982 | 1 | 12,971 |
| 有墙，未冲锋 | 4.996 | 5.650 | 1 | 19,924 |
| 有墙，冲锋 | 4.333 | 4.735 | 0 | 19,172 |
| 有墙，冲锋，六分队 | 3.904 | 4.460 | 2 | 20,386 |

同脚本走点比较为 18.3 → 30.7 秒、12.5 → 15.1 秒。路线点不同，且加墙组也放了其他工事，不能解释为“每堵墙增加固定耗时”。这是模拟与编码压力，无法推出攻城胜率、战役快照余量或绘图成本。

### 已有浏览器基准和城镇补测

[三视角脚本](../../bench/browser-bench.mjs)设置 `BENCH_VIEWS=1`，40 对 40 驻守，种子 127，双端 1280×800，Chrome 159.0.8154.113。默认 4320 被占用，改用临时副本，只调回环端口到 16490/16491 和两个相对导入。每视角约 7.35 秒，[原始统计](measurements/40-views.json)。帧间隔取浏览器动画回调。World 是探针计时的主线程绘制段。

| 场景 | 主/客样本数 | 主/客帧间隔 p95 ms | 主/客 World p95 ms | 主/客帧间隔最大 ms |
| --- | ---: | ---: | ---: | ---: |
| 远景 | 1054 / 1058 | 7.0 / 7.0 | 0.7 / 0.6 | 34.7 / 7.1 |
| 地图 | 1060 / 1060 | 7.0 / 7.0 | 0.6 / 0.5 | 7.2 / 7.1 |
| 近景 | 1058 / 1058 | 7.0 / 7.0 | 0.7 / 0.6 | 7.1 / 7.1 |

**补测**　单人、Vite、1360×800、WebGL2，`?world=frontier` 的灰木村，保持人物静止，不设库存。等画面稳定后先取[默认视野](images/scene0.png)，再按三次减号取[较远视野](images/scene1.png)，各累计至少 7350 ms 的相邻 requestAnimationFrame 时间戳差，按最近秩取分位。两张场景图来自沙箱内一轮。独立复跑同路径以核对环境差异。

| 环境 | 默认视野 n / p95 / 最大 ms | 较远视野 n / p95 / 最大 ms |
| --- | ---: | ---: |
| 沙箱内 Playwright Chromium headless shell，允许 SwiftShader，未查实际 GPU | 106 / 83.4 / 83.4 | 122 / 66.7 / 83.3 |
| 沙箱外同版本号的基准用 Chrome，ANGLE 报告 RTX 4070 SUPER、D3D11 | 1050 / 7.0 / 27.8 | 1056 / 7.0 / 20.9 |

**限制**　程序、显卡路径、窗口调度和背景负载均可能不同。不能把差距全部归因于显卡，也不能将两种环境取平均。动画回调间隔不等于 GPU 时间或模拟刻。没有测试未来资产、同屏多座高级城市、长时缓存、低端真机或外网。下一轮若比较美术方案，应固定同一设备和浏览器、同一场战斗与镜头，分别看战场和覆盖层。
